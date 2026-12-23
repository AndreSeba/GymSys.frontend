import { Fragment, useEffect, useState, useSyncExternalStore } from 'react'
import { api, elegirSucursal, getSesion, nombreSucursalActiva, puede, refrescarSesion, setSesion, sucursalActiva, suscribirSesion, TODAS, variasSucursales } from './api'
import { alternarTema, esTemaOscuro, getApariencia, setApariencia, suscribirApariencia } from './apariencia'
import { Campanita } from './Campanita'
import { bs } from './formato'
import { Icono, type NombreIcono } from './Icono'
import { NOMBRE_SISTEMA } from './marca'
import type { CobroResumen, Inicio as ResumenInicio } from './tipos'
import { Avatar, avisar, Avisos, Confirmaciones, Modal } from './ui'
import { Ajustes } from './vistas/Ajustes'
import { Alumnos } from './vistas/Alumnos'
import { Caja } from './vistas/Caja'
import { Catalogo } from './vistas/Catalogo'
import { Cobrar } from './vistas/Cobrar'
import { Deudas } from './vistas/Deudas'
import { DetalleCobro } from './vistas/DetalleCobro'
import { Inicio } from './vistas/Inicio'
import { Login } from './vistas/Login'
import { Plataforma } from './vistas/Plataforma'
import { Ventas } from './vistas/Ventas'

/* Navegación por hash (#/cobrar, #/alumnos/{id}…): sin dependencias y funciona al recargar. */
export type Ruta = 'inicio' | 'cobrar' | 'alumnos' | 'deudas' | 'caja' | 'catalogo' | 'ventas' | 'ajustes' | 'plataforma'

// Cada sección se muestra si el usuario tiene alguno de sus permisos. ("principal": va en la barra de abajo del celular.)
const SECCIONES: { ruta: Ruta; texto: string; icono: NombreIcono; permisos: string[]; principal: boolean }[] = [
  { ruta: 'inicio', texto: 'Dashboard', icono: 'inicio', permisos: ['inicio.ver'], principal: true },
  { ruta: 'cobrar', texto: 'Cobrar', icono: 'cobrar', permisos: ['cobros.crear'], principal: true },
  { ruta: 'alumnos', texto: 'Alumnos', icono: 'alumnos', permisos: ['alumnos.ver'], principal: true },
  { ruta: 'caja', texto: 'Caja', icono: 'caja', permisos: ['caja.operar'], principal: true },
  { ruta: 'deudas', texto: 'Deudas', icono: 'billete', permisos: ['cobros.crear', 'ventas.ver'], principal: false },
  { ruta: 'catalogo', texto: 'Catálogo', icono: 'bolsa', permisos: ['catalogo.editar', 'stock.reponer'], principal: false },
  { ruta: 'ventas', texto: 'Pagos', icono: 'billete', permisos: ['ventas.ver', 'facturas.gestionar'], principal: false },
  { ruta: 'ajustes', texto: 'Configuración', icono: 'ajustes', permisos: ['ajustes.negocio', 'usuarios.gestionar', 'sucursales.gestionar'], principal: false },
]

