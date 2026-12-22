'use client'

import { useEffect, useState } from 'react'
import { useApi } from '@/lib/api/client'
import { DEFAULT_CRM_DURATION } from '@tpc/lib/business'
import { CrmDateInput } from './CrmDateInput'
import { CrmSelect } from './CrmSelect'
import { CrmTimeInput } from './CrmTimeInput'
import { button, type Team, type Visit } from './sales-model'

type Availability = { available: string[]; occupied: string[]; pointsRequests: { morning: number; afternoon: number } }
type Props = { team: Team; dealId: string; visit?: Visit | null; revision: number; commercial?: boolean }

const durationLabel = (minutes: number) => minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}min` : ''}`
const fieldClass = 'grid min-w-0 gap-1.5 text-[13px] text-[#ccc]'

export function ReservationFields({ team, dealId, visit, revision, commercial = false }: Props) {
  const api = useApi()
  const activeVisit = visit?.status !== 'CANCELLED' ? visit : null
  const initialDay = activeVisit?.day && activeVisit.day >= team.today ? activeVisit.day : team.today
  const [day, setDay] = useState(initialDay)
  const [time, setTime] = useState(activeVisit?.time ?? '')
  const [duration, setDuration] = useState(activeVisit?.durationMinutes ?? DEFAULT_CRM_DURATION)
  const [technician, setTechnician] = useState(activeVisit?.technician?.id ?? '')
  const [status, setStatus] = useState(activeVisit?.status === 'CONFIRMED' || !commercial ? 'CONFIRMED' : 'PENDING')
  const [availability, setAvailability] = useState<Availability>()
  const [failed, setFailed] = useState(false)
  const [more, setMore] = useState(false)
  const durationOptions = Array.from(new Set([...Array.from({ length: 48 }, (_, i) => (i + 1) * 15), duration]))
    .sort((a, b) => a - b).map(value => ({ value: String(value), label: durationLabel(value) }))

  useEffect(() => {
    setAvailability(undefined)
    setFailed(false)
    if (!day || day < team.today) return
    const controller = new AbortController()
    const params = new URLSearchParams({ day, dealId, durationMinutes: String(duration) })
    if (technician) params.set('technicianId', technician)
    api.get<Availability>('/admin/crm/agenda/availability?' + params, controller.signal).then(result => {
      if (!controller.signal.aborted) setAvailability(result)
    }).catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [api, day, dealId, duration, technician, revision, team.today])

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={fieldClass}><span>Data da visita</span><CrmDateInput name="day" ariaLabel="Data da visita" defaultValue={initialDay} min={team.today} required onValueChange={setDay} /></div>
        <div className={fieldClass}><span>Duração estimada</span><CrmSelect name="durationMinutes" ariaLabel="Duração estimada" value={String(duration)} options={durationOptions} onChange={value => setDuration(Number(value))} required /></div>
      </div>
      <div className={fieldClass}>
        <span>Técnico (opcional)</span>
        <CrmSelect name="technicianId" ariaLabel="Técnico da visita" value={technician} onChange={setTechnician} options={[{ value:'', label:'Sem técnico definido' }, ...team.people.map(person => ({ value:person.id, label:person.name }))]} />
      </div>
      <div className={fieldClass}>
        <span>Horário (opcional)</span>
        <CrmTimeInput name="time" ariaLabel="Hora da visita" value={time} onValueChange={setTime} />
      </div>
      <div className="grid gap-2 rounded-lg border border-tpc-border bg-tpc-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#ccc]">Horários sugeridos</span>
          <button type="button" aria-pressed={!time} className={button + ' min-h-8 px-2 text-xs ' + (!time ? 'border-[#a33931] text-[#ff9289]' : '')} onClick={() => setTime('')}>Sem horário fixo</button>
        </div>
        {!day || day < team.today ? <p className="text-xs text-[#aaa]">Escolha uma data válida.</p> : failed ? <p role="alert" className="text-xs text-[#ff9289]">Não foi possível consultar os horários. Você pode informar um horário e confirmar.</p> : !availability ? <p role="status" className="text-xs text-[#aaa]">Consultando disponibilidade…</p> : (
          <>
            {availability.available.length ? <div className="grid grid-cols-3 gap-1.5 min-[400px]:grid-cols-4">
              {availability.available.slice(0, more ? undefined : 8).map(slot => <button type="button" key={slot} aria-pressed={time === slot} onClick={() => setTime(slot)} className={'min-h-9 rounded-md border px-1 font-mono text-xs ' + (time === slot ? 'border-tpc-red bg-tpc-red/15 text-[#ff9289]' : 'border-tpc-border bg-tpc-elevated text-[#ccc] hover:border-tpc-border-strong')}>{slot}</button>)}
            </div> : <p className="text-xs text-[#aaa]">Sem horário sugerido para esta duração. Escolha outra data ou registre sem horário fixo.</p>}
            {availability.available.length > 8 && <button type="button" className="justify-self-start text-xs text-[#ff9289] underline" onClick={() => setMore(value => !value)}>{more ? 'Mostrar menos' : 'Mostrar mais horários'}</button>}
            {!!time && availability.occupied.includes(time) && <p role="status" className="text-xs text-[#ff9289]">O horário selecionado está ocupado. Escolha uma alternativa.</p>}
            {(availability.pointsRequests.morning > 0 || availability.pointsRequests.afternoon > 0) && <p className="text-xs text-[#aaa]">Painel de pontos · {availability.pointsRequests.morning} pela manhã · {availability.pointsRequests.afternoon} à tarde.</p>}
          </>
        )}
        {!time && <p className="text-xs text-[#aaa]">A chamada seguirá a ordem de atendimento da oficina.</p>}
      </div>
      <div className={fieldClass}><span>Situação da reserva</span><CrmSelect name="status" ariaLabel="Situação da reserva" value={status} onChange={value => setStatus(value === 'PENDING' ? 'PENDING' : 'CONFIRMED')} options={[{ value:'PENDING', label:'Em confirmação' }, { value:'CONFIRMED', label:'Confirmada' }]} required /></div>
    </>
  )
}
