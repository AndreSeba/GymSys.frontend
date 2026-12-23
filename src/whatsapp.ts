import { getSesion } from './api'
import { bs, enlaceWhatsApp, fecha, fechaHora, NOMBRE_MEDIO, textoVencimiento } from './formato'
import type { Alumno, EstadoMembresia, Membresia, Ticket } from './tipos'

/* Plantillas de WhatsApp configurables por el usuario (se guardan por gimnasio en el navegador).
   Soportan variables entre llaves: {nombre}, {nombreCompleto}, {gimnasio}, {plan}, {disciplina}, {horario}, {vencimiento}, {inicio}, {dias}. */

export type PlantillaExtra = {
  id: string
  titulo: string
  texto: string
}

export type ConfigWhatsApp = {
  porVencer: string
  vencido: string
  alDia: string
  sinPlan: string
  comprobanteSaludo: string
  comprobanteMostrarDetalle: boolean
  comprobanteMostrarPagos: boolean
  comprobanteMostrarPie: boolean
  extras: PlantillaExtra[]
}

export const WHATSAPP_PREDETERMINADO: ConfigWhatsApp = {
  porVencer: 'Hola {nombre}, te escribimos de {gimnasio}. Tu plan {plan} vence el {vencimiento} ({dias}). ¡Renueva y sigue entrenando!',
  vencido: 'Hola {nombre}, te escribimos de {gimnasio}. Tu plan {plan} venció el {vencimiento}. ¡Te esperamos para renovar!',
  alDia: 'Hola {nombre}, te escribimos de {gimnasio}. Tu plan {plan} está al día hasta el {vencimiento}.',
  sinPlan: 'Hola {nombre}, te escribimos de {gimnasio}. ¡Te esperamos para empezar a entrenar!',
  comprobanteSaludo: 'Hola {nombre}, te enviamos tu comprobante de *{gimnasio}*:',
  comprobanteMostrarDetalle: true,
  comprobanteMostrarPagos: true,
  comprobanteMostrarPie: true,
  extras: [
    {
      id: 'bienvenida',
      titulo: 'Bienvenida',
      texto: '¡Hola {nombre}! Bienvenida/o a {gimnasio}. Tu plan {plan} ({horario}) está vigente hasta el {vencimiento}. ¡Te esperamos!',
    },
    {
      id: 'recordatorio-clase',
      titulo: 'Recordatorio de horario',
      texto: 'Hola {nombre}, te escribimos de {gimnasio} para recordarte tu horario de {disciplina}: {horario}.',
    },
  ],
}

export const VARIABLES_WHATSAPP: { codigo: string; descripcion: string }[] = [
  { codigo: '{nombre}', descripcion: 'Primer nombre (ej. Ana)' },
  { codigo: '{nombreCompleto}', descripcion: 'Nombre y apellido' },
  { codigo: '{gimnasio}', descripcion: 'Nombre del gimnasio' },
  { codigo: '{plan}', descripcion: 'Nombre del plan' },
  { codigo: '{disciplina}', descripcion: 'Disciplina del plan' },
  { codigo: '{horario}', descripcion: 'Horario de clases' },
  { codigo: '{vencimiento}', descripcion: 'Fecha de vencimiento' },
  { codigo: '{inicio}', descripcion: 'Fecha de inicio' },
  { codigo: '{dias}', descripcion: 'Días restantes o vencidos' },
]

function claveStorage(): string {
  const gimId = getSesion()?.usuario.gimnasioId
  return gimId ? `posgym-whatsapp-${gimId}` : 'posgym-whatsapp'
}

let actual: ConfigWhatsApp = leerConfigWhatsApp()
let claveActual = claveStorage()
const oyentes = new Set<() => void>()

export function leerConfigWhatsApp(): ConfigWhatsApp {
  try {
    const guardado = JSON.parse(localStorage.getItem(claveStorage()) ?? 'null') as Partial<ConfigWhatsApp> | null
    if (!guardado) return WHATSAPP_PREDETERMINADO
    return {
      ...WHATSAPP_PREDETERMINADO,
      ...guardado,
      extras: Array.isArray(guardado.extras) ? guardado.extras : WHATSAPP_PREDETERMINADO.extras,
    }
  } catch {
    return WHATSAPP_PREDETERMINADO
  }
}

export function getConfigWhatsApp(): ConfigWhatsApp {
  const c = claveStorage()
  if (c !== claveActual) {
    claveActual = c
    actual = leerConfigWhatsApp()
  }
  return actual
}

export function setConfigWhatsApp(nueva: ConfigWhatsApp) {
  claveActual = claveStorage()
  actual = nueva
  try {
    localStorage.setItem(claveActual, JSON.stringify(nueva))
  } catch {
    /* almacenamiento bloqueado */
  }
  oyentes.forEach((f) => f())
}

