import { useEffect, useMemo, useRef, useState } from 'react'
import { api, puede } from '../api'
import { ir } from '../App'
import { bs, fecha, fechaDia, hoyIso, limpio, numero, r2, sumarDias, sumarMeses, textoVencimiento } from '../formato'
import { Icono } from '../Icono'
import { BotonWhatsAppTicket, imprimir, TicketCobro } from '../impresion'
import { dejarDisciplina } from './dejarDisciplina'
import type { Alumno, Deuda, EstadoMembresia, Horario, MedioDePago, NuevoCobro, Oferta, Plan, Producto, Ticket, TipoDescuento, TurnoCaja } from '../tipos'
import { Avatar, avisar, avisarError, Buscador, Cargando, EstadoBadge, Modal, useDatos } from '../ui'
import { AlertaCajaCerrada } from './Caja'
import { FormAlumno } from './FormAlumno'

type Item = {
  clave: string
  tipo: 'plan' | 'producto' | 'deuda'
  id: string
  nombre: string
  precio: number
  cantidad: number
  plan?: Plan
  producto?: Producto
  horario?: Horario | null
  /** Cobro por clases sueltas (monto libre): para quien paga por clase o no completa el plan. */
  porClases?: { clases: string; monto: string }
  /** Lo que realmente pagó y hasta cuándo queda vigente (3 meses por 1100, 2 semanas, etc.). Solo con permiso de descuento. */
  libre?: { monto: string; hasta: string; dias?: number }
  /** Detalle corto que va al ticket ("pagó medio mes"). */
  nota?: string
  /** Pago de una deuda anterior (se paga completa). */
  deuda?: Deuda
}
type Medio = MedioDePago | 'Mixto'
/** Al llegar desde Deudas → "Registrar deuda", Cobrar abre con el interruptor de deuda prendido para ese alumno. */
export const CLAVE_NUEVA_DEUDA = 'posgym-nueva-deuda'

// Clave local de cada ítem del carrito. (crypto.randomUUID no existe al abrir por la IP de la red local: no es https.)
let ultimaClave = 0
const nuevaClave = () => String(++ultimaClave)

const DESCUENTOS_RAPIDOS = [10, 20, 50]

// Opciones rápidas del cobro de un plan: el monto se puede cambiar y el detalle queda en el ticket.
const PERIODOS_RAPIDOS: { texto: string; dias: number | null; factor: number }[] = [
  { texto: 'Completo', dias: null, factor: 1 },
  { texto: 'Medio mes', dias: 15, factor: 0.5 },
  { texto: '2 semanas', dias: 14, factor: 0.5 },
]
const esFecha = (t?: string) => !!t && /^\d{4}-\d{2}-\d{2}$/.test(t)

// Un plan cobrado "por clases" usa lo que escribió la cajera (N clases × monto); el resto, el precio del catálogo.
const clasesDe = (i: Item) => (i.porClases ? Math.max(Math.floor(numero(i.porClases.clases)) || 0, 0) : i.cantidad)
const precioDe = (i: Item) => (i.porClases ? r2(Math.max(numero(i.porClases.monto) || 0, 0)) : i.libre ? r2(Math.max(numero(i.libre.monto) || 0, 0)) : i.precio)
const totalDe = (i: Item) => r2(precioDe(i) * clasesDe(i))

/* Vista previa de la vigencia, con la misma regla que el servidor (Alumno.InicioDeNuevaMembresia y Plan.CalcularFin).
   Cada disciplina tiene su propia vigencia: Hipopresivos no se corre por lo que vence Embarazo.
   El valor que vale es el que devuelve el servidor en el ticket. */
const finDelPlan = (p: Plan, desde: string) => (p.duracionUnidad === 'Meses' ? sumarDias(sumarMeses(desde, p.duracionCantidad), -1) : sumarDias(desde, p.duracionCantidad - 1))

type EntradaVigencia = { plan: Plan; porClases: boolean; hastaLibre?: string; diasLibre?: number }
/** Si sigue vigente, el periodo nuevo empieza cuando termina el actual; si ya venció, empieza hoy.
    Al dejar deuda de quien venció hace poco y siguió viniendo, sigue su ciclo: empieza el día después de que venció
    (vencía el 20 y paga otro día: el mes nuevo va del 21 al 20). `auto` es el inicio sin ese ajuste. */
type Vigencia = { desde: string; hasta: string; auto: string; sigueCiclo: boolean }
// Como en el servidor (Alumno.MaximoDiasInicioAtras).
const MAX_DIAS_INICIO_ATRAS = 92

function vigencias(alumno: Alumno | null, planes: EntradaVigencia[], debe = false): (Vigencia | null)[] {
  const hoy = hoyIso()
  const hastaPorDisciplina = new Map<string, string>()
  for (const m of alumno?.membresias ?? []) hastaPorDisciplina.set(m.disciplinaId ?? '', m.vigenteHasta)
  return planes.map(({ plan: p, porClases, hastaLibre, diasLibre }) => {
    if (porClases || p.duracionUnidad === 'SinDuracion') return null // clase suelta / pase / por clases: no crea vigencia
    const clave = p.disciplinaId ?? ''
    const anterior = hastaPorDisciplina.get(clave)
    const auto = anterior && anterior >= hoy ? sumarDias(anterior, 1) : hoy
    const finDesde = (d: string) => (diasLibre ? sumarDias(d, diasLibre - 1) : esFecha(hastaLibre) ? hastaLibre! : finDelPlan(p, d))
    const seguiria = debe && anterior && anterior < hoy ? sumarDias(anterior, 1) : null
    const sigueCiclo = !!seguiria && seguiria < hoy && seguiria >= sumarDias(hoy, -MAX_DIAS_INICIO_ATRAS) && finDesde(seguiria) >= hoy
    const desde = sigueCiclo ? seguiria! : auto
    const hasta = finDesde(desde)
    hastaPorDisciplina.set(clave, hasta)
    return { desde, hasta, auto, sigueCiclo }
  })
}

