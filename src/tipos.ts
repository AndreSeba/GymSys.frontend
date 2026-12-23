// Espejo de los DTO de la API (PosGym.Application). Las fechas sin hora llegan como 'YYYY-MM-DD'.

export type EstadoMembresia = 'SinPlan' | 'AlDia' | 'PorVencer' | 'Vencido'
export type UnidadDuracion = 'Dias' | 'Meses' | 'SinDuracion'
export type MedioDePago = 'Efectivo' | 'Qr' | 'Tarjeta'
export type TipoDescuento = 'Porcentaje' | 'Monto'

export type Sucursal = { id: string; nombre: string; direccion: string | null; telefono: string | null; activa: boolean }

export type UsuarioSesion = {
  id: string
  nombre: string
  nombreUsuario: string
  email: string
  esSuperAdmin: boolean
  gimnasioId: string | null
  gimnasioNombre: string | null
  rolNombre: string | null
  permisos: string[]
  /** Las sucursales activas que puede usar (con el rol Administración, todas). La primera es la predeterminada. */
  sucursales: Sucursal[]
  /** Puede verlas todas juntas (modo "Todas las sucursales", solo lectura). */
  veTodasLasSucursales: boolean
}
export type Sesion = { token: string; expiraEn: string; usuario: UsuarioSesion }

export type Alumno = {
  id: string
  nombre: string
  ci: string | null
  telefono: string | null
  email: string | null
  razonSocial: string | null
  nit: string | null
  notas: string | null
  activo: boolean
  planActualNombre: string | null
  vigenteDesde: string | null
  vigenteHasta: string | null
  estado: EstadoMembresia
  diasRestantes: number | null
  esNuevo: boolean
  /** Una vigencia por disciplina (la "General" es la de los planes sin disciplina). La primera es la próxima en vencer. */
  membresias: Membresia[]
}
export type Membresia = {
  disciplinaId: string | null
  disciplina: string
  planId: string | null
  plan: string
  horarioId: string | null
  horario: string | null
  vigenteDesde: string
  vigenteHasta: string
  estado: EstadoMembresia
  diasRestantes: number
}
/** Importación desde Excel: hojas leídas como texto, filas ya ordenadas y el resultado (simulado o guardado). */
export type Planilla = { archivo: string; hojas: { nombre: string; filas: string[][] }[] }
export type FilaImportar = {
  fila: number
  nombre: string | null
  ci: string | null
  telefono: string | null
  email: string | null
  notas: string | null
  planId: string | null
  horarioId: string | null
  desde: string | null
  hasta: string | null
  error: string | null
}
export type ResultadoImportacion = {
  guardado: boolean
  nuevos: number
  existentes: number
  conVigencia: number
  errores: number
  filas: { fila: number; nombre: string; estado: 'nuevo' | 'existente' | 'error'; detalle: string }[]
}
export type GuardarAlumno = Pick<Alumno, 'nombre' | 'ci' | 'telefono' | 'email' | 'razonSocial' | 'nit' | 'notas'>
export type ResumenAlumno = { totalPagado: number; totalMembresias: number; totalProductos: number; pagos: number; alumnoDesde: string; ultimoPago: string | null; debe?: number }
export type CobroDetalle = {
  id: string
  numero: number
  fecha: string
  cajero: string
  lineas: TicketLinea[]
  subtotal: number
  descuento: number
  descuentoMotivo: string | null
  total: number
  pagos: Pago[]
  requiereFactura: boolean
  numeroFactura: string | null
  anulado: boolean
  motivoAnulacion: string | null
  sePuedeAnular: boolean
  sucursal?: string | null
  /** Cobro que quedó como deuda: saldo > 0 mientras no se pague. */
  esDeuda?: boolean
  saldo?: number
}
export type AlumnoFicha = { alumno: Alumno; resumen: ResumenAlumno; cobros: CobroDetalle[] }

