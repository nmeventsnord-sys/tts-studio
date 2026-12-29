import { HttpError, supabaseAdmin } from './http.js'

/**
 * Dossier d'un client à partir de son email : clients.email → quotes.contact_id → prestations.quote_id.
 * On retient la réservation la plus récente.
 */
type Client = { id: string; prenom: string | null; nom: string | null; full_name: string | null; telephone: string | null }

const PRESTA = [
  'id', 'quote_id', 'statut', 'type_evenement', 'date_evenement', 'heure_evenement', 'lieu_evenement', 'nb_personnes',
  'type_borne', 'nb_bornes', 'mode_livraison', 'adresse_livraison', 'date_livraison', 'heure_livraison',
  'adresse_recuperation', 'date_recuperation', 'heure_recuperation', 'acompte', 'montant_recu', 'paiement_statut',
  'lien_photos', 'template_statut', 'templates', 'created_at',
].join(',')

/** Adresses de test : entrent sans réservation et voient un dossier de démonstration. */
const EMAILS_TEST = (process.env.ESPACE_EMAILS_TEST || 'nmevents.nord@gmail.com')
  .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
export const estTest = (email: string) => EMAILS_TEST.includes(email.trim().toLowerCase())

/** Dossier fictif pour les adresses de test (rien n'est écrit dans Zing). */
function dossierTest() {
  const ev = new Date(); ev.setMonth(ev.getMonth() + 5); ev.setDate(ev.getDate() + ((6 - ev.getDay() + 7) % 7))
  const fr = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  return {
    client: { id: 'test', prenom: 'Sophie', nom: 'Martin', full_name: 'Sophie Martin', telephone: '06 00 00 00 00' },
    quote: {
      id: 'TEST', contact_id: 'test', numero: 'DEV-TEST', total_ttc: 369, pdf_url: null,
      lignes: [
        { designation: 'Photobooth White Box, forfait Confort : 200 tirages, photos numériques illimitées, personnalisation', total_ttc: 329 },
        { designation: 'Livraison, installation et récupération', total_ttc: 40 },
      ],
    },
    presta: {
      id: 'test', quote_id: 'TEST', statut: 'confirme', type_evenement: 'Mariage', date_evenement: fr(ev), heure_evenement: '15:00',
      lieu_evenement: "Château de Flers, Villeneuve-d'Ascq", nb_personnes: 120, type_borne: 'White Box', nb_bornes: 1,
      mode_livraison: 'livraison', adresse_livraison: "Chemin du Chat Botté, 59650 Villeneuve-d'Ascq", date_livraison: fr(ev), heure_livraison: '',
      adresse_recuperation: '', date_recuperation: '', heure_recuperation: '', acompte: 60, montant_recu: 60, paiement_statut: 'acompte',
      lien_photos: null, template_statut: 'en_attente', created_at: new Date().toISOString(),
    } as Record<string, unknown>,
  }
}

export async function findDossier(email: string) {
  if (estTest(email)) return dossierTest()
  const admin = supabaseAdmin()
  const pattern = email.trim().toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)
  const { data: clients, error: e1 } = await admin
    .from('clients').select('id,prenom,nom,full_name,telephone').ilike('email', pattern).limit(20)
  if (e1) throw new HttpError(500, e1.message)
  if (!clients?.length) return null

  const ids = (clients as Client[]).map((c) => c.id)
  const { data: quotes, error: e2 } = await admin
    .from('quotes').select('id,contact_id,numero,total_ttc,lignes,pdf_url').in('contact_id', ids).limit(200)
  if (e2) throw new HttpError(500, e2.message)
  if (!quotes?.length) return null

  const { data: prestas, error: e3 } = await admin
    .from('prestations').select(PRESTA)
    .in('quote_id', quotes.map((q) => q.id as string))
    .order('created_at', { ascending: false }).limit(1)
  if (e3) throw new HttpError(500, e3.message)
  const presta = prestas?.[0] as unknown as Record<string, unknown> | undefined
  if (!presta) return null

  const quote = quotes.find((q) => q.id === presta.quote_id)!
  const client = ((clients as Client[]).find((c) => c.id === quote.contact_id) ?? clients[0]) as Client
  return { client, quote, presta }
}

/** Ce que le profil du compte retient (accueil personnalisé). */
export function profil(d: NonNullable<Awaited<ReturnType<typeof findDossier>>>) {
  const { client: c, presta: p } = d
  return {
    prenom: (c.prenom || c.full_name?.split(' ')[0] || '').trim(),
    nom: (c.nom || c.full_name?.split(' ').slice(1).join(' ') || '').trim(),
    telephone: c.telephone ?? '',
    evenement: { date: String(p.date_evenement ?? ''), lieu: String(p.lieu_evenement ?? ''), type: String(p.type_evenement ?? '') },
    source: 'tts-studio',
  }
}
