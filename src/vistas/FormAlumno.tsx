import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { limpio } from '../formato'
import type { Alumno, GuardarAlumno } from '../tipos'
import { avisar, avisarError, Campo, Modal } from '../ui'

/** Alta o edición de un alumno. Lo usan Alumnos y Cobrar ("crear y elegir"). */
export function FormAlumno({ alumno, nombreInicial = '', onGuardado, onCerrar }: { alumno?: Alumno; nombreInicial?: string; onGuardado: (a: Alumno) => void; onCerrar: () => void }) {
  const [f, setF] = useState({
    nombre: alumno?.nombre ?? nombreInicial,
    ci: alumno?.ci ?? '',
    telefono: alumno?.telefono ?? '',
    email: alumno?.email ?? '',
    razonSocial: alumno?.razonSocial ?? '',
    nit: alumno?.nit ?? '',
    notas: alumno?.notas ?? '',
  })
  const [guardando, setGuardando] = useState(false)
  const cambiar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function guardar(e: FormEvent) {
    e.preventDefault()
    const datos: GuardarAlumno = {
      nombre: f.nombre.trim(),
      ci: limpio(f.ci),
      telefono: limpio(f.telefono),
      email: limpio(f.email),
      razonSocial: limpio(f.razonSocial),
      nit: limpio(f.nit),
      notas: limpio(f.notas),
    }
    setGuardando(true)
    try {
      const guardado = alumno ? await api.actualizarAlumno(alumno.id, datos) : await api.crearAlumno(datos)
      avisar(alumno ? 'Datos actualizados' : `${guardado.nombre} registrado/a`)
      onGuardado(guardado)
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={alumno ? 'Editar alumno' : 'Nuevo alumno'}
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-outline-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" form="form-alumno" className="btn btn-primary" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      }
    >
      <form id="form-alumno" onSubmit={guardar} className="row g-2">
        <Campo etiqueta="Nombre completo *" className="col-sm-7">
          <input className="form-control" required autoFocus value={f.nombre} onChange={cambiar('nombre')} />
        </Campo>
        <Campo etiqueta="Celular" className="col-6 col-sm-5">
          <input className="form-control" inputMode="tel" value={f.telefono} onChange={cambiar('telefono')} placeholder="70000000" />
        </Campo>
        <Campo etiqueta="CI" className="col-6 col-sm-4">
          <input className="form-control" inputMode="numeric" value={f.ci} onChange={cambiar('ci')} />
        </Campo>
        <Campo etiqueta="Email" className="col-sm-8">
          <input className="form-control" type="email" value={f.email} onChange={cambiar('email')} />
        </Campo>
        <Campo etiqueta="Razón social (factura)" className="col-7">
          <input className="form-control" value={f.razonSocial} onChange={cambiar('razonSocial')} placeholder="Opcional (usa el nombre)" />
        </Campo>
        <Campo etiqueta="NIT (factura)" className="col-5">
          <input className="form-control" inputMode="numeric" value={f.nit} onChange={cambiar('nit')} placeholder="Opcional (usa CI)" />
        </Campo>
        <Campo etiqueta="Notas" className="col-12">
          <textarea className="form-control" rows={2} value={f.notas} onChange={cambiar('notas')} placeholder="Ej.: embarazo de 20 semanas, lesión de rodilla…" />
        </Campo>
      </form>
    </Modal>
  )
}
