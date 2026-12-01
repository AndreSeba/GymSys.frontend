import { useState, type FormEvent } from 'react'
import { api, setSesion } from '../api'
import { Icono } from '../Icono'
import { LEMA_SISTEMA, NOMBRE_SISTEMA } from '../marca'
import { avisarError } from '../ui'

export function Login() {
  const [usuario, setUsuario] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    try {
      setSesion(await api.login(usuario.trim(), contrasena))
      location.hash = ''
    } catch (err) {
      avisarError(err)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="pantalla-login">
      <form className="card tarjeta-login shadow-lg p-4" onSubmit={entrar}>
        <div className="d-flex align-items-center gap-2 mb-4">
          <div className="marca-logo">
            <Icono n="pesa" t={22} />
          </div>
          <div>
            <div className="fw-bold fs-5 lh-1">{NOMBRE_SISTEMA}</div>
            <div className="text-secondary small">{LEMA_SISTEMA}</div>
          </div>
        </div>
        <label className="form-label small fw-semibold" htmlFor="usuario">
          Usuario
        </label>
        <input
          id="usuario"
          className="form-control form-control-lg mb-3"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
        />
        <label className="form-label small fw-semibold" htmlFor="contrasena">
          Contraseña
        </label>
        <input
          id="contrasena"
          className="form-control form-control-lg mb-4"
          type="password"
          autoComplete="current-password"
          required
          value={contrasena}
          onChange={(e) => setContrasena(e.target.value)}
        />
        <button className="btn btn-primary btn-lg w-100" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}
