import { currentUser, handler, HttpError, isEmail, supabaseAdmin } from './_lib/http.js'
import { bouton, esc, layout, NOREPLY, sendMail } from './_lib/brevo.js'

/**
 * Espace client : « Connecte-toi ou crée ton espace en un clic ».
 *
 * action « creer » (défaut) { email, password, redirectTo }
 *   - L'email doit correspondre à une réservation Zing : clients.email → quotes.contact_id → prestations.quote_id.
 *     Sans réservation, rien n'est créé : seul un compte existant (équipe) pourra se connecter.
 *   - Pas encore d'espace : il est créé avec ce mot de passe, NON validé, et un email Time To Smile
 *     (noreply@timetosmile.fr, via Brevo) part avec le lien de validation. → { statut: 'envoye' }
 *   - Espace existant : rien n'est créé, le navigateur se connecte. → { statut: 'existant' }
 * action « renvoi » { email, redirectTo } : renvoie le lien de validation d'un espace pas encore validé.
 * action « profil » (connecté) : recopie prénom, nom et événement de la fiche dans le profil.
 *
 * Rien de la fiche n'est renvoyé au navigateur avant la connexion.
 */
type Client = { id: string; prenom: string | null; nom: string | null; full_name: string | null; telephone: string | null }

export default handler(async (req) => {
  const b = req.body ?? {}
  const admin = supabaseAdmin()

  if (b.action === 'profil') {
    const user = await currentUser(req)
    if (!user?.email) throw new HttpError(401, 'Connexion requise.')
    const r = await findReservation(user.email)
    if (r) await admin.auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, ...r } })
    return { ok: true }
  }

  if (!isEmail(b.email)) throw new HttpError(400, 'Indique une adresse email valide.')
  const email = b.email.trim().toLowerCase()
  const redirectTo = safeRedirect(b.redirectTo)

  if (b.action === 'renvoi') {
    const reservation = await findReservation(email)
    if (!reservation) return { ok: true }
    // Lien magique : valide l'adresse et ouvre l'espace. Même réponse dans tous les cas.
    const { data } = await admin.auth.admin.generateLink({ type: 'magiclink', email, options: { redirectTo } })
    const link = data?.properties?.action_link
    if (link) await sendValidation(email, reservation.prenom, link)
    return { ok: true }
  }

  const password = b.password
  if (typeof password !== 'string' || password.length < 6) throw new HttpError(400, 'Le mot de passe doit faire au moins 6 caractères.')

  const reservation = await findReservation(email)
  if (!reservation) return { statut: 'sans-reservation' }

  const { data, error } = await admin.auth.admin.generateLink({
    type: 'signup',
    email,
    password,
    options: { data: reservation, redirectTo },
  })
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return { statut: 'existant' }
    throw new HttpError(500, error.message)
  }
  const link = data.properties?.action_link
  if (!link) throw new HttpError(500, 'Lien de validation indisponible.')
  await sendValidation(email, reservation.prenom, link)
  return { statut: 'envoye' }
})

async function sendValidation(email: string, prenom: string, link: string) {
  const bonjour = prenom ? `Bonjour ${esc(prenom)},` : 'Bonjour,'
  await sendMail({
    sender: NOREPLY,
    to: [{ email }],
    subject: 'Validez votre espace Time To Smile',
    html: layout(
      'Validez votre espace Time To Smile',
      `<p style="margin:0 0 14px">${bonjour}</p>
<p style="margin:0 0 14px">Merci d'avoir réservé votre photobooth chez Time To Smile.</p>
<p style="margin:0">Cliquez sur le bouton ci-dessous pour valider votre adresse email et ouvrir votre espace : vous pourrez créer votre template tout de suite.</p>
${bouton(link, 'Valider mon espace')}
<p style="margin:0 0 6px;font-size:13px;color:#44586A">Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :</p>
<p style="margin:0 0 18px;font-size:12px;word-break:break-all"><a href="${esc(link)}" style="color:#44586A">${esc(link)}</a></p>
<p style="margin:0;font-size:13px;color:#44586A">Vous n'êtes pas à l'origine de cette demande ? Ignorez simplement cet email.</p>
<p style="margin:22px 0 0">À très vite,<br><strong>L'équipe Time To Smile</strong></p>`,
    ),
  })
}

/** Retour du lien : domaine public, previews Vercel ou développement local uniquement. */
function safeRedirect(u: unknown) {
  const vercel = [process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL].filter(Boolean).map((h) => `https://${h}`)
  const allowed = [process.env.PUBLIC_URL, ...vercel, 'http://localhost:5173'].filter(Boolean) as string[]
  return typeof u === 'string' && allowed.some((o) => u.startsWith(o)) ? u : `${allowed[0]}/`
}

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
