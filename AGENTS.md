# Reglas del proyecto Horizonte

- Usar `Horizonte_v2.html` como referencia de diseño y comportamiento. Preservar sus nueve módulos y las relaciones entre ellos.
- Mantener React y TypeScript estricto. Reutilizar los componentes compartidos, los cálculos del dominio y las acciones tipadas. Las vistas consumen el proveedor de estado.
- Conservar datos sintéticos, USD y el período de demostración de febrero de 2027. Mantener la compatibilidad con respaldos válidos de v2. Validar antes de persistir una restauración.
- En Fase 2, persistir mediante operaciones transaccionales de Supabase. Usar PostgreSQL como fuente de indicadores y mantener los escenarios en entidades independientes. La demostración de Fase 1 funciona localmente cuando ambas variables de Supabase están vacías.
- Mantener RLS activo y validar membresía en cada RPC. Usar datos ficticios y recordatorios simulados. Las claves secretas, las credenciales de PostgreSQL y n8n se reservan para el servidor.
- Probar migraciones con `npm run test:db` y `supabase test db` cuando la pila local esté disponible. Verificar los recorridos afectados con Vitest y Playwright, ejecutar `npm run build` y documentar los cambios de cálculo.
