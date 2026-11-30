import type { Clase } from './tipos'

/** Días de la semana del gimnasio, lunes primero (día ISO = índice + 1). */
export const DIAS = [
  { corto: 'L', abrev: 'Lun', largo: 'Lunes' },
  { corto: 'M', abrev: 'Mar', largo: 'Martes' },
  { corto: 'X', abrev: 'Mié', largo: 'Miércoles' },
  { corto: 'J', abrev: 'Jue', largo: 'Jueves' },
  { corto: 'V', abrev: 'Vie', largo: 'Viernes' },
  { corto: 'S', abrev: 'Sáb', largo: 'Sábado' },
  { corto: 'D', abrev: 'Dom', largo: 'Domingo' },
] as const

/** "7:00" o "07:00" -> minutos desde medianoche (para ordenar). */
export const minutos = (hora: string) => {
  const [h, m] = hora.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

/** "07:00" -> "7:00" (como lo devuelve la API). */
export const horaCorta = (hora: string) => {
  const [h, m] = hora.split(':')
  return `${Number(h)}:${m}`
}

/** "7:00" -> "07:00" (lo que espera un <input type="time">). */
export const horaInput = (hora: string) => hora.padStart(5, '0')

const unirDias = (dias: string[]) => (dias.length <= 1 ? (dias[0] ?? '') : `${dias.slice(0, -1).join(', ')} y ${dias[dias.length - 1]}`)

/** Mismo texto que arma el servidor (Horario.Texto): "Lun, Mié y Vie 7:00 · Sáb 9:00". Solo para vista previa. */
export function textoHorario(clases: Clase[]) {
  const porHora = new Map<string, number[]>()
  for (const c of clases) {
    const h = horaCorta(c.hora)
    porHora.set(h, [...(porHora.get(h) ?? []), c.dia])
  }
  return [...porHora.entries()]
    .map(([hora, dias]) => ({ hora, dias: [...new Set(dias)].sort((a, b) => a - b) }))
    .sort((a, b) => a.dias[0]! - b.dias[0]! || minutos(a.hora) - minutos(b.hora))
    .map((g) => `${unirDias(g.dias.map((d) => DIAS[d - 1]!.abrev))} ${g.hora}`)
    .join(' · ')
}
