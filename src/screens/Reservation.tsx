import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { EspaceTop } from '../components/EspaceTop'
import { chargerDossier, demanderModification, enregistrerSouhaits, euros, TEL, TEL_LIEN, type Dossier, type Souhaits } from '../lib/espace'
import '../styles/connexion.css'

const OBJETS = ['Changer de borne', 'Ajouter une option', 'Changer la date ou les horaires', 'Livraison ou retrait', 'Autre']

/** « Gérer ma réservation » : récapitulatif, souhaits de livraison, demande de modification, contact. */
export default function Reservation() {
  const nav = useNavigate()
  const [d, setD] = useState<Dossier | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => { chargerDossier().then(setD, (e) => setErr((e as Error).message)) }, [])

  return (
    <div className="cx es">
      <EspaceTop />
      <main className="es-wrap">
        <button type="button" className="cx-lien es-retour" onClick={() => nav('/')}>← Mon espace</button>
        <h1>Gérer ma réservation</h1>
        {err && <p className="cx-msg cx-err">{err}</p>}
        {!d && !err && <p className="es-sous">Chargement…</p>}
        {d && <Contenu d={d} />}
      </main>
    </div>
  )
}

function Contenu({ d }: { d: Dossier }) {
  const r = d.reservation
  const reste = Math.max(0, r.total_ttc - r.montant_recu)
  const livraison = r.livraison.mode === 'livraison'
  return (
    <>
      <p className="es-sous">Réservation {r.numero}</p>

      <section className="es-bloc">
        <h2>Récapitulatif</h2>
        <dl className="es-dl">
          <div><dt>Événement</dt><dd>{[r.evenement.type, r.evenement.date].filter(Boolean).join(' · ') || '—'}{r.evenement.heure ? ` à ${r.evenement.heure}` : ''}</dd></div>
          <div><dt>Lieu</dt><dd>{r.evenement.lieu || 'À préciser'}</dd></div>
          <div><dt>Mode</dt><dd>{livraison ? 'Livraison et installation' : r.livraison.mode === 'retrait' ? 'Retrait à Villeneuve-d\'Ascq' : 'À préciser'}</dd></div>
          {r.evenement.personnes ? <div><dt>Invités</dt><dd>{r.evenement.personnes}</dd></div> : null}
        </dl>
        {r.prestations.length > 0 && (
          <div className="es-lignes">
            {r.prestations.map((l, i) => <div key={i}><span>{l.libelle}</span><b>{euros(l.montant)}</b></div>)}
            <div className="es-total"><span>Total TTC</span><b>{euros(r.total_ttc)}</b></div>
            {r.montant_recu > 0 && <div><span>Déjà réglé</span><b>{euros(r.montant_recu)}</b></div>}
            {r.montant_recu > 0 && <div><span>Reste à régler</span><b>{euros(reste)}</b></div>}
          </div>
        )}
        {r.devis_pdf && (
          <div className="es-actions"><a className="es-lien-btn" href={r.devis_pdf} target="_blank" rel="noreferrer">Télécharger le devis (PDF)</a></div>
        )}
      </section>

      <SouhaitsLivraison livraison={livraison} adresse={r.livraison.adresse || r.evenement.lieu} initial={d.souhaits} />
      <Modification />

      <section className="es-bloc">
        <h2>Nous contacter</h2>
        <p className="es-sous">Une question ? L'équipe vous répond du lundi au samedi.</p>
        <div className="es-actions" style={{ marginTop: 0 }}>
          <a className="es-lien-btn" href={TEL_LIEN}>{TEL}</a>
          <a className="es-lien-btn" href="mailto:contact@timetosmile.fr">contact@timetosmile.fr</a>
        </div>
      </section>
    </>
  )
}

