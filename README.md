# Horizonte

Demostración de resiliencia y planificación financiera para instituciones educativas privadas. Implementa los nueve módulos del prototipo aprobado `Horizonte_v2.html` con React, TypeScript, Vite y datos sintéticos de febrero de 2027 en USD. Con Supabase configurado, los administradores acceden a datos compartidos por institución.

## Instalación y ejecución

Requiere Node.js 22.12 o posterior y npm. Desde la raíz del proyecto:

```sh
npm ci
npm run dev
```

Abrir la URL que imprima Vite, normalmente `http://localhost:5173`. Elegir el modo explícitamente con `VITE_DATA_MODE=demo` o `VITE_DATA_MODE=supabase`; el modo Supabase requiere `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` y nunca cambia silenciosamente a datos locales. `.env.example` muestra las variables esperadas. En PowerShell, si la política de ejecución bloquea `npm.ps1`, usar `npm.cmd` con los mismos argumentos.

## Pruebas y compilación

```sh
npm test
npm run build
npm run test:db
npx playwright install chromium
npm run test:e2e
npm run test:e2e:supabase
```

Vitest y el primer recorrido de Playwright cubren la demostración local. Las pruebas de base de datos ejecutan las migraciones reales en PostgreSQL con PGlite. El segundo recorrido de Playwright usa ese PostgreSQL y un adaptador HTTP de prueba para Auth y la Data API. Para abrir la compilación manualmente, ejecutar `npm run preview`. Opcionalmente, usar `HORIZONTE_BROWSER_CHANNEL=msedge` con una instalación existente de Edge.

## Despliegue en Vercel

Importar el repositorio en Vercel con la raíz del proyecto como directorio de trabajo. `vercel.json` selecciona el preset Vite, ejecuta `npm run build` y publica `dist`. Configurar Supabase primero en Preview usando la [guía manual de Fase 2.1](docs/fase-2-1-preview.md).

## Datos

Con Supabase, los cambios se guardan por institución. **Fuentes de datos** muestra el estado de conexión validado por una respuesta de la institución, además de la configuración segura y los errores recientes. Exporta respaldos relacionales y restaura respaldos ficticios en una demostración aislada, incluido el formato de v2. En modo `demo`, los cambios se conservan localmente bajo la clave `horizonte-v2`. Usar únicamente datos ficticios.

Los detalles de arquitectura, fórmulas y limitaciones están en [Decisiones técnicas](docs/decisiones-tecnicas.md). Las reglas del proyecto están en [AGENTS.md](AGENTS.md).
