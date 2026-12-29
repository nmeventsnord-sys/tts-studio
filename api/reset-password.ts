import { handler, HttpError, isEmail, supabaseAdmin } from './_lib/http.js'
import { bouton, layout, NOREPLY, sendMail } from './_lib/brevo.js'

/** Mot de passe oublié : lien de récupération Supabase, envoyé par Brevo aux couleurs du Studio. */
export default handler(async (req) => {
  const { email, redirectTo } = req.body ?? {}
  if (!isEmail(email)) throw new HttpError(400, 'Email invalide.')
  // Adresses autorisées pour le retour du lien : domaine public, previews Vercel, développement local.
  const vercel = [process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL].filter(Boolean).map((h) => `https://${h}`)
  const allowed = [process.env.PUBLIC_URL, ...vercel, 'http://localhost:5173'].filter(Boolean) as string[]
  const target =
    typeof redirectTo === 'string' && allowed.some((o) => redirectTo.startsWith(o)) ? redirectTo : `${allowed[0]}/reinitialiser`

  const { data, error } = await supabaseAdmin().auth.admin.generateLink({
    type: 'recovery',
    email: email.trim().toLowerCase(),
    options: { redirectTo: target },
  })
  // Même réponse que le compte existe ou non : aucune fuite d'information.
  if (error || !data?.properties?.action_link) return { ok: true }

  await sendMail({
    sender: NOREPLY,
    to: [{ email: email.trim() }],
    subject: 'Votre nouveau mot de passe Time To Smile',
    html: layout(
      'Choisissez un nouveau mot de passe',
      `<p style="margin:0 0 14px">Bonjour,</p>
<p style="margin:0">Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe pour votre espace Time To Smile. Le lien est valable une heure.</p>
${bouton(data.properties.action_link, 'Choisir mon mot de passe')}
<p style="margin:0;font-size:13px;color:#44586A">Vous n'avez rien demandé ? Ignorez simplement cet email : votre mot de passe reste inchangé.</p>`,
    ),
  })
  return { ok: true }
})