function SouhaitsLivraison({ livraison, adresse, initial }: { livraison: boolean; adresse: string; initial: Dossier['souhaits'] }) {
  const [f, setF] = useState<Souhaits>(() => ({ adresse, ...(initial?.donnees ?? {}) }))
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState(false)
  const [err, setErr] = useState('')
  const set = (k: string) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setOk(false) }

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    try { await enregistrerSouhaits(f); setOk(true) } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  const champ = (k: string, label: string, props: Record<string, unknown> = {}, plein = false) => (
    <label className={`cx-champ${plein ? ' plein' : ''}`}><span>{label}</span><input value={f[k] ?? ''} onChange={set(k)} {...props} /></label>
  )

  return (
    <section className="es-bloc">
      <h2>{livraison ? 'Mes souhaits de livraison' : 'Mes souhaits de retrait'}</h2>
      <p className="es-sous">
        {livraison
          ? "Indiquez quand et comment livrer et récupérer la borne : l'équipe confirme le créneau avec vous."
          : "Indiquez quand vous souhaitez venir chercher la borne à Villeneuve-d'Ascq et la rapporter : l'équipe confirme avec vous."}
      </p>
      {initial && <p className="cx-msg cx-info" style={{ margin: '0 0 14px' }}>Dernière mise à jour le {new Date(initial.created_at).toLocaleDateString('fr-FR')}.</p>}
      <form className="es-form" onSubmit={submit}>
        {livraison && champ('adresse', 'Adresse exacte de livraison', { autoComplete: 'street-address' }, true)}
        {champ('date_livraison', livraison ? 'Date de livraison souhaitée' : 'Date de retrait souhaitée', { type: 'date' })}
        {champ('heure_livraison', 'Créneau souhaité', { placeholder: 'ex. entre 14 h et 16 h' })}
        {champ('date_recuperation', livraison ? 'Date de récupération souhaitée' : 'Date de retour souhaitée', { type: 'date' })}
        {champ('heure_recuperation', 'Créneau souhaité', { placeholder: 'ex. le lendemain vers 11 h' })}
        {livraison && (
          <>
            {champ('etage', 'Étage', { placeholder: 'ex. rez-de-chaussée' })}
            <label className="cx-champ"><span>Ascenseur</span>
              <select value={f.ascenseur ?? ''} onChange={set('ascenseur')}>
                <option value="">Non précisé</option><option>Oui</option><option>Non</option><option>Sans objet</option>
              </select>
            </label>
            <label className="cx-champ plein"><span>Accès et stationnement</span>
              <textarea value={f.acces ?? ''} onChange={set('acces')} placeholder="Code portail, parking, distance entre le véhicule et la salle, marches…" />
            </label>
            {champ('contact_nom', 'Contact sur place', { autoComplete: 'name' })}
            {champ('contact_tel', 'Téléphone du contact', { type: 'tel', inputMode: 'tel', autoComplete: 'tel' })}
          </>
        )}
        <label className="cx-champ plein"><span>Autre précision</span>
          <textarea value={f.commentaire ?? ''} onChange={set('commentaire')} />
        </label>
        <div className="plein es-actions" style={{ marginTop: 0 }}>
          <button className="cx-btn" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer mes souhaits'}</button>
          {ok && <span className="cx-msg cx-ok" style={{ margin: 0 }}>Enregistré, l'équipe est prévenue.</span>}
          {err && <span className="cx-msg cx-err" style={{ margin: 0 }}>{err}</span>}
        </div>
      </form>
    </section>
  )
}

function Modification() {
  const [objet, setObjet] = useState(OBJETS[0])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    try { await demanderModification(objet, message); setOk(true); setMessage('') } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  return (
    <section className="es-bloc">
      <h2>Modifier ma commande</h2>
      <p className="es-sous">Changer de borne, ajouter une option, déplacer un horaire : l'équipe vous confirme le nouveau prix avant toute modification.</p>
      <form onSubmit={submit}>
        <div className="es-choix" role="group" aria-label="Objet de la demande">
          {OBJETS.map((o) => <button key={o} type="button" aria-pressed={objet === o} onClick={() => setObjet(o)}>{o}</button>)}
        </div>
        <label className="cx-champ" style={{ marginTop: 14 }}><span>Votre demande</span>
          <textarea required value={message} onChange={(e) => { setMessage(e.target.value); setOk(false) }} placeholder="ex. Passer au forfait 400 tirages" />
        </label>
        <div className="es-actions">
          <button className="cx-btn" disabled={busy || !message.trim()}>{busy ? 'Envoi…' : 'Envoyer ma demande'}</button>
          {ok && <span className="cx-msg cx-ok" style={{ margin: 0 }}>Demande envoyée. L'équipe revient vers vous rapidement.</span>}
          {err && <span className="cx-msg cx-err" style={{ margin: 0 }}>{err}</span>}
        </div>
      </form>
    </section>
  )
}
