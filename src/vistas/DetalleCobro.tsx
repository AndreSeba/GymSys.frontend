import { useEffect, useState, type FormEvent } from 'react'
import { api, enModoTodas, puede } from '../api'
import { bs, fechaHora, hora } from '../formato'
import { Icono } from '../Icono'
import { BotonWhatsAppTicket, imprimir, reimprimirTicket, TicketCobro } from '../impresion'
import type { CobroResumen, Ticket } from '../tipos'
import { avisar, avisarError, BotonIcono, Cargando, Campo, Modal, usePaginado } from '../ui'

/** Tabla compartida de cobros (usada en Caja y en Ventas > Historial). */
export function TablaCobros({
  cobros,
  onVer,
  mostrarCajero = false,
  soloHora = false,
  porPagina = 10,
}: {
  cobros: CobroResumen[]
  onVer: (id: string) => void
  mostrarCajero?: boolean
  soloHora?: boolean
  porPagina?: number
}) {
  const puedeAnular = puede('cobros.anular')
  const pag = usePaginado(cobros, porPagina)
  const verSucursal = enModoTodas()

  return (
    <div className="table-responsive">
      <table className="tabla-app">
        <thead>
          <tr>
            <th>{soloHora ? 'Hora' : 'N°'}</th>
            <th>{soloHora ? 'N°' : 'Fecha'}</th>
            <th>Alumno</th>
            <th>Detalle</th>
            <th>Medio</th>
            {mostrarCajero && <th>Cobró</th>}
            {verSucursal && <th>Sucursal</th>}
            <th className="num">Total</th>
            <th className="acciones">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {pag.visibles.map((c) => (
            <tr key={c.id} className={c.anulado ? 'anulado' : ''}>
              {soloHora ? (
                <>
                  <td className="small tabular">{hora(c.fecha)}</td>
                  <td className="tabular fw-semibold">{c.numero}</td>
                </>
              ) : (
                <>
                  <td className="tabular fw-semibold">{c.numero}</td>
                  <td className="small">{fechaHora(c.fecha)}</td>
                </>
              )}
              <td className="small">
                {c.alumno ?? <span className="text-secondary">Mostrador</span>}
                {c.anulado && <span className="badge text-bg-danger ms-1">Anulado</span>}
                {!c.anulado && c.esDeuda && (c.saldo ?? 0) > 0 && <span className="badge text-bg-warning ms-1">Debe</span>}
                {!c.anulado && c.requiereFactura && !c.numeroFactura && <span className="badge text-bg-warning ms-1">Factura</span>}
              </td>
              <td className="small text-secondary tachado">{c.detalle}</td>
              <td className="small">{c.medios || '—'}</td>
              {mostrarCajero && <td className="small">{c.cajero}</td>}
              {verSucursal && <td className="small">{c.sucursal ?? '—'}</td>}
              <td className="num fw-semibold tachado">{bs(c.total)}</td>
              <td className="acciones">
                <BotonIcono icono="ojo" titulo="Ver detalle" onClick={() => onVer(c.id)} />
                <BotonIcono icono="imprimir" titulo="Reimprimir ticket" onClick={() => void reimprimirTicket(c.id)} />
                {puedeAnular && c.sePuedeAnular && <BotonIcono icono="prohibido" titulo="Anular" tono="peligro" onClick={() => onVer(c.id)} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {pag.pie}
    </div>
  )
}

/** Ver un cobro (el mismo ticket que se imprime), reimprimirlo y, si se puede, anularlo.
 *  Anular: solo administración y solo cobros del turno de caja abierto (lo valida el servidor). */
export function DetalleCobro({ id, onCerrar, onCambio }: { id: string; onCerrar: () => void; onCambio?: () => void }) {
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [anulando, setAnulando] = useState(false)
  const puedeAnular = puede('cobros.anular')

  useEffect(() => {
    api.ticket(id).then(setTicket, (e) => {
      avisarError(e)
      onCerrar()
    })
  }, [id, onCerrar])

  return (
    <Modal
      titulo={ticket ? `Cobro N° ${ticket.numero}` : 'Cobro'}
      ancho="sm"
      onCerrar={onCerrar}
      pie={
        ticket && (
          <>
            {puedeAnular && ticket.sePuedeAnular && (
              <button className="btn btn-outline-danger me-auto" onClick={() => setAnulando(true)}>
                <Icono n="prohibido" t={16} /> Anular
              </button>
            )}
            <BotonWhatsAppTicket ticket={ticket} />
            <button className="btn btn-primary" onClick={() => imprimir(<TicketCobro t={ticket} />)}>
              <Icono n="imprimir" t={16} /> Imprimir
            </button>
          </>
        )
      }
    >
      {!ticket ? (
        <Cargando />
      ) : (
        <>
          {ticket.anulado && (
            <div className="alert alert-danger py-2 small">
              <strong>Anulado</strong> por {ticket.anuladoPor}. Motivo: {ticket.motivoAnulacion}
            </div>
          )}
          {!ticket.anulado && !ticket.sePuedeAnular && puedeAnular && (
            <div className="small text-secondary mb-2">Este cobro es de un turno de caja ya cerrado: no se puede anular.</div>
          )}
          <div className="vista-papel">
            <TicketCobro t={ticket} />
          </div>
        </>
      )}
      {anulando && ticket && (
        <AnularCobro
          numero={ticket.numero}
          onCerrar={() => setAnulando(false)}
          onAnular={async (motivo) => {
            try {
              setTicket(await api.anularCobro(ticket.id, motivo))
              setAnulando(false)
              avisar(`Cobro N° ${ticket.numero} anulado`)
              onCambio?.()
            } catch (e) {
              avisarError(e)
            }
          }}
        />
      )}
    </Modal>
  )
}

const MOTIVOS_ANULACION = ['Cobro duplicado', 'Se equivocó de plan', 'Error en medio de pago', 'Devolución']

function AnularCobro({ numero, onCerrar, onAnular }: { numero: number; onCerrar: () => void; onAnular: (motivo: string) => Promise<void> }) {
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  async function enviar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    await onAnular(motivo.trim())
    setEnviando(false)
  }
  return (
    <Modal
      titulo={`Anular cobro N° ${numero}`}
      ancho="md"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="btn btn-outline-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button form="form-anular" className="btn btn-danger" disabled={enviando || !motivo.trim()}>
            {enviando ? 'Anulando…' : 'Anular cobro'}
          </button>
        </>
      }
    >
      <form id="form-anular" onSubmit={enviar} className="d-flex flex-column gap-2">
        <div className="small text-secondary">
          Deja de contar en caja, devuelve el stock y restaura la vigencia anterior del alumno. No se puede deshacer.
        </div>
        <Campo etiqueta="Motivo *">
          <input className="form-control" required autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: cobro duplicado, se equivocó de plan" />
        </Campo>
        <div className="chips">
          {MOTIVOS_ANULACION.map((m) => (
            <button key={m} type="button" className={`chip ${motivo === m ? 'activo' : ''}`} onClick={() => setMotivo(m)}>
              {m}
            </button>
          ))}
        </div>
      </form>
    </Modal>
  )
}
