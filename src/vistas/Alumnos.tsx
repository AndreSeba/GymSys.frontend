import { useEffect, useState } from 'react'
import { api, puede } from '../api'
import { ir } from '../App'
import { ESTADO, exportarCsv, fecha, hoyIso, textoVencimiento } from '../formato'
import { Icono } from '../Icono'
import { ModalWhatsAppAlumno } from '../impresion'
import type { Alumno, EstadoMembresia } from '../tipos'
import { avisarError, BotonIcono, Buscador, Cargando, EstadoBadge, usePaginado, Vacio } from '../ui'
import { useAccionesAlumno } from './accionesAlumno'
import { FichaAlumno } from './FichaAlumno'
import { ImportarAlumnos } from './ImportarAlumnos'
import { FormAlumno } from './FormAlumno'

const FILTROS: (EstadoMembresia | null)[] = [null, 'AlDia', 'PorVencer', 'Vencido', 'SinPlan']

function leerEstadoFiltro(param: string | null): EstadoMembresia | null {
  if (!param?.startsWith('estado:')) return null
  const e = param.slice('estado:'.length) as EstadoMembresia
  return FILTROS.includes(e) ? e : null
}

export function Alumnos({ alumnoId }: { alumnoId: string | null }) {
  // #/alumnos/importar abre el asistente de Excel; #/alumnos/estado:Vencido filtra la lista; #/alumnos/{id} abre la ficha.
  if (alumnoId === 'importar') return <ImportarAlumnos />
  const filtroInicial = leerEstadoFiltro(alumnoId)
  if (alumnoId && !filtroInicial) return <FichaAlumno id={alumnoId} />
  return <ListaAlumnos estadoInicial={filtroInicial} />
}

