import { useMemo, useState } from 'react'
import { api } from '../api'
import { hoyIso, sumarDias } from '../formato'
import { Icono } from '../Icono'
import type { FilaImportar, Plan, Planilla, ResultadoImportacion } from '../tipos'
import { avisar, avisarError, Cargando, useDatos, usePaginado } from '../ui'

/* Importar alumnos desde el Excel con el que llevaban las mensualidades (o un CSV).
   1. Subir el archivo  2. Decir qué columna es qué  3. Unir cada plan escrito en el Excel con un plan del sistema
   4. Revisar (el servidor simula y marca errores)  5. Importar. Nada se guarda hasta el último paso. */

type Campo = 'nombre' | 'apellido' | 'ci' | 'telefono' | 'email' | 'plan' | 'desde' | 'fecha' | 'notas'
type Mapeo = Record<Campo, number>
type TipoFecha = 'proximoPago' | 'vence'
type Paso = 'archivo' | 'columnas' | 'planes' | 'revisar' | 'listo'

const CAMPOS: { campo: Campo; texto: string; ayuda?: string }[] = [
  { campo: 'nombre', texto: 'Nombre *', ayuda: 'O nombre completo' },
  { campo: 'apellido', texto: 'Apellido', ayuda: 'Si está en otra columna, se junta con el nombre' },
  { campo: 'ci', texto: 'CI' },
  { campo: 'telefono', texto: 'Celular' },
  { campo: 'email', texto: 'Email' },
  { campo: 'plan', texto: 'Plan / disciplina', ayuda: 'Lo que pagó (ej. "Hipo LMV 7", "TRX")' },
  { campo: 'fecha', texto: 'Fecha de próximo pago o vencimiento' },
  { campo: 'desde', texto: 'Fecha de inicio o del último pago', ayuda: 'Si no está, se calcula con la duración del plan' },
  { campo: 'notas', texto: 'Notas / observaciones' },
]

// Palabras que suelen tener los títulos de cada columna (sin tildes y en minúsculas).
const PISTAS: Record<Campo, RegExp> = {
  nombre: /nombre|alumn|cliente|socia/,
  // "Nombre y apellido" es el nombre completo, no solo el apellido.
  apellido: /^(?!.*nombre).*apellido/,
  ci: /^c\.?i\.?$|carnet|cedula|documento|^ci /,
  telefono: /cel|telf|telefono|whats|fono|movil/,
  email: /correo|mail/,
  plan: /plan|disciplina|clase|modalidad|programa|servicio|curso/,
  fecha: /prox|vence|venc|hasta|fin|siguiente|corte/,
  desde: /inicio|desde|ultimo|ingreso|pago/,
  notas: /obs|nota|coment|detalle/,
}

const normal = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const dos = (n: number) => String(n).padStart(2, '0')

/** Fechas como vienen en un Excel boliviano: 2026-12-15 (celda de fecha), 15/12/2026, 15-12-26, 15 dic 2026,
 *  "15 de diciembre" (año actual) o el número de serie de Excel. Día primero, siempre. */
