import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../lib/session'
import { EspaceTop } from '../components/EspaceTop'
import { chargerDossier, TEL, TEL_LIEN, type Reservation } from '../lib/espace'
import '../styles/connexion.css'

/** Bienvenue dans l'espace client : 1 créer le template, 2 gérer la réservation, 3 retrouver les photos. */
export default function Espace() {
  const { identity } = useSession()
  const nav = useNavigate()
  const [r, setR] = useState<Reservation | null>(null)

  useEffect(() => { chargerDossier().then((d) => setR(d.reservation), () => setR(null)) }, [])

  const ev = r?.evenement ?? identity?.evenement
  const templateRecu = !!r?.template_statut && r.template_statut !== 'en_attente'
  const photos = r?.lien_photos ?? null

  return (
    <div className="cx es">
      <EspaceTop />
      <main className="es-wrap">
        <p className="es-sur">Votre espace</p>
        <h1>Bienvenue{identity?.prenom ? ` ${identity.prenom}` : ''}</h1>
        <p className="es-sous">Tout ce qu'il faut pour votre événement, au même endroit.</p>
        {ev && (ev.type || ev.date || ev.lieu) && (
          <div className="es-ev">
            {ev.type && <b>{ev.type}</b>}
            {ev.date && <span>{ev.date}</span>}
            {ev.lieu && <span>{ev.lieu}</span>}
          </div>
        )}

        <div className="es-trio">
          <article className="es-carte es-principale">
            <span className="es-num">1</span>
            <span className={`es-pastille ${templateRecu ? 'ok' : 'att'}`}>{templateRecu ? 'Template reçu' : 'À faire'}</span>
            <h2>Créer votre template</h2>
            <p>Personnalisez le design de vos photos : un modèle prêt à adapter, votre propre création ou votre lien Canva.</p>
            <button type="button" className="cx-btn" onClick={() => nav('/studio')}>Ouvrir le Studio</button>
          </article>

          <article className="es-carte">
            <span className="es-num">2</span>
            <span className="es-pastille">{r?.numero || 'Réservation'}</span>
            <h2>Gérer votre réservation</h2>
            <p>Récapitulatif, souhaits de livraison et demandes de modification de votre commande.</p>
            <button type="button" className="cx-btn cx-btn-contour" onClick={() => nav('/reservation')}>Voir ma réservation</button>
          </article>

          <article className="es-carte">
            <span className="es-num">3</span>
            <span className={`es-pastille ${photos ? 'ok' : ''}`}>{photos ? 'Disponibles' : "Après l'événement"}</span>
            <h2>Retrouver vos photos</h2>
            <p>{photos
              ? 'Toutes les photos de votre événement, à télécharger et partager avec vos invités.'
              : "Vos photos arrivent ici après votre événement. Vous recevrez un email dès qu'elles sont prêtes."}</p>
            {photos
              ? <a className="cx-btn cx-btn-contour" href={photos} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Voir mes photos</a>
              : <span className="cx-btn es-btn-off">{ev?.date ? `Disponible après le ${ev.date}` : 'Disponible après l’événement'}</span>}
          </article>
        </div>

        <p className="cx-pied" style={{ marginTop: 24 }}>
          Une question ? <a href={TEL_LIEN}>{TEL}</a> · <a href="mailto:contact@timetosmile.fr">contact@timetosmile.fr</a>
        </p>
      </main>
    </div>
  )
}
