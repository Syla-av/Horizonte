# Aplicar Horizonte desde el SQL Editor, por bloques

El proyecto acordado para Preview tiene referencia `ctkdmytjmbllythzbyxj`. Verifícala en el Dashboard. Las tablas se crean en el esquema privado `horizonte`. Las funciones que usa la aplicación se exponen como RPC en `public`. Por eso, que `public` esté vacío de tablas es compatible tanto con una base nueva como con una que ya tiene Horizonte.

## Aplicación

1. Ejecuta [01-preflight.sql](../supabase/manual/01-preflight.sql). En una instalación nueva debe indicar `horizonte_schema_absent = true`, `public_horizonte_functions = 0`, `auth_users_present = true` y `auth_uid_present = true`. Si el esquema ya existe o aparece `42723` al crear una función, usa la [guía de recuperación](horizonte-recuperar-instalacion.md).
2. Si todavía falta ensayar en la instancia, ejecuta [02-ensayo-rollback.sql](../supabase/manual/02-ensayo-rollback.sql) completo. Su última consulta debe devolver `schema_reverted = true` y `public_functions_reverted = true`. El ensayo termina en `ROLLBACK`. Cuando quieras aplicar, empieza por el archivo 01 de la tabla siguiente.
3. Abre una consulta nueva por archivo. Copia todo el archivo, ejecuta y revisa su última consulta. Las consultas de verificación son las últimas sentencias y también pueden ejecutarse por separado. Si aparece un error, detente en ese bloque. Los bloques previos que alcanzaron `COMMIT` quedan aplicados.

| Orden | Archivo completo | Resultado de la consulta de verificación |
| --- | --- | --- |
| 1 | [01-esquema.sql](../supabase/manual/por-bloques/01-esquema.sql) | `tables = 32`, `rls_tables = 32`, y `anon_schema_usage` y `authenticated_schema_usage` en `false` |
| 2 | [02-rls-y-lectura.sql](../supabase/manual/por-bloques/02-rls-y-lectura.sql) | `rls_tables = 32`, `tables_with_policies = 32`, `snapshot_exists = true`, `anon_execute = false`, `authenticated_execute = true` |
| 3 | [03-operaciones.sql](../supabase/manual/por-bloques/03-operaciones.sql) | Una fila para `horizonte_execute` con `exists_in_db = true`, `anon_execute = false` y `authenticated_execute = true` |
| 4 | [04-respaldos-y-demostracion.sql](../supabase/manual/por-bloques/04-respaldos-y-demostracion.sql) | Dos filas, para `horizonte_export` y `horizonte_new_demo`, con los mismos permisos esperados |
| 5 | [05-datos-horizonte.sql](../supabase/manual/por-bloques/05-datos-horizonte.sql) | Una fila de Colegio Horizonte con 300 familias, caja inicial de USD 126.000 y previsión a agosto de USD 33.116 |

Cada uno de los cuatro archivos incorpora el SQL original. El primer archivo también habilita RLS antes de confirmar, para proteger el intervalo hasta que el segundo cree las políticas. Completa los cuatro bloques antes de conectar la aplicación. Si ya aplicaste el archivo combinado, usa las consultas de verificación de los archivos individuales. Elige una sola vía de aplicación.

## Cuenta administrativa

1. En **Authentication**, verifica que el proveedor de correo y contraseña esté habilitado. Deja deshabilitados el registro público y los inicios de sesión anónimos. Desde **Authentication → Users**, crea directamente `preview-a@correo.example`, asigna una contraseña y confirma el correo de esa cuenta. Usa la opción de crear el usuario para evitar el envío de una invitación. [Configuración de Supabase Auth](https://supabase.com/docs/guides/auth/general-configuration) · [Usuarios de Supabase](https://supabase.com/docs/guides/auth/users)
2. Ejecuta [06-admin-horizonte.sql](../supabase/manual/por-bloques/06-admin-horizonte.sql) completo. Busca el UUID del usuario confirmado en Auth y lo asocia con Colegio Horizonte. Si usaste otra dirección ficticia de `correo.example`, cambia solo `test_email`. La consulta final debe mostrar `role = admin` y `active = true`.
3. En la Data API, mantén `public` expuesto para las RPC y `horizonte` privado. En Preview, configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` del mismo proyecto e inicia sesión con la cuenta de prueba.

El SQL Editor no registra los bloques en el historial de migraciones de Supabase. Anota los que aplicaste y sus resultados. Los archivos originales permanecen en el repositorio. [Migraciones de Supabase](https://supabase.com/docs/guides/deployment/database-migrations)
