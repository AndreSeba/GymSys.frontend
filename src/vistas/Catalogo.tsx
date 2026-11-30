import { useEffect, useState, type FormEvent } from 'react'
import { api, puede } from '../api'
import { ir } from '../App'
import { bs, limpio, numero } from '../formato'
import { Icono } from '../Icono'
import { prepararFoto } from '../imagen'
import { DIAS, horaCorta, horaInput, minutos, textoHorario } from '../horarios'
import type { Clase, Disciplina, Horario, Plan, Producto, UnidadDuracion } from '../tipos'
import { avisar, avisarError, BotonIcono, Buscador, Campo, Cargando, confirmar, Modal, PuntoEstado, useDatos, usePaginado } from '../ui'

type Pestana = 'disciplinas' | 'planes' | 'productos'

/** Catálogo: lo que se vende. Disciplinas (con su semana de clases), planes (con sus horarios) y productos (stock y foto). */
export function Catalogo({ pestanaInicial }: { pestanaInicial: string | null }) {
  const resolverPestana = (p: string | null): Pestana => (p === 'productos' || p === 'disciplinas' ? p : 'planes')
  const [pestana, setPestana] = useState<Pestana>(() => resolverPestana(pestanaInicial))

  useEffect(() => {
    setPestana(resolverPestana(pestanaInicial))
  }, [pestanaInicial])

  const cambiarPestana = (p: Pestana) => {
    setPestana(p)
    ir('catalogo', p === 'planes' ? undefined : p)
  }

  return (
    <div>
      <h1 className="titulo-pagina mb-3">Catálogo</h1>
      <div className="pestanas-ficha">
        <button className={pestana === 'disciplinas' ? 'activa' : ''} onClick={() => cambiarPestana('disciplinas')}>
          <Icono n="capas" t={16} /> Disciplinas
        </button>
        <button className={pestana === 'planes' ? 'activa' : ''} onClick={() => cambiarPestana('planes')}>
          <Icono n="pesa" t={16} /> Planes
        </button>
        <button className={pestana === 'productos' ? 'activa' : ''} onClick={() => cambiarPestana('productos')}>
          <Icono n="bolsa" t={16} /> Productos
        </button>
      </div>
      {pestana === 'disciplinas' ? <Disciplinas /> : pestana === 'planes' ? <Planes /> : <Productos />}
    </div>
  )
}

