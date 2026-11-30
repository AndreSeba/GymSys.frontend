import { useState, type FormEvent } from 'react'
import { api, nombreSucursalActiva, puede, variasSucursales } from '../api'
import { bs, fechaHora, hora, limpio, numero, r2 } from '../formato'
import { Icono } from '../Icono'
import { imprimir, ReporteCierre } from '../impresion'
import type { Egreso, TipoEgreso, TurnoCaja } from '../tipos'
import { avisar, avisarError, BotonIcono, Cargando, confirmar, Modal, useDatos, usePaginado, Vacio } from '../ui'
import { DetalleCobro, TablaCobros } from './DetalleCobro'

/** Aviso o tarjeta unificada cuando la caja está cerrada. Si el usuario tiene `caja.operar`, puede abrirla ahí mismo. */
export function AlertaCajaCerrada({ onAbierta, comoTarjeta = false }: { onAbierta: () => void; comoTarjeta?: boolean }) {
  const [monto, setMonto] = useState('')
  const [abriendo, setAbriendo] = useState(false)
  const puedeOperar = puede('caja.operar')

  async function abrir(e?: FormEvent) {
    e?.preventDefault()
    const n = numero(monto || '0')
    if (!(n >= 0)) return avisar('Escribe un monto válido', 'error')
    setAbriendo(true)
    try {
      await api.abrirCaja(n)
      avisar('Caja abierta')
      onAbierta()
    } catch (err) {
      avisarError(err)
    } finally {
      setAbriendo(false)
    }
  }

  if (!puedeOperar) {
    return <div className="alert alert-warning">La caja está cerrada. Pide a quien maneja la caja que la abra para poder cobrar.</div>
  }

  if (comoTarjeta) {
    return (
      <section className="card p-4 mb-3 text-center">
        <div className="mb-2">
          <Icono n="caja" t={36} />
        </div>
        <h2 className="h5">La caja está cerrada</h2>
        <p className="text-secondary small">Cuenta el efectivo de cambio con el que empiezas el turno.</p>
        <form onSubmit={abrir} className="input-group input-group-lg mx-auto" style={{ maxWidth: 340 }}>
          <span className="input-group-text">Bs</span>
          <input className="form-control" inputMode="decimal" placeholder="0" value={monto} onChange={(e) => setMonto(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={abriendo}>
            {abriendo ? 'Abriendo…' : 'Abrir caja'}
          </button>
        </form>
      </section>
    )
  }

  return (
    <form onSubmit={abrir} className="alert alert-warning d-flex align-items-center gap-3 flex-wrap">
      <Icono n="caja" />
      <div className="flex-grow-1">
        <strong>La caja está cerrada.</strong> Ábrela con el monto de cambio para empezar a cobrar.
      </div>
      <div className="input-group" style={{ maxWidth: 260 }}>
        <span className="input-group-text">Bs</span>
        <input className="form-control" inputMode="decimal" placeholder="Monto inicial (0)" value={monto} onChange={(e) => setMonto(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={abriendo}>
          {abriendo ? 'Abriendo…' : 'Abrir caja'}
        </button>
      </div>
    </form>
  )
}

export function Caja() {
  const [turno, recargarTurno, cargando] = useDatos<TurnoCaja | undefined>(() => api.cajaActual())
  const [cobros, recargarCobros] = useDatos(() => api.cobrosDelDia())
  const [historial, recargarHistorial] = useDatos(() => api.historialCaja())
  const [egresos, recargarEgresos] = useDatos(() => api.egresosCaja())
  const [cerrando, setCerrando] = useState(false)
  const [nuevoEgreso, setNuevoEgreso] = useState(false)
  const puedeEgresos = puede('caja.egresos')
  const [viendo, setViendo] = useState<string | null>(null)
  const pagTurnos = usePaginado((historial ?? []).filter((h) => !h.abierto))

  const recargarTodo = () => Promise.all([recargarTurno(), recargarCobros(), recargarHistorial(), recargarEgresos()])

  async function anularEgreso(e: Egreso) {
    const ok = await confirmar({
      titulo: `¿Anular el egreso "${e.concepto}"?`,
      mensaje: `Vuelven ${bs(e.monto)} al efectivo esperado de la caja.`,
      aceptar: 'Anular',
      peligro: true,
    })
    if (!ok) return
    try {
      await api.anularEgreso(e.id)
      avisar('Egreso anulado')
      void recargarTodo()
    } catch (err) {
      avisarError(err)
    }
  }

  async function imprimirReporte(id: string) {
    try {
      const r = await api.reporteCaja(id)
      imprimir(<ReporteCierre r={r} />)
    } catch (e) {
      avisarError(e)
    }
  }

  if (cargando && !turno) return <Cargando />

  return (
    <div>
      <h1 className="titulo-pagina mb-3">
        Caja
        {variasSucursales() && <span className="text-secondary fw-normal"> · {nombreSucursalActiva()}</span>}
      </h1>

      {turno ? (
        <section className="card p-3 mb-3">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
            <div>
              <span className="badge text-bg-success rounded-pill me-2">Abierta</span>
              <span className="small text-secondary">
                por {turno.abiertoPor} · {fechaHora(turno.abiertoEn)}
              </span>
            </div>
            <div className="d-flex gap-2 flex-wrap">
              {puedeEgresos && (
                <button className="btn btn-outline-secondary" onClick={() => setNuevoEgreso(true)}>
                  <Icono n="billete" t={18} /> Egreso
                </button>
              )}
              <button className="btn btn-outline-secondary" onClick={() => imprimirReporte(turno.id)}>
                <Icono n="imprimir" t={18} /> Corte parcial
              </button>
              <button className="btn btn-primary" onClick={() => setCerrando(true)}>
                Cerrar caja
              </button>
            </div>
          </div>
          <div className="row g-2">
            <Dato etiqueta="Efectivo" valor={bs(turno.totalEfectivo)} />
            <Dato etiqueta="QR" valor={bs(turno.totalQr)} />
            {turno.totalTarjeta > 0 && <Dato etiqueta="Tarjeta" valor={bs(turno.totalTarjeta)} />}
            <Dato etiqueta="Total del turno" valor={bs(turno.total)} destacado />
            <Dato etiqueta="Cobros" valor={String(turno.cantidadCobros)} />
            {turno.totalGastos + turno.totalRetiros > 0 && (
              <Dato
                etiqueta="Egresos"
                valor={`−${bs(turno.totalGastos + turno.totalRetiros)}`}
                ayuda={[turno.totalGastos > 0 && `Gastos ${bs(turno.totalGastos)}`, turno.totalRetiros > 0 && `Retiros ${bs(turno.totalRetiros)}`].filter(Boolean).join(' · ')}
              />
            )}
            <Dato
              etiqueta="Efectivo en caja"
              valor={bs(turno.efectivoEsperado)}
              ayuda={`Inicial ${bs(turno.montoInicial)} + efectivo${turno.totalGastos + turno.totalRetiros > 0 ? ' − egresos' : ''}`}
            />
          </div>
        </section>
      ) : (
        <AlertaCajaCerrada comoTarjeta onAbierta={() => void recargarTodo()} />
      )}

      <div className="row g-3">
        <div className="col-lg-7">
          <section className="card">
            <div className="p-3 border-bottom fw-semibold">Cobros de hoy</div>
            {!cobros ? (
              <Cargando />
            ) : cobros.length === 0 ? (
              <Vacio>Todavía no hay cobros hoy.</Vacio>
            ) : (
              <TablaCobros cobros={cobros} onVer={setViendo} soloHora />
            )}
          </section>
        </div>
        <div className="col-lg-5">
          {turno && (
            <section className="card mb-3">
              <div className="p-3 border-bottom d-flex justify-content-between align-items-center">
                <span className="fw-semibold">Egresos del turno</span>
                {puedeEgresos && (
                  <button className="btn btn-sm btn-outline-secondary" onClick={() => setNuevoEgreso(true)}>
                    <Icono n="mas" t={14} /> Egreso
                  </button>
                )}
              </div>
              {!egresos ? (
                <Cargando />
              ) : egresos.length === 0 ? (
                <Vacio>Sin egresos. Si sacas efectivo para un gasto o un retiro, regístralo para que la caja cuadre.</Vacio>
              ) : (
                egresos.map((e) => (
                  <div key={e.id} className={`fila-lista ${e.anulado ? 'anulado' : ''}`}>
                    <div className="min-w-0 flex-grow-1">
                      <div className="small fw-medium tachado">
                        <span className={`badge rounded-pill me-1 ${e.tipo === 'Retiro' ? 'text-bg-secondary' : 'text-bg-warning'}`}>{e.tipo}</span>
                        {e.concepto}
                        {e.anulado && <span className="badge text-bg-danger ms-1">Anulado</span>}
                      </div>
                      <div className="small text-secondary">
                        {hora(e.fecha)} · {e.usuario}
                      </div>
                    </div>
                    <span className="tabular fw-semibold tachado">−{bs(e.monto)}</span>
                    {puedeEgresos && e.sePuedeAnular && <BotonIcono icono="prohibido" titulo="Anular egreso" tono="peligro" onClick={() => anularEgreso(e)} />}
                  </div>
                ))
              )}
            </section>
          )}
          <section className="card">
            <div className="p-3 border-bottom fw-semibold">Turnos anteriores</div>
            {!historial ? (
              <Cargando />
            ) : historial.filter((h) => !h.abierto).length === 0 ? (
              <Vacio>Aún no hay turnos cerrados.</Vacio>
            ) : (
              pagTurnos.visibles.map((h) => (
                  <div key={h.id} className="fila-lista">
                    <div className="min-w-0 flex-grow-1">
                      <div className="small fw-medium">{fechaHora(h.abiertoEn)}</div>
                      <div className="small text-secondary">
                        {h.cerradoPor} · {h.cantidadCobros} {h.cantidadCobros === 1 ? 'cobro' : 'cobros'}
                        {h.diferencia ? <span className={h.diferencia < 0 ? 'text-danger' : 'text-success'}> · dif. {bs(h.diferencia)}</span> : ''}
                      </div>
                    </div>
                    <span className="tabular fw-semibold">{bs(h.total)}</span>
                    <button className="btn btn-sm btn-link text-secondary p-1" title="Imprimir cierre" onClick={() => imprimirReporte(h.id)}>
                      <Icono n="imprimir" t={18} />
                    </button>
                  </div>
                ))
            )}
            {pagTurnos.pie}
          </section>
        </div>
      </div>

      {viendo && <DetalleCobro id={viendo} onCerrar={() => setViendo(null)} onCambio={() => void recargarTodo()} />}
      {nuevoEgreso && turno && (
        <FormEgreso
          disponible={turno.efectivoEsperado}
          onCerrar={() => setNuevoEgreso(false)}
          onGuardado={() => {
            setNuevoEgreso(false)
            void recargarTodo()
          }}
        />
      )}
      {cerrando && turno && (
        <CerrarCaja
          turno={turno}
          onCerrar={() => setCerrando(false)}
          onCerrada={async (id) => {
            setCerrando(false)
            await recargarTodo()
            await imprimirReporte(id)
          }}
        />
      )}
    </div>
  )
}

function Dato({ etiqueta, valor, ayuda, destacado }: { etiqueta: string; valor: string; ayuda?: string; destacado?: boolean }) {
  return (
    <div className="col-6 col-md-4">
      <div className={`kpi ${destacado ? 'kpi-destacado' : ''}`}>
        <div className="kpi-etiqueta">{etiqueta}</div>
        <div className="kpi-valor" style={{ fontSize: '1.3rem' }}>
          {valor}
        </div>
        {ayuda && <div className="small text-secondary mt-1">{ayuda}</div>}
      </div>
    </div>
  )
}

function CerrarCaja({ turno, onCerrar, onCerrada }: { turno: TurnoCaja; onCerrar: () => void; onCerrada: (id: string) => void }) {
  const [contado, setContado] = useState('')
  const [obs, setObs] = useState('')
  const [enviando, setEnviando] = useState(false)
  const n = numero(contado)
  const diferencia = contado.trim() && n >= 0 ? r2(n - turno.efectivoEsperado) : null

  async function cerrar() {
    if (!(n >= 0)) return avisar('Escribe cuánto efectivo contaste', 'error')
    setEnviando(true)
    try {
      const t = await api.cerrarCaja(n, limpio(obs))
      avisar('Caja cerrada')
      onCerrada(t.id)
    } catch (e) {
      avisarError(e)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal
      titulo="Cerrar caja"
      ancho="md"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn btn-outline-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn btn-primary" disabled={enviando} onClick={cerrar}>
            Cerrar e imprimir
          </button>
        </>
      }
    >
      <div className="row g-2 mb-3 small">
        <div className="col-6 col-sm-3">
          <div className="p-2 border rounded">
            <div className="text-secondary">Monto inicial</div>
            <div className="fw-semibold tabular">{bs(turno.montoInicial)}</div>
          </div>
        </div>
        <div className="col-6 col-sm-3">
          <div className="p-2 border rounded">
            <div className="text-secondary">+ Efectivo</div>
            <div className="fw-semibold tabular">{bs(turno.totalEfectivo)}</div>
          </div>
        </div>
        <div className="col-6 col-sm-3">
          <div className="p-2 border rounded">
            <div className="text-secondary">− Egresos</div>
            <div className="fw-semibold tabular">{bs(turno.totalGastos + turno.totalRetiros)}</div>
          </div>
        </div>
        <div className="col-6 col-sm-3">
          <div className="p-2 border rounded bg-body-tertiary">
            <div className="text-secondary">Esperado en caja</div>
            <div className="fw-bold tabular">{bs(turno.efectivoEsperado)}</div>
          </div>
        </div>
      </div>
      <div className="row g-2 align-items-end">
        <div className="col-sm-5">
          <label className="form-label small fw-semibold mb-1">¿Cuánto efectivo contaste?</label>
          <div className="input-group">
            <span className="input-group-text">Bs</span>
            <input className="form-control" inputMode="decimal" autoFocus value={contado} onChange={(e) => setContado(e.target.value)} />
          </div>
        </div>
        <div className="col-sm-7">
          <label className="form-label small fw-semibold mb-1">Observación (opcional)</label>
          <input className="form-control" placeholder="Ej. faltó cambio, retiro autorizado…" value={obs} onChange={(e) => setObs(e.target.value)} />
        </div>
      </div>
      {diferencia !== null && (
        <div className={`alert py-2 small mt-2 mb-0 ${diferencia === 0 ? 'alert-success' : diferencia < 0 ? 'alert-danger' : 'alert-warning'}`}>
          {diferencia === 0 ? 'Cuadra exacto' : diferencia < 0 ? `Faltan ${bs(-diferencia)}` : `Sobran ${bs(diferencia)}`}
        </div>
      )}
    </Modal>
  )
}

// Conceptos frecuentes, para cargar un egreso con un toque.
const SUGERENCIAS: Record<TipoEgreso, string[]> = {
  Gasto: ['Botellones de agua', 'Artículos de limpieza', 'Reposición de snacks', 'Pasaje / mensajería'],
  Retiro: ['Retiro de la dueña', 'Depósito al banco', 'Cambio para otra caja'],
}

function FormEgreso({ disponible, onCerrar, onGuardado }: { disponible: number; onCerrar: () => void; onGuardado: () => void }) {
  const [tipo, setTipo] = useState<TipoEgreso>('Gasto')
  const [monto, setMonto] = useState('')
  const [concepto, setConcepto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const n = numero(monto)

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!(n > 0)) return avisar('Escribe el monto que sale de la caja', 'error')
    if (n > disponible) return avisar(`En la caja debería haber ${bs(disponible)}. No alcanza.`, 'error')
    setEnviando(true)
    try {
      await api.registrarEgreso({ tipo, concepto: concepto.trim(), monto: n })
      avisar(`${tipo} de ${bs(n)} registrado`)
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal
      titulo="Sacar efectivo de la caja"
      ancho="md"
      onCerrar={onCerrar}
      pie={
        <button form="form-egreso" className="btn btn-primary" disabled={enviando}>
          Registrar egreso
        </button>
      }
    >
      <form id="form-egreso" onSubmit={guardar} className="row g-2">
        <div className="col-sm-5">
          <div className="medios">
            {(['Gasto', 'Retiro'] as TipoEgreso[]).map((t) => (
              <button key={t} type="button" className={`btn btn-outline-dark-tema ${tipo === t ? 'active' : ''}`} onClick={() => setTipo(t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="col-sm-7 d-flex align-items-center small text-secondary">
          <span>
            Disponible en caja: <strong className="tabular text-body">{bs(disponible)}</strong>
          </span>
        </div>
        <label className="col-sm-4">
          <span className="form-label small fw-semibold d-block mb-1">Monto *</span>
          <div className="input-group">
            <span className="input-group-text">Bs</span>
            <input className="form-control" inputMode="decimal" required autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} />
          </div>
        </label>
        <label className="col-sm-8">
          <span className="form-label small fw-semibold d-block mb-1">Concepto *</span>
          <input className="form-control" required maxLength={120} value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="¿En qué se usó?" />
        </label>
        <div className="col-12 chips mt-1">
          {SUGERENCIAS[tipo].map((c) => (
            <button key={c} type="button" className={`chip ${concepto === c ? 'activo' : ''}`} onClick={() => setConcepto(c)}>
              {c}
            </button>
          ))}
        </div>
      </form>
    </Modal>
  )
}
