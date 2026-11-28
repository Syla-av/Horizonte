# Decisiones técnicas y limitaciones

## Arquitectura

- `src/modules` contiene las nueve vistas. `src/components` agrupa los elementos visuales reutilizados, los formularios y el gráfico SVG de liquidez. Lucide sustituye los símbolos de interfaz y los SVG originales conservan la marca y la ilustración.
- `src/domain` define los datos de la demostración, las funciones de cálculo y los comandos de negocio. `src/state` encola las operaciones de una instancia y confirma los cambios en la interfaz después de guardarlos. Las proyecciones son funciones puras con parámetros efímeros. El botón de contingencia crea explícitamente una tarea.
- `PlanningRepository` ofrece carga y guardado asíncronos. La clave, los campos y las tuplas de obligaciones coinciden con el formato de la v2. Si el respaldo local es incompatible, se muestran los datos de demostración y un aviso. Una restauración inválida conserva el estado actual.
- `PlanningEvents` recibe eventos tipados después de confirmar la persistencia. Su adaptador local es inactivo. La futura integración con n8n debe ejecutarse del lado servidor. Las variables reservadas de `.env.example` quedan vacías en esta fase.

## Fórmulas revisadas

| Indicador | Cálculo y supuesto |
| --- | --- |
| Cartera | El saldo familiar comprende la pensión actual impaga y la deuda anterior. Por vencer suma las pensiones pendientes. Cartera vencida suma pensiones en mora y deuda anterior. |
| Cobros y caja | Al liquidar una familia, la caja recibe el saldo completo. El indicador de febrero cuenta la pensión de febrero y la recuperación previa queda reflejada en la caja y el historial. Las propuestas de acuerdo mantienen la caja. |
| Presupuesto | El plan acumulado suma septiembre a febrero por USD 364.500. El plan anual suma septiembre a junio por USD 580.500. Los gastos pagados suman USD 205.000 históricos más las obligaciones de febrero marcadas como pagadas. Esta suma también funciona si se restaura un conjunto de obligaciones con un total distinto. |
| Equilibrio | USD 41.000 de gasto operativo mensual dividido por USD 180 de pensión nominal, redondeado hacia arriba, da 228 estudiantes bajo el supuesto de cobro completo. |
| Previsión | Parte de la caja menos las obligaciones de febrero pendientes. Aplica la tasa de cobro a pensiones netas de descuentos de marzo a junio. Los retiros hipotéticos reducen esa base por la pensión neta media por estudiante activo. Cada mes de marzo a agosto resta USD 41.000. Cartera recuperada, gasto extraordinario y ahorro puntual se aplican una vez en marzo. |
| Fondos protegidos | Reserva más metas asignadas. La brecha usa el saldo mensual mínimo. El aporte prudente toma el menor margen entre caja libre inmediata y margen proyectado del escenario base, con piso de cero. Un aporte reduce la caja libre y deja intacto el saldo bancario. |

La vista de Inicio usa la misma referencia de fondos protegidos que Previsión. Con los datos iniciales, agosto termina con USD 33.116, la brecha es USD 25.884 y el aporte prudente es USD 0. Los resultados monetarios se conservan con precisión de centavos.

## Límites de la Fase 1

- Una familia tiene un estudiante en esta demostración. La cuota del mes se liquida junto con la deuda anterior mediante un pago completo. El acuerdo muestra una estimación por cuota. La fase cubre caja y proyecciones, con un calendario fijo y un costo operativo mensual de referencia.
- Los datos se guardan por perfil y origen del navegador. Pestañas abiertas simultáneamente tienen instantáneas independientes. Las copias JSON permiten trasladar el estado y los escenarios se reinician al recargar.
- Los correos de la semilla nueva usan el dominio reservado `correo.example`. Los respaldos previos conservan sus valores de contacto. El historial y las comunicaciones son de demostración. Supabase, n8n y el envío real permanecen desactivados.
