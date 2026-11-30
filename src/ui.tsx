import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { mensajeError } from './api'
import { ESTADO, iniciales } from './formato'
import { Icono } from './Icono'
import type { EstadoMembresia } from './tipos'

/* ------------------------------ avisos (toasts) ------------------------------ */
type Aviso = { id: number; texto: string; tipo: 'ok' | 'error' }
const oyentesAviso = new Set<(a: Aviso) => void>()
let contador = 0

export function avisar(texto: string, tipo: Aviso['tipo'] = 'ok') {
  const a = { id: ++contador, texto, tipo }
  oyentesAviso.forEach((f) => f(a))
}
export const avisarError = (e: unknown) => avisar(mensajeError(e), 'error')

export function Avisos() {
  const [lista, setLista] = useState<Aviso[]>([])
  const quitar = (id: number) => setLista((l) => l.filter((x) => x.id !== id))
  useEffect(() => {
    const f = (a: Aviso) => {
      setLista((l) => [...l, a])
      setTimeout(() => quitar(a.id), a.tipo === 'error' ? 6000 : 3000)
    }
    oyentesAviso.add(f)
    return () => void oyentesAviso.delete(f)
  }, [])
  return (
    <div className="avisos" role="status" aria-live="polite">
      {lista.map((a) => (
        <div key={a.id} className={`aviso shadow ${a.tipo === 'error' ? 'aviso-error' : 'aviso-ok'}`} onClick={() => quitar(a.id)} title="Toca para cerrar">
          <Icono n={a.tipo === 'error' ? 'alerta' : 'check'} t={18} />
          <span className="flex-grow-1">{a.texto}</span>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------ ventana modal ------------------------------ */
export function Modal({
  titulo,
  onCerrar,
  children,
  pie,
  ancho = 'md',
}: {
  titulo: ReactNode
  onCerrar: () => void
  children: ReactNode
  pie?: ReactNode
  ancho?: 'sm' | 'md' | 'lg'
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    document.addEventListener('keydown', tecla)
    document.body.classList.add('con-modal')
    return () => {
      document.removeEventListener('keydown', tecla)
      document.body.classList.remove('con-modal')
    }
  }, [onCerrar])

  return createPortal(
    <div className="fondo-modal" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className={`ventana ventana-${ancho} shadow-lg`} role="dialog" aria-modal="true">
        <div className="ventana-cabecera">
          <h2 className="h5 m-0">{titulo}</h2>
          <button type="button" className="btn btn-sm btn-link text-body p-1" onClick={onCerrar} aria-label="Cerrar">
            <Icono n="cerrar" />
          </button>
        </div>
        <div className="ventana-cuerpo">{children}</div>
        {pie && <div className="ventana-pie">{pie}</div>}
      </div>
    </div>,
    document.body,
  )
}

/* ------------------------------ piezas chicas ------------------------------ */
export function EstadoBadge({ estado }: { estado: EstadoMembresia }) {
  const e = ESTADO[estado]
  return <span className={`badge rounded-pill ${e.clase}`}>{e.texto}</span>
}

export function Avatar({ nombre, grande }: { nombre: string; grande?: boolean }) {
  return <div className={grande ? 'avatar-grande' : 'avatar'}>{iniciales(nombre)}</div>
}

export function PuntoEstado({
  activo,
  si = 'Activo',
  no = 'Inactivo',
  color,
}: {
  activo?: boolean
  si?: string
  no?: string
  color?: string
}) {
  const fondo = color ?? (activo ? '#198754' : '#adb5bd')
  return (
    <span className="small text-nowrap">
      <span className="punto-estado" style={{ background: fondo }} />
      {activo === undefined ? si : activo ? si : no}
    </span>
  )
}

export function Buscador({
  valor,
  onChange,
  placeholder = 'Buscar…',
  className = '',
  tamano,
  autoFocus,
  onFocus,
  children,
}: {
  valor: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
  tamano?: 'sm' | 'lg'
  autoFocus?: boolean
  onFocus?: () => void
  children?: ReactNode
}) {
  return (
    <div className={`input-group ${tamano ? `input-group-${tamano}` : ''} ${className}`.trim()}>
      <span className="input-group-text">
        <Icono n="buscar" t={tamano === 'sm' ? 14 : 18} />
      </span>
      <input
        className="form-control"
        placeholder={placeholder}
        value={valor}
        autoFocus={autoFocus}
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
      />
      {valor && (
        <button type="button" className="btn btn-outline-secondary" onClick={() => onChange('')} aria-label="Limpiar búsqueda" title="Limpiar búsqueda">
          <Icono n="cerrar" t={tamano === 'sm' ? 14 : 16} />
        </button>
      )}
      {children}
    </div>
  )
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="d-flex align-items-center gap-2 text-secondary py-4 justify-content-center">
      <span className="spinner-border spinner-border-sm" aria-hidden="true" />
      {texto}
    </div>
  )
}

export function Vacio({ children }: { children: ReactNode }) {
  return <div className="text-center text-secondary py-4 small">{children}</div>
}

/** Carga datos al montar y cuando cambian las dependencias. Devuelve [datos, recargar, cargando]. */
export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[] = []): [T | undefined, () => Promise<void>, boolean] {
  const [datos, setDatos] = useState<T>()
  const [cargando, setCargando] = useState(true)
  // `cargar` cambia en cada render; lo que decide cuándo recargar son las dependencias que se pasan.
  const recargar = useCallback(async () => {
    setCargando(true)
    try {
      setDatos(await cargar())
    } catch (e) {
      avisarError(e)
    } finally {
      setCargando(false)
    }
  }, deps)
  useEffect(() => {
    void recargar()
  }, [recargar])
  return [datos, recargar, cargando]
}

/** Campo de formulario con su etiqueta. */
export function Campo({ etiqueta, children, ayuda, className = '' }: { etiqueta: string; children: ReactNode; ayuda?: string; className?: string }) {
  return (
    <label className={`d-block ${className}`}>
      <span className="form-label small fw-semibold mb-1 d-block">{etiqueta}</span>
      {children}
      {ayuda && <span className="form-text d-block">{ayuda}</span>}
    </label>
  )
}

/* ------------------------------ botón de acción con icono (tablas) ------------------------------ */
type TonoAccion = 'normal' | 'peligro' | 'exito' | 'aviso'
export function BotonIcono({
  icono,
  titulo,
  onClick,
  tono = 'normal',
  disabled,
  href,
}: {
  icono: string
  titulo: string
  onClick?: () => void
  tono?: TonoAccion
  disabled?: boolean
  href?: string
}) {
  const clase = `boton-icono tono-${tono}`
  if (href)
    return (
      <a className={clase} href={href} target="_blank" rel="noreferrer" title={titulo} aria-label={titulo}>
        <Icono n={icono} t={17} />
      </a>
    )
  return (
    <button type="button" className={clase} onClick={onClick} disabled={disabled} title={titulo} aria-label={titulo}>
      <Icono n={icono} t={17} />
    </button>
  )
}

/* ------------------------------ confirmación (reemplaza al confirm() del navegador) ------------------------------ */
type Pregunta = { id: number; titulo: string; mensaje?: string; aceptar: string; peligro: boolean; resolver: (ok: boolean) => void }
const oyentesPregunta = new Set<(p: Pregunta) => void>()

/** Uso: `if (!(await confirmar({ titulo: '¿Eliminar?', peligro: true }))) return` */
export function confirmar(o: { titulo: string; mensaje?: string; aceptar?: string; peligro?: boolean }): Promise<boolean> {
  return new Promise((resolver) => {
    if (!oyentesPregunta.size) return resolver(window.confirm([o.titulo, o.mensaje].filter(Boolean).join('\n\n')))
    const p: Pregunta = { id: ++contador, titulo: o.titulo, mensaje: o.mensaje, aceptar: o.aceptar ?? 'Aceptar', peligro: o.peligro ?? false, resolver }
    oyentesPregunta.forEach((f) => f(p))
  })
}

export function Confirmaciones() {
  const [actual, setActual] = useState<Pregunta | null>(null)
  useEffect(() => {
    const f = (p: Pregunta) => setActual(p)
    oyentesPregunta.add(f)
    return () => void oyentesPregunta.delete(f)
  }, [])
  if (!actual) return null
  const responder = (ok: boolean) => {
    actual.resolver(ok)
    setActual(null)
  }
  return (
    <Modal
      titulo={actual.titulo}
      ancho="sm"
      onCerrar={() => responder(false)}
      pie={
        <>
          <button className="btn btn-outline-secondary" onClick={() => responder(false)}>
            Cancelar
          </button>
          <button className={`btn ${actual.peligro ? 'btn-danger' : 'btn-primary'}`} autoFocus onClick={() => responder(true)}>
            {actual.aceptar}
          </button>
        </>
      }
    >
      {actual.mensaje && <p className="mb-0">{actual.mensaje}</p>}
    </Modal>
  )
}

/* ------------------------------ paginado (igual en todas las tablas) ------------------------------ */
const TAMANOS_PAGINA = [10, 25, 50]

/** Pagina una lista en el navegador. Devuelve las filas de la página actual y el pie con los controles.
 *  Uso: `const pag = usePaginado(lista)` → `pag.visibles.map(...)` y `{pag.pie}` debajo de la tabla. */
export function usePaginado<T>(items: readonly T[], porPaginaInicial = 10) {
  const [pagina, setPagina] = useState(1)
  const [porPagina, setPorPagina] = useState(porPaginaInicial)
  const total = items.length
  const paginas = Math.max(1, Math.ceil(total / porPagina))
  const actual = Math.min(pagina, paginas)

  // Si cambia la lista (filtro, búsqueda) se vuelve a la primera página.
  useEffect(() => setPagina(1), [total, porPagina])

  const visibles = items.slice((actual - 1) * porPagina, actual * porPagina)
  const pie = total === 0 ? null : <Paginado total={total} pagina={actual} paginas={paginas} porPagina={porPagina} onPagina={setPagina} onPorPagina={setPorPagina} />
  return { visibles, pie }
}

function Paginado({ total, pagina, paginas, porPagina, onPagina, onPorPagina }: { total: number; pagina: number; paginas: number; porPagina: number; onPagina: (p: number) => void; onPorPagina: (n: number) => void }) {
  const desde = (pagina - 1) * porPagina + 1
  const hasta = Math.min(pagina * porPagina, total)
  // Páginas a mostrar: la primera, la última y las vecinas de la actual (con "…" en los huecos).
  const numeros = [...new Set([1, pagina - 1, pagina, pagina + 1, paginas])].filter((n) => n >= 1 && n <= paginas).sort((a, b) => a - b)
  return (
    <div className="paginado">
      <span className="text-secondary small">
        Mostrando {desde}–{hasta} de {total}
      </span>
      <div className="d-flex align-items-center gap-2 flex-wrap">
        <select className="form-select form-select-sm" style={{ width: 'auto' }} value={porPagina} onChange={(e) => onPorPagina(Number(e.target.value))} aria-label="Filas por página">
          {TAMANOS_PAGINA.map((n) => (
            <option key={n} value={n}>
              {n} por página
            </option>
          ))}
        </select>
        {paginas > 1 && (
          <nav className="d-flex gap-1" aria-label="Páginas">
            <button className="pagina" disabled={pagina === 1} onClick={() => onPagina(pagina - 1)} aria-label="Página anterior">
              <Icono n="volver" t={14} />
            </button>
            {numeros.map((n, i) => (
              <span key={n} className="d-flex gap-1">
                {i > 0 && n - numeros[i - 1]! > 1 && <span className="pagina-hueco">…</span>}
                <button className={`pagina ${n === pagina ? 'activa' : ''}`} onClick={() => onPagina(n)} aria-current={n === pagina ? 'page' : undefined}>
                  {n}
                </button>
              </span>
            ))}
            <button className="pagina" disabled={pagina === paginas} onClick={() => onPagina(pagina + 1)} aria-label="Página siguiente">
              <Icono n="flecha" t={14} />
            </button>
          </nav>
        )}
      </div>
    </div>
  )
}