function leerHash(): { ruta: string; param: string | null } {
  const [ruta, param] = location.hash.replace(/^#\/?/, '').split('/')
  return { ruta, param: param ?? null }
}

/** Ir a otra sección. `param` sirve, por ejemplo, para abrir Cobrar con un alumno ya elegido. */
export function ir(ruta: Ruta, param?: string) {
  location.hash = `/${ruta}${param ? `/${param}` : ''}`
}

/* Guarda de ruta: si la dirección pedida (#/ajustes, #/catalogo, una que no existe…) no es de las secciones del usuario,
   se lo lleva a la suya y se le avisa. Así la URL siempre dice dónde está. (La API vuelve a validar cada pedido.) */
function GuardaRuta({ pedida, actual }: { pedida: string; actual: string }) {
  useEffect(() => {
    if (pedida === actual) return
    if (pedida) avisar('No tienes acceso a esa sección.', 'error')
    location.replace(`#/${actual}`)
  }, [pedida, actual])
  return null
}

export function App() {
  const sesion = useSyncExternalStore(suscribirSesion, getSesion)
  const apariencia = useSyncExternalStore(suscribirApariencia, getApariencia)
  // Cambiar de sucursal vuelve a cargar todo lo que se ve (las pantallas se montan de nuevo).
  const sucursal = useSyncExternalStore(suscribirSesion, sucursalActiva)
  const [hash, setHash] = useState(leerHash)
  const [mas, setMas] = useState(false)
  const [colapsada, setColapsada] = useState(() => localStorage.getItem('posgym-sidebar-colapsada') === '1')
  const [ajustesAbierto, setAjustesAbierto] = useState(true)
  const [menuUsuario, setMenuUsuario] = useState(false)
  const [vistaEmpleado, setVistaEmpleado] = useState(false)
  const [resumen, setResumen] = useState<ResumenInicio | null>(null)
  const [ultimoAnulable, setUltimoAnulable] = useState<CobroResumen | null>(null)
  const [cobroDeshacerId, setCobroDeshacerId] = useState<string | null>(null)

  useEffect(() => {
    const f = () => {
      setHash(leerHash())
      setMas(false)
      setMenuUsuario(false)
    }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])

  // Al entrar (o recargar): permisos vigentes y apariencia del gimnasio.
  const gimnasioId = sesion?.usuario.gimnasioId
  useEffect(() => {
    if (!sesion) return
    void refrescarSesion()
    if (gimnasioId) api.apariencia().then(setApariencia, () => {})
    else setApariencia(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gimnasioId])

  // Contadores en vivo para la barra lateral y botón global "Deshacer" (arriba a la derecha).
  const recargarIndicadores = () => {
    if (!sesion || sesion.usuario.esSuperAdmin) return
    if (puede('inicio.ver')) {
      api.inicio().then(setResumen, () => {})
    }
    if (puede('caja.operar', 'cobros.anular', 'cobros.crear')) {
      api
        .cobrosDelDia()
        .then((lista) => {
          const candidato = lista.find((c) => !c.anulado && c.sePuedeAnular) ?? null
          setUltimoAnulable(candidato)
        })
        .catch(() => setUltimoAnulable(null))
    }
  }

  useEffect(() => {
    recargarIndicadores()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesion?.usuario.id, hash.ruta, hash.param, sucursal])

  if (!sesion) {
    return (
      <>
        <Login />
        <Avisos />
        <Confirmaciones />
      </>
    )
  }

  const u = sesion.usuario
  const esAdminGimnasio = !u.esSuperAdmin && puede('ajustes.negocio', 'usuarios.gestionar')
  const verTodas = sucursal === TODAS
  const permitidas = u.esSuperAdmin
    ? [{ ruta: 'plataforma' as Ruta, texto: 'Gimnasios', icono: 'plataforma' as NombreIcono, permisos: [], principal: true }]
    : SECCIONES.filter((s) => puede(...s.permisos) && !(vistaEmpleado && s.ruta === 'ajustes'))

  const salir = () => {
    setSesion(null)
    setApariencia(null)
    location.hash = ''
  }

  if (permitidas.length === 0) {
    return (
      <div className="pantalla-login">
        <div className="card tarjeta-login p-4 text-center">
          <Icono n="alerta" t={32} className="mx-auto mb-2" />
          <h1 className="h5">Tu rol no tiene permisos</h1>
          <p className="text-secondary small">Pídele a la administración del gimnasio que te asigne permisos.</p>
          <button className="btn btn-primary" onClick={salir}>
            Salir
          </button>
        </div>
      </div>
    )
  }

  const actual = permitidas.find((s) => s.ruta === hash.ruta) ?? permitidas[0]
  const vista = (() => {
    switch (actual.ruta) {
      case 'inicio':
        return <Inicio />
      case 'cobrar':
        return <Cobrar alumnoInicialId={hash.param} />
      case 'alumnos':
        return <Alumnos alumnoId={hash.param} />
      case 'caja':
        return <Caja />
      case 'deudas':
        return <Deudas />
      case 'catalogo':
        return <Catalogo pestanaInicial={hash.param} />
      case 'ventas':
        return <Ventas pestanaInicial={hash.param} />
      case 'ajustes':
        return <Ajustes pestanaInicial={hash.param} />
      case 'plataforma':
        return <Plataforma />
    }
  })()

  const nombreLugar = u.gimnasioNombre ?? 'Plataforma'
  const oscuro = esTemaOscuro()
  const toggleColapsada = () => {
    setColapsada((prev) => {
      const sig = !prev
      localStorage.setItem('posgym-sidebar-colapsada', sig ? '1' : '0')
      return sig
    })
  }

  const logo = (tam: number) =>
    apariencia.logo ? (
      <img src={apariencia.logo} alt="" className="marca-logo marca-logo-img" style={{ width: tam, height: tam }} />
    ) : (
      <div className="marca-logo" style={{ width: tam, height: tam }}>
        <Icono n="pesa" t={Math.round(tam * 0.6)} />
      </div>
    )

  const principales = permitidas.filter((s) => s.principal)
  const secundarias = permitidas.filter((s) => !s.principal)
  const barraCelular = principales.length + secundarias.length <= 5 ? permitidas : principales.slice(0, 4)
  const enMas = permitidas.filter((s) => !barraCelular.includes(s))

  const verInicio = permitidas.some((s) => s.ruta === 'inicio')
  const verAlumnos = permitidas.some((s) => s.ruta === 'alumnos')
  const verCobrar = permitidas.some((s) => s.ruta === 'cobrar')
  const verCaja = permitidas.some((s) => s.ruta === 'caja')
  const verDeudas = permitidas.some((s) => s.ruta === 'deudas')
  const verVentas = permitidas.some((s) => s.ruta === 'ventas')
  const verCatalogo = permitidas.some((s) => s.ruta === 'catalogo')
  const verAjustes = permitidas.some((s) => s.ruta === 'ajustes')

  return (
    <div className="armazon-gk">
      <GuardaRuta pedida={hash.ruta} actual={actual.ruta} />
      {/* Barra lateral estilo Gymkhana (AppSidebar) */}
      <aside className={`barra-gk ${colapsada ? 'colapsada' : ''}`}>
        <a href={u.esSuperAdmin ? '#/plataforma' : '#/inicio'} className="barra-gk-cabecera" title={`${NOMBRE_SISTEMA} · ${nombreLugar}`}>
          {logo(34)}
          <div className="min-w-0 ocultar-colapsado">
            <div className="fw-bold text-truncate" style={{ fontSize: '0.93rem', lineHeight: 1.15 }}>
              {NOMBRE_SISTEMA}
            </div>
            <div className="text-truncate" style={{ fontSize: '0.73rem', color: 'var(--sidebar-muted)' }}>
              {nombreLugar}
              {variasSucursales() && ` · ${verTodas ? 'Todas las sucursales' : (nombreSucursalActiva() ?? '')}`}
            </div>
          </div>
        </a>

        <div className="barra-gk-cuerpo">
          {u.esSuperAdmin ? (
            <a href="#/plataforma" className={`item-nav-gk ${actual.ruta === 'plataforma' ? 'activo' : ''}`} title="Gimnasios">
              <Icono n="plataforma" t={18} />
              <span className="ocultar-colapsado">Gimnasios</span>
            </a>
          ) : (
            <>
              {verInicio && (
                <>
                  <div className="etiqueta-grupo-gk ocultar-colapsado">Resumen</div>
                  <a href="#/inicio" className={`item-nav-gk ${actual.ruta === 'inicio' ? 'activo' : ''}`} title="Dashboard">
                    <Icono n="inicio" t={18} />
                    <span className="ocultar-colapsado">Dashboard</span>
                  </a>
                  <div className="separador-gk" />
                </>
              )}

              {(verAlumnos || verCobrar || verCaja || verVentas) && (
                <>
                  <div className="etiqueta-grupo-gk ocultar-colapsado">Gestión</div>
                  {verAlumnos && (
                    <a
                      href="#/alumnos"
                      className={`item-nav-gk ${actual.ruta === 'alumnos' && !hash.param?.startsWith('estado:') ? 'activo' : ''}`}
                      title="Alumnos"
                    >
                      <Icono n="alumnos" t={18} />
                      <span className="ocultar-colapsado flex-grow-1 text-truncate">Alumnos</span>
                      {resumen && (
                        <span className="d-flex align-items-center gap-1 ocultar-colapsado">
                          <span className="badge-gk badge-gk-azul" title="Total activos">
                            {resumen.alumnosActivos}
                          </span>
                          <span className="badge-gk badge-gk-verde" title="Alumnos al día">
                            {resumen.alDia}
                          </span>
                        </span>
                      )}
                    </a>
                  )}

                  {verCobrar && (
                    <a href="#/cobrar" className={`item-nav-gk ${actual.ruta === 'cobrar' ? 'activo' : ''}`} title="Cobrar (Punto de venta)">
                      <Icono n="cobrar" t={18} />
                      <span className="ocultar-colapsado flex-grow-1 text-truncate">Cobrar</span>
                      {resumen && (
                        <span className="d-flex align-items-center gap-1 ocultar-colapsado">
                          <span className="badge-gk badge-gk-verde" title="Cobros de hoy">
                            {resumen.ingresosHoy.cobros}
                          </span>
                          {resumen.ingresosHoy.total > 0 && (
                            <span className="badge-gk badge-gk-verde" title="Recaudado hoy">
                              {bs(resumen.ingresosHoy.total)}
                            </span>
                          )}
                        </span>
                      )}
                    </a>
                  )}

                  {verAlumnos && (
                    <>
                      <a
                        href="#/alumnos/estado:PorVencer"
                        className={`item-nav-gk ${actual.ruta === 'alumnos' && hash.param === 'estado:PorVencer' ? 'activo' : ''}`}
                        title="Por renovar (próximos 5 días)"
                      >
                        <Icono n="reloj" t={18} />
                        <span className="ocultar-colapsado flex-grow-1 text-truncate">Por renovar</span>
                        {resumen && (
                          <span className="badge-gk badge-gk-naranja ocultar-colapsado" title="Membresías por vencer">
                            {resumen.porVencer}
                          </span>
                        )}
                      </a>
                      <a
                        href="#/alumnos/estado:Vencido"
                        className={`item-nav-gk ${actual.ruta === 'alumnos' && hash.param === 'estado:Vencido' ? 'activo' : ''}`}
                        title="Membresías vencidas"
                      >
                        <Icono n="alerta" t={18} />
                        <span className="ocultar-colapsado flex-grow-1 text-truncate">Vencidos</span>
                        {resumen && (
                          <span className="badge-gk badge-gk-rojo ocultar-colapsado" title="Membresías vencidas">
                            {resumen.vencidos}
                          </span>
                        )}
                      </a>
                    </>
                  )}

                  {verDeudas && (
                    <a href="#/deudas" className={`item-nav-gk ${actual.ruta === 'deudas' ? 'activo' : ''}`} title="Planes activados para pagar después">
                      <Icono n="billete" t={18} />
                      <span className="ocultar-colapsado flex-grow-1 text-truncate">Deudas</span>
                      {resumen && (resumen.deudas ?? 0) > 0 && (
                        <span className="badge-gk badge-gk-naranja ocultar-colapsado" title={`Por cobrar ${bs(resumen.montoDeudas ?? 0)}`}>
                          {resumen.deudas}
                        </span>
                      )}
                    </a>
                  )}

                  {verCaja && (
                    <a href="#/caja" className={`item-nav-gk ${actual.ruta === 'caja' ? 'activo' : ''}`} title="Caja y arqueo">
                      <Icono n="caja" t={18} />
                      <span className="ocultar-colapsado flex-grow-1 text-truncate">Caja</span>
                      {resumen && !verTodas && (
                        <span className={`badge-gk ${resumen.cajaAbierta ? 'badge-gk-verde' : 'badge-gk-naranja'} ocultar-colapsado`}>
                          {resumen.cajaAbierta ? 'Abierta' : 'Cerrada'}
                        </span>
                      )}
                    </a>
                  )}

                  {verVentas && (
                    <a href="#/ventas" className={`item-nav-gk ${actual.ruta === 'ventas' ? 'activo' : ''}`} title="Historial de pagos y facturas">
                      <Icono n="billete" t={18} />
                      <span className="ocultar-colapsado flex-grow-1 text-truncate">Pagos</span>
                      {resumen && resumen.pendientesFactura > 0 && (
                        <span className="badge-gk badge-gk-violeta ocultar-colapsado" title="Facturas pendientes">
                          {resumen.pendientesFactura} fact.
                        </span>
                      )}
                    </a>
                  )}
                  <div className="separador-gk" />
                </>
              )}

              {verCatalogo && (
                <>
                  <div className="etiqueta-grupo-gk ocultar-colapsado">Catálogo</div>
                  <a
                    href="#/catalogo/planes"
                    className={`item-nav-gk ${actual.ruta === 'catalogo' && (!hash.param || hash.param === 'planes') ? 'activo' : ''}`}
                    title="Planes y membresías"
                  >
                    <Icono n="pesa" t={18} />
                    <span className="ocultar-colapsado flex-grow-1 text-truncate">Planes</span>
                  </a>
                  <a
                    href="#/catalogo/productos"
                    className={`item-nav-gk ${actual.ruta === 'catalogo' && hash.param === 'productos' ? 'activo' : ''}`}
                    title="Productos y stock"
                  >
                    <Icono n="bolsa" t={18} />
                    <span className="ocultar-colapsado flex-grow-1 text-truncate">Productos</span>
                    {resumen && resumen.productosPorAgotarse.length > 0 && (
                      <span className="badge-gk badge-gk-naranja ocultar-colapsado" title="Productos con stock bajo">
                        {resumen.productosPorAgotarse.length}
                      </span>
                    )}
                  </a>
                  <a
                    href="#/catalogo/disciplinas"
                    className={`item-nav-gk ${actual.ruta === 'catalogo' && hash.param === 'disciplinas' ? 'activo' : ''}`}
                    title="Disciplinas y horarios"
                  >
                    <Icono n="capas" t={18} />
                    <span className="ocultar-colapsado flex-grow-1 text-truncate">Disciplinas</span>
                  </a>
                  <a
                    href="#/catalogo/ofertas"
                    className={`item-nav-gk ${actual.ruta === 'catalogo' && hash.param === 'ofertas' ? 'activo' : ''}`}
                    title="Ofertas y descuentos"
                  >
                    <Icono n="etiqueta" t={18} />
                    <span className="ocultar-colapsado flex-grow-1 text-truncate">Ofertas</span>
                  </a>
                  <a
                    href="#/catalogo/qr"
                    className={`item-nav-gk ${actual.ruta === 'catalogo' && hash.param === 'qr' ? 'activo' : ''}`}
                    title="Página pública y código QR"
                  >
                    <Icono n="qr" t={18} />
                    <span className="ocultar-colapsado flex-grow-1 text-truncate">Página y QR</span>
                  </a>
                  <div className="separador-gk" />
                </>
              )}

              {verAjustes && (
                <>
                  <div className="etiqueta-grupo-gk ocultar-colapsado">Sistema</div>
                  <button
                    type="button"
                    className={`item-nav-gk ${actual.ruta === 'ajustes' ? 'activo' : ''}`}
                    onClick={() => (colapsada ? ir('ajustes') : setAjustesAbierto((v) => !v))}
                    title="Configuración"
                  >
                    <Icono n="ajustes" t={18} />
                    <span className="ocultar-colapsado flex-grow-1 text-truncate">Configuración</span>
                    <span
                      className="ocultar-colapsado d-inline-flex"
                      style={{ transform: ajustesAbierto ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.15s ease' }}
                    >
                      <Icono n="abajo" t={15} />
                    </span>
                  </button>
                  {ajustesAbierto && !colapsada && (
                    <div className="sublista-gk">
                      {puede('ajustes.negocio') && (
                        <>
                          <a href="#/ajustes/negocio" className={`subitem-nav-gk ${actual.ruta === 'ajustes' && (!hash.param || hash.param === 'negocio') ? 'activo' : ''}`}>
                            Datos del gimnasio
                          </a>
                          <a href="#/ajustes/apariencia" className={`subitem-nav-gk ${actual.ruta === 'ajustes' && hash.param === 'apariencia' ? 'activo' : ''}`}>
                            Apariencia
                          </a>
                          <a href="#/ajustes/comprobante" className={`subitem-nav-gk ${actual.ruta === 'ajustes' && hash.param === 'comprobante' ? 'activo' : ''}`}>
                            Comprobante
                          </a>
                          <a href="#/ajustes/whatsapp" className={`subitem-nav-gk ${actual.ruta === 'ajustes' && hash.param === 'whatsapp' ? 'activo' : ''}`}>
                            WhatsApp
                          </a>
                        </>
                      )}
                      {puede('usuarios.gestionar') && (
                        <>
                          <a href="#/ajustes/usuarios" className={`subitem-nav-gk ${actual.ruta === 'ajustes' && hash.param === 'usuarios' ? 'activo' : ''}`}>
                            Usuarios
                          </a>
                          <a href="#/ajustes/roles" className={`subitem-nav-gk ${actual.ruta === 'ajustes' && hash.param === 'roles' ? 'activo' : ''}`}>
                            Roles y permisos
                          </a>
                        </>
                      )}
                      {puede('sucursales.gestionar') && (
                        <a href="#/ajustes/sucursales" className={`subitem-nav-gk ${actual.ruta === 'ajustes' && hash.param === 'sucursales' ? 'activo' : ''}`}>
                          Sucursales
                        </a>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* Pie de barra lateral: Estado WhatsApp + Usuario con menú */}
        <div className="barra-gk-pie">
          {!u.esSuperAdmin && (
            <a
              href={puede('ajustes.negocio') ? '#/ajustes/whatsapp' : '#/alumnos'}
              className="btn-wa-estado"
              title="Mensajes y comprobantes de WhatsApp listos para enviar"
            >
              <Icono n="whatsapp" t={16} />
              <span className="ocultar-colapsado text-truncate">WhatsApp Activo</span>
              <span className="punto-wa-vivo ocultar-colapsado" />
            </a>
          )}

          <button
            type="button"
            className={`btn-usuario-gk ${menuUsuario ? 'abierto' : ''}`}
            onClick={() => setMenuUsuario((v) => !v)}
            title={`${u.nombre} (${u.nombreUsuario})`}
          >
            <Avatar nombre={u.nombre} />
            <div className="min-w-0 flex-grow-1 ocultar-colapsado">
              <div className="fw-semibold text-truncate" style={{ fontSize: '0.82rem', lineHeight: 1.2 }}>
                {u.nombre}
              </div>
              <div className="text-truncate" style={{ fontSize: '0.72rem', color: 'var(--sidebar-muted)' }}>
                {u.nombreUsuario}
              </div>
            </div>
            <span className="ocultar-colapsado flex-shrink-0" style={{ color: 'var(--sidebar-muted)' }}>
              <Icono n="puntos" t={16} />
            </span>
          </button>

          {menuUsuario && (
            <div className="menu-usuario-flotante shadow">
              <div className="px-2 py-1 border-bottom mb-1">
                <div className="fw-semibold small text-truncate">{u.nombre}</div>
                <div className="text-secondary text-truncate" style={{ fontSize: '0.72rem' }}>
                  {u.email} · {u.esSuperAdmin ? 'Superadmin' : (u.rolNombre ?? 'Personal')}
                </div>
              </div>
              {esAdminGimnasio && (
                <button
                  type="button"
                  className="menu-usuario-item"
                  onClick={() => {
                    setVistaEmpleado((v) => !v)
                    setMenuUsuario(false)
                    if (!vistaEmpleado && actual.ruta === 'ajustes') ir('inicio')
                  }}
                >
                  <Icono n="ojo" t={16} />
                  {vistaEmpleado ? 'Volver a vista Admin' : 'Ver como Recepción'}
                </button>
              )}
              <button
                type="button"
                className="menu-usuario-item"
                onClick={() => {
                  alternarTema()
                  setMenuUsuario(false)
                }}
              >
                <Icono n={oscuro ? 'sol' : 'luna'} t={16} />
                Tema {oscuro ? 'Claro' : 'Oscuro'}
              </button>
              <button type="button" className="menu-usuario-item text-danger" onClick={salir}>
                <Icono n="salir" t={16} />
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Área derecha: Cabecera superior (SiteHeader) + Contenido */}
      <div className="area-principal-gk">
        <header className="cabecera-sitio">
          {/* Izquierda: Trigger de barra lateral + Separador + Saludo y Rol */}
          <button
            type="button"
            className="btn-cabecera d-none d-lg-inline-flex px-2"
            onClick={toggleColapsada}
            title={colapsada ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
            aria-label="Alternar barra lateral"
          >
            <Icono n="panel" t={18} />
          </button>
          <div className="d-flex d-lg-none align-items-center gap-2">{logo(28)}</div>
          <div className="separador-vertical d-none d-lg-block" />
          <div className="min-w-0">
            <div className="fw-semibold text-truncate" style={{ fontSize: '0.92rem', lineHeight: 1.2 }}>
              Bienvenido/a, {u.nombre}
            </div>
            <div className="text-secondary text-truncate" style={{ fontSize: '0.73rem', lineHeight: 1.2 }}>
              {vistaEmpleado ? 'Vista de Personal (Recepción)' : u.esSuperAdmin ? 'Administrador de Plataforma' : (u.rolNombre ?? 'Personal')}
            </div>
          </div>

          {/* Arriba a la derecha (estilo Gymkhana): Deshacer + Selector de Gimnasio + Tema Oscuro/Claro + Salir */}
          <div className="ms-auto d-flex align-items-center gap-1 gap-sm-2">
            {!u.esSuperAdmin && puede('cobros.crear', 'alumnos.ver', 'ventas.ver') && (
              <Campanita usuarioId={u.id} recargarCon={`${hash.ruta}|${hash.param ?? ''}|${sucursal ?? ''}`} />
            )}
            {!u.esSuperAdmin && (
              <button
                type="button"
                className={`btn-cabecera ${ultimoAnulable ? 'btn-undo-activo' : ''}`}
                disabled={!ultimoAnulable}
                onClick={() => ultimoAnulable && setCobroDeshacerId(ultimoAnulable.id)}
                title={
                  ultimoAnulable
                    ? `Deshacer o revisar último cobro: #${ultimoAnulable.numero} · ${ultimoAnulable.alumno ?? 'Mostrador'} (${bs(ultimoAnulable.total)})`
                    : 'No hay cobros recientes para deshacer en la caja actual'
                }
              >
                <Icono n="deshacer" t={16} />
                <span className="d-none d-md-inline">{ultimoAnulable ? `Deshacer #${ultimoAnulable.numero}` : 'Deshacer'}</span>
              </button>
            )}

            {!u.esSuperAdmin && <SelectorSucursal />}

            <button
              type="button"
              className="selector-gimnasio-gk d-none d-xl-inline-flex"
              onClick={() => {
                if (u.esSuperAdmin) ir('plataforma')
                else if (puede('ajustes.negocio') && !vistaEmpleado) ir('ajustes', 'negocio')
              }}
              title={`Gimnasio activo: ${nombreLugar}`}
            >
              <Icono n="edificio" t={15} className="text-primary flex-shrink-0" />
              <span className="text-truncate">{nombreLugar}</span>
            </button>

            <button
              type="button"
              className="btn-cabecera"
              onClick={() => alternarTema()}
              title={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              <Icono n={oscuro ? 'sol' : 'luna'} t={16} />
              <span className="d-none d-sm-inline">{oscuro ? 'Claro' : 'Oscuro'}</span>
            </button>

            <button type="button" className="btn-cabecera" onClick={salir} title="Cerrar sesión">
              <Icono n="salir" t={16} />
              <span className="d-none d-sm-inline">Salir</span>
            </button>
          </div>
        </header>

        <main className="contenido-gk">
          {vistaEmpleado && (
            <div className="banner-vista-empleado">
              <div className="d-flex align-items-center gap-2">
                <Icono n="ojo" t={18} />
                <span>
                  <strong>Vista previa de Recepción activa:</strong> estás viendo la interfaz sin los módulos de administración.
                </span>
              </div>
              <button type="button" className="btn btn-sm btn-warning fw-semibold" onClick={() => setVistaEmpleado(false)}>
                Salir de vista recepción
              </button>
            </div>
          )}
          {sucursal === TODAS && ['cobrar', 'catalogo', 'caja'].includes(actual.ruta) ? (
            <ElegirSucursal accion={actual.ruta === 'cobrar' ? 'cobrar' : actual.ruta === 'caja' ? 'manejar la caja' : 'editar el catálogo'} />
          ) : (
            <Fragment key={sucursal ?? 'sin-sucursal'}>{vista}</Fragment>
          )}
        </main>
      </div>

      {/* Barra inferior para celulares */}
      <nav className="barra-inferior">
        {barraCelular.map((s) => (
          <a key={s.ruta} href={`#/${s.ruta}`} className={`nav-item-app ${s.ruta === actual.ruta ? 'activo' : ''}`}>
            <Icono n={s.icono} />
            {s.texto}
          </a>
        ))}
        {enMas.length > 0 && (
          <button className={`nav-item-app ${enMas.some((s) => s.ruta === actual.ruta) ? 'activo' : ''}`} onClick={() => setMas(true)}>
            <Icono n="menu" />
            Más
          </button>
        )}
      </nav>

      {mas && (
        <Modal titulo="Más opciones" ancho="sm" onCerrar={() => setMas(false)}>
          <div className="row g-2">
            {enMas.map((s) => (
              <div key={s.ruta} className={enMas.length > 1 ? 'col-6' : 'col-12'}>
                <a
                  href={`#/${s.ruta}`}
                  className={`btn w-100 h-100 text-start d-flex align-items-center gap-2 ${s.ruta === actual.ruta ? 'btn-primary' : 'btn-outline-secondary'}`}
                >
                  <Icono n={s.icono} />
                  {s.texto}
                </a>
              </div>
            ))}
          </div>
          <div className="small text-secondary mt-2 text-center">
            {u.nombre} · {u.rolNombre}
          </div>
        </Modal>
      )}

      {/* Modal rápido del botón "Deshacer" arriba a la derecha */}
      {cobroDeshacerId && (
        <DetalleCobro
          id={cobroDeshacerId}
          onCerrar={() => setCobroDeshacerId(null)}
          onCambio={() => {
            setCobroDeshacerId(null)
            recargarIndicadores()
          }}
        />
      )}

      <Avisos />
      <Confirmaciones />
    </div>
  )
}

/** Cambiar de sucursal (arriba a la derecha). Administración también puede ver "Todas" juntas, solo para mirar. */
function SelectorSucursal() {
  const sesion = useSyncExternalStore(suscribirSesion, getSesion)
  const activa = useSyncExternalStore(suscribirSesion, sucursalActiva)
  const propias = sesion?.usuario.sucursales ?? []
  if (propias.length === 0 || !activa) return null

  // Con una sola sucursal y sin nada que elegir: solo se muestra dónde está.
  if (propias.length === 1) {
    return (
      <span className="selector-gimnasio-gk" title="Sucursal">
        <Icono n="tienda" t={15} className="text-primary flex-shrink-0" />
        <span className="text-truncate">{propias[0]!.nombre}</span>
      </span>
    )
  }
  return (
    <label className="selector-gimnasio-gk" title="Sucursal en la que trabajas">
      <Icono n="tienda" t={15} className="text-primary flex-shrink-0" />
      <select
        className="selector-sucursal-select"
        aria-label="Sucursal"
        value={activa}
        onChange={(e) => elegirSucursal(e.target.value)}
      >
        {propias.map((x) => (
          <option key={x.id} value={x.id}>
            {x.nombre}
          </option>
        ))}
        {sesion?.usuario.veTodasLasSucursales && <option value={TODAS}>Todas las sucursales</option>}
      </select>
    </label>
  )
}

/** En el modo "Todas las sucursales" no se cobra, ni se abre caja, ni se edita el catálogo: hay que elegir una. */
function ElegirSucursal({ accion }: { accion: string }) {
  const propias = getSesion()?.usuario.sucursales ?? []
  return (
    <div className="card p-4 text-center mx-auto" style={{ maxWidth: 520 }}>
      <Icono n="tienda" t={32} className="mx-auto mb-2 text-primary" />
      <h1 className="h5">Elige una sucursal</h1>
      <p className="text-secondary small">Estás viendo todas las sucursales juntas (solo para mirar). Para {accion}, elige en cuál.</p>
      <div className="d-flex flex-wrap justify-content-center gap-2">
        {propias.map((x) => (
          <button key={x.id} type="button" className="btn btn-primary" onClick={() => elegirSucursal(x.id)}>
            {x.nombre}
          </button>
        ))}
      </div>
    </div>
  )
}
