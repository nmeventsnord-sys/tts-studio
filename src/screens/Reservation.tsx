import React, { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { EspaceTop } from '../components/EspaceTop'
import { ajouterJours, jourMois, parseDate } from '../lib/dates'
import { chargerDossier, demanderModification, enregistrerSouhaits, euros, TEL, TEL_LIEN, type Dossier, type Souhaits } from '../lib/espace'
import '../styles/connexion.css'

const OBJETS = ['Changer de borne', 'Ajouter une option', 'Changer la date ou le lieu', 'Livraison ou retrait', 'Autre']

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
          <div><dt>Mode</dt><dd>{livraison ? 'Livraison et installation' : r.livraison.mode === 'retrait' ? 'Retrait au 5 rue du Colibri, Villeneuve-d\'Ascq' : 'À préciser'}</dd></div>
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

      <SouhaitsLivraison livraison={livraison} adresse={r.livraison.adresse} dateEv={r.evenement.date} initial={d.souhaits} />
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

const CRENEAUX = ['9 h – 11 h', '11 h – 13 h', '13 h – 15 h', '15 h – 17 h']
/** Adresse de retrait des bornes. */
const RETRAIT = "Time To Smile, 5 rue du Colibri, 59650 Villeneuve-d'Ascq"

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ouvre = (d: Date) => d.getDay() >= 1 && d.getDay() <= 5
const enClair = (v: string) => v ? new Date(`${v}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : ''
/**
 * Jours proposés, du lundi au vendredi.
 * Livraison : les 3 jours avant l'événement et le jour même ; un samedi reste affiché, grisé.
 * Retour : les 3 premiers jours ouvrés après l'événement (rien le week-end).
 */
function jours(ev: Date | null, avant: boolean) {
  if (!ev) return []
  const L: Date[] = []
  if (avant) { for (let i = -3; i <= 0; i++) { const d = ajouterJours(ev, i); if (d.getDay() !== 0) L.push(d) } }
  else for (let i = 1; L.length < 3 && i < 10; i++) { const d = ajouterJours(ev, i); if (ouvre(d)) L.push(d) }
  return L.map((d) => ({ v: iso(d), nom: d.toLocaleDateString('fr-FR', { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase()), sous: jourMois(d), ok: ouvre(d) }))
}

function Creneau({ num, titre, liste, date, heure, onDate, onHeure, children }: { num: number; titre: string; liste: ReturnType<typeof jours>; date: string; heure: string; onDate: (v: string) => void; onHeure: (v: string) => void; children?: React.ReactNode }) {
  return (
    <div className="es-bulle">
      <div className="es-bulle-h"><h3>{num} · {titre}</h3>{date && heure ? <i>{enClair(date)}, {heure}</i> : <i className="vide">à choisir</i>}</div>
      <span className="es-lab">Le jour</span>
      {liste.length
        ? <div className="es-jrs" role="group" aria-label={`Jour, ${titre}`}>
            {liste.map((j) => <button key={j.v} type="button" disabled={!j.ok} aria-pressed={date === j.v} onClick={() => onDate(j.v)}>{j.nom}<small>{j.sous}</small></button>)}
          </div>
        : <input type="date" value={date} onChange={(e) => onDate(e.target.value)} />}
      <span className="es-lab">Le créneau</span>
      <div className="es-slots" role="group" aria-label={`Créneau, ${titre}`}>
        {CRENEAUX.map((h) => <button key={h} type="button" aria-pressed={heure === h} onClick={() => onHeure(h)}>{h}</button>)}
      </div>
      {children}
    </div>
  )
}

function SouhaitsLivraison({ livraison, adresse, dateEv, initial }: { livraison: boolean; adresse: string; dateEv: string; initial: Dossier['souhaits'] }) {
  const ev = parseDate(dateEv)
  const [f, setF] = useState<Souhaits>(() => ({ adresse, ...(initial?.donnees ?? {}) }))
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState(false)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const val = (k: string, v: string) => { setF((x) => ({ ...x, [k]: v })); setOk(false) }
  const set = (k: string) => (e: { target: { value: string } }) => val(k, e.target.value)

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('')
    if (livraison && !(f.adresse ?? '').trim()) return setErr("Indiquez l'adresse exacte de livraison.")
    if (!f.date_livraison || !f.heure_livraison || !f.date_recuperation || !f.heure_recuperation) return setErr('Choisissez un jour et un créneau pour les deux étapes.')
    setBusy(true)
    try { await enregistrerSouhaits(f); setOk(true) } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  /** Demandes en un clic : l'équipe reçoit un email et rappelle. */
  async function signaler(objet: string, message: string, retour: string) {
    setNote('Envoi…')
    try { await demanderModification(objet, message); setNote(retour) } catch (x) { setNote((x as Error).message) }
  }

  return (
    <section className="es-bloc">
      <h2>Mes créneaux souhaités</h2>
      <p className="es-sous">Choisissez un jour et un créneau de 2 heures, du lundi au vendredi. L'équipe vérifie le planning et vous confirme le créneau par email.</p>
      <p className="es-mode">
        {livraison
          ? <>Vous avez choisi la <b>livraison et installation</b> dans votre commande. Si vous préférez un retrait au 5 rue du Colibri à Villeneuve-d'Ascq, </>
          : <>Vous avez choisi le <b>retrait</b> dans votre commande. Si vous préférez une livraison avec installation, </>}
        <button type="button" className="cx-lien" onClick={() => signaler(livraison ? 'Passer en retrait' : 'Passer en livraison', livraison ? 'Le client préfère un retrait plutôt que la livraison.' : 'Le client préfère une livraison plutôt que le retrait.', "C'est noté : l'équipe vous recontacte pour modifier votre commande.")}>merci de nous le faire savoir ici</button>.
      </p>
      {initial && !ok && <p className="cx-msg cx-info" style={{ margin: '0 0 14px' }}>Créneaux envoyés le {new Date(initial.created_at).toLocaleDateString('fr-FR')}, en attente de confirmation par l'équipe. Vous pouvez les modifier.</p>}
      {note && <p className="cx-msg cx-ok" style={{ margin: '0 0 14px' }}>{note}</p>}
      <form onSubmit={submit}>
        <div className="es-bulle">
          <div className="es-bulle-h"><h3>1 · {livraison ? 'Adresse de livraison' : 'Adresse de retrait et de retour'}</h3></div>
          {livraison
            ? <label className="cx-champ"><span>Adresse exacte de livraison · <em>obligatoire</em></span>
                <input value={f.adresse ?? ''} onChange={set('adresse')} required autoComplete="street-address" placeholder="À renseigner impérativement : numéro, rue, code postal, ville" />
              </label>
            : <div className="es-adresse"><b>{RETRAIT}</b><small>Le créneau vous est confirmé par email.</small></div>}
          <div className="es-form" style={{ marginTop: 14 }}>
            <label className="cx-champ"><span>{livraison ? 'Contact sur place, si différent de vous' : 'Personne qui vient chercher la borne, si différente de vous'} · facultatif</span>
              <input value={f.contact_nom ?? ''} onChange={set('contact_nom')} placeholder="Nom" autoComplete="off" />
            </label>
            <label className="cx-champ"><span>Téléphone du contact · facultatif</span>
              <input value={f.contact_tel ?? ''} onChange={set('contact_tel')} type="tel" inputMode="tel" placeholder="06…" autoComplete="off" />
            </label>
            <label className="cx-champ plein"><span>Autre chose à savoir ? · facultatif</span>
              <textarea value={f.commentaire ?? ''} onChange={set('commentaire')} placeholder="Code portail, stationnement, horaires de la salle…" />
            </label>
          </div>
        </div>

        <Creneau num={2} titre={livraison ? 'Livraison et installation' : 'Retrait de la borne'} liste={jours(ev, true)} date={f.date_livraison ?? ''} heure={f.heure_livraison ?? ''}
          onDate={(v) => val('date_livraison', v)} onHeure={(v) => val('heure_livraison', v)}>
          <p className="es-samedi">Si {livraison ? 'la livraison' : 'le retrait'} le samedi est impérati{livraison ? 've' : 'f'}, appelez-nous au <a href={TEL_LIEN}><b>{TEL}</b></a> ou{' '}
            <button type="button" className="cx-lien" onClick={() => signaler(livraison ? 'Livraison le samedi' : 'Retrait le samedi', `Le client a impérativement besoin d'${livraison ? 'une livraison' : 'un retrait'} le samedi : à rappeler pour fixer un créneau.`, 'Demande envoyée : nous vous rappelons pour fixer un créneau le samedi.')}>cliquez ici</button> : nous vous rappellerons pour fixer un créneau.</p>
        </Creneau>
        <Creneau num={3} titre="Retour de la borne" liste={jours(ev, false)} date={f.date_recuperation ?? ''} heure={f.heure_recuperation ?? ''}
          onDate={(v) => val('date_recuperation', v)} onHeure={(v) => val('heure_recuperation', v)}>
          <p className="es-samedi">Si {livraison ? 'la récupération' : 'le retour'} le week-end est impérati{livraison ? 've' : 'f'}, appelez-nous au <a href={TEL_LIEN}><b>{TEL}</b></a> ou{' '}
            <button type="button" className="cx-lien" onClick={() => signaler('Retour le week-end', 'Le client a impérativement besoin que la borne soit reprise ou rapportée le week-end : à rappeler pour fixer un créneau.', 'Demande envoyée : nous vous rappelons pour fixer un créneau le week-end.')}>merci de nous le dire ici</button> : nous vous rappellerons.</p>
        </Creneau>

        <div className="es-actions">
          <button className="cx-btn" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer mes créneaux'}</button>
          {ok ? <span className="cx-msg cx-ok" style={{ margin: 0 }}>Créneaux envoyés. L'équipe vous les confirme par email.</span>
            : err ? <span className="cx-msg cx-err" style={{ margin: 0 }}>{err}</span>
            : <span className="es-sous" style={{ margin: 0 }}>Créneau souhaité : il est définitif une fois confirmé par l'équipe.</span>}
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
