import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Req, Res } from './_lib/http.js'
import { supabaseAdmin } from './_lib/http.js'
import { detourer } from './_lib/detourage.js'
import { esc, layout, sendMail } from './_lib/brevo.js'

/**
 * Webhook du widget TemplatesBooth (w_w8ug6cp9me).
 * 1. vérifie X-TBW-Signature (HMAC-SHA256 du corps brut, secret TBW_SIGNING_SECRET) ;
 * 2. enregistre la soumission dans templatesbooth_soumissions (une ligne par demande, mise à jour à chaque édition) ;
 * 3. copie l'aperçu personnalisé dans Storage (bucket « template », dossier templatesbooth/) ;
 * 4. l'ajoute à la fiche mission Zing (prestations.templates) quand le devis est connu, et passe l'étape template à « reçu » ;
 * 5. prévient l'équipe par email.
 * Les liens de téléchargement TemplatesBooth (PNG, PSD…) ne marchent que connecté au compte membre :
 * ils sont gardés tels quels pour l'équipe, jamais montrés au client.
 */
export const config = { api: { bodyParser: false } }

type Selection = {
  post_id?: number; layout?: string; title?: string; thumb?: string
  preview?: string | null
  design?: { preview_url?: string; text?: string[] } | null
  downloads?: { formats?: { key: string; url: string }[] }
  wording?: Record<string, string>
}
type Demande = {
  id: string; widget?: string; status?: string
  customer?: { name?: string; email?: string; phone?: string }
  event?: { date?: string }
  selections?: Selection[]
  source?: { ref?: string; data?: Record<string, string> }
  updated_at?: string
}

const FORMATS: Record<string, string> = {
  '26strip': 'Bandes 2×6 (marque-page)',
  '26horizontal': 'Bande 2×6 horizontale',
  '46postcard-p': 'Portrait 4×6',
  '46postcard-l': 'Paysage 4×6',
  '46postcard-h': 'Demi-demi 4×6',
  square: 'Carré',
}

async function lireCorps(req: Req): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c)
  return Buffer.concat(chunks)
}

function signatureOk(raw: Buffer, header: string | undefined, secret: string) {
  const attendu = Buffer.from('sha256=' + createHmac('sha256', secret).update(raw).digest('hex'))
  const recu = Buffer.from(String(header ?? ''))
  return recu.length === attendu.length && timingSafeEqual(recu, attendu)
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') return res.status(405).send('POST uniquement')
  const secret = process.env.TBW_SIGNING_SECRET?.trim()
  if (!secret) return res.status(500).send('secret manquant')
  const raw = await lireCorps(req)
  if (!signatureOk(raw, req.headers['x-tbw-signature'] as string | undefined, secret)) return res.status(401).send('signature invalide')

  let body: { event?: string; test?: boolean; request?: Demande }
  try { body = JSON.parse(raw.toString('utf8')) } catch { return res.status(400).send('json invalide') }
  const r = body.request
  if (!r?.id) return res.status(400).send('demande manquante')
  if (body.test) return res.status(200).json({ ok: true, test: true })

  try {
    await traiter(body.event ?? '', r, String(req.headers['x-tbw-delivery'] ?? ''))
    return res.status(200).json({ ok: true })
  } catch (e) {
    console.error('templatesbooth', e)
    return res.status(500).send('erreur')
  }
}

