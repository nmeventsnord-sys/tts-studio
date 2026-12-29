import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../lib/session'
import '../styles/connexion.css'

/**
 * « Connecte-toi ou crée ton espace en un clic » — style du site timetosmile.fr (ivoire, navy, jaune, Montserrat).
 * Un seul formulaire : email de réservation + mot de passe.
 * - Première visite : l'espace est créé et un email de validation Time To Smile part.
 * - Visites suivantes : connexion directe.
 */
type Etape = 'form' | 'envoye' | 'non-valide' | 'oubli' | 'oubli-envoye'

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
    <main className="cx">
      <div className="cx-in">
        <a className="cx-logo" href="https://www.timetosmile.fr" aria-label="Time To Smile, retour au site">
          <img src="/brand/logo.png" width={48} height={48} alt="" />
          <span>Time To Smile</span>
        </a>

        <section className="cx-card" aria-live="polite">
          {(etape === 'envoye' || etape === 'non-valide') && (
            <>
              <p className="cx-sur">{etape === 'envoye' ? 'Espace créé' : 'Dernière étape'}</p>
              <h1>Valide ton adresse email</h1>
              <p className="cx-txt">
                {etape === 'envoye'
                  ? <>On vient d'envoyer un email à <b>{email}</b>. Clique sur « Valider mon espace » : tu arrives directement dans le Studio.</>
                  : <>Ton espace existe mais ton adresse n'est pas encore validée. Clique sur le lien reçu à <b>{email}</b>, ou demande-en un nouveau.</>}
              </p>
              <p className="cx-aide">Rien reçu après quelques minutes ? Regarde dans les indésirables.</p>
              {err && <p className="cx-err" role="alert">{err}</p>}
              {renvoye
                ? <p className="cx-ok">Un nouvel email vient de partir.</p>
                : <button type="button" className="cx-btn cx-btn-contour" disabled={busy} onClick={renvoyer}>{busy ? 'Envoi…' : "Renvoyer l'email"}</button>}
              <button type="button" className="cx-lien" onClick={() => go('form')}>Modifier l'adresse email</button>
            </>
          )}

          {etape === 'oubli-envoye' && (
            <>
              <h1>Regarde ta boîte mail</h1>
              <p className="cx-txt">Si un espace existe pour <b>{email}</b>, un email vient de partir avec un lien pour choisir un nouveau mot de passe.</p>
              <button type="button" className="cx-lien" onClick={() => go('form')}>Retour à la connexion</button>
            </>
          )}

          {(etape === 'form' || etape === 'oubli') && (
            <form onSubmit={submit} noValidate={false}>
              {etape === 'form' ? (
                <>
                  <h1>Connecte-toi ou crée ton espace en un clic</h1>
                  <p className="cx-txt">Ton template, tes photos après l'événement et ta réservation, au même endroit.</p>
                </>
              ) : (
                <>
                  <h1>Mot de passe oublié</h1>
                  <p className="cx-txt">Indique ton email : tu recevras un lien pour en choisir un nouveau.</p>
                </>
              )}

              {err && <p className="cx-err" role="alert">{err}</p>}

              <label className="cx-champ">
                <span>Email de ta réservation</span>
                <input
                  type="email" inputMode="email" required autoComplete="email" autoFocus
                  placeholder="prenom.nom@gmail.com"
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
                  <small>Première visite : choisis-le maintenant, 6 caractères minimum.</small>
                </label>
              )}

              <button className="cx-btn" disabled={busy}>
                {busy ? 'Un instant…' : etape === 'form' ? 'Créer mon espace' : 'Recevoir le lien'}
              </button>

              {etape === 'form'
                ? <>
                    <p className="cx-aide cx-centre">Déjà un espace ? Le même bouton te connecte.</p>
                    <button type="button" className="cx-lien" onClick={() => go('oubli')}>Mot de passe oublié ?</button>
                  </>
                : <button type="button" className="cx-lien" onClick={() => go('form')}>Retour à la connexion</button>}
            </form>
          )}
        </section>

        <p className="cx-pied">
          Une question ? <a href="tel:+33685275465">06 85 27 54 65</a> · <a href="mailto:contact@timetosmile.fr">contact@timetosmile.fr</a>
        </p>
      </div>
    </main>
  )
}