/** Una clase semanal: día ISO (lunes = 1 … domingo = 7) y hora "H:mm". */
export type Clase = { dia: number; hora: string }
export type Horario = { id: string; texto: string; sesiones: Clase[] }
export type Plan = {
  id: string
  nombre: string
  descripcion: string | null
  precio: number
  duracionCantidad: number
  duracionUnidad: UnidadDuracion
  duracionTexto: string
  activo: boolean
  disciplinaId: string | null
  disciplinaNombre: string | null
  horarios: Horario[]
  imagen: string | null
  /** Taller o curso extra: se cobra una vez, con fecha propia y cupo opcional. */
  esTaller: boolean
  fechaInicio: string | null
  fechaFin: string | null
  detalleHorario: string | null
  cupo: number | null
  inscritos: number
}
export type GuardarPlan = Pick<Plan, 'nombre' | 'descripcion' | 'precio' | 'duracionCantidad' | 'duracionUnidad' | 'disciplinaId'> & {
  horarios: { id: string | null; sesiones: Clase[] }[]
  esTaller: boolean
  fechaInicio: string | null
  fechaFin: string | null
  detalleHorario: string | null
  cupo: number | null
}
export type Oferta = {
  id: string
  nombre: string
  descripcion: string | null
  tipo: 'Porcentaje' | 'Monto'
  valor: number
  desde: string | null
  hasta: string | null
  activa: boolean
  vigente: boolean
  planIds: string[]
}
export type GuardarOferta = Pick<Oferta, 'nombre' | 'descripcion' | 'tipo' | 'valor' | 'desde' | 'hasta' | 'planIds'>

export type Banner = { id: string; titulo: string; imagen: string; orden: number; activo: boolean }

export type PlanPublico = { nombre: string; descripcion: string | null; precio: number; duracionTexto: string; imagen: string | null; horarios: string[] }
export type PaginaPublica = {
  gimnasio: string
  logo: string | null
  colorMarca: string
  sucursal: string
  direccion: string | null
  telefono: string | null
  ofertas: { nombre: string; descripcion: string | null; descuento: string; hasta: string | null; planes: string[] }[]
  disciplinas: { nombre: string; descripcion: string | null; imagen: string | null; duracionClaseMinutos: number; planes: PlanPublico[] }[]
  otrosPlanes: PlanPublico[]
  banners: { titulo: string; imagen: string }[]
  talleres: {
    nombre: string
    descripcion: string | null
    precio: number
    imagen: string | null
    fechaInicio: string
    fechaFin: string | null
    detalleHorario: string | null
    cuposLibres: number | null
  }[]
}
export type Disciplina = {
  id: string
  nombre: string
  descripcion: string | null
  duracionClaseMinutos: number
  evitarChoques: boolean
  activa: boolean
  planes: number
  alumnosVigentes: number
  imagen: string | null
}
export type GuardarDisciplina = Pick<Disciplina, 'nombre' | 'descripcion' | 'duracionClaseMinutos' | 'evitarChoques'>
export type Producto = {
  id: string
  nombre: string
  categoria: string | null
  precio: number
  activo: boolean
  controlaStock: boolean
  stock: number
  agotado: boolean
  stockBajo: boolean
  imagen: string | null
}
export type GuardarProducto = Pick<Producto, 'nombre' | 'precio' | 'categoria' | 'controlaStock' | 'stock'>

export type TurnoCaja = {
  id: string
  abierto: boolean
  abiertoEn: string
  abiertoPor: string
  montoInicial: number
  cerradoEn: string | null
  cerradoPor: string | null
  totalEfectivo: number
  totalQr: number
  totalTarjeta: number
  total: number
  cantidadCobros: number
  totalGastos: number
  totalRetiros: number
  efectivoEsperado: number
  efectivoContado: number | null
  diferencia: number | null
  observacion: string | null
  /** Solo si el gimnasio tiene más de una sucursal. */
  sucursal?: string | null
}
export type TipoEgreso = 'Gasto' | 'Retiro'
export type Egreso = {
  id: string
  fecha: string
  tipo: TipoEgreso
  concepto: string
  monto: number
  usuario: string
  anulado: boolean
  anuladoPor: string | null
  sePuedeAnular: boolean
}
export type ReporteTurno = { gimnasio: string; turno: TurnoCaja; egresos: Egreso[] }

