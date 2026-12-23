import { useEffect, useState, type FormEvent } from 'react'
import { api, puede } from '../api'
import { ir } from '../App'
import { bs, exportarCsv, fecha, fechaHora, hoyIso, sumarDias } from '../formato'
import { Icono } from '../Icono'
import type { HistorialVentas, MedioDePago, PendienteFactura } from '../tipos'
import { avisar, avisarError, BotonIcono, Buscador, Campo, Cargando, Modal, useDatos, usePaginado, Vacio } from '../ui'
import { DetalleCobro, TablaCobros } from './DetalleCobro'

type Pestana = 'historial' | 'facturas'

/** Ventas: el historial de cobros con filtros y totales, y las facturas pendientes de emitir. */
export function Ventas({ pestanaInicial }: { pestanaInicial: string | null }) {
  const verHistorial = puede('ventas.ver')
  const verFacturas = puede('facturas.gestionar')
  const resolverPestana = (p: string | null): Pestana => (p === 'facturas' || !verHistorial ? 'facturas' : 'historial')
  const [pestana, setPestana] = useState<Pestana>(() => resolverPestana(pestanaInicial))

  useEffect(() => {
    setPestana(resolverPestana(pestanaInicial))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pestanaInicial, verHistorial])

  const cambiarPestana = (p: Pestana) => {
    setPestana(p)
    ir('ventas', p === 'historial' ? undefined : p)
  }

  return (
    <div>
      <h1 className="titulo-pagina mb-3">Ventas</h1>
      <div className="pestanas-ficha">
        {verHistorial && (
          <button className={pestana === 'historial' ? 'activa' : ''} onClick={() => cambiarPestana('historial')}>
            <Icono n="billete" t={16} /> Historial de cobros
          </button>
        )}
        {verFacturas && (
          <button className={pestana === 'facturas' ? 'activa' : ''} onClick={() => cambiarPestana('facturas')}>
            <Icono n="factura" t={16} /> Facturas pendientes
          </button>
        )}
      </div>
      {pestana === 'historial' && verHistorial && <Historial />}
      {pestana === 'facturas' && verFacturas && <Facturas />}
    </div>
  )
}

/* ------------------------------ historial ------------------------------ */
type Periodo = 'hoy' | 'semana' | 'mes' | 'mesAnterior' | 'otro'

function rango(p: Periodo): { desde: string; hasta: string } {
  const hoy = hoyIso()
  const [a, m] = hoy.split('-').map(Number)
  const primeroDelMes = `${a}-${String(m).padStart(2, '0')}-01`
  switch (p) {
    case 'hoy':
      return { desde: hoy, hasta: hoy }
    case 'semana':
      return { desde: sumarDias(hoy, -6), hasta: hoy }
    case 'mesAnterior': {
      const finAnterior = sumarDias(primeroDelMes, -1)
      return { desde: `${finAnterior.slice(0, 8)}01`, hasta: finAnterior }
    }
    default:
      return { desde: primeroDelMes, hasta: hoy }
  }
}

const PERIODOS: { id: Periodo; texto: string }[] = [
  { id: 'hoy', texto: 'Hoy' },
  { id: 'semana', texto: 'Últimos 7 días' },
  { id: 'mes', texto: 'Este mes' },
  { id: 'mesAnterior', texto: 'Mes anterior' },
  { id: 'otro', texto: 'Elegir fechas' },
]

