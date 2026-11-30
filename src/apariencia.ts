import type { Apariencia } from './tipos'

/* Apariencia del gimnasio: color de marca, tema (claro/oscuro/automático) y logo.
   Se guarda en el dispositivo para pintar bien desde el primer instante y se actualiza al entrar. */

const CLAVE = 'posgym-apariencia'
export const APARIENCIA_PREDETERMINADA: Apariencia = { logo: null, colorMarca: '#F5C400', tema: 'Automatico' }

let actual: Apariencia = leer()
const oyentes = new Set<() => void>()
const oscuroDispositivo = matchMedia('(prefers-color-scheme: dark)')

function leer(): Apariencia {
  try {
    return { ...APARIENCIA_PREDETERMINADA, ...(JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Apariencia | null) }
  } catch {
    return APARIENCIA_PREDETERMINADA
  }
}

export const getApariencia = () => actual

export function esTemaOscuro(): boolean {
  return actual.tema === 'Oscuro' || (actual.tema === 'Automatico' && oscuroDispositivo.matches)
}

export function alternarTema() {
  const nuevoTema = esTemaOscuro() ? 'Claro' : 'Oscuro'
  setApariencia({ ...actual, tema: nuevoTema })
}

export function suscribirApariencia(f: () => void) {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}

export function setApariencia(a: Apariencia | null) {
  actual = a ?? APARIENCIA_PREDETERMINADA
  try {
    if (a) localStorage.setItem(CLAVE, JSON.stringify(a))
    else localStorage.removeItem(CLAVE)
  } catch {
    /* almacenamiento bloqueado: igual se aplica en esta pestaña */
  }
  aplicar()
  oyentes.forEach((f) => f())
}

/** Luminancia relativa WCAG (0 = negro, 1 = blanco). */
function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/** Negro o blanco, según qué se lee mejor sobre el color de marca (luminancia relativa WCAG). */
export function textoSobre(hex: string): '#111111' | '#ffffff' {
  return luminancia(hex) > 0.4 ? '#111111' : '#ffffff'
}

function aplicar() {
  const raiz = document.documentElement
  const oscuro = actual.tema === 'Oscuro' || (actual.tema === 'Automatico' && oscuroDispositivo.matches)
  raiz.setAttribute('data-bs-theme', oscuro ? 'dark' : 'light')

  const color = /^#[0-9a-f]{6}$/i.test(actual.colorMarca) ? actual.colorMarca : APARIENCIA_PREDETERMINADA.colorMarca
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(', ')
  raiz.style.setProperty('--marca', color)
  raiz.style.setProperty('--marca-rgb', rgb)
  raiz.style.setProperty('--on-primary', textoSobre(color))
  // Si el color de marca es muy oscuro (ej. #111111), sobre fondos negros (--barra) usamos amarillo o blanco para que sea legible.
  raiz.style.setProperty('--acento-barra', luminancia(color) < 0.15 ? '#ffd21f' : color)
}

// El modo "automático" sigue al dispositivo también si cambia con la app abierta.
oscuroDispositivo.addEventListener('change', aplicar)
aplicar()
