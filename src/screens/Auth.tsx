import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../lib/session'
import '../styles/connexion.css'

/**
 * « Connectez-vous ou créez votre espace en un clic » — mêmes règles que timetosmile.fr et sa Console
 * (Montserrat hébergée, ivoire, navy, jaune). Un seul formulaire : email de réservation + mot de passe.
 * - Première visite : l'espace est créé et un email de validation Time To Smile part.
 * - Visites suivantes : connexion directe.
 */
type Etape = 'form' | 'envoye' | 'non-valide' | 'oubli' | 'oubli-envoye'

const TEL = '03 74 47 12 36'
const TEL_LIEN = 'tel:+33374471236'

export default function Auth() {
  const { identity, enter, resend, forgot } = useSession()
  const nav = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [etape, setEtape] = useState<Etape>('form')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [renvoye, setRenvoye] = useState(false)

  if (identity) return <Navigate to={from} replace />

  const go = (e: Etape) => { setEtape(e); setErr(''); setRenvoye(false) }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    setErr(''); setBusy(true)
    try {
      if (etape === 'oubli') { await forgot(email); go('oubli-envoye'); return }
      const r = await enter(email, password)
      if (r === 'a-valider') go('envoye')
      else if (r === 'non-valide') go('non-valide')
      else nav(from, { replace: true })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function renvoyer() {
    setBusy(true); setErr('')
    try { await resend(email); setRenvoye(true) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <main className="cx cx-centre">
      <div className="cx-in">
        <section className="cx-card" aria-live="polite">
          <a className="cx-marque" href="https://www.timetosmile.fr">Time To Smile<i aria-hidden="true" /></a>

          {(etape === 'envoye' || etape === 'non-valide') && (
            <>
              <h1>Validez votre adresse email</h1>
              <p className="cx-txt">
                {etape === 'envoye'
                  ? <>Votre espace est créé. Un email vient de partir à <b>{email}</b> : cliquez sur « Valider mon espace » pour arriver directement dans le Studio.</>
                  : <>Votre espace existe, mais votre adresse n'est pas encore validée. Cliquez sur le lien reçu à <b>{email}</b>, ou demandez-en un nouveau.</>}
              </p>
              <p className="cx-msg cx-info">Rien reçu après quelques minutes ? Regardez dans les courriers indésirables.</p>
              {err && <p className="cx-msg cx-err" role="alert">{err}</p>}
              <div className="cx-form">
                {renvoye
                  ? <p className="cx-msg cx-ok" style={{ margin: 0 }}>Un nouvel email vient de partir.</p>
                  : <button type="button" className="cx-btn cx-btn-contour" disabled={busy} onClick={renvoyer}>{busy ? 'Envoi…' : "Renvoyer l'email"}</button>}
              </div>
              <div className="cx-sep"><button type="button" className="cx-lien" onClick={() => go('form')}>Modifier l'adresse email</button></div>
            </>
          )}

          {etape === 'oubli-envoye' && (
            <>
              <h1>Consultez votre boîte mail</h1>
              <p className="cx-txt">Si un espace existe pour <b>{email}</b>, un email vient de partir avec un lien pour choisir un nouveau mot de passe. Il est valable une heure.</p>
              <div className="cx-sep"><button type="button" className="cx-lien" onClick={() => go('form')}>Retour à la connexion</button></div>
            </>
          )}

          {(etape === 'form' || etape === 'oubli') && (
            <>
              {etape === 'form' ? (
                <>
                  <h1>Connectez-vous ou créez votre espace en un clic</h1>
                  <p className="cx-txt">Votre template, vos photos après l'événement et votre réservation, au même endroit.</p>
                </>
              ) : (
                <>
                  <h1>Mot de passe oublié</h1>
                  <p className="cx-txt">Indiquez votre email : vous recevrez un lien pour en choisir un nouveau.</p>
                </>
              )}

              {err && <p className="cx-msg cx-err" role="alert">{err}</p>}

              <form className="cx-form" onSubmit={submit}>
                <label className="cx-champ">
                  <span>Email de votre réservation</span>
                  <input
                    type="email" inputMode="email" required autoComplete="email" autoFocus
                    placeholder="prenom.nom@exemple.fr"
                    value={email} onChange={(e) => setEmail(e.target.value)}
                  />
                </label>

                {etape === 'form' && (
                  <label className="cx-champ">
                    <span>Mot de passe</span>
                    <span className="cx-pw">
                      <input
                        type={showPw ? 'text' : 'password'} required minLength={6} autoComplete="current-password"
                        value={password} onChange={(e) => setPassword(e.target.value)}
                      />
                      <button type="button" onClick={() => setShowPw(!showPw)} aria-pressed={showPw}>{showPw ? 'Masquer' : 'Afficher'}</button>
                    </span>
                    <small>Première visite : choisissez-le maintenant, 6 caractères minimum.</small>
                  </label>
                )}

                <button className="cx-btn" disabled={busy}>
                  {busy ? 'Un instant…' : etape === 'form' ? 'Créer mon espace' : 'Recevoir le lien'}
                </button>
              </form>

              <div className="cx-sep">
                {etape === 'form'
                  ? <>
                      <span>Vous avez déjà un espace ? Le même bouton vous connecte.</span>
                      <button type="button" className="cx-lien" onClick={() => go('oubli')}>Mot de passe oublié ?</button>
                    </>
                  : <button type="button" className="cx-lien" onClick={() => go('form')}>Retour à la connexion</button>}
              </div>
            </>
          )}
        </section>

        <p className="cx-pied">
          Une question ? <a href={TEL_LIEN}>{TEL}</a> · <a href="mailto:contact@timetosmile.fr">contact@timetosmile.fr</a>
        </p>
      </div>
    </main>
  )
}
