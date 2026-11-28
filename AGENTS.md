# Reglas del proyecto Horizonte

- Usar `Horizonte_v2.html` como referencia de diseño y comportamiento. Preservar sus nueve módulos y las relaciones entre ellos.
- Mantener React y TypeScript estricto. Reutilizar los componentes compartidos, los cálculos del dominio y las acciones tipadas. Las vistas consumen el proveedor de estado.
- Conservar datos sintéticos, USD y el período de demostración de febrero de 2027. Mantener la compatibilidad con respaldos válidos de v2. Validar antes de persistir una restauración.
- Guardar los cambios mediante el repositorio local. Mantener los escenarios hipotéticos en memoria y preservar la separación entre caja, cartera, reserva y metas.
- Mantener Supabase y n8n inactivos durante la Fase 1. Usar datos ficticios y recordatorios simulados. Proteger cualquier futura credencial del lado servidor.
- Verificar cambios financieros con Vitest y los recorridos afectados con Playwright. Ejecutar `npm run build` antes de entregar. Documentar los cambios de cálculo y los supuestos financieros.
