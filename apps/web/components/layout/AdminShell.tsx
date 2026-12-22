'use client'

import { useAuth, useClerk } from '@clerk/nextjs'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { TPCLogo, cn } from '@tpc/ui'
import { TaskReminders } from '../crm/TaskReminders'

interface AdminShellProps {
  breadcrumbs?: string[]
  user?: { firstName: string; initials: string; role: string }
  children: ReactNode
}

type AdminIcon =
  'calendar' | 'overview' | 'crm' | 'inbox' | 'users' | 'tool' | 'package' | 'megaphone'

interface NavItem {
  id: string
  label: string
  href: string
  icon: AdminIcon
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'CRM',
    items: [
      { id: 'resumo', label: 'Início', href: '/admin/resumo', icon: 'overview' },
      { id: 'crm', label: 'Oportunidades', href: '/admin/crm', icon: 'crm' },
      { id: 'leads', label: 'Atendimentos', href: '/admin/leads', icon: 'inbox' },
      { id: 'agenda', label: 'Agenda da oficina', href: '/admin/agenda', icon: 'calendar' },
    ],
  },
  {
    title: 'Administração',
    items: [
      { id: 'usuarios', label: 'Usuários', href: '/admin/usuarios', icon: 'users' },
      { id: 'marketing', label: 'Marketing', href: '/admin/marketing', icon: 'megaphone' },
    ],
  },
  {
    title: 'Painel de pontos',
    items: [
      { id: 'servicos', label: 'Serviços', href: '/admin/servicos', icon: 'tool' },
      { id: 'pacotes', label: 'Pacotes', href: '/admin/pacotes', icon: 'package' },
    ],
  },
]

