import { currentUser, handler, HttpError, isEmail, str, supabaseAdmin } from './_lib/http.js'
import { esc, layout, sendMail } from './_lib/brevo.js'
import { findDossier } from './_lib/reservation.js'

/**
 * Espace client (connecté) :
 * - dossier : la réservation du client (événement, borne, livraison, montant, paiement, devis, photos)
 *   + ses derniers souhaits de livraison ;
 * - livraison { donnees } : enregistre ses souhaits de livraison / récupération (table espace_demandes)
 *   et prévient l'équipe par email ;
 * - modification { objet, message } : demande de modification de commande, même circuit.
 * Lecture et écriture uniquement ici, avec la clé service_role, pour le seul email du compte connecté.
 */
const CHAMPS_LIVRAISON = [
  'adresse', 'date_livraison', 'heure_livraison', 'date_recuperation', 'heure_recuperation',
  'etage', 'ascenseur', 'acces', 'contact_nom', 'contact_tel', 'commentaire',
] as const

export default handler(async (req) => {
  const user = await currentUser(req)
  if (!user?.email) throw new HttpError(401, 'Connectez-vous pour accéder à votre espace.')
  const admin = supabaseAdmin()
  const b = req.body ?? {}

  // Vue équipe : un compte Zing « admin » ou « collaborateur » liste les clients et ouvre leur espace, en lecture seule.
  const voir = isEmail(b.voir) ? b.voir.trim().toLowerCase().replace(/[,()"\\]/g, '') : null
  if (voir || b.action === 'clients') {
    const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', user.id)
    if (!roles?.some((r) => r.role === 'admin' || r.role === 'collaborateur')) throw new HttpError(403, "Ce compte n'a pas accès à la vue équipe.")
    if (b.action === 'clients') return { clients: await listerClients() }
    if (b.action !== 'dossier') throw new HttpError(403, 'Vue équipe : lecture seule, rien n\'est envoyé.')
  }
  const cible = voir ?? user.email
  const d = await findDossier(cible)
  if (!d) throw new HttpError(404, "Aucune réservation n'est liée à cet email.")
  const quoteId = String(d.quote.id)

  if (b.action === 'dossier') {
    const { data: souhaits } = await admin.from('espace_demandes')
      .select('donnees,created_at').eq('quote_id', quoteId).eq('type', 'livraison')
      .order('created_at', { ascending: false }).limit(1)
    const p = d.presta
    const { data: soum } = await admin.from('templatesbooth_soumissions')
      .select('titre,layout,fichier_url,apercu_url,updated_at')
      .or(`quote_id.eq.${quoteId.replace(/[^\w-]/g, '')},email.eq.${cible.toLowerCase()}`)
      .order('updated_at', { ascending: false }).limit(1)
    const s = soum?.[0]
    const zing = Array.isArray(p.templates) ? (p.templates as { url?: string; name?: string; format?: string; received_at?: string }[]) : []
    const dernier = zing[zing.length - 1]
    const template = s
      ? { recu: true, titre: s.titre ?? '', format: s.layout ?? '', apercu: s.fichier_url ?? s.apercu_url ?? null, envoye_le: s.updated_at }
      : dernier?.url
        ? { recu: true, titre: dernier.name ?? '', format: dernier.format ?? '', apercu: dernier.url, envoye_le: dernier.received_at ?? null }
        : { recu: false, titre: '', format: '', apercu: null, envoye_le: null }
    const lignes = Array.isArray(d.quote.lignes) ? (d.quote.lignes as { designation?: string; total_ttc?: number }[]) : []
    return {
      reservation: {
        numero: d.quote.numero ?? '',
        quote_id: quoteId,
        nom: `${d.client.prenom ?? ''} ${d.client.nom ?? ''}`.trim(),
        reserve_le: p.created_at ?? null,
        statut: p.statut ?? '',
        evenement: { type: p.type_evenement ?? '', date: p.date_evenement ?? '', heure: p.heure_evenement ?? '', lieu: p.lieu_evenement ?? '', personnes: p.nb_personnes ?? null },
        prestations: lignes.map((l) => ({ libelle: l.designation ?? '', montant: Number(l.total_ttc ?? 0) })),
        total_ttc: Number(d.quote.total_ttc ?? 0),
        acompte: Number(p.acompte ?? 0),
        montant_recu: Number(p.montant_recu ?? 0),
        livraison: {
          mode: p.mode_livraison ?? '',
          adresse: p.adresse_livraison ?? '',
          date: p.date_livraison ?? '', heure: p.heure_livraison ?? '',
          adresse_recuperation: p.adresse_recuperation ?? '',
          date_recuperation: p.date_recuperation ?? '', heure_recuperation: p.heure_recuperation ?? '',
        },
        devis_pdf: typeof d.quote.pdf_url === 'string' && d.quote.pdf_url.startsWith('http') ? d.quote.pdf_url : null,
        lien_photos: typeof p.lien_photos === 'string' && p.lien_photos.startsWith('http') ? p.lien_photos : null,
        // Mot de passe des transferts photos (TransferNow) : affiché seulement dans l'espace connecté.
        photos_mdp: typeof p.lien_photos === 'string' && /transfernow/i.test(p.lien_photos) ? (process.env.PHOTOS_MDP || 'TTS01') : null,
        template_statut: p.template_statut ?? '',
        template,
      },
      souhaits: souhaits?.[0] ?? null,
    }
  }

  const qui = `${d.client.prenom ?? ''} ${d.client.nom ?? ''}`.trim() || user.email

  if (b.action === 'livraison') {
    const src = (b.donnees ?? {}) as Record<string, unknown>
    const donnees: Record<string, string> = {}
    for (const k of CHAMPS_LIVRAISON) donnees[k] = str(src[k], k === 'commentaire' || k === 'acces' ? 1000 : 200)
    const { error } = await admin.from('espace_demandes').insert({ user_id: user.id, email: user.email, quote_id: quoteId, type: 'livraison', donnees })
    if (error) throw new HttpError(500, error.message)
    // Report dans la fiche mission Zing (planning, livraison, récupération), marqué « souhait client ».
    let zing = false
    if (d.presta.id !== 'test') {
      const maj: Record<string, string> = {}
      if (donnees.date_livraison) maj.date_livraison = jourZing(donnees.date_livraison)
      if (donnees.heure_livraison) maj.heure_livraison = heureZing(donnees.heure_livraison)
      if (donnees.date_recuperation) maj.date_recuperation = jourZing(donnees.date_recuperation)
      if (donnees.heure_recuperation) maj.heure_recuperation = heureZing(donnees.heure_recuperation)
      if (donnees.adresse && d.presta.mode_livraison === 'livraison') maj.adresse_livraison = donnees.adresse
      if (Object.keys(maj).length) {
        const { error: e2 } = await admin.from('prestations').update(maj).eq('id', String(d.presta.id))
        zing = !e2
        if (e2) console.error('report Zing', e2.message)
      }
    }
    const lignes = Object.entries(donnees).filter(([, v]) => v).map(([k, v]) => `<tr><td style="padding:3px 12px 3px 0;color:#44586A">${esc(k.replace(/_/g, ' '))}</td><td style="padding:3px 0">${esc(v)}</td></tr>`).join('')
    await notifier(`Souhaits de livraison · ${qui}`, `<p><b>${esc(qui)}</b> · ${esc(user.email)} · devis ${esc(String(d.quote.numero ?? ''))}</p><p><b>Créneaux souhaités, à valider</b> (${d.presta.mode_livraison === 'retrait' ? 'retrait' : 'livraison'})</p><table style="font-size:13px">${lignes.replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1')}</table><p style="font-size:13px;color:#44586A">${zing ? 'Reporté dans la fiche mission Zing (dates, créneaux, adresse), marqué « souhait client ».' : d.presta.id === 'test' ? 'Compte de démonstration : rien écrit dans Zing.' : '<b>Non reporté dans Zing</b> : à saisir à la main.'}</p>`).catch(() => undefined)
    return { ok: true }
  }

  if (b.action === 'modification') {
    const objet = str(b.objet, 80)
    const message = str(b.message, 2000)
    if (!message) throw new HttpError(400, 'Précisez votre demande.')
    const { error } = await admin.from('espace_demandes').insert({ user_id: user.id, email: user.email, quote_id: quoteId, type: 'modification', donnees: { objet, message } })
    if (error) throw new HttpError(500, error.message)
    await notifier(`Demande de modification · ${qui}`, `<p><b>${esc(qui)}</b> · ${esc(user.email)} · devis ${esc(String(d.quote.numero ?? ''))}</p><p><b>${esc(objet || 'Modification')}</b></p><p style="white-space:pre-wrap">${esc(message)}</p>`)
    return { ok: true }
  }

  throw new HttpError(400, 'Action inconnue.')
})

/** Tous les dossiers, du plus récent au plus ancien (vue équipe). */
async function listerClients() {
  const admin = supabaseAdmin()
  const { data: ps, error } = await admin.from('prestations')
    .select('quote_id,date_evenement,type_evenement,lieu_evenement,mode_livraison,template_statut,lien_photos,created_at')
    .order('created_at', { ascending: false }).limit(500)
  if (error) throw new HttpError(500, error.message)
  const qids = [...new Set((ps ?? []).map((p) => p.quote_id).filter(Boolean))] as string[]
  const { data: qs } = await admin.from('quotes').select('id,contact_id,numero').in('id', qids)
  const cids = [...new Set((qs ?? []).map((q) => q.contact_id).filter(Boolean))] as string[]
  const { data: cs } = await admin.from('clients').select('id,email,prenom,nom,full_name').in('id', cids)
  const Q = new Map((qs ?? []).map((q) => [String(q.id), q])), C = new Map((cs ?? []).map((c) => [String(c.id), c]))
  return (ps ?? []).map((p) => {
    const q = Q.get(String(p.quote_id)); const c = q ? C.get(String(q.contact_id)) : undefined
    return {
      email: c?.email ?? '', nom: (`${c?.prenom ?? ''} ${c?.nom ?? ''}`.trim() || c?.full_name || '') as string, numero: q?.numero ?? '',
      date: p.date_evenement ?? '', type: p.type_evenement ?? '', lieu: p.lieu_evenement ?? '', mode: p.mode_livraison ?? '',
      template: !!p.template_statut && p.template_statut !== 'en_attente' && !/"template":0/.test(String(p.template_statut)), photos: !!p.lien_photos,
    }
  }).filter((x) => x.email)
}

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
/** « 2027-01-01 » → « Vendredi 01/01/2027 » (les dates de livraison de Zing sont du texte libre). */
export function jourZing(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return iso
  return `${JOURS[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()]} ${m[3]}/${m[2]}/${m[1]}`
}
/** « 13 h – 15 h » → « 13h-15h (souhait client) » : visible dans le planning Zing, à confirmer par l'équipe. */
const heureZing = (h: string) => `${h.replace(/\s+/g, '').replace('–', '-')} (souhait client)`

function notifier(sujet: string, html: string) {
  return sendMail({
    to: [{ email: process.env.HELP_NOTIFY_EMAIL || 'contact@timetosmile.fr' }],
    subject: `Espace client · ${sujet}`,
    html: layout(sujet, html),
  })
}
