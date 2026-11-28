export const pages = [
  'inicio', 'pensiones', 'retencion', 'presupuesto', 'prevision', 'metas', 'alertas', 'datos', 'config',
] as const
export type Page = typeof pages[number]

export const courses = [
  '1.º Básica', '2.º Básica', '3.º Básica', '4.º Básica', '5.º Básica',
  '6.º Básica', '7.º Básica', '8.º Básica', '9.º Básica', '10.º Básica',
] as const
export const paymentStatuses = ['Pagada', 'Pendiente', 'En mora'] as const
export const channels = ['WhatsApp', 'Correo', 'Llamada'] as const
export type PaymentStatus = typeof paymentStatuses[number]
export type EntityId = number | string
export interface Representative {
  name: string
  phone: string
  email: string
  address: string
  channel: typeof channels[number]
}

export interface Family {
  id: EntityId
  familyId?: string
  name: string
  student: string
  rep: string
  phone: string
  email: string
  address: string
  channel: typeof channels[number]
  course: typeof courses[number]
  status: PaymentStatus
  old: number
  rec: boolean
  fee: number
  currentBalance?: number
  active: boolean
  case: string
  discount: number
  logs: string[]
  agreement: number
  familyOutstanding?: number
  agreementBalance?: number
  representatives?: Representative[]
  history?: { month: string; dueOn: string; balance: number; status: PaymentStatus }[]
}

// La tupla coincide con el formato de respaldo de Horizonte v2.
export type Bill = [name: string, amount: number, dueDay: number | string, paid: boolean, id?: string]
export interface Goal { id?: string; name: string; target: number; saved: number; date: string }
export interface Task {
  id?: string
  name: string
  cat: string
  priority: 'Alta' | 'Media'
  owner: string
  date: string
  done: boolean
  page: Page
}
export interface PlanningData {
  cash: number
  reserve: number
  families: Family[]
  bills: Bill[]
  goals: Goal[]
  tasks: Task[]
  courses?: string[]
  asOf?: string
  institution?: string
  financial?: import('./finance').FinancialSnapshot
  scenarios?: { id: string; name: string; inputs: import('./finance').Scenario }[]
}

export type EntityMode = 'familias' | 'estudiantes'
export type StatusFilter = '' | PaymentStatus | 'Recurrente'
export interface CollectionFilters {
  mode: EntityMode
  query: string
  course: string
  status: StatusFilter
}

export const nominalFee = 180
export const monthlyExpenses = 41_000
export const collectionMonths = ['Sep', 'Oct', 'Nov', 'Dic', 'Ene', 'Feb'] as const
export const forecastMonths = ['Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago'] as const
export const forecastTuitionMonths = 4

export const roundMoney = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100
const currency = new Intl.NumberFormat('es-EC', {
  style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2,
})
export const money = (amount: number) => currency.format(roundMoney(amount))

export function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value
}