function Historial() {
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [desde, setDesde] = useState(rango('mes').desde)
  const [hasta, setHasta] = useState(rango('mes').hasta)
  const [medio, setMedio] = useState<MedioDePago | ''>('')
  const [estado, setEstado] = useState<'validos' | 'anulados' | 'deudas' | 'todos'>('validos')
  const [texto, setTexto] = useState('')
  const [datos, setDatos] = useState<HistorialVentas | null>(null)
  const [viendo, setViendo] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (periodo !== 'otro') {
      const r = rango(periodo)
      setDesde(r.desde)
      setHasta(r.hasta)
    }
  }, [periodo])

  useEffect(() => {
    if (!desde || !hasta) return
    setDatos(null)
    const id = setTimeout(
      () => api.historialVentas({ desde, hasta, medio: medio || null, estado, q: texto.trim() }).then(setDatos, avisarError),
      texto ? 300 : 0,
    )
    return () => clearTimeout(id)
  }, [desde, hasta, medio, estado, texto, version])

  const t = datos?.totales

  function exportarHistorial() {
    if (!datos || datos.cobros.length === 0) return
    exportarCsv(
      `ventas-${desde}-a-${hasta}`,
      ['N°', 'Fecha y hora', 'Alumno', 'Detalle', 'Medio de pago', 'Total (Bs)', 'Cobró', 'Factura', 'Estado'],
      datos.cobros.map((c) => [
        c.numero,
        fechaHora(c.fecha),
        c.alumno ?? 'Mostrador',
        c.detalle,
        c.medios,
        c.total.toFixed(2).replace('.', ','),
        c.cajero,
        !c.requiereFactura ? 'No' : c.numeroFactura ? `N° ${c.numeroFactura}` : 'Pendiente',
        c.anulado ? 'Anulado' : 'Válido',
      ]),
    )
  }

  return (
    <>
      <div className="card p-3 mb-3">
        <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap mb-2">
          <div className="chips">
            {PERIODOS.map((p) => (
              <button key={p.id} className={`chip ${periodo === p.id ? 'activo' : ''}`} onClick={() => setPeriodo(p.id)}>
                {p.texto}
              </button>
            ))}
          </div>
          {datos && datos.cobros.length > 0 && (
            <button className="btn btn-sm btn-outline-secondary" onClick={exportarHistorial}>
              <Icono n="descargar" t={16} /> Exportar Excel
            </button>
          )}
        </div>
        <div className="row g-2 align-items-end">
          {periodo === 'otro' && (
            <>
              <Campo etiqueta="Desde" className="col-6 col-md-2">
                <input type="date" className="form-control form-control-sm" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
              </Campo>
              <Campo etiqueta="Hasta" className="col-6 col-md-2">
                <input type="date" className="form-control form-control-sm" value={hasta} min={desde} max={hoyIso()} onChange={(e) => setHasta(e.target.value)} />
              </Campo>
            </>
          )}
          <Campo etiqueta="Medio de pago" className="col-6 col-md-2">
            <select className="form-select form-select-sm" value={medio} onChange={(e) => setMedio(e.target.value as MedioDePago | '')}>
              <option value="">Todos</option>
              <option value="Efectivo">Efectivo</option>
              <option value="Qr">QR</option>
              <option value="Tarjeta">Tarjeta</option>
            </select>
          </Campo>
          <Campo etiqueta="Estado" className="col-6 col-md-2">
            <select className="form-select form-select-sm" value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)}>
              <option value="validos">Válidos</option>
              <option value="deudas">Deudas sin pagar</option>
              <option value="anulados">Anulados</option>
              <option value="todos">Todos</option>
            </select>
          </Campo>
          <div className="col-12 col-md">
            <span className="form-label small fw-semibold mb-1 d-block">Buscar</span>
            <Buscador tamano="sm" placeholder="N° de cobro, alumno o quién cobró" valor={texto} onChange={setTexto} />
          </div>
        </div>
        <div className="small text-secondary mt-2">
          Del {fecha(desde)} al {fecha(hasta)}
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-12 col-md-4">
          <div className="kpi kpi-destacado">
            <div className="kpi-etiqueta">Total del periodo</div>
            <div className="kpi-valor">{t ? bs(t.total) : '—'}</div>
            <div className="small mt-1 opacity-75">{t ? `${t.cobros} cobros${t.descuentos > 0 ? ` · descuentos ${bs(t.descuentos)}` : ''}` : ''}</div>
          </div>
        </div>
        <div className="col-4 col-md-2">
          <div className="kpi">
            <div className="kpi-etiqueta">Efectivo</div>
            <div className="kpi-valor" style={{ fontSize: '1.15rem' }}>
              {t ? bs(t.efectivo) : '—'}
            </div>
          </div>
        </div>
        <div className="col-4 col-md-2">
          <div className="kpi">
            <div className="kpi-etiqueta">QR</div>
            <div className="kpi-valor" style={{ fontSize: '1.15rem' }}>
              {t ? bs(t.qr) : '—'}
            </div>
          </div>
        </div>
        <div className="col-4 col-md-2">
          <div className="kpi">
            <div className="kpi-etiqueta">Tarjeta</div>
            <div className="kpi-valor" style={{ fontSize: '1.15rem' }}>
              {t ? bs(t.tarjeta) : '—'}
            </div>
          </div>
        </div>
        <div className="col-12 col-md-2">
          <div className="kpi">
            <div className="kpi-etiqueta">{t && (t.porCobrar ?? 0) > 0 ? 'Por cobrar' : 'Anulados'}</div>
            <div className="kpi-valor" style={{ fontSize: '1.15rem' }}>
              {t ? ((t.porCobrar ?? 0) > 0 ? bs(t.porCobrar!) : t.anulados) : '—'}
            </div>
            {t && (t.porCobrar ?? 0) > 0 && (
              <div className="small text-secondary">
                {t.deudas} {t.deudas === 1 ? 'deuda' : 'deudas'} · {t.anulados} anulados
              </div>
            )}
          </div>
        </div>
      </div>

      {!datos ? (
        <Cargando />
      ) : datos.cobros.length === 0 ? (
        <div className="card">
          <Vacio>No hay cobros con esos filtros.</Vacio>
        </div>
      ) : (
        <div className="tabla-contenedor">
          <TablaCobros cobros={datos.cobros} onVer={setViendo} mostrarCajero porPagina={25} />
        </div>
      )}
      {viendo && <DetalleCobro id={viendo} onCerrar={() => setViendo(null)} onCambio={() => setVersion((v) => v + 1)} />}
    </>
  )
}

