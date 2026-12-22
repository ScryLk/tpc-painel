export type OverviewPeriod = 'month' | '7d' | '30d'
export type Metric = 'leads' | 'quotes' | 'won' | 'amount'
export type Totals = Record<Metric, number>
export type OpenStage = 'QUALIFY' | 'EVALUATE' | 'QUOTE' | 'SENT' | 'NEGOTIATE'
export type Worklist = 'approval' | 'prepare' | 'send' | 'evaluate' | 'follow'
export type WorkPage = {
  items: { id: string; client: string; vehicle: string; service: string; assignee: string }[]
  next: number | null
}
export type TodayVisit = {
  id: string
  client: string
  vehicle: string
  time: string | null
  arrivedAt: string | null
  priority: boolean
  status: 'queue' | 'active' | 'expected' | 'pending' | 'done'
}
export type CrmOverview = {
  period: OverviewPeriod
  updatedAt: string
  today: string
  series: { day: string; previousDay: string; current: Totals; previous: Totals }[]
  stages: Record<OpenStage, number>
  pending: Record<Worklist | 'leads', number>
  workshop: {
    priority: boolean
    counts: Record<TodayVisit['status'], number>
    visits: TodayVisit[]
  }
}
