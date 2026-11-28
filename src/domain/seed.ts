import { channels, courses, nominalFee } from './model'
import type { PlanningData } from './model'

const surnames = ['Gómez', 'Torres', 'Vega', 'Rojas', 'Muñoz', 'Castillo', 'Paredes', 'Flores', 'Mora', 'Vargas', 'León', 'Ruiz', 'Ortiz', 'Silva', 'Cruz']
const students = ['Sofía', 'Mateo', 'Valentina', 'Lucas', 'Isabella', 'Daniel', 'Camila', 'Samuel', 'Martina', 'Nicolás', 'Emilia', 'Tomás', 'Lucía', 'Benjamín', 'Renata']
const representatives = ['María', 'Carlos', 'Ana', 'Jorge', 'Luisa', 'Pedro', 'Andrea', 'Miguel', 'Elena', 'David', 'Cecilia', 'Pablo']

export function seed(): PlanningData {
  return {
    cash: 126_000,
    reserve: 41_000,
    families: Array.from({ length: 300 }, (_, index) => {
      const position = index % 50
      const personIndex = index % surnames.length
      const surname = surnames[personIndex]
      const status = position < 40 ? 'Pagada' : position < 46 ? 'Pendiente' : 'En mora'
      const old = position === 49 ? 360 : position === 48 ? 180 : 0
      const logsByStatus = {
        'En mora': ['17 feb · Llamada de seguimiento con la familia', '14 feb · Recordatorio WhatsApp enviado', '10 feb · Correo con detalle de saldo pendiente'],
        Pendiente: ['16 feb · Recordatorio automático enviado', '12 feb · Mensaje de confirmación de vencimiento próximo'],
        Pagada: ['05 feb · Pago registrado sin novedades'],
      }
      return {
        id: index + 1,
        name: 'Familia ' + surname + ' · ' + String(index + 1).padStart(3, '0'),
        student: students[personIndex] + ' ' + surname,
        rep: representatives[(index + 3) % representatives.length] + ' ' + surname,
        phone: '09' + String(12_340_000 + index),
        email: 'familia.' + surname.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '') + (index + 1) + '@correo.example',
        address: 'Calle ' + (10 + index % 18) + ' y Av. Escolar ' + (1 + index % 9),
        channel: channels[index % channels.length],
        course: courses[Math.floor(index / 30)],
        status, old,
        rec: position >= 44,
        fee: nominalFee,
        active: true,
        case: position === 49 && index < 150 ? 'Dificultad comunicada' : '',
        discount: 0,
        logs: logsByStatus[status],
        agreement: 0,
      }
    }),
    bills: [
      ['Nómina docente', 21250, 25, false],
      ['Nómina administrativa y servicios', 7500, 25, false],
      ['Aportes y beneficios', 5750, 28, false],
      ['Alquiler', 2500, 5, true],
      ['Agua, luz e internet', 800, 10, true],
      ['Materiales y mantenimiento', 1600, 26, false],
      ['Otros gastos', 1600, 12, true],
    ],
    goals: [
      { name: 'Nuevo laboratorio de ciencias', target: 30000, saved: 12000, date: '2027-08-31' },
      { name: 'Renovación del patio escolar', target: 15000, saved: 6000, date: '2027-07-31' },
    ],
    tasks: [
      { name: 'Revisar cartera vencida', cat: 'Cobranzas', priority: 'Alta', owner: 'Administración', date: '2027-02-20', done: false, page: 'pensiones' },
      { name: 'Confirmar cobertura de nómina', cat: 'Finanzas', priority: 'Alta', owner: 'Dirección financiera', date: '2027-02-25', done: false, page: 'presupuesto' },
      { name: 'Evaluar casos de permanencia', cat: 'Retención', priority: 'Alta', owner: 'Dirección', date: '2027-02-22', done: false, page: 'retencion' },
      { name: 'Revisar reserva de vacaciones', cat: 'Previsión', priority: 'Media', owner: 'Dirección financiera', date: '2027-02-28', done: false, page: 'prevision' },
    ],
  }
}
