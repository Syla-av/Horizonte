# Horizonte · Auditoría, esquema y operación de Fase 2

## Auditoría de Fase 1

| Área | Estado de partida | Decisión de Fase 2 |
| --- | --- | --- |
| Estado | `PlanningProvider` escribe toda la instantánea en `horizonte-v2`. La cola solo cubre una pestaña. | Transacciones PostgreSQL por institución, identificadores estables y operaciones idempotentes. |
| Cobranzas y retención | `Family` combina familia, estudiante, curso, representante, deuda, acuerdo, caso, descuento e historial. Un cobro pone la deuda previa en cero. | Matrículas por estudiante, obligaciones por mes de servicio y aplicaciones de cobros. Historial respaldado por hechos persistidos. |
| Finanzas | Caja y ahorro de metas son saldos. Gastos y nómina comparten una tupla con indicador de pago. | Libro bancario, obligaciones de gasto, clasificación de nómina y aportes. Cada pago se vincula a un movimiento. |
| Operaciones | Cobrar, pagar, registrar acuerdos, simular recordatorios, abrir casos, confirmar retiros, aprobar facilidades, crear metas y tareas, asignar aportes y ajustar la reserva se resuelven en el navegador. | Una RPC de escritura aplica las reglas y registra el evento después de reconciliar las referencias. React recarga la instantánea confirmada. |
| Previsión y presupuesto | Historial parcial, fechas simuladas, supuestos fijos y borradores en memoria. | Calendario, partidas y supuestos por período. Guardado explícito de escenarios. Indicadores y límites de aportes calculados en SQL para el modo Supabase. |

