'use client'

import { useEffect, useRef, useState } from 'react'
import { crmPhoneKey, normalizePlate } from '@tpc/lib/formatters'
import { useApi } from '@/lib/api/client'
import { vehicleFromLead } from '@/lib/catalog/lead-vehicle'
import type { LeadListItem } from './leads'
import { ClientNameInput, type Customer } from './ClientNameInput'
import { VehiclePicker } from './VehiclePicker'
import { formatCrmPhone, maskCrmPhone } from './phone'
import { formatCrmPlate, maskCrmPlate } from './plate'
import { autoFill, fromMatch, sharedContact, type Draft, type Lookup } from './plate-lookup'
import { input } from './sales-model'

type Field = 'phone' | 'email' | 'plate'
type Query =
  { kind: Field; key: string; offset: number } | { kind: 'customer'; key: Customer; offset: number }
type State = {
  manual: Draft
  prior?: Partial<Draft>
  common?: Partial<Draft>
  fill?: Partial<Draft>
  result?: Lookup
  failed?: boolean
  query?: Query
  loadingMore?: boolean
}

const lookupLabels = {
  customer: { field: 'o cliente', missing: 'Cadastro não encontrado', via: 'pelo nome' },
  plate: { field: 'a placa', missing: 'Placa não encontrada', via: 'pela placa' },
  phone: { field: 'o telefone', missing: 'Telefone não encontrado', via: 'pelo telefone' },
  email: { field: 'o e-mail', missing: 'E-mail não encontrado', via: 'pelo e-mail' },
}

function lookupStatus({ query, failed, result, fill }: State) {
  if (!query) return 'Busque pelo nome, pela placa, pelo telefone com DDD ou pelo e-mail.'
  const { field, missing, via } = lookupLabels[query.kind]
  if (failed) return `Não foi possível consultar ${field}. Preencha os dados manualmente.`
  if (!result) return 'Buscando na Garagem e no CRM…'
  if (!result.matches.length) return `${missing}. Preencha os dados abaixo.`
  if (query.kind !== 'plate' && (result.matches.length > 1 || result.truncated)) {
    return fill
      ? 'Veículo selecionado. Confira os dados antes de salvar.'
      : 'Abra o campo Veículo para escolher um cadastro ou adicionar outro.'
  }
  if (fill) return `Dados preenchidos ${via}. Confira antes de salvar.`
  if (result.matches.length > 1 || result.truncated)
    return 'Há mais de um cadastro. Escolha um ou preencha manualmente.'
  return 'Confira o cadastro antes de substituir os dados do formulário.'
}

const label = 'grid min-w-0 gap-1.5 text-[13px] text-[#ccc]'
const action = 'min-h-9 justify-self-start text-[13px] text-[#ff9289] hover:underline'

