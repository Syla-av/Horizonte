# Horizonte · Auditoría general y preparación para n8n

- **Fecha de revisión** 28 de noviembre de 2026, America/Guayaquil
- **Alcance** Código local, historial Git, referencia visual v2, configuración Vercel, migraciones, pruebas y evidencia remota disponible
- **Base de código** Rama local `fase-2-supabase`, commit `5d41cff`

## A. Resumen ejecutivo

Horizonte dispone de una aplicación React/TypeScript con dos modos. El modo Supabase usa Auth y RPC por institución. La demostración usa datos ficticios y `localStorage` cuando faltan ambas variables del frontend. El HTML v2 se consultó como referencia funcional de la demostración. La compilación y las pruebas locales pasaron. La ruta Supabase se ha probado con PostgreSQL aislado y un adaptador HTTP de prueba. La operación en el Supabase alojado y la paridad del despliegue con la rama local siguen sin verificarse.

La URL de Preview compartida devolvió HTTP 302 hacia `vercel.com/sso-api`. Esto confirma la barrera de acceso de Vercel en esa URL. El contenido de la aplicación, el SHA desplegado y su configuración siguen detrás de esa barrera. GitHub mostró `main` en `092f226` y ninguna referencia remota denominada `fase-2-supabase`. El historial de GitHub por sí solo no identifica qué artefacto sirve esa URL. [Preview de Horizonte](https://horizonte-93xf8y9d8-syla-av.vercel.app/) · [Protección de despliegues de Vercel](https://vercel.com/docs/deployment-protection)

La prioridad inmediata es identificar el despliegue, comprobar catálogo y membresías en el proyecto acordado, y acordar una fecha operativa para vencimientos. El primer piloto de n8n debe leer candidatos a vencimiento en simulación. La aprobación de comunicaciones, escrituras automáticas y alertas financieras queda para fases posteriores.

### Cómo leer los estados

- **Implementado y verificado** corresponde al entorno y alcance indicados en la evidencia. Una verificación local no certifica la instancia alojada.
- **Implementado, pero no verificado** indica que existe código o configuración y falta evidencia del comportamiento indicado.
- **Parcialmente implementado** indica que existe un flujo con capacidades o criterios incompletos.
- **Simulado mediante datos locales** corresponde a datos en navegador o a una operación deliberadamente ficticia sin entrega externa.
- **Pendiente de implementación** indica que falta un flujo utilizable.
- **Bloqueado por errores o configuraciones externas** aplica cuando obtener evidencia requiere acceso, configuración o comprobaciones fuera del entorno de auditoría.

### Pruebas ejecutadas

| Prueba | Resultado | Entorno y alcance |
| --- | --- | --- |
| `npm run build` | Pasó | Compilación Vite y TypeScript. El entorno local no tenía las dos variables Supabase configuradas para esa compilación. |
| `npm test` | 10 pruebas pasaron | Vitest y funciones de dominio de la demostración. Cubre conciliación de la semilla, presupuesto, escenarios, centavos y flujos de cartera, metas y gastos. |
| `npm run test:db` | Pasó | PostgreSQL aislado con un contrato de Auth simulado. Aplica las cuatro migraciones y ejercita conciliación, RLS, idempotencia, escenarios y restauración. |
| `npm run test:preview-sql` | Pasó | PostgreSQL aislado. Verifica scripts por bloques, reversión, semilla, alta de membresías y aislamiento entre instituciones. |
| `npm run test:recovery-sql` | Pasó | PostgreSQL aislado. Verifica una instalación limpia, una parcial, conservación de datos y rechazo de definiciones incompatibles. |
| `npm run test:e2e` | 3 recorridos pasaron | Edge, aplicación local, con recarga, flujos de trabajo y navegación de escritorio y móvil. |
| `npm run test:e2e:supabase` | 1 recorrido pasó | Edge con Auth y Data API interceptados, respaldados por PostgreSQL aislado. Verifica sesión, persistencia tras recarga, escenario, recordatorio simulado y restauración aislada. |
| Auth, API y persistencia alojadas | Pendientes | Faltó verificar una sesión administrativa y la configuración del proyecto alojado. Las escrituras y los envíos remotos quedaron fuera del ensayo. |

[Vitest](../src/domain/finance.test.ts) · [Pruebas SQL](../scripts/test-db.mjs) · [SQL manual](../scripts/test-preview-sql.mjs) · [Recuperación](../scripts/test-horizonte-recovery.mjs) · [Navegación](../e2e/horizonte.spec.ts) · [Adaptador Supabase de prueba](../e2e/supabase.spec.ts)

## B. Matriz de infraestructura

| Componente | Estado | Evidencia | Problemas | Acción pendiente | Prioridad |
| --- | --- | --- | --- | --- | --- |
| Git local | Implementado y verificado | Copia Git limpia en `fase-2-supabase` al inicio. Últimos commits `5d41cff` recuperación, `e89e58b` SQL por bloques, `5aefbac` membresías, `fb7e2db` Preview y `c36ac31` integración. | La carpeta de entrega local y la copia Git están separadas. | Identificar la copia antes de comparar SHA o preparar cambios. | P1 |
| GitHub | Implementado y verificado | `git ls-remote --symref` devolvió `HEAD → main → 092f226`. | No apareció `refs/heads/fase-2-supabase`. | Comparar el SHA de Vercel con la rama local y publicar la rama solo con autorización. | P0 |
| Vercel Preview | Bloqueado por errores o configuraciones externas | La URL respondió con 302 al inicio de sesión de Vercel. | No se inspeccionaron código compilado, logs, variables ni peticiones de la aplicación. | Abrir el proyecto autenticado y anotar SHA, rama, entorno, estado y errores de compilación y ejecución. | P0 |
| Compilación Vercel | Implementado, pero no verificado | Preset Vite, `npm run build` y salida `dist` en el repositorio. Compilación local exitosa. | Los ajustes efectivos del proyecto, el SHA de compilación y la rama de Production siguen pendientes. | Comparar los ajustes de Git y Build con el repositorio. Verificar alcance Preview de las dos variables. | P0 |
| Cliente Supabase y modo de datos | Implementado y verificado | Usa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Con ambas vacías abre la demostración. Una configuración incompleta se muestra como error. | El proyecto acordado es `ctkdmytjmbllythzbyxj`. El destino efectivo de Preview no se observó. | Verificar el host de las peticiones desde Preview y la presencia de las variables en ese entorno. | P0 |
| Esquema, relaciones e historial SQL | Implementado y verificado | Cuatro migraciones, instalador de recuperación y semilla probados en PostgreSQL aislado. 32 tablas y políticas RLS. | La aplicación manual en SQL Editor puede no figurar en el historial de la CLI. El catálogo alojado aún no se comparó. | Ejecutar los diagnósticos de la sección G. Comparar inventario, claves y definiciones. | P0 |
| Funciones, vistas, triggers y Data API | Implementado, pero no verificado | Seis RPC públicas previstas y funciones privadas en SQL versionado. Las migraciones no declaran vistas ni triggers de usuario. La configuración local expone `public`. | Supabase alojado puede tener objetos adicionales, permisos distintos o cambios manuales. | Confirmar catálogo y `Exposed schemas` del proyecto alojado. Mantener `horizonte` fuera de Data API. | P0 |
| Auth, membresías y acceso multiinstitucional | Implementado, pero no verificado | Auth por contraseña, políticas por membresía, comprobación de miembro en RPC y pruebas locales de denegación cruzada. | Sin evidencia de usuarios confirmados, membresías y permisos efectivos en el proyecto alojado. | Ejecutar lecturas con cuentas ficticias independientes y comprobar accesos propios, cruzados y anónimos. | P0 |
| Semilla y persistencia alojadas | Implementado, pero no verificado | Semilla de Colegio Horizonte y conciliación local reproducibles. El estado remoto descrito por el equipo está pendiente de contrastar. | Conteos, fecha operativa y persistencia cruzada en el servidor pendientes. | Registrar conteos y reconciliación sin datos personales. Comparar una lectura de un registro preexistente en dos sesiones de la misma institución. | P0 |
| Automatización n8n | Pendiente de implementación | Existe `activity_events` con `processed_at` y claves de solicitudes. Las variables n8n de ejemplo están vacías. | Falta un consumidor, contratos de acceso acotados, política de reintentos y monitoreo. | Validar piloto de vencimientos en simulación tras cerrar P0. | P1 |

[Configuración Vercel](../vercel.json) · [Cliente](../src/data/supabase.ts) · [Selector de modo](../src/main.tsx) · [Configuración local de Supabase](../supabase/config.toml) · [Rama principal en GitHub](https://github.com/Syla-av/Horizonte/tree/main)

## C. Matriz funcional

**Remoto por diseño** identifica el origen que usa el código cuando se configura Supabase. **Verificado** en esta matriz significa evidencia de la suite local indicada. Los resultados de la instancia alojada permanecen pendientes. En modo demostración, las operaciones admitidas por el proveedor local usan `localStorage`. Los filtros, la selección de pestañas y los borradores del simulador pertenecen a la sesión del frontend.

| Módulo | Funcionalidad | Estado | Fuente de datos | Persistencia | Pendientes |
| --- | --- | --- | --- | --- | --- |
| Inicio | Indicadores, estado de cobranza, obligaciones, disponibilidad y fondos | Implementado y verificado | `horizonte_snapshot` y cálculos SQL. En demostración, dominio TypeScript y semilla. | Indicadores derivados de registros, sin escrituras propias. | Contrastar el corte y los importes de Preview con SQL. |
| Inicio | Tareas prioritarias y proyección base | Implementado y verificado | Tareas y previsión del snapshot. | Tareas persistentes en modo remoto. La proyección se calcula. | Validar actualización entre sesiones y distinguir tareas existentes de alertas generadas. |
| Inicio | Refresco tras cambios | Implementado, pero no verificado | `RemotePlanning` recarga tras escritura, al recuperar foco y cada 30 s en vista visible. | Conserva la instantánea confirmada en la sesión. | Medir latencia y errores reales en dos sesiones. |
| Pensiones y cobranzas | Familias con varios estudiantes, búsqueda, filtros y contactos | Implementado y verificado | Familias, estudiantes, matrículas y representantes vía snapshot. Filtros en React. | Los datos de origen viven en PostgreSQL. Los filtros son temporales. | Verificar visibilidad y carga de datos de contacto por rol en Preview. |
| Pensiones y cobranzas | Historial de pagos y comunicaciones | Implementado y verificado | Obligaciones, aplicaciones y comunicaciones. La demostración usa historial ficticio. | Lectura de registros existentes en modo remoto. | Distinguir eventos de muestra, simulaciones y pagos efectivamente registrados. |
| Pensiones y cobranzas | Cobro de saldo completo y cartera por estado | Implementado y verificado | `collect`, `obligations_at`, movimientos y aplicaciones. | Una transacción asienta la recepción y liquida el saldo del alcance elegido. | Confirmar reportes por fecha efectiva y por mes de servicio. |
| Pensiones y cobranzas | Pagos parciales y anticipados | Pendiente de implementación | El modelo admite aplicaciones por importe. El comando liquida el saldo elegible y excluye meses futuros. | El flujo de usuario no admite importe parcial ni aplicación anticipada. | Definir anticipos, remanentes, imputación y pruebas contables. |
| Pensiones y cobranzas | Clasificación ocasional o recurrente | Parcialmente implementado | `enrollments.recurring_legacy`. | El indicador heredado se guarda en la matrícula. | Definir ventana histórica, reglas y fecha de evaluación. |
| Pensiones y cobranzas | Acuerdo de pago | Parcialmente implementado | `agreements`, `agreement_obligations` y comando `agreement`. | Persiste número de cuotas, obligaciones y estados de propuesta. | Faltan calendario, importe y vencimiento por cuota, y seguimiento de incumplimientos. |
| Pensiones y cobranzas | Recordatorios | Simulado mediante datos locales | Simulación local o comando `remind` en modo Supabase. | En modo remoto se guardan comunicación simulada y tarea. | Falta autorización por canal, deduplicación de negocio y confirmación humana de futuras entregas. |
| Retención estudiantil | Abrir casos y registrar dificultades | Parcialmente implementado | `retention_cases`, matrículas y acciones de acompañamiento. | El caso y su estado se guardan. La apertura puede crear una tarea. | Faltan notas de seguimiento estructuradas, responsables del caso e historial de transiciones. |
| Retención estudiantil | Simulación de descuentos, aprobación y retiros | Implementado y verificado | La estimación rápida usa un supuesto visual. `discount` y `withdraw` persisten decisiones. | Descuento y retiro actúan sobre previsiones futuras. La UI no confirma retiros por mora. | Hacer coherentes las fechas y los parámetros de la estimación rápida con SQL. |
| Presupuesto y finanzas | Presupuesto original, ingresos, gastos y desviación | Implementado y verificado | `budget_lines`, aplicaciones de cobro, `bank_movements` y agregados heredados. | El presupuesto y los registros base se guardan. Los indicadores son derivados. | Verificar periodos, trazabilidad del histórico y conciliación contra el proyecto alojado. |
| Presupuesto y finanzas | Nómina, obligaciones y pago | Parcialmente implementado | `payroll`, `expenses`, `expense_payments` y `payBill`. | El gasto y su pago se registran. El modelo clasifica gastos de nómina. | Falta gestión de corridas de nómina, creación operativa de gastos y detalle de vencimientos futuros en la previsión. |
| Presupuesto y finanzas | Liquidez, reservas y saldo libre | Implementado y verificado | `totals`, `funds`, compromisos y aportes. | Guarda insumos, deriva caja, fondos reservados y saldo libre. | Confirmar saldo de bancos y obligaciones en Preview. |
| Previsión y escenarios | Proyección, recuperación, retiros y ajustes extraordinarios | Implementado y verificado | `horizonte_project` y dominio local alterno. Tasa de cobro, recuperación, retiros, gasto y recorte. | Cada consulta calcula una serie. Los controles quedan en memoria hasta guardar. | Parametrizar fecha operativa y confirmar límites, horizonte y gasto previsto por mes. |
| Previsión y escenarios | Escenarios guardados y separación de registros | Implementado y verificado | `scenarios` y comando `saveScenario`. | Los parámetros guardados persisten en PostgreSQL. Las simulaciones conservan la caja registrada. | Validar reapertura en el Preview y distinguir resultado calculado de versión histórica. |
| Previsión y escenarios | Estrategia de contingencia | Parcialmente implementado | Propuestas de pantalla y botón `createTask`. | Puede persistir una tarea manual. | Faltan política, umbrales, responsables y seguimiento de medidas. |
| Metas e inversiones | Crear metas, cambiar objetivo, aportar y seguir progreso | Implementado y verificado | `goals`, `goal_contributions`, `prudent` y comandos de metas. | Objetivos y aportes guardados. El progreso es derivado. | Verificar escenarios límite en la instancia alojada. |
| Metas e inversiones | Capacidad e impacto de un riesgo de previsión | Parcialmente implementado | Límite prudente calculado sobre proyección base y caja libre. | Guarda los aportes. Las variaciones de capacidad se calculan. | Falta un proceso de aprobación de inversión o alerta por meta comprometida. |
| Alertas y tareas | Crear, asignar, marcar completada, prioridad y fecha límite | Parcialmente implementado | `tasks`, `alerts`, comandos de tareas y snapshot. | Persisten nombre, asignación y estado. Se muestran prioridad y plazo. | Alta actual con valores predeterminados, dueño como texto y plazo fijo relativo al corte. |
| Alertas y tareas | Generación y prevención de duplicados | Parcialmente implementado | Clave de alertas por institución, tipo y fuente. Repetición de solicitudes por UUID. | Hay alertas sembradas y tareas creadas por comandos. | Falta un generador por vencimientos o riesgo, y deduplicación entre ejecuciones distintas. |
| Fuentes de datos | Fuente v2 local, exportación, importación JSON y restauración | Implementado y verificado | `localStorage`, exportación y restauración relacional mediante RPC. | Demostración local en navegador. En modo remoto la restauración crea otra institución. | Revisar resguardo de exportaciones, consistencia de formato y límites de acceso en Preview. |
| Fuentes de datos | Actualización desde archivos o servicios externos | Pendiente de implementación | Copias JSON completas y carga de demostración. | Sin importación incremental de fuentes externas. | Definir CSV/API, preparación de lotes, validación por fila, correcciones y reintentos. |
| Configuración | Reserva objetivo y restablecimiento de demostración | Implementado y verificado | `setReserve` y creación de demostración. | La reserva se guarda. En Supabase, restablecer abre un espacio aislado. | Confirmar alcance institucional y actores con permiso en Preview. |
| Configuración | Preferencias, institución, usuarios y permisos | Parcialmente implementado | Perfil, membresías, Auth y selector de institución cuando existen varias membresías. | Membresías en SQL. Selección y preferencias de pantalla en memoria. | Falta un panel para gestionar roles, fecha operativa, parámetros y preferencias persistentes. |

[Módulos React](../src/modules) · [Estado remoto](../src/state/remote-planning.tsx) · [Estado local](../src/state/planning.tsx) · [Modelo](../supabase/migrations/20261128000100_horizonte_schema.sql) · [Consultas](../supabase/migrations/20261128000200_horizonte_read.sql) · [Operaciones](../supabase/migrations/20261128000300_horizonte_commands.sql) · [Respaldos](../supabase/migrations/20261128000400_horizonte_demo.sql)

## D. Preparación para n8n

| Workflow | Dependencias existentes | Dependencias faltantes | Nivel de preparación | Complejidad | Prioridad |
| --- | --- | --- | --- | --- | --- |
| 01 · Vencimientos | Obligaciones, pagos aplicados, método de saldo a fecha y clave de alertas. | Fecha operativa, lectura acotada, regla de recurrencia y alta idempotente. | Medio para simulación, bajo para escrituras. | Media | P1 |
| 02 · Recordatorios | Representantes, canal preferente, simulaciones y tareas de seguimiento. | Consentimiento por canal, plantillas, límites, deduplicación y registro del proveedor. | Bajo | Alta | P3 |
| 03 · Actualización financiera | Movimientos, conciliación y registro de eventos en la transacción. | Consumo, confirmación, reintentos, correlación y umbrales. | Medio para conciliar, bajo para automatizar. | Alta | P2 |
| 04 · Acuerdos y retención | Acuerdos con obligaciones, casos, descuentos y tareas. | Calendario de cuotas, evaluación de incumplimiento y revisión humana. | Bajo | Alta | P3 |
| 05 · Riesgo financiero | Proyección base y funciones de caja, fondos y capacidad prudente. | Umbrales por institución, fecha operativa y seguimiento de alertas. | Medio para consulta, bajo para automatizar. | Media | P2 |
| 06 · Fuentes externas | Respaldo JSON y validación transaccional de restauración. | Importación incremental, zona de preparación, mapeo, validación por fila y conciliación. | Bajo | Alta | P3 |

Las rutas siguientes representan contratos propuestos para una fase autorizada. Cada alcance pertenece a una identidad técnica y una institución. Los errores transitorios deben distinguirse de rechazos de validación. La clave de negocio identifica el efecto esperado y el identificador de solicitud permite correlacionar reintentos.

### 01 · Detección de vencimientos

- **Objetivo y disparador.** Detectar obligaciones con saldo vencido y generar candidatos de seguimiento. Programar una ejecución diaria con zona y fecha de negocio configuradas por institución. El piloto ejecutaría un corte fijo explícito de la demostración.
- **Datos y SQL existentes.** `tuition_obligations.id, service_month, due_on`, `receipt_allocations.amount`, `enrollments.recurring_legacy`, `institutions.as_of`, `alerts.kind, source_key` y `tasks.alert_id`. `horizonte.obligations_at` deriva el saldo y `totals` agrega cartera.
- **Acceso y operaciones.** Endpoint propuesto `POST /automation/v1/overdue/preview` con alcance `overdue:read`. Devuelve identificadores de obligaciones, fecha y categoría sin contactos. En una fase posterior, una RPC transaccional podría actualizar alertas y tareas. El saldo y la mora seguirían como estados derivados de la obligación y sus aplicaciones.
- **Validaciones y fallos.** Autorizar institución y periodo, comprobar zona horaria, saldo positivo y `due_on < as_of` según la regla acordada. El atraso histórico requiere una ventana y una regla de clasificación aprobadas. Ante un fallo del origen o fecha fuera de alcance, registrar error y suspender el lote.
- **Idempotencia y dependencias.** Clave por institución, obligación, tipo y vencimiento. El piloto emite solo candidatos y conteos. Antes de escribir, comprobar la misma clave en reintentos y ejecuciones nuevas y resolverla mediante una restricción única en PostgreSQL.

### 02 · Recordatorios y comunicaciones

- **Objetivo y disparador.** Revisar candidatos elegibles tras Workflow 01 y preparar recordatorios personalizados. En Preview, generar borradores de simulación tras una revisión humana.
- **Datos y SQL existentes.** `representatives.family_id, email, phone, channel, is_primary`, `communications.kind, state, channel, effective_on`, `reminders.scheduled_on`, obligaciones y saldos. El comando `remind` registra una simulación y una tarea.
- **Acceso y operaciones.** Endpoint propuesto `POST /automation/v1/reminders/preview`, con alcance `reminders:simulate`. Solicitar solo el canal autorizado y la información mínima. El registro de simulación y resultado viviría en Supabase. Un proveedor de correo o mensajería requeriría una credencial y una aprobación independientes.
- **Validaciones y fallos.** Verificar consentimiento, canal, elegibilidad actual, plantilla, ventana de contacto, frecuencia y estado de pago justo antes de una eventual entrega. Saltar casos sin canal autorizado. Registrar motivos y reintentar solo fallos transitorios. Mantener cuerpos, contactos y credenciales fuera de los logs de ejecución de n8n.
- **Idempotencia y dependencias.** Clave por institución, familia, obligación, canal y ventana de contacto. Registrar la intención antes de habilitar el envío. Un resultado incierto exige conciliación con el proveedor antes de reintentar. El modo simulado carecería de nodo de envío.

### 03 · Actualización financiera

- **Objetivo y disparador.** Consultar nuevos eventos de cobro o gasto y actualizar las vistas financieras derivadas. Usar un sondeo programado de eventos confirmados como primera opción.
- **Datos y SQL existentes.** `activity_events.request_id, kind, recorded_at, processed_at, result`, `bank_movements.occurred_on, amount, kind`, `receipts`, `receipt_allocations` y `expense_payments`. Existen `check_ledger`, `totals`, `budget` y `project`.
- **Acceso y operaciones.** Endpoint propuesto `POST /automation/v1/finance/events` con alcance `finance:observe` para recibir un lote. Una confirmación acotada registraría su procesamiento por consumidor. n8n utilizaría los resultados calculados en SQL. Los comandos que registran cobros y gastos seguirían siendo el único camino de esas escrituras.
- **Validaciones y fallos.** Conciliar cada lote, procesar solo eventos confirmados y devolver métricas con su corte. Una diferencia de conciliación bloquea la confirmación y abre una revisión operativa. Aplicar reintentos acotados y permitir reprocesar lotes fallidos con trazabilidad.
- **Idempotencia y dependencias.** Clave por institución, consumidor y `request_id`. `processed_at` por sí solo no modela la entrega a varios consumidores. Definir reclamación de lotes, orden, confirmación, expiración y estado de error antes de conectar el sondeo.

### 04 · Seguimiento de acuerdos y retención

- **Objetivo y disparador.** Identificar cuotas de acuerdos que requieren seguimiento y proponer revisión humana. Ejecutar diariamente en la fecha de negocio y después de cambios autorizados de acuerdos.
- **Datos y SQL existentes.** `agreements.id, family_id, installments, state`, `agreement_obligations.obligation_id`, `retention_cases.enrollment_id, state`, `tuition_discounts` y `tasks`. `agreement`, `openCase` y `add_task` cubren acciones actuales.
- **Acceso y operaciones.** Endpoint propuesto `POST /automation/v1/agreements/review` con alcance `agreements:review`. Leer cuotas y pagos aplicados. Registrar una tarea de revisión, previa autorización de escrituras. Toda facilidad, cambio de matrícula o baja requiere una acción humana con permisos.
- **Validaciones y fallos.** Confirmar el acuerdo activo, vencimiento, cuota pendiente, pagos posteriores y duplicados. Los casos ambiguos se derivan al responsable. La mora por sí sola queda excluida como criterio para inferir un retiro.
- **Idempotencia y dependencias.** Clave por institución, acuerdo, cuota y regla. Falta modelar calendario, importe y estado de cada cuota, y una transición auditable de revisión humana.

### 05 · Alertas de riesgo financiero

- **Objetivo y disparador.** Evaluar liquidez, cobertura, reservas y metas comprometidas a partir de proyecciones. Ejecutar a diario y tras un cambio financiero relevante cuando Workflow 03 esté disponible.
- **Datos y SQL existentes.** `scenarios.rate, withdrawals, recovery, extra, savings`, `funds.target`, `goal_contributions` y obligaciones. `project`, `totals` y `prudent` devuelven saldos, brecha y capacidad prudente.
- **Acceso y operaciones.** Endpoint propuesto `POST /automation/v1/risk/preview` con alcance `risk:read`. Leer métricas agregadas. Una fase posterior registraría una alerta y una propuesta de contingencia con una RPC específica.
- **Validaciones y fallos.** Exigir versión de reglas y umbrales, corte, integridad de la proyección y vigencia de los insumos. Una serie incompleta o desactualizada se marca para revisión. Una alerta registra el umbral que la originó y su condición de resolución.
- **Idempotencia y dependencias.** Clave por institución, regla, escenario y periodo de riesgo. Reusar una alerta abierta durante su episodio. Depende de una fecha operativa, gasto previsto fiable y umbrales aprobados.

### 06 · Actualización de fuentes de datos

- **Objetivo y disparador.** Recibir archivos o lotes externos y conciliar registros mediante una vista previa por fila. Usar carga autenticada con confirmación humana o un webhook firmado cuando exista un emisor autorizado.
- **Datos y SQL existentes.** `demo_imports.user_id, request_id, request_hash, institution_id` y las RPC de respaldo. `load_v2` y `check_ledger` son referencias de validación. La restauración actual crea una institución aislada.
- **Acceso y operaciones.** Endpoint propuesto `POST /automation/v1/imports/preview` con alcance `imports:validate`. Una RPC distinta aplicaría únicamente lotes aprobados. Aislar de antemano archivos sin validar y limitar el rol técnico a sus lotes.
- **Validaciones y fallos.** Verificar formato, versión, tamaño, estructura, tipo de dato, institución, referencias, moneda y claves de negocio. Aplicar cada lote con una política de atomicidad aprobada. Registrar por fila el tipo de error y una referencia redactada. La conciliación fallida bloquea la aplicación.
- **Idempotencia y dependencias.** Identificar origen, hash del lote y clave estable de cada registro. Reenviar el mismo lote debe recuperar el mismo resultado. Faltan almacenamiento temporal seguro, mapeo CSV/API, reglas de actualización y auditoría de aprobación.

## E. Deuda técnica, lógica financiera y seguridad

### Conciliación comprobada y casos por decidir

| Control | Evidencia local | Brecha o riesgo |
| --- | --- | --- |
| Caja y recepción | La semilla aislada reproduce USD 126.000 de caja. El libro registra el movimiento por fecha de recepción. El SQL comprueba que aplicaciones y egresos concilien. | Las cifras del banco y el catálogo alojado necesitan contraste. Un cobro completamente liquidado y un gasto pagado se rechazan si se intentan repetir como nueva operación. |
| Ingresos esperados y recibidos | Plan acumulado USD 364.500 frente a USD 335.700 cobrados, con desviación de −USD 28.800. El servicio educativo se identifica por `service_month`. | Definir qué reporte se rige por fecha de recepción y cuál por mes de servicio. Sumar agregados heredados y hechos detallados exige comprobar que las ventanas no se solapen. |
| Pagos, mora y anticipos | Semilla con USD 6.480 pendientes, USD 7.560 vencidos y cartera total USD 14.040. SQL distingue el vencimiento pasado del día de corte. | Falta decidir si el vencimiento del día debe entrar en aviso temprano. El comando actual aplica el saldo elegible completo, excluye periodos de servicio futuros y limita la fecha del pago al corte del periodo activo. |
| Gastos, nómina y previsión | Compromisos por USD 36.100 y gastos pagados USD 209.900 en la semilla. El registro distingue obligación y pago. | La previsión comienza descontando compromisos hasta el fin del mes del corte y usa un costo operativo fijo para meses futuros. Falta un plan mensual que distinga nómina, gastos futuros registrados y supuestos para evitar omisiones o doble conteo cuando se integren. |
| Liquidez, reserva y metas | Caja libre USD 30.900, reserva USD 41.000, aportes guardados por USD 18.000 y fondos protegidos USD 59.000. Capacidad prudente de aporte adicional igual a cero en la semilla. | La UI usa el escenario base para el límite de aporte. Confirmar si futuras decisiones también deben exigir umbrales o aprobación bajo escenarios adversos. |
| Proyección y escenarios | Base hasta agosto USD 33.116, brecha USD 25.884 y un mes por debajo de fondos protegidos. Descuentos y retiros afectan periodos futuros. Cambiar escenarios no altera movimientos. | `as_of` y rótulos como «agosto» o «marzo–junio» están ligados a la demostración. La estimación rápida de Retención muestra cuatro meses y 20% de ejemplo. Los indicadores de activos y la proyección deben revisar su interpretación de la fecha de baja antes de uso operativo. |

### Riesgos priorizados

- **P0 · Trazabilidad del despliegue.** La rama GitHub y el SHA de Preview deben quedar identificados. Una compilación sin variables puede mostrar datos de demostración y dar una falsa impresión de conexión.
- **P0 · Evidencia alojada de autorización.** `horizonte_execute` y las RPC cliente usan el alcance de membresía en SQL. Revisar privilegios efectivos y propietarios de las funciones `SECURITY DEFINER` en el catálogo real. La auditoría local no confirmó exposición de claves privadas en el código revisado. Quedan pendientes los valores alojados, configuración de Auth, secretos de despliegue e historial.
- **P1 · Semántica financiera.** Acordar fecha operativa por institución, regla de atraso, unicidad del periodo activo, límites para imputar cobros y separación de histórico agregado. En Preview, identificar valores simulados en los informes.
- **P1 · Duplicación de lógica y consultas.** La demostración tiene fórmulas TypeScript y el modo remoto fórmulas SQL. Mantener la semilla y las pruebas de paridad para la demostración. n8n debe consumir un resultado SQL autorizado. Los snapshots de interfaz incluyen más datos de familias y representantes de los que necesita un flujo automatizado.
- **P1 · Eventos e idempotencia.** Un UUID de solicitud protege reintentos de una misma operación. Generar un nuevo UUID en otra ejecución no previene duplicados de negocio. El esquema contiene claves y marcas útiles para diseñar consumo fiable, con reintentos, concurrencia, retención y auditoría todavía pendientes.
- **P2 · Gobierno de tareas y permisos.** Faltan permisos funcionales más finos para administración institucional, exportación y restauración. El responsable de tareas es texto libre. Validar UX, roles y error de sesión en Preview.

### Contrato recomendado de acceso para n8n

- **Supabase** mantiene cálculos, restricciones, transacciones y registros de auditoría. **n8n** mantiene calendario, coordinación, reintentos y métricas. **React** presenta datos y recoge aprobaciones humanas.
- Usar un endpoint server-side autenticado y un rol de base dedicado con permiso de ejecutar únicamente las operaciones del flujo. Vincular cada identidad técnica al entorno, institución y alcance autorizados en servidor, sin aceptar esos permisos del cuerpo de la solicitud. Mantener RLS y evitar una credencial de servicio de alcance general en n8n. El nodo nativo admite credenciales que pueden exceder el alcance de este piloto. [Credenciales Supabase en n8n](https://docs.n8n.io/integrations/builtin/credentials/supabase/) · [RLS en Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)
- Para entradas externas futuras, exigir HTTPS y firma verificable con sello temporal e identificador de solicitud. Rechazar procedencias o cargas inesperadas y replays. Custodiar credenciales en n8n o en el servidor por entorno, con rotación y revocación. Mantener `VITE_` limitado a configuración publicable. [Webhooks de n8n](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/)
- Reducir permisos y campos por operación. El piloto recibe conteos e identificadores de obligaciones, sin nombres ni datos de contacto. Para comunicaciones futuras, separar el consentimiento por canal del canal preferente, restringir exportaciones y aplicar retención acotada y redacción de logs. Registrar correlación, institución, etapa, errores y resultado. Definir revisión de errores y alertas operativas. [Gestión de errores de n8n](https://docs.n8n.io/flow-logic/error-handling/)

## F. Roadmap para una fase autorizada

Las estimaciones son días de trabajo técnico para una persona. Excluyen esperas de acceso y aprobación. **P0** bloquea el piloto, **P1** entrega el primer piloto, **P2** sigue al piloto y **P3** requiere diseño adicional o controles reforzados.

| Orden | Trabajo | Dependencias | Prioridad | Esfuerzo | Herramienta | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Identificar el despliegue y contrastar esquema, configuración, Auth y RLS. | Acceso a paneles y SQL de lectura. | P0 | 0,5–1 día | GitHub, Vercel, Supabase | SHA, rama, entorno, proyecto, políticas y pruebas de acceso documentados. |
| 2 | Aprobar fecha operativa, regla de vencimiento y controles de conciliación. | Paso 1 y decisión de negocio. | P0 | 1–2 días | Supabase, pruebas SQL | En semilla, la cartera deriva del corte y respeta fechas de pago, mismo día y zona. |
| 3 | Diseñar y probar acceso acotado, registro e idempotencia técnica del piloto. | Pasos 1–2. | P1 | 2–3 días | Supabase, endpoint server-side, n8n sandbox | Acceso cruzado y alcance incorrecto rechazados. Credenciales ausentes del frontend y logs. |
| 4 | Pilotar Workflow 01 en solo lectura. | Paso 3. | P1 | 1–2 días | n8n, SQL | Dos ejecuciones para el mismo corte generan los mismos candidatos. Cero escrituras y cero datos de contacto. |
| 5 | Incorporar escrituras de alertas y tareas de vencimiento. | Aceptación del piloto y autorización de escrituras. | P2 | 1–2 días | Supabase, n8n, React | Dos ejecuciones y una carrera simultánea producen una alerta y una tarea por clave. |
| 6 | Implementar Workflow 03 y después 05. | Pasos 2–4, reglas de gasto y umbrales aprobados. | P2 | 4–7 días | Supabase, n8n | Reprocesar un lote sin duplicar efectos. Umbrales y brechas reproducibles desde SQL. |
| 7 | Diseñar e implementar Workflow 04. | Cuotas modeladas, política de seguimiento y responsables. | P3 | 3–5 días | Supabase, n8n, React | Un incumplimiento genera una tarea de revisión. Solo una decisión humana puede confirmar un retiro. |
| 8 | Implementar Workflow 02 primero en simulación. | Workflow 01 y autorización de canales. | P3 | 3–6 días | n8n, Supabase, proveedor futuro | Simulaciones auditadas, consentimiento y deduplicación verificados, sin entrega externa en Preview. |
| 9 | Implementar Workflow 06 para una fuente piloto. | Contrato de fuente, mapeo y controles de seguridad. | P3 | 4–7 días | Supabase, n8n | Vista previa por fila, errores trazables, reintento idempotente y conciliación previa a aplicar. |

## G. Acciones manuales y diagnósticos de solo lectura

### GitHub y Vercel

1. **GitHub.** Confirma que el proyecto Vercel esté conectado a `Syla-av/Horizonte`. Revisa la rama y el historial de commits del despliegue. Si se decide publicar la rama local, acordar el SHA y el destino Preview por separado. La auditoría deja GitHub intacto.
2. **Vercel.** Abre el Preview compartido con acceso autorizado. En el detalle del despliegue, anota el SHA completo, la rama, la fecha, el estado y el entorno. En los ajustes de Git, identifica la rama de Production. Contrasta el SHA de Preview con `5d41cff` o con el commit que se acuerde auditar. Si el SHA difiere, conserva ambos identificadores y compara los archivos antes de atribuir funcionalidades. [Despliegues desde Git](https://vercel.com/docs/git)
3. **Vercel.** En Build, verifica preset Vite, comando `npm run build` y salida `dist`. En Environment Variables, registra únicamente la presencia y el alcance Preview de `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Si se confirma que una variable se guardó después del build, anótalo como discrepancia de despliegue. En esta auditoría no se redepliega. [Variables de entorno](https://vercel.com/docs/environment-variables)
4. **Navegador.** Entra a Preview con una cuenta ficticia ya autorizada. En la pestaña Network, comprueba el host de las solicitudes a Auth y Data API. El destino esperado es `ctkdmytjmbllythzbyxj.supabase.co`. Anota códigos HTTP, nombre de la RPC y cualquier error, omitiendo encabezados, tokens, cuerpos y contactos.

### Supabase y SQL Editor

1. En el Dashboard, confirma que la referencia sea `ctkdmytjmbllythzbyxj` y que coincida con el host observado en Preview. `current_database()` solo identifica el nombre de la base dentro del proyecto.
2. En **Data API**, verifica que `public` figure entre los esquemas expuestos y que `horizonte` quede privado. En **Authentication**, verifica que Email esté habilitado y que registro público e inicio anónimo estén deshabilitados. Comprueba si las cuentas ficticias existentes están confirmadas. La creación de cuentas o membresías faltantes requiere una decisión posterior a esta auditoría. [Configuración de Auth](https://supabase.com/docs/guides/auth/general-configuration) · [Seguridad de Data API](https://supabase.com/docs/guides/api/securing-your-api)
3. En una consulta nueva del SQL Editor, ejecuta cada bloque de lectura por separado. Reutiliza [diagnosticar-horizonte.sql](../supabase/manual/diagnosticar-horizonte.sql) para identificar en qué esquema reside `is_member`. El inventario local esperado es de 32 tablas, 32 políticas, 43 claves foráneas, seis RPC públicas y cero vistas y triggers de usuario en `horizonte`. Un esquema `public` sin tablas es compatible con la aplicación. Compara cualquier diferencia con las cuatro migraciones y los manuales.

**Catálogo y privilegios de esquema.** Puede ejecutarse aunque falte `horizonte`. El historial, si existe, se consulta aparte con `select version from supabase_migrations.schema_migrations order by version;`. La aplicación manual en SQL Editor puede dejarlo vacío.

```sql
select
  current_database() as database_name,
  current_setting('server_version') as postgres_version,
  to_regnamespace('horizonte') is not null as horizonte_exists,
  to_regclass('supabase_migrations.schema_migrations') is not null as has_cli_history,
  (select count(*) from pg_tables where schemaname = 'horizonte') as tables,
  (select count(*) from pg_tables where schemaname = 'horizonte' and rowsecurity) as rls_tables,
  (select count(*) from pg_policies where schemaname = 'horizonte') as policies,
  (select count(*) from pg_views where schemaname = 'horizonte') as views,
  (select count(*) from pg_matviews where schemaname = 'horizonte') as materialized_views,
  (select count(*) from pg_trigger t
     join pg_class c on c.oid = t.tgrelid
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'horizonte' and not t.tgisinternal) as user_triggers,
  (select count(*) from pg_constraint c join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'horizonte' and c.contype = 'f') as foreign_keys,
  has_schema_privilege('anon', to_regnamespace('horizonte'), 'USAGE') as anon_schema_usage,
  has_schema_privilege('authenticated', to_regnamespace('horizonte'), 'USAGE') as auth_schema_usage;
```

**Relaciones, restricciones y columnas.** La verificación incluye validación de claves, estructura y cobertura por tabla. Si aparece una restricción inesperada o sin validar, documenta su nombre antes de decidir cualquier corrección.

```sql
select
  t.table_name,
  (select jsonb_agg(
     jsonb_build_object('column', c.column_name, 'type', c.data_type,
                        'domain', c.domain_name, 'nullable', c.is_nullable)
     order by c.ordinal_position)
   from information_schema.columns c
   where c.table_schema = t.table_schema and c.table_name = t.table_name) as columns,
  (select coalesce(jsonb_agg(
     jsonb_build_object('name', c.conname, 'kind', c.contype, 'validated', c.convalidated,
                        'definition', pg_get_constraintdef(c.oid))
     order by c.conname), '[]'::jsonb)
   from pg_constraint c
   where c.conrelid = to_regclass(format('%I.%I', t.table_schema, t.table_name))) as constraints
from information_schema.tables t
where t.table_schema = 'horizonte' and t.table_type = 'BASE TABLE'
order by t.table_name;
```

**Políticas, permisos efectivos y RPC.** Las seis RPC públicas de Horizonte deben denegar `EXECUTE` a `anon` y concederlo a `authenticated`. Dentro de cada RPC con datos institucionales, verificar que la función valide la membresía para cada solicitud. Comparar el cuerpo y las restricciones con el instalador versionado a partir de la huella y el catálogo. El esquema privado debe denegar acceso directo a ambos roles de cliente.

```sql
select
  (select coalesce(jsonb_agg(jsonb_build_object(
      'table', p.tablename, 'policy', p.policyname, 'permissive', p.permissive,
      'roles', p.roles, 'command', p.cmd, 'using', p.qual, 'check', p.with_check)
      order by p.tablename, p.policyname), '[]'::jsonb)
   from pg_policies p where p.schemaname = 'horizonte') as policies,
  (select coalesce(jsonb_agg(jsonb_build_object(
      'schema', n.nspname, 'function', f.proname,
      'args', pg_get_function_identity_arguments(f.oid),
      'owner', pg_get_userbyid(f.proowner), 'definer', f.prosecdef,
      'configuration', f.proconfig,
      'source_sha256', encode(sha256(convert_to(
        replace(f.prosrc, chr(13) || chr(10), chr(10)), 'UTF8')), 'hex'),
      'anon_execute', has_function_privilege('anon', f.oid, 'EXECUTE'),
      'authenticated_execute', has_function_privilege('authenticated', f.oid, 'EXECUTE'))
      order by n.nspname, f.proname, f.oid), '[]'::jsonb)
   from pg_proc f join pg_namespace n on n.oid = f.pronamespace
   where n.nspname = 'horizonte'
      or (n.nspname = 'public' and left(f.proname, 10) = 'horizonte_')) as functions;
```

**Conteos por institución y membresías.** Ejecutar solo cuando existan las tablas. No devuelve correos, nombres ni identificadores de usuarios. El identificador de institución permite cotejar las sesiones autorizadas. La semilla original usa `c017ef01-2027-4000-8000-000000000001` con 300 familias y corte ficticio `2027-02-18`.

```sql
select i.id as institution_id, i.as_of,
       (select count(*) from horizonte.families f where f.institution_id = i.id) as families,
       (select count(*) from horizonte.students s where s.institution_id = i.id) as students,
       (select count(*) from horizonte.tuition_obligations o where o.institution_id = i.id) as obligations,
       (select count(*) from horizonte.receipts r where r.institution_id = i.id) as receipts,
       (select count(*) from horizonte.activity_events e
         where e.institution_id = i.id and e.processed_at is null) as unprocessed_events,
       (select count(*) from horizonte.memberships m
         where m.institution_id = i.id and m.active) as active_memberships,
       (select count(*) from horizonte.memberships m
          join auth.users u on u.id = m.user_id
         where m.institution_id = i.id and m.active and u.email_confirmed_at is not null) as confirmed_memberships
from horizonte.institutions i
order by i.id;
```

**Conciliación agregada de la institución de demostración.** Ejecutar cuando el inventario confirme las tablas y el entorno ficticio. Para caja compara movimientos hasta el corte. Las diferencias de aplicaciones y egresos deben ser cero. Un conjunto de datos modificado puede arrojar cifras distintas de la semilla.

```sql
with target as (
  select id, as_of from horizonte.institutions
  where id = 'c017ef01-2027-4000-8000-000000000001'::uuid
), receipts_check as (
  select r.id, m.amount as movement_amount, m.kind,
         coalesce(sum(a.amount), 0) as allocated
  from target i
  join horizonte.receipts r on r.institution_id = i.id
  join horizonte.bank_movements m
    on (m.institution_id, m.id) = (r.institution_id, r.movement_id)
  left join horizonte.receipt_allocations a
    on (a.institution_id, a.receipt_id) = (r.institution_id, r.id)
  where m.occurred_on <= i.as_of
  group by r.id, m.amount, m.kind
), expense_check as (
  select e.id, e.amount, m.amount as movement_amount, m.kind
  from target i
  join horizonte.expenses e on e.institution_id = i.id
  join horizonte.expense_payments x
    on (x.institution_id, x.expense_id) = (e.institution_id, e.id)
  join horizonte.bank_movements m
    on (m.institution_id, m.id) = (x.institution_id, x.movement_id)
  where m.occurred_on <= i.as_of
)
select i.id as institution_id, i.as_of,
       (select coalesce(sum(m.amount), 0) from horizonte.bank_movements m
         where m.institution_id = i.id and m.occurred_on <= i.as_of) as cash,
       (select count(*) from receipts_check
         where kind <> 'collection' or allocated <> movement_amount) as receipt_mismatches,
       (select count(*) from expense_check
         where kind <> 'expense' or amount <> -movement_amount) as expense_mismatches
from target i;
```

### Lecturas de Auth y persistencia real

Usa dos perfiles de navegador separados con cuentas ficticias ya existentes y asignadas a instituciones distintas. Verifica que cada cuenta solo vea su institución y registra el resultado de una lectura cruzada denegada, si existe acceso autorizado para comprobarla. Comprueba también que una sesión sin token no acceda a la RPC. Ejecutar SQL como propietario en el editor valida el catálogo. La prueba de RLS efectiva corresponde a una solicitud Auth/Data API con la identidad real de prueba.

Para la persistencia, elige un registro ficticio ya existente, compara su lectura después de recargar y desde dos sesiones independientes de la misma institución, y anota el corte y el resultado. Ejecutar una escritura seguida de una lectura remota queda como prueba pendiente para una fase autorizada. Conservar resultados con códigos y datos agregados.

### n8n

En esta fase, documenta qué instancia se usaría para Preview, quién puede administrar credenciales y ejecuciones, y cómo se deshabilitarían ejecuciones y redactarían sus logs. Tras autorización, prepara un entorno aislado, inicia con una ejecución manual de Workflow 01, habilita credencial dedicada y prueba permisos. Los horarios, webhooks, escrituras y entregas quedan para su aprobación posterior.

## H. Conclusión

1. **¿Horizonte está realmente conectado a Supabase?** El cliente y las RPC están implementados y funcionan en el ensayo local. La conexión efectiva del Preview con el proyecto alojado sigue sin verificarse.
2. **¿Todos los módulos tienen persistencia real?** La ruta Supabase guarda operaciones de negocio en los módulos que escriben. Los paneles de métricas leen valores derivados y los filtros y borradores permanecen en memoria. Falta verificar la persistencia alojada por módulo. Pagos parciales, anticipos, importación incremental y preferencias administrativas carecen de un flujo persistente completo.
3. **¿La versión desplegada coincide con el código actual?** No se pudo confirmar. La URL exige acceso Vercel. La rama local está en `5d41cff` y GitHub solo mostró `main` en `092f226`.
4. **¿Los cálculos financieros son consistentes?** Sí para la semilla y los flujos que cubren las pruebas locales. Quedan por resolver los casos de corte operativo, gastos futuros, históricos que puedan solaparse y pagos parciales o anticipados.
5. **¿Existen problemas de seguridad?** Hay riesgos de exposición por sobredimensionar credenciales, snapshots o logs, y faltan evidencias del aislamiento alojado. En el código revisado, el frontend exige una clave publicable y la prueba SQL rechaza accesos anónimos y cruzados. La revisión de configuración y privilegios reales sigue pendiente.
6. **¿Estamos preparados para conectar n8n?** Hay base para diseñar un piloto de solo lectura. Activarlo requiere verificar el despliegue y las membresías, acordar la fecha de negocio y aprobar un contrato acotado de acceso.
7. **¿Qué debemos resolver antes?** Confirmar el SHA y proyecto real, comparar catálogo y RLS, verificar Auth y lecturas por institución, y acordar fecha operativa, regla de vencimientos y contrato de idempotencia.
8. **¿Cuál debe ser el primer workflow y por qué?** Workflow 01 en simulación y solo lectura. Reutiliza obligaciones y saldos calculados en SQL, funciona sin contactos y permite probar corte, aislamiento y repetibilidad antes de crear tareas o enviar mensajes.
