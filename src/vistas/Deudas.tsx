import { useMemo, useState } from 'react'
import { api, getSesion, puede } from '../api'
import { ir } from '../App'
import { bs, enlaceWhatsApp, exportarCsv, fecha, fechaDia, hoyIso, limpio, sumarDias } from '../formato'
import { Icono } from '../Icono'
import type { Deuda } from '../tipos'
import { Avatar, avisar, avisarError, Buscador, Cargando, Modal, Vacio, useDatos } from '../ui'

/* Deudas pendientes: planes que se activaron para pagar después. La plata entra a la caja el día que se cobra la deuda.
   Cada deuda tiene el día en que dijo que pagaba (ese día avisa la campanita); se puede cambiar o borrar la deuda
   si avisó y no volvió. */
export function Deudas() {
  const [deudas, recargar] = useDatos<Deuda[]>(() => api.deudas())
  const [texto, setTexto] = useState('')
  const [cambiando, setCambiando] = useState<Deuda | null>(null)
  const [borrando, setBorrando] = useState<Deuda | null>(null)
  const puedeCobrar = puede('cobros.crear')
  const puedeGestionar = puede('cobros.deuda', 'cobros.anular')
  const hoy = hoyIso()

  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase()
    return (deudas ?? [])
      .filter((d) => !t || d.alumno.toLowerCase().includes(t) || d.detalle.toLowerCase().includes(t) || String(d.numero) === t)
      .sort((a, b) => (a.pagaraEl ?? '9999').localeCompare(b.pagaraEl ?? '9999'))
  }, [deudas, texto])

  if (!deudas) return <Cargando />
  const total = lista.reduce((s, d) => s + d.monto, 0)
  const gimnasio = getSesion()?.usuario.gimnasioNombre ?? ''
  const recordatorio = (d: Deuda) =>
    enlaceWhatsApp(
      d.telefono,
      `Hola ${d.alumno.split(' ')[0]}, te escribimos de ${gimnasio}. Te recordamos que tienes pendiente ${bs(d.monto)} de ${d.detalle}${d.pagaraEl ? ` (quedamos para el ${fecha(d.pagaraEl)})` : ''}. ¡Gracias!`,
    )
  const estadoPago = (d: Deuda) => {
    if (!d.pagaraEl) return { texto: 'Sin fecha de pago', clase: 'text-secondary' }
    if (d.pagaraEl === hoy) return { texto: 'Paga hoy', clase: 'text-warning-emphasis fw-semibold' }
    if (d.pagaraEl < hoy) return { texto: `Debía pagar el ${fecha(d.pagaraEl)}`, clase: 'text-danger fw-semibold' }
    return { texto: `Paga el ${fecha(d.pagaraEl)}`, clase: 'text-secondary' }
  }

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
                  ['N°', 'Fecha', 'Alumno', 'Teléfono', 'Detalle', 'Monto', 'Paga el', 'Dejó', 'Sucursal'],
                  lista.map((d) => [d.numero, fechaDia(d.fecha), d.alumno, d.telefono, d.detalle, d.monto, d.pagaraEl ? fecha(d.pagaraEl) : '', d.cajero, d.sucursal]),
                )
              }
            >
              <Icono n="descargar" t={15} /> Excel
            </button>
          )}
        </div>
      </div>

      <p className="text-secondary small mb-3">
        Planes que se activaron para pagar después. No entraron a la caja: entran el día que se cobra la deuda, desde Cobrar. El día que dijo que pagaba, la campanita avisa.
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
            const estado = estadoPago(d)
            return (
              <div key={d.cobroId} className="fila-lista flex-wrap">
                <Avatar nombre={d.alumno} />
                <div className="min-w-0 flex-grow-1">
                  <a href={`#/alumnos/${d.alumnoId}`} className="fw-semibold text-body text-decoration-none">
                    {d.alumno}
                  </a>
                  <div className="small text-secondary text-truncate">
                    {d.detalle} · N° {d.numero}
                    {d.sucursal ? ` · ${d.sucursal}` : ''}
                  </div>
                  <div className="small">
                    <span className={estado.clase}>{estado.texto}</span>
                    <span className="text-secondary">
                      {' '}
                      · desde el {fechaDia(d.fecha)} · dejó {d.cajero}
                    </span>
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
                  {puedeGestionar && (
                    <>
                      <button className="btn btn-sm btn-outline-secondary" title="Cambiar el día en que va a pagar" onClick={() => setCambiando(d)}>
                        <Icono n="calendario" t={16} />
                      </button>
                      <button className="btn btn-sm btn-outline-danger" title="Borrar la deuda (avisó y no vino)" onClick={() => setBorrando(d)}>
                        <Icono n="basura" t={16} />
                      </button>
                    </>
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

      {cambiando && (
        <CambiarFecha
          deuda={cambiando}
          onCerrar={() => setCambiando(null)}
          onListo={() => {
            setCambiando(null)
            void recargar()
          }}
        />
      )}
      {borrando && (
        <BorrarDeuda
          deuda={borrando}
          onCerrar={() => setBorrando(null)}
          onListo={() => {
            setBorrando(null)
            void recargar()
          }}
        />
      )}
    </div>
  )
}

function CambiarFecha({ deuda, onCerrar, onListo }: { deuda: Deuda; onCerrar: () => void; onListo: () => void }) {
  const hoy = hoyIso()
  const [dia, setDia] = useState(deuda.pagaraEl && deuda.pagaraEl >= hoy ? deuda.pagaraEl : '')
  const [guardando, setGuardando] = useState(false)
  async function guardar() {
    setGuardando(true)
    try {
      await api.fijarFechaPago(deuda.cobroId, dia)
      avisar(`${deuda.alumno} paga el ${fecha(dia)}`)
      onListo()
    } catch (e) {
      avisarError(e)
    } finally {
      setGuardando(false)
    }
  }
  return (
    <Modal
      titulo="¿Cuándo va a pagar?"
      ancho="sm"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn btn-outline-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={guardando || !dia || dia < hoy} onClick={guardar}>
            Guardar
          </button>
        </>
      }
    >
      <p className="small text-secondary">
        {deuda.alumno} debe {bs(deuda.monto)} ({deuda.detalle}). Ese día la campanita avisa que hay que cobrarle.
      </p>
      <input className="form-control" type="date" min={hoy} value={dia} onChange={(e) => setDia(e.target.value)} />
      <div className="chips mt-2">
        {[
          ['Mañana', 1],
          ['En 3 días', 3],
          ['En 1 semana', 7],
        ].map(([t, d]) => (
          <button key={t} type="button" className={`chip ${dia === sumarDias(hoy, d as number) ? 'activo' : ''}`} onClick={() => setDia(sumarDias(hoy, d as number))}>
            {t}
          </button>
        ))}
      </div>
    </Modal>
  )
}

function BorrarDeuda({ deuda, onCerrar, onListo }: { deuda: Deuda; onCerrar: () => void; onListo: () => void }) {
  const [motivo, setMotivo] = useState('Avisó que pagaba y no volvió')
  const [borrando, setBorrando] = useState(false)
  async function borrar() {
    setBorrando(true)
    try {
      await api.borrarDeuda(deuda.cobroId, limpio(motivo) ?? '')
      avisar(`Deuda de ${deuda.alumno} borrada`)
      onListo()
    } catch (e) {
      avisarError(e)
    } finally {
      setBorrando(false)
    }
  }
  return (
    <Modal
      titulo={`Borrar la deuda de ${deuda.alumno}`}
      ancho="sm"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn btn-outline-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn btn-danger" disabled={borrando || !limpio(motivo)} onClick={borrar}>
            Borrar deuda
          </button>
        </>
      }
    >
      <p className="small">
        Se borra la deuda de <strong>{bs(deuda.monto)}</strong> ({deuda.detalle}) y ese periodo se quita de su vigencia: vuelve a quedar como estaba antes.
        Queda registrada como anulada, con el motivo.
      </p>
      <label className="form-label small fw-semibold">Motivo</label>
      <input className="form-control" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
    </Modal>
  )
}
