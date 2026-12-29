import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Hero } from '../components/Hero'
import { useSession } from '../lib/session'

/**
 * Connexion.
 * - Client : uniquement l'email de sa réservation. Il est vérifié dans Zing, puis le client entre
 *   directement (pas de mot de passe, pas de création de compte, pas d'email de confirmation).
 * - Équipe Time To Smile : accès discret avec email + mot de passe (mode master).
 */
type Mode = 'client' | 'equipe' | 'oubli'

export default function Auth() {
  const { identity, enter, signIn, forgot } = useSession()
  const nav = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [mode, setMode] = useState<Mode>('client')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sent, setSent] = useState(false)

  if (identity) return <Navigate to={from} replace />

  const switchMode = (m: Mode) => { setMode(m); setErr(''); setSent(false); setPassword('') }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr(''); setBusy(true)
    try {
      if (mode === 'client') await enter(email)
      else if (mode === 'equipe') await signIn(email, password)
      else { await forgot(email); setSent(true); return }
      nav(from, { replace: true })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const title = {
    client: 'Connecte-toi pour créer ton template',
    equipe: 'Accès équipe Time To Smile',
    oubli: 'Mot de passe oublié',
  }[mode]
  const sub = mode === 'client'
    ? "Indique l'email utilisé pour ta réservation : on retrouve ton événement et tu commences tout de suite."
    : 'Réservé aux comptes Time To Smile.'

  return (
    <section>
      <Hero title={title} sub={sub} />
      <div className="wrap">
        <form className="auth" onSubmit={submit}>
          {err && <div className="err">{err}</div>}
          {mode === 'oubli' && !sent && <div className="info">Indique ton email : tu recevras un lien pour choisir un nouveau mot de passe.</div>}
          {sent && <div className="info">Si un compte existe pour <b>{email}</b>, un email vient de partir. Pense à regarder dans les indésirables.</div>}

          {!sent && (
            <div className="field">
              <label htmlFor="email">{mode === 'client' ? 'Email de ta réservation' : 'Email'}</label>
              <input
                id="email" type="email" required autoComplete="email" autoFocus
                placeholder={mode === 'client' ? 'ex. sophie.martin@gmail.com' : undefined}
                value={email} onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          )}
          {mode === 'equipe' && (
            <div className="field">
              <label htmlFor="pw">Mot de passe</label>
              <input id="pw" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          )}

          {!sent && (
            <button className="btn" disabled={busy}>
              {busy ? 'Un instant…' : { client: 'Commencer', equipe: 'Se connecter', oubli: 'Recevoir le lien' }[mode]}
            </button>
          )}

          <p className="note">
            {mode === 'client' && (
              <>
                Pas de mot de passe à retenir : ton email suffit.<br />
                Un souci ? <a href="mailto:contact@timetosmile.fr">contact@timetosmile.fr</a> · <a href="tel:+33685275465">06 85 27 54 65</a>
              </>
            )}
            {mode === 'equipe' && <button type="button" className="linkbtn" onClick={() => switchMode('oubli')}>Mot de passe oublié ?</button>}
            {mode === 'oubli' && <button type="button" className="linkbtn" onClick={() => switchMode('equipe')}>← Retour</button>}
          </p>
        </form>

        <p className="note">
          {mode === 'client'
            ? <button type="button" className="linkbtn" onClick={() => switchMode('equipe')}>Accès équipe</button>
            : <button type="button" className="linkbtn" onClick={() => switchMode('client')}>← Accès client</button>}
        </p>
      </div>
    </section>
  )
}
