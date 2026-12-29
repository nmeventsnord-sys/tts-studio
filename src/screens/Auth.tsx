import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Hero } from '../components/Hero'
import { useSession } from '../lib/session'

/**
 * Espace client en un clic : email de réservation + mot de passe.
 * Première visite : l'espace est créé avec ce mot de passe. Visites suivantes : connexion.
 * Les comptes de l'équipe Time To Smile utilisent le même formulaire.
 */
export default function Auth() {
  const { identity, enter, forgot } = useSession()
  const nav = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [oubli, setOubli] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sent, setSent] = useState(false)

  if (identity) return <Navigate to={from} replace />

  const toggle = (v: boolean) => { setOubli(v); setErr(''); setSent(false) }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(''); setBusy(true)
    try {
      if (oubli) { await forgot(email); setSent(true); return }
      await enter(email, password)
      nav(from, { replace: true })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <Hero
        title={oubli ? 'Mot de passe oublié' : 'Ton espace Time To Smile'}
        sub={oubli
          ? 'Indique ton email : tu recevras un lien pour choisir un nouveau mot de passe.'
          : 'Ton template, tes photos après l’événement et ta réservation, au même endroit.'}
      />
      <div className="wrap">
        <form className="auth" onSubmit={submit}>
          {err && <div className="err">{err}</div>}
          {sent && <div className="info">Si un espace existe pour <b>{email}</b>, un email vient de partir. Pense à regarder dans les indésirables.</div>}

          {!sent && (
            <div className="field">
              <label htmlFor="email">Email de ta réservation</label>
              <input
                id="email" type="email" required autoComplete="email" autoFocus
                placeholder="ex. sophie.martin@gmail.com"
                value={email} onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          )}
          {!oubli && (
            <div className="field">
              <label htmlFor="pw">Mot de passe</label>
              <div className="pw">
                <input
                  id="pw" type={showPw ? 'text' : 'password'} required minLength={6} autoComplete="current-password"
                  value={password} onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="linkbtn" onClick={() => setShowPw(!showPw)}>{showPw ? 'Masquer' : 'Afficher'}</button>
              </div>
              <small>Première visite ? Choisis-le maintenant (6 caractères minimum) : ton espace est créé tout de suite.</small>
            </div>
          )}

          {!sent && (
            <button className="btn" disabled={busy}>
              {busy ? 'Un instant…' : oubli ? 'Recevoir le lien' : 'Accéder à mon espace'}
            </button>
          )}

          <p className="note">
            {oubli
              ? <button type="button" className="linkbtn" onClick={() => toggle(false)}>← Retour</button>
              : <button type="button" className="linkbtn" onClick={() => toggle(true)}>Mot de passe oublié ?</button>}
            <br />
            Un souci ? <a href="mailto:contact@timetosmile.fr">contact@timetosmile.fr</a> · <a href="tel:+33685275465">06 85 27 54 65</a>
          </p>
        </form>
      </div>
    </section>
  )
}
