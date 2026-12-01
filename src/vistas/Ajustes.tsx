import { useEffect, useState, type FormEvent } from 'react'
import { api, getSesion, puede, refrescarSesion, sucursalActiva } from '../api'
import { setApariencia, textoSobre } from '../apariencia'
import { ir } from '../App'
import { limpio } from '../formato'
import { Icono } from '../Icono'
import { prepararFoto } from '../imagen'
import { TicketCobro } from '../impresion'
import type { AjustesNegocio, Alumno, Apariencia, Comprobante, DatosNegocio, PermisoInfo, RolGimnasio, Sucursal, Tema, Ticket, Usuario } from '../tipos'
import { avisar, avisarError, BotonIcono, Campo, Cargando, confirmar, Modal, PuntoEstado, useDatos, usePaginado } from '../ui'
import {
  aplicarPlantillaAlumno,
  getConfigWhatsApp,
  setConfigWhatsApp,
  textoTicketWhatsApp,
  VARIABLES_WHATSAPP,
  WHATSAPP_PREDETERMINADO,
  type ConfigWhatsApp,
} from '../whatsapp'

/* Ajustes: solo configuración del negocio (lo que se toca de vez en cuando). Lo del día a día está en Catálogo y Ventas. */

const SECCIONES = [
  { id: 'negocio', texto: 'Negocio', icono: 'tienda', permiso: 'ajustes.negocio' },
  { id: 'apariencia', texto: 'Apariencia', icono: 'paleta', permiso: 'ajustes.negocio' },
  { id: 'comprobante', texto: 'Comprobante', icono: 'factura', permiso: 'ajustes.negocio' },
  { id: 'whatsapp', texto: 'WhatsApp', icono: 'whatsapp', permiso: 'ajustes.negocio' },
  { id: 'usuarios', texto: 'Usuarios', icono: 'usuario', permiso: 'usuarios.gestionar' },
  { id: 'roles', texto: 'Roles y permisos', icono: 'escudo', permiso: 'usuarios.gestionar' },
  { id: 'sucursales', texto: 'Sucursales', icono: 'edificio', permiso: 'sucursales.gestionar' },
] as const
type Seccion = (typeof SECCIONES)[number]['id']

export function Ajustes({ pestanaInicial }: { pestanaInicial: string | null }) {
  const visibles = SECCIONES.filter((s) => puede(s.permiso))
  const resolverSeccion = (p: string | null): Seccion => visibles.find((s) => s.id === p)?.id ?? visibles[0]!.id
  const [seccion, setSeccion] = useState<Seccion>(() => resolverSeccion(pestanaInicial))
  const necesitaNegocio = puede('ajustes.negocio')
  const [ajustes, recargar] = useDatos<AjustesNegocio | null>(() => (necesitaNegocio ? api.ajustesNegocio() : Promise.resolve(null)))

  useEffect(() => {
    setSeccion(resolverSeccion(pestanaInicial))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pestanaInicial])

  const cambiarSeccion = (s: Seccion) => {
    setSeccion(s)
    ir('ajustes', s === visibles[0]?.id ? undefined : s)
  }

  return (
    <div>
      <h1 className="titulo-pagina mb-3">Ajustes</h1>
      <div className="pestanas-ficha">
        {visibles.map((s) => (
          <button key={s.id} className={seccion === s.id ? 'activa' : ''} onClick={() => cambiarSeccion(s.id)}>
            <Icono n={s.icono} t={16} /> {s.texto}
          </button>
        ))}
      </div>
      {(seccion === 'negocio' || seccion === 'apariencia' || seccion === 'comprobante' || seccion === 'whatsapp') &&
        (!ajustes ? (
          <Cargando />
        ) : seccion === 'negocio' ? (
          <FormNegocio inicial={ajustes.datos} onGuardado={() => void recargar()} />
        ) : seccion === 'apariencia' ? (
          <FormApariencia inicial={ajustes.apariencia} onGuardado={() => void recargar()} />
        ) : seccion === 'comprobante' ? (
          <FormComprobante inicial={ajustes.comprobante} negocio={ajustes.datos} onGuardado={() => void recargar()} />
        ) : (
          <FormWhatsApp negocio={ajustes.datos} comprobante={ajustes.comprobante} />
        ))}
      {seccion === 'usuarios' && <Usuarios />}
      {seccion === 'roles' && <Roles />}
      {seccion === 'sucursales' && <Sucursales />}
    </div>
  )
}

/* ------------------------------ negocio ------------------------------ */
function FormNegocio({ inicial, onGuardado }: { inicial: DatosNegocio; onGuardado: () => void }) {
  const [d, setD] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const cambiar = (k: keyof DatosNegocio) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value })
  async function guardar(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    try {
      await api.guardarDatosNegocio({ nombre: d.nombre.trim(), nit: limpio(d.nit), direccion: limpio(d.direccion), telefono: limpio(d.telefono) })
      avisar('Datos del negocio guardados')
      void refrescarSesion() // el nombre del gimnasio sale en la barra
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }
  return (
    <form className="card p-3" onSubmit={guardar} style={{ maxWidth: 620 }}>
      <p className="small text-secondary">Salen en el ticket y en la barra de la app.</p>
      <div className="row g-3">
        <Campo etiqueta="Nombre del gimnasio *" className="col-12">
          <input className="form-control" required value={d.nombre} onChange={cambiar('nombre')} />
        </Campo>
        <Campo etiqueta="NIT" className="col-6">
          <input className="form-control" value={d.nit ?? ''} onChange={cambiar('nit')} />
        </Campo>
        <Campo etiqueta="Teléfono" className="col-6">
          <input className="form-control" value={d.telefono ?? ''} onChange={cambiar('telefono')} />
        </Campo>
        <Campo etiqueta="Dirección" className="col-12">
          <input className="form-control" value={d.direccion ?? ''} onChange={cambiar('direccion')} />
        </Campo>
        <div className="col-12">
          <button className="btn btn-primary" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </form>
  )
}

/* ------------------------------ apariencia ------------------------------ */
const COLORES_SUGERIDOS = ['#F5C400', '#E91E63', '#7C3AED', '#2563EB', '#0EA5A4', '#16A34A', '#EA580C', '#111111']
const TEMAS: { id: Tema; texto: string; detalle: string }[] = [
  { id: 'Automatico', texto: 'Automático', detalle: 'Sigue al celular o la computadora' },
  { id: 'Claro', texto: 'Claro', detalle: 'Fondo blanco' },
  { id: 'Oscuro', texto: 'Oscuro', detalle: 'Fondo negro' },
]

