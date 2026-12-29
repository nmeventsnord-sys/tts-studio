import { currentUser, handler, HttpError, isEmail, supabaseAdmin } from './_lib/http.js'

/**
 * Accès à l'espace client en un clic : email de réservation + mot de passe.
 *
 * 1. L'email doit correspondre à une réservation dans Zing :
 *    clients.email → quotes.contact_id → prestations.quote_id.
 *    Sans réservation, aucun compte n'est créé : seul un compte existant (équipe) peut se connecter.
 * 2. Pas encore de compte : il est créé avec ce mot de passe, déjà confirmé (aucun email envoyé).
 *    Compte existant : rien n'est créé, le navigateur se connecte ensuite avec le mot de passe.
 * 3. Une fois connecté, le navigateur rappelle cette fonction (action « profil ») : le prénom, le nom et
 *    l'événement de la fiche sont recopiés dans le profil. Rien de la fiche n'est renvoyé avant connexion.
 */
type Client = { id: string; prenom: string | null; nom: string | null; full_name: string | null; telephone: string | null }

export default handler(async (req) => {
  if (req.body?.action === 'profil') {
    const user = await currentUser(req)
    if (!user?.email) throw new HttpError(401, 'Connexion requise.')
    const r = await findReservation(user.email)
    if (r) await supabaseAdmin().auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, ...r } })
    return { ok: true }
  }

  const raw = req.body?.email
  const password = req.body?.password
  if (!isEmail(raw)) throw new HttpError(400, 'Indique une adresse email valide.')
  if (typeof password !== 'string' || password.length < 6) throw new HttpError(400, 'Le mot de passe doit faire au moins 6 caractères.')
  const email = raw.trim().toLowerCase()

  const reservation = await findReservation(email)
  // Sans réservation : seul un compte déjà existant (équipe) pourra se connecter, côté navigateur.
  if (!reservation) return { reservation: false, created: false }

  const { error } = await supabaseAdmin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: reservation })
  if (!error) return { reservation: true, created: true }
  if (/already|registered|exists/i.test(error.message)) return { reservation: true, created: false }
  throw new HttpError(500, error.message)
})

/** Dernière réservation liée à cet email, réduite à ce que l'espace client affiche. */
async function findReservation(email: string) {
  const admin = supabaseAdmin()
  const pattern = email.replace(/[\\%_]/g, (c) => `\\${c}`)
  const { data: clients, error: e1 } = await admin
    .from('clients').select('id,prenom,nom,full_name,telephone').ilike('email', pattern).limit(20)
  if (e1) throw new HttpError(500, e1.message)
  if (!clients?.length) return null

  const ids = (clients as Client[]).map((c) => c.id)
  const { data: quotes, error: e2 } = await admin.from('quotes').select('id,contact_id').in('contact_id', ids).limit(200)
  if (e2) throw new HttpError(500, e2.message)
  const quoteIds = (quotes ?? []).map((q) => q.id as string)
  if (!quoteIds.length) return null

  const { data: prestas, error: e3 } = await admin
    .from('prestations')
    .select('date_evenement,lieu_evenement,type_evenement,created_at,quote_id')
    .in('quote_id', quoteIds)
    .order('created_at', { ascending: false })
    .limit(1)
  if (e3) throw new HttpError(500, e3.message)
  const p = prestas?.[0]
  if (!p) return null

  const contact = (quotes ?? []).find((q) => q.id === p.quote_id)?.contact_id
  const c = ((clients as Client[]).find((x) => x.id === contact) ?? clients[0]) as Client
  return {
    prenom: (c.prenom || c.full_name?.split(' ')[0] || '').trim(),
    nom: (c.nom || c.full_name?.split(' ').slice(1).join(' ') || '').trim(),
    telephone: c.telephone ?? '',
    evenement: { date: p.date_evenement ?? '', lieu: p.lieu_evenement ?? '', type: p.type_evenement ?? '' },
    source: 'tts-studio',
  }
}