/* ------------------------------ disciplinas ------------------------------ */
function Disciplinas() {
  const editar = puede('catalogo.editar')
  const [datos, recargar] = useDatos(() => Promise.all([api.disciplinas(true), api.planes()]))
  const disciplinas = datos?.[0]
  const pag = usePaginado(disciplinas ?? [])
  const [editando, setEditando] = useState<Disciplina | 'nueva' | null>(null)

  async function alternar(d: Disciplina) {
    try {
      await api.estadoDisciplina(d.id, !d.activa)
      avisar(d.activa ? `${d.nombre} desactivada` : `${d.nombre} activada`)
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  async function eliminar(d: Disciplina) {
    const ok = await confirmar({
      titulo: `¿Eliminar la disciplina ${d.nombre}?`,
      mensaje: 'Solo se puede eliminar si no tiene planes ni alumnos que la hayan pagado. Si no, desactívala.',
      aceptar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    try {
      await api.eliminarDisciplina(d.id)
      avisar('Disciplina eliminada')
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  return (
    <>
      <section className="card mb-3">
        <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2">
          <span className="small text-secondary">
            Cada disciplina agrupa sus planes y horarios. El alumno tiene una fecha de próximo pago por disciplina.
          </span>
          {editar && (
            <button className="btn btn-primary btn-sm text-nowrap" onClick={() => setEditando('nueva')}>
              <Icono n="mas" t={16} /> Disciplina
            </button>
          )}
        </div>
        {!disciplinas ? (
          <Cargando />
        ) : (
          <div className="table-responsive">
            <table className="tabla-app">
              <thead>
                <tr>
                  <th>Disciplina</th>
                  <th>Clase</th>
                  <th>Horarios</th>
                  <th className="num">Planes</th>
                  <th className="num">Alumnos al día</th>
                  <th>Estado</th>
                  <th className="acciones">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pag.visibles.map((d) => (
                  <tr key={d.id} className={d.activa ? '' : 'anulado'}>
                    <td>
                      <div className="fw-semibold">{d.nombre}</div>
                      {d.descripcion && <div className="small text-secondary">{d.descripcion}</div>}
                    </td>
                    <td className="text-nowrap">{d.duracionClaseMinutos} min</td>
                    <td className="small">{d.evitarChoques ? 'No se cruzan' : 'Pueden cruzarse'}</td>
                    <td className="num">{d.planes}</td>
                    <td className="num">{d.alumnosVigentes}</td>
                    <td>
                      <PuntoEstado activo={d.activa} si="Activa" no="Inactiva" />
                    </td>
                    <td className="acciones">
                      {editar && (
                        <>
                          <BotonIcono icono="editar" titulo="Editar" tono="aviso" onClick={() => setEditando(d)} />
                          <BotonIcono icono="encender" titulo={d.activa ? 'Desactivar' : 'Activar'} tono={d.activa ? 'normal' : 'exito'} onClick={() => alternar(d)} />
                          <BotonIcono icono="basura" titulo="Eliminar" tono="peligro" onClick={() => eliminar(d)} />
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pag.pie}
          </div>
        )}
      </section>

      {datos && <SemanaDeClases disciplinas={datos[0].filter((d) => d.activa)} planes={datos[1]} />}

      {editando && (
        <FormDisciplina
          disciplina={editando === 'nueva' ? undefined : editando}
          onCerrar={() => setEditando(null)}
          onGuardado={() => {
            setEditando(null)
            void recargar()
          }}
        />
      )}
    </>
  )
}

/** La semana de un vistazo: todas las clases de los planes activos, por día y hora. */
function SemanaDeClases({ disciplinas, planes }: { disciplinas: Disciplina[]; planes: Plan[] }) {
  const [filtro, setFiltro] = useState<string>('')
  const nombres = new Map(disciplinas.map((d) => [d.id, d]))
  // Una clase = disciplina + día + hora (la misma clase puede estar en varios horarios o planes).
  const clases = new Map<string, { dia: number; hora: string; disciplina: string; planes: Set<string> }>()
  for (const p of planes) {
    const d = p.disciplinaId ? nombres.get(p.disciplinaId) : undefined
    if (!d || (filtro && filtro !== d.id)) continue
    for (const h of p.horarios)
      for (const c of h.sesiones) {
        const clave = `${d.id}|${c.dia}|${c.hora}`
        const actual = clases.get(clave) ?? { dia: c.dia, hora: c.hora, disciplina: d.nombre, planes: new Set<string>() }
        actual.planes.add(p.nombre)
        clases.set(clave, actual)
      }
  }
  const lista = [...clases.values()]
  const dias = DIAS.map((dia, i) => ({ ...dia, clases: lista.filter((c) => c.dia === i + 1).sort((a, b) => minutos(a.hora) - minutos(b.hora)) }))
    .filter((d, i) => i < 6 || d.clases.length > 0)
  const conHorario = disciplinas.filter((d) => planes.some((p) => p.disciplinaId === d.id && p.horarios.length > 0))

  return (
    <section className="card">
      <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2 flex-wrap">
        <strong className="d-flex align-items-center gap-2">
          <Icono n="reloj" t={18} /> Semana de clases
        </strong>
        <div className="chips">
          <button className={`chip ${!filtro ? 'activo' : ''}`} onClick={() => setFiltro('')}>
            Todas
          </button>
          {conHorario.map((d) => (
            <button key={d.id} className={`chip ${filtro === d.id ? 'activo' : ''}`} onClick={() => setFiltro(d.id)}>
              {d.nombre}
            </button>
          ))}
        </div>
      </div>
      {lista.length === 0 ? (
        <div className="p-3 small text-secondary">Todavía no hay horarios. Se cargan en cada plan (pestaña Planes).</div>
      ) : (
        <div className="semana p-3">
          {dias.map((d) => (
            <div key={d.largo} className="dia-semana">
              <div className="titulo-dia">{d.largo}</div>
              {d.clases.length === 0 && <div className="small text-secondary">—</div>}
              {d.clases.map((c) => (
                <div key={`${c.disciplina}${c.hora}`} className="clase" title={[...c.planes].join(', ')}>
                  <span className="hora tabular">{horaCorta(c.hora)}</span>
                  <span className="text-truncate">{c.disciplina}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function FormDisciplina({ disciplina, onCerrar, onGuardado }: { disciplina?: Disciplina; onCerrar: () => void; onGuardado: () => void }) {
  const [nombre, setNombre] = useState(disciplina?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(disciplina?.descripcion ?? '')
  const [duracion, setDuracion] = useState(String(disciplina?.duracionClaseMinutos ?? 60))
  const [evitarChoques, setEvitarChoques] = useState(disciplina?.evitarChoques ?? true)
  const [guardando, setGuardando] = useState(false)

  async function guardar(e: FormEvent) {
    e.preventDefault()
    const datos = { nombre: nombre.trim(), descripcion: limpio(descripcion), duracionClaseMinutos: Number(duracion), evitarChoques }
    setGuardando(true)
    try {
      if (disciplina) await api.actualizarDisciplina(disciplina.id, datos)
      else await api.crearDisciplina(datos)
      avisar('Disciplina guardada')
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={disciplina ? 'Editar disciplina' : 'Nueva disciplina'}
      ancho="md"
      onCerrar={onCerrar}
      pie={
        <button form="form-disciplina" className="btn btn-primary" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      }
    >
      <form id="form-disciplina" onSubmit={guardar} className="row g-2">
        <Campo etiqueta="Nombre *" className="col-sm-8">
          <input className="form-control" required autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Hipopresivos" />
        </Campo>
        <Campo etiqueta="Duración (min) *" className="col-sm-4">
          <input className="form-control" required type="number" min={10} max={300} value={duracion} onChange={(e) => setDuracion(e.target.value)} />
        </Campo>
        <Campo etiqueta="Descripción" className="col-12">
          <input className="form-control" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Opcional" />
        </Campo>
        <div className="col-12">
          <div className="form-check form-switch">
            <input className="form-check-input" type="checkbox" id="evitarChoques" checked={evitarChoques} onChange={(e) => setEvitarChoques(e.target.checked)} />
            <label className="form-check-label" htmlFor="evitarChoques">
              Los horarios no pueden cruzarse
            </label>
          </div>
          <div className="form-text">
            Una sola sala o instructora: no deja guardar dos clases de esta disciplina a la misma hora.
          </div>
        </div>
      </form>
    </Modal>
  )
}

/* ------------------------------ planes ------------------------------ */
function Planes() {
  const editar = puede('catalogo.editar')
  const [datos, recargar] = useDatos(() => Promise.all([api.planes(true), api.disciplinas()]))
  const [filtro, setFiltro] = useState('')
  const planes = (datos?.[0] ?? []).filter((p) => !filtro || (filtro === 'ninguna' ? !p.disciplinaId : p.disciplinaId === filtro))
  const pag = usePaginado(planes)
  const [editando, setEditando] = useState<Plan | 'nuevo' | null>(null)

  async function alternar(p: Plan) {
    try {
      await api.estadoPlan(p.id, !p.activo)
      avisar(p.activo ? `${p.nombre} desactivado: ya no aparece en caja` : `${p.nombre} activado`)
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  async function eliminar(p: Plan) {
    const ok = await confirmar({
      titulo: `¿Eliminar el plan ${p.nombre}?`,
      mensaje: 'Solo se puede eliminar un plan que nunca se vendió. Si ya se vendió, desactívalo.',
      aceptar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    try {
      await api.eliminarPlan(p.id)
      avisar('Plan eliminado')
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  return (
    <section className="card">
      <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2 flex-wrap">
        <select className="form-select form-select-sm" style={{ maxWidth: 220 }} value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar por disciplina">
          <option value="">Todas las disciplinas</option>
          {(datos?.[1] ?? []).map((d) => (
            <option key={d.id} value={d.id}>
              {d.nombre}
            </option>
          ))}
          <option value="ninguna">Sin disciplina</option>
        </select>
        {editar && (
          <button className="btn btn-primary btn-sm" onClick={() => setEditando('nuevo')}>
            <Icono n="mas" t={16} /> Plan
          </button>
        )}
      </div>
      {!datos ? (
        <Cargando />
      ) : (
        <div className="table-responsive">
          <table className="tabla-app">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Disciplina</th>
                <th>Horarios</th>
                <th>Duración</th>
                <th className="num">Precio</th>
                <th>Estado</th>
                <th className="acciones">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pag.visibles.map((p) => (
                <tr key={p.id} className={p.activo ? '' : 'anulado'}>
                  <td>
                    <div className="fw-semibold">{p.nombre}</div>
                    {p.descripcion && <div className="small text-secondary">{p.descripcion}</div>}
                  </td>
                  <td>{p.disciplinaNombre ?? <span className="text-secondary">—</span>}</td>
                  <td className="small">
                    {p.horarios.length === 0 ? (
                      <span className="text-secondary">Libre</span>
                    ) : (
                      p.horarios.map((h) => (
                        <div key={h.id} className="text-nowrap">
                          {h.texto}
                        </div>
                      ))
                    )}
                  </td>
                  <td className="text-nowrap">{p.duracionTexto}</td>
                  <td className="num fw-semibold">{bs(p.precio)}</td>
                  <td>
                    <PuntoEstado activo={p.activo} />
                  </td>
                  <td className="acciones">
                    {editar && (
                      <>
                        <BotonIcono icono="editar" titulo="Editar" tono="aviso" onClick={() => setEditando(p)} />
                        <BotonIcono icono="encender" titulo={p.activo ? 'Desactivar' : 'Activar'} tono={p.activo ? 'normal' : 'exito'} onClick={() => alternar(p)} />
                        <BotonIcono icono="basura" titulo="Eliminar" tono="peligro" onClick={() => eliminar(p)} />
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {planes.length === 0 && <div className="p-3 small text-secondary">No hay planes en esta disciplina.</div>}
          {pag.pie}
        </div>
      )}
      {editando && datos && (
        <FormPlan
          plan={editando === 'nuevo' ? undefined : editando}
          disciplinas={datos[1]}
          disciplinaInicial={filtro && filtro !== 'ninguna' ? filtro : null}
          onCerrar={() => setEditando(null)}
          onGuardado={() => {
            setEditando(null)
            void recargar()
          }}
        />
      )}
    </section>
  )
}

// En el formulario, un horario se arma con filas "días + hora" (la mayoría tiene una sola fila: L-X-V a las 7:00).
type FilaHorario = { clave: number; dias: number[]; hora: string }
type HorarioEnEdicion = { clave: number; id: string | null; filas: FilaHorario[] }
let ultimaClaveHorario = 0
const claveHorario = () => ++ultimaClaveHorario

function aEdicion(h: Horario): HorarioEnEdicion {
  const porHora = new Map<string, number[]>()
  for (const c of h.sesiones) porHora.set(c.hora, [...(porHora.get(c.hora) ?? []), c.dia])
  return {
    clave: claveHorario(),
    id: h.id,
    filas: [...porHora.entries()].map(([hora, dias]) => ({ clave: claveHorario(), dias, hora: horaInput(hora) })),
  }
}
const clasesDe = (h: HorarioEnEdicion): Clase[] => h.filas.flatMap((f) => (f.hora ? f.dias.map((dia) => ({ dia, hora: f.hora })) : []))

function FormPlan({
  plan,
  disciplinas,
  disciplinaInicial,
  onCerrar,
  onGuardado,
}: {
  plan?: Plan
  disciplinas: Disciplina[]
  disciplinaInicial: string | null
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [nombre, setNombre] = useState(plan?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(plan?.descripcion ?? '')
  const [precio, setPrecio] = useState(plan ? String(plan.precio) : '')
  const [cantidad, setCantidad] = useState(plan ? String(plan.duracionCantidad) : '1')
  const [unidad, setUnidad] = useState<UnidadDuracion>(plan?.duracionUnidad ?? 'Meses')
  const [disciplinaId, setDisciplinaId] = useState(plan ? (plan.disciplinaId ?? '') : (disciplinaInicial ?? ''))
  const [horarios, setHorarios] = useState<HorarioEnEdicion[]>(() => (plan?.horarios ?? []).map(aEdicion))
  const [guardando, setGuardando] = useState(false)
  const disciplina = disciplinas.find((d) => d.id === disciplinaId)

  const cambiarHorario = (clave: number, cambio: (h: HorarioEnEdicion) => HorarioEnEdicion) =>
    setHorarios((l) => l.map((h) => (h.clave === clave ? cambio(h) : h)))
  const cambiarFila = (h: HorarioEnEdicion, fila: number, cambio: (f: FilaHorario) => FilaHorario) =>
    cambiarHorario(h.clave, (x) => ({ ...x, filas: x.filas.map((f) => (f.clave === fila ? cambio(f) : f)) }))
  const nuevoHorario = () => setHorarios((l) => [...l, { clave: claveHorario(), id: null, filas: [{ clave: claveHorario(), dias: [1, 3, 5], hora: '' }] }])

  async function guardar(e: FormEvent) {
    e.preventDefault()
    const sinDias = horarios.findIndex((h) => h.filas.some((f) => f.dias.length === 0))
    if (sinDias >= 0) return avisar(`El horario ${sinDias + 1} tiene una fila sin días. Marca al menos un día o quita la fila.`, 'error')
    const datos = {
      nombre: nombre.trim(),
      descripcion: limpio(descripcion),
      precio: numero(precio),
      duracionCantidad: unidad === 'SinDuracion' ? 0 : Number(cantidad),
      duracionUnidad: unidad,
      disciplinaId: disciplinaId || null,
      horarios: horarios.map((h) => ({ id: h.id, sesiones: clasesDe(h) })),
    }
    setGuardando(true)
    try {
      if (plan) await api.actualizarPlan(plan.id, datos)
      else await api.crearPlan(datos)
      avisar('Plan guardado')
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={plan ? 'Editar plan' : 'Nuevo plan'}
      ancho="lg"
      onCerrar={onCerrar}
      pie={
        <button form="form-plan" className="btn btn-primary" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      }
    >
      <form id="form-plan" onSubmit={guardar} className="row g-2">
        <Campo etiqueta="Nombre *" className="col-md-5">
          <input className="form-control" required autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Hipopresivos 3 por semana" />
        </Campo>
        <Campo etiqueta="Disciplina" className="col-md-4">
          <select className="form-select" value={disciplinaId} onChange={(e) => setDisciplinaId(e.target.value)}>
            <option value="">Sin disciplina (general)</option>
            {disciplinas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Precio (Bs) *" className="col-6 col-md-3">
          <input className="form-control" required inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} />
        </Campo>
        <Campo etiqueta="Duración *" className="col-6 col-md-4">
          <div className="input-group">
            {unidad !== 'SinDuracion' && (
              <input className="form-control" required type="number" min={1} value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
            )}
            <select className="form-select" value={unidad} onChange={(e) => setUnidad(e.target.value as UnidadDuracion)}>
              <option value="Meses">meses</option>
              <option value="Dias">días</option>
              <option value="SinDuracion">sin duración</option>
            </select>
          </div>
          {unidad === 'SinDuracion' && <div className="form-text">Clase suelta o pase por día: se cobra pero no crea ni mueve la vigencia.</div>}
        </Campo>
        <Campo etiqueta="Descripción" className="col-md-8">
          <input className="form-control" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="3 clases por semana" />
        </Campo>

        <div className="col-12 mt-2">
          <div className="d-flex justify-content-between align-items-center mb-2 gap-2">
            <div>
              <span className="form-label small fw-semibold d-block mb-0">Horarios</span>
              <span className="form-text">
                {horarios.length === 0
                  ? 'Sin horarios: la alumna viene cuando quiere.'
                  : 'Al cobrar se elige uno.' + (disciplina?.evitarChoques ? ` En ${disciplina.nombre} las clases no pueden cruzarse (${disciplina.duracionClaseMinutos} min).` : '')}
              </span>
            </div>
            <button type="button" className="btn btn-outline-secondary btn-sm text-nowrap" onClick={nuevoHorario}>
              <Icono n="mas" t={14} /> Horario
            </button>
          </div>
          <div className="row g-2">
            {horarios.map((h, i) => (
              <div key={h.clave} className={horarios.length > 1 ? 'col-lg-6' : 'col-12'}>
                <div className="editor-horario mb-0 h-100">
                  <div className="d-flex align-items-center gap-2 mb-1">
                    <span className="small fw-semibold text-nowrap">Horario {i + 1}</span>
                    <span className="small text-secondary text-truncate flex-grow-1">{textoHorario(clasesDe(h))}</span>
                    <BotonIcono icono="basura" titulo="Quitar horario" tono="peligro" onClick={() => setHorarios((l) => l.filter((x) => x.clave !== h.clave))} />
                  </div>
                  {h.filas.map((f) => (
                    <div key={f.clave} className="d-flex align-items-center gap-2 flex-wrap mb-1">
                      <div className="dias-semana" role="group" aria-label="Días">
                        {DIAS.map((d, idx) => {
                          const dia = idx + 1
                          const activo = f.dias.includes(dia)
                          return (
                            <button
                              key={d.corto}
                              type="button"
                              title={d.largo}
                              aria-pressed={activo}
                              className={`dia ${activo ? 'activo' : ''}`}
                              onClick={() => cambiarFila(h, f.clave, (x) => ({ ...x, dias: activo ? x.dias.filter((n) => n !== dia) : [...x.dias, dia] }))}
                            >
                              {d.corto}
                            </button>
                          )
                        })}
                      </div>
                      <input
                        type="time"
                        required
                        className="form-control form-control-sm"
                        style={{ width: 112 }}
                        value={f.hora}
                        onChange={(e) => cambiarFila(h, f.clave, (x) => ({ ...x, hora: e.target.value }))}
                        aria-label="Hora"
                      />
                      {h.filas.length > 1 && (
                        <BotonIcono icono="cerrar" titulo="Quitar esta fila" onClick={() => cambiarHorario(h.clave, (x) => ({ ...x, filas: x.filas.filter((y) => y.clave !== f.clave) }))} />
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-decoration-none"
                    onClick={() => cambiarHorario(h.clave, (x) => ({ ...x, filas: [...x.filas, { clave: claveHorario(), dias: [], hora: '' }] }))}
                  >
                    + Otra hora en este horario
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  )
}

/* ------------------------------ productos ------------------------------ */
function Productos() {
  const editar = puede('catalogo.editar')
  const reponer = puede('stock.reponer')
  const [productos, recargar] = useDatos(() => api.productos(true))
  const [texto, setTexto] = useState('')
  const [filtroCat, setFiltroCat] = useState('')
  const [soloStockBajo, setSoloStockBajo] = useState(false)
  const [editando, setEditando] = useState<Producto | 'nuevo' | null>(null)
  const [reponiendo, setReponiendo] = useState<Producto | null>(null)
  const categorias = [...new Set((productos ?? []).map((p) => p.categoria).filter((c): c is string => !!c))].sort()

  const buscado = texto.trim().toLowerCase()
  const filtrados = (productos ?? []).filter((p) => {
    if (buscado && !p.nombre.toLowerCase().includes(buscado) && !(p.categoria ?? '').toLowerCase().includes(buscado)) return false
    if (filtroCat && (filtroCat === '__sin__' ? !!p.categoria : p.categoria !== filtroCat)) return false
    if (soloStockBajo && !(p.controlaStock && (p.agotado || p.stockBajo))) return false
    return true
  })
  const pag = usePaginado(filtrados)
  const cantidadStockBajo = (productos ?? []).filter((p) => p.controlaStock && (p.agotado || p.stockBajo)).length

  async function alternar(p: Producto) {
    try {
      await api.estadoProducto(p.id, !p.activo)
      avisar(p.activo ? `${p.nombre} desactivado: ya no aparece en caja` : `${p.nombre} activado`)
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  async function eliminar(p: Producto) {
    const ok = await confirmar({
      titulo: `¿Eliminar ${p.nombre}?`,
      mensaje: 'Solo se puede eliminar un producto que nunca se vendió. Si ya se vendió, desactívalo.',
      aceptar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    try {
      await api.eliminarProducto(p.id)
      avisar('Producto eliminado')
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  return (
    <section className="card">
      <div className="p-3 border-bottom d-flex flex-column gap-2">
        <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap">
          <span className="small text-secondary">Bebidas, snacks, suplementos, accesorios… Con foto y stock, el punto de venta avisa cuando algo se acaba.</span>
          {editar && (
            <button className="btn btn-primary btn-sm text-nowrap" onClick={() => setEditando('nuevo')}>
              <Icono n="mas" t={16} /> Producto
            </button>
          )}
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <Buscador tamano="sm" className="buscador-catalogo" placeholder="Buscar producto…" valor={texto} onChange={setTexto} />
          {categorias.length > 0 && (
            <select
              className="form-select form-select-sm"
              style={{ width: 'auto' }}
              value={filtroCat}
              onChange={(e) => setFiltroCat(e.target.value)}
              aria-label="Filtrar por categoría"
            >
              <option value="">Todas las categorías</option>
              {categorias.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="__sin__">Sin categoría</option>
            </select>
          )}
          {cantidadStockBajo > 0 && (
            <button
              type="button"
              className={`chip ${soloStockBajo ? 'activo' : ''}`}
              onClick={() => setSoloStockBajo((s) => !s)}
            >
              Por agotarse / agotados ({cantidadStockBajo})
            </button>
          )}
        </div>
      </div>
      {!productos ? (
        <Cargando />
      ) : (
        <div className="table-responsive">
          <table className="tabla-app">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Categoría</th>
                <th className="num">Stock</th>
                <th className="num">Precio</th>
                <th>Estado</th>
                <th className="acciones">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pag.visibles.map((p) => (
                <tr key={p.id} className={p.activo ? '' : 'anulado'}>
                  <td>
                    <div className="d-flex align-items-center gap-2">
                      {p.imagen ? <img className="miniatura" src={p.imagen} alt="" /> : <span className="miniatura">{p.nombre.slice(0, 1).toUpperCase()}</span>}
                      <span className="fw-semibold">{p.nombre}</span>
                    </div>
                  </td>
                  <td>{p.categoria ?? <span className="text-secondary">—</span>}</td>
                  <td className="num">
                    {p.controlaStock ? (
                      <span className={p.agotado ? 'text-danger fw-semibold' : p.stockBajo ? 'text-warning-emphasis fw-semibold' : ''}>
                        {p.agotado ? 'Agotado' : `${p.stock} uds.`}
                      </span>
                    ) : (
                      <span className="text-secondary small">No se controla</span>
                    )}
                  </td>
                  <td className="num fw-semibold">{bs(p.precio)}</td>
                  <td>
                    <PuntoEstado activo={p.activo} />
                  </td>
                  <td className="acciones">
                    {reponer && p.controlaStock && <BotonIcono icono="mas" titulo="Llegó mercadería (sumar stock)" tono="exito" onClick={() => setReponiendo(p)} />}
                    {editar && (
                      <>
                        <BotonIcono icono="editar" titulo="Editar" tono="aviso" onClick={() => setEditando(p)} />
                        <BotonIcono icono="encender" titulo={p.activo ? 'Desactivar' : 'Activar'} tono={p.activo ? 'normal' : 'exito'} onClick={() => alternar(p)} />
                        <BotonIcono icono="basura" titulo="Eliminar" tono="peligro" onClick={() => eliminar(p)} />
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtrados.length === 0 && <div className="p-3 small text-secondary text-center">No hay productos con ese filtro.</div>}
          {pag.pie}
        </div>
      )}
      {editando && (
        <FormProducto
          producto={editando === 'nuevo' ? undefined : editando}
          categorias={categorias}
          onCerrar={() => setEditando(null)}
          onGuardado={() => {
            setEditando(null)
            void recargar()
          }}
        />
      )}
      {reponiendo && (
        <Reponer
          producto={reponiendo}
          onCerrar={() => setReponiendo(null)}
          onListo={() => {
            setReponiendo(null)
            void recargar()
          }}
        />
      )}
    </section>
  )
}

function FormProducto({ producto, categorias, onCerrar, onGuardado }: { producto?: Producto; categorias: string[]; onCerrar: () => void; onGuardado: () => void }) {
  const [nombre, setNombre] = useState(producto?.nombre ?? '')
  const [precio, setPrecio] = useState(producto ? String(producto.precio) : '')
  const [categoria, setCategoria] = useState(producto?.categoria ?? '')
  const [controla, setControla] = useState(producto?.controlaStock ?? true)
  const [stock, setStock] = useState(producto ? String(producto.stock) : '0')
  const [foto, setFoto] = useState<string | null>(producto?.imagen ?? null)
  const [guardando, setGuardando] = useState(false)

  async function elegirFoto(archivo: File | undefined) {
    if (!archivo) return
    try {
      setFoto(await prepararFoto(archivo))
    } catch (e) {
      avisarError(e)
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    try {
      const datos = { nombre, precio: numero(precio), categoria: categoria.trim() || null, controlaStock: controla, stock: controla ? Number(stock) || 0 : 0 }
      const guardado = producto ? await api.actualizarProducto(producto.id, datos) : await api.crearProducto(datos)
      if (foto !== (producto?.imagen ?? null)) await api.imagenProducto(guardado.id, foto)
      avisar('Producto guardado')
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={producto ? 'Editar producto' : 'Nuevo producto'}
      ancho="md"
      onCerrar={onCerrar}
      pie={
        <button form="form-producto" className="btn btn-primary" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      }
    >
      <form id="form-producto" onSubmit={guardar} className="row g-2 align-items-start">
        <div className="col-sm-auto d-flex flex-sm-column align-items-center gap-2 pe-sm-2">
          {foto ? (
            <img src={foto} alt="" style={{ width: 84, height: 84, borderRadius: 12, objectFit: 'cover' }} />
          ) : (
            <span className="miniatura" style={{ width: 84, height: 84, borderRadius: 12, fontSize: '2rem' }}>
              {(nombre || '?').slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="d-flex flex-sm-column gap-1">
            <label className="btn btn-sm btn-outline-secondary mb-0">
              {foto ? 'Cambiar' : 'Subir foto'}
              <input type="file" accept="image/*" hidden onChange={(e) => void elegirFoto(e.target.files?.[0])} />
            </label>
            {foto && (
              <button type="button" className="btn btn-sm btn-link text-secondary p-0" onClick={() => setFoto(null)}>
                Quitar
              </button>
            )}
          </div>
        </div>
        <div className="col-sm">
          <div className="row g-2">
            <Campo etiqueta="Nombre *" className="col-12">
              <input className="form-control" required autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </Campo>
            <Campo etiqueta="Precio (Bs) *" className="col-6">
              <input className="form-control" required inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} />
            </Campo>
            <Campo etiqueta="Categoría" className="col-6">
              <input className="form-control" list="categorias-producto" value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Bebidas" />
              <datalist id="categorias-producto">
                {categorias.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Campo>
            <div className="col-7 d-flex flex-column justify-content-center">
              <div className="form-check form-switch">
                <input className="form-check-input" type="checkbox" id="controla" checked={controla} onChange={(e) => setControla(e.target.checked)} />
                <label className="form-check-label" htmlFor="controla">
                  Controlar stock
                </label>
              </div>
              <div className="form-text mt-0">Apágalo para cosas que no se cuentan.</div>
            </div>
            {controla && (
              <Campo etiqueta="Stock actual" className="col-5">
                <input className="form-control" type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} />
              </Campo>
            )}
          </div>
        </div>
      </form>
    </Modal>
  )
}

function Reponer({ producto, onCerrar, onListo }: { producto: Producto; onCerrar: () => void; onListo: () => void }) {
  const [cantidad, setCantidad] = useState('')
  const [guardando, setGuardando] = useState(false)
  const n = Number(cantidad) || 0
  async function guardar(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    try {
      const p = await api.reponerProducto(producto.id, Number(cantidad))
      avisar(`${p.nombre}: ahora hay ${p.stock}`)
      onListo()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }
  return (
    <Modal
      titulo={`Reponer · ${producto.nombre}`}
      ancho="sm"
      onCerrar={onCerrar}
      pie={
        <button form="form-reponer" className="btn btn-primary" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Sumar al stock'}
        </button>
      }
    >
      <form id="form-reponer" onSubmit={guardar} className="row g-2 align-items-end">
        <div className="col-6">
          <div className="p-2 border rounded small">
            <div className="text-secondary">Stock actual</div>
            <div className="fw-bold tabular">
              {producto.stock} uds. {n > 0 && <span className="text-success">→ {producto.stock + n} uds.</span>}
            </div>
          </div>
        </div>
        <Campo etiqueta="Unidades que llegaron *" className="col-6">
          <input className="form-control" type="number" min={1} required autoFocus value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
        </Campo>
        <div className="col-12 chips mt-2">
          {[6, 12, 24, 50].map((pack) => (
            <button key={pack} type="button" className={`chip ${n === pack ? 'activo' : ''}`} onClick={() => setCantidad(String(pack))}>
              +{pack} uds.
            </button>
          ))}
        </div>
      </form>
    </Modal>
  )
}
