import { debt, prudentContribution } from './finance'
import { isIsoDate, money, roundMoney } from './model'
import type { EntityId, Family, Goal, Page, PlanningData, Task } from './model'

export type Command =
  | { type: 'collect'; id: EntityId; scope?: 'family' | 'student'; date?: string }
  | { type: 'remind' | 'openCase' | 'withdraw'; id: EntityId }
  | { type: 'agreement'; id: EntityId; installments: number }
  | { type: 'discount'; id: EntityId; percent: number }
  | { type: 'payBill'; index: number }
  | { type: 'createGoal'; name: string; target: number; date: string }
  | { type: 'editGoal' | 'contribute'; index: number; amount: number }
  | { type: 'createTask'; name: string; category: string; page: Page }
  | { type: 'toggleTask'; index: number; done: boolean }
  | { type: 'assignTask'; index: number; owner: string }
  | { type: 'setReserve'; amount: number }

export type DomainEvent =
  | { type: 'family.paymentRecorded'; familyId: EntityId; amount: number }
  | { type: 'family.reminderSimulated' | 'family.agreementProposed' | 'family.caseOpened' | 'family.discountApproved' | 'family.withdrawalConfirmed'; familyId: EntityId }
  | { type: 'task.created'; module: Page }

export interface Outcome {
  data: PlanningData
  message?: string
  event?: DomainEvent
}

const demoLog = (text: string, family: Family) => ['18 feb · ' + text, ...family.logs]
const validAmount = (value: number) => Number.isFinite(value) && value <= Number.MAX_SAFE_INTEGER / 100
const updateAt = <T>(items: T[], index: number, value: T) =>
  items.map((item, position) => position === index ? value : item)

function addTask(data: PlanningData, name: string, cat: string, page: Page): PlanningData {
  const task: Task = { name, cat, page, priority: 'Media', owner: 'Administración', date: '2027-02-25', done: false }
  return { ...data, tasks: [...data.tasks, task] }
}

function familyAction(data: PlanningData, command: Extract<Command, { id: EntityId }>): Outcome {
  const index = data.families.findIndex(family => family.id === command.id)
  const family = data.families[index]
  if (!family) return { data, message: 'Familia no encontrada' }
  const id = family.id
  const amount = debt(family)
  const saveFamily = (changes: Partial<Family>) => ({
    ...data, families: updateAt(data.families, index, { ...family, ...changes }),
  })

  switch (command.type) {
    case 'collect':
      if (!amount) return { data, message: 'No hay saldo pendiente' }
      return {
        data: {
          ...saveFamily({ old: 0, status: 'Pagada', agreement: 0, logs: demoLog('Pago registrado ' + money(amount), family) }),
          cash: roundMoney(data.cash + amount),
        },
        message: 'Pago registrado: ' + money(amount),
        event: { type: 'family.paymentRecorded', familyId: id, amount },
      }
    case 'remind':
      return {
        data: addTask(saveFamily({ logs: demoLog('Recordatorio ' + family.channel + ' simulado (sin envío real)', family) }),
          'Verificar respuesta · ' + family.name, 'Cobranzas', 'pensiones'),
        message: 'Recordatorio simulado y tarea creada',
        event: { type: 'family.reminderSimulated', familyId: id },
      }
    case 'agreement':
      if (!amount) return { data, message: 'No hay saldo pendiente' }
      if (!Number.isInteger(command.installments) || command.installments < 1 || command.installments > 12)
        return { data, message: 'Ingresa entre 1 y 12 cuotas' }
      return {
        data: addTask(saveFamily({ agreement: command.installments, logs: demoLog('Acuerdo propuesto en ' + command.installments + ' cuotas', family) }),
          'Confirmar acuerdo · ' + family.name, 'Cobranzas', 'pensiones'),
        message: 'Propuesta registrada; no se ha recibido dinero',
        event: { type: 'family.agreementProposed', familyId: id },
      }
    case 'openCase':
      if (family.case) return { data }
      return {
        data: addTask(saveFamily({ case: 'Revisión solicitada' }), 'Revisar permanencia · ' + family.name, 'Retención', 'retencion'),
        event: { type: 'family.caseOpened', familyId: id },
      }
    case 'discount':
      if (!family.active) return { data, message: 'El estudiante tiene un retiro confirmado' }
      if (!Number.isFinite(command.percent) || command.percent < 0 || command.percent > 100)
        return { data, message: 'Ingresa un descuento entre 0 y 100 %' }
      return {
        data: addTask(saveFamily({ discount: command.percent, case: 'Facilidad aprobada', logs: demoLog('Descuento futuro ' + command.percent + '%', family) }),
          'Revisar facilidad · ' + family.name, 'Retención', 'retencion'),
        message: 'Facilidad aplicada a previsiones futuras',
        event: { type: 'family.discountApproved', familyId: id },
      }
    case 'withdraw':
      if (!family.active) return { data }
      return {
        data: saveFamily({ active: false, case: 'Retiro confirmado' }),
        message: 'Retiro registrado y previsión actualizada',
        event: { type: 'family.withdrawalConfirmed', familyId: id },
      }
  }
}

