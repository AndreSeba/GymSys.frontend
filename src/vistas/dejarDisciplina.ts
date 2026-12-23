import { api } from '../api'
import { fecha } from '../formato'
import type { Alumno, Membresia } from '../tipos'
import { avisar, avisarError, confirmar } from '../ui'

/** "Ya no viene a esta disciplina": oculta una vigencia vencida (por ejemplo, pasó de Embarazo a Postparto o a TRX)
 *  para que no siga saliendo como vencida ni avisando. No borra el historial: si vuelve a pagarla, reaparece. */
export async function dejarDisciplina(alumno: Alumno, m: Membresia): Promise<Alumno | null> {
  const ok = await confirmar({
    titulo: `¿${alumno.nombre} ya no viene a ${m.disciplina}?`,
    mensaje: `Su ${m.plan} venció el ${fecha(m.vigenteHasta)}. Deja de salir como vencido y en los avisos. Sus pagos quedan en el historial y, si vuelve a pagar ${m.disciplina}, reaparece.`,
    aceptar: 'Sí, ya no viene',
  })
  if (!ok) return null
  try {
    const nuevo = await api.dejarDisciplina(alumno.id, m.disciplinaId)
    avisar(`${m.disciplina} quitada de ${alumno.nombre}`)
    return nuevo
  } catch (e) {
    avisarError(e)
    return null
  }
}
