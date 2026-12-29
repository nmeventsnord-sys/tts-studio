import { currentUser, handler, HttpError, isEmail, supabaseAdmin } from './_lib/http.js'
import { bouton, esc, layout, sendMail } from './_lib/brevo.js'
import { estTest, findDossier, profil } from './_lib/reservation.js'

/**
 * Espace client : « Connectez-vous ou créez votre espace en un clic ».
 *
 * action « creer » (défaut) { email, password, redirectTo }
 *   - L'email doit correspondre à une réservation Zing : clients.email → quotes.contact_id → prestations.quote_id.
 *     Sans réservation, rien n'est créé : seul un compte existant (équipe) pourra se connecter.
 *   - Pas encore d'espace : il est créé avec ce mot de passe, NON validé, et un email Time To Smile
 *     (contact@timetosmile.fr, via Brevo) part avec le lien de validation. → { statut: 'envoye' }
 *   - Espace existant : rien n'est créé, le navigateur se connecte. → { statut: 'existant' }
 * action « renvoi » { email, redirectTo } : renvoie le lien de validation d'un espace pas encore validé.
 * action « profil » (connecté) : recopie prénom, nom et événement de la fiche dans le profil.
 *
 * Rien de la fiche n'est renvoyé au navigateur avant la connexion.
 */
export default handler(async (req) => {
  const b = req.body ?? {}
  const admin = supabaseAdmin()

  if (b.action === 'profil') {
    const user = await currentUser(req)
    if (!user?.email) throw new HttpError(401, 'Connexion requise.')
    // Les adresses de test gardent leur profil (compte admin Zing) : pas de recopie du dossier fictif.
    const r = estTest(user.email) ? null : await findReservation(user.email)
    if (r) await admin.auth.admin.updateUserById(user.id, { user_metadata: { ...user.user_metadata, ...r } })
    return { ok: true }
  }

  if (!isEmail(b.email)) throw new HttpError(400, 'Indiquez une adresse email valide.')
  const email = b.email.trim().toLowerCase()
  const redirectTo = safeRedirect(b.redirectTo)

  if (b.action === 'renvoi') {
    const reservation = await findReservation(email)
    if (!reservation) return { ok: true }
    // Lien magique : valide l'adresse et ouvre l'espace. Même réponse dans tous les cas.
    const { data } = await admin.auth.admin.generateLink({ type: 'magiclink', email, options: { redirectTo } })
    const h = data?.properties?.hashed_token
    if (h) await sendValidation(email, reservation.prenom, lienValidation(redirectTo, h, 'magiclink'))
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
  const h = data.properties?.hashed_token
  const link = h ? lienValidation(redirectTo, h, 'signup') : data.properties?.action_link
  if (!link) throw new HttpError(500, 'Lien de validation indisponible.')
  await sendValidation(email, reservation.prenom, link)
  return { statut: 'envoye' }
})

/**
 * Lien de validation vers NOTRE page /valider (vérification du jeton côté navigateur),
 * sans passer par la redirection Supabase : plus de « site inaccessible » si l'adresse n'est pas autorisée.
 */
function lienValidation(base: string, hashed: string, type: 'signup' | 'magiclink') {
  const u = new URL('/valider', base)
  u.searchParams.set('token_hash', hashed)
  u.searchParams.set('type', type)
  return u.toString()
}

async function sendValidation(email: string, prenom: string, link: string) {
  const bonjour = prenom ? `Bonjour ${esc(prenom)},` : 'Bonjour,'
  await sendMail({
    to: [{ email }],
    subject: 'Validez votre espace Time To Smile',
    html: layout(
      'Validez votre espace Time To Smile',
      `<p style="margin:0 0 14px">${bonjour}</p>
<p style="margin:0 0 14px">Merci d'avoir réservé votre photobooth chez Time To Smile.</p>
<p style="margin:0">Cliquez sur le bouton ci-dessous pour valider votre adresse email et ouvrir votre espace : vous pourrez créer votre template tout de suite.</p>
${bouton(link, 'Valider mon espace')}
<p style="margin:0 0 6px;font-size:12px;color:#44586A">Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :</p>
<p style="margin:0 0 18px;font-size:11px;word-break:break-all"><a href="${esc(link)}" style="color:#44586A">${esc(link)}</a></p>
<p style="margin:0;font-size:12px;color:#44586A">Vous n'êtes pas à l'origine de cette demande ? Ignorez simplement cet email.</p>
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

async function findReservation(email: string) {
  const d = await findDossier(email)
  return d ? profil(d) : null
}
