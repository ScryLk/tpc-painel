import { AdminShell } from '@/components/layout/AdminShell'

export default function AdminLoading() {
  return (
    <AdminShell breadcrumbs={['CRM']}>
      <div className="mx-auto max-w-[1500px] space-y-5 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-48 animate-pulse rounded-lg bg-tpc-elevated" />
            <div className="h-3.5 w-32 animate-pulse rounded bg-tpc-surface" />
          </div>
          <div className="flex gap-2">
            <div className="h-10 w-10 animate-pulse rounded-lg bg-tpc-elevated" />
            <div className="h-10 w-32 animate-pulse rounded-lg bg-tpc-elevated" />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="h-36 animate-pulse rounded-xl border border-tpc-border bg-tpc-surface" />
          <div className="h-36 animate-pulse rounded-xl border border-tpc-border bg-tpc-surface" />
          <div className="h-36 animate-pulse rounded-xl border border-tpc-border bg-tpc-surface" />
        </div>
        <div className="h-80 animate-pulse rounded-xl border border-tpc-border bg-tpc-surface" />
      </div>
    </AdminShell>
  )
}
