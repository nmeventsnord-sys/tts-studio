import { handler, HttpError, isEmail, supabaseAdmin } from './_lib/http.js'

/**
 * Entrée du Studio par l'email de réservation, sans mot de passe.
 *
 * 1. L'email doit correspondre à une réservation dans Zing :
 *    clients.email → quotes.contact_id → prestations.quote_id.
 * 2. Le compte Supabase du client est créé au premier passage (déjà confirmé, aucun email envoyé),
 *    puis mis à jour avec le prénom, le nom et l'événement de la fiche.
 * 3. On renvoie un jeton de connexion à usage unique (lien magique généré côté serveur, jamais envoyé
 *    par email) que le navigateur échange contre une session avec verifyOtp.
 *
 * Les comptes de l'équipe (rôles Zing) sont refusés ici : ils passent par l'accès équipe avec mot de passe.
 */
type Client = { id: string; prenom: string | null; nom: string | null; full_name: string | null; telephone: string | null }
type Presta = { date_evenement: string | null; lieu_evenement: string | null; type_evenement: string | null; created_at: string }

const NOT_FOUND = "Cet email ne correspond à aucune réservation. Utilise l'adresse donnée lors de ta commande, ou écris-nous à contact@timetosmile.fr."

export default handler(async (req) => {
  const raw = req.body?.email
  if (!isEmail(raw)) throw new HttpError(400, 'Indique une adresse email valide.')
  const email = raw.trim().toLowerCase()
  const admin = supabaseAdmin()

  // 1. Réservation correspondante (comparaison sans casse ; % et _ échappés)
  const pattern = email.replace(/[\\%_]/g, (c) => `\\${c}`)
  const { data: clients, error: e1 } = await admin
    .from('clients')
    .select('id,prenom,nom,full_name,telephone')
    .ilike('email', pattern)
    .limit(20)
  if (e1) throw new HttpError(500, e1.message)
  if (!clients?.length) throw new HttpError(404, NOT_FOUND)

  const ids = (clients as Client[]).map((c) => c.id)
  const { data: quotes, error: e2 } = await admin.from('quotes').select('id,contact_id').in('contact_id', ids).limit(200)
  if (e2) throw new HttpError(500, e2.message)
  const quoteIds = (quotes ?? []).map((q) => q.id as string)
  if (!quoteIds.length) throw new HttpError(404, NOT_FOUND)

  const { data: prestas, error: e3 } = await admin
    .from('prestations')
    .select('date_evenement,lieu_evenement,type_evenement,created_at,quote_id')
    .in('quote_id', quoteIds)
    .order('created_at', { ascending: false })
    .limit(1)
  if (e3) throw new HttpError(500, e3.message)
  if (!prestas?.length) throw new HttpError(404, NOT_FOUND)

  const presta = prestas[0] as Presta & { quote_id: string }
  const quote = (quotes ?? []).find((q) => q.id === presta.quote_id)
  const client = ((clients as Client[]).find((c) => c.id === quote?.contact_id) ?? clients[0]) as Client
  const prenom = (client.prenom || client.full_name?.split(' ')[0] || '').trim()
  const nom = (client.nom || client.full_name?.split(' ').slice(1).join(' ') || '').trim()
  const evenement = {
    date: presta.date_evenement ?? '',
    lieu: presta.lieu_evenement ?? '',
    type: presta.type_evenement ?? '',
  }
  const metadata = { prenom, nom, telephone: client.telephone ?? '', evenement, source: 'tts-studio' }

  // 2. Compte Supabase : créé s'il n'existe pas encore
  let userId: string | null = null
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: metadata })
  if (created.data.user) {
    userId = created.data.user.id
  } else if (/already|registered|exists/i.test(created.error?.message ?? '')) {
    // Le lien magique révèle l'id du compte existant sans envoyer d'email
    const probe = await admin.auth.admin.generateLink({ type: 'magiclink', email })
    if (probe.error || !probe.data.user) throw new HttpError(500, probe.error?.message ?? 'Compte introuvable.')
    userId = probe.data.user.id
    const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', userId)
    if (roles?.length) throw new HttpError(403, "Cet email est celui d'un compte de l'équipe : utilise « Accès équipe ».")
    await admin.auth.admin.updateUserById(userId, { user_metadata: { ...probe.data.user.user_metadata, ...metadata } })
  } else {
    throw new HttpError(500, created.error?.message ?? 'Création du compte impossible.')
  }

  // 3. Jeton à usage unique, échangé par le navigateur contre une session (aucun email envoyé)
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  const token_hash = link.data.properties?.hashed_token
  if (link.error || !token_hash) throw new HttpError(500, link.error?.message ?? 'Connexion impossible.')

  return { token_hash, prenom, evenement }
})