export function leerFecha(texto: string): string | null {
  const t = normal(texto)
  if (!t) return null
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return valida(+m[1]!, +m[2]!, +m[3]!)
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/)
  if (m) return valida(anio(m[3]), +m[2]!, +m[1]!)
  m = t.match(/^(\d{1,2})(?:\s*de)?[\s/.-]*([a-z]{3})[a-z]*\.?(?:(?:\s*de)?[\s/.-]*(\d{2,4}))?$/)
  if (m) {
    const mes = MESES.indexOf(m[2]!.replace('set', 'sep')) + 1
    return mes ? valida(anio(m[3]), mes, +m[1]!) : null
  }
  if (/^\d{5}(\.\d+)?$/.test(t)) {
    const serie = Math.floor(Number(t))
    if (serie > 30000 && serie < 70000) {
      const d = new Date(Date.UTC(1899, 11, 30) + serie * 86400000)
      return valida(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
    }
  }
  return null
}
function anio(texto: string | undefined) {
  if (!texto) return Number(hoyIso().slice(0, 4))
  const n = Number(texto)
  return n < 100 ? 2000 + n : n
}
function valida(a: number, m: number, d: number): string | null {
  const f = new Date(Date.UTC(a, m - 1, d))
  if (a < 2000 || a > 2100 || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null
  return `${a}-${dos(m)}-${dos(d)}`
}

/** La fila de títulos: la primera (de las 10 primeras) con al menos 2 celdas de texto. */
function detectarTitulos(filas: string[][]): number {
  for (let i = 0; i < Math.min(filas.length, 10); i++) {
    const conTexto = filas[i]!.filter((c) => c.trim() && !/^[\d\s./-]+$/.test(c))
    if (conTexto.length >= 2) return i
  }
  return 0
}

function adivinarMapeo(titulos: string[]): Mapeo {
  const mapeo = Object.fromEntries(CAMPOS.map((c) => [c.campo, -1])) as Mapeo
  const usadas = new Set<number>()
  // Orden: primero los más específicos, así "Fecha de próximo pago" no queda como "último pago".
  for (const campo of ['apellido', 'email', 'ci', 'telefono', 'fecha', 'desde', 'plan', 'notas', 'nombre'] as Campo[]) {
    const i = titulos.findIndex((t, idx) => !usadas.has(idx) && PISTAS[campo].test(normal(t)))
    if (i >= 0) {
      mapeo[campo] = i
      usadas.add(i)
    }
  }
  return mapeo
}

/** La hora escrita en el Excel ("7", "7am", "18:00", "6 pm") como aparece en los horarios: "7:00", "18:00". */
function horaEscrita(v: string): string | null {
  const m = v.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|hrs?|h)?\b/)
  if (!m) return null
  let h = Number(m[1])
  if (h > 23) return null
  if (m[3] === 'pm' && h < 12) h += 12
  return `${h}:${m[2] ?? '00'}`
}

/** Une el texto del Excel ("hipo lmv 7am") con un plan y, si se puede, un horario del sistema.
 *  Suma puntos por palabras del plan o la disciplina, por el precio y por la hora; en empate, el plan mensual
 *  o el que tiene más horarios (el más común). */
function adivinarPlan(valor: string, planes: Plan[]): { planId: string; horarioId: string } {
  const v = normal(valor)
  const palabrasValor = v.split(/[^a-z0-9]+/).filter((w) => w.length >= 3)
  const hora = horaEscrita(v)
  let mejor: { plan: Plan; puntos: number; horarioId: string } | null = null
  for (const p of planes) {
    const palabras = normal(`${p.disciplinaNombre ?? ''} ${p.nombre}`).split(/[^a-z0-9]+/).filter((x) => x.length >= 3)
    let puntos = palabras.filter((pal) => v.includes(pal) || palabrasValor.some((w) => pal.startsWith(w))).length
    if (puntos === 0) continue
    // Números sueltos que también están en el nombre del plan: "2 x semana" con "2 por semana", "reto 21" con "Reto 21 días".
    const numerosPlan: string[] = normal(p.nombre).match(/\d+/g) ?? []
    puntos += (v.match(/\d+/g) ?? []).filter((n) => numerosPlan.includes(n)).length
    const precio = v.match(/\b(\d{3})\b/)
    if (precio && Number(precio[1]) === p.precio) puntos += 2
    const horario = hora ? p.horarios.find((x) => x.texto.includes(` ${hora}`)) : undefined
    if (horario) puntos += 3
    if (/mensual/.test(normal(p.nombre))) puntos += 0.5
    puntos += p.horarios.length * 0.01
    if (!mejor || puntos > mejor.puntos) mejor = { plan: p, puntos, horarioId: horario?.id ?? '' }
  }
  return mejor ? { planId: mejor.plan.id, horarioId: mejor.horarioId } : { planId: '', horarioId: '' }
}

