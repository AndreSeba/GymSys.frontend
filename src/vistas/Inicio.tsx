import { useState } from 'react'
import { api, enModoTodas, nombreSucursalActiva, puede, variasSucursales } from '../api'
import { ir } from '../App'
import { bs, fecha, textoVencimiento } from '../formato'
import { Icono } from '../Icono'
import { ModalWhatsAppAlumno } from '../impresion'
import type { Alumno } from '../tipos'
import { Avatar, Cargando, EstadoBadge, PuntoEstado, useDatos, Vacio } from '../ui'
import { AlertaCajaCerrada } from './Caja'
import { DetalleCobro, TablaCobros } from './DetalleCobro'
import { FormAlumno } from './FormAlumno'

export function Inicio() {
  const [datos, recargar] = useDatos(() => api.inicio())
  const [cobrosHoy, recargarCobros] = useDatos(() => (puede('caja.operar', 'ventas.ver') ? api.cobrosDelDia() : Promise.resolve([])))
  const [waAlumno, setWaAlumno] = useState<Alumno | null>(null)
  const [nuevoAlumno, setNuevoAlumno] = useState(false)
  const [cobroId, setCobroId] = useState<string | null>(null)
  const verFacturas = puede('facturas.gestionar')
  const puedeReponer = puede('stock.reponer')

  if (!datos) return <Cargando />
  const d = datos
  const pctAlDia = d.alumnosActivos > 0 ? Math.round((d.alDia / d.alumnosActivos) * 100) : 0
  const ticketPromedio = d.ingresosMes.cobros > 0 ? d.ingresosMes.total / d.ingresosMes.cobros : 0

  const recargarTodo = () => {
    void recargar()
    void recargarCobros()
  }

  return (
    <div className="lienzo-dashboard">
      {/* Cabecera de página estilo Gymkhana (DashboardPageHeader) */}
      <div className="d-flex align-items-start justify-content-between gap-2 flex-wrap mb-3">
        <div>
          <h1 className="h3 fw-bold mb-1">Dashboard</h1>
          <div className="text-secondary small">
            Vista general del rendimiento · {fecha(d.hoy)}
            {variasSucursales() && ` · ${enModoTodas() ? 'Todas las sucursales' : (nombreSucursalActiva() ?? '')}`}
          </div>
        </div>
        <button type="button" className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2" onClick={recargarTodo}>
          <Icono n="refrescar" t={15} />
          Actualizar
        </button>
      </div>

      {/* Barra de acciones rápidas estilo Gymkhana */}
      <div className="d-flex flex-wrap gap-2 mb-4">
        {puede('cobros.crear') && (
          <button type="button" className="btn btn-primary d-inline-flex align-items-center gap-2" onClick={() => ir('cobrar')}>
            <Icono n="mas" t={16} />
            Nuevo Cobro
          </button>
        )}
        {puede('alumnos.editar') && (
          <button type="button" className="btn btn-outline-secondary d-inline-flex align-items-center gap-2" onClick={() => setNuevoAlumno(true)}>
            <Icono n="alumnos" t={16} />
            Nuevo Alumno
          </button>
        )}
        {puede('caja.operar') && (
          <button type="button" className="btn btn-outline-secondary d-inline-flex align-items-center gap-2" onClick={() => ir('caja')}>
            <Icono n="caja" t={16} />
            Arqueo de Caja
          </button>
        )}
        {puede('ventas.ver') && (
          <button type="button" className="btn btn-outline-secondary d-inline-flex align-items-center gap-2" onClick={() => ir('ventas')}>
            <Icono n="billete" t={16} />
            Ver Pagos
          </button>
        )}
      </div>

      {!d.cajaAbierta && !enModoTodas() && <AlertaCajaCerrada onAbierta={recargarTodo} />}

      {/* 4 StatCards superiores estilo Gymkhana (default, success, warning, danger) */}
      <div className="row g-3 mb-3">
        <div className="col-12 col-sm-6 col-xl-3">
          <a href="#/alumnos" className="stat-card-gk">
            <div>
              <div className="text-secondary small fw-medium">Total de Alumnos</div>
              <div className="h2 fw-bold my-1">{d.alumnosActivos}</div>
              <div className="text-secondary" style={{ fontSize: '0.78rem' }}>
                {pctAlDia}% al día con su cuota
              </div>
            </div>
            <div className="icono-caja">
              <Icono n="alumnos" t={20} />
            </div>
          </a>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <a href="#/alumnos/estado:AlDia" className="stat-card-gk variante-success">
            <div>
              <div className="text-secondary small fw-medium">Cuotas al Día</div>
              <div className="h2 fw-bold my-1">{d.alDia}</div>
              <div className="text-secondary" style={{ fontSize: '0.78rem' }}>
                Membresías vigentes
              </div>
            </div>
            <div className="icono-caja">
              <Icono n="ok" t={20} />
            </div>
          </a>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <a href="#/alumnos/estado:PorVencer" className="stat-card-gk variante-warning">
            <div>
              <div className="text-secondary small fw-medium">Por Renovar</div>
              <div className="h2 fw-bold my-1">{d.porVencer}</div>
              <div className="text-secondary" style={{ fontSize: '0.78rem' }}>
                Vencen en los próximos 5 días
              </div>
            </div>
            <div className="icono-caja">
              <Icono n="reloj" t={20} />
            </div>
          </a>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <a href="#/alumnos/estado:Vencido" className="stat-card-gk variante-danger">
            <div>
              <div className="text-secondary small fw-medium">Cuotas Vencidas</div>
              <div className="h2 fw-bold my-1">{d.vencidos}</div>
              <div className="text-secondary" style={{ fontSize: '0.78rem' }}>
                Pendientes de renovación
              </div>
            </div>
            <div className="icono-caja">
              <Icono n="alerta" t={20} />
            </div>
          </a>
        </div>
      </div>

      {/* Banner azul de recaudación mensual estilo Gymkhana */}
      <div className="banner-recaudacion-gk mb-3">
        <div>
          <div className="small fw-medium" style={{ opacity: 0.85 }}>
            Recaudación del Mes Actual
          </div>
          <div className="h2 fw-bold my-1">{bs(d.ingresosMes.total)}</div>
          <div className="small" style={{ opacity: 0.85 }}>
            {d.ingresosMes.cobros} cobro{d.ingresosMes.cobros === 1 ? '' : 's'} en el mes · Efectivo {bs(d.ingresosMes.efectivo)} · QR {bs(d.ingresosMes.qr)}
            {d.ingresosMes.tarjeta > 0 && ` · Tarjeta ${bs(d.ingresosMes.tarjeta)}`}
          </div>
        </div>
        <div className="circulo-icono">
          <Icono n="tendencia" t={28} />
        </div>
      </div>

      {/* 4 tarjetas con iconos circulares de colores (esmeralda, púrpura, cian, ámbar) */}
      <div className="row g-3 mb-3">
        <div className="col-12 col-sm-6 col-xl-3">
          <a href="#/caja" className="stat-card-gk">
            <div>
              <div className="text-secondary small fw-medium">Recaudado Hoy</div>
              <div className="h4 fw-bold my-1">{bs(d.ingresosHoy.total)}</div>
              <div className="text-secondary" style={{ fontSize: '0.76rem' }}>
                Efectivo {bs(d.ingresosHoy.efectivo)} · QR {bs(d.ingresosHoy.qr)}
              </div>
            </div>
            <div className="icono-circular-gk icono-esmeralda">
              <Icono n="billete" t={22} />
            </div>
          </a>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <a href="#/caja" className="stat-card-gk">
            <div>
              <div className="text-secondary small fw-medium">Cobros de Hoy</div>
              <div className="h4 fw-bold my-1">{d.ingresosHoy.cobros}</div>
              <div className="text-secondary" style={{ fontSize: '0.76rem' }}>
                {enModoTodas() ? 'Todas las sucursales' : d.cajaAbierta ? 'Caja abierta en turno' : 'Caja cerrada'}
              </div>
            </div>
            <div className="icono-circular-gk icono-purpura">
              <Icono n="cobrar" t={22} />
            </div>
          </a>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <a href="#/ventas" className="stat-card-gk">
            <div>
              <div className="text-secondary small fw-medium">Ticket Promedio</div>
              <div className="h4 fw-bold my-1">{bs(ticketPromedio)}</div>
              <div className="text-secondary" style={{ fontSize: '0.76rem' }}>
                Promedio mensual por cobro
              </div>
            </div>
            <div className="icono-circular-gk icono-cian">
              <Icono n="tendencia" t={22} />
            </div>
          </a>
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <a href={verFacturas && d.pendientesFactura > 0 ? '#/ventas/facturas' : '#/catalogo/productos'} className="stat-card-gk">
            <div>
              <div className="text-secondary small fw-medium">Facturas y Stock</div>
              <div className="h4 fw-bold my-1">
                {d.pendientesFactura} <span className="fs-6 fw-normal text-secondary">fact.</span> · {d.productosPorAgotarse.length}{' '}
                <span className="fs-6 fw-normal text-secondary">stock</span>
              </div>
              <div className="text-secondary" style={{ fontSize: '0.76rem' }}>
                Pendientes de emitir / reponer
              </div>
            </div>
            <div className="icono-circular-gk icono-ambar">
              <Icono n="factura" t={22} />
            </div>
          </a>
        </div>
      </div>

      {/* Alertas operativas de facturas pendientes o productos por agotarse */}
      {verFacturas && d.pendientesFactura > 0 && (
        <button className="alert alert-info w-100 text-start d-flex align-items-center gap-2 mb-3" onClick={() => ir('ventas', 'facturas')}>
          <Icono n="factura" />
          <span className="flex-grow-1">
            Hay <strong>{d.pendientesFactura}</strong> cobro{d.pendientesFactura === 1 ? '' : 's'} esperando factura.
          </span>
          <Icono n="flecha" />
        </button>
      )}

      {d.productosPorAgotarse.length > 0 && (
        <div className="alert alert-warning d-flex align-items-start gap-2 mb-3">
          <Icono n="producto" />
          <div className="flex-grow-1 small">
            <strong>Stock bajo en mostrador:</strong>{' '}
            {d.productosPorAgotarse.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ' · '}
                {p.nombre}
                {p.sucursal && <span className="text-secondary"> · {p.sucursal}</span>}{' '}
                <span className={p.stock === 0 ? 'text-danger fw-semibold' : 'fw-semibold'}>({p.stock === 0 ? 'agotado' : `quedan ${p.stock}`})</span>
              </span>
            ))}
          </div>
          {puedeReponer && (
            <button className="btn btn-sm btn-primary text-nowrap" onClick={() => ir('catalogo', 'productos')}>
              Reponer
            </button>
          )}
        </div>
      )}

      {/* Desgloses lado a lado estilo Gymkhana: Estado de Membresías + Medios de Pago */}
      <div className="row g-3 mb-3">
        <div className="col-lg-6">
          <section className="card p-3 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <div>
                <h2 className="h6 fw-bold mb-0">Desglose de Estado de Membresías</h2>
                <div className="text-secondary" style={{ fontSize: '0.76rem' }}>
                  Haz clic en cualquier estado para filtrar el padrón
                </div>
              </div>
              <Icono n="alumnos" t={18} className="text-secondary" />
            </div>
            <div className="d-flex flex-column gap-2">
              <a href="#/alumnos/estado:AlDia" className="fila-desglose-gk">
                <div className="d-flex align-items-center gap-2">
                  <PuntoEstado color="verde" />
                  <div>
                    <div className="fw-semibold small">Al día</div>
                    <div className="text-secondary" style={{ fontSize: '0.73rem' }}>
                      Cuota vigente y acceso habilitado
                    </div>
                  </div>
                </div>
                <span className="badge-gk badge-gk-verde fs-6">{d.alDia}</span>
              </a>

              <a href="#/alumnos/estado:PorVencer" className="fila-desglose-gk">
                <div className="d-flex align-items-center gap-2">
                  <PuntoEstado color="ambar" />
                  <div>
                    <div className="fw-semibold small">Por renovar (próximos 5 días)</div>
                    <div className="text-secondary" style={{ fontSize: '0.73rem' }}>
                      Enviar recordatorio de vencimiento
                    </div>
                  </div>
                </div>
                <span className="badge-gk badge-gk-naranja fs-6">{d.porVencer}</span>
              </a>

              <a href="#/alumnos/estado:Vencido" className="fila-desglose-gk">
                <div className="d-flex align-items-center gap-2">
                  <PuntoEstado color="rojo" />
                  <div>
                    <div className="fw-semibold small">Cuota vencida</div>
                    <div className="text-secondary" style={{ fontSize: '0.73rem' }}>
                      Pendientes de renovación en recepción
                    </div>
                  </div>
                </div>
                <span className="badge-gk badge-gk-rojo fs-6">{d.vencidos}</span>
              </a>

              <a href="#/alumnos/estado:SinPlan" className="fila-desglose-gk">
                <div className="d-flex align-items-center gap-2">
                  <PuntoEstado color="gris" />
                  <div>
                    <div className="fw-semibold small">Sin membresía activa</div>
                    <div className="text-secondary" style={{ fontSize: '0.73rem' }}>
                      Registrados sin plan asignado
                    </div>
                  </div>
                </div>
                <span className="badge-gk badge-gk-azul fs-6">{d.sinPlan}</span>
              </a>
            </div>
          </section>
        </div>

        <div className="col-lg-6">
          <section className="card p-3 h-100">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <div>
                <h2 className="h6 fw-bold mb-0">Desglose por Medio de Pago</h2>
                <div className="text-secondary" style={{ fontSize: '0.76rem' }}>
                  Comparativa entre la recaudación de hoy y el acumulado mensual
                </div>
              </div>
              <Icono n="billete" t={18} className="text-secondary" />
            </div>
            <div className="d-flex flex-column gap-2">
              <a href="#/ventas" className="fila-desglose-gk">
                <div className="d-flex align-items-center gap-2">
                  <div className="icono-circular-gk icono-esmeralda" style={{ width: 34, height: 34 }}>
                    <Icono n="billete" t={16} />
                  </div>
                  <div>
                    <div className="fw-semibold small">Efectivo</div>
                    <div className="text-secondary" style={{ fontSize: '0.73rem' }}>
                      Hoy: {bs(d.ingresosHoy.efectivo)}
                    </div>
                  </div>
                </div>
                <div className="text-end">
                  <div className="fw-bold small">{bs(d.ingresosMes.efectivo)}</div>
                  <div className="text-secondary" style={{ fontSize: '0.7rem' }}>
                    este mes
                  </div>
                </div>
              </a>

              <a href="#/ventas" className="fila-desglose-gk">
                <div className="d-flex align-items-center gap-2">
                  <div className="icono-circular-gk icono-cian" style={{ width: 34, height: 34 }}>
                    <Icono n="qr" t={16} />
                  </div>
                  <div>
                    <div className="fw-semibold small">QR / Transferencia</div>
                    <div className="text-secondary" style={{ fontSize: '0.73rem' }}>
                      Hoy: {bs(d.ingresosHoy.qr)}
                    </div>
                  </div>
                </div>
                <div className="text-end">
                  <div className="fw-bold small">{bs(d.ingresosMes.qr)}</div>
                  <div className="text-secondary" style={{ fontSize: '0.7rem' }}>
                    este mes
                  </div>
                </div>
              </a>

              <a href="#/ventas" className="fila-desglose-gk">
                <div className="d-flex align-items-center gap-2">
                  <div className="icono-circular-gk icono-purpura" style={{ width: 34, height: 34 }}>
                    <Icono n="tarjeta" t={16} />
                  </div>
                  <div>
                    <div className="fw-semibold small">Tarjeta</div>
                    <div className="text-secondary" style={{ fontSize: '0.73rem' }}>
                      Hoy: {bs(d.ingresosHoy.tarjeta)}
                    </div>
                  </div>
                </div>
                <div className="text-end">
                  <div className="fw-bold small">{bs(d.ingresosMes.tarjeta)}</div>
                  <div className="text-secondary" style={{ fontSize: '0.7rem' }}>
                    este mes
                  </div>
                </div>
              </a>

              <a href="#/caja" className="fila-desglose-gk">
                <div className="d-flex align-items-center gap-2">
                  <div className="icono-circular-gk icono-ambar" style={{ width: 34, height: 34 }}>
                    <Icono n="caja" t={16} />
                  </div>
                  <div>
                    <div className="fw-semibold small">Total Recaudado</div>
                    <div className="text-secondary" style={{ fontSize: '0.73rem' }}>
                      Hoy: {bs(d.ingresosHoy.total)} ({d.ingresosHoy.cobros} cobros)
                    </div>
                  </div>
                </div>
                <div className="text-end">
                  <div className="fw-bold small text-primary">{bs(d.ingresosMes.total)}</div>
                  <div className="text-secondary" style={{ fontSize: '0.7rem' }}>
                    {d.ingresosMes.cobros} cobros mes
                  </div>
                </div>
              </a>
            </div>
          </section>
        </div>
      </div>

      {/* Listas operativas: Renovaciones próximas y Vencidos recientes */}
      <div className="row g-3 mb-3">
        <div className="col-lg-6">
          <ListaAvisos
            titulo="Por renovar (próximos 5 días)"
            subtitulo="Alumnos con vencimiento cercano para avisar por WhatsApp"
            alumnos={d.proximosAVencer}
            onWhatsApp={setWaAlumno}
            vacio="Nadie vence en los próximos 5 días."
          />
        </div>
        <div className="col-lg-6">
          <ListaAvisos
            titulo="Vencidos recientes (últimos 30 días)"
            subtitulo="Alumnos pendientes de renovación"
            alumnos={d.vencidosRecientes}
            onWhatsApp={setWaAlumno}
            vacio="No hay vencidos recientes."
          />
        </div>
      </div>

      {/* Últimos cobros del día */}
      {cobrosHoy && cobrosHoy.length > 0 && (
        <section className="card">
          <div className="p-3 border-bottom d-flex align-items-center justify-content-between">
            <div>
              <div className="fw-bold">Pagos Recientes de Hoy</div>
              <div className="text-secondary" style={{ fontSize: '0.76rem' }}>
                Haz clic en un pago para ver el comprobante, enviarlo por WhatsApp o anularlo
              </div>
            </div>
            <a href="#/ventas" className="btn btn-sm btn-outline-secondary">
              Ver todos
            </a>
          </div>
          <TablaCobros cobros={cobrosHoy.slice(0, 6)} onVer={setCobroId} />
        </section>
      )}

      {waAlumno && <ModalWhatsAppAlumno alumno={waAlumno} onCerrar={() => setWaAlumno(null)} />}
      {nuevoAlumno && (
        <FormAlumno
          onCerrar={() => setNuevoAlumno(false)}
          onGuardado={(a) => {
            setNuevoAlumno(false)
            ir('alumnos', a.id)
          }}
        />
      )}
      {cobroId && (
        <DetalleCobro
          id={cobroId}
          onCerrar={() => setCobroId(null)}
          onCambio={() => {
            setCobroId(null)
            recargarTodo()
          }}
        />
      )}
    </div>
  )
}