export const AdminShell = ({ breadcrumbs = ['Admin'], user, children }: AdminShellProps) => {
  useSessionInvalidationGuard()
  return (
    <div className="tpc-panel flex h-dvh w-full bg-tpc-bg text-tpc-text">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopBar breadcrumbs={breadcrumbs} user={user} />
        <main className="tpc-scroll relative flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  )
}

// Espelha o guard do ClientShell. Quando isSignedIn flipa pra false
// (sessão revogada server-side), dispara signOut local + redirect.
const useSessionInvalidationGuard = () => {
  const { isLoaded, isSignedIn } = useAuth()
  const clerk = useClerk()
  const triggered = useRef(false)
  useEffect(() => {
    if (!isLoaded) return
    if (isSignedIn) return
    if (triggered.current) return
    triggered.current = true
    void clerk.signOut({ redirectUrl: '/sign-in' })
  }, [isLoaded, isSignedIn, clerk])
}

const AdminSidebar = ({ close }: { close?: () => void }) => {
  const pathname = usePathname() ?? ''
  return (
    <aside
      className={cn(
        'h-full w-[240px] flex-shrink-0 flex-col overflow-y-auto border-r border-tpc-border bg-tpc-surface py-5',
        close ? 'flex' : 'hidden lg:flex',
      )}
    >
      <div className="flex items-center justify-between border-b border-tpc-border px-5 pb-5">
        <TPCLogo size={40} />
        {close ? (
          <button
            type="button"
            aria-label="Fechar navegação"
            onClick={close}
            className="grid size-10 place-items-center rounded-lg hover:bg-tpc-elevated"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M6 18 18 6" />
            </svg>
          </button>
        ) : (
          <span className="rounded-md border border-tpc-red/40 bg-tpc-red/10 px-2 py-[3px] font-mono text-xs font-bold uppercase tracking-[0.05em] text-[#ff786e]">
            Admin
          </span>
        )}
      </div>

      <nav className="tpc-scroll flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
        {NAV_GROUPS.map(({ title, items }) => (
          <div key={title} className="mb-5">
            <h2 className="px-3 py-2 font-mono text-xs font-medium uppercase tracking-widest text-[#999]">
              {title}
            </h2>
            {items.map((item) => (
              <SideNavItem
                key={item.id}
                item={item}
                close={close}
                active={pathname === item.href || pathname.startsWith(item.href + '/')}
              />
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-tpc-border px-5 py-3">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 text-xs text-tpc-text-secondary transition hover:text-tpc-text"
        >
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Painel de pontos
        </Link>
      </div>
    </aside>
  )
}

const SideNavItem = ({
  item,
  active,
  close,
}: {
  close?: () => void
  item: NavItem
  active: boolean
}) => {
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      onClick={close}
      className={cn(
        'flex items-center gap-2.5 rounded-lg px-3 py-3 lg:py-2.5 text-[13px] font-medium transition',
        active
          ? 'bg-tpc-red/12 text-tpc-text [&>svg]:text-[#ff7268]'
          : 'text-[#aaa] hover:bg-tpc-elevated hover:text-tpc-text',
      )}
    >
      <NavIcon kind={item.icon} />
      {item.label}
    </Link>
  )
}

const NavIcon = ({ kind }: { kind: AdminIcon }) => {
  const common = {
    width: 15,
    height: 15,
    viewBox: '0 0 24 24',
    fill: 'none' as const,
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  if (kind === 'calendar')
    return (
      <svg {...common}>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M7 3v4m10-4v4M3 10h18M8 15h3" />
      </svg>
    )
  if (kind === 'overview') {
    return (
      <svg {...common}>
        <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
      </svg>
    )
  }
  if (kind === 'crm') {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="M8 8v8m4-8v4m4-4v6" />
      </svg>
    )
  }
  if (kind === 'inbox') {
    return (
      <svg {...common}>
        <path d="M22 12h-6l-2 3h-4l-2-3H2" />
        <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
      </svg>
    )
  }
  if (kind === 'users') {
    return (
      <svg {...common}>
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    )
  }
  if (kind === 'tool') {
    return (
      <svg {...common}>
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      </svg>
    )
  }
  if (kind === 'package') {
    return (
      <svg {...common}>
        <path d="M16.5 9.4l-9-5.19" />
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        <path d="M3.27 6.96L12 12.01l8.73-5.05" />
        <path d="M12 22.08V12" />
      </svg>
    )
  }
  if (kind === 'megaphone') {
    return (
      <svg {...common}>
        <path d="M3 11l18-8v18l-18-8z" />
        <path d="M11 11.5V20" />
        <path d="M3 11v2a4 4 0 0 0 4 4h4" />
      </svg>
    )
  }
  return null
}

const AdminTopBar = ({
  breadcrumbs,
  user,
}: {
  breadcrumbs: string[]
  user?: AdminShellProps['user']
}) => {
  const menu = useRef<HTMLDialogElement>(null)
  return (
    <header className="flex h-[58px] flex-shrink-0 items-center justify-between border-b border-tpc-border bg-tpc-bg px-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2 text-[13px]">
        <button
          type="button"
          aria-label="Abrir navegação"
          aria-haspopup="dialog"
          className="grid size-10 shrink-0 place-items-center lg:hidden"
          onClick={() => menu.current?.showModal()}
        >
          <svg
            aria-hidden
            width="20"
            height="20"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 6h18M3 12h18M3 18h18" />
          </svg>
        </button>
        <dialog
          ref={menu}
          aria-label="Navegação administrativa"
          className="m-0 h-dvh max-h-none max-w-full bg-tpc-bg text-tpc-text backdrop:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget) menu.current?.close()
          }}
        >
          <AdminSidebar close={() => menu.current?.close()} />
        </dialog>
        {breadcrumbs.map((crumb, i) => (
          <span key={crumb} className="flex min-w-0 items-center gap-2">
            {i > 0 && <span className="text-tpc-text-tertiary">/</span>}
            <span
              className={cn(
                'truncate',
                i === breadcrumbs.length - 1
                  ? 'font-semibold tracking-tight text-tpc-text'
                  : 'text-tpc-text-secondary',
              )}
            >
              {crumb}
            </span>
          </span>
        ))}
      </div>

      {user && <div className="flex shrink-0 items-center gap-1"><TaskReminders /><AdminUserMenu user={user} /></div>}
    </header>
  )
}

const AdminUserMenu = ({ user }: { user: NonNullable<AdminShellProps['user']> }) => {
  const clerk = useClerk()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    await clerk.signOut({ redirectUrl: '/sign-in' })
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full px-1 py-1 text-[12px] text-tpc-text-secondary transition',
          open ? 'bg-tpc-elevated' : 'hover:bg-tpc-elevated',
        )}
      >
        <span className="sr-only">Abrir menu da conta de </span>
        <span className="hidden max-w-32 truncate pl-2 sm:block">{user.firstName}</span>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-tpc-elevated text-xs font-semibold text-tpc-text">
          {user.initials}
        </div>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-2 flex w-[200px] flex-col overflow-hidden rounded-xl border border-tpc-border bg-tpc-bg py-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
        >
          <Link
            href="/perfil"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-3.5 py-2 text-[13px] text-tpc-text-secondary transition hover:bg-tpc-surface hover:text-tpc-text"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            Ver perfil
          </Link>
          <div className="my-1 h-px bg-tpc-border" />
          <button
            type="button"
            role="menuitem"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-tpc-text-secondary transition hover:bg-tpc-surface hover:text-tpc-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            {signingOut ? 'Saindo…' : 'Sair da conta'}
          </button>
        </div>
      )}
    </div>
  )
}
