# POS Gym — Frontend (nombre provisional)

Web de POS Gym: cobrar, alumnos, caja, catálogo (disciplinas, planes, productos), ventas y ajustes. Se adapta a celular.
La API está en el proyecto hermano [`../PosGym-Backend`](../PosGym-Backend).

| | |
|---|---|
| Stack | React 19 + TypeScript + Vite · Bootstrap 5.3 (solo CSS) · iconos SVG propios |
| Paquetes | **pnpm** (nunca npm). El archivo de bloqueo es `pnpm-lock.yaml`. |
| Navegación | Por hash (`#/cobrar`, `#/alumnos/{id}`…), sin dependencias |
| Tema | Claro/oscuro y color de marca por gimnasio (`src/apariencia.ts`) |

**Sucursales:** el selector de arriba a la derecha guarda la sucursal en `localStorage` (`posgym-sucursal`) y `api.ts` la manda
en la cabecera `X-Sucursal` en cada pedido. Administración también puede elegir "Todas las sucursales" (solo mirar: Cobrar,
Caja y Catálogo piden elegir una). Al cambiar de sucursal las pantallas se montan de nuevo y recargan sus datos.

El nombre del sistema que se ve en pantalla está en un solo lugar: `src/marca.ts` (y el `<title>` de `index.html`).

## Arrancar en desarrollo

Con la API corriendo en http://localhost:5180 (ver el README del backend):

```powershell
pnpm install
pnpm dev        # http://localhost:5183 · desde el celular: http://IP-DE-TU-PC:5183 (misma wifi)
```

Vite redirige `/api` a `http://localhost:5180` (`vite.config.ts`), así no hay problemas de CORS en desarrollo.

## Compilar

```powershell
pnpm run build  # revisa tipos (tsc -b) y genera dist/
```

## Estructura

```
src/
├── api.ts          Llamadas a la API, sesión guardada y permisos (puede())
├── tipos.ts        Espejo de los DTO de la API
├── ui.tsx          Avisos, modales, confirmar, paginado, botones con icono
├── impresion.tsx   Ticket de 80/58 mm y reporte de cierre de caja (window.print)
├── horarios.ts     Días y texto de horarios
├── marca.ts        Nombre comercial del sistema
└── vistas/         Una pantalla por archivo (Cobrar, Alumnos, ImportarAlumnos, Caja, Catalogo, Ventas, Ajustes…)
```
