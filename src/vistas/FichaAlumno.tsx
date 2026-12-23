import { useState } from 'react'
import { api, puede, variasSucursales } from '../api'
import { ir } from '../App'
import { bs, fecha, fechaHora, hoyIso, NOMBRE_MEDIO, textoVencimiento } from '../formato'
import { Icono } from '../Icono'
import { ModalWhatsAppAlumno, reimprimirTicket } from '../impresion'
import type { AlumnoFicha, CobroDetalle, TicketLinea } from '../tipos'
import { dejarDisciplina } from './dejarDisciplina'
import { Avatar, BotonIcono, Cargando, EstadoBadge, PuntoEstado, useDatos, usePaginado, Vacio } from '../ui'
import { useAccionesAlumno } from './accionesAlumno'
import { DetalleCobro } from './DetalleCobro'
import { FormAlumno } from './FormAlumno'

type Pestana = 'membresias' | 'productos' | 'pagos'
type EstadoPeriodo = 'Vigente' | 'Próximo' | 'Vencido' | 'Anulado'
const COLOR_PERIODO: Record<EstadoPeriodo, string> = { Vigente: '#198754', Próximo: '#0d6efd', Vencido: '#adb5bd', Anulado: '#dc3545' }

export function FichaAlumno({ id }: { id: string }) {
  const [ficha, recargar] = useDatos<AlumnoFicha>(() => api.alumno(id), [id])
  const [pestana, setPestana] = useState<Pestana>('membresias')
  const [editando, setEditando] = useState(false)
  const [enviandoWa, setEnviandoWa] = useState(false)
  const [viendo, setViendo] = useState<string | null>(null)
  const { esAdmin, puedeEditar, cambiarEstado, eliminar } = useAccionesAlumno(() => void recargar())

  if (!ficha) return <Cargando />
  const { alumno: a, resumen: r, cobros } = ficha

  return (
    <div>
      <button className="btn btn-link text-secondary px-0 mb-2 d-inline-flex align-items-center gap-1" onClick={() => ir('alumnos')}>
        <Icono n="volver" t={18} /> Alumnos
      </button>

      <div className="row g-3 mb-3">
        {/* perfil */}
        <div className="col-lg-4">
          <div className="ficha-tarjeta d-flex flex-column">
            <div className="d-flex gap-3 align-items-start">
              <Avatar nombre={a.nombre} grande />
              <div className="min-w-0 flex-grow-1">
                <h1 className="h5 fw-bold mb-1">{a.nombre}</h1>
                <div className="d-flex gap-1 flex-wrap mb-2">
                  <EstadoBadge estado={a.estado} />
                  {a.esNuevo && <span className="badge rounded-pill text-bg-info">Nuevo</span>}
                  {!a.activo && <span className="badge rounded-pill text-bg-dark">De baja</span>}
                </div>
                <div className="dato-ficha">
                  <Icono n="documento" t={16} /> {a.ci ? `CI ${a.ci}` : 'Sin CI'}
                </div>
                <div className="dato-ficha">
                  <Icono n="telefono" t={16} /> {a.telefono ?? 'Sin celular'}
                </div>
                <div className="dato-ficha">
                  <Icono n="calendario" t={16} /> Alumno desde {fecha(r.alumnoDesde.slice(0, 10))}
                </div>
              </div>
            </div>
            {a.notas && (
              <div className="small mt-3 p-2 rounded bg-body-tertiary d-flex gap-2">
                <Icono n="nota" t={16} className="text-secondary" /> <span>{a.notas}</span>
              </div>
            )}
            <div className="d-flex align-items-center flex-wrap gap-2 mt-auto pt-3 border-top">
              {puedeEditar && (
                <button className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1" onClick={() => setEditando(true)}>
                  <Icono n="editar" t={15} /> Editar
                </button>
              )}
              <button className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1" onClick={() => setEnviandoWa(true)}>
                <Icono n="whatsapp" t={15} /> WhatsApp
              </button>
              {puedeEditar && (
                <button className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1" onClick={() => cambiarEstado(a)}>
                  <Icono n="encender" t={15} /> {a.activo ? 'Dar de baja' : 'Reactivar'}
                </button>
              )}
              {esAdmin && (
                <div className="ms-auto">
                  <BotonIcono
                    icono="basura"
                    titulo="Eliminar alumno"
                    tono="peligro"
                    onClick={async () => {
                      if (await eliminar(a)) ir('alumnos')
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* plan actual */}
        <div className="col-md-6 col-lg-4">
          <div className="ficha-tarjeta text-center d-flex flex-column">
            <div className="kpi-etiqueta">{a.membresias.length > 1 ? 'Planes actuales' : 'Plan actual'}</div>
            {a.membresias.length === 0 ? (
              <>
                <div className="h5 fw-bold my-1">Sin membresía</div>
                <div className="small text-secondary mb-3">{textoVencimiento(a.estado, a.diasRestantes, a.vigenteHasta)}</div>
              </>
            ) : (
              <div className="d-flex flex-column gap-2 my-2 mb-3 text-start">
                {a.membresias.map((m) => (
                  <div key={m.disciplina} className="membresia-ficha">
                    <div className="d-flex justify-content-between align-items-start gap-2">
                      <div className="min-w-0">
                        <div className="fw-bold">{m.plan}</div>
                        <div className="small text-secondary">
                          {m.disciplina}
                          {m.horario ? ` · ${m.horario}` : ''}
                        </div>
                      </div>
                      <EstadoBadge estado={m.estado} />
                    </div>
                    <div className="small text-secondary text-wrap">
                      <span className="tabular">
                        {fecha(m.vigenteDesde)} al {fecha(m.vigenteHasta)}
                      </span>
                      <br />
                      {textoVencimiento(m.estado, m.diasRestantes, m.vigenteHasta).replace(/ \(.*\)/, '')}
                    </div>
                    {m.estado === 'Vencido' && puedeEditar && (
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-secondary"
                        onClick={async () => {
                          if (await dejarDisciplina(a, m)) void recargar()
                        }}
                      >
                        Ya no viene a {m.disciplina}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="row g-2 mb-3 text-start">
              <div className="col-6">
                <div className="mini-kpi">
                  <span className="ico-redondo">
                    <Icono n="pesa" t={18} />
                  </span>
                  <div>
                    <div className="small text-secondary">Membresías</div>
                    <div className="valor">{bs(r.totalMembresias)}</div>
                  </div>
                </div>
              </div>
              <div className="col-6">
                <div className="mini-kpi">
                  <span className="ico-redondo">
                    <Icono n="bolsa" t={18} />
                  </span>
                  <div>
                    <div className="small text-secondary">Productos</div>
                    <div className="valor">{bs(r.totalProductos)}</div>
                  </div>
                </div>
              </div>
            </div>
            <button className="btn btn-primary mt-auto" disabled={!a.activo || !puede('cobros.crear')} onClick={() => ir('cobrar', a.id)}>
              <Icono n="cobrar" t={18} /> {a.estado === 'SinPlan' ? 'Cobrar plan' : 'Renovar o cobrar'}
            </button>
          </div>
        </div>

        {/* resumen */}
        <div className="col-md-6 col-lg-4">
          <div className="ficha-tarjeta">
            <div className="kpi-etiqueta mb-2">Resumen</div>
            <div className="d-flex justify-content-between align-items-end mb-2">
              <span className="text-secondary small">Total pagado</span>
              <span className="fs-4 fw-bold tabular">{bs(r.totalPagado)}</span>
            </div>
            {(r.debe ?? 0) > 0 && (
              <div className="d-flex justify-content-between small mb-1">
                <span className="text-warning-emphasis fw-semibold">Debe</span>
                <a href="#/deudas" className="fw-semibold text-warning-emphasis tabular">
                  {bs(r.debe!)}
                </a>
              </div>
            )}
            <div className="d-flex justify-content-between small mb-1">
              <span className="text-secondary">Pagos</span>
              <span>{r.pagos}</span>
            </div>
            <div className="d-flex justify-content-between small mb-1">
              <span className="text-secondary">Último pago</span>
              <span>{r.ultimoPago ? fechaHora(r.ultimoPago) : '—'}</span>
            </div>
            <div className="d-flex justify-content-between small mb-1">
              <span className="text-secondary">Factura a nombre de</span>
              <span className="text-end">{a.razonSocial ?? a.nombre}</span>
            </div>
            <div className="d-flex justify-content-between small">
              <span className="text-secondary">NIT / CI</span>
              <span>{a.nit ?? a.ci ?? '—'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="pestanas-ficha">
        {(
          [
            ['membresias', 'Membresías', 'pesa'],
            ['productos', 'Productos', 'bolsa'],
            ['pagos', 'Pagos', 'billete'],
          ] as const
        ).map(([idP, texto, icono]) => (
          <button key={idP} className={pestana === idP ? 'activa' : ''} onClick={() => setPestana(idP)}>
            <Icono n={icono} t={16} /> {texto}
          </button>
        ))}
      </div>

      {pestana === 'membresias' && <TablaMembresias cobros={cobros} onVer={setViendo} />}
      {pestana === 'productos' && <TablaProductos cobros={cobros} onVer={setViendo} />}
      {pestana === 'pagos' && <TablaPagos cobros={cobros} onVer={setViendo} />}

      {editando && (
        <FormAlumno
          alumno={a}
          onCerrar={() => setEditando(false)}
          onGuardado={() => {
            setEditando(false)
            void recargar()
          }}
        />
      )}
      {enviandoWa && <ModalWhatsAppAlumno alumno={a} onCerrar={() => setEnviandoWa(false)} />}
      {viendo && <DetalleCobro id={viendo} onCerrar={() => setViendo(null)} onCambio={() => void recargar()} />}
    </div>
  )
}

/* ------------------------------ membresías: un renglón por periodo pagado ------------------------------ */
function estadoPeriodo(c: CobroDetalle, l: TicketLinea, hoy: string): EstadoPeriodo {
  if (c.anulado) return 'Anulado'
  if (l.vigenciaDesde! > hoy) return 'Próximo'
  return l.vigenciaHasta! >= hoy ? 'Vigente' : 'Vencido'
}

function TablaMembresias({ cobros, onVer }: { cobros: CobroDetalle[]; onVer: (id: string) => void }) {
  const [filtro, setFiltro] = useState<EstadoPeriodo | null>(null)
  const hoy = hoyIso()
  const filas = cobros.flatMap((c) => c.lineas.filter((l) => l.vigenciaDesde).map((l) => ({ c, l, estado: estadoPeriodo(c, l, hoy) })))
  const visibles = filas.filter((f) => !filtro || f.estado === filtro)
  const pag = usePaginado(visibles)

  return (
    <>
      <div className="chips mb-3">
        {([null, 'Vigente', 'Próximo', 'Vencido', 'Anulado'] as const).map((f) => (
          <button key={f ?? 'todas'} className={`chip ${filtro === f ? 'activo' : ''}`} onClick={() => setFiltro(f)}>
            {f && <span className="punto-estado" style={{ background: COLOR_PERIODO[f] }} />}
            {f ?? 'Todas'} {f && <span className="text-secondary">({filas.filter((x) => x.estado === f).length})</span>}
          </button>
        ))}
      </div>
      {visibles.length === 0 ? (
        <div className="card">
          <Vacio>No hay membresías {filtro ? `con estado "${filtro}"` : 'registradas'}.</Vacio>
        </div>
      ) : (
        <div className="tabla-contenedor">
          <table className="tabla-app">
            <thead>
              <tr>
                <th>Plan</th>
                <th>F. de pago</th>
                <th>Vigencia</th>
                <th className="num">Precio</th>
                <th>Cobro</th>
                <th>Atendió</th>
                <th>Estado</th>
                <th className="acciones">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pag.visibles.map(({ c, l, estado }, i) => (
                <tr key={`${c.id}-${i}`} className={c.anulado ? 'anulado' : ''}>
                  <td>
                    <div className="fw-semibold tachado">{l.descripcion}</div>
                    {l.horario && <div className="small text-secondary">{l.horario}</div>}
                  </td>
                  <td className="small">{fechaHora(c.fecha)}</td>
                  <td className="small tabular">
                    {fecha(l.vigenciaDesde)} – {fecha(l.vigenciaHasta)}
                  </td>
                  <td className="num tachado">{bs(l.subtotal)}</td>
                  <td className="tabular">
                    N° {c.numero}
                    {c.sucursal && variasSucursales() && <span className="d-block small text-secondary">{c.sucursal}</span>}
                  </td>
                  <td className="small">{c.cajero}</td>
                  <td>
                    <PuntoEstado si={estado} color={COLOR_PERIODO[estado]} />
                  </td>
                  <td className="acciones">
                    <BotonIcono icono="ojo" titulo="Ver detalle del cobro" onClick={() => onVer(c.id)} />
                    <BotonIcono icono="imprimir" titulo="Reimprimir ticket" onClick={() => void reimprimirTicket(c.id)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pag.pie}
        </div>
      )}
    </>
  )
}

/* ------------------------------ productos comprados ------------------------------ */
function TablaProductos({ cobros, onVer }: { cobros: CobroDetalle[]; onVer: (id: string) => void }) {
  const filas = cobros.flatMap((c) => c.lineas.filter((l) => !l.vigenciaDesde).map((l) => ({ c, l })))
  const pag = usePaginado(filas)
  if (filas.length === 0)
    return (
      <div className="card">
        <Vacio>Todavía no compró productos.</Vacio>
      </div>
    )
  return (
    <div className="tabla-contenedor">
      <table className="tabla-app">
        <thead>
          <tr>
            <th>Producto</th>
            <th className="num">Cant.</th>
            <th className="num">P. unit.</th>
            <th className="num">Subtotal</th>
            <th>Fecha</th>
            <th>Cobro</th>
            <th className="acciones">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {pag.visibles.map(({ c, l }, i) => (
            <tr key={`${c.id}-${i}`} className={c.anulado ? 'anulado' : ''}>
              <td className="fw-semibold tachado">
                {l.descripcion}
                {c.anulado && <span className="badge text-bg-danger ms-2">Anulado</span>}
              </td>
              <td className="num">{l.cantidad}</td>
              <td className="num">{bs(l.precioUnitario)}</td>
              <td className="num tachado">{bs(l.subtotal)}</td>
              <td className="small">{fechaHora(c.fecha)}</td>
              <td className="tabular">
                    N° {c.numero}
                    {c.sucursal && variasSucursales() && <span className="d-block small text-secondary">{c.sucursal}</span>}
                  </td>
              <td className="acciones">
                <BotonIcono icono="ojo" titulo="Ver detalle del cobro" onClick={() => onVer(c.id)} />
                <BotonIcono icono="imprimir" titulo="Reimprimir ticket" onClick={() => void reimprimirTicket(c.id)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {pag.pie}
    </div>
  )
}

/* ------------------------------ todos los pagos (cobros) ------------------------------ */
function TablaPagos({ cobros, onVer }: { cobros: CobroDetalle[]; onVer: (id: string) => void }) {
  const pag = usePaginado(cobros)
  if (cobros.length === 0)
    return (
      <div className="card">
        <Vacio>Todavía no tiene pagos registrados.</Vacio>
      </div>
    )
  return (
    <div className="tabla-contenedor">
      <table className="tabla-app">
        <thead>
          <tr>
            <th>N°</th>
            <th>Fecha</th>
            <th>Detalle</th>
            <th className="num">Descuento</th>
            <th className="num">Total</th>
            <th>Medio</th>
            <th>Factura</th>
            <th>Estado</th>
            <th className="acciones">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {pag.visibles.map((c) => (
            <tr key={c.id} className={c.anulado ? 'anulado' : ''}>
              <td className="tabular fw-semibold">
                {c.numero}
                {c.sucursal && variasSucursales() && <span className="d-block small text-secondary fw-normal">{c.sucursal}</span>}
              </td>
              <td className="small">{fechaHora(c.fecha)}</td>
              <td className="small tachado">{c.lineas.map((l) => (l.cantidad > 1 ? `${l.cantidad}× ${l.descripcion}` : l.descripcion)).join(', ')}</td>
              <td className="num small">{c.descuento > 0 ? `-${bs(c.descuento)}` : '—'}</td>
              <td className="num fw-semibold tachado">{bs(c.total)}</td>
              <td className="small">{c.esDeuda ? ((c.saldo ?? 0) > 0 ? 'Debe' : 'Deuda pagada') : c.pagos.map((p) => NOMBRE_MEDIO[p.medio]).join(' + ') || '—'}</td>
              <td className="small">{!c.requiereFactura ? '—' : c.numeroFactura ? `N° ${c.numeroFactura}` : <span className="text-warning-emphasis fw-semibold">Pendiente</span>}</td>
              <td>
                {c.anulado ? (
                  <PuntoEstado si="Anulado" color={COLOR_PERIODO.Anulado} />
                ) : c.esDeuda && (c.saldo ?? 0) > 0 ? (
                  <PuntoEstado si="Debe" color="#fd7e14" />
                ) : (
                  <PuntoEstado si="Pagado" color={COLOR_PERIODO.Vigente} />
                )}
              </td>
              <td className="acciones">
                <BotonIcono icono="ojo" titulo="Ver detalle" onClick={() => onVer(c.id)} />
                <BotonIcono icono="imprimir" titulo="Reimprimir ticket" onClick={() => void reimprimirTicket(c.id)} />
                {c.sePuedeAnular && <BotonIcono icono="prohibido" titulo="Anular (desde el detalle)" tono="peligro" onClick={() => onVer(c.id)} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {pag.pie}
    </div>
  )
}