export function applyCommand(data: PlanningData, command: Command): Outcome {
  if ('id' in command) return familyAction(data, command)
  switch (command.type) {
    case 'payBill': {
      const bill = data.bills[command.index]
      if (!bill || bill[3]) return { data }
      if (data.cash < bill[1]) return { data, message: 'Saldo insuficiente' }
      return {
        data: {
          ...data, cash: roundMoney(data.cash - bill[1]),
          bills: updateAt(data.bills, command.index, [bill[0], bill[1], bill[2], true]),
        },
        message: 'Pago registrado en la demostración',
      }
    }
    case 'createGoal': {
      const name = command.name.trim()
      const target = roundMoney(command.target)
      if (!name || !validAmount(target) || target <= 0 || !isIsoDate(command.date))
        return { data, message: 'Completa el nombre, el objetivo y una fecha válida' }
      const goal: Goal = { name, target, saved: 0, date: command.date }
      return { data: { ...data, goals: [...data.goals, goal] }, message: 'Meta creada' }
    }
    case 'editGoal':
    case 'contribute': {
      const goal = data.goals[command.index]
      if (!goal) return { data }
      const amount = roundMoney(command.amount)
      if (command.type === 'editGoal') {
        if (!validAmount(amount) || amount <= 0 || amount < goal.saved)
          return { data, message: 'El objetivo debe ser positivo y cubrir el aporte acumulado' }
        return {
          data: { ...data, goals: updateAt(data.goals, command.index, { ...goal, target: amount }) },
          message: 'Meta actualizada',
        }
      }
      const max = Math.min(prudentContribution(data), roundMoney(goal.target - goal.saved))
      if (max <= 0) return { data, message: 'No hay capacidad prudente adicional en el escenario base' }
      if (!validAmount(amount) || amount <= 0 || amount > max)
        return { data, message: 'Aporte fuera del límite disponible' }
      return {
        data: { ...data, goals: updateAt(data.goals, command.index, { ...goal, saved: roundMoney(goal.saved + amount) }) },
        message: 'Recursos asignados',
      }
    }
    case 'createTask': {
      const name = command.name.trim()
      if (!name) return { data, message: 'Ingresa un nombre para la tarea' }
      return {
        data: addTask(data, name, command.category, command.page),
        message: command.page === 'prevision' ? 'Tarea de contingencia creada' : 'Tarea creada',
        event: { type: 'task.created', module: command.page },
      }
    }
    case 'toggleTask':
    case 'assignTask': {
      const task = data.tasks[command.index]
      if (!task) return { data }
      if (command.type === 'toggleTask')
        return { data: { ...data, tasks: updateAt(data.tasks, command.index, { ...task, done: command.done }) } }
      const owner = command.owner.trim()
      if (!owner) return { data, message: 'Ingresa el nombre del responsable' }
      return {
        data: { ...data, tasks: updateAt(data.tasks, command.index, { ...task, owner }) },
        message: 'Responsable actualizado',
      }
    }
    case 'setReserve': {
      const reserve = roundMoney(command.amount)
      if (!validAmount(reserve) || reserve < 0) return { data, message: 'Ingresa una reserva válida' }
      if (reserve === data.reserve) return { data }
      return { data: { ...data, reserve }, message: 'Reserva actualizada' }
    }
  }
}
