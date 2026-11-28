# Recuperar una instalación parcial de Horizonte

## Auditoría de las migraciones originales

| Migración | Orden y dependencias |
| --- | --- |
| `20261128000100` | Crea `horizonte`, el dominio monetario, 32 tablas y sus índices. Las tablas que reciben referencias se crean antes de las que declaran esas claves foráneas. `auth.users` ya debe existir en Supabase. |
| `20261128000200` | Crea `horizonte.is_member(uuid)` una sola vez, habilita RLS, instala las políticas y define las consultas y RPC de lectura. Las políticas que usan `is_member` se crean después de la función. La política de `memberships` verifica `auth.uid()` directamente, por lo que no recurre a `is_member`. |
| `20261128000300` | Crea los auxiliares transaccionales y la RPC de operaciones. Usa las tablas y las funciones de lectura de los pasos anteriores. |
| `20261128000400` | Crea las funciones de semilla, respaldos y restauración. Utiliza la conciliación del bloque 03 y completa los permisos del auxiliar de membresía. |

Las cuatro migraciones se ejecutaron en el orden original en una base PostgreSQL nueva. En ese conjunto no hay firmas duplicadas ni dependencias circulares que impidan la instalación. Las declaraciones `GRANT` y `REVOKE` se repiten deliberadamente para establecer los permisos finales.

`42723` en `create function horizonte.is_member(p_institution uuid)` significa que esa firma ya está registrada en `horizonte`. El SQL del bloque 02 es de creación y no se puede repetir tal cual. Una función con el mismo nombre en `public` es independiente. Las tablas de negocio quedan en `horizonte` y las RPC de la aplicación en `public`. Para comprobar el esquema y la firma, ejecuta [diagnosticar-horizonte.sql](../supabase/manual/diagnosticar-horizonte.sql).

Los archivos originales carecen de una transacción explícita. Pegar fragmentos o aplicar varios bloques como consultas separadas puede dejar un subconjunto aplicado. Los paquetes por bloque llevan transacción para cada archivo. Un fallo de un archivo revierte ese archivo, mientras que un `COMMIT` anterior permanece.

## Instalar o recuperar desde el SQL Editor

1. Abre el proyecto Preview verificado. Ejecuta el diagnóstico de solo lectura y guarda el resultado.
2. En una consulta nueva, pega **todo** [instalar-o-recuperar-horizonte.sql](../supabase/manual/instalar-o-recuperar-horizonte.sql) y ejecútalo. Este instalador sustituye a la secuencia por bloques para la recuperación. Usa una sola transacción para toda la estructura, RLS y permisos.
3. La última consulta debe devolver `tables = 32`, `rls_tables = 32`, `rls_policies = 32` y `public_rpcs = 6`.
4. Si el instalador enumera definiciones distintas, conserva el error. Coteja los objetos indicados con las migraciones. Un propietario diferente, una política adicional o una definición escrita de otra manera requieren revisión manual. El instalador revierte la operación y conserva los objetos encontrados.
5. Carga la semilla por separado solo si deseas los datos ficticios de la institución de demostración. Ejecuta [05-datos-horizonte.sql](../supabase/manual/por-bloques/05-datos-horizonte.sql). La primera carga debe mostrar 300 familias, USD 126.000 de caja y USD 33.116 proyectados a agosto. Repetirla conserva los datos existentes.

El instalador deriva las definiciones de las cuatro migraciones sin editar los archivos originales. Compara tablas, columnas, restricciones, índices, políticas y firmas y cuerpos de funciones antes de actuar. Conserva los objetos compatibles y sus registros, crea los faltantes y aplica los permisos previstos para los roles del cliente. Verifica RLS al final y mantiene el esquema privado. El inventario compara las expresiones devueltas por PostgreSQL. Una diferencia de formato en una versión del servidor también puede detener la ejecución para revisión. [RLS en Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)

El SQL Editor no añade registros al historial de migraciones de la CLI. Registra el resultado de la recuperación antes de usar otros métodos de despliegue. [Migraciones de Supabase](https://supabase.com/docs/guides/deployment/database-migrations)

El mismo archivo se probó en PostgreSQL 17.5 y 19.0 locales. Se verificaron la instalación nueva, la recuperación con `is_member` y una política ya existentes, la recreación de un índice faltante, la conservación de datos al reejecutar y el rechazo de una función incompatible sin aplicar cambios.

Para volver a probar localmente, usa `npm run test:recovery-sql`. Si cambian las migraciones originales, regenera el archivo con `npm run prepare:recovery-sql`.
