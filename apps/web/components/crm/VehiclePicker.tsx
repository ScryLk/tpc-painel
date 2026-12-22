'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { CrmSelect } from './CrmSelect'
import { formatCrmPhone } from './phone'
import { formatCrmPlate, maskCrmPlate } from './plate'
import { fromMatch, type Draft, type Lookup, type Match } from './plate-lookup'
import { button, input, primary, validVehicle, type VehicleDraft } from './sales-model'
import { VehicleFields } from './VehicleFields'
import { contactKey, currentVehicle, existingPlate, vehicleContacts } from './vehicle-options'

type Props = {
  current: Draft
  records?: Lookup
  loadingMore?: boolean
  failed?: boolean
  loadMore: () => void
  onChange: (vehicle: VehicleDraft) => void
  onSelect: (selection: Partial<Draft>) => void
}

const link = 'min-h-10 text-[13px] font-medium text-[#ff9289] hover:underline'
const empty = { brand: '', model: '', year: '' }

export function VehiclePicker(props: Props) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const { brand, model, year } = props.current.vehicle
  const summary = [brand, model, year].filter(Boolean).join(' ')
  const count = props.records?.matches.filter((item) => item.brand).length ?? 0

  return (
    <>
      <div className="grid min-w-0 gap-1.5">
        <span id={id + '-label'} className="text-[13px] text-[#ccc]">
          Veículo
        </span>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-labelledby={id + '-label ' + id + '-value'}
          className={input + ' flex items-center gap-2.5 text-left hover:border-[#777]'}
          onClick={(event) => {
            // O diálogo devolve o foco a este botão ao fechar, inclusive após um toque.
            event.currentTarget.focus({ preventScroll: true })
            setOpen(true)
          }}
        >
          <Icon name="car" size={18} />
          <span
            id={id + '-value'}
            className={'min-w-0 flex-1 truncate ' + (summary ? '' : 'text-[#999]')}
            title={summary || undefined}
          >
            {summary || 'Selecionar veículo'}
          </span>
          {count > 1 && (
            <span className="shrink-0 text-xs text-[#ff9289]">
              {summary ? 'Trocar' : count + (props.records?.truncated ? '+' : '') + ' opções'}
            </span>
          )}
          <Icon name="chevron" />
        </button>
        <input type="hidden" name="brand" value={brand} />
        <input type="hidden" name="model" value={model} />
        <input type="hidden" name="year" value={year} />
      </div>
      {open &&
        createPortal(<VehicleDialog {...props} close={() => setOpen(false)} />, document.body)}
    </>
  )
}

