import type { EstadoMembresia, MedioDePago } from './tipos'

const moneda = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Bs 1.234,50 */
export const bs = (n: number) => `Bs ${moneda.format(n)}`

/** Redondeo a centavos (evita 0.1 + 0.2). */
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** Lee un número escrito por una persona: acepta coma o punto decimal. */
export function numero(texto: string): number {
  const n = Number(texto.replace(',', '.').trim())
  return Number.isFinite(n) ? n : NaN
}

/** Limpia un texto opcional: devuelve null si queda vacío. */
export const limpio = (s: string | null | undefined): string | null => (s?.trim() ? s.trim() : null)

/** Primeras dos iniciales de un nombre (para el avatar). */
export const iniciales = (nombre: string): string =>
  nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')

const ZONA = 'America/La_Paz'

/** 'YYYY-MM-DD' → 27/11/2026 (sin conversiones de zona: es una fecha, no un instante). */
export function fecha(iso: string | null | undefined): string {
  if (!iso) return '—'
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

/** Instante → 27/11/2026 14:05 en hora de Bolivia. */
export function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-BO', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}

/** Instante → 27/11/2026 (el día en hora de Bolivia). */
export function fechaDia(iso: string): string {
  return new Date(iso).toLocaleDateString('es-BO', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-BO', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false })
}

/** Hoy en Bolivia como 'YYYY-MM-DD'. */
export function hoyIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date())
}

export function sumarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  const f = new Date(Date.UTC(a, m - 1, d + dias))
  return f.toISOString().slice(0, 10)
}

export function sumarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  const ultimoDia = new Date(Date.UTC(a, m - 1 + meses + 1, 0)).getUTCDate()
  const f = new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimoDia)))
  return f.toISOString().slice(0, 10)
}

export const NOMBRE_MEDIO: Record<MedioDePago, string> = { Efectivo: 'Efectivo', Qr: 'QR', Tarjeta: 'Tarjeta' }

export const ESTADO: Record<EstadoMembresia, { texto: string; clase: string }> = {
  AlDia: { texto: 'Al día', clase: 'text-bg-success' },
  PorVencer: { texto: 'Por vencer', clase: 'text-bg-warning' },
  Vencido: { texto: 'Vencido', clase: 'text-bg-danger' },
  SinPlan: { texto: 'Sin plan', clase: 'text-bg-secondary' },
}

export function textoVencimiento(estado: EstadoMembresia, dias: number | null, hasta: string | null): string {
  if (estado === 'SinPlan' || dias === null) return 'Sin membresía'
  if (dias < 0) return `Venció hace ${-dias} ${-dias === 1 ? 'día' : 'días'} (${fecha(hasta)})`
  if (dias === 0) return 'Vence hoy'
  return `Vence en ${dias} ${dias === 1 ? 'día' : 'días'} (${fecha(hasta)})`
}

/** Enlace de WhatsApp para Bolivia (+591) con un mensaje listo. */
export function enlaceWhatsApp(telefono: string | null, mensaje: string): string | null {
  const digitos = (telefono ?? '').replace(/\D/g, '')
  if (digitos.length < 7) return null
  const numeroCompleto = digitos.length === 8 ? `591${digitos}` : digitos
  return `https://wa.me/${numeroCompleto}?text=${encodeURIComponent(mensaje)}`
}

/** Descarga una tabla como archivo .csv listo para abrir en Excel en español (UTF-8 con BOM y separado por punto y coma). */
export function exportarCsv(nombreArchivo: string, encabezados: string[], filas: (string | number | null | undefined)[][]) {
  const celda = (v: string | number | null | undefined) => {
    const t = v === null || v === undefined ? '' : String(v)
    return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const lineas = [encabezados.map(celda).join(';'), ...filas.map((f) => f.map(celda).join(';'))].join('\r\n')
  const blob = new Blob(['\uFEFF', lineas], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivo.endsWith('.csv') ? nombreArchivo : `${nombreArchivo}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
