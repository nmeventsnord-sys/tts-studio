import { useNavigate } from 'react-router-dom'
import { useSession } from '../lib/session'

/** Barre haute de l'espace client : marque (+ « Studio »), email, déconnexion. */
export function EspaceTop({ titre }: { titre?: string }) {
  const { identity, signOut } = useSession()
  const nav = useNavigate()
  return (
    <header className="es-top">
      <div className="es-top-in">
        <button type="button" className="cx-marque" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }} onClick={() => nav('/')}>
          Time To Smile<i aria-hidden="true" />{titre && <small className="es-titre">{titre}</small>}
        </button>
        <div className="es-qui">
          <span>{identity?.email}</span>
          {titre
            ? <button type="button" className="cx-lien" onClick={() => nav('/')}>Mon espace</button>
            : <button type="button" className="cx-lien" onClick={() => signOut().then(() => nav('/connexion'))}>Se déconnecter</button>}
        </div>
      </div>
    </header>
  )
}