function VehicleDialog({
  current,
  records,
  loadingMore,
  failed,
  loadMore,
  onChange,
  onSelect,
  close,
}: Props & { close: () => void }) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const matches = records?.matches ?? []
  const owners = vehicleContacts(matches)
  // A consulta pode terminar com a janela aberta. Preserve a edição já iniciada.
  const [step, setMode] = useState<'list' | 'add' | 'edit'>()
  const mode = step ?? (records ? 'list' : 'edit')
  const [choice, setSelected] = useState<Match>()
  const selected = choice ?? currentVehicle(matches, current)
  const [draft, setDraft] = useState(current.vehicle)
  const [plate, setPlate] = useState('')
  const [owner, setOwner] = useState('')
  const duplicate = mode === 'add' && existingPlate(matches, plate)
  const valid =
    mode === 'list'
      ? !!selected
      : validVehicle(draft) && (mode !== 'add' || (!!owner && !duplicate))

  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    return () => modal.close()
  }, [])
  useEffect(() => {
    title.current?.focus()
  }, [mode])

  function addVehicle(item?: Match) {
    setDraft(empty)
    setPlate('')
    setOwner(item ? contactKey(item) : owners.has(contactKey(current)) ? contactKey(current) : '')
    setMode('add')
  }

  function confirm() {
    if (!valid) return
    if (mode === 'list') {
      if (!selected) return
      if (!selected.brand) return addVehicle(selected)
      onSelect(fromMatch(selected))
    } else {
      const vehicle = { brand: draft.brand.trim(), model: draft.model.trim(), year: draft.year }
      if (mode === 'edit') onChange(vehicle)
      else {
        const customer = owners.get(owner)
        const contact = customer
          ? fromMatch(customer)
          : { client: current.client, email: current.email, phone: current.phone }
        onSelect({ ...contact, vehicle, plate })
      }
    }
    dialog.current?.close()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      className="m-auto w-[calc(100%-1.5rem)] max-w-[520px] max-h-none overflow-hidden rounded-2xl border border-tpc-border-strong bg-[#0b0b0b] p-0 text-sm text-tpc-text shadow-2xl backdrop:bg-black/75"
      onClose={(event) => {
        event.stopPropagation()
        if (!event.currentTarget.open) close()
      }}
    >
      <form
        className="flex max-h-[calc(100dvh-2rem)] flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          confirm()
        }}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-tpc-border px-4 py-3 sm:px-5">
          <h3
            ref={title}
            tabIndex={-1}
            id={id}
            className="flex items-center gap-2.5 text-base font-semibold outline-none"
          >
            <Icon name="car" size={20} />
            {mode === 'add' ? 'Novo veículo' : 'Selecionar veículo'}
          </h3>
          <button
            type="button"
            className="grid size-10 place-items-center rounded-lg hover:bg-tpc-elevated"
            aria-label="Fechar seleção de veículo"
            onClick={() => dialog.current?.close()}
          >
            <Icon name="close" size={20} />
          </button>
        </header>
        <div key={mode} className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {mode === 'list' ? (
            <div className="grid min-w-0 gap-3">
              <fieldset className="grid min-w-0 gap-2">
                <legend className="mb-3 max-w-full text-[13px] text-[#bbb] [overflow-wrap:anywhere]">
                  {owners.size === 1
                    ? 'Veículos de ' + matches[0]?.client
                    : 'Escolha o cliente e o veículo'}
                </legend>
                {matches.map((item, index) => (
                  <label
                    key={index}
                    className={
                      'flex min-w-0 cursor-pointer items-center gap-3 rounded-xl border p-3 focus-within:ring-2 focus-within:ring-white ' +
                      (selected === item
                        ? 'border-tpc-red bg-tpc-red/10'
                        : 'border-tpc-border-strong bg-tpc-surface hover:bg-tpc-elevated')
                    }
                  >
                    <input
                      type="radio"
                      name="registeredVehicle"
                      className="peer sr-only"
                      checked={selected === item}
                      onChange={() => setSelected(item)}
                    />
                    <span aria-hidden="true" className="grid size-[18px] shrink-0 place-items-center rounded-full border border-[#777] bg-[#121212] peer-checked:border-[#cf352a] peer-checked:[&>span]:opacity-100">
                      <span className="size-2.5 rounded-full bg-[#e1261c] opacity-0" />
                    </span>
                    <span className="grid min-w-0 flex-1 gap-1 [overflow-wrap:anywhere]">
                      <strong className="font-semibold">
                        {item.brand
                          ? [item.brand, item.model, item.year].join(' ')
                          : 'Sem veículo cadastrado'}
                      </strong>
                      <span className="text-xs text-[#bbb]">
                        {item.plate ? (
                          <span className="font-mono text-tpc-text">
                            {formatCrmPlate(item.plate)}
                          </span>
                        ) : (
                          'Sem placa'
                        )}{' '}
                        · {item.source}
                      </span>
                      {owners.size > 1 && (
                        <span className="text-xs text-[#ccc]">
                          {[item.client, formatCrmPhone(item.phone), item.email]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </fieldset>
              {records?.truncated && (
                <button className={link} type="button" disabled={loadingMore} onClick={loadMore}>
                  {loadingMore ? 'Buscando…' : failed ? 'Tentar novamente' : 'Ver mais cadastros'}
                </button>
              )}
              {validVehicle(current.vehicle) && (
                <button
                  type="button"
                  className={link + ' justify-self-start'}
                  onClick={() => {
                    setDraft(current.vehicle)
                    setMode('edit')
                  }}
                >
                  Editar veículo atual
                </button>
              )}
              <button
                type="button"
                className={button + ' w-full'}
                onClick={() => addVehicle(selected)}
              >
                <Icon name="plus" /> Adicionar novo veículo
              </button>
            </div>
          ) : (
            <div className="grid min-w-0 gap-3">
              {records && (
                <button
                  type="button"
                  className={link + ' justify-self-start'}
                  onClick={() => setMode('list')}
                >
                  ← Voltar aos veículos
                </button>
              )}
              {mode === 'add' && (
                <>
                  {owners.size === 1 && owners.has(contactKey(current)) ? (
                    <p className="text-[13px] text-[#ccc] [overflow-wrap:anywhere]">
                      Cliente · {current.client}
                    </p>
                  ) : (
                    <div className="grid min-w-0 gap-1.5 text-[13px] text-[#ccc]">
                      <span>Cliente</span>
                      <CrmSelect
                        ariaLabel="Cliente"
                        placeholder="Selecione o cliente"
                        value={owner}
                        onChange={setOwner}
                        required
                        options={[
                          ...(!owners.has(contactKey(current)) && current.client.trim()
                            ? [{ value: 'current', label: `${current.client} (ficha atual)` }]
                            : []),
                          ...Array.from(owners, ([key, item]) => ({
                            value: key,
                            label: [item.client, formatCrmPhone(item.phone), item.email]
                              .filter(Boolean)
                              .join(' · '),
                          })),
                        ]}
                      />
                    </div>
                  )}
                  <label className="grid min-w-0 gap-1.5 text-[13px] text-[#ccc]">
                    Placa do novo veículo (opcional)
                    <input
                      className={input}
                      value={plate}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      pattern="[A-Z]{3}(-[0-9]{4}|[0-9][A-Z][0-9]{2})"
                      placeholder="ABC-1234 ou ABC1D23"
                      onChange={(event) => {
                        maskCrmPlate(event.currentTarget)
                        setPlate(event.currentTarget.value)
                      }}
                    />
                  </label>
                  {duplicate && (
                    <p role="alert" className="text-[13px] text-[#ff9289]">
                      Essa placa já está na lista. Volte para selecionar o veículo.
                    </p>
                  )}
                </>
              )}
              <VehicleFields
                draft={draft}
                setDraft={(next) => {
                  setMode(mode)
                  setDraft(next)
                }}
              />
            </div>
          )}
        </div>
        <footer className="flex shrink-0 justify-end gap-2 border-t border-tpc-border p-4 sm:px-5">
          <button type="button" className={button} onClick={() => dialog.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className={primary} disabled={!valid}>
            Confirmar veículo
          </button>
        </footer>
      </form>
    </dialog>
  )
}
