import { useEffect, useState, type FormEvent } from 'react'
import { api, puede, sucursalActiva } from '../api'
import { ir } from '../App'
import { bs, fecha, hoyIso, limpio, numero } from '../formato'
import { Icono } from '../Icono'
import { prepararBanner, prepararFoto } from '../imagen'
import { DIAS, horaCorta, horaInput, minutos, textoHorario } from '../horarios'
import type { Banner, Clase, Disciplina, Horario, Oferta, Plan, Producto, UnidadDuracion } from '../tipos'
import { avisar, avisarError, BotonIcono, Buscador, Campo, Cargando, confirmar, Modal, PuntoEstado, useDatos, usePaginado } from '../ui'

type Pestana = 'disciplinas' | 'planes' | 'ofertas' | 'banners' | 'productos' | 'qr'

/** Catálogo: lo que se vende. Disciplinas (con su semana de clases), planes (con sus horarios) y productos (stock y foto). */
export function Catalogo({ pestanaInicial }: { pestanaInicial: string | null }) {
  const resolverPestana = (p: string | null): Pestana => (p === 'productos' || p === 'disciplinas' || p === 'ofertas' || p === 'banners' || p === 'qr' ? p : 'planes')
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
        <button className={pestana === 'ofertas' ? 'activa' : ''} onClick={() => cambiarPestana('ofertas')}>
          <Icono n="etiqueta" t={16} /> Ofertas
        </button>
        <button className={pestana === 'banners' ? 'activa' : ''} onClick={() => cambiarPestana('banners')}>
          <Icono n="qr" t={16} /> Banners
        </button>
        <button className={pestana === 'productos' ? 'activa' : ''} onClick={() => cambiarPestana('productos')}>
          <Icono n="bolsa" t={16} /> Productos
        </button>
        <button className={pestana === 'qr' ? 'activa' : ''} onClick={() => cambiarPestana('qr')}>
          <Icono n="qr" t={16} /> Página y QR
        </button>
      </div>
      {pestana === 'disciplinas' ? <Disciplinas /> : pestana === 'planes' ? <Planes /> : pestana === 'ofertas' ? <Ofertas /> : pestana === 'banners' ? <Banners /> : pestana === 'qr' ? <PaginaQr /> : <Productos />}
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
  const [foto, setFoto] = useState<string | null>(disciplina?.imagen ?? null)
  const [guardando, setGuardando] = useState(false)

  async function guardar(e: FormEvent) {
    e.preventDefault()
    const datos = { nombre: nombre.trim(), descripcion: limpio(descripcion), duracionClaseMinutos: Number(duracion), evitarChoques }
    setGuardando(true)
    try {
      const guardada = disciplina ? await api.actualizarDisciplina(disciplina.id, datos) : await api.crearDisciplina(datos)
      if (foto !== (disciplina?.imagen ?? null)) await api.imagenDisciplina(guardada.id, foto)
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
          <CampoFoto foto={foto} onCambio={setFoto} nombre={nombre} />
        </div>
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
                    <div className="fw-semibold">
                      {p.nombre} {p.esTaller && <span className="badge text-bg-info ms-1">Taller</span>}
                    </div>
                    {p.descripcion && <div className="small text-secondary">{p.descripcion}</div>}
                  </td>
                  <td>{p.disciplinaNombre ?? <span className="text-secondary">—</span>}</td>
                  <td className="small">
                    {p.esTaller ? (
                      <>
                        <div className="text-nowrap">
                          {fecha(p.fechaInicio)}
                          {p.fechaFin && p.fechaFin !== p.fechaInicio ? ` al ${fecha(p.fechaFin)}` : ''}
                        </div>
                        {p.detalleHorario && <div className="text-nowrap">{p.detalleHorario}</div>}
                        {p.cupo != null && (
                          <div className={`text-nowrap ${p.inscritos >= p.cupo ? 'text-danger' : 'text-secondary'}`}>
                            {p.inscritos} de {p.cupo} inscritos
                          </div>
                        )}
                      </>
                    ) : p.horarios.length === 0 ? (
                      <span className="text-secondary">Libre</span>
                    ) : (
                      p.horarios.map((h) => (
                        <div key={h.id} className="text-nowrap">
                          {h.texto}
                        </div>
                      ))
                    )}
                  </td>
                  <td className="text-nowrap">{p.esTaller ? 'Una vez' : p.duracionTexto}</td>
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
  const [foto, setFoto] = useState<string | null>(plan?.imagen ?? null)
  const [esTaller, setEsTaller] = useState(plan?.esTaller ?? false)
  const [fechaInicio, setFechaInicio] = useState(plan?.fechaInicio ?? '')
  const [fechaFin, setFechaFin] = useState(plan?.fechaFin ?? '')
  const [detalleHorario, setDetalleHorario] = useState(plan?.detalleHorario ?? '')
  const [cupo, setCupo] = useState(plan?.cupo ? String(plan.cupo) : '')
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
      duracionCantidad: unidad === 'SinDuracion' || esTaller ? 0 : Number(cantidad),
      duracionUnidad: esTaller ? ('SinDuracion' as const) : unidad,
      disciplinaId: disciplinaId || null,
      horarios: esTaller ? [] : horarios.map((h) => ({ id: h.id, sesiones: clasesDe(h) })),
      esTaller,
      fechaInicio: esTaller ? fechaInicio || null : null,
      fechaFin: esTaller ? fechaFin || null : null,
      detalleHorario: esTaller ? limpio(detalleHorario) : null,
      cupo: esTaller && cupo.trim() ? Number(cupo) : null,
    }
    setGuardando(true)
    try {
      const guardado = plan ? await api.actualizarPlan(plan.id, datos) : await api.crearPlan(datos)
      if (foto !== (plan?.imagen ?? null)) await api.imagenPlan(guardado.id, foto)
      avisar(esTaller ? 'Taller guardado' : 'Plan guardado')
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={plan ? (esTaller ? 'Editar taller' : 'Editar plan') : esTaller ? 'Nuevo taller' : 'Nuevo plan'}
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
        <div className="col-12">
          <div className="form-check form-switch">
            <input className="form-check-input" type="checkbox" id="esTaller" checked={esTaller} onChange={(e) => setEsTaller(e.target.checked)} />
            <label className="form-check-label" htmlFor="esTaller">
              Es un taller o curso extra
            </label>
          </div>
          <div className="form-text">Se paga una sola vez, tiene su propia fecha y puede tener cupo. No cambia la vigencia de la alumna.</div>
        </div>
        {esTaller && (
          <>
            <Campo etiqueta="Empieza *" className="col-6 col-md-3">
              <input className="form-control" type="date" required value={fechaInicio} min={plan ? undefined : hoyIso()} onChange={(e) => setFechaInicio(e.target.value)} />
            </Campo>
            <Campo etiqueta="Termina" className="col-6 col-md-3">
              <input className="form-control" type="date" value={fechaFin} min={fechaInicio || undefined} onChange={(e) => setFechaFin(e.target.value)} />
            </Campo>
            <Campo etiqueta="Día y hora" className="col-md-4">
              <input className="form-control" value={detalleHorario} onChange={(e) => setDetalleHorario(e.target.value)} placeholder="Sábado 15:00 a 18:00" maxLength={100} />
            </Campo>
            <Campo etiqueta="Cupo" className="col-md-2">
              <input className="form-control" type="number" min={1} max={1000} value={cupo} onChange={(e) => setCupo(e.target.value)} placeholder="Sin límite" />
            </Campo>
          </>
        )}
        {!esTaller && (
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
        )}
        <Campo etiqueta="Descripción" className="col-md-8">
          <input className="form-control" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="3 clases por semana" />
        </Campo>
        <div className="col-12">
          <CampoFoto foto={foto} onCambio={setFoto} nombre={nombre} />
        </div>

        {!esTaller && (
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
        )}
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

/* ------------------------------ foto (disciplinas y planes) ------------------------------ */
function CampoFoto({ foto, onCambio, nombre }: { foto: string | null; onCambio: (f: string | null) => void; nombre: string }) {
  async function elegir(archivo: File | undefined) {
    if (!archivo) return
    try {
      onCambio(await prepararFoto(archivo, 480))
    } catch (e) {
      avisarError(e)
    }
  }
  return (
    <div className="d-flex align-items-center gap-3">
      {foto ? (
        <img src={foto} alt="" style={{ width: 72, height: 72, borderRadius: 12, objectFit: 'cover' }} />
      ) : (
        <span className="miniatura" style={{ width: 72, height: 72, borderRadius: 12, fontSize: '1.8rem' }}>
          {(nombre || '?').slice(0, 1).toUpperCase()}
        </span>
      )}
      <div>
        <div className="d-flex gap-2 align-items-center">
          <label className="btn btn-sm btn-outline-secondary mb-0">
            {foto ? 'Cambiar foto' : 'Subir foto'}
            <input type="file" accept="image/*" hidden onChange={(e) => void elegir(e.target.files?.[0])} />
          </label>
          {foto && (
            <button type="button" className="btn btn-sm btn-link text-secondary p-0" onClick={() => onCambio(null)}>
              Quitar
            </button>
          )}
        </div>
        <div className="form-text mt-1">Se muestra en la página que ve el público con el QR.</div>
      </div>
    </div>
  )
}

/* ------------------------------ ofertas ------------------------------ */
function textoOferta(o: Oferta) {
  return o.tipo === 'Porcentaje' ? `${o.valor}% de descuento` : `${bs(o.valor)} de descuento`
}

function Ofertas() {
  const editar = puede('catalogo.editar')
  const [datos, recargar] = useDatos(() => Promise.all([api.ofertas(), api.planes()]))
  const [editando, setEditando] = useState<Oferta | 'nueva' | null>(null)
  const nombrePlan = new Map((datos?.[1] ?? []).map((p) => [p.id, p.nombre]))

  async function alternar(o: Oferta) {
    try {
      await api.estadoOferta(o.id, !o.activa)
      avisar(o.activa ? `${o.nombre} desactivada` : `${o.nombre} activada`)
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  async function eliminar(o: Oferta) {
    const ok = await confirmar({ titulo: `¿Eliminar la oferta ${o.nombre}?`, mensaje: 'Los cobros ya hechos no cambian.', aceptar: 'Eliminar', peligro: true })
    if (!ok) return
    try {
      await api.eliminarOferta(o.id)
      avisar('Oferta eliminada')
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  return (
    <section className="card">
      <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2 flex-wrap">
        <span className="small text-secondary">
          Se muestran en la página con el QR y, al cobrar, la caja propone el descuento cuando el cobro incluye alguno de sus planes.
        </span>
        {editar && (
          <button className="btn btn-primary btn-sm" onClick={() => setEditando('nueva')}>
            <Icono n="mas" t={16} /> Oferta
          </button>
        )}
      </div>
      {!datos ? (
        <Cargando />
      ) : datos[0].length === 0 ? (
        <div className="p-3 small text-secondary">Todavía no hay ofertas.</div>
      ) : (
        <div className="table-responsive">
          <table className="tabla-app">
            <thead>
              <tr>
                <th>Oferta</th>
                <th>Descuento</th>
                <th>Planes</th>
                <th>Fechas</th>
                <th>Estado</th>
                <th className="acciones">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {datos[0].map((o) => (
                <tr key={o.id} className={o.activa ? '' : 'anulado'}>
                  <td>
                    <div className="fw-semibold">{o.nombre}</div>
                    {o.descripcion && <div className="small text-secondary">{o.descripcion}</div>}
                  </td>
                  <td className="text-nowrap">{textoOferta(o)}</td>
                  <td className="small">{o.planIds.length === 0 ? 'Todos los planes' : o.planIds.map((i) => nombrePlan.get(i) ?? '—').join(', ')}</td>
                  <td className="small text-nowrap">{o.desde || o.hasta ? `${o.desde ? fecha(o.desde) : 'siempre'} → ${o.hasta ? fecha(o.hasta) : 'sin fin'}` : 'Siempre'}</td>
                  <td>
                    {o.vigente ? <span className="badge text-bg-success">Vigente</span> : <span className="badge text-bg-secondary">{o.activa ? 'Fuera de fecha' : 'Desactivada'}</span>}
                  </td>
                  <td className="acciones">
                    {editar && (
                      <>
                        <BotonIcono icono="editar" titulo="Editar" tono="aviso" onClick={() => setEditando(o)} />
                        <BotonIcono icono="encender" titulo={o.activa ? 'Desactivar' : 'Activar'} tono={o.activa ? 'normal' : 'exito'} onClick={() => alternar(o)} />
                        <BotonIcono icono="basura" titulo="Eliminar" tono="peligro" onClick={() => eliminar(o)} />
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editando && datos && (
        <FormOferta
          oferta={editando === 'nueva' ? undefined : editando}
          planes={datos[1].filter((p) => p.activo)}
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

function FormOferta({ oferta, planes, onCerrar, onGuardado }: { oferta?: Oferta; planes: Plan[]; onCerrar: () => void; onGuardado: () => void }) {
  const [nombre, setNombre] = useState(oferta?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(oferta?.descripcion ?? '')
  const [tipo, setTipo] = useState<'Porcentaje' | 'Monto'>(oferta?.tipo ?? 'Porcentaje')
  const [valor, setValor] = useState(oferta ? String(oferta.valor) : '')
  const [desde, setDesde] = useState(oferta?.desde ?? '')
  const [hasta, setHasta] = useState(oferta?.hasta ?? '')
  const [planIds, setPlanIds] = useState<string[]>(oferta?.planIds ?? [])
  const [guardando, setGuardando] = useState(false)

  async function guardar(e: FormEvent) {
    e.preventDefault()
    const datos = { nombre: nombre.trim(), descripcion: limpio(descripcion), tipo, valor: numero(valor), desde: desde || null, hasta: hasta || null, planIds }
    setGuardando(true)
    try {
      if (oferta) await api.actualizarOferta(oferta.id, datos)
      else await api.crearOferta(datos)
      avisar('Oferta guardada')
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={oferta ? 'Editar oferta' : 'Nueva oferta'}
      ancho="md"
      onCerrar={onCerrar}
      pie={
        <button form="form-oferta" className="btn btn-primary" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      }
    >
      <form id="form-oferta" onSubmit={guardar} className="row g-2">
        <Campo etiqueta="Nombre *" className="col-12">
          <input className="form-control" required autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Black Week" />
        </Campo>
        <Campo etiqueta="Descripción" className="col-12">
          <input className="form-control" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="20% si ya eres alumna" />
        </Campo>
        <Campo etiqueta="Descuento *" className="col-12 col-sm-6">
          <div className="input-group">
            <input className="form-control" required inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
            <select className="form-select" style={{ maxWidth: 90 }} value={tipo} onChange={(e) => setTipo(e.target.value as 'Porcentaje' | 'Monto')}>
              <option value="Porcentaje">%</option>
              <option value="Monto">Bs</option>
            </select>
          </div>
        </Campo>
        <Campo etiqueta="Desde" className="col-6 col-sm-3">
          <input className="form-control" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </Campo>
        <Campo etiqueta="Hasta" className="col-6 col-sm-3">
          <input className="form-control" type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
        </Campo>
        <div className="col-12">
          <span className="form-label small fw-semibold d-block">Planes a los que aplica</span>
          <div className="form-text mb-1">{planIds.length === 0 ? 'Ninguno marcado: aplica a todos los planes.' : `${planIds.length} marcados.`}</div>
          <div className="border rounded p-2" style={{ maxHeight: 180, overflowY: 'auto' }}>
            {planes.map((p) => (
              <div className="form-check" key={p.id}>
                <input
                  className="form-check-input"
                  type="checkbox"
                  id={`of-${p.id}`}
                  checked={planIds.includes(p.id)}
                  onChange={(e) => setPlanIds((l) => (e.target.checked ? [...l, p.id] : l.filter((x) => x !== p.id)))}
                />
                <label className="form-check-label" htmlFor={`of-${p.id}`}>
                  {p.nombre} <span className="text-secondary small">{bs(p.precio)}</span>
                </label>
              </div>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  )
}

/* ------------------------------ página pública y QR ------------------------------ */
function PaginaQr() {
  const sucursal = sucursalActiva()
  const enlace = sucursal && sucursal !== 'todas' ? `${location.origin}${location.pathname}#/info/${sucursal}` : null
  const [qr, setQr] = useState<string | null>(null)
  const [sinTelefono, setSinTelefono] = useState(false)

  useEffect(() => {
    if (sucursal && sucursal !== 'todas') api.paginaPublica(sucursal).then((p) => setSinTelefono(!p.telefono), () => {})
  }, [sucursal])

  useEffect(() => {
    setQr(null)
    if (!enlace) return
    let vigente = true
    void import('qrcode').then(({ default: QR }) =>
      QR.toDataURL(enlace, { width: 640, margin: 2, errorCorrectionLevel: 'M' }).then((url) => vigente && setQr(url)),
    )
    return () => {
      vigente = false
    }
  }, [enlace])

  if (!enlace) return <div className="alert alert-info">Elige una sucursal (arriba a la derecha): cada sucursal tiene su propia página y su propio QR.</div>

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace!)
      avisar('Enlace copiado')
    } catch {
      avisar('No se pudo copiar. Selecciona el enlace y cópialo a mano.', 'error')
    }
  }

  function imprimir() {
    if (!qr) return
    const w = window.open('', '_blank', 'width=700,height=900')
    if (!w) return avisar('El navegador bloqueó la ventana. Permite las ventanas emergentes.', 'error')
    w.document.write(
      '<!doctype html><title>QR</title><style>body{font-family:system-ui,sans-serif;text-align:center;margin:40px}' +
        'img{width:420px;max-width:90%}h1{font-size:30px;margin:0 0 6px}p{font-size:18px;color:#444}</style>' +
        '<h1>Escanea y mira nuestros planes</h1><p>Horarios, precios, talleres y ofertas</p><img src="' +
        qr +
        '" alt="QR"><script>onload=function(){print()}</' +
        'script>',
    )
    w.document.close()
  }

  return (
    <div className="row g-3">
      {sinTelefono && (
        <div className="col-12">
          <div className="alert alert-warning mb-0">
            El botón de WhatsApp de la página no aparece porque falta el teléfono. Ponlo en <a href="#/ajustes/sucursales">Configuración → Sucursales</a> (o en los datos del negocio) con el número de WhatsApp, por ejemplo 70012345.
          </div>
        </div>
      )}
      <div className="col-lg-5">
        <section className="card p-3 text-center">
          {qr ? <img src={qr} alt="Código QR de la página" style={{ width: '100%', maxWidth: 320, margin: '0 auto' }} /> : <Cargando />}
          <div className="small text-secondary mt-2 text-break">{enlace}</div>
          <div className="d-flex gap-2 justify-content-center flex-wrap mt-3">
            <button className="btn btn-primary btn-sm" onClick={copiar}>
              Copiar enlace
            </button>
            <a className="btn btn-outline-secondary btn-sm" href={qr ?? '#'} download="qr-planes.png" aria-disabled={!qr}>
              Descargar QR
            </a>
            <button className="btn btn-outline-secondary btn-sm" onClick={imprimir} disabled={!qr}>
              Imprimir cartel
            </button>
            <a className="btn btn-outline-secondary btn-sm" href={enlace} target="_blank" rel="noreferrer">
              Abrir
            </a>
          </div>
          <p className="form-text mt-3 mb-0">
            La página muestra, de esta sucursal: disciplinas con foto, planes, horarios y precios, talleres con fecha y cupo, y las ofertas vigentes. Se actualiza sola cuando cambias el catálogo.
          </p>
        </section>
      </div>
      <div className="col-lg-7">
        <section className="card p-2">
          <div className="small text-secondary px-2 pb-2">Así la ve el público:</div>
          <iframe title="Vista previa" src={enlace} style={{ width: '100%', height: 560, border: 0, borderRadius: 8 }} />
        </section>
      </div>
    </div>
  )
}

/* ------------------------------ banners (afiches de la página pública) ------------------------------ */
function Banners() {
  const editar = puede('catalogo.editar')
  const [lista, recargar] = useDatos(() => api.banners())
  const [subiendo, setSubiendo] = useState(false)
  const [editando, setEditando] = useState<Banner | null>(null)

  async function subir(archivos: FileList | null) {
    if (!archivos?.length) return
    setSubiendo(true)
    try {
      for (const archivo of Array.from(archivos)) {
        const titulo = archivo.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Banner'
        await api.crearBanner({ titulo, imagen: await prepararBanner(archivo) })
      }
      avisar('Banner agregado')
      void recargar()
    } catch (e) {
      avisarError(e)
    } finally {
      setSubiendo(false)
    }
  }

  async function mover(i: number, delta: number) {
    if (!lista) return
    const ids = lista.map((b) => b.id)
    const j = i + delta
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
    try {
      await api.ordenarBanners(ids)
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  async function alternar(b: Banner) {
    try {
      await api.estadoBanner(b.id, !b.activo)
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  async function eliminar(b: Banner) {
    if (!(await confirmar({ titulo: `¿Eliminar el banner ${b.titulo}?`, mensaje: 'Deja de verse en la página pública.', aceptar: 'Eliminar', peligro: true }))) return
    try {
      await api.eliminarBanner(b.id)
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  async function renombrar(b: Banner, titulo: string) {
    try {
      await api.actualizarBanner(b.id, { titulo: titulo.trim(), imagen: null })
      setEditando(null)
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  return (
    <section className="card">
      <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2 flex-wrap">
        <span className="small text-secondary">Afiches como los de Instagram (horarios, precios, promos). Se ven arriba en la página del QR, en este orden.</span>
        {editar && (
          <label className={`btn btn-primary btn-sm mb-0 ${subiendo ? 'disabled' : ''}`}>
            <Icono n="mas" t={16} /> {subiendo ? 'Subiendo…' : 'Subir imágenes'}
            <input type="file" accept="image/*" multiple hidden onChange={(e) => void subir(e.target.files)} />
          </label>
        )}
      </div>
      {!lista ? (
        <Cargando />
      ) : lista.length === 0 ? (
        <div className="p-3 small text-secondary">Todavía no hay banners.</div>
      ) : (
        <div className="p-3 d-grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
          {lista.map((b, i) => (
            <div key={b.id} className={`border rounded overflow-hidden ${b.activo ? '' : 'opacity-50'}`}>
              <img src={b.imagen} alt={b.titulo} style={{ width: '100%', height: 220, objectFit: 'cover', objectPosition: 'top' }} />
              <div className="p-2">
                {editando?.id === b.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void renombrar(b, editando.titulo)
                    }}
                  >
                    <input className="form-control form-control-sm" autoFocus required maxLength={80} value={editando.titulo} onChange={(e) => setEditando({ ...editando, titulo: e.target.value })} onBlur={() => setEditando(null)} />
                  </form>
                ) : (
                  <div className="small fw-semibold text-truncate" title={b.titulo}>
                    {b.titulo} {!b.activo && <span className="badge text-bg-secondary">Oculto</span>}
                  </div>
                )}
                {editar && (
                  <div className="d-flex gap-1 mt-1">
                    <BotonIcono icono="arriba" titulo="Subir" onClick={() => mover(i, -1)} />
                    <BotonIcono icono="abajo" titulo="Bajar" onClick={() => mover(i, 1)} />
                    <BotonIcono icono="editar" titulo="Cambiar título" tono="aviso" onClick={() => setEditando(b)} />
                    <BotonIcono icono="encender" titulo={b.activo ? 'Ocultar' : 'Mostrar'} tono={b.activo ? 'normal' : 'exito'} onClick={() => alternar(b)} />
                    <BotonIcono icono="basura" titulo="Eliminar" tono="peligro" onClick={() => eliminar(b)} />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
