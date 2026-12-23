import type {
  AjustesNegocio, Alumno, AlumnoFicha, Apariencia, Egreso, FilaImportar, Planilla, ResultadoImportacion, TipoEgreso, CobroResumen, Comprobante, DatosNegocio, Disciplina, EstadoMembresia, GuardarDisciplina, GimnasioResumen, GuardarAlumno, GuardarPlan,
  Banner, Deuda, GuardarOferta, Notificacion, GuardarProducto, HistorialVentas, Oferta, PaginaPublica, Inicio, MedioDePago, NuevoCobro, PendienteFactura, PermisoInfo, Plan, Producto, ReporteTurno, RolGimnasio, Sesion, Ticket,
  Sucursal, TurnoCaja, Usuario, UsuarioSesion,
} from './tipos'

// En producción la API está en otro dominio (VITE_API_URL). En desarrollo queda vacío y Vite redirige /api.
const URL_API = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '')

const CLAVE = 'posgym-sesion'

/* ------------------------------ sesión (queda guardada en el dispositivo) ------------------------------ */
let sesion: Sesion | null = leer()
const oyentes = new Set<() => void>()

function leer(): Sesion | null {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Sesion | null
    if (s && new Date(s.expiraEn).getTime() > Date.now()) return s
  } catch {
    /* sesión dañada o almacenamiento bloqueado */
  }
  return null
}

export const getSesion = () => sesion

/* ------------------------------ sucursal en la que se trabaja ------------------------------ */
const CLAVE_SUCURSAL = 'posgym-sucursal'
/** Valor especial: ver todas las sucursales juntas (solo lectura, solo Administración). */
export const TODAS = 'todas'
let sucursalElegida: string | null = (() => {
  try {
    return localStorage.getItem(CLAVE_SUCURSAL)
  } catch {
    return null
  }
})()

/** La sucursal activa: la elegida si sigue siendo una de las del usuario (o "todas" si puede); si no, la primera. */
export function sucursalActiva(): string | null {
  const u = sesion?.usuario
  const propias = u?.sucursales ?? []
  if (!u || u.esSuperAdmin || propias.length === 0) return null
  if (sucursalElegida === TODAS && u.veTodasLasSucursales && propias.length > 1) return TODAS
  return propias.find((s) => s.id === sucursalElegida)?.id ?? propias[0]!.id
}
export const enModoTodas = () => sucursalActiva() === TODAS
export const variasSucursales = () => (sesion?.usuario.sucursales?.length ?? 0) > 1
export const nombreSucursalActiva = () => sesion?.usuario.sucursales?.find((s) => s.id === sucursalActiva())?.nombre ?? null

export function elegirSucursal(id: string) {
  sucursalElegida = id
  try {
    localStorage.setItem(CLAVE_SUCURSAL, id)
  } catch {
    /* modo privado: dura lo que la pestaña */
  }
  oyentes.forEach((f) => f())
}

export function setSesion(s: Sesion | null) {
  sesion = s
  try {
    if (s) localStorage.setItem(CLAVE, JSON.stringify(s))
    else localStorage.removeItem(CLAVE)
  } catch {
    /* modo privado: la sesión dura lo que la pestaña */
  }
  oyentes.forEach((f) => f())
}