export function CustomerVehicleFields({ lead }: { lead?: LeadListItem | null }) {
  const api = useApi()
  const plateRef = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<State>(() => ({
    manual: {
      client: lead?.name ?? '',
      email: lead?.email ?? '',
      phone: formatCrmPhone(lead?.phone) || '+55 ',
      plate: '',
      vehicle: vehicleFromLead(lead?.vehicle, lead?.year),
    },
  }))
  const { manual, fill, result, query, loadingMore } = state
  const byContact = query && query.kind !== 'plate'
  const multiple = byContact && result && (result.matches.length > 1 || result.truncated)
  const vehicles =
    byContact && (multiple || (fill && result?.matches[0]?.brand)) ? result : undefined
  const values = { ...manual, ...state.prior, ...state.common, ...fill }

  function edit<K extends keyof Draft>(field: K, value: Draft[K]) {
    setState((prev) => {
      const remaining = prev.fill && { ...prev.fill }
      if (remaining) delete remaining[field]
      const common = prev.common && { ...prev.common }
      if (common) delete common[field]
      const prior = prev.prior && { ...prev.prior }
      if (prior) delete prior[field]
      return { ...prev, manual: { ...prev.manual, [field]: value }, fill: remaining, common, prior }
    })
  }

  function selectCustomer(customer: Customer) {
    plateRef.current?.setCustomValidity('')
    setState(({ manual }) => ({
      manual,
      common: {
        client: customer.client,
        email: customer.email ?? '',
        phone: formatCrmPhone(customer.phone) || '+55 ',
      },
      query: { kind: 'customer', key: customer, offset: 0 },
    }))
  }

  // Apenas uma edição do usuário inicia uma busca, sem consultas em cascata.
  function search(kind: Field, value: string, key: string) {
    setState((prev) => {
      const manual = { ...prev.manual, [kind]: value }
      if (prev.query?.kind === 'customer') {
        // Ao complementar a ficha escolhida, preserve os demais campos já confirmados.
        const selected = { ...prev.manual, ...prev.common, ...prev.fill, [kind]: value }
        return { manual: selected, query: key ? { kind, key, offset: 0 } : undefined }
      }
      if (prev.query?.kind === kind && prev.query.key === key) return { ...prev, manual }
      // Acrescentar o e-mail após uma seleção por placa ou telefone não desfaz a seleção.
      let prior: Partial<Draft> | undefined
      if (kind === 'email') {
        prior = prev.prior
        if (prev.fill && prev.query?.kind !== 'email') {
          prior = { ...prev.fill }
          delete prior.email
        }
      }
      return { manual, prior, query: key ? { kind, key, offset: 0 } : undefined }
    })
  }

  useEffect(() => {
    if (!query) return
    const { kind, key, offset } = query
    const controller = new AbortController()
    const { signal } = controller
    let timeout: number | undefined
    function fail() {
      setState((prev) =>
        prev.query !== query ? prev : { ...prev, failed: true, loadingMore: false },
      )
    }
    const timer = window.setTimeout(
      async () => {
        timeout = window.setTimeout(() => {
          controller.abort()
          fail()
        }, 6000)
        try {
          const payload = kind === 'plate' ? { plate: key } : { [kind]: key, offset }
          const data = await api.post<Lookup>('/admin/crm/' + kind + '-lookup', payload, { signal })
          if (signal.aborted) return
          setState((prev) => {
            if (prev.query !== query) return prev
            if (offset && prev.result) {
              const matches = [...prev.result.matches, ...data.matches]
              return { ...prev, loadingMore: false, result: { matches, truncated: data.truncated } }
            }
            const current = { ...prev.manual, ...prev.prior, ...prev.common }
            return {
              manual: prev.manual,
              prior: prev.prior,
              query,
              result: data,
              fill: autoFill(current, data),
              common:
                kind === 'phone' || kind === 'email'
                  ? sharedContact(current, data, kind)
                  : prev.common,
            }
          })
        } catch {
          if (!signal.aborted) fail()
        } finally {
          window.clearTimeout(timeout)
        }
      },
      offset || kind === 'customer' ? 0 : kind === 'email' ? 400 : 250,
    )
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [api, query])

  return (
    <>
      <div className="grid min-w-0 gap-3">
        <ClientNameInput
          value={values.client}
          onChange={(client) => {
            if (query?.kind === 'customer') {
              setState({ manual: { ...manual, client } })
            } else {
              edit('client', client)
            }
          }}
          onSelect={selectCustomer}
        />
        <label className={label}>
          Placa do veículo (opcional)
          <input
            ref={plateRef}
            className={input}
            name="plate"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="ABC-1234 ou ABC1D23"
            pattern="[A-Z]{3}(-[0-9]{4}|[0-9][A-Z][0-9]{2})"
            aria-describedby="lookup-status"
            value={values.plate}
            onChange={(event) => {
              const field = event.currentTarget
              maskCrmPlate(field)
              search('plate', field.value, field.validity.valid ? normalizePlate(field.value) : '')
            }}
          />
        </label>
        <label className={label}>
          Telefone (opcional)
          <input
            className={input}
            type="tel"
            name="phone"
            autoComplete="tel"
            maxLength={30}
            aria-describedby="lookup-status"
            value={values.phone}
            onChange={(event) => {
              const field = event.currentTarget
              maskCrmPhone(field)
              search('phone', field.value, crmPhoneKey(field.value))
            }}
          />
        </label>
        <label className={label}>
          E-mail (opcional)
          <input
            className={input}
            type="email"
            name="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={200}
            aria-describedby="lookup-status"
            value={values.email}
            onChange={(event) => {
              const field = event.currentTarget
              const value = field.value.trim()
              const valid = field.validity.valid && /\.[a-z]{2,}$/i.test(value)
              search('email', value, valid ? value.toLowerCase() : '')
            }}
          />
        </label>
        <p id="lookup-status" role="status" className="text-xs leading-5 text-[#bbb]">
          {lookupStatus(state)}
        </p>
        {(query?.kind === 'customer' || (!multiple && fill)) && (
          <button
            type="button"
            className={action}
            onClick={() =>
              setState((prev) =>
                prev.query?.kind === 'customer'
                  ? { manual: prev.manual }
                  : { ...prev, fill: undefined },
              )
            }
          >
            Desfazer preenchimento
          </button>
        )}
        {!multiple && !fill && result && result.matches.length > 0 && (
          <div className="grid min-w-0 gap-2" role="group" aria-label="Cadastros encontrados">
            {result.matches.map((item, index) => (
              <button
                key={index}
                type="button"
                className="grid min-w-0 gap-1 rounded-lg border border-tpc-border-strong bg-tpc-surface p-3 text-left text-[13px] hover:bg-tpc-elevated"
                onClick={() => {
                  plateRef.current?.setCustomValidity('')
                  setState((prev) => ({ ...prev, fill: fromMatch(item) }))
                }}
              >
                <strong>
                  {item.brand
                    ? [item.brand, item.model, item.year].join(' ')
                    : 'Sem veículo cadastrado'}
                  {byContact && item.brand && (
                    <span className="whitespace-nowrap font-mono">
                      {' '}
                      · {item.plate ? formatCrmPlate(item.plate) : 'Sem placa'}
                    </span>
                  )}
                </strong>
                <span className="text-[#bbb]">
                  {[
                    item.client,
                    query?.kind !== 'phone' && formatCrmPhone(item.phone),
                    query?.kind !== 'email' && item.email,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span className="text-[#ff9289]">
                  Usar cadastro {item.source === 'CRM' ? 'do CRM' : 'da Garagem'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      {lead?.vehicle && (
        <p className="text-xs leading-5 text-[#aaa]">
          Informado pelo cliente · {lead.vehicle} {lead.year}
        </p>
      )}
      <VehiclePicker
        current={values}
        records={vehicles}
        loadingMore={loadingMore}
        failed={state.failed}
        loadMore={() => {
          if (!byContact || !result?.truncated || loadingMore) return
          setState((prev) => ({
            ...prev,
            failed: false,
            loadingMore: true,
            query: { ...query, offset: result.matches.length },
          }))
        }}
        onChange={(vehicle) => edit('vehicle', vehicle)}
        onSelect={(selection) => {
          plateRef.current?.setCustomValidity('')
          setState((prev) => ({ ...prev, fill: selection }))
        }}
      />
    </>
  )
}
