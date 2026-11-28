# Horizonte

Demostración de resiliencia y planificación financiera para instituciones educativas privadas. Implementa los nueve módulos del prototipo aprobado `Horizonte_v2.html` con React, TypeScript, Vite y datos sintéticos de febrero de 2027 en USD.

## Instalación y ejecución

Requiere Node.js 22.12 o posterior y npm. Desde la raíz del proyecto:

```sh
npm ci
npm run dev
```

Abrir la URL que imprima Vite, normalmente `http://localhost:5173`. La demostración funciona sin variables de entorno. En PowerShell, si la política de ejecución bloquea `npm.ps1`, usar `npm.cmd` con los mismos argumentos.

## Pruebas y compilación

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Vitest verifica los cálculos, las operaciones y los respaldos. Playwright levanta una vista previa del resultado de producción en el puerto 4173 y comprueba los flujos de los nueve módulos. Para abrir la compilación manualmente, ejecutar `npm run preview` después de compilar. Opcionalmente, usar `HORIZONTE_BROWSER_CHANNEL=msedge` para probar con una instalación existente de Edge.

## Despliegue en Vercel

Importar el repositorio en Vercel con la raíz del proyecto como directorio de trabajo. `vercel.json` selecciona el preset Vite, ejecuta `npm run build` y publica `dist`. La navegación funciona dentro de la página principal. El entorno de despliegue puede usar Node.js 22.x o 24.x y dejar vacías las variables de integración.

## Datos

Los cambios se guardan en el navegador bajo la clave `horizonte-v2`. En **Fuentes de datos** se pueden exportar y restaurar respaldos JSON de la demostración, incluidos los respaldos válidos del prototipo. Para trasladar datos entre el archivo HTML, la vista local y Vercel, exportar en el origen y restaurar en el destino. Usar únicamente datos ficticios.

Los detalles de arquitectura, fórmulas y limitaciones están en [Decisiones técnicas](docs/decisiones-tecnicas.md). Las reglas del proyecto están en [AGENTS.md](AGENTS.md).
