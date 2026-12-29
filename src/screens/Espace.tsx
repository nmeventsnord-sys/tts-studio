import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../lib/session'
import { EspaceTop } from '../components/EspaceTop'
import { chargerDossier, TEL, TEL_LIEN, type Reservation } from '../lib/espace'
import '../styles/connexion.css'

/** Accueil de l'espace client : Studio, réservation, photos, contact. */
export default function Espace() {
  const { identity } = useSession()
  const nav = useNavigate()
  const [r, setR] = useState<Reservation | null>(null)

  useEffect(() => { chargerDossier().then((d) => setR(d.reservation), () => setR(null)) }, [])

  const ev = identity?.evenement
  const quand = [ev?.type, ev?.date && `le ${ev.date}`, ev?.lieu && `à ${ev.lieu}`].filter(Boolean).join(' ')
  const templateEnvoye = r?.template_statut && r.template_statut !== 'en_attente'

  return (
    <div className="cx es">
      <EspaceTop />
      <main className="es-wrap">
        <h1>Bonjour{identity?.prenom ? ` ${identity.prenom}` : ''}</h1>
        <p className="es-sous">{quand ? `Votre espace pour votre ${quand}.` : 'Votre espace Time To Smile.'}</p>

        <div className="es-grille">
          <button type="button" className="es-tuile es-principale" onClick={() => nav('/studio')}>
            <span className="es-pastille" style={templateEnvoye ? { background: 'var(--vert-fond)', color: 'var(--vert)' } : undefined}>
              {templateEnvoye ? 'Template reçu' : 'À faire'}
            </span>
            <h2>Time To Smile Studio</h2>
            <p>Créez le template de vos photos : un design prêt à personnaliser, votre propre création ou votre lien Canva.</p>
            <span className="es-go">Ouvrir le Studio →</span>
          </button>

          <button type="button" className="es-tuile" onClick={() => nav('/reservation')}>
            <span className="es-pastille">{r?.numero || 'Réservation'}</span>
            <h2>Gérer ma réservation</h2>
            <p>Récapitulatif, souhaits de livraison, modification de votre commande.</p>
            <span className="es-go">Voir ma réservation →</span>
          </button>

          {r?.lien_photos ? (
            <a className="es-tuile" href={r.lien_photos} target="_blank" rel="noreferrer">
              <span className="es-pastille ok">Disponibles</span>
              <h2>Vos photos</h2>
              <p>Toutes les photos de votre événement, à télécharger et partager avec vos invités.</p>
              <span className="es-go">Voir les photos →</span>
            </a>
          ) : (
            <div className="es-tuile" style={{ cursor: 'default' }}>
              <span className="es-pastille">Après l'événement</span>
              <h2>Vos photos</h2>
              <p>Elles arrivent ici après votre événement. Vous recevrez un email dès qu'elles sont prêtes.</p>
            </div>
          )}

          <div className="es-tuile" style={{ cursor: 'default' }}>
            <h2>Nous contacter</h2>
            <p>Une question sur votre réservation ou votre template ? L'équipe vous répond.</p>
            <span className="es-go"><a href={TEL_LIEN} style={{ color: 'inherit' }}>{TEL}</a></span>
            <span className="es-go" style={{ marginTop: 0 }}><a href="mailto:contact@timetosmile.fr" style={{ color: 'inherit' }}>contact@timetosmile.fr</a></span>
          </div>
        </div>
      </main>
    </div>
  )
}
