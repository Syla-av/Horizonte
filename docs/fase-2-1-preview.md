# Horizonte · Validación de Supabase y Vercel Preview

Destino de pruebas acordado: `ctkdmytjmbllythzbyxj`. Rama: `fase-2-supabase`. Migraciones revisadas: commit `c36ac31`. En este procedimiento tú ejecutas los cambios remotos desde Supabase. El ensayo y la aplicación son archivos distintos.

## 1. Confirmar el destino y ejecutar el ensayo

1. Abre el proyecto en Supabase y compara la referencia visible con `ctkdmytjmbllythzbyxj`. Desde **Connect** o la configuración de API, verifica que la URL sea `https://ctkdmytjmbllythzbyxj.supabase.co`. Usa el SQL Editor del mismo proyecto. El nombre que devuelve `current_database()` no identifica por sí solo el proyecto.
2. Copia y ejecuta [01-preflight.sql](../supabase/manual/01-preflight.sql). Debe mostrar `horizonte_schema_absent = true`, `auth_users_present = true`, `auth_uid_present = true` y `public_horizonte_functions = 0`. Si el historial de la CLI existe, consulta sus versiones con la instrucción comentada. Detente si aparecen objetos de Horizonte o versiones de esta fase en el historial. Conserva el resultado sin incluir datos de usuarios.
3. Copia **todo** [02-ensayo-rollback.sql](../supabase/manual/02-ensayo-rollback.sql) a una consulta nueva y ejecútala de una vez, sin seleccionar líneas. Incluye los cuatro bloques, sus aserciones y la semilla. Termina con `ROLLBACK` y debe devolver `schema_reverted = true` y `public_functions_reverted = true`. Repite el preflight en otra consulta para confirmar la ausencia de los objetos.
4. Comparte únicamente los indicadores y cualquier mensaje de error. **Espera la revisión y autorización antes de ejecutar el paso 2.** Si aparece un error, conserva el texto y el bloque indicado y repite el preflight para comprobar el estado.

| Orden | Bloque | Verificación incorporada |
| --- | --- | --- |
| 01 | Esquema privado, tablas y restricciones | 32 tablas, dominio monetario y esquema sin acceso directo para roles de cliente |
| 02 | RLS y lectura | RLS y políticas en 32 tablas, con acceso a las RPC de lectura solo para autenticados |
| 03 | Operaciones y conciliación | Función de conciliación y permisos de ejecución en la RPC transaccional |
| 04 | Respaldos y demostraciones | Funciones de carga, exportación y restauración, con sus privilegios |

## 2. Aplicar y cargar datos después de la autorización

Si prefieres ejecutar las cuatro migraciones una por una y cargar solo Colegio Horizonte, sigue la [guía de ejecución por bloques](fase-2-1-migraciones-por-bloques.md). Ambos métodos aplican las mismas migraciones. Elige un método de aplicación por proyecto.

