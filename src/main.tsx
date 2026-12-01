import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'bootstrap/dist/css/bootstrap.min.css'
import './styles.css'
import { App } from './App'
import { Publica } from './vistas/Publica'
import { NOMBRE_SISTEMA } from './marca'

document.title = NOMBRE_SISTEMA

// Color de marca y tema del gimnasio (se aplica al importar, antes de pintar).
import './apariencia'

// En celular cada fila de tabla se muestra como tarjeta ("Etiqueta: valor"). La etiqueta de cada celda se copia del
// encabezado de su columna, para todas las tablas .tabla-app, sin tener que escribirla a mano en cada una.
function etiquetarTablas() {
  document.querySelectorAll<HTMLTableElement>('table.tabla-app').forEach((tabla) => {
    const titulos = [...tabla.querySelectorAll('thead th')].map((th) => th.textContent?.trim() ?? '')
    tabla.querySelectorAll('tbody tr').forEach((fila) =>
      [...fila.children].forEach((celda, i) => {
        if (titulos[i] && celda.getAttribute('data-label') !== titulos[i]) celda.setAttribute('data-label', titulos[i])
      }),
    )
  })
}
new MutationObserver(etiquetarTablas).observe(document.getElementById('root')!, { childList: true, subtree: true })
new MutationObserver(etiquetarTablas).observe(document.body, { childList: true })

// #/info/{sucursal}: la página pública a la que lleva el QR (sin iniciar sesión).
const publica = /^#\/info\/([0-9a-f-]{36})/i.exec(location.hash)

createRoot(document.getElementById('root')!).render(<StrictMode>{publica ? <Publica sucursalId={publica[1]!} /> : <App />}</StrictMode>)
