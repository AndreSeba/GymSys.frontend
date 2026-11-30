import { api, getSesion, puede } from '../api'
import type { Alumno } from '../tipos'
import { avisar, avisarError, confirmar } from '../ui'
import { enlaceWhatsAppAlumno } from '../whatsapp'

/** Arma el enlace de WhatsApp para un alumno con la plantilla configurada por el usuario según su estado. */
export function whatsappAlumno(a: Alumno, gimnasio = getSesion()?.usuario.gimnasioNombre ?? ''): string | null {
  return enlaceWhatsAppAlumno(a, gimnasio)
}

/** Acciones comunes sobre un alumno (las usan la tabla y la ficha). */
export function useAccionesAlumno(onCambio: () => void) {
  const esAdmin = puede('alumnos.eliminar')
  const puedeEditar = puede('alumnos.editar')
  const gimnasio = getSesion()?.usuario.gimnasioNombre ?? ''

  async function cambiarEstado(a: Alumno) {
    const ok = await confirmar({
      titulo: a.activo ? `¿Dar de baja a ${a.nombre}?` : `¿Reactivar a ${a.nombre}?`,
      mensaje: a.activo ? 'Deja de aparecer en la lista y no se le pueden cobrar planes. Su historial se conserva.' : undefined,
      aceptar: a.activo ? 'Dar de baja' : 'Reactivar',
    })
    if (!ok) return
    try {
      const r = await api.estadoAlumno(a.id, !a.activo)
      avisar(r.activo ? 'Alumno reactivado' : 'Alumno dado de baja')
      onCambio()
    } catch (e) {
      avisarError(e)
    }
  }

  async function eliminar(a: Alumno): Promise<boolean> {
    const ok = await confirmar({
      titulo: `¿Eliminar a ${a.nombre}?`,
      mensaje: 'Solo se puede eliminar a quien nunca pagó (por ejemplo, un registro por error). Si tiene pagos, dalo de baja.',
      aceptar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return false
    try {
      await api.eliminarAlumno(a.id)
      avisar('Alumno eliminado')
      onCambio()
      return true
    } catch (e) {
      avisarError(e)
      return false
    }
  }

  const whatsapp = (a: Alumno) => whatsappAlumno(a, gimnasio)

  return { esAdmin, puedeEditar, cambiarEstado, eliminar, whatsapp }
}
