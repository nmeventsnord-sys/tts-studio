import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../lib/session'
import { EspaceTop } from '../components/EspaceTop'
import { chargerDossier, TEL, TEL_LIEN, type Dossier, vueClient } from '../lib/espace'
import { ajouterJours, dateCourte, dateLongue, jourMois, joursAvant, parseDate } from '../lib/dates'
import '../styles/connexion.css'

/** Délai d'envoi du template avant l'événement. */
const DELAI_TEMPLATE = 7

/**
 * Bienvenue dans l'espace client : compte à rebours, frise d'avancement
 * (Réservé → Template → Livraison → Événement → Photos) et 3 blocs.
 */
export default function Espace() {
  const { identity } = useSession()
  const nav = useNavigate()
  const [d, setD] = useState<Dossier | null>(null)

  useEffect(() => {
    chargerDossier().then(setD, () => setD(null))
  }, [])

  const r = d?.reservation
  const ev = r?.evenement ?? identity?.evenement
  const dateEv = parseDate(ev?.date)
  const j = dateEv ? joursAvant(dateEv) : null
  const passe = j !== null && j < 0
  const limite = dateEv ? ajouterJours(dateEv, -DELAI_TEMPLATE) : null
  const dateLiv = parseDate(r?.livraison.date) ?? dateEv
  const livraison = r?.livraison.mode === 'livraison'

  const tpl = r?.template
  const templateRecu = !!tpl?.recu
  const photos = r?.lien_photos ?? null
  const souhaits = !!d?.souhaits

  // Étape en cours de la frise (0 Réservé … 4 Photos ; 5 = tout est fait)
  const etape = photos ? 5 : passe ? 4 : templateRecu ? 2 : 1
  const frise = [
    { l: 'Réservé', s: r?.reserve_le ? dateCourte(new Date(r.reserve_le)) : '' },
    { l: 'Template', s: templateRecu ? 'reçu' : limite ? `avant le ${jourMois(limite)}` : '' },
    { l: livraison ? 'Livraison' : 'Retrait', s: dateLiv ? jourMois(dateLiv) : '' },
    { l: 'Événement', s: dateEv ? jourMois(dateEv) : '' },
    { l: 'Photos', s: photos ? 'disponibles' : dateEv ? 'après votre événement' : '' },
  ]

  const borne = r?.prestations[0]?.libelle ?? ''
  const nomBorne = borne.match(/photobooth\s+([^,:]+)/i)?.[1]?.trim()
  const tirages = borne.match(/(\d+)\s*tirages/i)?.[1]

  return (
    <div className="cx es">
      <EspaceTop />
      <main className="es-wrap es-col">
        <section className="es-tete">
          <div>
            <p className="es-sur">Votre espace</p>
            <h1>{passe ? 'Merci' : 'Bienvenue'}{(vueClient() ? r?.nom.split(' ')[0] : identity?.prenom) ? ` ${vueClient() ? r?.nom.split(' ')[0] : identity?.prenom}` : ''}</h1>
            <div className="es-evl">
              {ev?.type && <b>{ev.type}</b>}
              {dateEv ? <span>{dateLongue(dateEv)}</span> : ev?.date && <span>{ev.date}</span>}
              {ev?.lieu && <span>{ev.lieu}</span>}
              {r?.numero && <span>Réservation {r.numero}</span>}
            </div>
          </div>
          {j !== null && (
            <div className="es-jours">
              {passe
                ? <><strong>Merci</strong><span>pour votre confiance</span></>
                : <><strong>{j === 0 ? 'Jour J' : `J-${j}`}</strong><span>{j === 0 ? 'profitez bien !' : 'avant votre événement'}</span></>}
            </div>
          )}
        </section>

        <section className="es-frise" aria-label="Avancement de votre réservation">
          <ol>
            <span className="es-frise-barre" style={{ width: `${(Math.min(etape, 4) / 4) * 80}%` }} />
            {frise.map((f, i) => (
              <li key={f.l} className={i < etape ? 'fait' : i === etape ? 'encours' : ''} aria-current={i === etape ? 'step' : undefined}>
                <i>{i < etape ? '✓' : i + 1}</i>{f.l}{f.s && <small>{f.s}</small>}
              </li>
            ))}
          </ol>
        </section>

        <section className="es-trio">
          <article className="es-carte">
            <div className="es-h"><span className="es-num">1 · Studio</span><span className={`es-pastille ${templateRecu ? 'ok' : 'att'}`}>{templateRecu ? 'Template reçu' : 'À faire'}</span></div>
            <h2>Créer votre template</h2>
            <p>{templateRecu
              ? `Votre template est bien arrivé.${limite && !passe ? ` Vous pouvez encore le modifier jusqu'au ${jourMois(limite)}.` : ''}`
              : 'Le design imprimé sous vos photos : un modèle prêt à adapter, votre propre création ou votre lien Canva.'}</p>
            {templateRecu && tpl?.apercu
              ? <img className="es-apercu" src={tpl.apercu} alt={`Votre template ${tpl.titre}`} />
              : <div className="es-mini"><span>Plus de 900 modèles</span><span>Vos textes, vos polices</span></div>}
            <button type="button" className={`cx-btn${templateRecu ? ' cx-btn-contour' : ''}`} onClick={() => nav('/studio')}>
              {templateRecu ? 'Voir ou modifier' : 'Ouvrir le Studio'}
            </button>
          </article>

          <article className="es-carte">
            <div className="es-h"><span className="es-num">2 · Réservation</span>
              <span className={`es-pastille ${passe ? 'ok' : livraison && !souhaits ? 'att' : ''}`}>
                {passe ? 'Terminée' : livraison ? (souhaits ? 'Souhaits envoyés' : 'Souhaits à préciser') : 'Retrait à Villeneuve-d’Ascq'}
              </span>
            </div>
            <h2>Gérer votre réservation</h2>
            <p>Récapitulatif, souhaits de livraison et demandes de modification de votre commande.</p>
            <div className="es-mini">
              <span>{livraison ? 'Livraison et installation' : 'Retrait offert'}</span>
              {(nomBorne || tirages) && <span>{[nomBorne, tirages && `${tirages} tirages`].filter(Boolean).join(' · ')}</span>}
            </div>
            <button type="button" className="cx-btn cx-btn-contour" onClick={() => nav('/reservation')}>Voir ma réservation</button>
          </article>

          <article className="es-carte">
            <div className="es-h"><span className="es-num">3 · Photos</span><span className={`es-pastille ${photos ? 'ok' : ''}`}>{photos ? 'Disponibles' : "Après l'événement"}</span></div>
            <h2>Retrouver vos photos</h2>
            <p>{photos
              ? 'Merci de trouver ci-dessous les photos de votre événement, à télécharger et partager avec vos invités.'
              : "Elles arrivent ici après votre événement. Vous recevrez un email dès qu'elles sont prêtes."}</p>
            <div className="es-mini"><span>Numériques illimitées</span><span>À partager avec vos invités</span></div>
            {photos
              ? <a className="cx-btn cx-btn-contour" href={photos} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Voir mes photos</a>
              : null}
            {photos && r?.photos_mdp ? <p className="es-mdp">Mot de passe du téléchargement : <b>{r.photos_mdp}</b> <i>(majuscules ou minuscules)</i></p> : null}
            {photos ? null : <span className="cx-btn es-btn-off">{dateEv ? `Disponible après le ${jourMois(dateEv)}` : 'Disponible après l’événement'}</span>}
          </article>
        </section>

        <p className="cx-pied">Une question ? <a href={TEL_LIEN}>{TEL}</a> · <a href="mailto:contact@timetosmile.fr">contact@timetosmile.fr</a></p>
      </main>
    </div>
  )
}
