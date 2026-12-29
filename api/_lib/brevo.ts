import { env, HttpError } from './http.js'

type Contact = { email: string; name?: string }
type Mail = { to: Contact[]; subject: string; html: string; replyTo?: Contact; sender?: Contact }

const DEFAULT_SENDER: Contact = {
  email: process.env.BREVO_SENDER_EMAIL || 'contact@timetosmile.fr',
  name: process.env.BREVO_SENDER_NAME || 'Time To Smile',
}

async function post(m: Mail, sender: Contact) {
  return fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env('BREVO_API_KEY'), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender, to: m.to, subject: m.subject, htmlContent: m.html, replyTo: m.replyTo }),
  })
}

export async function sendMail(m: Mail) {
  let res = await post(m, m.sender ?? DEFAULT_SENDER)
  // Expéditeur pas encore validé dans Brevo : on repasse par l'expéditeur habituel plutôt que de perdre l'email.
  if (!res.ok && m.sender && m.sender.email !== DEFAULT_SENDER.email) {
    console.error('Brevo (expéditeur ' + m.sender.email + ')', res.status, await res.text())
    res = await post({ ...m, replyTo: m.replyTo ?? DEFAULT_SENDER }, { ...DEFAULT_SENDER, name: m.sender.name })
  }
  if (!res.ok) {
    console.error('Brevo', res.status, await res.text())
    throw new HttpError(502, "L'email n'a pas pu être envoyé. Réessaie dans un instant.")
  }
}

const LOGO = 'https://timetosmile.fr/brand/logo.png'

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** Bouton principal (jaune, texte navy), compatible clients email. */
export const bouton = (href: string, label: string) =>
  `<table cellpadding="0" cellspacing="0" role="presentation" style="margin:22px 0"><tr><td style="background:#F4C040;border-radius:12px">
<a href="${esc(href)}" style="display:inline-block;padding:12px 22px;font-family:Montserrat,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;color:#042231;text-decoration:none">${label}</a></td></tr></table>`

/** Gabarit d'email aux couleurs du site timetosmile.fr (ivoire, navy, jaune, Montserrat). */
export const layout = (title: string, body: string) => `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#FFFDF7;font-family:Montserrat,Helvetica,Arial,sans-serif;color:#042231">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#FFFDF7"><tr><td align="center" style="padding:32px 14px">
<table width="560" cellpadding="0" cellspacing="0" role="presentation" style="max-width:560px;width:100%">
<tr><td style="padding:0 4px 18px"><img src="${LOGO}" width="44" height="44" alt="Time To Smile" style="display:block;border:0;border-radius:10px"></td></tr>
<tr><td style="background:#FFFFFF;border:1px solid #E6E2D6;border-radius:18px;padding:28px 26px">
<h1 style="margin:0 0 14px;font-size:19px;line-height:1.25;font-weight:700;letter-spacing:-0.3px;color:#042231">${title}</h1>
<div style="font-size:14px;line-height:1.55;color:#042231">${body}</div>
</td></tr>
<tr><td style="padding:18px 6px 0;font-size:11px;line-height:1.6;color:#44586A">
Time To Smile · location de photobooths · Villeneuve-d'Ascq<br>
03 74 47 12 36 · <a href="mailto:contact@timetosmile.fr" style="color:#44586A">contact@timetosmile.fr</a> · <a href="https://www.timetosmile.fr" style="color:#44586A">timetosmile.fr</a>
</td></tr></table></td></tr></table></body></html>`
