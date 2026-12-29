import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSession } from './lib/session'
import Valider from './screens/Valider'
import Equipe from './screens/Equipe'
import ImportTb from './screens/ImportTb'
import Auth from './screens/Auth'
import ResetPassword from './screens/ResetPassword'
import Studio from './screens/Studio'
import Formats from './screens/Formats'
import Projets from './screens/Projets'
import Envoye from './screens/Envoye'
import Apercu from './screens/Apercu'
import Espace from './screens/Espace'
import Reservation from './screens/Reservation'

// L'éditeur (Fabric, outils image) est chargé à la demande : accueil et galerie s'ouvrent plus vite.
const Editor = lazy(() => import('./screens/Editor'))

/** Toutes les pages du Studio demandent une identité (compte ou invité). */
function RequireIdentity({ children }: { children: ReactNode }) {
  const { ready, identity, recovery } = useSession()
  const loc = useLocation()
  if (!ready) return <div className="spinner" />
  if (recovery) return <Navigate to="/reinitialiser" replace />
  if (!identity) return <Navigate to="/connexion" replace state={{ from: loc.pathname + loc.search }} />
  return <>{children}</>
}

export default function App() {
  const guard = (el: ReactNode) => <RequireIdentity>{el}</RequireIdentity>
  return (
    <Routes>
      <Route path="/connexion" element={<Auth />} />
      <Route path="/valider" element={<Valider />} />
      <Route path="/equipe" element={<Equipe />} />
      <Route path="/import-tb" element={guard(<ImportTb />)} />
      <Route path="/reinitialiser" element={<ResetPassword />} />
      <Route path="/" element={guard(<Espace />)} />
      <Route path="/reservation" element={guard(<Reservation />)} />
      <Route path="/studio" element={guard(<Studio />)} />
      <Route path="/themes" element={<Navigate to="/studio" replace />} />
      <Route path="/formats/:themeId" element={guard(<Formats />)} />
      <Route path="/editeur" element={guard(<Suspense fallback={<div className="spinner" />}><Editor /></Suspense>)} />
      <Route path="/projets" element={guard(<Projets />)} />
      <Route path="/apercu" element={<Apercu />} />
      <Route path="/envoye" element={guard(<Envoye />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
