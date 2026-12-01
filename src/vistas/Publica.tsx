import { useEffect, useState } from 'react'
import { api, mensajeError } from '../api'
import { textoSobre } from '../apariencia'
import { bs, fecha } from '../formato'
import type { PaginaPublica, PlanPublico } from '../tipos'

/** La página que ve quien escanea el QR: sin sesión, pensada para el celular. Muestra lo que el gimnasio vende, no lo que gestiona. */
export function Publica({ sucursalId }: { sucursalId: string }) {
  const [pagina, setPagina] = useState<PaginaPublica | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ampliada, setAmpliada] = useState<string | null>(null)

  useEffect(() => {
    api.paginaPublica(sucursalId).then(
      (p) => {
        setPagina(p)
        document.title = `${p.gimnasio} · ${p.sucursal}`
      },
      (e) => setError(mensajeError(e)),
    )
  }, [sucursalId])

  if (error) {
    return (
      <div className="pub-centro">
        <h1 className="h5">No encontramos esta página</h1>
        <p className="text-secondary">{error}</p>
      </div>
    )
  }
  if (!pagina) return <div className="pub-centro text-secondary">Cargando…</div>

  const color = pagina.colorMarca
  const telefono = pagina.telefono?.replace(/[^\d]/g, '') ?? ''
  const mensaje = encodeURIComponent(`Hola ${pagina.gimnasio}, vi su página y quisiera más información.`)
  const whatsapp = telefono ? `https://wa.me/${telefono.length === 8 ? '591' + telefono : telefono}?text=${mensaje}` : null
  const vacio = pagina.disciplinas.length === 0 && pagina.otrosPlanes.length === 0 && pagina.talleres.length === 0

  return (
    <div className="pub" style={{ ['--pub-color' as string]: color, ['--pub-sobre' as string]: textoSobre(color) }}>
      <header className="pub-cabecera">
        {pagina.logo && <img src={pagina.logo} alt="" className="pub-logo" />}
        <div>
          <h1>{pagina.gimnasio}</h1>
          <div className="pub-sub">{pagina.sucursal}</div>
        </div>
      </header>

      {pagina.banners.length > 0 && (
        <div className="pub-banners" aria-label="Afiches">
          {pagina.banners.map((b) => (
            <img key={b.titulo + b.imagen.length} src={b.imagen} alt={b.titulo} className="pub-banner" onClick={() => setAmpliada(b.imagen)} />
          ))}
        </div>
      )}
      {ampliada && (
        <div className="pub-visor" onClick={() => setAmpliada(null)} role="dialog" aria-label="Afiche ampliado">
          <img src={ampliada} alt="" />
        </div>
      )}

      <main className="pub-contenido">
        {pagina.ofertas.length > 0 && (
          <section>
            <h2>Ofertas</h2>
            <div className="pub-rejilla">
              {pagina.ofertas.map((o) => (
                <article key={o.nombre} className="pub-oferta">
                  <div className="pub-oferta-valor">{o.descuento}</div>
                  <div className="fw-semibold">{o.nombre}</div>
                  {o.descripcion && <div className="small">{o.descripcion}</div>}
                  {o.planes.length > 0 && <div className="small opacity-75">En: {o.planes.join(', ')}</div>}
                  {o.hasta && <div className="small opacity-75">Hasta el {fecha(o.hasta)}</div>}
                </article>
              ))}
            </div>
          </section>
        )}

        {pagina.talleres.length > 0 && (
          <section>
            <h2>Talleres y cursos</h2>
            <div className="pub-rejilla">
              {pagina.talleres.map((t) => (
                <article key={t.nombre + t.fechaInicio} className="pub-tarjeta">
                  {t.imagen && <img src={t.imagen} alt="" className="pub-foto" />}
                  <div className="pub-cuerpo">
                    <h3>{t.nombre}</h3>
                    {t.descripcion && <p className="small text-secondary mb-1">{t.descripcion}</p>}
                    <div className="small">
                      {fecha(t.fechaInicio)}
                      {t.fechaFin && t.fechaFin !== t.fechaInicio ? ` al ${fecha(t.fechaFin)}` : ''}
                    </div>
                    {t.detalleHorario && <div className="small">{t.detalleHorario}</div>}
                    <div className="d-flex justify-content-between align-items-center mt-2">
                      <span className="pub-precio">{bs(t.precio)}</span>
                      {t.cuposLibres != null &&
                        (t.cuposLibres === 0 ? (
                          <span className="badge text-bg-danger">Sin cupos</span>
                        ) : (
                          <span className="badge text-bg-warning">Quedan {t.cuposLibres}</span>
                        ))}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {pagina.disciplinas.map((d) => (
          <section key={d.nombre}>
            <div className="pub-disciplina">
              {d.imagen && <img src={d.imagen} alt="" className="pub-foto-disc" />}
              <div>
                <h2 className="mb-0">{d.nombre}</h2>
                {d.descripcion && <div className="small text-secondary">{d.descripcion}</div>}
                <div className="small text-secondary">Clases de {d.duracionClaseMinutos} min</div>
              </div>
            </div>
            <div className="pub-rejilla">
              {d.planes.map((p) => (
                <TarjetaPlan key={p.nombre} plan={p} />
              ))}
            </div>
          </section>
        ))}

        {pagina.otrosPlanes.length > 0 && (
          <section>
            <h2>Otros planes</h2>
            <div className="pub-rejilla">
              {pagina.otrosPlanes.map((p) => (
                <TarjetaPlan key={p.nombre} plan={p} />
              ))}
            </div>
          </section>
        )}

        {vacio && <p className="text-secondary">Pronto publicaremos nuestros planes y horarios.</p>}
      </main>

      <footer className="pub-pie">
        {pagina.direccion && <div>{pagina.direccion}</div>}
        {pagina.telefono && <div>{pagina.telefono}</div>}
      </footer>
      {whatsapp && (
        <a className="pub-whatsapp" href={whatsapp} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp para más información">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1a14 14 0 0 1-5.6-4.5c-.9-1.1-1.4-2.300-1.4-3.100 0-.8.4-1.200.6-1.400.2-.2.4-.3.6-.3h.4c.2 0 .4 0 .6.5l.8 1.900c.1.2.1.3 0 .5l-.3.4-.3.400c-.1.100-.3.300-.1.600a8 8 0 0 0 3.700 3.100c.3.1.5.1.6-.1l.8-1c.2-.2.4-.2.600-.1l1.800.9c.3.1.5.2.5.3.100.2.100.8-.1 1.500Z" />
          </svg>
          Más información
        </a>
      )}
    </div>
  )
}

function TarjetaPlan({ plan }: { plan: PlanPublico }) {
  return (
    <article className="pub-tarjeta">
      {plan.imagen && <img src={plan.imagen} alt="" className="pub-foto" />}
      <div className="pub-cuerpo">
        <h3>{plan.nombre}</h3>
        {plan.descripcion && <p className="small text-secondary mb-1">{plan.descripcion}</p>}
        {plan.horarios.length > 0 && (
          <ul className="pub-horarios">
            {plan.horarios.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}
        <div className="d-flex justify-content-between align-items-baseline mt-2">
          <span className="pub-precio">{bs(plan.precio)}</span>
          <span className="small text-secondary">{plan.duracionTexto}</span>
        </div>
      </div>
    </article>
  )
}
