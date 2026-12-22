'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { CrmViewCriteria, CrmViewMode } from '@tpc/lib/business'
import { useApi } from '@/lib/api/client'
import { CrmSelect } from './CrmSelect'
import { button, input, primary } from './sales-model'
import { Icon } from './Icon'

export type SavedView = { id: string; name: string; criteria: CrmViewCriteria; mode: CrmViewMode; active: boolean }

export function SavedViews({ criteria, mode, autoApply, onApply }: { criteria: CrmViewCriteria; mode: CrmViewMode; autoApply: boolean; onApply: (view: SavedView | null) => void }) {
  const api = useApi()
  const [views, setViews] = useState<SavedView[]>([])
  const [selected, setSelected] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [includeSearch, setIncludeSearch] = useState(false)
  const [name, setName] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const modal = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const attempt = useRef<{ signature: string; id: string } | null>(null)
  const apply = useRef(onApply)
  apply.current = onApply
  const initial = useRef(autoApply)
  const active = views.find(v => v.id === selected)
  useEffect(() => {
    const controller = new AbortController()
    api.get<{ views: SavedView[] }>('/admin/crm/views', controller.signal).then(result => {
      if (controller.signal.aborted) return
      setViews(result.views)
      setLoaded(true)
      const view = result.views.find(v => v.active)
      if (view && initial.current) { setSelected(view.id); apply.current(view) }
    }).catch(() => {
      if (!controller.signal.aborted) setError('Não foi possível consultar as visões salvas.')
    })
    return () => controller.abort()
  }, [api])

  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await action() }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar a visão.') }
    finally { lock.current = false; setBusy(false) }
  }

  function select(id: string) {
    void run(async () => {
      const view = await api.post<SavedView | null>('/admin/crm/views/activate', { id: id || null })
      setSelected(id)
      apply.current(view)
    })
  }

  function save(event: FormEvent, update: boolean) {
    event.preventDefault()
    if (!name.trim()) return
    const payload = { name: name.trim(), criteria: includeSearch ? criteria : { ...criteria, query: '' }, mode }
    const signature = JSON.stringify(payload)
    if (attempt.current?.signature !== signature) attempt.current = { signature, id: crypto.randomUUID() }
    const id = attempt.current.id
    void run(async () => {
      const view = update && active
        ? await api.put<SavedView>('/admin/crm/views/' + active.id, payload)
        : await api.post<SavedView>('/admin/crm/views', { id, ...payload })
      setViews(previous => [...previous.filter(v => v.id !== view.id).map(v => ({ ...v, active: false })), view].sort((a,b) => a.name.localeCompare(b.name)))
      setSelected(view.id)
      attempt.current = null
      modal.current?.close()
    })
  }
  const dirty = active && (JSON.stringify(active.criteria) !== JSON.stringify(criteria) || active.mode !== mode)
  return <div className="sales-views flex min-w-0 max-w-[220px] shrink-0 flex-wrap items-center gap-2">
    <CrmSelect
      variant="button"
      className="sales-bookmark" compactIcon="bookmark"
      highlighted={!!active}
      ariaLabel="Visões salvas"
      value={selected}
      disabled={!loaded || busy}
      onChange={select}
      options={[
        { value: '', label: 'Visões salvas', icon: 'bookmark' },
        ...views.map(v => ({
          value: v.id,
          label: v.name + (v.id === selected && dirty ? ' *' : ''),
          icon: v.mode === 'kanban' ? 'board' as const : 'list' as const,
        })),
      ]}
      action={{ label: active ? 'Salvar ou gerenciar visão' : 'Salvar visão atual', onClick: () => {
        setIncludeSearch(false)
        setName(active?.name ?? '')
        setConfirmDelete(false)
        setError('')
        modal.current?.showModal()
      } }}
    />
    {error && !modal.current?.open && <span role="alert" className="text-xs text-[#ff998d]">{error}</span>}
    <dialog ref={modal} aria-labelledby="saved-view-title" onCancel={e => { if (busy) e.preventDefault() }} className="m-auto w-[calc(100%_-_2rem)] max-w-[420px] rounded-xl border border-tpc-border-strong bg-[#101010] p-5 text-tpc-text backdrop:bg-black/70">
      <div className="mb-4 flex items-center justify-between"><h2 id="saved-view-title" className="font-semibold">Salvar visualização</h2><button className={button} aria-label="Fechar visualização" disabled={busy} onClick={() => modal.current?.close()}><Icon name="close" /></button></div>
      <form className="grid gap-3" onSubmit={e => save(e, false)}>
        <p className="text-xs text-[#aaa]">Salve os filtros, a ordenação e o formato atual para recuperar ao abrir o funil.</p>
        {criteria.query && (
          <button type="button" aria-pressed={includeSearch} disabled={busy} className={button + ' aria-pressed:border-[#ff9289]'} onClick={() => setIncludeSearch(!includeSearch)}>
            <Icon name={includeSearch ? 'tick' : 'search'} /> {includeSearch ? 'Busca incluída na visão' : 'Incluir também o termo pesquisado'}
          </button>
        )}
        <label className="grid gap-1.5 text-sm text-[#ccc]">Nome da visão<input className={input} value={name} onChange={e => setName(e.target.value)} maxLength={60} required disabled={busy} /></label>
        {error && <p role="alert" className="text-xs text-[#ff998d]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          {active && <button className={button} type="button" disabled={busy || !name.trim()} onClick={e => save(e, true)}>Atualizar visão</button>}
          <button className={primary} type="submit" disabled={busy || !name.trim()}>Salvar nova visão</button>
        </div>
        {active && <button type="button" disabled={busy} className="justify-self-start text-sm text-[#ff9289] underline" onClick={() => {
          if (!confirmDelete) { setConfirmDelete(true); return }
          void run(async () => {
            await api.del('/admin/crm/views/' + active.id)
            setViews(previous => previous.filter(v => v.id !== active.id))
            setSelected('')
            modal.current?.close()
          })
        }}>{confirmDelete ? 'Confirmar remoção da visão' : 'Remover visão selecionada'}</button>}
      </form>
    </dialog>
  </div>
}
