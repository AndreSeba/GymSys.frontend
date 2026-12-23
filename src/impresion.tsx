import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { api, getSesion, puede } from './api'
import { ir } from './App'
import { bs, enlaceWhatsApp, ESTADO, fecha, fechaHora, hora, NOMBRE_MEDIO } from './formato'
import { Icono } from './Icono'
import type { Alumno, EstadoMembresia, ReporteTurno, Ticket } from './tipos'
import { avisar, avisarError, Campo, Modal } from './ui'
import { aplicarPlantillaAlumno, getConfigWhatsApp, plantillaPorEstado, suscribirConfigWhatsApp, textoTicketWhatsApp, VARIABLES_WHATSAPP } from './whatsapp'

/* Impresión en impresora térmica (80 mm) desde el navegador: se dibuja el comprobante en #zona-impresion
   y se llama a window.print(). El CSS de @media print oculta todo lo demás. */

export function imprimir(contenido: React.ReactNode) {
  const zona = document.getElementById('zona-impresion')!
  const raiz = createRoot(zona)
  flushSync(() => raiz.render(contenido))
  const limpiar = () => {
    raiz.unmount()
    window.removeEventListener('afterprint', limpiar)
  }
  window.addEventListener('afterprint', limpiar)
  window.print()
}

/** Trae el ticket de un cobro desde la API y lo manda a imprimir. */
export async function reimprimirTicket(id: string) {
  try {
    const t = await api.ticket(id)
    imprimir(<TicketCobro t={t} />)
  } catch (e) {
    avisarError(e)
  }
}

/** Botón para enviar el comprobante por WhatsApp. Si el alumno ya tiene celular, abre WhatsApp en 1 toque;
 *  si no (o si es venta de mostrador), permite escribir el número ahí mismo. */
export function BotonWhatsAppTicket({ ticket, telefonoInicial }: { ticket: Ticket; telefonoInicial?: string | null }) {
  const config = useSyncExternalStore(suscribirConfigWhatsApp, getConfigWhatsApp)
  const telBase = ticket.alumnoTelefono ?? telefonoInicial ?? ''
  const [pidiendo, setPidiendo] = useState(false)
  const [telefono, setTelefono] = useState(telBase)
  const mensaje = textoTicketWhatsApp(ticket, config)
  const waDirecto = enlaceWhatsApp(telBase, mensaje)

  function enviarManual(e: FormEvent) {
    e.preventDefault()
    const url = enlaceWhatsApp(telefono, mensaje)
    if (!url) return avisar('Escribe un número de celular válido', 'error')
    window.open(url, '_blank', 'noopener,noreferrer')
    setPidiendo(false)
  }

  if (waDirecto && !pidiendo) {
    return (
      <a className="btn btn-outline-success" href={waDirecto} target="_blank" rel="noreferrer" title="Enviar comprobante por WhatsApp">
        <Icono n="whatsapp" t={18} /> WhatsApp
      </a>
    )
  }

  if (pidiendo) {
    return (
      <form onSubmit={enviarManual} className="d-flex align-items-center gap-1 w-100">
        <input
          className="form-control form-control-sm"
          inputMode="tel"
          autoFocus
          placeholder="Celular (ej. 70000000)"
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
        />
        <button type="submit" className="btn btn-sm btn-success text-nowrap">
          <Icono n="whatsapp" t={16} /> Enviar
        </button>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPidiendo(false)} aria-label="Cancelar">
          <Icono n="cerrar" t={14} />
        </button>
      </form>
    )
  }

  return (
    <button type="button" className="btn btn-outline-success" onClick={() => setPidiendo(true)} title="Enviar comprobante por WhatsApp">
      <Icono n="whatsapp" t={18} /> WhatsApp
    </button>
  )
}