export function Cobrar({ alumnoInicialId }: { alumnoInicialId: string | null }) {
  const [catalogo, recargarCatalogo] = useDatos(() => Promise.all([api.planes(), api.productos()]))
  const [caja, recargarCaja, cargandoCaja] = useDatos<TurnoCaja | undefined>(() => api.cajaActual())
  const [ofertas] = useDatos<Oferta[]>(() => api.ofertas(true).catch(() => []))

  const [alumno, setAlumno] = useState<Alumno | null>(null)
  const [editandoAlumno, setEditandoAlumno] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [descTipo, setDescTipo] = useState<TipoDescuento | null>(null)
  const [descValor, setDescValor] = useState('')
  const [descMotivo, setDescMotivo] = useState('')
  // Oferta elegida (se propone sola la que más descuenta) y si la cajera la quitó a propósito.
  const [ofertaId, setOfertaId] = useState<string | null>(null)
  const [ofertaQuitada, setOfertaQuitada] = useState(false)
  const [medio, setMedio] = useState<Medio>('Efectivo')
  const [recibido, setRecibido] = useState('')
  const [mixtoQr, setMixtoQr] = useState('')
  const [conFactura, setConFactura] = useState(false)
  const [razon, setRazon] = useState('')
  const [nit, setNit] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const puedeDescontar = puede('cobros.descuento')
  const puedeEditarAlumno = puede('alumnos.editar')
  const puedeDejarDeuda = puede('cobros.deuda')
  // Deudas pendientes del alumno elegido: se pueden sumar al cobro para pagarlas.
  const [deudas, setDeudas] = useState<Deuda[]>([])
  // Al dejar deuda: cuándo dijo que va a pagar (ese día avisa la campanita).
  const [pagaraEl, setPagaraEl] = useState('')
  // Interruptor "Dejar como deuda": activa los planes sin cobrar; entra a la caja el día que se paga.
  const [deuda, setDeuda] = useState(false)
  // Plan tocado sin alumno elegido: se pregunta para quién es antes de agregarlo.
  const [planSinAlumno, setPlanSinAlumno] = useState<Plan | null>(null)
  // Plan con varios horarios: se pregunta en cuál viene (al agregar o al cambiar desde el carrito).
  const [planSinHorario, setPlanSinHorario] = useState<{ plan: Plan; alumno: Alumno | null; itemClave?: string; horarioActualId?: string | null } | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // Llegar desde Alumnos con "Cobrar" ya trae al alumno elegido.
  useEffect(() => {
    if (!alumnoInicialId) return
    api.alumno(alumnoInicialId).then((d) => setAlumno(d.alumno), avisarError)
    if (sessionStorage.getItem(CLAVE_NUEVA_DEUDA) === alumnoInicialId) {
      sessionStorage.removeItem(CLAVE_NUEVA_DEUDA)
      setDeuda(true)
    }
  }, [alumnoInicialId])

  useEffect(() => {
    setRazon(alumno?.razonSocial ?? alumno?.nombre ?? '')
    setNit(alumno?.nit ?? alumno?.ci ?? '')
  }, [alumno])

  const cargarDeudas = (a: Alumno | null) => {
    if (!a) return setDeudas([])
    api.deudas(a.id).then(setDeudas, () => setDeudas([]))
  }
  useEffect(() => {
    cargarDeudas(alumno)
    // Las deudas de otra alumna no se pagan en este cobro.
    setItems((l) => l.filter((i) => i.tipo !== 'deuda' || i.deuda?.alumnoId === alumno?.id))
  }, [alumno?.id])

  const cantidadItems = items.reduce((s, i) => s + clasesDe(i), 0)
  const subtotal = r2(items.reduce((s, i) => s + totalDe(i), 0))
  const valorDesc = numero(descValor)
  // Ofertas que aplican a este carrito: el descuento va solo sobre las líneas de plan incluidas (igual que en el servidor).
  const ofertasAplicables = (ofertas ?? [])
    .map((o) => {
      const base = items.reduce((s, i) => (i.tipo === 'plan' && !i.libre && (o.planIds.length === 0 || o.planIds.includes(i.id)) ? s + totalDe(i) : s), 0)
      const monto = base <= 0 ? 0 : o.tipo === 'Porcentaje' ? r2((base * o.valor) / 100) : Math.min(o.valor, base)
      return { oferta: o, monto }
    })
    .filter((x) => x.monto > 0)
    .sort((a, b) => b.monto - a.monto)
  const mejorOfertaId = ofertasAplicables[0]?.oferta.id ?? null
  const ofertaActiva = ofertasAplicables.find((x) => x.oferta.id === ofertaId) ?? null
  const descuentoManual = !descTipo || !(valorDesc > 0) ? 0 : descTipo === 'Porcentaje' ? r2((subtotal * Math.min(valorDesc, 100)) / 100) : Math.min(r2(valorDesc), subtotal)
  const descuento = ofertaActiva ? ofertaActiva.monto : descuentoManual
  const total = r2(subtotal - descuento)
  const montoRecibido = numero(recibido)
  const vuelto = medio === 'Efectivo' && montoRecibido > 0 ? r2(montoRecibido - total) : null
  const qrMixto = Math.min(Math.max(numero(mixtoQr) || 0, 0), total)

  const vistaVigencias = useMemo(
    () =>
      vigencias(
        alumno,
        items.filter((i) => i.tipo === 'plan').map((i) => ({ plan: i.plan!, porClases: !!i.porClases, hastaLibre: i.libre?.hasta, diasLibre: i.libre?.dias })),
        deuda,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alumno, deuda, items.map((i) => [i.id, i.porClases ? '*' : '', i.libre?.hasta, i.libre?.dias].join('|')).join()],
  )

  // Solo los planes pueden quedar como deuda (y no se paga una deuda dejando otra).
  const sePuedeDejarDeuda = puedeDejarDeuda && !!alumno && items.length > 0 && items.every((i) => i.tipo === 'plan')
  const debe = deuda && sePuedeDejarDeuda
  useEffect(() => {
    if (debe) setConFactura(false)
  }, [debe])

  // Propone sola la mejor oferta mientras la cajera no haya puesto un descuento a mano ni quitado la oferta.
  useEffect(() => {
    if (!mejorOfertaId) {
      setOfertaId(null)
      setOfertaQuitada(false)
    } else if (!ofertaQuitada && !descTipo) setOfertaId(mejorOfertaId)
    else if (ofertaId && !ofertasAplicables.some((x) => x.oferta.id === ofertaId)) setOfertaId(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mejorOfertaId, ofertaQuitada, descTipo])

  const ordenPlanes = items.filter((i) => i.tipo === 'plan').map((i) => i.clave)

  function agregarPlan(p: Plan) {
    if (!alumno && p.duracionUnidad !== 'SinDuracion') {
      setPlanSinAlumno(p)
      return
    }
    pedirHorario(p, alumno)
  }
  function pedirHorario(p: Plan, a: Alumno | null) {
    if (p.horarios.length > 1) setPlanSinHorario({ plan: p, alumno: a })
    else agregarItemPlan(p, p.horarios[0] ?? null)
  }
  function agregarItemPlan(p: Plan, horario: Horario | null) {
    setItems((l) => [...l, { clave: nuevaClave(), tipo: 'plan', id: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, plan: p, horario }])
  }
  function cambiarHorarioItem(clave: string, horario: Horario) {
    setItems((l) => l.map((i) => (i.clave === clave ? { ...i, horario } : i)))
  }
  function alternarPorClases(clave: string) {
    setItems((l) => l.map((i) => (i.clave !== clave ? i : i.porClases ? { ...i, porClases: undefined } : { ...i, libre: undefined, porClases: { clases: '1', monto: '' } })))
  }
  function alternarLibre(clave: string, propuesta: string) {
    setItems((l) => l.map((i) => (i.clave !== clave ? i : i.libre ? { ...i, libre: undefined } : { ...i, porClases: undefined, libre: { monto: String(i.precio), hasta: propuesta } })))
  }
  function editarLibre(clave: string, cambio: Partial<{ monto: string; hasta: string; dias: number | undefined }>) {
    setItems((l) => l.map((i) => (i.clave === clave && i.libre ? { ...i, libre: { ...i.libre, ...cambio } } : i)))
  }
  // "Completo" vuelve al precio del plan; "Medio mes" / "2 semanas" ponen la mitad (editable) y el detalle en el ticket.
  function elegirPeriodo(clave: string, op: (typeof PERIODOS_RAPIDOS)[number]) {
    setItems((l) =>
      l.map((i) => {
        if (i.clave !== clave) return i
        const notaAnterior = PERIODOS_RAPIDOS.some((x) => x.texto === i.nota)
        if (op.dias === null) return { ...i, libre: undefined, nota: notaAnterior ? undefined : i.nota }
        return { ...i, porClases: undefined, libre: { monto: String(r2(i.precio * op.factor)), hasta: '', dias: op.dias }, nota: !i.nota || notaAnterior ? op.texto : i.nota }
      }),
    )
  }
  function agregarDeuda(d: Deuda) {
    if (items.some((i) => i.deuda?.cobroId === d.cobroId)) return
    setItems((l) => [...l, { clave: nuevaClave(), tipo: 'deuda', id: d.cobroId, nombre: `Deuda N° ${d.numero}`, precio: d.monto, cantidad: 1, deuda: d }])
  }
  function editarItem(clave: string, cambio: Partial<Pick<Item, 'nota'>>) {
    setItems((l) => l.map((i) => (i.clave === clave ? { ...i, ...cambio } : i)))
  }
  function editarPorClases(clave: string, cambio: Partial<{ clases: string; monto: string }>) {
    setItems((l) => l.map((i) => (i.clave === clave && i.porClases ? { ...i, porClases: { ...i.porClases, ...cambio } } : i)))
  }
  function agregarProducto(p: Producto) {
    const ya = items.find((i) => i.tipo === 'producto' && i.id === p.id)
    if (p.controlaStock && (ya?.cantidad ?? 0) >= p.stock) {
      avisar(p.stock === 0 ? `${p.nombre} está agotado` : `Solo quedan ${p.stock} de ${p.nombre}`, 'error')
      return
    }
    setItems((l) => {
      if (ya) return l.map((i) => (i.clave === ya.clave ? { ...i, cantidad: i.cantidad + 1 } : i))
      return [...l, { clave: nuevaClave(), tipo: 'producto', id: p.id, nombre: p.nombre, precio: p.precio, cantidad: 1, producto: p }]
    })
  }
  function cambiarCantidad(clave: string, delta: number) {
    const item = items.find((i) => i.clave === clave)
    if (delta > 0 && item?.producto?.controlaStock && item.cantidad + delta > item.producto.stock) {
      avisar(`Solo quedan ${item.producto.stock} de ${item.nombre}`, 'error')
      return
    }
    setItems((l) => l.flatMap((i) => (i.clave !== clave ? [i] : i.cantidad + delta <= 0 ? [] : [{ ...i, cantidad: i.cantidad + delta }])))
  }

  function limpiar() {
    setAlumno(null)
    setItems([])
    setDescTipo(null)
    setDescValor('')
    setDescMotivo('')
    setMedio('Efectivo')
    setDeuda(false)
    setRecibido('')
    setMixtoQr('')
    setConFactura(false)
    setPagaraEl('')
    if (alumnoInicialId) ir('cobrar')
  }

  const problema = (() => {
    if (!caja) return 'La caja está cerrada'
    if (items.length === 0) return 'Agrega un plan o producto'
    const malLibre = items.find((i) => {
      if (!i.libre) return false
      const v = vistaVigencias[ordenPlanes.indexOf(i.clave)]
      if (i.libre.dias) return !(precioDe(i) > 0)
      return !(precioDe(i) > 0) || !esFecha(i.libre.hasta) || (v != null && i.libre.hasta < v.desde)
    })
    if (malLibre) return `Indica el monto y una fecha de vigencia válida para ${malLibre.nombre}`
    const malPorClases = items.find((i) => i.porClases && (clasesDe(i) < 1 || clasesDe(i) > 99 || !(precioDe(i) > 0)))
    if (malPorClases) return `Indica las clases y el monto por clase de ${malPorClases.nombre}`
    if (items.some((i) => i.tipo === 'plan' && !i.porClases && i.plan!.duracionUnidad !== 'SinDuracion') && !alumno) return 'Elige al alumno para cobrar el plan'
    if (debe && (!esFecha(pagaraEl) || pagaraEl < hoyIso())) return 'Indica cuándo va a pagar'
    if (!debe && medio === 'Efectivo' && montoRecibido > 0 && montoRecibido < total) return 'El monto recibido no alcanza'
    if (!debe && medio === 'Mixto' && (!(qrMixto > 0) || qrMixto >= total)) return 'Indica cuánto paga por QR en el pago mixto'
    if (!debe && conFactura && (!razon.trim() || !nit.trim())) return 'Completa razón social y NIT para la factura'
    return null
  })()

  async function cobrar() {
    if (problema) return avisar(problema, 'error')
    const pagos =
      total === 0 || debe
        ? []
        : total === 0
        ? []
        : medio === 'Mixto'
          ? [
              { medio: 'Qr' as const, monto: qrMixto },
              { medio: 'Efectivo' as const, monto: r2(total - qrMixto) },
            ].filter((p) => p.monto > 0)
          : [{ medio, monto: total }]
    const cobro: NuevoCobro = {
      alumnoId: alumno?.id ?? null,
      lineas: items.map((i) =>
        i.tipo === 'deuda'
          ? { deudaId: i.id, cantidad: 1 }
          : i.tipo === 'plan'
          ? (() => {
              const v = vistaVigencias[ordenPlanes.indexOf(i.clave)]
              const manual = v && v.desde !== v.auto
              return {
                planId: i.id,
                horarioId: i.horario?.id ?? null,
                cantidad: 1,
                ...(i.porClases ? { clases: clasesDe(i), precioPorClase: precioDe(i) } : {}),
                ...(i.libre && v ? { montoLibre: precioDe(i), vigenteHasta: i.libre.dias ? v.hasta : i.libre.hasta } : {}),
                ...(manual ? { vigenteDesde: v.desde } : {}),
                ...(!i.porClases && limpio(i.nota ?? '') ? { nota: limpio(i.nota ?? '')! } : {}),
              }
            })()
          : { productoId: i.id, cantidad: i.cantidad },
      ),
      descuento: !ofertaActiva && descuento > 0 && descTipo ? { tipo: descTipo, valor: valorDesc, motivo: limpio(descMotivo) } : null,
      ofertaId: ofertaActiva ? ofertaActiva.oferta.id : null,
      pagos,
      factura: conFactura && !debe ? { razonSocial: razon.trim(), nit: nit.trim() } : null,
      dejarDeuda: debe,
      pagaraEl: debe ? pagaraEl : null,
    }
    setEnviando(true)
    try {
      const t = await api.cobrar(cobro)
      setTicket(t)
      void recargarCaja()
      void recargarCatalogo() // el stock cambió
      cargarDeudas(alumno)
    } catch (e) {
      avisarError(e)
    } finally {
      setEnviando(false)
    }
  }

  if (!catalogo || cargandoCaja) return <Cargando />
  const [planes, productos] = catalogo
  const esPorcentajeOtro = descTipo === 'Porcentaje' && !DESCUENTOS_RAPIDOS.includes(valorDesc)

  return (
    <div className={items.length ? 'con-barra-total' : ''}>
      <div className="d-flex align-items-center justify-content-between mb-3 gap-2 flex-wrap">
        <h1 className="titulo-pagina">Cobrar</h1>
        {caja && (
          <span className="badge text-bg-success rounded-pill px-3 py-2">
            Caja abierta · {caja.cantidadCobros} cobros · {bs(caja.total)}
          </span>
        )}
      </div>

      {!caja && <AlertaCajaCerrada onAbierta={() => void recargarCaja()} />}

      <div className="row g-3">
        <div className="col-lg-7 col-xl-8">
          {/* ---------------- alumno ---------------- */}
          <section className="card p-3 mb-3">
            <div className="small fw-semibold text-secondary mb-2">ALUMNO</div>
            {alumno ? (
              <div className="d-flex align-items-center gap-3 flex-wrap">
                <Avatar nombre={alumno.nombre} />
                <div className="min-w-0 flex-grow-1">
                  <div className="fw-semibold d-flex align-items-center gap-2 flex-wrap">
                    <a href={`#/alumnos/${alumno.id}`} className="text-body text-decoration-none" title="Ver ficha del alumno">
                      {alumno.nombre}
                    </a>
                    <EstadoBadge estado={alumno.estado} />
                    {alumno.esNuevo && <span className="badge rounded-pill text-bg-info">Nuevo</span>}
                  </div>
                  {alumno.membresias.length === 0 ? (
                    <div className="small text-secondary">{textoVencimiento(alumno.estado, alumno.diasRestantes, alumno.vigenteHasta)}</div>
                  ) : (
                    <div className="membresias-mini mt-1">
                      {alumno.membresias.map((m) => (
                        <span key={m.disciplina} className={`mini ${m.estado}`} title={[m.plan, m.horario].filter(Boolean).join(' · ')}>
                          {m.disciplina}: {m.estado === 'Vencido' ? `venció ${fecha(m.vigenteHasta)}` : `hasta ${fecha(m.vigenteHasta)}`}
                          {m.estado === 'Vencido' && puedeEditarAlumno && alumno.membresias.length > 1 && (
                            <button
                              type="button"
                              className="mini-quitar"
                              title={`Ya no viene a ${m.disciplina}: quitarla`}
                              aria-label={`Ya no viene a ${m.disciplina}`}
                              onClick={async () => {
                                const nuevo = await dejarDisciplina(alumno, m)
                                if (nuevo) setAlumno(nuevo)
                              }}
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="d-flex gap-2">
                  {puedeEditarAlumno && (
                    <button className="btn btn-sm btn-outline-secondary" onClick={() => setEditandoAlumno(true)} title="Editar datos del alumno">
                      <Icono n="editar" t={15} />
                    </button>
                  )}
                  <button className="btn btn-sm btn-outline-secondary" onClick={() => setAlumno(null)}>
                    Cambiar
                  </button>
                </div>
                {deudas.length > 0 && (
                  <div className="aviso-deuda w-100">
                    <Icono n="alerta" t={15} />
                    <div className="min-w-0 flex-grow-1">
                      <strong>Debe {bs(deudas.reduce((s, d) => s + d.monto, 0))}</strong>
                      {deudas.map((d) => (
                        <div key={d.cobroId} className="small text-secondary text-truncate">
                          {d.detalle} · {d.pagaraEl ? `paga el ${fecha(d.pagaraEl)}` : `desde el ${fechaDia(d.fecha)}`}
                        </div>
                      ))}
                    </div>
                    {deudas.some((d) => !items.some((i) => i.deuda?.cobroId === d.cobroId)) && (
                      <button className="btn btn-sm btn-warning" onClick={() => deudas.forEach(agregarDeuda)}>
                        Cobrar deuda
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <BuscadorAlumno onElegir={setAlumno} />
            )}
          </section>

          {/* ---------------- catálogo: planes y productos en pestañas ---------------- */}
          <CatalogoPOS planes={planes} productos={productos} items={items} onPlan={agregarPlan} onProducto={agregarProducto} />
        </div>

        {/* ---------------- detalle y pago ---------------- */}
        <div className="col-lg-5 col-xl-4" ref={panelRef}>
          <section className="card panel-cobro">
            <div className="p-3 border-bottom d-flex justify-content-between align-items-center">
              <strong>Detalle</strong>
              {items.length > 0 && (
                <button className="btn btn-sm btn-link text-secondary p-0" onClick={limpiar}>
                  Vaciar
                </button>
              )}
            </div>
            {items.length === 0 ? (
              <div className="text-secondary small text-center py-4 px-3">Toca un plan o un producto para agregarlo.</div>
            ) : (
              <div>
                {items.map((i) => {
                  const v = i.tipo === 'plan' && alumno ? vistaVigencias[ordenPlanes.indexOf(i.clave)] : null
                  const sinDuracion = i.plan?.duracionUnidad === 'SinDuracion'
                  const variosHorarios = i.plan && i.plan.horarios.length > 1
                  if (i.tipo === 'deuda')
                    return (
                      <div key={i.clave} className="fila-lista">
                        <div className="min-w-0 flex-grow-1">
                          <div className="fw-medium lh-sm">Pago de deuda N° {i.deuda!.numero}</div>
                          <div className="small text-secondary text-truncate">
                            {i.deuda!.detalle} · desde el {fechaDia(i.deuda!.fecha)}
                          </div>
                        </div>
                        <div className="tabular fw-semibold text-end" style={{ minWidth: 78 }}>
                          {bs(i.precio)}
                        </div>
                        <button className="btn btn-sm btn-link text-secondary p-1" onClick={() => cambiarCantidad(i.clave, -1)} aria-label="Quitar" title="Quitar">
                          <Icono n="basura" t={15} />
                        </button>
                      </div>
                    )
                  if (i.tipo === 'producto')
                    return (
                      <div key={i.clave} className="fila-lista">
                        <div className="min-w-0 flex-grow-1">
                          <div className="fw-medium lh-sm">{i.nombre}</div>
                          <div className="small text-secondary">{bs(i.precio)} c/u</div>
                        </div>
                        <div className="d-flex align-items-center gap-1">
                          <button className="btn btn-sm btn-outline-secondary px-2" onClick={() => cambiarCantidad(i.clave, -1)} aria-label="Uno menos">
                            <Icono n="menos" t={14} />
                          </button>
                          <span className="tabular" style={{ minWidth: 22, textAlign: 'center' }}>
                            {i.cantidad}
                          </span>
                          <button className="btn btn-sm btn-outline-secondary px-2" onClick={() => cambiarCantidad(i.clave, 1)} aria-label="Uno más">
                            <Icono n="mas" t={14} />
                          </button>
                        </div>
                        <div className="tabular fw-semibold text-end" style={{ minWidth: 78 }}>
                          {bs(totalDe(i))}
                        </div>
                      </div>
                    )
                  const conDuracion = !i.plan?.esTaller && !sinDuracion
                  const esOtro = !!i.libre && !i.libre.dias
                  const elegirOtro = () => (esOtro ? elegirPeriodo(i.clave, PERIODOS_RAPIDOS[0]) : i.libre ? editarLibre(i.clave, { dias: undefined, hasta: v?.hasta ?? '' }) : alternarLibre(i.clave, v?.hasta ?? ''))
                  return (
                    <div key={i.clave} className="linea-plan">
                      <div className="linea-cab">
                        <div className="min-w-0 flex-grow-1">
                          <div className="fw-semibold lh-sm">{i.nombre}</div>
                          {i.horario &&
                            (variosHorarios ? (
                              <button
                                type="button"
                                className="btn btn-link btn-sm p-0 text-decoration-none d-inline-flex align-items-center gap-1 small"
                                title="Cambiar horario"
                                onClick={() => setPlanSinHorario({ plan: i.plan!, alumno, itemClave: i.clave, horarioActualId: i.horario?.id })}
                              >
                                <Icono n="reloj" t={13} /> {i.horario.texto} <span className="text-secondary">· Cambiar</span>
                              </button>
                            ) : (
                              <div className="small text-secondary d-flex align-items-center gap-1">
                                <Icono n="reloj" t={13} /> {i.horario.texto}
                              </div>
                            ))}
                        </div>
                        <div className="tabular fw-semibold text-end">{bs(totalDe(i))}</div>
                        <button className="btn btn-sm btn-link text-secondary p-1 linea-quitar" onClick={() => cambiarCantidad(i.clave, -1)} aria-label="Quitar" title="Quitar">
                          <Icono n="basura" t={15} />
                        </button>
                      </div>

                      {conDuracion && !i.porClases && puedeDescontar && (
                        <div className="segmentado" role="group" aria-label="Qué paga">
                          {PERIODOS_RAPIDOS.map((op) => {
                            const activo = op.dias === null ? !i.libre : i.libre?.dias === op.dias
                            return (
                              <button key={op.texto} type="button" className={activo ? 'activo' : ''} aria-pressed={activo} onClick={() => elegirPeriodo(i.clave, op)}>
                                {op.texto}
                              </button>
                            )
                          })}
                          <button type="button" className={esOtro ? 'activo' : ''} aria-pressed={esOtro} title="Otro monto y hasta cuándo queda vigente" onClick={elegirOtro}>
                            Otro
                          </button>
                        </div>
                      )}

                      {i.libre && (
                        <div className="linea-campos">
                          <label className="campo">
                            <span>Monto</span>
                            <div className="input-group input-group-sm">
                              <span className="input-group-text">Bs</span>
                              <input className="form-control tabular" inputMode="decimal" placeholder="0" value={i.libre.monto} onChange={(e) => editarLibre(i.clave, { monto: e.target.value })} />
                            </div>
                          </label>
                          {esOtro && (
                            <label className="campo">
                              <span>Vigente hasta</span>
                              <input className="form-control form-control-sm" type="date" value={i.libre.hasta} onChange={(e) => editarLibre(i.clave, { hasta: e.target.value })} />
                            </label>
                          )}
                        </div>
                      )}

                      {i.porClases && (
                        <div className="linea-campos">
                          <label className="campo">
                            <span>Clases</span>
                            <input className="form-control form-control-sm tabular" inputMode="numeric" placeholder="0" value={i.porClases.clases} onChange={(e) => editarPorClases(i.clave, { clases: e.target.value })} />
                          </label>
                          <label className="campo">
                            <span>Precio por clase</span>
                            <div className="input-group input-group-sm">
                              <span className="input-group-text">Bs</span>
                              <input className="form-control tabular" inputMode="decimal" placeholder="0" value={i.porClases.monto} onChange={(e) => editarPorClases(i.clave, { monto: e.target.value })} />
                            </div>
                          </label>
                        </div>
                      )}

                      {!sinDuracion && !i.porClases && (
                        <label className="campo">
                          <span>Detalle en el ticket</span>
                          <input className="form-control form-control-sm" maxLength={60} placeholder="Opcional. Ej.: pagó medio mes" value={i.nota ?? ''} onChange={(e) => editarItem(i.clave, { nota: e.target.value })} />
                        </label>
                      )}

                      <div className="linea-pie">
                        <span className="d-inline-flex align-items-center gap-1 min-w-0">
                          <Icono n="calendario" t={14} />
                          <span className="tabular">
                            {i.porClases ? 'Por clases · no cambia la vigencia' : sinDuracion ? 'Sin duración' : v ? `${fecha(v.desde)} → ${fecha(v.hasta)}` : 'Elige al alumno'}
                          </span>
                        </span>
                        {conDuracion && (
                          <div className="form-check form-switch m-0 small">
                            <input className="form-check-input" type="checkbox" id={`pc-${i.clave}`} checked={!!i.porClases} onChange={() => alternarPorClases(i.clave)} />
                            <label className="form-check-label" htmlFor={`pc-${i.clave}`}>
                              Por clases
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {items.length > 0 && (
              <div className="p-3 border-top d-flex flex-column gap-3">
                {ofertasAplicables.length > 0 && (
                  <div>
                    <div className="small fw-semibold mb-2">Ofertas</div>
                    <div className="chips">
                      {ofertasAplicables.map(({ oferta, monto }) => (
                        <button
                          key={oferta.id}
                          className={`chip ${ofertaId === oferta.id ? 'activo' : ''}`}
                          onClick={() => {
                            if (ofertaId === oferta.id) {
                              setOfertaId(null)
                              setOfertaQuitada(true)
                            } else {
                              setOfertaId(oferta.id)
                              setOfertaQuitada(false)
                              setDescTipo(null)
                              setDescValor('')
                            }
                          }}
                        >
                          {oferta.nombre} · -{bs(monto)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* descuento (solo si el rol lo permite) */}
                {puedeDescontar && !ofertaActiva && (
                  <div>
                    <div className="small fw-semibold mb-2">Descuento</div>
                    <div className="chips mb-2">
                      <button className={`chip ${!descTipo ? 'activo' : ''}`} onClick={() => setDescTipo(null)}>
                        Ninguno
                      </button>
                      {DESCUENTOS_RAPIDOS.map((n) => (
                        <button
                          key={n}
                          className={`chip ${descTipo === 'Porcentaje' && valorDesc === n ? 'activo' : ''}`}
                          onClick={() => {
                            setDescTipo('Porcentaje')
                            setDescValor(String(n))
                          }}
                        >
                          {n}%
                        </button>
                      ))}
                      <button
                        className={`chip ${esPorcentajeOtro ? 'activo' : ''}`}
                        onClick={() => {
                          setDescTipo('Porcentaje')
                          if (DESCUENTOS_RAPIDOS.includes(valorDesc)) setDescValor('')
                        }}
                      >
                        Otro %
                      </button>
                      <button
                        className={`chip ${descTipo === 'Monto' ? 'activo' : ''}`}
                        onClick={() => {
                          setDescTipo('Monto')
                          setDescValor('')
                        }}
                      >
                        Monto Bs
                      </button>
                    </div>
                    {descTipo && (
                      <div className="d-flex gap-2">
                        <div className="input-group input-group-sm" style={{ maxWidth: 130 }}>
                          <span className="input-group-text">{descTipo === 'Porcentaje' ? '%' : 'Bs'}</span>
                          <input className="form-control" inputMode="decimal" placeholder="0" value={descValor} onChange={(e) => setDescValor(e.target.value)} />
                        </div>
                        <input className="form-control form-control-sm" placeholder="Motivo (ej. Promo)" value={descMotivo} onChange={(e) => setDescMotivo(e.target.value)} />
                      </div>
                    )}
                  </div>
                )}

                {/* totales */}
                <div>
                  {descuento > 0 && (
                    <>
                      <div className="d-flex justify-content-between small text-secondary">
                        <span>Subtotal</span>
                        <span className="tabular">{bs(subtotal)}</span>
                      </div>
                      <div className="d-flex justify-content-between small text-success">
                        <span>{ofertaActiva ? `Oferta ${ofertaActiva.oferta.nombre}` : 'Descuento'}</span>
                        <span className="tabular">-{bs(descuento)}</span>
                      </div>
                    </>
                  )}
                  <div className="d-flex justify-content-between align-items-end mt-1">
                    <span className="fw-semibold">Total</span>
                    <span className="total-grande">{bs(total)}</span>
                  </div>
                </div>

                {/* medio de pago */}
                {total > 0 && sePuedeDejarDeuda && (
                  <div className={`interruptor-deuda ${debe ? 'activo' : ''}`}>
                    <div className="form-check form-switch m-0">
                      <input className="form-check-input" type="checkbox" id="dejarDeuda" checked={deuda} onChange={(e) => setDeuda(e.target.checked)} />
                      <label className="form-check-label small fw-semibold" htmlFor="dejarDeuda">
                        Dejar como deuda
                      </label>
                    </div>
                    <div className="small text-secondary">Activa el plan ahora y paga después.</div>
                  </div>
                )}
                {total > 0 && (
                  <div>
                    {!debe && (
                      <>
                        <div className="small fw-semibold mb-2">¿Cómo paga?</div>
                        <div className="medios mb-2">
                          {(['Efectivo', 'Qr', 'Tarjeta', 'Mixto'] as Medio[]).map((m) => (
                            <button key={m} className={`btn btn-outline-dark-tema ${medio === m ? 'active' : ''}`} onClick={() => setMedio(m)}>
                              {m === 'Qr' ? 'QR' : m}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    {debe && (
                      <div className="d-flex flex-column gap-2">
                        <label className="campo">
                          <span>¿Cuándo va a pagar?</span>
                          <div className="d-flex gap-2 flex-wrap align-items-center">
                            <input className="form-control form-control-sm" style={{ maxWidth: 160 }} type="date" min={hoyIso()} value={pagaraEl} onChange={(e) => setPagaraEl(e.target.value)} />
                            {[
                              ['Mañana', 1],
                              ['En 3 días', 3],
                              ['En 1 semana', 7],
                            ].map(([t, d]) => (
                              <button key={t} type="button" className={`chip ${pagaraEl === sumarDias(hoyIso(), d as number) ? 'activo' : ''}`} onClick={() => setPagaraEl(sumarDias(hoyIso(), d as number))}>
                                {t}
                              </button>
                            ))}
                          </div>
                        </label>
                        <div className="small text-secondary">
                          El plan queda activo{vistaVigencias.some((v) => v?.sigueCiclo) ? ' siguiendo su ciclo (desde el día después de que venció)' : ' desde hoy'} y <strong>{alumno?.nombre}</strong> queda debiendo {bs(total)}. No entra a la caja hasta que pague; ese día la campanita avisa.
                        </div>
                      </div>
                    )}
                    {!debe && medio === 'Efectivo' && (
                      <div className="d-flex align-items-center gap-2">
                        <div className="input-group input-group-sm" style={{ maxWidth: 170 }}>
                          <span className="input-group-text">Recibe Bs</span>
                          <input className="form-control" inputMode="decimal" value={recibido} onChange={(e) => setRecibido(e.target.value)} placeholder={String(total)} />
                        </div>
                        {vuelto !== null && (
                          <span className={`small fw-semibold ${vuelto < 0 ? 'text-danger' : ''}`}>{vuelto < 0 ? `Faltan ${bs(-vuelto)}` : `Vuelto ${bs(vuelto)}`}</span>
                        )}
                      </div>
                    )}
                    {!debe && medio === 'Qr' && <div className="small text-secondary">Verifica en la app del banco que el pago llegó antes de cobrar.</div>}
                    {!debe && medio === 'Mixto' && (
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <div className="input-group input-group-sm" style={{ maxWidth: 150 }}>
                          <span className="input-group-text">QR Bs</span>
                          <input className="form-control" inputMode="decimal" placeholder="0" value={mixtoQr} onChange={(e) => setMixtoQr(e.target.value)} />
                        </div>
                        <span className="small">
                          + Efectivo <strong className="tabular">{bs(r2(total - qrMixto))}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* factura */}
                <div className={debe ? 'd-none' : ''}>
                  <div className="form-check form-switch">
                    <input className="form-check-input" type="checkbox" id="conFactura" checked={conFactura} onChange={(e) => setConFactura(e.target.checked)} />
                    <label className="form-check-label small fw-semibold" htmlFor="conFactura">
                      Pide factura
                    </label>
                  </div>
                  {conFactura && (
                    <div className="d-flex gap-2 mt-2">
                      <input className="form-control form-control-sm" placeholder="Razón social" value={razon} onChange={(e) => setRazon(e.target.value)} />
                      <input className="form-control form-control-sm" style={{ maxWidth: 120 }} placeholder="NIT / CI" value={nit} onChange={(e) => setNit(e.target.value)} />
                    </div>
                  )}
                </div>

                {problema && <div className="small text-danger text-center fw-medium">{problema}</div>}
                <button className="btn btn-primary btn-lg w-100" disabled={enviando || !!problema} onClick={cobrar}>
                  {enviando ? 'Guardando…' : debe ? `Dejar deuda ${bs(total)}` : `Cobrar ${bs(total)}`}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {items.length > 0 && (
        <div className="barra-total-movil">
          <div>
            <div className="small text-secondary">
              {cantidadItems} {cantidadItems === 1 ? 'ítem' : 'ítems'}
            </div>
            <div className="fw-bold fs-5 tabular">{bs(total)}</div>
          </div>
          <button className="btn btn-primary" onClick={() => panelRef.current?.scrollIntoView({ behavior: 'smooth' })}>
            Ver y cobrar
          </button>
        </div>
      )}

      {editandoAlumno && alumno && (
        <FormAlumno
          alumno={alumno}
          onCerrar={() => setEditandoAlumno(false)}
          onGuardado={(actualizado) => {
            setAlumno(actualizado)
            setEditandoAlumno(false)
          }}
        />
      )}

      {planSinAlumno && (
        <SelectorAlumno
          plan={planSinAlumno}
          onCerrar={() => setPlanSinAlumno(null)}
          onElegir={(a) => {
            const p = planSinAlumno
            setAlumno(a)
            setPlanSinAlumno(null)
            pedirHorario(p, a)
          }}
        />
      )}

      {planSinHorario && (
        <SelectorHorario
          plan={planSinHorario.plan}
          alumno={planSinHorario.alumno}
          horarioActualId={planSinHorario.horarioActualId}
          onCerrar={() => setPlanSinHorario(null)}
          onElegir={(h) => {
            if (planSinHorario.itemClave) cambiarHorarioItem(planSinHorario.itemClave, h)
            else agregarItemPlan(planSinHorario.plan, h)
            setPlanSinHorario(null)
          }}
        />
      )}

      {ticket && (
        <Modal
          titulo={ticket.esDeuda ? `Deuda N° ${ticket.numero} registrada` : `Cobro N° ${ticket.numero} registrado`}
          ancho="sm"
          onCerrar={() => {
            setTicket(null)
            limpiar()
          }}
          pie={
            <>
              <BotonWhatsAppTicket ticket={ticket} telefonoInicial={alumno?.telefono} />
              <button className="btn btn-outline-secondary" onClick={() => imprimir(<TicketCobro t={ticket} />)}>
                <Icono n="imprimir" t={18} /> Imprimir
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setTicket(null)
                  limpiar()
                }}
              >
                Nuevo cobro
              </button>
            </>
          }
        >
          <div className="vista-papel">
            <TicketCobro t={ticket} />
          </div>
        </Modal>
      )}
    </div>
  )
}

/** Catálogo del punto de venta: "Todos" muestra planes y productos agrupados por sus categorías reales;
 *  las pestañas filtran dinámicamente por Planes o por cada categoría de producto. */
function CatalogoPOS({ planes, productos, items, onPlan, onProducto }: { planes: Plan[]; productos: Producto[]; items: Item[]; onPlan: (p: Plan) => void; onProducto: (p: Producto) => void }) {
  const [grupo, setGrupo] = useState<string>('todos')
  const [texto, setTexto] = useState('')
  const buscado = texto.trim().toLowerCase()
  const coincide = (nombre: string) => !buscado || nombre.toLowerCase().includes(buscado)

  // Agrupamos los productos por su categoría real (o "Productos" si no tienen categoría definida).
  const gruposProductos = useMemo(() => {
    const mapa = new Map<string, { id: string; titulo: string; lista: Producto[] }>()
    const tieneCategorias = productos.some((p) => p.categoria?.trim())
    for (const p of productos) {
      const titulo = tieneCategorias ? (p.categoria?.trim() || 'Otros productos') : 'Productos'
      const clave = `cat:${titulo.toLowerCase()}`
      const actual = mapa.get(clave) ?? { id: clave, titulo, lista: [] }
      actual.lista.push(p)
      mapa.set(clave, actual)
    }
    return [...mapa.values()]
  }, [productos])

  const ver = (id: string) => !!buscado || grupo === 'todos' || grupo === id
  const secciones = [
    { id: 'planes', titulo: 'Planes', planes: ver('planes') ? planes.filter((p) => coincide(p.nombre)) : [], productos: [] as Producto[] },
    ...gruposProductos.map((g) => ({
      id: g.id,
      titulo: g.titulo,
      planes: [] as Plan[],
      productos: ver(g.id) ? g.lista.filter((p) => coincide(p.nombre)) : [],
    })),
  ].filter((s) => s.planes.length + s.productos.length > 0)
  const conTitulos = secciones.length > 1

  const pestanas: { id: string; texto: string; cantidad?: number }[] = [
    { id: 'todos', texto: 'Todos' },
    { id: 'planes', texto: 'Planes', cantidad: planes.length },
    ...gruposProductos.map((g) => ({ id: g.id, texto: g.titulo, cantidad: g.lista.length })),
  ]

  return (
    <section className="mb-3">
      <div className="barra-catalogo mb-3">
        <Buscador tamano="sm" className="buscador-catalogo" placeholder="Buscar plan o producto" valor={texto} onChange={setTexto} />
        <div className="pestanas-catalogo">
          {pestanas
            .filter((t) => t.cantidad === undefined || t.cantidad > 0)
            .map((t) => (
              <button
                key={t.id}
                className={`pestana ${grupo === t.id && !buscado ? 'activa' : ''}`}
                onClick={() => {
                  setGrupo(t.id)
                  setTexto('')
                }}
              >
                {t.id === 'planes' && <Icono n="pesa" t={16} />}
                {t.texto} {t.cantidad !== undefined && <span className="cantidad">({t.cantidad})</span>}
              </button>
            ))}
        </div>
      </div>

      {secciones.map((s) => (
        <div key={s.id} className="mb-3">
          {conTitulos && <div className="small fw-semibold text-secondary mb-2 text-uppercase">{s.titulo}</div>}
          {s.planes.length > 0 && (
            <div className="rejilla-botones">
              {s.planes.map((p) => {
                const veces = items.filter((i) => i.tipo === 'plan' && i.id === p.id).length
                const detalle = p.horarios.length > 1 ? `${p.horarios.length} horarios` : (p.horarios[0]?.texto ?? p.duracionTexto)
                return (
                  <button key={p.id} className={`boton-item ${veces ? 'elegido' : ''}`} onClick={() => onPlan(p)}>
                    {p.disciplinaNombre && <span className="etiqueta-disciplina">{p.disciplinaNombre}</span>}
                    <span className="nombre">{p.nombre}</span>
                    <span className="d-flex justify-content-between align-items-end gap-1">
                      <span className="detalle">{veces ? `En el cobro${veces > 1 ? ` ×${veces}` : ''}` : detalle}</span>
                      <span className="precio">{bs(p.precio)}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          {s.productos.length > 0 && (
            <div className="rejilla-productos">
              {s.productos.map((p) => {
                const enCarrito = items.find((i) => i.tipo === 'producto' && i.id === p.id)
                return (
                  <button key={p.id} className={`tarjeta-producto ${enCarrito ? 'elegido' : ''}`} disabled={p.agotado} onClick={() => onProducto(p)}>
                    <div className="foto">
                      {p.imagen ? <img src={p.imagen} alt="" loading="lazy" /> : <span className="foto-vacia">{p.nombre.slice(0, 1).toUpperCase()}</span>}
                      {p.controlaStock && <span className={`stock-uds ${p.agotado ? 'agotado' : p.stockBajo ? 'bajo' : ''}`}>{p.agotado ? 'Agotado' : `${p.stock} uds.`}</span>}
                      {enCarrito && <span className="contador">{enCarrito.cantidad}</span>}
                      <span className="precio-foto">{bs(p.precio)}</span>
                    </div>
                    <div className="cuerpo">
                      <span className="nombre">{p.nombre}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      ))}

      {secciones.length === 0 && (
        <div className="small text-secondary py-4 text-center">{buscado ? `No hay planes ni productos con "${texto.trim()}".` : 'No hay nada en esta pestaña.'}</div>
      )}
    </section>
  )
}

/** "¿En qué horario viene?": los horarios del plan, con el que ya tenía la alumna en esa disciplina marcado. */
function SelectorHorario({
  plan,
  alumno,
  horarioActualId,
  onCerrar,
  onElegir,
}: {
  plan: Plan
  alumno: Alumno | null
  horarioActualId?: string | null
  onCerrar: () => void
  onElegir: (h: Horario) => void
}) {
  const actual = horarioActualId ?? alumno?.membresias.find((m) => (m.disciplinaId ?? null) === (plan.disciplinaId ?? null))?.horarioId
  const dosColumnas = plan.horarios.length > 2
  return (
    <Modal
      titulo={
        <>
          ¿En qué horario viene a <span className="text-primary-emphasis">{plan.nombre}</span>?
        </>
      }
      ancho={dosColumnas ? 'md' : 'sm'}
      onCerrar={onCerrar}
    >
      {alumno && <div className="small text-secondary mb-2">{alumno.nombre}</div>}
      <div className="row g-2">
        {plan.horarios.map((h) => (
          <div key={h.id} className={dosColumnas ? 'col-sm-6' : 'col-12'}>
            <button className={`opcion-horario mb-0 h-100 ${h.id === actual ? 'actual' : ''}`} onClick={() => onElegir(h)}>
              <Icono n="reloj" t={18} />
              <span className="flex-grow-1 fw-medium">{h.texto}</span>
              {h.id === actual && <span className="badge rounded-pill text-bg-primary">Su horario</span>}
            </button>
          </div>
        ))}
      </div>
    </Modal>
  )
}

/* ---------------- lógica y fila compartida para buscar/elegir alumno en Cobrar ---------------- */
const PRIORIDAD_ESTADO: Record<EstadoMembresia, number> = { Vencido: 0, PorVencer: 1, AlDia: 2, SinPlan: 3 }

function filtrarYOrdenarAlumnos(todos: Alumno[], texto: string, plan?: Plan): Alumno[] {
  const buscado = texto.trim().toLowerCase()
  const estadoParaOrden = (a: Alumno): EstadoMembresia =>
    plan ? (a.membresias.find((m) => (m.disciplinaId ?? null) === (plan.disciplinaId ?? null))?.estado ?? 'SinPlan') : a.estado
  return todos
    .filter((a) => !buscado || a.nombre.toLowerCase().includes(buscado) || (a.ci ?? '').toLowerCase().includes(buscado) || (a.telefono ?? '').includes(buscado))
    .sort((a, b) => PRIORIDAD_ESTADO[estadoParaOrden(a)] - PRIORIDAD_ESTADO[estadoParaOrden(b)] || a.nombre.localeCompare(b.nombre))
}

function FilaOpcionAlumno({ alumno: a, plan, onElegir }: { alumno: Alumno; plan?: Plan; onElegir: (a: Alumno) => void }) {
  const deLaDisciplina = plan ? a.membresias.find((m) => (m.disciplinaId ?? null) === (plan.disciplinaId ?? null)) : a.membresias[0]
  const estado = plan ? (deLaDisciplina?.estado ?? 'SinPlan') : a.estado
  const subtitulo = (() => {
    if (deLaDisciplina) {
      return `${deLaDisciplina.plan}${deLaDisciplina.horario ? ` (${deLaDisciplina.horario})` : ''} · ${textoVencimiento(deLaDisciplina.estado, deLaDisciplina.diasRestantes, deLaDisciplina.vigenteHasta)}`
    }
    if (plan && a.membresias.length) {
      return `Sin ${plan.disciplinaNombre ?? 'este plan'} · tiene ${a.membresias.map((x) => x.disciplina).join(', ')}`
    }
    return [a.ci && `CI ${a.ci}`, a.telefono, textoVencimiento(a.estado, a.diasRestantes, a.vigenteHasta)].filter(Boolean).join(' · ')
  })()

  return (
    <button type="button" className="fila-lista" onClick={() => onElegir(a)}>
      <Avatar nombre={a.nombre} />
      <div className="min-w-0 flex-grow-1">
        <div className="fw-medium text-truncate">{a.nombre}</div>
        <div className="small text-secondary text-truncate">{subtitulo}</div>
      </div>
      {(!plan || deLaDisciplina) && <EstadoBadge estado={estado} />}
    </button>
  )
}

/** "¿Para quién es este plan?": modal cuando se toca un plan sin haber elegido alumno antes. */
function SelectorAlumno({ plan, onCerrar, onElegir }: { plan: Plan; onCerrar: () => void; onElegir: (a: Alumno) => void }) {
  const [todos, setTodos] = useState<Alumno[] | null>(null)
  const [texto, setTexto] = useState('')
  const [nuevo, setNuevo] = useState(false)

  useEffect(() => {
    api.alumnos().then(setTodos, avisarError)
  }, [])

  const lista = useMemo(() => filtrarYOrdenarAlumnos(todos ?? [], texto, plan), [todos, texto, plan])

  if (nuevo)
    return (
      <FormAlumno
        nombreInicial={texto.trim()}
        onCerrar={() => setNuevo(false)}
        onGuardado={(a) => {
          setNuevo(false)
          onElegir(a)
        }}
      />
    )

  return (
    <Modal
      titulo={
        <>
          ¿Para quién es <span className="text-primary-emphasis">{plan.nombre}</span>?
        </>
      }
      ancho="lg"
      onCerrar={onCerrar}
      pie={
        <button className="btn btn-outline-secondary me-auto" onClick={() => setNuevo(true)}>
          <Icono n="mas" t={16} /> Registrar alumno nuevo
        </button>
      }
    >
      <Buscador className="mb-2" autoFocus placeholder="Buscar por nombre, CI o celular…" valor={texto} onChange={setTexto} />
      {!todos ? (
        <Cargando />
      ) : (
        <div className="border rounded" style={{ maxHeight: '42vh', overflowY: 'auto' }}>
          {lista.length === 0 && <div className="p-3 small text-secondary">No hay alumnos con "{texto}". Regístralo como nuevo.</div>}
          <div className="row g-0">
            {lista.map((a) => (
              <div key={a.id} className="col-md-6 border-bottom">
                <FilaOpcionAlumno alumno={a} plan={plan} onElegir={onElegir} />
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}

function BuscadorAlumno({ onElegir }: { onElegir: (a: Alumno) => void }) {
  const [texto, setTexto] = useState('')
  const [todos, setTodos] = useState<Alumno[] | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [nuevo, setNuevo] = useState(false)
  const contenedorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierto || todos) return
    api.alumnos().then(setTodos, avisarError)
  }, [abierto, todos])

  useEffect(() => {
    const fuera = (e: MouseEvent) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) setAbierto(false)
    }
    document.addEventListener('mousedown', fuera)
    return () => document.removeEventListener('mousedown', fuera)
  }, [])

  const resultados = useMemo(() => filtrarYOrdenarAlumnos(todos ?? [], texto).slice(0, 25), [todos, texto])
  const mostrarLista = abierto && (texto.trim().length > 0 || (todos && todos.length > 0))

  return (
    <div className="position-relative" ref={contenedorRef}>
      <Buscador
        placeholder="Buscar alumno por nombre, CI o celular…"
        valor={texto}
        onFocus={() => setAbierto(true)}
        onChange={(v) => {
          setTexto(v)
          setAbierto(true)
        }}
      >
        <button type="button" className="btn btn-outline-secondary" onClick={() => setNuevo(true)}>
          <Icono n="mas" t={18} /> <span className="d-none d-sm-inline">Nuevo</span>
        </button>
      </Buscador>
      <div className="form-text">Para vender solo productos no hace falta elegir alumno.</div>
      {mostrarLista && (
        <div className="resultados-busqueda shadow">
          {!todos ? (
            <Cargando />
          ) : (
            <>
              {resultados.length === 0 && <div className="p-3 small text-secondary">No hay alumnos con "{texto}".</div>}
              {resultados.map((a) => (
                <FilaOpcionAlumno key={a.id} alumno={a} onElegir={onElegir} />
              ))}
              {texto.trim() && (
                <button type="button" className="fila-lista text-primary-emphasis" onClick={() => setNuevo(true)}>
                  <Icono n="mas" /> Registrar "{texto.trim()}" como alumno nuevo
                </button>
              )}
            </>
          )}
        </div>
      )}
      {nuevo && (
        <FormAlumno
          nombreInicial={texto.trim()}
          onCerrar={() => setNuevo(false)}
          onGuardado={(a) => {
            setNuevo(false)
            onElegir(a)
          }}
        />
      )}
    </div>
  )
}
