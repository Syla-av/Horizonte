import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { demo, openFixture, outsider, owner } from './db-fixture.mjs'

const seed = await readFile(new URL('../supabase/seed.sql', import.meta.url), 'utf8')
const db = await openFixture(name => console.log('Aplicada:', name))
const scalar = async (sql, params = []) => (await db.query(sql, params)).rows[0]?.value
const signIn = async user => {
  await db.exec('reset role; set role authenticated;')
  await scalar("select set_config('request.jwt.claim.sub',$1,false) value", [user])
}
const snapshot = institution => scalar('select public.horizonte_snapshot($1) value', [institution])
const execute = (institution, command, key = randomUUID()) =>
  scalar('select public.horizonte_execute($1,$2,$3) value', [institution, key, JSON.stringify(command)])

try {
  await db.exec(seed)
  assert.equal(await scalar("select count(*)::integer value from horizonte.institutions"), 1)
  assert.equal(await scalar(`select count(*)::integer value from pg_tables where schemaname='horizonte' and not rowsecurity`), 0)

  await db.exec('set role anon;')
  await assert.rejects(snapshot(demo), { code: '42501' })
  await signIn(outsider)
  assert.deepEqual(await scalar('select public.horizonte_institutions() value'), [])
  await assert.rejects(snapshot(demo), { code: '42501' })
  await assert.rejects(execute(demo, { type: 'setReserve', amount: 100 }), { code: '42501' })
  await signIn(owner)
  await assert.rejects(db.query('select * from horizonte.families'), { code: '42501' })
  const baseline = await snapshot(demo)
  assert.equal(baseline.families.length, 300)
  assert.equal(baseline.cash, 126000)
  assert.deepEqual(baseline.financial.base.balances, [100416, 105316, 110216, 115116, 74116, 33116])
  assert.equal(baseline.financial.base.gap, 25884)
  assert.equal(baseline.financial.prudent, 0)
  assert.equal(baseline.financial.totals.late, 7560)
  assert.equal(baseline.financial.totals.pending, 6480)
  assert.equal(baseline.financial.budget.breakEven, 228)
  assert.equal(baseline.financial.budget.collected, 335700)
  assert.equal(baseline.financial.budget.paidExpenses, 209900)
  const critical = { rate: 60, withdraw: 30, recover: 10, extra: 10000, cut: 0 }
  assert.equal((await scalar('select public.horizonte_project($1,$2) value', [demo, JSON.stringify(critical)])).end, -48056)
  assert.deepEqual(await snapshot(demo), baseline)
  await execute(demo, { type: 'saveScenario', name: 'Prueba crítica', inputs: critical })
  const saved = await snapshot(demo)
  assert.deepEqual(saved.scenarios[0].inputs, critical)
  assert.deepEqual(saved.financial, baseline.financial)

  const target = baseline.families[49].id
  const familyId = baseline.families[49].familyId
  const request = randomUUID()
  const reminder = { type: 'remind', target }
  assert.deepEqual(await execute(demo, reminder, request), await execute(demo, reminder, request))
  await assert.rejects(execute(demo, { type: 'setReserve', amount: 1 }, request), { code: '23505' })
  await execute(demo, { type: 'agreement', target, installments: 3 })
  assert.equal((await snapshot(demo)).tasks.length, baseline.tasks.length + 2)
  await execute(demo, { type: 'collect', target, date: '2027-02-16' })
  await assert.rejects(execute(demo, { type: 'collect', target }), { code: '22023' })
  const paid = await snapshot(demo)
  assert.equal(paid.cash, 126540)
  assert.equal(paid.families[49].agreement, 0)
  assert.equal(paid.financial.totals.paid, 43380)
  assert.equal(paid.financial.totals.late, 7020)
  await execute(demo, { type: 'openCase', target })
  await execute(demo, { type: 'discount', target, percent: 20 })
  await execute(demo, { type: 'withdraw', target })
  assert.equal((await snapshot(demo)).families[49].active, false)
  assert.equal((await snapshot(demo)).cash, paid.cash)
  const expense = baseline.expenses.find(expense => expense.name === 'Nómina docente')
  await execute(demo, { type: 'payBill', target: expense.id })
  await assert.rejects(execute(demo, { type: 'payBill', target: expense.id }), { code: '23505' })
  await execute(demo, { type: 'createGoal', name: 'Biblioteca', amount: 5000, date: '2027-08-31' })
  const goal = (await snapshot(demo)).goals.find(goal => goal.name === 'Biblioteca')
  await assert.rejects(execute(demo, { type: 'contribute', target: goal.id, amount: 1 }), { code: '22023' })
  await execute(demo, { type: 'editGoal', target: goal.id, amount: 6000 })
  const task = (await snapshot(demo)).tasks[0]
  await execute(demo, { type: 'assignTask', target: task.id, owner: 'Equipo de prueba' })
  await execute(demo, { type: 'toggleTask', target: task.id, done: true })
  await execute(demo, { type: 'setReserve', amount: 42000 })
  await assert.rejects(execute(demo, { type: 'setReserve', amount: 'NaN' }), { code: '23514' })
  const amended = await snapshot(demo)
  assert.equal(amended.reserve, 42000)
  assert.ok(amended.tasks.find(row => row.id === task.id && row.owner === 'Equipo de prueba' && row.done))

  const backup = await scalar('select public.horizonte_export($1) value', [demo])
  const restore = (payload, key = randomUUID()) =>
    scalar("select public.horizonte_new_demo($1,$2,'Copia aislada',$3) value", [demo, key, payload === null ? null : JSON.stringify(payload)])
  const restoreKey = randomUUID()
  const copy = await restore(backup, restoreKey)
  assert.equal(await restore(backup, restoreKey), copy)
  assert.notEqual(copy, demo)
  assert.deepEqual((await snapshot(copy)).financial, amended.financial)
  const clean = await restore(null)
  assert.equal((await snapshot(clean)).cash, baseline.cash)
  const corrupt = structuredClone(backup)
  corrupt.data.receipt_allocations[0].amount *= 2
  await assert.rejects(restore(corrupt), { code: '23514' })
  assert.equal((await scalar('select public.horizonte_institutions() value')).length, 3)
  await signIn(outsider)
  await assert.rejects(snapshot(copy), { code: '42501' })

  await db.exec('reset role;')
  const movement = await scalar(`
    select jsonb_build_object('received',m.occurred_on,'services',array_agg(o.service_month order by o.service_month)) value
    from horizonte.receipts r
    join horizonte.bank_movements m on (m.institution_id,m.id)=(r.institution_id,r.movement_id)
    join horizonte.receipt_allocations a on (a.institution_id,a.receipt_id)=(r.institution_id,r.id)
    join horizonte.tuition_obligations o on (o.institution_id,o.id)=(a.institution_id,a.obligation_id)
    where r.institution_id=$1 and r.family_id=$2 group by m.occurred_on
  `, [demo, familyId])
  assert.deepEqual(movement, { received: '2027-02-16', services: ['2027-01-01', '2027-02-01'] })
  await assert.rejects(db.query("insert into horizonte.students(institution_id,family_id,name) values($1,$2,'Cruce inválido')", [clean, familyId]), { code: '23503' })
  await db.query(`
    with sibling as (
      insert into horizonte.students(institution_id,family_id,name) values($1,$2,'Hermano ficticio') returning id
    ) insert into horizonte.enrollments(institution_id,student_id,term_id,course_id,tuition)
    select e.institution_id,sibling.id,e.term_id,e.course_id,180
    from sibling,horizonte.enrollments e where e.institution_id=$1 and e.id=$3
  `, [demo, familyId, target])
  await signIn(owner)
  const group = (await snapshot(demo)).families.filter(row => row.familyId === familyId)
  assert.equal(group.length, 2)
  const sibling = group.find(row => row.id !== target)
  await db.exec('reset role;')
  await db.query(`insert into horizonte.tuition_obligations(institution_id,enrollment_id,service_month,due_on,amount)
    values($1,$2,'2027-02-01','2027-02-10',180),($1,$3,'2026-12-01','2026-12-31',90)
  `, [demo, sibling.id, target])
  await signIn(owner)
  assert.equal((await snapshot(demo)).families.find(row => row.id === sibling.id).familyOutstanding, 270)
  await execute(demo, { type: 'collect', target: sibling.id, scope: 'student' })
  assert.equal((await snapshot(demo)).families.find(row => row.id === target).old, 90)
  await execute(demo, { type: 'collect', target: sibling.id, scope: 'family' })
  assert.equal((await snapshot(demo)).families.find(row => row.id === target).old, 0)
  console.log('Migraciones, RLS, conciliación, idempotencia, escenarios y restauración verificadas.')
} catch (error) {
  const cause = error.actual instanceof Error ? error.actual : error
  console.error(error.stack, cause.detail ?? '', cause.where ?? '', cause.internalQuery ?? '')
  process.exitCode = 1
} finally {
  await db.close()
}
