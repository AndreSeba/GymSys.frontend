import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { fechaHora } from '../formato'
import { Icono } from '../Icono'
import { avisar, avisarError, BotonIcono, Campo, Cargando, confirmar, Modal, PuntoEstado, useDatos, usePaginado, Vacio } from '../ui'

/** Panel del dueño de la plataforma: alta y suspensión de gimnasios. */
export function Plataforma() {
  const [gimnasios, recargar] = useDatos(() => api.gimnasios())
  const pag = usePaginado(gimnasios ?? [])
  const [alta, setAlta] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [f, setF] = useState({ nombre: '', adminNombre: '', adminNombreUsuario: '', adminEmail: '', adminContrasena: '' })

  async function crear(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    try {
      await api.altaGimnasio(f)
      avisar(`${f.nombre} dado de alta`)
      setAlta(false)
      setF({ nombre: '', adminNombre: '', adminNombreUsuario: '', adminEmail: '', adminContrasena: '' })
      void recargar()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  async function alternar(id: string, activo: boolean) {
    if (!activo && !(await confirmar({ titulo: '¿Suspender este gimnasio?', mensaje: 'Todo su equipo pierde el acceso al instante. Sus datos se conservan.', aceptar: 'Suspender', peligro: true })))
      return
    try {
      await api.estadoGimnasio(id, activo)
      avisar(activo ? 'Gimnasio reactivado' : 'Gimnasio suspendido')
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  return (
    <div>
      <div className="d-flex align-items-center justify-content-between mb-3">
        <h1 className="titulo-pagina">Gimnasios</h1>
        <button className="btn btn-primary" onClick={() => setAlta(true)}>
          <Icono n="mas" /> Nuevo gimnasio
        </button>
      </div>
      <section className="card">
        {!gimnasios ? (
          <Cargando />
        ) : gimnasios.length === 0 ? (
          <Vacio>Todavía no hay gimnasios.</Vacio>
        ) : (
          <div className="table-responsive">
            <table className="tabla-app">
              <thead>
                <tr>
                  <th>Gimnasio</th>
                  <th className="num">Alumnos</th>
                  <th className="num">Usuarios</th>
                  <th>Alta</th>
                  <th>Último cobro</th>
                  <th>Estado</th>
                  <th className="acciones">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {pag.visibles.map((g) => (
                  <tr key={g.id} className={g.activo ? '' : 'anulado'}>
                    <td className="fw-semibold">{g.nombre}</td>
                    <td className="num">{g.alumnos}</td>
                    <td className="num">{g.usuarios}</td>
                    <td className="small">{fechaHora(g.creadoEn)}</td>
                    <td className="small">{g.ultimoCobro ? fechaHora(g.ultimoCobro) : '—'}</td>
                    <td>
                      <PuntoEstado activo={g.activo} si="Activo" no="Suspendido" color={g.activo ? '#198754' : '#dc3545'} />
                    </td>
                    <td className="acciones">
                      <BotonIcono
                        icono="encender"
                        titulo={g.activo ? 'Suspender (corta el acceso al instante)' : 'Reactivar'}
                        tono={g.activo ? 'peligro' : 'exito'}
                        onClick={() => alternar(g.id, !g.activo)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pag.pie}
      </section>

      {alta && (
        <Modal
          titulo="Nuevo gimnasio"
          ancho="md"
          onCerrar={() => setAlta(false)}
          pie={
            <button form="form-gimnasio" className="btn btn-primary" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Dar de alta'}
            </button>
          }
        >
          <form id="form-gimnasio" onSubmit={crear} className="row g-2">
            <Campo etiqueta="Nombre del gimnasio *" className="col-sm-6">
              <input className="form-control" required autoFocus value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} />
            </Campo>
            <Campo etiqueta="Administrador/a *" className="col-sm-6">
              <input className="form-control" required value={f.adminNombre} onChange={(e) => setF({ ...f, adminNombre: e.target.value })} placeholder="Primer usuario" />
            </Campo>
            <Campo etiqueta="Usuario (para entrar) *" className="col-sm-6" ayuda="3 a 30 letras, números, punto o guion.">
              <input className="form-control" required autoCapitalize="none" value={f.adminNombreUsuario} onChange={(e) => setF({ ...f, adminNombreUsuario: e.target.value })} />
            </Campo>
            <Campo etiqueta="Correo electrónico *" className="col-sm-6">
              <input className="form-control" required type="email" value={f.adminEmail} onChange={(e) => setF({ ...f, adminEmail: e.target.value })} />
            </Campo>
            <Campo etiqueta="Contraseña inicial *" className="col-sm-6" ayuda="Mínimo 10, con mayúsculas, minúsculas y números.">
              <input className="form-control" required minLength={10} type="password" autoComplete="new-password" value={f.adminContrasena} onChange={(e) => setF({ ...f, adminContrasena: e.target.value })} />
            </Campo>
          </form>
        </Modal>
      )}
    </div>
  )
}