export type Pago = { medio: MedioDePago; monto: number }
export type NuevoCobro = {
  alumnoId: string | null
  lineas: { planId?: string; horarioId?: string | null; productoId?: string; cantidad: number; clases?: number; precioPorClase?: number; montoLibre?: number; vigenteHasta?: string; vigenteDesde?: string; nota?: string; deudaId?: string }[]
  descuento: { tipo: TipoDescuento; valor: number; motivo: string | null } | null
  /** Oferta vigente: el servidor calcula el descuento (solo sobre los planes a los que aplica). */
  ofertaId?: string | null
  pagos: Pago[]
  factura: { razonSocial: string | null; nit: string | null } | null
  /** Activa los planes sin cobrar: queda como deuda y no entra plata a la caja. */
  dejarDeuda?: boolean
  /** Cuándo dijo que va a pagar (obligatorio al dejar deuda). */
  pagaraEl?: string | null
}
export type TicketLinea = { descripcion: string; cantidad: number; precioUnitario: number; subtotal: number; vigenciaDesde: string | null; vigenciaHasta: string | null; horario: string | null }
export type Ticket = {
  id: string
  numero: number
  fecha: string
  cajero: string
  alumno: string | null
  lineas: TicketLinea[]
  subtotal: number
  descuento: number
  descuentoMotivo: string | null
  total: number
  pagos: Pago[]
  requiereFactura: boolean
  facturaRazonSocial: string | null
  facturaNit: string | null
  numeroFactura: string | null
  gimnasio: {
    nombre: string
    nit: string | null
    direccion: string | null
    telefono: string | null
    encabezadoTicket: string | null
    pieTicket: string | null
    anchoMm: number
    mostrarVigencia: boolean
    /** Solo si el gimnasio tiene más de una sucursal. */
    sucursal?: string | null
  }
  anulado: boolean
  motivoAnulacion: string | null
  anuladoPor: string | null
  sePuedeAnular: boolean
  alumnoTelefono?: string | null
  esDeuda?: boolean
  saldo?: number
  pagaraEl?: string | null
}
export type CobroResumen = { id: string; numero: number; fecha: string; alumno: string | null; detalle: string; total: number; medios: string; cajero: string; requiereFactura: boolean; numeroFactura: string | null; anulado: boolean; sePuedeAnular: boolean; sucursal?: string | null; esDeuda?: boolean; saldo?: number }
export type Deuda = { cobroId: string; numero: number; fecha: string; alumnoId: string; alumno: string; telefono: string | null; detalle: string; monto: number; dias: number; cajero: string; sucursal: string | null; pagaraEl: string | null }
/** Aviso de la campanita: 'vencio' = se le acabó el plan; 'cobrar' = hoy (o antes) dijo que pagaba su deuda. */
export type Notificacion = { id: string; tipo: 'vencio' | 'cobrar'; titulo: string; detalle: string; fecha: string; alumnoId: string; alumno: string; telefono: string | null; monto: number | null; cobroId: string | null }
export type PendienteFactura = { id: string; numero: number; fecha: string; alumno: string | null; razonSocial: string; nit: string; detalle: string; total: number }

export type Ingresos = { efectivo: number; qr: number; tarjeta: number; total: number; cobros: number }
export type Inicio = {
  hoy: string
  ingresosHoy: Ingresos
  ingresosMes: Ingresos
  alumnosActivos: number
  alDia: number
  porVencer: number
  vencidos: number
  sinPlan: number
  pendientesFactura: number
  cajaAbierta: boolean
  proximosAVencer: Alumno[]
  vencidosRecientes: Alumno[]
  productosPorAgotarse: { id: string; nombre: string; stock: number; sucursal?: string | null }[]
  deudas?: number
  montoDeudas?: number
}

export type DatosGimnasio = { nombre: string; nit: string | null; direccion: string | null; telefono: string | null; pieTicket: string | null }
export type Usuario = { id: string; nombre: string; nombreUsuario: string; email: string; rolId: string | null; rolNombre: string | null; activo: boolean; sucursales: string[] }
export type RolGimnasio = { id: string; nombre: string; descripcion: string | null; esSistema: boolean; permisos: string[]; usuarios: number }
export type PermisoInfo = { codigo: string; grupo: string; nombre: string; descripcion: string }

export type Tema = 'Automatico' | 'Claro' | 'Oscuro'
export type Apariencia = { logo: string | null; colorMarca: string; tema: Tema }
export type DatosNegocio = { nombre: string; nit: string | null; direccion: string | null; telefono: string | null }
export type Comprobante = { encabezado: string | null; pie: string | null; anchoMm: number; mostrarVigencia: boolean }
export type AjustesNegocio = { datos: DatosNegocio; apariencia: Apariencia; comprobante: Comprobante }

export type TotalesVentas = { efectivo: number; qr: number; tarjeta: number; total: number; cobros: number; anulados: number; descuentos: number; porCobrar?: number; deudas?: number }
export type HistorialVentas = { desde: string; hasta: string; totales: TotalesVentas; cobros: CobroResumen[] }
export type GimnasioResumen = { id: string; nombre: string; activo: boolean; creadoEn: string; alumnos: number; usuarios: number; ultimoCobro: string | null }