/* ------------------------------ facturas pendientes (puente con la facturación externa) ------------------------------ */
function Facturas() {
  const [pendientes, recargar] = useDatos(() => api.pendientesFactura())
  const pag = usePaginado(pendientes ?? [])
  const [anotando, setAnotando] = useState<PendienteFactura | null>(null)
  const [viendo, setViendo] = useState<string | null>(null)
  const [numeroFactura, setNumeroFactura] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!anotando) return
    setGuardando(true)
    try {
      await api.registrarFactura(anotando.id, numeroFactura.trim())
      avisar('Factura registrada')
      setAnotando(null)
      void recargar()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  function exportarFacturas() {
    if (!pendientes || pendientes.length === 0) return
    exportarCsv(
      `facturas-pendientes-${hoyIso()}`,
      ['N° Cobro', 'Fecha y hora', 'Razón social', 'NIT / CI', 'Alumno', 'Detalle', 'Total (Bs)'],
      pendientes.map((p) => [p.numero, fechaHora(p.fecha), p.razonSocial, p.nit, p.alumno ?? 'Mostrador', p.detalle, p.total.toFixed(2).replace('.', ',')]),
    )
  }

  return (
    <section className="card">
      <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2 flex-wrap">
        <span className="small text-secondary">
          Cobros donde pidieron factura. Emítela en tu sistema de facturación y anota aquí el número: así no se escapa ninguna.
        </span>
        {pendientes && pendientes.length > 0 && (
          <button className="btn btn-sm btn-outline-secondary text-nowrap" onClick={exportarFacturas}>
            <Icono n="descargar" t={16} /> Exportar Excel
          </button>
        )}
      </div>
      {!pendientes ? (
        <Cargando />
      ) : pendientes.length === 0 ? (
        <Vacio>No hay facturas pendientes.</Vacio>
      ) : (
        <div className="table-responsive">
          <table className="tabla-app">
            <thead>
              <tr>
                <th>Cobro</th>
                <th>Fecha</th>
                <th>Razón social</th>
                <th>NIT / CI</th>
                <th>Detalle</th>
                <th className="num">Total</th>
                <th className="acciones">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pag.visibles.map((p) => (
                <tr key={p.id}>
                  <td className="tabular fw-semibold">N° {p.numero}</td>
                  <td className="small">{fechaHora(p.fecha)}</td>
                  <td>{p.razonSocial}</td>
                  <td className="tabular">{p.nit}</td>
                  <td className="small text-secondary">{p.detalle}</td>
                  <td className="num fw-semibold">{bs(p.total)}</td>
                  <td className="acciones">
                    <BotonIcono icono="ojo" titulo="Ver el cobro" onClick={() => setViendo(p.id)} />
                    <BotonIcono
                      icono="factura"
                      titulo="Anotar número de factura"
                      tono="exito"
                      onClick={() => {
                        setAnotando(p)
                        setNumeroFactura('')
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pag.pie}
        </div>
      )}
      {viendo && <DetalleCobro id={viendo} onCerrar={() => setViendo(null)} />}
      {anotando && (
        <Modal
          titulo={`Factura del cobro N° ${anotando.numero}`}
          ancho="md"
          onCerrar={() => setAnotando(null)}
          pie={
            <button form="form-factura" className="btn btn-primary" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          }
        >
          <form id="form-factura" onSubmit={guardar} className="row g-2 align-items-end">
            <div className="col-sm-7">
              <div className="p-2 border rounded small">
                <div className="fw-semibold text-truncate">{anotando.razonSocial}</div>
                <div className="text-secondary">
                  NIT/CI <span className="tabular">{anotando.nit}</span> · <strong className="text-body tabular">{bs(anotando.total)}</strong>
                </div>
              </div>
            </div>
            <Campo etiqueta="N° de factura emitida *" className="col-sm-5">
              <input className="form-control" required autoFocus value={numeroFactura} onChange={(e) => setNumeroFactura(e.target.value)} />
            </Campo>
          </form>
        </Modal>
      )}
    </section>
  )
}