function FormApariencia({ inicial, onGuardado }: { inicial: Apariencia; onGuardado: () => void }) {
  const [a, setA] = useState(inicial)
  const [guardando, setGuardando] = useState(false)

  async function elegirLogo(archivo: File | undefined) {
    if (!archivo) return
    try {
      setA({ ...a, logo: await prepararFoto(archivo, 256) })
    } catch (e) {
      avisarError(e)
    }
  }

  async function guardar() {
    setGuardando(true)
    try {
      const r = await api.guardarApariencia(a)
      setApariencia(r.apariencia) // se aplica al instante en toda la app
      avisar('Apariencia guardada')
      onGuardado()
    } catch (e) {
      avisarError(e)
    } finally {
      setGuardando(false)
    }
  }

  const sobre = textoSobre(/^#[0-9a-f]{6}$/i.test(a.colorMarca) ? a.colorMarca : '#F5C400')
  return (
    <div className="row g-3">
      <div className="col-lg-7">
        <div className="card p-3 mb-3">
          <div className="fw-semibold mb-2">Logo</div>
          <div className="d-flex align-items-center gap-3">
            {a.logo ? (
              <img src={a.logo} alt="" style={{ width: 72, height: 72, borderRadius: 14, objectFit: 'cover', background: '#fff' }} />
            ) : (
              <span className="miniatura" style={{ width: 72, height: 72, borderRadius: 14 }}>
                <Icono n="pesa" t={30} />
              </span>
            )}
            <div className="d-flex flex-column gap-1">
              <label className="btn btn-sm btn-outline-secondary mb-0">
                {a.logo ? 'Cambiar logo' : 'Subir logo'}
                <input type="file" accept="image/*" hidden onChange={(e) => void elegirLogo(e.target.files?.[0])} />
              </label>
              {a.logo && (
                <button className="btn btn-sm btn-link text-secondary p-0 text-start" onClick={() => setA({ ...a, logo: null })}>
                  Quitar logo
                </button>
              )}
              <span className="small text-secondary">Se ve en la barra de la app. Mejor cuadrado.</span>
            </div>
          </div>
        </div>

        <div className="card p-3 mb-3">
          <div className="fw-semibold mb-2">Color de marca</div>
          <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
            {COLORES_SUGERIDOS.map((c) => (
              <button
                key={c}
                type="button"
                className="muestra-color"
                style={{ background: c, outline: a.colorMarca.toUpperCase() === c ? `3px solid ${c}` : undefined, outlineOffset: 2 }}
                onClick={() => setA({ ...a, colorMarca: c })}
                aria-label={`Usar ${c}`}
                title={c}
              />
            ))}
            <label className="d-flex align-items-center gap-2 ms-2 small">
              Otro:
              <input type="color" className="form-control form-control-color" value={a.colorMarca} onChange={(e) => setA({ ...a, colorMarca: e.target.value.toUpperCase() })} />
            </label>
          </div>
          <span className="small text-secondary">El texto sobre el color se pone negro o blanco solo, para que siempre se lea.</span>
        </div>

        <div className="card p-3 mb-3">
          <div className="fw-semibold mb-2">Tema</div>
          <div className="row g-2">
            {TEMAS.map((t) => (
              <div key={t.id} className="col-4">
                <button type="button" className={`boton-item w-100 ${a.tema === t.id ? 'elegido' : ''}`} style={{ minHeight: 64 }} onClick={() => setA({ ...a, tema: t.id })}>
                  <span className="nombre">{t.texto}</span>
                  <span className="detalle">{t.detalle}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
        <button className="btn btn-primary" disabled={guardando} onClick={guardar}>
          {guardando ? 'Guardando…' : 'Guardar apariencia'}
        </button>
      </div>

      <div className="col-lg-5">
        <div className="card p-3">
          <div className="kpi-etiqueta mb-2">Vista previa</div>
          <div className="d-flex align-items-center gap-2 p-2 rounded mb-3" style={{ background: '#111' }}>
            {a.logo ? (
              <img src={a.logo} alt="" style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover', background: '#fff' }} />
            ) : (
              <span className="d-grid" style={{ width: 32, height: 32, borderRadius: 8, background: a.colorMarca, color: sobre, placeItems: 'center' }}>
                <Icono n="pesa" t={18} />
              </span>
            )}
            <span className="text-white small fw-semibold">Así se ve la barra</span>
          </div>
          <button type="button" className="btn w-100 mb-2 fw-semibold" style={{ background: a.colorMarca, color: sobre, borderColor: a.colorMarca }}>
            Cobrar Bs 300,00
          </button>
          <div className="d-flex gap-2">
            <span className="badge rounded-pill" style={{ background: a.colorMarca, color: sobre }}>
              Pestaña activa
            </span>
            <span className="badge rounded-pill text-bg-success">Al día</span>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------ comprobante ------------------------------ */
function FormComprobante({ inicial, negocio, onGuardado }: { inicial: Comprobante; negocio: DatosNegocio; onGuardado: () => void }) {
  const [c, setC] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  async function guardar(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    try {
      await api.guardarComprobante({ ...c, encabezado: limpio(c.encabezado), pie: limpio(c.pie) })
      avisar('Comprobante guardado')
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }
  const ejemplo: Ticket = {
    id: 'ejemplo',
    numero: 123,
    fecha: new Date().toISOString(),
    cajero: getSesion()?.usuario.nombre ?? 'Caja',
    alumno: 'Alumno de ejemplo',
    lineas: [
      { descripcion: 'Hipopresivos 3 por semana', cantidad: 1, precioUnitario: 300, subtotal: 300, vigenciaDesde: '2026-12-01', vigenciaHasta: '2026-12-31', horario: 'Lun, Mié y Vie 7:00' },
      { descripcion: 'Agua 600 ml', cantidad: 2, precioUnitario: 5, subtotal: 10, vigenciaDesde: null, vigenciaHasta: null, horario: null },
    ],
    subtotal: 310,
    descuento: 0,
    descuentoMotivo: null,
    total: 310,
    pagos: [{ medio: 'Qr', monto: 310 }],
    requiereFactura: false,
    facturaRazonSocial: null,
    facturaNit: null,
    numeroFactura: null,
    gimnasio: { ...negocio, encabezadoTicket: limpio(c.encabezado), pieTicket: limpio(c.pie), anchoMm: c.anchoMm, mostrarVigencia: c.mostrarVigencia },
    anulado: false,
    motivoAnulacion: null,
    anuladoPor: null,
    sePuedeAnular: false,
  }
  return (
    <div className="row g-3">
      <form className="col-lg-6" onSubmit={guardar}>
        <div className="card p-3">
          <div className="row g-3">
            <Campo etiqueta="Texto arriba del ticket" className="col-12" ayuda="Por ejemplo: horario de atención o una frase.">
              <input className="form-control" value={c.encabezado ?? ''} onChange={(e) => setC({ ...c, encabezado: e.target.value })} />
            </Campo>
            <Campo etiqueta="Mensaje al pie" className="col-12">
              <input className="form-control" value={c.pie ?? ''} onChange={(e) => setC({ ...c, pie: e.target.value })} />
            </Campo>
            <div className="col-12">
              <div className="small fw-semibold mb-1">Ancho del papel</div>
              <div className="chips">
                {[58, 80].map((mm) => (
                  <button type="button" key={mm} className={`chip ${c.anchoMm === mm ? 'activo' : ''}`} onClick={() => setC({ ...c, anchoMm: mm })}>
                    {mm} mm
                  </button>
                ))}
              </div>
              <div className="form-text">Mira en tu impresora térmica de qué ancho es el rollo.</div>
            </div>
            <div className="col-12 form-check form-switch ms-2">
              <input className="form-check-input" type="checkbox" id="vig" checked={c.mostrarVigencia} onChange={(e) => setC({ ...c, mostrarVigencia: e.target.checked })} />
              <label className="form-check-label" htmlFor="vig">
                Mostrar la vigencia del plan (del … al …)
              </label>
            </div>
            <div className="col-12">
              <button className="btn btn-primary" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      </form>
      <div className="col-lg-6">
        <div className="kpi-etiqueta mb-2">Vista previa</div>
        <div className="vista-papel">
          <TicketCobro t={ejemplo} />
        </div>
      </div>
    </div>
  )
}

/* ------------------------------ whatsapp ------------------------------ */
type CampoPlantilla = 'porVencer' | 'vencido' | 'alDia' | 'sinPlan' | 'comprobanteSaludo' | `extra:${number}`

function FormWhatsApp({ negocio, comprobante }: { negocio: DatosNegocio; comprobante: Comprobante }) {
  const [w, setW] = useState<ConfigWhatsApp>(() => getConfigWhatsApp())
  const [campoActivo, setCampoActivo] = useState<CampoPlantilla>('porVencer')
  const [vistaPrevia, setVistaPrevia] = useState<'porVencer' | 'vencido' | 'alDia' | 'sinPlan' | 'comprobante' | `extra:${number}`>('porVencer')

  function insertarVariable(codigo: string) {
    if (campoActivo.startsWith('extra:')) {
      const idx = Number(campoActivo.slice('extra:'.length))
      setW((actual) => ({
        ...actual,
        extras: actual.extras.map((ex, i) => (i === idx ? { ...ex, texto: `${ex.texto}${ex.texto.endsWith(' ') || !ex.texto ? '' : ' '}${codigo}` } : ex)),
      }))
      return
    }
    const k = campoActivo as 'porVencer' | 'vencido' | 'alDia' | 'sinPlan' | 'comprobanteSaludo'
    setW((actual) => ({ ...actual, [k]: `${actual[k]}${actual[k].endsWith(' ') || !actual[k] ? '' : ' '}${codigo}` }))
  }

  function agregarExtra() {
    const idx = w.extras.length
    setW({
      ...w,
      extras: [...w.extras, { id: `extra-${Date.now()}`, titulo: `Plantilla ${idx + 1}`, texto: 'Hola {nombre}, te escribimos de {gimnasio}.' }],
    })
    setCampoActivo(`extra:${idx}`)
    setVistaPrevia(`extra:${idx}`)
  }

  function quitarExtra(idx: number) {
    setW({ ...w, extras: w.extras.filter((_, i) => i !== idx) })
    setCampoActivo('porVencer')
    setVistaPrevia('porVencer')
  }

  function guardar(e: FormEvent) {
    e.preventDefault()
    const limpia: ConfigWhatsApp = {
      ...w,
      porVencer: w.porVencer.trim() || WHATSAPP_PREDETERMINADO.porVencer,
      vencido: w.vencido.trim() || WHATSAPP_PREDETERMINADO.vencido,
      alDia: w.alDia.trim() || WHATSAPP_PREDETERMINADO.alDia,
      sinPlan: w.sinPlan.trim() || WHATSAPP_PREDETERMINADO.sinPlan,
      comprobanteSaludo: w.comprobanteSaludo.trim() || WHATSAPP_PREDETERMINADO.comprobanteSaludo,
      extras: w.extras
        .map((ex) => ({ ...ex, titulo: ex.titulo.trim(), texto: ex.texto.trim() }))
        .filter((ex) => ex.titulo && ex.texto),
    }
    setW(limpia)
    setConfigWhatsApp(limpia)
    avisar('Mensajes de WhatsApp guardados')
  }

  async function restaurar() {
    const ok = await confirmar({
      titulo: '¿Restaurar mensajes predeterminados?',
      mensaje: 'Se volverán a cargar las plantillas originales de WhatsApp.',
      aceptar: 'Restaurar',
    })
    if (!ok) return
    setW(WHATSAPP_PREDETERMINADO)
    setConfigWhatsApp(WHATSAPP_PREDETERMINADO)
    avisar('Mensajes restaurados')
  }

  const alumnoEjemplo: Pick<Alumno, 'nombre' | 'planActualNombre' | 'vigenteDesde' | 'vigenteHasta' | 'estado' | 'diasRestantes' | 'membresias'> = {
    nombre: 'Ana Pérez',
    planActualNombre: 'Hipopresivos 3 por semana',
    vigenteDesde: '2026-11-05',
    vigenteHasta: '2026-12-04',
    estado: vistaPrevia === 'vencido' ? 'Vencido' : vistaPrevia === 'alDia' ? 'AlDia' : vistaPrevia === 'sinPlan' ? 'SinPlan' : 'PorVencer',
    diasRestantes: vistaPrevia === 'vencido' ? -3 : vistaPrevia === 'alDia' ? 18 : vistaPrevia === 'sinPlan' ? null : 4,
    membresias:
      vistaPrevia === 'sinPlan'
        ? []
        : [
            {
              disciplinaId: 'd1',
              disciplina: 'Hipopresivos',
              planId: 'p1',
              plan: 'Hipopresivos 3 por semana',
              horarioId: 'h1',
              horario: 'Lun, Mié y Vie 7:00',
              vigenteDesde: '2026-11-05',
              vigenteHasta: '2026-12-04',
              estado: vistaPrevia === 'vencido' ? 'Vencido' : vistaPrevia === 'alDia' ? 'AlDia' : 'PorVencer',
              diasRestantes: vistaPrevia === 'vencido' ? -3 : vistaPrevia === 'alDia' ? 18 : 4,
            },
          ],
  }

  const ticketEjemplo: Ticket = {
    id: 'ejemplo',
    numero: 123,
    fecha: new Date().toISOString(),
    cajero: getSesion()?.usuario.nombre ?? 'Caja',
    alumno: 'Ana Pérez',
    lineas: [
      { descripcion: 'Hipopresivos 3 por semana', cantidad: 1, precioUnitario: 300, subtotal: 300, vigenciaDesde: '2026-12-01', vigenciaHasta: '2026-12-31', horario: 'Lun, Mié y Vie 7:00' },
      { descripcion: 'Agua 600 ml', cantidad: 2, precioUnitario: 5, subtotal: 10, vigenciaDesde: null, vigenciaHasta: null, horario: null },
    ],
    subtotal: 310,
    descuento: 0,
    descuentoMotivo: null,
    total: 310,
    pagos: [{ medio: 'Qr', monto: 310 }],
    requiereFactura: false,
    facturaRazonSocial: null,
    facturaNit: null,
    numeroFactura: null,
    gimnasio: { ...negocio, encabezadoTicket: comprobante.encabezado, pieTicket: comprobante.pie, anchoMm: comprobante.anchoMm, mostrarVigencia: comprobante.mostrarVigencia },
    anulado: false,
    motivoAnulacion: null,
    anuladoPor: null,
    sePuedeAnular: false,
  }

  const textoPrevia = (() => {
    if (vistaPrevia === 'comprobante') return textoTicketWhatsApp(ticketEjemplo, w)
    if (vistaPrevia.startsWith('extra:')) {
      const idx = Number(vistaPrevia.slice('extra:'.length))
      return aplicarPlantillaAlumno(w.extras[idx]?.texto ?? '', alumnoEjemplo, negocio.nombre)
    }
    const clave = vistaPrevia as 'porVencer' | 'vencido' | 'alDia' | 'sinPlan'
    return aplicarPlantillaAlumno(w[clave], alumnoEjemplo, negocio.nombre)
  })()

  return (
    <div className="row g-3">
      <form className="col-lg-7" onSubmit={guardar}>
        <div className="card p-3 mb-3">
          <div className="fw-semibold mb-1">Variables dinámicas</div>
          <div className="small text-secondary mb-2">
            Toca cualquier etiqueta para insertarla en el mensaje que estás editando. Al enviar el WhatsApp, se reemplaza sola por los datos reales del alumno.
          </div>
          <div className="chips">
            {VARIABLES_WHATSAPP.map((v) => (
              <button
                key={v.codigo}
                type="button"
                className="chip"
                title={v.descripcion}
                onClick={() => insertarVariable(v.codigo)}
              >
                + {v.codigo}
              </button>
            ))}
          </div>
        </div>

        <div className="card p-3 mb-3">
          <div className="fw-semibold mb-1">Mensajes según el estado del alumno</div>
          <div className="small text-secondary mb-3">
            Se eligen automáticamente según la vigencia del alumno cuando tocas el botón de WhatsApp en Inicio, Alumnos o en su Ficha.
          </div>
          <div className="d-flex flex-column gap-3">
            <Campo etiqueta="Por vencer (próximos 5 días)">
              <textarea
                className="form-control"
                rows={2}
                value={w.porVencer}
                onFocus={() => {
                  setCampoActivo('porVencer')
                  setVistaPrevia('porVencer')
                }}
                onChange={(e) => setW({ ...w, porVencer: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Vencido">
              <textarea
                className="form-control"
                rows={2}
                value={w.vencido}
                onFocus={() => {
                  setCampoActivo('vencido')
                  setVistaPrevia('vencido')
                }}
                onChange={(e) => setW({ ...w, vencido: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Al día">
              <textarea
                className="form-control"
                rows={2}
                value={w.alDia}
                onFocus={() => {
                  setCampoActivo('alDia')
                  setVistaPrevia('alDia')
                }}
                onChange={(e) => setW({ ...w, alDia: e.target.value })}
              />
            </Campo>
            <Campo etiqueta="Sin plan / Alumno nuevo">
              <textarea
                className="form-control"
                rows={2}
                value={w.sinPlan}
                onFocus={() => {
                  setCampoActivo('sinPlan')
                  setVistaPrevia('sinPlan')
                }}
                onChange={(e) => setW({ ...w, sinPlan: e.target.value })}
              />
            </Campo>
          </div>
        </div>

        <div className="card p-3 mb-3">
          <div className="d-flex justify-content-between align-items-center mb-2 gap-2">
            <div>
              <div className="fw-semibold">Tus propios criterios / plantillas rápidas</div>
              <div className="small text-secondary">Crea plantillas para bienvenida, avisos de horarios, promociones o feriados.</div>
            </div>
            <button type="button" className="btn btn-sm btn-outline-secondary text-nowrap" onClick={agregarExtra}>
              <Icono n="mas" t={14} /> Plantilla
            </button>
          </div>
          {w.extras.length === 0 ? (
            <div className="small text-secondary">No tienes plantillas adicionales.</div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {w.extras.map((ex, idx) => (
                <div key={ex.id} className="editor-horario mb-0">
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <input
                      className="form-control form-control-sm fw-semibold"
                      placeholder="Nombre del criterio (ej. Bienvenida)"
                      value={ex.titulo}
                      onFocus={() => setVistaPrevia(`extra:${idx}`)}
                      onChange={(e) =>
                        setW({
                          ...w,
                          extras: w.extras.map((item, i) => (i === idx ? { ...item, titulo: e.target.value } : item)),
                        })
                      }
                    />
                    <BotonIcono icono="basura" titulo="Quitar plantilla" tono="peligro" onClick={() => quitarExtra(idx)} />
                  </div>
                  <textarea
                    className="form-control form-control-sm"
                    rows={2}
                    placeholder="Texto del mensaje…"
                    value={ex.texto}
                    onFocus={() => {
                      setCampoActivo(`extra:${idx}`)
                      setVistaPrevia(`extra:${idx}`)
                    }}
                    onChange={(e) =>
                      setW({
                        ...w,
                        extras: w.extras.map((item, i) => (i === idx ? { ...item, texto: e.target.value } : item)),
                      })
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-3 mb-3">
          <div className="fw-semibold mb-1">Comprobante de cobro por WhatsApp</div>
          <div className="small text-secondary mb-3">Personaliza el mensaje cuando envías una nota de venta por WhatsApp desde Cobrar, Caja o Ventas.</div>
          <Campo etiqueta="Saludo arriba del comprobante" className="mb-3" ayuda="Puedes usar {nombre}, {gimnasio}, {numero} y {total}.">
            <input
              className="form-control"
              value={w.comprobanteSaludo}
              onFocus={() => {
                setCampoActivo('comprobanteSaludo')
                setVistaPrevia('comprobante')
              }}
              onChange={(e) => setW({ ...w, comprobanteSaludo: e.target.value })}
            />
          </Campo>
          <div className="form-check form-switch mb-2">
            <input
              className="form-check-input"
              type="checkbox"
              id="waDetalle"
              checked={w.comprobanteMostrarDetalle}
              onChange={(e) => {
                setW({ ...w, comprobanteMostrarDetalle: e.target.checked })
                setVistaPrevia('comprobante')
              }}
            />
            <label className="form-check-label small" htmlFor="waDetalle">
              Incluir detalle de planes/productos, horarios y vigencias
            </label>
          </div>
          <div className="form-check form-switch mb-2">
            <input
              className="form-check-input"
              type="checkbox"
              id="waPagos"
              checked={w.comprobanteMostrarPagos}
              onChange={(e) => {
                setW({ ...w, comprobanteMostrarPagos: e.target.checked })
                setVistaPrevia('comprobante')
              }}
            />
            <label className="form-check-label small" htmlFor="waPagos">
              Incluir medio de pago (Efectivo, QR, Tarjeta)
            </label>
          </div>
          <div className="form-check form-switch">
            <input
              className="form-check-input"
              type="checkbox"
              id="waPie"
              checked={w.comprobanteMostrarPie}
              onChange={(e) => {
                setW({ ...w, comprobanteMostrarPie: e.target.checked })
                setVistaPrevia('comprobante')
              }}
            />
            <label className="form-check-label small" htmlFor="waPie">
              Incluir mensaje al pie del ticket
            </label>
          </div>
        </div>

        <div className="d-flex justify-content-between gap-2 flex-wrap">
          <button type="button" className="btn btn-outline-secondary" onClick={() => void restaurar()}>
            Restaurar predeterminados
          </button>
          <button type="submit" className="btn btn-primary">
            Guardar mensajes
          </button>
        </div>
      </form>

      <div className="col-lg-5">
        <div className="card p-3 panel-cobro">
          <div className="kpi-etiqueta mb-2">Vista previa en WhatsApp</div>
          <div className="chips mb-3">
            {(
              [
                ['porVencer', 'Por vencer'],
                ['vencido', 'Vencido'],
                ['alDia', 'Al día'],
                ['sinPlan', 'Sin plan'],
                ['comprobante', 'Comprobante'],
              ] as const
            ).map(([id, texto]) => (
              <button key={id} type="button" className={`chip ${vistaPrevia === id ? 'activo' : ''}`} onClick={() => setVistaPrevia(id)}>
                {texto}
              </button>
            ))}
            {w.extras.map((ex, idx) => (
              <button
                key={ex.id}
                type="button"
                className={`chip ${vistaPrevia === `extra:${idx}` ? 'activo' : ''}`}
                onClick={() => setVistaPrevia(`extra:${idx}`)}
              >
                {ex.titulo || `Plantilla ${idx + 1}`}
              </button>
            ))}
          </div>
          <div
            className="p-3 rounded-3 small"
            style={{
              background: '#dcf8c6',
              color: '#111',
              whiteSpace: 'pre-wrap',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              boxShadow: '0 1px 2px rgba(0,0,0,0.12)',
            }}
          >
            {textoPrevia}
          </div>
          <div className="small text-secondary mt-2">
            Ejemplo con: <strong>Ana Pérez</strong> · Plan <strong>Hipopresivos 3 por semana</strong> · Horario <strong>Lun, Mié y Vie 7:00</strong>.
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------ usuarios ------------------------------ */
function Usuarios() {
  // Sin permiso para administrar sucursales, se usan las que trae la sesión (las suyas).
  const [datos, recargar] = useDatos(() =>
    Promise.all([api.usuarios(), api.roles(), puede('sucursales.gestionar') ? api.sucursales() : Promise.resolve(getSesion()!.usuario.sucursales ?? [])]),
  )
  const [editando, setEditando] = useState<Usuario | 'nuevo' | null>(null)
  const yo = getSesion()!.usuario.id
  const pag = usePaginado(datos?.[0] ?? [])

  async function eliminar(u: Usuario) {
    const ok = await confirmar({
      titulo: `¿Eliminar a ${u.nombre}?`,
      mensaje: 'Solo se puede eliminar a quien nunca cobró ni abrió caja. Si ya trabajó, desactívalo para quitarle el acceso.',
      aceptar: 'Eliminar',
      peligro: true,
    })
    if (!ok) return
    try {
      await api.eliminarUsuario(u.id)
      avisar('Usuario eliminado')
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  if (!datos) return <Cargando />
  const [, roles, sucursales] = datos
  const nombreSucursal = (id: string) => sucursales.find((x) => x.id === id)?.nombre ?? '—'
  const sucursalesDe = (u: Usuario) =>
    roles.find((r) => r.id === u.rolId)?.esSistema ? 'Todas' : u.sucursales.length > 0 ? u.sucursales.map(nombreSucursal).join(', ') : 'Ninguna'
  return (
    <section className="card">
      <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2">
        <span className="small text-secondary">Quién puede entrar, con qué rol y en qué sucursales. Lo que cada rol puede hacer se define en "Roles y permisos".</span>
        <button className="btn btn-primary btn-sm text-nowrap" onClick={() => setEditando('nuevo')}>
          <Icono n="mas" t={16} /> Usuario
        </button>
      </div>
      <div className="table-responsive">
        <table className="tabla-app">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Usuario</th>
              <th>Correo</th>
              <th>Rol</th>
              <th>Sucursales</th>
              <th>Estado</th>
              <th className="acciones">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {pag.visibles.map((u) => (
              <tr key={u.id} className={u.activo ? '' : 'anulado'}>
                <td className="fw-semibold">
                  {u.nombre} {u.id === yo && <span className="small text-secondary fw-normal">(tú)</span>}
                </td>
                <td>{u.nombreUsuario}</td>
                <td>{u.email}</td>
                <td>{u.rolNombre ?? '—'}</td>
                <td className="small">{sucursalesDe(u)}</td>
                <td>
                  <PuntoEstado activo={u.activo} si="Puede entrar" no="Desactivado" />
                </td>
                <td className="acciones">
                  <BotonIcono icono="editar" titulo="Editar (rol, contraseña, activar)" tono="aviso" onClick={() => setEditando(u)} />
                  <BotonIcono icono="basura" titulo="Eliminar" tono="peligro" disabled={u.id === yo} onClick={() => eliminar(u)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pag.pie}
      </div>
      {editando && (
        <FormUsuario
          usuario={editando === 'nuevo' ? undefined : editando}
          roles={roles}
          sucursales={sucursales.filter((x) => x.activa)}
          esYo={editando !== 'nuevo' && editando.id === yo}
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

function FormUsuario({
  usuario,
  roles,
  sucursales,
  esYo,
  onCerrar,
  onGuardado,
}: {
  usuario?: Usuario
  roles: RolGimnasio[]
  sucursales: Sucursal[]
  esYo: boolean
  onCerrar: () => void
  onGuardado: () => void
}) {
  const [nombre, setNombre] = useState(usuario?.nombre ?? '')
  const [nombreUsuario, setNombreUsuario] = useState(usuario?.nombreUsuario ?? '')
  const [email, setEmail] = useState(usuario?.email ?? '')
  const [rolId, setRolId] = useState(usuario?.rolId ?? roles.find((r) => !r.esSistema)?.id ?? roles[0]?.id ?? '')
  const [activo, setActivo] = useState(usuario?.activo ?? true)
  const [contrasena, setContrasena] = useState('')
  const [guardando, setGuardando] = useState(false)
  const rol = roles.find((r) => r.id === rolId)
  // Administración usa todas las sucursales; con otro rol hay que marcar en cuáles trabaja (por defecto, en la que estás).
  const [sel, setSel] = useState<string[]>(() => usuario?.sucursales ?? [sucursalActiva()].filter((x): x is string => !!x && sucursales.some((s) => s.id === x)))
  const marcar = (id: string) => setSel((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!rol?.esSistema && sel.length === 0) {
      avisarError(new Error('Marca al menos una sucursal para este usuario.'))
      return
    }
    const asignadas = rol?.esSistema ? [] : sel
    setGuardando(true)
    try {
      if (usuario) await api.actualizarUsuario(usuario.id, { nombre: nombre.trim(), nombreUsuario: nombreUsuario.trim(), email: email.trim(), rolId, activo, nuevaContrasena: contrasena || null, sucursales: asignadas })
      else await api.crearUsuario({ nombre: nombre.trim(), nombreUsuario: nombreUsuario.trim(), email: email.trim(), rolId, contrasena, sucursales: asignadas })
      avisar('Usuario guardado')
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={usuario ? 'Editar usuario' : 'Nuevo usuario'}
      ancho="md"
      onCerrar={onCerrar}
      pie={
        <button form="form-usuario" className="btn btn-primary" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      }
    >
      <form id="form-usuario" onSubmit={guardar} className="row g-2">
        <Campo etiqueta="Nombre *" className="col-sm-6">
          <input className="form-control" required autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Campo>
        <Campo etiqueta="Usuario (para entrar) *" className="col-sm-6" ayuda="3 a 30 letras sin tilde, números, punto o guion.">
          <input className="form-control" required autoCapitalize="none" spellCheck={false} minLength={3} maxLength={30} value={nombreUsuario} onChange={(e) => setNombreUsuario(e.target.value)} />
        </Campo>
        <Campo etiqueta="Correo electrónico *" className="col-sm-6">
          <input className="form-control" required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Campo>
        <Campo etiqueta="Rol" className="col-sm-6" ayuda={esYo ? 'No puedes cambiar tu propio rol.' : rol ? `${rol.permisos.length} permisos` : undefined}>
          <select className="form-select" value={rolId} disabled={esYo} onChange={(e) => setRolId(e.target.value)}>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta={usuario ? 'Nueva contraseña (opcional)' : 'Contraseña *'} className="col-sm-6" ayuda="Mínimo 10 caracteres, con mayúsculas, minúsculas y números.">
          <input className="form-control" type="password" autoComplete="new-password" required={!usuario} minLength={usuario && !contrasena ? undefined : 10} value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
        </Campo>
        <div className="col-12">
          <div className="form-label small fw-semibold mb-1">Sucursales donde trabaja</div>
          {rol?.esSistema ? (
            <div className="small text-secondary">El rol {rol.nombre} trabaja en todas las sucursales.</div>
          ) : (
            <div className="d-flex flex-wrap gap-3">
              {sucursales.map((x) => (
                <div key={x.id} className="form-check">
                  <input className="form-check-input" type="checkbox" id={`suc-${x.id}`} checked={sel.includes(x.id)} onChange={() => marcar(x.id)} />
                  <label className="form-check-label" htmlFor={`suc-${x.id}`}>
                    {x.nombre}
                  </label>
                </div>
              ))}
            </div>
          )}
        </div>
        {usuario && !esYo && (
          <div className="col-12 form-check form-switch ms-2 mt-2">
            <input className="form-check-input" type="checkbox" id="activo" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
            <label className="form-check-label" htmlFor="activo">
              Puede entrar
            </label>
          </div>
        )}
      </form>
    </Modal>
  )
}

/* ------------------------------ roles y permisos ------------------------------ */
function Roles() {
  const [datos, recargar] = useDatos(() => Promise.all([api.roles(), api.permisos()]))
  const [editando, setEditando] = useState<RolGimnasio | 'nuevo' | null>(null)
  const pag = usePaginado(datos?.[0] ?? [])

  async function eliminar(r: RolGimnasio) {
    const ok = await confirmar({ titulo: `¿Eliminar el rol ${r.nombre}?`, mensaje: 'Solo se puede eliminar un rol que nadie tenga asignado.', aceptar: 'Eliminar', peligro: true })
    if (!ok) return
    try {
      await api.eliminarRol(r.id)
      avisar('Rol eliminado')
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  if (!datos) return <Cargando />
  const [, permisos] = datos
  return (
    <section className="card">
      <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2">
        <span className="small text-secondary">
          Un rol es un conjunto de permisos. Los cambios aplican al instante a todos los que tengan ese rol. "Administración" tiene todo y no se modifica.
        </span>
        <button className="btn btn-primary btn-sm text-nowrap" onClick={() => setEditando('nuevo')}>
          <Icono n="mas" t={16} /> Rol
        </button>
      </div>
      <div className="table-responsive">
        <table className="tabla-app">
          <thead>
            <tr>
              <th>Rol</th>
              <th>Descripción</th>
              <th className="num">Permisos</th>
              <th className="num">Usuarios</th>
              <th className="acciones">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {pag.visibles.map((r) => (
              <tr key={r.id}>
                <td className="fw-semibold">
                  {r.nombre} {r.esSistema && <span className="badge text-bg-dark ms-1">Sistema</span>}
                </td>
                <td className="small text-secondary">{r.descripcion ?? '—'}</td>
                <td className="num">{r.esSistema ? 'Todos' : `${r.permisos.length} de ${permisos.length}`}</td>
                <td className="num">{r.usuarios}</td>
                <td className="acciones">
                  <BotonIcono icono={r.esSistema ? 'ojo' : 'editar'} titulo={r.esSistema ? 'Ver permisos' : 'Editar permisos'} tono={r.esSistema ? 'normal' : 'aviso'} onClick={() => setEditando(r)} />
                  <BotonIcono icono="basura" titulo="Eliminar" tono="peligro" disabled={r.esSistema || r.usuarios > 0} onClick={() => eliminar(r)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pag.pie}
      </div>
      {editando && (
        <FormRol
          rol={editando === 'nuevo' ? undefined : editando}
          catalogo={permisos}
          onCerrar={() => setEditando(null)}
          onGuardado={() => {
            setEditando(null)
            void recargar()
            void refrescarSesion() // si cambió el rol propio, el menú se actualiza
          }}
        />
      )}
    </section>
  )
}

function FormRol({ rol, catalogo, onCerrar, onGuardado }: { rol?: RolGimnasio; catalogo: PermisoInfo[]; onCerrar: () => void; onGuardado: () => void }) {
  const soloLectura = !!rol?.esSistema
  const [nombre, setNombre] = useState(rol?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(rol?.descripcion ?? '')
  const [elegidos, setElegidos] = useState<Set<string>>(new Set(rol?.permisos ?? []))
  const [guardando, setGuardando] = useState(false)
  const grupos = [...new Set(catalogo.map((p) => p.grupo))]

  const alternar = (codigo: string) =>
    setElegidos((s) => {
      const n = new Set(s)
      if (n.has(codigo)) n.delete(codigo)
      else n.add(codigo)
      return n
    })
  const alternarGrupo = (grupo: string, todos: boolean) =>
    setElegidos((s) => {
      const n = new Set(s)
      catalogo.filter((p) => p.grupo === grupo).forEach((p) => (todos ? n.add(p.codigo) : n.delete(p.codigo)))
      return n
    })

  async function guardar(e: FormEvent) {
    e.preventDefault()
    const datos = { nombre: nombre.trim(), descripcion: limpio(descripcion), permisos: [...elegidos] }
    setGuardando(true)
    try {
      if (rol) await api.actualizarRol(rol.id, datos)
      else await api.crearRol(datos)
      avisar('Rol guardado')
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={soloLectura ? `Rol ${rol!.nombre}` : rol ? 'Editar rol' : 'Nuevo rol'}
      ancho="lg"
      onCerrar={onCerrar}
      pie={
        soloLectura ? (
          <button className="btn btn-outline-secondary" onClick={onCerrar}>
            Cerrar
          </button>
        ) : (
          <>
            <span className="small text-secondary me-auto align-self-center">{elegidos.size} permisos marcados</span>
            <button form="form-rol" className="btn btn-primary" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar rol'}
            </button>
          </>
        )
      }
    >
      <form id="form-rol" onSubmit={guardar}>
        {soloLectura ? (
          <div className="alert alert-secondary py-2 small mb-2">Administración tiene todos los permisos, también los que se agreguen en el futuro. No se puede modificar.</div>
        ) : (
          <div className="row g-2 mb-2">
            <Campo etiqueta="Nombre del rol *" className="col-md-5">
              <input className="form-control form-control-sm" required autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Caja tarde, Encargada" />
            </Campo>
            <Campo etiqueta="Descripción" className="col-md-7">
              <input className="form-control form-control-sm" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
            </Campo>
          </div>
        )}
        <div className="row g-2">
          {grupos.map((g) => {
            const delGrupo = catalogo.filter((p) => p.grupo === g)
            const todos = delGrupo.every((p) => elegidos.has(p.codigo))
            return (
              <div key={g} className="col-md-6 col-lg-4">
                <div className="border rounded p-2 h-100">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <strong className="small">{g}</strong>
                    {!soloLectura && (
                      <button type="button" className="btn btn-link btn-sm p-0" style={{ fontSize: '0.75rem' }} onClick={() => alternarGrupo(g, !todos)}>
                        {todos ? 'Quitar todos' : 'Todos'}
                      </button>
                    )}
                  </div>
                  {delGrupo.map((p) => (
                    <div key={p.codigo} className="form-check mb-1">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        id={p.codigo}
                        checked={soloLectura || elegidos.has(p.codigo)}
                        disabled={soloLectura}
                        onChange={() => alternar(p.codigo)}
                      />
                      <label className="form-check-label small lh-sm" htmlFor={p.codigo}>
                        <span className="fw-medium">{p.nombre}</span>
                        <span className="d-block text-secondary" style={{ fontSize: '0.74rem' }}>
                          {p.descripcion}
                        </span>
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </form>
    </Modal>
  )
}

/* ------------------------------ sucursales ------------------------------ */
function Sucursales() {
  const [datos, recargar] = useDatos(() => api.sucursales())
  const [editando, setEditando] = useState<Sucursal | 'nueva' | null>(null)
  const pag = usePaginado(datos ?? [])

  async function cambiarEstado(x: Sucursal) {
    const ok = await confirmar({
      titulo: x.activa ? `¿Desactivar ${x.nombre}?` : `¿Activar ${x.nombre}?`,
      mensaje: x.activa
        ? 'Nadie podrá trabajar en ella y dejará de aparecer en el selector. Sus cobros, caja y catálogo se conservan. La caja tiene que estar cerrada.'
        : 'Vuelve a aparecer para quienes la tienen asignada.',
      aceptar: x.activa ? 'Desactivar' : 'Activar',
      peligro: x.activa,
    })
    if (!ok) return
    try {
      await api.estadoSucursal(x.id, !x.activa)
      await refrescarSesion()
      avisar(x.activa ? 'Sucursal desactivada' : 'Sucursal activada')
      void recargar()
    } catch (e) {
      avisarError(e)
    }
  }

  if (!datos) return <Cargando />
  return (
    <section className="card">
      <div className="p-3 border-bottom d-flex justify-content-between align-items-center gap-2">
        <span className="small text-secondary">
          Cada sucursal tiene su propio catálogo, stock, caja y numeración de tickets. Las alumnas son de todo el gimnasio: se registran una vez y se les cobra en cualquiera.
        </span>
        <button className="btn btn-primary btn-sm text-nowrap" onClick={() => setEditando('nueva')}>
          <Icono n="mas" t={16} /> Sucursal
        </button>
      </div>
      <div className="table-responsive">
        <table className="tabla-app">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Dirección</th>
              <th>Teléfono</th>
              <th>Estado</th>
              <th className="acciones">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {pag.visibles.map((x) => (
              <tr key={x.id} className={x.activa ? '' : 'anulado'}>
                <td className="fw-semibold">{x.nombre}</td>
                <td className="small">{x.direccion ?? '—'}</td>
                <td className="small">{x.telefono ?? '—'}</td>
                <td>
                  <PuntoEstado activo={x.activa} si="Activa" no="Desactivada" />
                </td>
                <td className="acciones">
                  <BotonIcono icono="editar" titulo="Editar" tono="aviso" onClick={() => setEditando(x)} />
                  <BotonIcono icono={x.activa ? 'prohibido' : 'ok'} titulo={x.activa ? 'Desactivar' : 'Activar'} tono={x.activa ? 'peligro' : undefined} onClick={() => cambiarEstado(x)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {pag.pie}
      </div>
      {editando && (
        <FormSucursal
          sucursal={editando === 'nueva' ? undefined : editando}
          otras={datos.filter((x) => x.activa)}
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

function FormSucursal({ sucursal, otras, onCerrar, onGuardado }: { sucursal?: Sucursal; otras: Sucursal[]; onCerrar: () => void; onGuardado: () => void }) {
  const [nombre, setNombre] = useState(sucursal?.nombre ?? '')
  const [direccion, setDireccion] = useState(sucursal?.direccion ?? '')
  const [telefono, setTelefono] = useState(sucursal?.telefono ?? '')
  // Al crear: de qué sucursal copiar el catálogo (la actual, por defecto) o empezar vacía.
  const [copiar, setCopiar] = useState(() => {
    const actual = sucursalActiva()
    return otras.find((x) => x.id === actual)?.id ?? otras[0]?.id ?? ''
  })
  const [guardando, setGuardando] = useState(false)

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    try {
      if (sucursal) await api.actualizarSucursal(sucursal.id, { nombre: nombre.trim(), direccion: limpio(direccion), telefono: limpio(telefono) })
      else await api.crearSucursal({ nombre: nombre.trim(), direccion: limpio(direccion), telefono: limpio(telefono), copiarCatalogoDe: copiar || null })
      await refrescarSesion()
      avisar(sucursal ? 'Sucursal guardada' : 'Sucursal creada. Cámbiate a ella arriba para abrir su caja y cargar su stock.')
      onGuardado()
    } catch (err) {
      avisarError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      titulo={sucursal ? 'Editar sucursal' : 'Nueva sucursal'}
      ancho="md"
      onCerrar={onCerrar}
      pie={
        <button form="form-sucursal" className="btn btn-primary" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      }
    >
      <form id="form-sucursal" onSubmit={guardar} className="row g-2">
        <Campo etiqueta="Nombre *" className="col-12">
          <input className="form-control" required autoFocus maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Equipetrol" />
        </Campo>
        <Campo etiqueta="Dirección" className="col-sm-7" ayuda="Sale en los tickets de esta sucursal.">
          <input className="form-control" maxLength={200} value={direccion} onChange={(e) => setDireccion(e.target.value)} />
        </Campo>
        <Campo etiqueta="Teléfono" className="col-sm-5">
          <input className="form-control" maxLength={30} value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        </Campo>
        {!sucursal && (
          <Campo
            etiqueta="Catálogo inicial"
            className="col-12"
            ayuda="Copia las disciplinas, planes con sus horarios y productos (con el stock en cero). Después cada sucursal edita el suyo."
          >
            <select className="form-select" value={copiar} onChange={(e) => setCopiar(e.target.value)}>
              <option value="">Empezar vacío</option>
              {otras.map((x) => (
                <option key={x.id} value={x.id}>
                  Copiar de {x.nombre}
                </option>
              ))}
            </select>
          </Campo>
        )}
      </form>
    </Modal>
  )
}