async function traiter(event: string, r: Demande, livraison: string) {
  const admin = supabaseAdmin()
  const { data: deja } = await admin.from('templatesbooth_soumissions')
    .select('derniere_livraison,updated_at,fichier_url').eq('request_id', r.id).maybeSingle()
  if (livraison && deja?.derniere_livraison === livraison) return
  if (deja?.updated_at && r.updated_at && new Date(r.updated_at) < new Date(deja.updated_at)) return

  const sel = r.selections?.[0] ?? {}
  const apercu = sel.design?.preview_url || sel.preview || sel.thumb || null
  const png = sel.downloads?.formats?.find((f) => f.key === 'png')?.url ?? null
  const quoteId = r.source?.data?.quote_id?.trim() || null
  const email = r.customer?.email?.trim().toLowerCase() || null

  // Copie de l'aperçu : les liens TemplatesBooth signés expirent, notre copie reste.
  // + version imprimable : mêmes pixels, zones photo rendues transparentes, au format d'impression.
  let fichier = deja?.fichier_url ?? null
  let imprimable: string | null = null
  if (apercu && event !== 'request.status_changed') {
    try {
      const img = await fetch(apercu)
      if (img.ok) {
        const octets = Buffer.from(await img.arrayBuffer())
        const base = `templatesbooth/${r.id}-${Date.now()}`
        const { error } = await admin.storage.from('template').upload(`${base}.jpg`, octets, { contentType: img.headers.get('content-type') ?? 'image/jpeg', upsert: true })
        if (!error) fichier = admin.storage.from('template').getPublicUrl(`${base}.jpg`).data.publicUrl
        try {
          const vignette = sel.thumb ? await fetch(sel.thumb) : null
          const d = vignette?.ok ? await detourer(octets, Buffer.from(await vignette.arrayBuffer())) : null
          if (d) {
            const { error: e2 } = await admin.storage.from('template').upload(`${base}-print.png`, d.png, { contentType: 'image/png', upsert: true })
            if (!e2) imprimable = admin.storage.from('template').getPublicUrl(`${base}-print.png`).data.publicUrl
          }
        } catch (e) { console.error('détourage', e) }
      }
    } catch (e) { console.error('copie aperçu', e) }
  }

  const ligne = {
    request_id: r.id, widget: r.widget ?? null, email, quote_id: quoteId, ref: r.source?.ref ?? null,
    statut: r.status ?? null, titre: sel.title ?? null, layout: sel.layout ?? null,
    apercu_url: apercu, fichier_url: fichier, telechargement_png: png,
    payload: r, derniere_livraison: livraison || null, updated_at: r.updated_at ?? new Date().toISOString(),
  }
  const { error } = await admin.from('templatesbooth_soumissions').upsert(ligne, { onConflict: 'request_id' })
  if (error) throw error

  if (event === 'request.status_changed') return

  // Fiche mission Zing : par le devis transmis, sinon par l'email + la date de l'événement
  const presta = fichier ? await trouverPrestation(quoteId, email, r.event?.date ?? null) : null
  if (presta === 'ambigu') console.warn('templatesbooth: plusieurs réservations pour', email)
  if (presta && presta !== 'ambigu') {
    {
      const liste = (Array.isArray(presta.templates) ? presta.templates : []).filter((t: { tb_request?: string }) => t?.tb_request !== r.id)
      liste.push({
        url: imprimable ?? fichier, type: imprimable ? 'png' : 'jpg', transparent: !!imprimable, annotated_url: fichier, name: sel.title ?? 'Template TemplatesBooth', nom: r.customer?.name ?? '',
        format: FORMATS[sel.layout ?? ''] ?? sel.layout ?? '', date_event: r.event?.date ?? null,
        received_at: new Date().toISOString(), source: 'templatesbooth', tb_request: r.id, telechargement_png: png,
      })
      const maj: Record<string, unknown> = { templates: liste }
      try {
        const st = JSON.parse(presta.template_statut ?? '')
        if (st && typeof st === 'object' && Number(st.template ?? 0) < 2) maj.template_statut = JSON.stringify({ ...st, template: 2 })
      } catch {
        if (!presta.template_statut || presta.template_statut === 'en_attente') maj.template_statut = 'recu'
      }
      const { error: e2 } = await admin.from('prestations').update(maj).eq('id', presta.id)
      if (e2) console.error('maj prestation', e2)
    }
  }
  const rattache = !!presta && presta !== 'ambigu'

  const qui = r.customer?.name || email || 'Client'
  const quoi = event === 'request.edited' ? 'Template modifié' : 'Nouveau template'
  const textes = (sel.design?.text ?? Object.values(sel.wording ?? {})).filter(Boolean)
  await sendMail({
    to: [{ email: process.env.HELP_NOTIFY_EMAIL || 'contact@timetosmile.fr' }],
    subject: `${quoi} · ${qui}${r.source?.ref ? ` · ${r.source.ref}` : ''}`,
    html: layout(`${quoi} · ${esc(qui)}`, `
      <p><b>${esc(sel.title ?? '')}</b> · ${esc(FORMATS[sel.layout ?? ''] ?? sel.layout ?? '')}</p>
      <p>${esc(email ?? '')}${r.event?.date ? ` · événement le ${esc(r.event.date)}` : ''}${r.source?.ref ? ` · devis ${esc(r.source.ref)}` : ''}</p>
      ${textes.length ? `<p>Textes : ${textes.map((t) => esc(t)).join(' · ')}</p>` : ''}
      ${fichier ? `<p><img src="${esc(fichier)}" alt="" style="max-width:100%;border-radius:8px"></p>` : ''}
      ${imprimable ? `<p><a href="${esc(imprimable)}">PNG transparent, prêt à imprimer</a> (zones photo détourées automatiquement)</p>` : '<p><b>Zones photo non détourées</b> : le fichier joint à la fiche est opaque.</p>'}
      ${png ? `<p><a href="${esc(png)}">PNG d'origine TemplatesBooth</a> (connecté à votre compte)</p>` : ''}
      ${rattache ? '<p>Ajouté à la fiche mission dans Zing.</p>' : presta === 'ambigu' ? "<p><b>Plusieurs réservations avec cet email et aucune à cette date</b> : à rattacher à la main dans Zing.</p>" : '<p><b>Aucune réservation trouvée</b> : à rattacher à la main dans Zing.</p>'}`),
  }).catch((e) => console.error('mail', e))
}

type Presta = { id: string; templates: unknown; template_statut: string | null; date_evenement?: string | null }

/** « 2027-01-01 » ou « 01/01/2027 » → « 2027-01-01 » (null si illisible). */
function isoDate(s: string | null | undefined): string | null {
  if (!s) return null
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null
}

/** La fiche mission visée : devis transmis par le Studio, sinon l'unique réservation de l'email (ou celle à la date de l'événement). */
async function trouverPrestation(quoteId: string | null, email: string | null, date: string | null): Promise<Presta | 'ambigu' | null> {
  const admin = supabaseAdmin()
  const cols = 'id,templates,template_statut,date_evenement'
  if (quoteId) {
    const { data } = await admin.from('prestations').select(cols).eq('quote_id', quoteId).order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (data) return data as Presta
  }
  if (!email) return null
  const { data: clients } = await admin.from('clients').select('id').ilike('email', email.replace(/[%_]/g, '\\$&'))
  if (!clients?.length) return null
  const { data: quotes } = await admin.from('quotes').select('id').in('contact_id', clients.map((c) => String(c.id)))
  if (!quotes?.length) return null
  const { data: prestas } = await admin.from('prestations').select(cols).in('quote_id', quotes.map((q) => String(q.id)))
  const liste = (prestas ?? []) as Presta[]
  if (liste.length <= 1) return liste[0] ?? null
  const jour = isoDate(date)
  const memeJour = jour ? liste.filter((p) => isoDate(p.date_evenement) === jour) : []
  return memeJour.length === 1 ? memeJour[0] : 'ambigu'
}
