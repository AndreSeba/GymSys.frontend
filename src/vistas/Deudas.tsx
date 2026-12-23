import { useEffect, useMemo, useState } from 'react'
import { api, getSesion, puede } from '../api'
import { ir } from '../App'
import { bs, enlaceWhatsApp, exportarCsv, fecha, fechaDia, hoyIso, limpio, sumarDias } from '../formato'
import { Icono } from '../Icono'
import type { Alumno, Deuda } from '../tipos'
import { CLAVE_NUEVA_DEUDA } from './Cobrar'
import { Avatar, avisar, avisarError, Buscador, Cargando, Modal, Vacio, useDatos } from '../ui'

/* Deudas pendientes: planes que se activaron para pagar después. La plata entra a la caja el día que se cobra la deuda.
   Cada deuda tiene el día en que dijo que pagaba (ese día avisa la campanita); se puede cambiar o borrar la deuda
   si avisó y no volvió. */
export function Deudas() {
  const [deudas, recargar] = useDatos<Deuda[]>(() => api.deudas())
  const [texto, setTexto] = useState('')
  const [cambiando, setCambiando] = useState<Deuda | null>(null)
  const [borrando, setBorrando] = useState<Deuda | null>(null)
  const [registrando, setRegistrando] = useState(false)
  const puedeRegistrar = puede('cobros.deuda')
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
        <div className="d-flex align-items-center gap-2 flex-wrap">
          {puedeRegistrar && (
            <button className="btn btn-sm btn-primary" onClick={() => setRegistrando(true)}>
              <Icono n="mas" t={15} /> Registrar deuda
            </button>
          )}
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
      {registrando && <ElegirAlumnoDeuda onCerrar={() => setRegistrando(false)} />}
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

/** "Registrar deuda": se elige al alumno y se abre Cobrar con el interruptor de deuda prendido (ahí se elige el plan,
    se ve la vigencia y se pone cuándo va a pagar). */
function ElegirAlumnoDeuda({ onCerrar }: { onCerrar: () => void }) {
  const [todos, setTodos] = useState<Alumno[] | null>(null)
  const [texto, setTexto] = useState('')
  useEffect(() => {
    api.alumnos().then(setTodos, avisarError)
  }, [])
  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    return (todos ?? [])
      .filter((a) => !t || a.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(t) || (a.telefono ?? '').includes(t) || (a.ci ?? '').includes(t))
      .slice(0, 60)
  }, [todos, texto])
  function elegir(a: Alumno) {
    sessionStorage.setItem(CLAVE_NUEVA_DEUDA, a.id)
    onCerrar()
    ir('cobrar', a.id)
  }
  return (
    <Modal titulo="Registrar deuda: ¿de quién?" onCerrar={onCerrar}>
      <p className="small text-secondary">Elige al alumno. Se abre Cobrar con "Dejar como deuda" prendido: ahí eliges el plan y cuándo va a pagar.</p>
      <Buscador className="mb-2" autoFocus placeholder="Buscar por nombre, CI o celular…" valor={texto} onChange={setTexto} />
      {!todos ? (
        <Cargando />
      ) : (
        <div className="border rounded" style={{ maxHeight: '45vh', overflowY: 'auto' }}>
          {lista.length === 0 && <div className="p-3 small text-secondary">No hay alumnos con "{texto}".</div>}
          {lista.map((a) => (
            <button key={a.id} type="button" className="fila-lista w-100 text-start border-0 bg-transparent" onClick={() => elegir(a)}>
              <Avatar nombre={a.nombre} />
              <div className="min-w-0">
                <div className="fw-semibold text-truncate">{a.nombre}</div>
                <div className="small text-secondary">{a.telefono ?? 'Sin celular'}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  )
}
