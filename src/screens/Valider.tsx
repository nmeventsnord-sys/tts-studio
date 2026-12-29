import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { EmailOtpType } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import '../styles/connexion.css'

/**
 * Lien du mail « Validez votre espace » : vérifie le jeton ici même puis ouvre l'espace.
 * Aucune redirection Supabase : le client reste toujours sur perso.timetosmile.fr.
 */
export default function Valider() {
  const nav = useNavigate()
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const token_hash = p.get('token_hash')
    const type = (p.get('type') || 'signup') as EmailOtpType
    if (!token_hash) { nav('/', { replace: true }); return }
    supabase.auth.verifyOtp({ token_hash, type }).then(async ({ error }) => {
      if (!error) { nav('/', { replace: true }); return }
      // Lien déjà utilisé : si la session est ouverte, on entre quand même.
      const { data } = await supabase.auth.getSession()
      if (data.session) { nav('/', { replace: true }); return }
      setErreur('Ce lien a déjà servi ou a expiré. Connectez-vous avec votre email et votre mot de passe.')
    })
  }, [nav])

  return (
    <main className="cx cx-centre">
      <div className="cx-in">
      <section className="cx-card" aria-live="polite">
        <a className="cx-marque" href="https://www.timetosmile.fr">Time To Smile<i aria-hidden="true" /></a>
        {erreur ? (
          <>
            <h1>Lien expiré</h1>
            <p className="cx-txt">{erreur}</p>
            <button type="button" className="cx-btn" style={{ marginTop: 16 }} onClick={() => nav('/connexion', { replace: true })}>Me connecter</button>
          </>
        ) : (
          <>
            <h1>Validation de votre espace…</h1>
            <p className="cx-txt">Un instant, nous ouvrons votre espace.</p>
          </>
        )}
      </section>
      </div>
    </main>
  )
}
