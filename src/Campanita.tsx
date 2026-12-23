import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { ir } from './App'
import { bs, enlaceWhatsApp, fecha } from './formato'
import { Icono } from './Icono'
import type { Notificacion } from './tipos'

/* Campanita de avisos (arriba a la derecha): a quién se le acabó el plan y qué deudas hay que cobrar hoy.
   Los avisos los arma el servidor; acá solo se recuerda cuáles ya vio este usuario en este equipo. */
const CADA_MS = 5 * 60 * 1000

function leerVistos(clave: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(clave) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

export function Campanita({ usuarioId, recargarCon }: { usuarioId: string; recargarCon: unknown }) {
  const clave = `posgym-avisos-vistos-${usuarioId}`
  const [avisos, setAvisos] = useState<Notificacion[]>([])
  const [vistos, setVistos] = useState<Set<string>>(() => leerVistos(clave))
  const [abierta, setAbierta] = useState(false)
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let vivo = true
    const cargar = () => api.notificaciones().then((l) => vivo && setAvisos(l), () => {})
    cargar()
    const t = window.setInterval(cargar, CADA_MS)
    return () => {
      vivo = false
      window.clearInterval(t)
    }
  }, [recargarCon])

  // Cerrar al tocar afuera.
  useEffect(() => {
    if (!abierta) return
    const f = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierta(false)
    }
    document.addEventListener('mousedown', f)
    return () => document.removeEventListener('mousedown', f)
  }, [abierta])

  const nuevos = avisos.filter((a) => !vistos.has(a.id)).length

  function abrir() {
    const sig = !abierta
    setAbierta(sig)
    if (sig && nuevos > 0) {
      // Solo se guardan los avisos que siguen vigentes: la lista no crece para siempre.
      const ids = new Set(avisos.map((a) => a.id))
      setVistos(ids)
      localStorage.setItem(clave, JSON.stringify([...ids]))
    }
  }

  const cobrar = avisos.filter((a) => a.tipo === 'cobrar')
  const vencieron = avisos.filter((a) => a.tipo === 'vencio')

  const fila = (a: Notificacion) => {
    const wa = enlaceWhatsApp(
      a.telefono,
      a.tipo === 'cobrar'
        ? `Hola ${a.alumno.split(' ')[0]}, te recordamos que hoy quedamos en el pago de ${bs(a.monto ?? 0)}. ¡Te esperamos!`
        : `Hola ${a.alumno.split(' ')[0]}, tu plan venció el ${fecha(a.fecha)}. ¿Quieres renovarlo?`,
    )
    return (
      <div key={a.id} className={`aviso-item ${vistos.has(a.id) ? '' : 'nuevo'}`}>
        <span className={`aviso-punto ${a.tipo}`} />
        <div className="min-w-0 flex-grow-1">
          <div className="fw-semibold lh-sm">{a.titulo}</div>
          <div className="small text-secondary">{a.detalle}</div>
          <div className="d-flex gap-2 mt-1">
            <button
              type="button"
              className="btn btn-sm btn-primary py-0"
              onClick={() => {
                setAbierta(false)
                ir('cobrar', a.alumnoId)
              }}
            >
              {a.tipo === 'cobrar' ? `Cobrar ${bs(a.monto ?? 0)}` : 'Renovar o dejar deuda'}
            </button>
            {wa && (
              <a className="btn btn-sm btn-outline-success py-0" href={wa} target="_blank" rel="noreferrer" title="Escribir por WhatsApp">
                <Icono n="whatsapp" t={14} />
              </a>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="position-relative" ref={caja}>
      <button
        type="button"
        className={`btn-cabecera campanita ${nuevos > 0 ? 'con-nuevos' : ''}`}
        onClick={abrir}
        title={avisos.length ? `${avisos.length} avisos` : 'Sin avisos'}
        aria-label={`Avisos${nuevos ? `: ${nuevos} nuevos` : ''}`}
        aria-expanded={abierta}
      >
        <Icono n="campana" t={17} />
        {nuevos > 0 && <span className="campanita-numero">{nuevos > 99 ? '99+' : nuevos}</span>}
      </button>
      {abierta && (
        <div className="panel-avisos shadow" role="dialog" aria-label="Avisos">
          <div className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom">
            <strong>Avisos</strong>
            <span className="small text-secondary">{avisos.length === 0 ? 'Todo al día' : `${avisos.length} en total`}</span>
          </div>
          <div className="panel-avisos-cuerpo">
            {avisos.length === 0 && <div className="text-secondary small text-center py-4">No hay avisos por ahora.</div>}
            {cobrar.length > 0 && <div className="aviso-grupo">Hay que cobrar</div>}
            {cobrar.map(fila)}
            {vencieron.length > 0 && <div className="aviso-grupo">Se les acabó el plan</div>}
            {vencieron.map(fila)}
          </div>
          {cobrar.length > 0 && (
            <button
              type="button"
              className="btn btn-link btn-sm w-100 border-top rounded-0"
              onClick={() => {
                setAbierta(false)
                ir('deudas')
              }}
            >
              Ver todas las deudas
            </button>
          )}
        </div>
      )}
    </div>
  )
}