export function suscribirSesion(f: () => void) {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

/** ¿El usuario tiene alguno de estos permisos? (La API los vuelve a controlar: esto es solo para mostrar u ocultar.) */
export function puede(...permisos: string[]): boolean {
  return !!sesion && permisos.some((p) => sesion!.usuario.permisos.includes(p))
}

/** Trae los datos y permisos vigentes del usuario (por si le cambiaron el rol desde que entró). */
export async function refrescarSesion() {
  if (!sesion) return
  try {
    const usuario = await api.yo()
    if (sesion) setSesion({ ...sesion, usuario })
  } catch {
    /* si la sesión ya no vale, pedir() ya la cerró */
  }
}

/* ------------------------------ HTTP ------------------------------ */
export class ApiError extends Error {
  status: number
  constructor(status: number, mensaje: string) {
    super(mensaje)
    this.status = status
  }
}

export const mensajeError = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error')

async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(URL_API + '/api' + ruta, {
      method: metodo,
      headers: {
        // Con FormData (subir un archivo) el navegador pone el Content-Type con su separador.
        ...(cuerpo !== undefined && !(cuerpo instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(sesion ? { Authorization: `Bearer ${sesion.token}` } : {}),
        ...(sucursalActiva() ? { 'X-Sucursal': sucursalActiva()! } : {}),
      },
      body: cuerpo instanceof FormData ? cuerpo : cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Sin conexión con el servidor. Revisa tu internet.')
  }

  if (r.status === 401 && sesion && ruta !== '/auth/login') {
    // Token vencido, usuario desactivado o gimnasio suspendido: vuelve al login.
    setSesion(null)
    throw new ApiError(401, 'Tu sesión terminó. Vuelve a entrar.')
  }
  if (!r.ok) {
    let mensaje = r.status === 403 ? 'No tienes permiso para esto.' : 'Ocurrió un error'
    try {
      const p = (await r.json()) as { detail?: string; title?: string }
      mensaje = p.detail ?? p.title ?? mensaje
    } catch {
      /* respuesta sin cuerpo */
    }
    // Le quitaron o desactivaron la sucursal en la que estaba: se vuelven a leer sus sucursales y pasa a otra.
    if (r.status === 403 && /sucursal/i.test(mensaje)) void refrescarSesion()
    throw new ApiError(r.status, mensaje)
  }
  if (r.status === 204) return undefined as T
  return (await r.json()) as T
}

const qs = (p: Record<string, string | number | boolean | null | undefined>) => {
  const s = new URLSearchParams()
  Object.entries(p).forEach(([k, v]) => v !== null && v !== undefined && v !== '' && v !== false && s.set(k, String(v)))
  const t = s.toString()
  return t ? `?${t}` : ''
}

/* ------------------------------ endpoints ------------------------------ */
export const api = {
  login: (usuario: string, contrasena: string) => pedir<Sesion>('POST', '/auth/login', { usuario, contrasena }),
  yo: () => pedir<UsuarioSesion>('GET', '/auth/yo'),

  inicio: () => pedir<Inicio>('GET', '/inicio'),

  alumnos: (q?: string, estado?: EstadoMembresia | null, inactivos = false) => pedir<Alumno[]>('GET', '/alumnos' + qs({ q, estado, inactivos })),
  alumno: (id: string) => pedir<AlumnoFicha>('GET', `/alumnos/${id}`),
  eliminarAlumno: (id: string) => pedir<void>('DELETE', `/alumnos/${id}`),
  crearAlumno: (a: GuardarAlumno) => pedir<Alumno>('POST', '/alumnos', a),
  actualizarAlumno: (id: string, a: GuardarAlumno) => pedir<Alumno>('PUT', `/alumnos/${id}`, a),
  estadoAlumno: (id: string, activo: boolean) => pedir<Alumno>('PUT', `/alumnos/${id}/estado`, { activo }),
  dejarDisciplina: (id: string, disciplinaId: string | null) => pedir<Alumno>('PUT', `/alumnos/${id}/dejar-disciplina`, { disciplinaId }),
  leerPlanilla: (archivo: File) => {
    const datos = new FormData()
    datos.append('archivo', archivo)
    return pedir<Planilla>('POST', '/importacion/archivo', datos)
  },
  importarAlumnos: (filas: FilaImportar[], confirmar: boolean) => pedir<ResultadoImportacion>('POST', '/importacion/alumnos', { filas, confirmar }),

  planes: (inactivos = false) => pedir<Plan[]>('GET', '/planes' + qs({ inactivos })),
  crearPlan: (p: GuardarPlan) => pedir<Plan>('POST', '/planes', p),
  actualizarPlan: (id: string, p: GuardarPlan) => pedir<Plan>('PUT', `/planes/${id}`, p),
  estadoPlan: (id: string, activo: boolean) => pedir<Plan>('PUT', `/planes/${id}/estado`, { activo }),
  eliminarPlan: (id: string) => pedir<void>('DELETE', `/planes/${id}`),
  imagenPlan: (id: string, dataUrl: string | null) => pedir<Plan>('PUT', `/planes/${id}/imagen`, { dataUrl }),
  imagenDisciplina: (id: string, dataUrl: string | null) => pedir<Disciplina>('PUT', `/disciplinas/${id}/imagen`, { dataUrl }),

  ofertas: (soloVigentes = false) => pedir<Oferta[]>('GET', '/ofertas' + qs({ soloVigentes })),
  crearOferta: (o: GuardarOferta) => pedir<Oferta>('POST', '/ofertas', o),
  actualizarOferta: (id: string, o: GuardarOferta) => pedir<Oferta>('PUT', `/ofertas/${id}`, o),
  estadoOferta: (id: string, activo: boolean) => pedir<Oferta>('PUT', `/ofertas/${id}/estado`, { activo }),
  eliminarOferta: (id: string) => pedir<void>('DELETE', `/ofertas/${id}`),
  banners: () => pedir<Banner[]>('GET', '/banners'),
  crearBanner: (b: { titulo: string; imagen: string }) => pedir<Banner>('POST', '/banners', b),
  actualizarBanner: (id: string, b: { titulo: string; imagen: string | null }) => pedir<Banner>('PUT', `/banners/${id}`, b),
  estadoBanner: (id: string, activo: boolean) => pedir<Banner>('PUT', `/banners/${id}/estado`, { activo }),
  ordenarBanners: (ids: string[]) => pedir<void>('PUT', '/banners/orden', { ids }),
  eliminarBanner: (id: string) => pedir<void>('DELETE', `/banners/${id}`),
  /** La página que ve el público al escanear el QR: no necesita sesión. */
  paginaPublica: (sucursalId: string) => pedir<PaginaPublica>('GET', `/publico/${sucursalId}`),

  disciplinas: (inactivas = false) => pedir<Disciplina[]>('GET', '/disciplinas' + qs({ inactivas })),
  crearDisciplina: (d: GuardarDisciplina) => pedir<Disciplina>('POST', '/disciplinas', d),
  actualizarDisciplina: (id: string, d: GuardarDisciplina) => pedir<Disciplina>('PUT', `/disciplinas/${id}`, d),
  estadoDisciplina: (id: string, activo: boolean) => pedir<Disciplina>('PUT', `/disciplinas/${id}/estado`, { activo }),
  eliminarDisciplina: (id: string) => pedir<void>('DELETE', `/disciplinas/${id}`),

  productos: (inactivos = false) => pedir<Producto[]>('GET', '/productos' + qs({ inactivos })),
  crearProducto: (p: GuardarProducto) => pedir<Producto>('POST', '/productos', p),
  actualizarProducto: (id: string, p: GuardarProducto) => pedir<Producto>('PUT', `/productos/${id}`, p),
  estadoProducto: (id: string, activo: boolean) => pedir<Producto>('PUT', `/productos/${id}/estado`, { activo }),
  imagenProducto: (id: string, dataUrl: string | null) => pedir<Producto>('PUT', `/productos/${id}/imagen`, { dataUrl }),
  reponerProducto: (id: string, cantidad: number) => pedir<Producto>('POST', `/productos/${id}/reponer`, { cantidad }),
  eliminarProducto: (id: string) => pedir<void>('DELETE', `/productos/${id}`),

  cajaActual: () => pedir<TurnoCaja | undefined>('GET', '/caja/actual'),
  abrirCaja: (montoInicial: number) => pedir<TurnoCaja>('POST', '/caja/abrir', { montoInicial }),
  cerrarCaja: (efectivoContado: number, observacion: string | null) => pedir<TurnoCaja>('POST', '/caja/cerrar', { efectivoContado, observacion }),
  historialCaja: () => pedir<TurnoCaja[]>('GET', '/caja/historial?cantidad=100'),
  historialVentas: (f: { desde?: string; hasta?: string; medio?: MedioDePago | null; estado?: string; q?: string }) =>
    pedir<HistorialVentas>('GET', '/cobros/historial' + qs(f)),
  reporteCaja: (id: string) => pedir<ReporteTurno>('GET', `/caja/${id}/reporte`),
  egresosCaja: () => pedir<Egreso[]>('GET', '/caja/egresos'),
  registrarEgreso: (e: { tipo: TipoEgreso; concepto: string; monto: number }) => pedir<Egreso>('POST', '/caja/egresos', e),
  anularEgreso: (id: string) => pedir<Egreso>('PUT', `/caja/egresos/${id}/anular`),

  cobrar: (c: NuevoCobro) => pedir<Ticket>('POST', '/cobros', c),
  ticket: (id: string) => pedir<Ticket>('GET', `/cobros/${id}/ticket`),
  cobrosDelDia: (dia?: string) => pedir<CobroResumen[]>('GET', '/cobros' + qs({ dia })),
  deudas: (alumnoId?: string) => pedir<Deuda[]>('GET', '/cobros/deudas' + qs({ alumnoId })),
  fijarFechaPago: (id: string, fecha: string) => pedir<void>('PUT', `/cobros/${id}/pagara-el`, { fecha }),
  borrarDeuda: (id: string, motivo: string) => pedir<Ticket>('PUT', `/cobros/${id}/borrar-deuda`, { motivo }),
  notificaciones: () => pedir<Notificacion[]>('GET', '/notificaciones'),
  pendientesFactura: () => pedir<PendienteFactura[]>('GET', '/cobros/pendientes-factura'),
  registrarFactura: (id: string, numeroFactura: string) => pedir<void>('PUT', `/cobros/${id}/factura`, { numeroFactura }),
  anularCobro: (id: string, motivo: string) => pedir<Ticket>('PUT', `/cobros/${id}/anular`, { motivo }),

  apariencia: () => pedir<Apariencia>('GET', '/negocio/apariencia'),
  ajustesNegocio: () => pedir<AjustesNegocio>('GET', '/negocio'),
  guardarDatosNegocio: (d: DatosNegocio) => pedir<AjustesNegocio>('PUT', '/negocio/datos', d),
  guardarApariencia: (a: Apariencia) => pedir<AjustesNegocio>('PUT', '/negocio/apariencia', a),
  guardarComprobante: (c: Comprobante) => pedir<AjustesNegocio>('PUT', '/negocio/comprobante', c),

  usuarios: () => pedir<Usuario[]>('GET', '/usuarios'),
  crearUsuario: (u: { nombre: string; nombreUsuario: string; email: string; contrasena: string; rolId: string; sucursales: string[] }) => pedir<Usuario>('POST', '/usuarios', u),
  actualizarUsuario: (id: string, u: { nombre: string; nombreUsuario: string; email: string; rolId: string; activo: boolean; nuevaContrasena: string | null; sucursales: string[] }) =>
    pedir<Usuario>('PUT', `/usuarios/${id}`, u),

  sucursales: () => pedir<Sucursal[]>('GET', '/sucursales'),
  crearSucursal: (s: { nombre: string; direccion: string | null; telefono: string | null; copiarCatalogoDe: string | null }) => pedir<Sucursal>('POST', '/sucursales', s),
  actualizarSucursal: (id: string, s: { nombre: string; direccion: string | null; telefono: string | null }) => pedir<Sucursal>('PUT', `/sucursales/${id}`, s),
  estadoSucursal: (id: string, activo: boolean) => pedir<Sucursal>('PUT', `/sucursales/${id}/estado`, { activo }),
  eliminarUsuario: (id: string) => pedir<void>('DELETE', `/usuarios/${id}`),

  permisos: () => pedir<PermisoInfo[]>('GET', '/roles/permisos'),
  roles: () => pedir<RolGimnasio[]>('GET', '/roles'),
  crearRol: (r: { nombre: string; descripcion: string | null; permisos: string[] }) => pedir<RolGimnasio>('POST', '/roles', r),
  actualizarRol: (id: string, r: { nombre: string; descripcion: string | null; permisos: string[] }) => pedir<RolGimnasio>('PUT', `/roles/${id}`, r),
  eliminarRol: (id: string) => pedir<void>('DELETE', `/roles/${id}`),

  gimnasios: () => pedir<GimnasioResumen[]>('GET', '/plataforma/gimnasios'),
  altaGimnasio: (g: { nombre: string; adminNombre: string; adminNombreUsuario: string; adminEmail: string; adminContrasena: string }) =>
    pedir<GimnasioResumen>('POST', '/plataforma/gimnasios', g),
  estadoGimnasio: (id: string, activo: boolean) => pedir<void>('PUT', `/plataforma/gimnasios/${id}/estado`, { activo }),
}