1. Copia **todo** [03-aplicar-migraciones.sql](../supabase/manual/03-aplicar-migraciones.sql) y ejecútalo como una sola consulta. Comprueba `tables = 32` y `rls_tables = 32`. El guard de entrada detiene la ejecución si ya existen objetos de Horizonte. Si hay una interrupción o duda sobre el resultado, ejecuta el preflight antes de considerar un nuevo intento.
2. Ejecuta [04-datos-ficticios.sql](../supabase/manual/04-datos-ficticios.sql). Crea dos instituciones con UUID fijos y 300 familias cada una. En la primera ejecución ambas deben mostrar caja **USD 126.000** y proyección de agosto **USD 33.116**. Volver a ejecutar el archivo conserva los movimientos previos y las instituciones ya sembradas.
3. En **Authentication**, habilita el proveedor de correo y contraseña. Mantén deshabilitados el registro público y los inicios de sesión anónimos. En **Users**, crea directamente `preview-a@correo.example` y `preview-b@correo.example` con contraseñas distintas y confirmación de correo aplicada a esas cuentas. Usa la acción de crear un usuario y evita la acción de enviar invitación. El flujo usa `signInWithPassword` y no necesita redirecciones adicionales. En la Data API, confirma que `public` está expuesto para las RPC y que `horizonte` permanece privado. [Configuración de Auth](https://supabase.com/docs/guides/auth/general-configuration) · [API y RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
4. Ejecuta [05-membresias.sql](../supabase/manual/05-membresias.sql) completo. El script encuentra los UUID en Auth a partir de los dos correos confirmados. Si creaste otras direcciones ficticias de `correo.example`, ajusta solo `email_a` y `email_b`. Confirma un miembro activo por institución. El script impide reasignaciones cruzadas y conserva membresías existentes. Para el caso de cuenta válida sin membresía, prueba un inicio de sesión local antes de ejecutar este archivo o usa una tercera cuenta ficticia sin asignar.
5. Registra la referencia del proyecto, UTC, commit, bloques y resultado de las verificaciones. Ejecutar SQL desde el Dashboard no actualiza el historial de la CLI. Si más adelante se usa una CLI, reconciliar por separado ese historial con los objetos aplicados antes de cualquier `db push`. [Migraciones de Supabase](https://supabase.com/docs/guides/deployment/database-migrations)

## 3. Publicar únicamente Preview

1. En Vercel, verifica que el proyecto conectado sea `Syla-av/Horizonte`, que la rama de Production sea `main` y que el destino de la rama `fase-2-supabase` sea **Preview**. Anota el SHA o identificador del despliegue de producción para compararlo al final.
2. En **Settings → Environment Variables**, configura para **Preview** y esa rama `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Toma ambos valores del mismo proyecto Supabase. Para ejecutar localmente, puedes usar `.env.local` con esas dos variables y `npm run dev`. Con ambas vacías se activa la demostración de Fase 1. [Variables de Vercel](https://vercel.com/docs/environment-variables)
3. Desde la copia Git de la rama, revisa `git status`, `git branch --show-current`, `git log -1 --oneline` y `git remote get-url origin`. Tras confirmar el entorno Preview, publica la rama con `git push -u origin HEAD:refs/heads/fase-2-supabase`. En **Deployments**, verifica el SHA, el entorno **Preview** y la URL generada. Si configuraste variables después de una compilación, vuelve a desplegar solo el Preview. Comprueba que el identificador de producción y `main` coincidan con los valores iniciales. [Git y Preview en Vercel](https://vercel.com/docs/git)

## 4. Pruebas contra el proyecto real

En dos perfiles de navegador separados inicia sesión con A y B. Para comprobar el aislamiento mediante la API, usa una sesión local de PowerShell. Las contraseñas se leen con entrada oculta y se retiran del entorno al terminar. El script comprueba acceso anónimo, Auth, lectura propia y rechazo cruzado. La llamada a la RPC de escritura usa una operación desconocida que no puede guardar datos.

```powershell
$env:HORIZONTE_PREVIEW_EMAIL_A = 'preview-a@correo.example'
$env:HORIZONTE_PREVIEW_EMAIL_B = 'preview-b@correo.example'
try {
  $env:HORIZONTE_PREVIEW_PASSWORD_A = [System.Net.NetworkCredential]::new('', (Read-Host 'Contraseña de prueba A' -AsSecureString)).Password
  $env:HORIZONTE_PREVIEW_PASSWORD_B = [System.Net.NetworkCredential]::new('', (Read-Host 'Contraseña de prueba B' -AsSecureString)).Password
  node --env-file=.env.local scripts/check-preview-access.mjs
} finally {
  Remove-Item Env:HORIZONTE_PREVIEW_PASSWORD_A, Env:HORIZONTE_PREVIEW_PASSWORD_B,
              Env:HORIZONTE_PREVIEW_EMAIL_A, Env:HORIZONTE_PREVIEW_EMAIL_B -ErrorAction SilentlyContinue
}
```

| Módulo | Prueba de aceptación en Preview | Estado remoto |
| --- | --- | --- |
| Inicio | Ver métricas de A, recargar e iniciar otra sesión de A. Cambiar a B y comprobar que conserva su línea base. | Pendiente |
| Pensiones y cobranzas | Probar filtros, familia y estudiante. Registrar un recordatorio simulado y un cobro. Comprobar fecha efectiva, aplicación al mes de servicio y ausencia de un cobro duplicado. | Pendiente |
| Retención estudiantil | Abrir un caso y aplicar una facilidad. Confirmar que el cambio aparece al recargar y respeta la deuda previa. | Pendiente |
| Presupuesto y finanzas | Pagar una obligación ficticia. Conciliar el egreso de caja, verificar el estado y la protección contra duplicados. | Pendiente |
| Previsión y escenarios | Comparar la línea base, probar un escenario y guardarlo. Reabrirlo en otra sesión y comprobar que la caja y la cartera registradas se conservan. | Pendiente |
| Metas e inversiones | Crear y editar una meta, y comprobar el límite prudente. Una asignación válida no modifica la caja. | Pendiente |
| Alertas y tareas | Crear, asignar y cambiar el estado de una tarea. Comprobar persistencia y visibilidad solo en su institución. | Pendiente |
| Fuentes de datos | Exportar y restaurar en una tercera institución aislada. Comprobar que A y B conservan sus datos. Ejecutar primero la prueba de aislamiento API mientras cada usuario tenga una sola membresía. | Pendiente |
| Configuración | Cambiar la reserva en A y comprobar que se actualiza en Inicio y Previsión. Verificar que B queda en su valor inicial. | Pendiente |

Registrar la fecha, URL de Preview, resultado por módulo y código de error cuando aplique. Las pruebas del paquete local se ejecutan con `npm run test:preview-sql`. Los tres SQL generados se regeneran con `npm run prepare:preview-sql`. Las cuatro migraciones originales permanecen versionadas.