export function suscribirConfigWhatsApp(f: () => void) {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

/** Devuelve la plantilla que corresponde al estado del alumno. */
export function plantillaPorEstado(estado: EstadoMembresia, config = getConfigWhatsApp()): string {
  switch (estado) {
    case 'PorVencer':
      return config.porVencer
    case 'Vencido':
      return config.vencido
    case 'AlDia':
      return config.alDia
    case 'SinPlan':
      return config.sinPlan
  }
}

/** Reemplaza las variables {nombre}, {plan}, {vencimiento}, etc. con los datos reales del alumno y su membresía. */
export function aplicarPlantillaAlumno(
  plantilla: string,
  alumno: Pick<Alumno, 'nombre' | 'planActualNombre' | 'vigenteDesde' | 'vigenteHasta' | 'estado' | 'diasRestantes' | 'membresias'>,
  gimnasio = getSesion()?.usuario.gimnasioNombre ?? 'el gimnasio',
  membresiaElegida?: Membresia | null,
): string {
  const m = membresiaElegida ?? alumno.membresias[0] ?? null
  const estado = m?.estado ?? alumno.estado
  const diasNum = m?.diasRestantes ?? alumno.diasRestantes
  const hasta = m?.vigenteHasta ?? alumno.vigenteHasta
  const desde = m?.vigenteDesde ?? alumno.vigenteDesde
  const textoDias =
    estado === 'SinPlan' || diasNum === null
      ? 'sin membresía'
      : diasNum < 0
        ? `venció hace ${-diasNum} ${-diasNum === 1 ? 'día' : 'días'}`
        : diasNum === 0
          ? 'vence hoy'
          : `quedan ${diasNum} ${diasNum === 1 ? 'día' : 'días'}`

  const valores: Record<string, string> = {
    '{nombre}': alumno.nombre.split(' ')[0] ?? alumno.nombre,
    '{nombreCompleto}': alumno.nombre,
    '{gimnasio}': gimnasio,
    '{plan}': m?.plan ?? alumno.planActualNombre ?? 'sin plan',
    '{disciplina}': m?.disciplina ?? alumno.planActualNombre ?? 'General',
    '{horario}': m?.horario ?? 'horario libre',
    '{vencimiento}': hasta ? fecha(hasta) : '—',
    '{inicio}': desde ? fecha(desde) : '—',
    '{dias}': textoDias,
  }

  let resultado = plantilla
  for (const [clave, valor] of Object.entries(valores)) {
    resultado = resultado.split(clave).join(valor)
  }
  return resultado.replace(/\s+/g, ' ').trim()
}

/** Mensaje predeterminado según el estado actual del alumno. */
export function mensajeWhatsAppAlumno(alumno: Alumno, gimnasio = getSesion()?.usuario.gimnasioNombre ?? ''): string {
  const config = getConfigWhatsApp()
  const m = alumno.membresias[0] ?? null
  const estado = m?.estado ?? alumno.estado
  return aplicarPlantillaAlumno(plantillaPorEstado(estado, config), alumno, gimnasio, m)
}

/** Enlace directo de WhatsApp para el alumno usando la plantilla configurada para su estado. */
export function enlaceWhatsAppAlumno(alumno: Alumno, gimnasio = getSesion()?.usuario.gimnasioNombre ?? ''): string | null {
  return enlaceWhatsApp(alumno.telefono, mensajeWhatsAppAlumno(alumno, gimnasio))
}

/** Arma el texto del comprobante (ticket) respetando la configuración de WhatsApp del gimnasio. */
export function textoTicketWhatsApp(t: Ticket, config = getConfigWhatsApp()): string {
  const primerNombre = (t.alumno ?? '').split(' ')[0] || 'cliente'
  const saludo = config.comprobanteSaludo
    .split('{nombre}')
    .join(primerNombre)
    .split('{nombreCompleto}')
    .join(t.alumno ?? 'cliente')
    .split('{gimnasio}')
    .join(t.gimnasio.nombre)
    .split('{numero}')
    .join(String(t.numero))
    .split('{total}')
    .join(bs(t.total))
    .trim()

  const lineas: (string | null)[] = [
    saludo || `*${t.gimnasio.nombre}*`,
    `Nota de venta N° ${t.numero}${t.anulado ? ' *(ANULADO)*' : ''}`,
    `Fecha: ${fechaHora(t.fecha)}`,
    t.alumno ? `Alumno/a: ${t.alumno}` : null,
  ]

  if (config.comprobanteMostrarDetalle) {
    lineas.push(
      '',
      ...t.lineas.flatMap((l) => [
        `• ${l.cantidad > 1 ? `${l.cantidad} × ` : ''}${l.descripcion}: *${bs(l.subtotal)}*`,
        l.horario ? `  Horario: ${l.horario}` : null,
        l.vigenciaDesde && t.gimnasio.mostrarVigencia ? `  Vigencia: ${fecha(l.vigenciaDesde)} al ${fecha(l.vigenciaHasta)}` : null,
      ]),
    )
  }

  lineas.push(
    '',
    t.descuento > 0 ? `Subtotal: ${bs(t.subtotal)}` : null,
    t.descuento > 0 ? `Descuento${t.descuentoMotivo ? ` (${t.descuentoMotivo})` : ''}: -${bs(t.descuento)}` : null,
    `*TOTAL: ${bs(t.total)}*`,
  )

  if (config.comprobanteMostrarPagos && t.pagos.length > 0) {
    lineas.push(`Pago: ${t.pagos.map((p) => `${NOMBRE_MEDIO[p.medio]} ${bs(p.monto)}`).join(' + ')}`)
  }

  if (t.esDeuda) lineas.push((t.saldo ?? 0) > 0 ? `*Queda debiendo: ${bs(t.saldo!)}*${t.pagaraEl ? ` · paga el ${fecha(t.pagaraEl)}` : ''}` : 'Deuda pagada')

  if (t.requiereFactura) {
    lineas.push(`Factura: ${t.facturaRazonSocial} · NIT/CI ${t.facturaNit}${t.numeroFactura ? ` (N° ${t.numeroFactura})` : ''}`)
  }

  if (config.comprobanteMostrarPie && t.gimnasio.pieTicket) {
    lineas.push(`\n${t.gimnasio.pieTicket}`)
  }

  // Referencia para evitar warning de importación no usada si se extiende
  void textoVencimiento
  return lineas.filter((x): x is string => x !== null).join('\n')
}