## Relaciones principales

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : identifica
    PROFILES ||--o{ MEMBERSHIPS : recibe
    INSTITUTIONS ||--o{ MEMBERSHIPS : concede
    INSTITUTIONS ||--o{ TERMS : define
    INSTITUTIONS ||--o{ COURSES : ofrece
    INSTITUTIONS ||--o{ FAMILIES : registra
    FAMILIES ||--o{ STUDENTS : agrupa
    FAMILIES ||--o{ REPRESENTATIVES : contacta
    STUDENTS ||--o{ ENROLLMENTS : tiene
    TERMS ||--o{ ENROLLMENTS : contiene
    COURSES ||--o{ ENROLLMENTS : clasifica
    ENROLLMENTS ||--o{ TUITION_OBLIGATIONS : genera
    ENROLLMENTS ||--o| RETENTION_CASES : abre
    ENROLLMENTS ||--o| TUITION_DISCOUNTS : aplica
    FAMILIES ||--o{ RECEIPTS : recibe
    FAMILIES ||--o{ AGREEMENTS : propone
    RECEIPTS ||--o{ RECEIPT_ALLOCATIONS : distribuye
    TUITION_OBLIGATIONS ||--o{ RECEIPT_ALLOCATIONS : liquida
    AGREEMENTS ||--o{ AGREEMENT_OBLIGATIONS : incluye
    TUITION_OBLIGATIONS ||--o{ AGREEMENT_OBLIGATIONS : identifica
    FAMILIES ||--o{ COMMUNICATIONS : registra
    COMMUNICATIONS ||--o| REMINDERS : detalla
    INSTITUTIONS ||--o{ BANK_ACCOUNTS : mantiene
    BANK_ACCOUNTS ||--o{ BANK_MOVEMENTS : contabiliza
    BANK_MOVEMENTS ||--o| RECEIPTS : abona
    BANK_MOVEMENTS ||--o| EXPENSE_PAYMENTS : paga
    EXPENSES ||--o| EXPENSE_PAYMENTS : liquida
    EXPENSES ||--o| PAYROLL : clasifica
    TERMS ||--o{ BUDGET_LINES : presupuesta
    TERMS ||--o{ SCENARIOS : simula
    INSTITUTIONS ||--o{ FUNDS : reserva
    INSTITUTIONS ||--o{ GOALS : define
    GOALS ||--o{ GOAL_CONTRIBUTIONS : acumula
    INSTITUTIONS ||--o{ ALERTS : detecta
    ALERTS ||--o{ TASKS : origina
```

Las entidades operativas se identifican por la combinación de institución y UUID. Los respaldos restaurados conservan sus UUID internos dentro de otra institución. Las claves foráneas compuestas impiden cruces entre instituciones. Las aplicaciones de cobro deben conciliar con el movimiento bancario y las obligaciones originales. El mes de servicio vive en la obligación. La fecha efectiva de cobro vive en el movimiento y su fecha técnica de registro queda en `recorded_at`.

La semilla conserva el corte ficticio del **18 de febrero de 2027**, la caja de USD 126.000 y las métricas de referencia. Usa USD 87.700 como apertura, USD 43.200 como cobros de febrero y USD 4.900 como egresos de febrero. La deuda anterior de v2 entra como arrastre de enero. El historial de comunicaciones se conserva como muestra. Los importes históricos agregados son datos de referencia y no se publican como movimientos nuevos. En presupuesto, los cobros se agrupan por mes del servicio y los egresos por fecha del movimiento. Los aportes reservan liquidez.

El esquema privado `horizonte` queda fuera de la Data API. Las tablas tienen RLS y el cliente solo recibe permiso para las RPC públicas concretas. Cada RPC con privilegios valida `auth.uid()` contra una membresía activa, usa `search_path` vacío y referencia los esquemas explícitamente. Las operaciones encoladas adquieren un bloqueo por institución y conservan una clave de solicitud para reintentos. Para n8n quedan fechas de vencimiento, estados operativos y `activity_events`, con identificador, tipo, resultado y fecha de procesamiento. Su acceso futuro debe ser específico del servidor.

## Verificar el esquema

1. Ejecutar `npm ci`, `npm run test:db`, `npm test` y `npm run build`. PGlite ejecuta las migraciones y las operaciones en PostgreSQL usando una implementación de prueba de `auth.uid()`.
2. Con Supabase CLI, Docker local y la raíz del repositorio como directorio de trabajo, ejecutar `supabase start`, `supabase db reset` y `supabase test db`. El reset está reservado al entorno local desechable y aplica `supabase/seed.sql`. Consultar `supabase status` para obtener la URL y la clave publicable locales.
3. Crear una cuenta administrativa ficticia en Auth con correo confirmado y contraseña temporal mediante Studio o el API administrativo de confianza. Con su UUID real de Auth, aprovisionar el perfil y acceso de demostración desde una conexión administrativa.

```sql
begin;
insert into horizonte.profiles(id, display_name)
values ('<UUID_DE_AUTH>'::uuid, 'Administrador de demostración')
on conflict (id) do update set display_name = excluded.display_name;
insert into horizonte.memberships(institution_id, user_id)
values ('c017ef01-2027-4000-8000-000000000001', '<UUID_DE_AUTH>'::uuid)
on conflict (institution_id, user_id) do update set active = true, updated_at = now();
commit;
```

4. Copiar `.env.example` a `.env.local` y completar `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Ejecutar `npm run dev`, iniciar sesión, repetir el acceso con una cuenta sin membresía y comprobar la persistencia en dos sesiones. Ejecutar `npm run test:e2e` con una compilación de la demostración sin variables de Supabase. `npm run test:e2e:supabase` configura su propio entorno de prueba.

## Revisar y desplegar

Para el proyecto Preview de Horizonte, usar el [procedimiento manual de Fase 2.1](fase-2-1-preview.md). Los pasos con CLI de esta sección quedan como referencia para otros entornos con historial gestionado por la CLI.

1. Revisar el esquema, las migraciones y las pruebas antes de aprobar el destino remoto. La clave publicable no permite ejecutar migraciones. Después de recibir autorización, usar acceso administrativo de Supabase CLI, comprobar el historial con `supabase migration list --remote=<REF_APROBADA>` y revisar `supabase db push --remote=<REF_APROBADA> --dry-run`. Si hay migraciones previas o conflictos, investigar el historial antes de continuar.
2. Aplicar las migraciones aditivas con `supabase db push --remote=<REF_APROBADA>` tras la aprobación. Para un destino exclusivamente de demostración, incluir `--include-seed` cuando la aprobación cubra los datos sintéticos. Verificar Auth y asignar el primer usuario a la institución. Mantener deshabilitado el registro público en el proyecto de Horizonte según la configuración de Auth aprobada.
3. En Vercel, asignar las dos variables `VITE_` al entorno **Preview** de la rama de Fase 2 y redeplegar. Usar solo la clave publicable. Probar los nueve módulos, autorización entre instituciones, respaldo aislado y sesión tras recarga. Configurar y promover **Production** tras la aceptación. Para volver a la interfaz previa, promover el despliegue anterior. Las migraciones y los datos permanecen disponibles.

Referencias oficiales: [migraciones](https://supabase.com/docs/guides/deployment/database-migrations), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [claves de API](https://supabase.com/docs/guides/getting-started/api-keys) y [variables de Vercel](https://vercel.com/docs/environment-variables).