/** Modal para enviar un mensaje de WhatsApp a un alumno eligiendo el criterio/plantilla o editando el texto antes de enviarlo. */
export function ModalWhatsAppAlumno({ alumno, onCerrar }: { alumno: Alumno; onCerrar: () => void }) {
  const config = useSyncExternalStore(suscribirConfigWhatsApp, getConfigWhatsApp)
  const gimnasio = getSesion()?.usuario.gimnasioNombre ?? ''
  const [indiceMembresia, setIndiceMembresia] = useState(0)
  const membresia = alumno.membresias[indiceMembresia] ?? alumno.membresias[0] ?? null
  const estadoBase = membresia?.estado ?? alumno.estado

  const criterios = [
    { id: `estado:${estadoBase}`, titulo: `Según estado (${ESTADO[estadoBase].texto})`, plantilla: plantillaPorEstado(estadoBase, config) },
    ...(['PorVencer', 'Vencido', 'AlDia', 'SinPlan'] as EstadoMembresia[])
      .filter((e) => e !== estadoBase)
      .map((e) => ({ id: `estado:${e}`, titulo: ESTADO[e].texto, plantilla: plantillaPorEstado(e, config) })),
    ...config.extras.map((ex) => ({ id: `extra:${ex.id}`, titulo: ex.titulo, plantilla: ex.texto })),
  ]

  const [criterioId, setCriterioId] = useState(criterios[0]!.id)
  const [telefono, setTelefono] = useState(alumno.telefono ?? '')
  const [mensaje, setMensaje] = useState(() => aplicarPlantillaAlumno(criterios[0]!.plantilla, alumno, gimnasio, membresia))

  function elegirCriterio(id: string, nuevaMembresia = membresia) {
    setCriterioId(id)
    const c = criterios.find((x) => x.id === id) ?? criterios[0]!
    setMensaje(aplicarPlantillaAlumno(c.plantilla, alumno, gimnasio, nuevaMembresia))
  }

  function elegirMembresia(idx: number) {
    setIndiceMembresia(idx)
    const m = alumno.membresias[idx] ?? null
    const c = criterios.find((x) => x.id === criterioId) ?? criterios[0]!
    setMensaje(aplicarPlantillaAlumno(c.plantilla, alumno, gimnasio, m))
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    const url = enlaceWhatsApp(telefono, mensaje.trim())
    if (!url) return avisar('Escribe un número de celular válido', 'error')
    if (!mensaje.trim()) return avisar('Escribe un mensaje para enviar', 'error')
    window.open(url, '_blank', 'noopener,noreferrer')
    onCerrar()
  }

  return (
    <Modal
      titulo={`WhatsApp para ${alumno.nombre}`}
      onCerrar={onCerrar}
      pie={
        <>
          {puede('ajustes.negocio') && (
            <button
              type="button"
              className="btn btn-link btn-sm text-secondary text-decoration-none me-auto px-0"
              onClick={() => {
                onCerrar()
                ir('ajustes', 'whatsapp')
              }}
            >
              <Icono n="ajustes" t={15} /> Configurar plantillas
            </button>
          )}
          <button type="button" className="btn btn-outline-secondary" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" form="form-wa-alumno" className="btn btn-success d-inline-flex align-items-center gap-1">
            <Icono n="whatsapp" t={18} /> Abrir WhatsApp
          </button>
        </>
      }
    >
      <form id="form-wa-alumno" onSubmit={enviar} className="row g-2">
        {alumno.membresias.length > 1 && (
          <div className="col-12">
            <div className="small fw-semibold mb-1">Disciplina / plan de referencia</div>
            <div className="chips">
              {alumno.membresias.map((m, idx) => (
                <button
                  key={`${m.disciplina}-${idx}`}
                  type="button"
                  className={`chip ${indiceMembresia === idx ? 'activo' : ''}`}
                  onClick={() => elegirMembresia(idx)}
                >
                  {m.disciplina}: {m.plan}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="col-sm-8">
          <div className="small fw-semibold mb-1">Criterio del mensaje</div>
          <div className="chips">
            {criterios.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`chip ${criterioId === c.id ? 'activo' : ''}`}
                onClick={() => elegirCriterio(c.id)}
              >
                {c.titulo}
              </button>
            ))}
          </div>
        </div>

        <Campo etiqueta="Celular *" className="col-sm-4">
          <input
            className="form-control form-control-sm"
            inputMode="tel"
            required
            placeholder="70000000"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
          />
        </Campo>

        <Campo etiqueta="Mensaje (puedes editarlo antes de enviar)" className="col-12">
          <textarea
            className="form-control"
            rows={3}
            required
            autoFocus={!!telefono}
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
          />
        </Campo>

        <div className="col-12 d-flex flex-wrap gap-1 align-items-center">
          <span className="small text-secondary me-1">Insertar:</span>
          {VARIABLES_WHATSAPP.map((v) => (
            <button
              key={v.codigo}
              type="button"
              className="btn btn-sm btn-outline-secondary py-0 px-2"
              style={{ fontSize: '0.73rem' }}
              title={v.descripcion}
              onClick={() => {
                const dato = aplicarPlantillaAlumno(v.codigo, alumno, gimnasio, membresia)
                setMensaje((m) => `${m}${m.endsWith(' ') || !m ? '' : ' '}${dato}`)
              }}
            >
              {aplicarPlantillaAlumno(v.codigo, alumno, gimnasio, membresia)}
            </button>
          ))}
        </div>
      </form>
    </Modal>
  )
}

export function TicketCobro({ t }: { t: Ticket }) {
  const ancho = t.gimnasio.anchoMm || 80
  return (
    <div className="papel" style={{ width: `${ancho - 8}mm`, fontSize: ancho < 70 ? 10 : undefined }}>
      {/* el tamaño de la hoja sigue al ancho del rollo configurado (58 u 80 mm) */}
      <style>{`@media print { @page { size: ${ancho}mm auto; margin: 0; } }`}</style>
      <div className="centro">
        <div className="titulo">{t.gimnasio.nombre}</div>
        {t.gimnasio.sucursal && <div className="negrita">Sucursal {t.gimnasio.sucursal}</div>}
        {t.gimnasio.direccion && <div>{t.gimnasio.direccion}</div>}
        {t.gimnasio.telefono && <div>Tel. {t.gimnasio.telefono}</div>}
        {t.gimnasio.nit && <div>NIT {t.gimnasio.nit}</div>}
        {t.gimnasio.encabezadoTicket && <div className="chico">{t.gimnasio.encabezadoTicket}</div>}
      </div>
      <div className="raya" />
      <div className="centro negrita">NOTA DE VENTA N° {t.numero}</div>
      {t.anulado && <div className="anulado-papel">ANULADO</div>}
      <div className="centro">{fechaHora(t.fecha)}</div>
      <div>Atendió: {t.cajero}</div>
      {t.alumno && <div>Alumno/a: {t.alumno}</div>}
      <div className="raya" />
      {t.lineas.map((l, i) => (
        <div key={i} className="linea-ticket">
          <div className="fila">
            <span>
              {l.cantidad > 1 ? `${l.cantidad} × ` : ''}
              {l.descripcion}
            </span>
            <span>{bs(l.subtotal)}</span>
          </div>
          {l.horario && <div className="chico">Horario: {l.horario}</div>}
          {l.vigenciaDesde && t.gimnasio.mostrarVigencia && (
            <div className="chico">
              Vigencia: {fecha(l.vigenciaDesde)} al {fecha(l.vigenciaHasta)}
            </div>
          )}
        </div>
      ))}
      <div className="raya" />
      {t.descuento > 0 && (
        <>
          <div className="fila">
            <span>Subtotal</span>
            <span>{bs(t.subtotal)}</span>
          </div>
          <div className="fila">
            <span>Descuento{t.descuentoMotivo ? ` (${t.descuentoMotivo})` : ''}</span>
            <span>-{bs(t.descuento)}</span>
          </div>
        </>
      )}
      <div className="fila total">
        <span>TOTAL</span>
        <span>{bs(t.total)}</span>
      </div>
      {t.pagos.map((p) => (
        <div key={p.medio} className="fila">
          <span>{NOMBRE_MEDIO[p.medio]}</span>
          <span>{bs(p.monto)}</span>
        </div>
      ))}
      {t.esDeuda && (
        <div className="fila negrita">
          <span>{(t.saldo ?? 0) > 0 ? 'QUEDA DEBIENDO' : 'DEUDA PAGADA'}</span>
          <span>{bs((t.saldo ?? 0) > 0 ? t.saldo! : t.total)}</span>
        </div>
      )}
      {t.esDeuda && (t.saldo ?? 0) > 0 && t.pagaraEl && <div className="fila">Paga el {fecha(t.pagaraEl)}</div>}
      {t.requiereFactura && (
        <>
          <div className="raya" />
          <div className="chico">
            Factura a nombre de: {t.facturaRazonSocial} · NIT/CI {t.facturaNit}
            {t.numeroFactura ? ` · Factura N° ${t.numeroFactura}` : ' · (se entrega aparte)'}
          </div>
        </>
      )}
      <div className="raya" />
      <div className="centro chico">Este comprobante no es una factura.</div>
      {t.gimnasio.pieTicket && <div className="centro">{t.gimnasio.pieTicket}</div>}
    </div>
  )
}

export function ReporteCierre({ r }: { r: ReporteTurno }) {
  const t = r.turno
  return (
    <div className="papel">
      <div className="centro titulo">{r.gimnasio}</div>
      {t.sucursal && <div className="centro negrita">Sucursal {t.sucursal}</div>}
      <div className="centro negrita">{t.abierto ? 'CORTE PARCIAL DE CAJA' : 'CIERRE DE CAJA'}</div>
      <div className="raya" />
      <div>Abrió: {t.abiertoPor}</div>
      <div>{fechaHora(t.abiertoEn)}</div>
      {t.cerradoEn && (
        <>
          <div>Cerró: {t.cerradoPor}</div>
          <div>{fechaHora(t.cerradoEn)}</div>
        </>
      )}
      <div className="raya" />
      <div className="fila">
        <span>Cobros</span>
        <span>{t.cantidadCobros}</span>
      </div>
      <div className="fila">
        <span>Efectivo</span>
        <span>{bs(t.totalEfectivo)}</span>
      </div>
      <div className="fila">
        <span>QR</span>
        <span>{bs(t.totalQr)}</span>
      </div>
      {t.totalTarjeta > 0 && (
        <div className="fila">
          <span>Tarjeta</span>
          <span>{bs(t.totalTarjeta)}</span>
        </div>
      )}
      <div className="fila total">
        <span>TOTAL</span>
        <span>{bs(t.total)}</span>
      </div>
      <div className="raya" />
      <div className="fila">
        <span>Monto inicial</span>
        <span>{bs(t.montoInicial)}</span>
      </div>
      <div className="fila">
        <span>+ Cobrado en efectivo</span>
        <span>{bs(t.totalEfectivo)}</span>
      </div>
      {t.totalGastos > 0 && (
        <div className="fila">
          <span>− Gastos</span>
          <span>{bs(t.totalGastos)}</span>
        </div>
      )}
      {t.totalRetiros > 0 && (
        <div className="fila">
          <span>− Retiros</span>
          <span>{bs(t.totalRetiros)}</span>
        </div>
      )}
      <div className="fila negrita">
        <span>Efectivo esperado</span>
        <span>{bs(t.efectivoEsperado)}</span>
      </div>
      {t.efectivoContado !== null && (
        <>
          <div className="fila">
            <span>Efectivo contado</span>
            <span>{bs(t.efectivoContado)}</span>
          </div>
          <div className="fila negrita">
            <span>Diferencia</span>
            <span>{bs(t.diferencia ?? 0)}</span>
          </div>
        </>
      )}
      {t.observacion && <div className="chico">Obs.: {t.observacion}</div>}
      {r.egresos.some((e) => !e.anulado) && (
        <>
          <div className="raya" />
          <div className="negrita">EGRESOS</div>
          {r.egresos
            .filter((e) => !e.anulado)
            .map((e) => (
              <div key={e.id} className="fila chico">
                <span>
                  {hora(e.fecha)} {e.tipo === 'Retiro' ? 'Retiro' : 'Gasto'}: {e.concepto}
                </span>
                <span>{bs(e.monto)}</span>
              </div>
            ))}
        </>
      )}
      <div className="raya" />
      <div className="firma">Firma</div>
    </div>
  )
}