export function ImportarAlumnos() {
  const [planes] = useDatos(() => api.planes(true))
  const [paso, setPaso] = useState<Paso>('archivo')
  const [leyendo, setLeyendo] = useState(false)
  const [planilla, setPlanilla] = useState<Planilla | null>(null)
  const [hoja, setHoja] = useState(0)
  const [filaTitulos, setFilaTitulos] = useState(0)
  const [mapeo, setMapeo] = useState<Mapeo | null>(null)
  const [tipoFecha, setTipoFecha] = useState<TipoFecha>('proximoPago')
  const [planesPorValor, setPlanesPorValor] = useState<Record<string, { planId: string; horarioId: string }>>({})
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [soloErrores, setSoloErrores] = useState(false)

  const filas = planilla?.hojas[hoja]?.filas ?? []
  const titulos = filas[filaTitulos] ?? []
  // Filas con algo escrito, sin las de totales que suele haber al pie ("TOTAL", "Suma").
  const datos = filas
    .slice(filaTitulos + 1)
    .map((f, i) => ({ numero: filaTitulos + i + 2, celdas: f }))
    .filter((f) => f.celdas.some((c) => c.trim()) && !f.celdas.some((c) => /^(sub)?total(es)?:?$|^suma:?$/.test(normal(c))))
  const anchoTabla = Math.max(0, ...filas.slice(filaTitulos, filaTitulos + 6).map((f) => f.length))
  const celda = (f: string[], campo: Campo) => (mapeo && mapeo[campo] >= 0 ? (f[mapeo[campo]] ?? '').trim() : '')
  const valoresPlan = useMemo(() => {
    if (!mapeo || mapeo.plan < 0) return []
    const vistos = new Map<string, string>()
    for (const f of datos) {
      const v = celda(f.celdas, 'plan')
      if (v && !vistos.has(normal(v))) vistos.set(normal(v), v)
    }
    return [...vistos.values()]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planilla, hoja, filaTitulos, mapeo])

  async function subir(archivo: File) {
    setLeyendo(true)
    try {
      const p = await api.leerPlanilla(archivo)
      if (p.hojas.length === 0) return avisar('El archivo no tiene datos', 'error')
      const indice = p.hojas.reduce((mejor, h, i) => (h.filas.length > p.hojas[mejor]!.filas.length ? i : mejor), 0)
      elegirHoja(p, indice)
      setPlanilla(p)
      setPaso('columnas')
    } catch (e) {
      avisarError(e)
    } finally {
      setLeyendo(false)
    }
  }

  function elegirHoja(p: Planilla, indice: number) {
    const f = p.hojas[indice]!.filas
    const t = detectarTitulos(f)
    setHoja(indice)
    setFilaTitulos(t)
    setMapeo(adivinarMapeo(f[t] ?? []))
  }

  function irAPlanes() {
    if (!mapeo || mapeo.nombre < 0) return avisar('Indica en qué columna está el nombre', 'error')
    const sugeridos: typeof planesPorValor = {}
    for (const v of valoresPlan) sugeridos[normal(v)] = planesPorValor[normal(v)] ?? adivinarPlan(v, (planes ?? []).filter((p) => p.activo))
    setPlanesPorValor(sugeridos)
    setPaso(valoresPlan.length ? 'planes' : 'revisar')
    if (!valoresPlan.length) void revisar(sugeridos)
  }

  function armarFilas(asignados = planesPorValor): FilaImportar[] {
    return datos.map(({ numero, celdas }) => {
      const nombre = [celda(celdas, 'nombre'), celda(celdas, 'apellido')].filter(Boolean).join(' ')
      const valorPlan = celda(celdas, 'plan')
      const asignado = valorPlan ? asignados[normal(valorPlan)] : undefined
      const textoFecha = celda(celdas, 'fecha')
      const textoDesde = celda(celdas, 'desde')
      const fecha = leerFecha(textoFecha)
      const desde = leerFecha(textoDesde)
      let error: string | null = null
      if (asignado?.planId && !textoFecha) error = 'Tiene plan pero no tiene fecha de próximo pago o vencimiento.'
      else if (asignado?.planId && !fecha) error = `No se entiende la fecha "${textoFecha}". Usa día/mes/año.`
      else if (asignado?.planId && textoDesde && !desde) error = `No se entiende la fecha de inicio "${textoDesde}".`
      const hasta = fecha ? (tipoFecha === 'proximoPago' ? sumarDias(fecha, -1) : fecha) : null
      return {
        fila: numero,
        nombre: nombre || null,
        ci: celda(celdas, 'ci').replace(/\s/g, '') || null,
        telefono: celda(celdas, 'telefono') || null,
        email: celda(celdas, 'email') || null,
        notas: celda(celdas, 'notas') || null,
        planId: asignado?.planId || null,
        horarioId: asignado?.horarioId || null,
        desde: asignado?.planId ? desde : null,
        hasta: asignado?.planId ? hasta : null,
        error,
      }
    })
  }

  async function revisar(asignados = planesPorValor) {
    setEnviando(true)
    try {
      setResultado(await api.importarAlumnos(armarFilas(asignados), false))
      setPaso('revisar')
    } catch (e) {
      avisarError(e)
    } finally {
      setEnviando(false)
    }
  }

  async function importar() {
    setEnviando(true)
    try {
      const r = await api.importarAlumnos(armarFilas(), true)
      setResultado(r)
      setPaso('listo')
      avisar(`Importación lista: ${r.nuevos} alumnos nuevos`)
    } catch (e) {
      avisarError(e)
    } finally {
      setEnviando(false)
    }
  }

  const listaRevision = (resultado?.filas ?? []).filter((f) => !soloErrores || f.estado === 'error')
  const pag = usePaginado(listaRevision)
  const pasos: { id: Paso; texto: string }[] = [
    { id: 'archivo', texto: 'Archivo' },
    { id: 'columnas', texto: 'Columnas' },
    { id: 'planes', texto: 'Planes' },
    { id: 'revisar', texto: 'Revisar' },
  ]
  const indicePaso = paso === 'listo' ? 4 : pasos.findIndex((p) => p.id === paso)

  if (!planes) return <Cargando />

  return (
    <div>
      <a href="#/alumnos" className="small text-secondary text-decoration-none d-inline-flex align-items-center gap-1 mb-2">
        <Icono n="volver" t={14} /> Alumnos
      </a>
      <h1 className="titulo-pagina mb-1">Importar alumnos desde Excel</h1>
      <p className="small text-secondary mb-3">Para pasar al sistema las mensualidades que llevaban en Excel. Nada se guarda hasta el último paso.</p>

      <div className="pasos-importar mb-3">
        {pasos.map((p, i) => (
          <span key={p.id} className={`paso ${i === indicePaso ? 'activo' : i < indicePaso ? 'hecho' : ''}`}>
            <span className="numero">{i < indicePaso ? <Icono n="check" t={12} /> : i + 1}</span> {p.texto}
          </span>
        ))}
      </div>

      {paso === 'archivo' && (
        <section className="card p-4 text-center">
          <div className="mb-2">
            <Icono n="documento" t={40} />
          </div>
          <h2 className="h5">Elige el archivo</h2>
          <p className="small text-secondary">
            Excel (.xlsx o .xls) o CSV. Una fila por alumna (o una por alumna y disciplina). No importa el orden de las columnas ni si hay
            filas vacías o títulos arriba.
          </p>
          <label className={`btn btn-primary btn-lg ${leyendo ? 'disabled' : ''}`}>
            {leyendo ? 'Leyendo…' : 'Elegir archivo'}
            <input
              type="file"
              hidden
              accept=".xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(e) => {
                const archivo = e.target.files?.[0]
                e.target.value = ''
                if (archivo) void subir(archivo)
              }}
            />
          </label>
        </section>
      )}

      {paso === 'columnas' && planilla && mapeo && (
        <>
          <section className="card p-3 mb-3">
            <div className="row g-3">
              <div className="col-md-4">
                <span className="form-label small fw-semibold d-block mb-1">Archivo</span>
                <div className="text-truncate">{planilla.archivo}</div>
              </div>
              {planilla.hojas.length > 1 && (
                <label className="col-md-4">
                  <span className="form-label small fw-semibold d-block mb-1">Hoja</span>
                  <select className="form-select" value={hoja} onChange={(e) => elegirHoja(planilla, Number(e.target.value))}>
                    {planilla.hojas.map((h, i) => (
                      <option key={h.nombre + i} value={i}>
                        {h.nombre} ({h.filas.length} filas)
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="col-md-4">
                <span className="form-label small fw-semibold d-block mb-1">Los títulos están en la fila</span>
                <select
                  className="form-select"
                  value={filaTitulos}
                  onChange={(e) => {
                    const t = Number(e.target.value)
                    setFilaTitulos(t)
                    setMapeo(adivinarMapeo(filas[t] ?? []))
                  }}
                >
                  {filas.slice(0, 15).map((f, i) => (
                    <option key={i} value={i}>
                      {i + 1}: {f.filter(Boolean).slice(0, 4).join(' · ').slice(0, 60) || '(vacía)'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="card p-3 mb-3">
            <div className="fw-semibold mb-1">¿Qué hay en cada columna?</div>
            <div className="small text-secondary mb-3">Ya se eligieron solas las que se reconocieron por el título. Revisa y corrige.</div>
            <div className="row g-3">
              {CAMPOS.map(({ campo, texto, ayuda }) => (
                <label key={campo} className="col-md-6 col-lg-4">
                  <span className="form-label small fw-semibold d-block mb-1">{texto}</span>
                  <select
                    className="form-select"
                    value={mapeo[campo]}
                    onChange={(e) => setMapeo({ ...mapeo, [campo]: Number(e.target.value) })}
                  >
                    <option value={-1}>— No está en el Excel —</option>
                    {Array.from({ length: anchoTabla }, (_, i) => (
                      <option key={i} value={i}>
                        {columnaExcel(i)}: {titulos[i]?.trim() || '(sin título)'}
                      </option>
                    ))}
                  </select>
                  {ayuda && <span className="form-text d-block">{ayuda}</span>}
                </label>
              ))}
              {mapeo.fecha >= 0 && (
                <div className="col-12">
                  <span className="form-label small fw-semibold d-block mb-1">La fecha de esa columna es…</span>
                  <div className="medios" style={{ maxWidth: 520 }}>
                    <button type="button" className={`btn btn-outline-dark-tema ${tipoFecha === 'proximoPago' ? 'active' : ''}`} onClick={() => setTipoFecha('proximoPago')}>
                      El día que le toca pagar
                    </button>
                    <button type="button" className={`btn btn-outline-dark-tema ${tipoFecha === 'vence' ? 'active' : ''}`} onClick={() => setTipoFecha('vence')}>
                      Su último día al día
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="card mb-3">
            <div className="p-3 border-bottom fw-semibold">Así se lee ({datos.length} filas con datos)</div>
            <div className="table-responsive">
              <table className="tabla-app">
                <thead>
                  <tr>
                    <th>Fila</th>
                    <th>Nombre</th>
                    <th>CI</th>
                    <th>Celular</th>
                    <th>Plan (Excel)</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.slice(0, 6).map((f) => {
                    const textoFecha = celda(f.celdas, 'fecha')
                    const leida = leerFecha(textoFecha)
                    return (
                      <tr key={f.numero}>
                        <td className="tabular">{f.numero}</td>
                        <td>{[celda(f.celdas, 'nombre'), celda(f.celdas, 'apellido')].filter(Boolean).join(' ') || <span className="text-danger">Falta</span>}</td>
                        <td className="tabular">{celda(f.celdas, 'ci') || '—'}</td>
                        <td className="tabular">{celda(f.celdas, 'telefono') || '—'}</td>
                        <td>{celda(f.celdas, 'plan') || '—'}</td>
                        <td className="tabular">
                          {!textoFecha ? '—' : leida ? leida.split('-').reverse().join('/') : <span className="text-danger">¿{textoFecha}?</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="d-flex justify-content-between">
            <button className="btn btn-outline-secondary" onClick={() => setPaso('archivo')}>
              Otro archivo
            </button>
            <button className="btn btn-primary" onClick={irAPlanes} disabled={enviando}>
              Siguiente
            </button>
          </div>
        </>
      )}

      {paso === 'planes' && (
        <>
          <section className="card mb-3">
            <div className="p-3 border-bottom">
              <div className="fw-semibold">¿A qué plan corresponde cada uno?</div>
              <div className="small text-secondary">
                Estos son los distintos valores de la columna de plan. Une cada uno con un plan del sistema (y su horario, si lo sabes). "Solo
                registrar" carga a la alumna sin vigencia.
              </div>
            </div>
            <div className="table-responsive">
              <table className="tabla-app">
                <thead>
                  <tr>
                    <th>En el Excel</th>
                    <th className="num">Filas</th>
                    <th>Plan</th>
                    <th>Horario</th>
                  </tr>
                </thead>
                <tbody>
                  {valoresPlan.map((v) => {
                    const clave = normal(v)
                    const asignado = planesPorValor[clave] ?? { planId: '', horarioId: '' }
                    const plan = planes.find((p) => p.id === asignado.planId)
                    const veces = datos.filter((f) => normal(celda(f.celdas, 'plan')) === clave).length
                    return (
                      <tr key={clave}>
                        <td className="fw-semibold">{v}</td>
                        <td className="num tabular">{veces}</td>
                        <td>
                          <select
                            className="form-select form-select-sm"
                            style={{ minWidth: 220 }}
                            value={asignado.planId}
                            onChange={(e) => setPlanesPorValor({ ...planesPorValor, [clave]: { planId: e.target.value, horarioId: '' } })}
                          >
                            <option value="">— Solo registrar (sin plan) —</option>
                            {planes.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.disciplinaNombre ? `${p.disciplinaNombre} · ` : ''}
                                {p.nombre}
                                {p.activo ? '' : ' (inactivo)'}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          {plan && plan.horarios.length > 1 ? (
                            <select
                              className="form-select form-select-sm"
                              style={{ minWidth: 190 }}
                              value={asignado.horarioId}
                              onChange={(e) => setPlanesPorValor({ ...planesPorValor, [clave]: { ...asignado, horarioId: e.target.value } })}
                            >
                              <option value="">No se sabe</option>
                              {plan.horarios.map((h) => (
                                <option key={h.id} value={h.id}>
                                  {h.texto}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="small text-secondary">{plan?.horarios[0]?.texto ?? (plan ? 'Libre' : '—')}</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <div className="d-flex justify-content-between">
            <button className="btn btn-outline-secondary" onClick={() => setPaso('columnas')}>
              Atrás
            </button>
            <button className="btn btn-primary" disabled={enviando} onClick={() => void revisar()}>
              {enviando ? 'Revisando…' : 'Revisar'}
            </button>
          </div>
        </>
      )}

      {(paso === 'revisar' || paso === 'listo') && resultado && (
        <>
          {paso === 'listo' && (
            <div className="alert alert-success d-flex align-items-center gap-2">
              <Icono n="check" /> Importación guardada.
            </div>
          )}
          <div className="row g-2 mb-3">
            <Resumen etiqueta="Alumnos nuevos" valor={resultado.nuevos} />
            <Resumen etiqueta="Ya registrados" valor={resultado.existentes} />
            <Resumen etiqueta="Con vigencia" valor={resultado.conVigencia} />
            <Resumen etiqueta="Con error (no se importan)" valor={resultado.errores} peligro={resultado.errores > 0} />
          </div>
          <section className="card mb-3">
            <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2 flex-wrap">
              <span className="fw-semibold">{paso === 'listo' ? 'Lo que se importó' : 'Lo que va a pasar con cada fila'}</span>
              {resultado.errores > 0 && (
                <div className="form-check form-switch small mb-0">
                  <input className="form-check-input" type="checkbox" id="soloErrores" checked={soloErrores} onChange={(e) => setSoloErrores(e.target.checked)} />
                  <label className="form-check-label" htmlFor="soloErrores">
                    Ver solo errores
                  </label>
                </div>
              )}
            </div>
            <div className="table-responsive">
              <table className="tabla-app">
                <thead>
                  <tr>
                    <th>Fila</th>
                    <th>Nombre</th>
                    <th>Estado</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {pag.visibles.map((f) => (
                    <tr key={f.fila}>
                      <td className="tabular">{f.fila}</td>
                      <td className="fw-semibold">{f.nombre || '—'}</td>
                      <td>
                        <span className={`badge rounded-pill ${f.estado === 'error' ? 'text-bg-danger' : f.estado === 'nuevo' ? 'text-bg-success' : 'text-bg-secondary'}`}>
                          {f.estado === 'error' ? 'Error' : f.estado === 'nuevo' ? 'Nuevo' : 'Ya registrado'}
                        </span>
                      </td>
                      <td className="small">{f.detalle}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {pag.pie}
            </div>
          </section>
          {paso === 'revisar' ? (
            <div className="d-flex justify-content-between gap-2 flex-wrap">
              <button className="btn btn-outline-secondary" onClick={() => setPaso(valoresPlan.length ? 'planes' : 'columnas')}>
                Atrás
              </button>
              <button className="btn btn-primary" disabled={enviando || resultado.nuevos + resultado.conVigencia === 0} onClick={importar}>
                {enviando ? 'Importando…' : `Importar ${resultado.nuevos + resultado.existentes} filas`}
                {resultado.errores > 0 ? ` (sin las ${resultado.errores} con error)` : ''}
              </button>
            </div>
          ) : (
            <a className="btn btn-primary" href="#/alumnos">
              Ver alumnos
            </a>
          )}
        </>
      )}
    </div>
  )
}

const columnaExcel = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)))

function Resumen({ etiqueta, valor, peligro }: { etiqueta: string; valor: number; peligro?: boolean }) {
  return (
    <div className="col-6 col-md-3">
      <div className="kpi">
        <div className="kpi-etiqueta">{etiqueta}</div>
        <div className={`kpi-valor ${peligro ? 'text-danger' : ''}`} style={{ fontSize: '1.4rem' }}>
          {valor}
        </div>
      </div>
    </div>
  )
}