function ListaAvisos({
  titulo,
  subtitulo,
  alumnos,
  onWhatsApp,
  vacio,
}: {
  titulo: string
  subtitulo: string
  alumnos: Alumno[]
  onWhatsApp: (a: Alumno) => void
  vacio: string
}) {
  return (
    <section className="card h-100">
      <div className="p-3 border-bottom">
        <div className="fw-bold">{titulo}</div>
        <div className="text-secondary" style={{ fontSize: '0.76rem' }}>
          {subtitulo}
        </div>
      </div>
      {alumnos.length === 0 && <Vacio>{vacio}</Vacio>}
      {alumnos.map((a) => (
        <div key={a.id} className="fila-lista">
          <Avatar nombre={a.nombre} />
          <div className="min-w-0 flex-grow-1">
            <a href={`#/alumnos/${a.id}`} className="fw-medium text-truncate d-block text-body text-decoration-none">
              {a.nombre}
            </a>
            <div className="small text-secondary text-truncate">
              {a.planActualNombre} · {textoVencimiento(a.estado, a.diasRestantes, a.vigenteHasta)}
            </div>
          </div>
          <EstadoBadge estado={a.estado} />
          <button
            className="btn btn-sm btn-outline-success"
            onClick={() => onWhatsApp(a)}
            title="Enviar mensaje por WhatsApp"
            aria-label="Enviar mensaje por WhatsApp"
          >
            <Icono n="whatsapp" t={17} />
          </button>
          {puede('cobros.crear') && (
            <button className="btn btn-sm btn-primary" onClick={() => ir('cobrar', a.id)}>
              Renovar
            </button>
          )}
        </div>
      ))}
    </section>
  )
}
