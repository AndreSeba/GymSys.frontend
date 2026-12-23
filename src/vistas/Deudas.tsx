import { useMemo, useState } from 'react'
import { api, getSesion, puede } from '../api'
import { ir } from '../App'
import { bs, enlaceWhatsApp, exportarCsv, fechaDia } from '../formato'
import { Icono } from '../Icono'
import type { Deuda } from '../tipos'
import { Avatar, Buscador, Cargando, Vacio, useDatos } from '../ui'

/* Deudas pendientes: planes que se activaron para pagar después. La plata entra a la caja el día que se cobra la deuda. */
export function Deudas() {
  const [deudas] = useDatos<Deuda[]>(() => api.deudas())
  const [texto, setTexto] = useState('')
  const puedeCobrar = puede('cobros.crear')

  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase()
    return (deudas ?? []).filter((d) => !t || d.alumno.toLowerCase().includes(t) || d.detalle.toLowerCase().includes(t) || String(d.numero) === t)
  }, [deudas, texto])

  if (!deudas) return <Cargando />
  const total = lista.reduce((s, d) => s + d.monto, 0)
  const gimnasio = getSesion()?.usuario.gimnasioNombre ?? ''
  const recordatorio = (d: Deuda) =>
    enlaceWhatsApp(d.telefono, `Hola ${d.alumno.split(' ')[0]}, te escribimos de ${gimnasio}. Te recordamos que tienes pendiente ${bs(d.monto)} de ${d.detalle} (desde el ${fechaDia(d.fecha)}). ¡Gracias!`)

  return (
    <div>
      <div className="d-flex align-items-center justify-content-between mb-3 gap-2 flex-wrap">
        <h1 className="titulo-pagina">Deudas</h1>
        <div className="d-flex align-items-center gap-2">
          <span className="badge text-bg-warning rounded-pill px-3 py-2">
            {lista.length} {lista.length === 1 ? 'deuda' : 'deudas'} · {bs(total)}
          </span>
          {lista.length > 0 && (
            <button
              className="btn btn-sm btn-outline-secondary"
              onClick={() =>
                exportarCsv(
                  'deudas',
                  ['N°', 'Fecha', 'Alumno', 'Teléfono', 'Detalle', 'Monto', 'Días', 'Dejó', 'Sucursal'],
                  lista.map((d) => [d.numero, fechaDia(d.fecha), d.alumno, d.telefono, d.detalle, d.monto, d.dias, d.cajero, d.sucursal]),
                )
              }
            >
              <Icono n="descargar" t={15} /> Excel
            </button>
          )}
        </div>
      </div>

      <p className="text-secondary small mb-3">
        Planes que se activaron para pagar después. No entraron a la caja: entran el día que se cobra la deuda, desde Cobrar.
      </p>

      <div className="mb-3" style={{ maxWidth: 360 }}>
        <Buscador valor={texto} onChange={setTexto} placeholder="Buscar alumno o plan" />
      </div>

      {lista.length === 0 ? (
        <Vacio>{deudas.length === 0 ? 'No hay deudas pendientes.' : 'Ninguna deuda coincide con la búsqueda.'}</Vacio>
      ) : (
        <div className="card">
          {lista.map((d) => {
            const wa = recordatorio(d)
            return (
              <div key={d.cobroId} className="fila-lista">
                <Avatar nombre={d.alumno} />
                <div className="min-w-0 flex-grow-1">
                  <a href={`#/alumnos/${d.alumnoId}`} className="fw-semibold text-body text-decoration-none">
                    {d.alumno}
                  </a>
                  <div className="small text-secondary text-truncate">
                    {d.detalle} · N° {d.numero}
                    {d.sucursal ? ` · ${d.sucursal}` : ''}
                  </div>
                  <div className="small text-secondary">
                    Desde el {fechaDia(d.fecha)} · {d.dias === 0 ? 'hoy' : `hace ${d.dias} ${d.dias === 1 ? 'día' : 'días'}`} · dejó {d.cajero}
                  </div>
                </div>
                <div className="tabular fw-semibold text-end" style={{ minWidth: 90 }}>
                  {bs(d.monto)}
                </div>
                <div className="d-flex gap-2">
                  {wa && (
                    <a className="btn btn-sm btn-outline-success" href={wa} target="_blank" rel="noreferrer" title="Recordar por WhatsApp">
                      <Icono n="whatsapp" t={16} />
                    </a>
                  )}
                  {puedeCobrar && (
                    <button className="btn btn-sm btn-primary" onClick={() => ir('cobrar', d.alumnoId)}>
                      Cobrar
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