function ListaAlumnos({ estadoInicial }: { estadoInicial: EstadoMembresia | null }) {
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<EstadoMembresia | null>(estadoInicial)
  const [deBaja, setDeBaja] = useState(false)
  const [lista, setLista] = useState<Alumno[] | null>(null)
  const [editando, setEditando] = useState<Alumno | 'nuevo' | null>(null)
  const [waAlumno, setWaAlumno] = useState<Alumno | null>(null)
  const [version, setVersion] = useState(0)
  const recargar = () => setVersion((v) => v + 1)
  const { esAdmin, puedeEditar, cambiarEstado, eliminar } = useAccionesAlumno(recargar)
  const pag = usePaginado(lista ?? [], 25)

  useEffect(() => {
    setEstado(estadoInicial)
  }, [estadoInicial])

  useEffect(() => {
    const id = setTimeout(() => api.alumnos(texto.trim(), estado, deBaja).then(setLista, avisarError), texto ? 250 : 0)
    return () => clearTimeout(id)
  }, [texto, estado, deBaja, version])

  const cambiarFiltroEstado = (f: EstadoMembresia | null) => {
    setEstado(f)
    ir('alumnos', f ? `estado:${f}` : undefined)
  }

  function exportar() {
    if (!lista || lista.length === 0) return
    exportarCsv(
      `alumnos-${hoyIso()}`,
      ['Nombre', 'CI', 'Celular', 'Email', 'Estado', 'Planes y horarios', 'Vigente desde', 'Vigente hasta', 'Días restantes', 'Razón social', 'NIT', 'Notas', 'Activo'],
      lista.map((a) => [
        a.nombre,
        a.ci,
        a.telefono,
        a.email,
        ESTADO[a.estado].texto,
        a.membresias.map((m) => `${m.plan}${m.horario ? ` (${m.horario})` : ''}`).join(' | ') || a.planActualNombre,
        a.vigenteDesde ? fecha(a.vigenteDesde) : null,
        a.vigenteHasta ? fecha(a.vigenteHasta) : null,
        a.diasRestantes,
        a.razonSocial,
        a.nit,
        a.notas,
        a.activo ? 'Sí' : 'No',
      ]),
    )
  }

  return (
    <div>
      <div className="d-flex align-items-center justify-content-between mb-3 gap-2 flex-wrap">
        <h1 className="titulo-pagina">Alumnos</h1>
        <div className="d-flex gap-2 flex-wrap">
          {lista && lista.length > 0 && (
            <button className="btn btn-outline-secondary" onClick={exportar} title="Descargar lista en Excel (.csv)">
              <Icono n="descargar" /> <span className="d-none d-sm-inline">Exportar Excel</span>
            </button>
          )}
          {puede('alumnos.importar') && (
            <a className="btn btn-outline-secondary" href="#/alumnos/importar">
              <Icono n="documento" /> <span className="d-none d-sm-inline">Importar Excel</span>
            </a>
          )}
          {puedeEditar && (
            <button className="btn btn-primary" onClick={() => setEditando('nuevo')}>
              <Icono n="mas" /> Nuevo alumno
            </button>
          )}
        </div>
      </div>

      <div className="card p-3 mb-3">
        <Buscador className="mb-2" placeholder="Buscar por nombre, CI o celular…" valor={texto} onChange={setTexto} />
        <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap">
          <div className="chips">
            {FILTROS.map((f) => (
              <button key={f ?? 'todos'} className={`chip ${estado === f ? 'activo' : ''}`} onClick={() => cambiarFiltroEstado(f)}>
                {f ? ESTADO[f].texto : 'Todos'}
              </button>
            ))}
          </div>
          <div className="form-check form-switch small mb-0">
            <input className="form-check-input" type="checkbox" id="deBaja" checked={deBaja} onChange={(e) => setDeBaja(e.target.checked)} />
            <label className="form-check-label" htmlFor="deBaja">
              Incluir dados de baja
            </label>
          </div>
        </div>
      </div>

      {!lista ? (
        <Cargando />
      ) : lista.length === 0 ? (
        <section className="card">
          <Vacio>No hay alumnos con ese filtro.</Vacio>
        </section>
      ) : (
        <div className="tabla-contenedor">
          <table className="tabla-app">
            <thead>
              <tr>
                <th>Alumno</th>
                <th>CI</th>
                <th>Celular</th>
                <th>Plan y horario</th>
                <th>Vigencia</th>
                <th>Estado</th>
                <th className="acciones">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pag.visibles.map((a) => (
                <tr key={a.id} className={a.activo ? '' : 'anulado'}>
                  <td>
                    <a className="fw-semibold text-body text-decoration-none" href={`#/alumnos/${a.id}`}>
                      {a.nombre}
                    </a>
                    {a.esNuevo && <span className="badge rounded-pill text-bg-info ms-2">Nuevo</span>}
                    {!a.activo && <span className="badge rounded-pill text-bg-dark ms-2">De baja</span>}
                  </td>
                  <td className="tabular">{a.ci ?? '—'}</td>
                  <td className="tabular">{a.telefono ?? '—'}</td>
                  <td>
                    {a.membresias.length === 0 && <span className="text-secondary">—</span>}
                    {a.membresias.map((m) => (
                      <div key={m.disciplina} className={m.estado === 'Vencido' && a.membresias.length > 1 ? 'text-secondary mb-1' : 'mb-1'}>
                        {m.plan}
                        {m.horario && <div className="small text-secondary">{m.horario}</div>}
                      </div>
                    ))}
                  </td>
                  <td className="small">
                    {a.membresias.length === 0 ? (
                      <span className="text-secondary">Sin membresía</span>
                    ) : (
                      a.membresias.map((m) => (
                        <div key={m.disciplina} className="mb-1">
                          <span className="tabular">
                            {fecha(m.vigenteDesde)} – {fecha(m.vigenteHasta)}
                          </span>
                          <div className="text-secondary">{textoVencimiento(m.estado, m.diasRestantes, m.vigenteHasta).replace(/ \(.*\)/, '')}</div>
                        </div>
                      ))
                    )}
                  </td>
                  <td>
                    <EstadoBadge estado={a.estado} />
                  </td>
                  <td className="acciones">
                    <BotonIcono icono="ojo" titulo="Ver ficha" onClick={() => ir('alumnos', a.id)} />
                    {puedeEditar && <BotonIcono icono="editar" titulo="Editar datos" tono="aviso" onClick={() => setEditando(a)} />}
                    {puede('cobros.crear') && <BotonIcono icono="cobrar" titulo="Cobrar" tono="exito" disabled={!a.activo} onClick={() => ir('cobrar', a.id)} />}
                    <BotonIcono icono="whatsapp" titulo="Escribir por WhatsApp" tono="exito" onClick={() => setWaAlumno(a)} />
                    {puedeEditar && <BotonIcono icono="encender" titulo={a.activo ? 'Dar de baja' : 'Reactivar'} onClick={() => cambiarEstado(a)} />}
                    {esAdmin && <BotonIcono icono="basura" titulo="Eliminar" tono="peligro" onClick={() => eliminar(a)} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pag.pie}
        </div>
      )}

      {waAlumno && <ModalWhatsAppAlumno alumno={waAlumno} onCerrar={() => setWaAlumno(null)} />}

      {editando && (
        <FormAlumno
          alumno={editando === 'nuevo' ? undefined : editando}
          onCerrar={() => setEditando(null)}
          onGuardado={(a) => {
            const eraNuevo = editando === 'nuevo'
            setEditando(null)
            recargar()
            if (eraNuevo) ir('alumnos', a.id)
          }}
        />
      )}
    </div>
  )
}
