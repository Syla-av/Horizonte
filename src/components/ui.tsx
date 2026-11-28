import type { KeyboardEvent, Key, ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="card">
    <div className="head"><h3>{title}</h3>{action}</div>
    {children}
  </section>
}

export function Metric({ label, value, detail, icon: Icon, color = '' }: {
  label: string; value: ReactNode; detail: string; icon: LucideIcon; color?: string
}) {
  return <div className="card metric">
    <div className={'symbol ' + color}><Icon size={21} aria-hidden="true" /></div>
    <div><small>{label}</small><div className="value">{value}</div><div className="sub">{detail}</div></div>
  </div>
}

export function Pill({ children }: { children: string }) {
  let color = ''
  if (['Pagada', 'Pagado', 'Al día', 'Completada'].includes(children)) color = 'green'
  if (['En mora', 'Alta'].includes(children)) color = 'red'
  if (['Pendiente', 'Recurrente'].includes(children)) color = 'orange'
  return <span className={'pill ' + color}>{children}</span>
}

export function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return <div className="row"><span>{label}</span><b>{value}</b></div>
}

export function Progress({ value, color, label }: { value: number; color?: string; label: string }) {
  const percent = Math.min(100, Math.max(0, value))
  return <div className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
    <i style={{ width: percent + '%', background: color }} />
  </div>
}

export function DetailLink({ onClick, children = 'Ver detalle' }: { onClick: () => void; children?: ReactNode }) {
  return <button type="button" className="link detail-link" onClick={onClick}>{children} <ArrowRight size={13} aria-hidden="true" /></button>
}

export interface TableRow {
  key: Key
  cells: ReactNode[]
  onSelect?: () => void
  selected?: boolean
}

function pickRow(event: KeyboardEvent<HTMLTableRowElement>, onSelect: () => void) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    onSelect()
  }
}

export function Table({ headers, rows }: { headers: string[]; rows: TableRow[] }) {
  return <div className="scroll"><table>
    <thead><tr>{headers.map(header => <th scope="col" key={header}>{header}</th>)}</tr></thead>
    <tbody>{rows.map(({ key, cells, onSelect, selected }) =>
      <tr key={key} className={onSelect ? 'click' + (selected ? ' selected' : '') : undefined}
        tabIndex={onSelect ? 0 : undefined} onClick={onSelect}
        onKeyDown={onSelect ? event => pickRow(event, onSelect) : undefined}>
        {cells.map((cell, index) => <td key={index}>{cell}</td>)}
      </tr>)}
    </tbody>
  </table>{rows.length === 0 && <div className="empty">Sin registros</div>}</div>
}
