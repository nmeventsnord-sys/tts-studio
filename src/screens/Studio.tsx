import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { EspaceTop } from '../components/EspaceTop'
import { Help } from '../components/Help'
import { api } from '../lib/api'
import { useSession } from '../lib/session'
import { chargerDossier, type Dossier } from '../lib/espace'
import { parseDate } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { uploadBlobs } from '../lib/upload'
import '../styles/connexion.css'

type Parcours = 'modele' | 'libre' | 'canva'

/**
 * Studio · « Créer votre template » (maquette validée le 29/12/2026) :
 * choix de la façon de créer, puis galerie des modèles, formats vierges ou envoi d'un lien Canva.
 * Filtres et parcours gardés dans l'URL pour le retour arrière.
 */
export default function Studio() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const parcours = (params.get('p') as Parcours) || 'modele'
  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v); else p.delete(k)
    if (k === 'cat') p.delete('style')
    setParams(p, { replace: true })
  }

  const CHOIX: { k: Parcours; tag: string; titre: string; txt: string; jaune?: boolean }[] = [
    { k: 'modele', tag: 'Le plus simple', jaune: true, titre: "Partir d'un modèle", txt: 'Plus de 900 designs : choisissez un thème, puis le format, et adaptez vos textes.' },
    { k: 'libre', tag: 'Page vierge', titre: 'Créer de A à Z', txt: 'Fond, textes, photos, logo : composez librement.' },
    { k: 'canva', tag: 'Déjà prêt', titre: 'Importer mon Canva', txt: 'Téléchargez votre design en PNG et glissez-le ici.' },
  ]

  return (
    <div className="cx es">
      <EspaceTop titre="Studio" />
      <main className="es-wrap st-wrap">
        <button type="button" className="cx-lien" onClick={() => nav('/')}>← Mon espace</button>
        <p className="es-sur" style={{ marginTop: 14 }}>Votre template</p>
        <h1 style={{ marginTop: 6 }}>Créer votre template</h1>
        <p className="es-sous">Le design imprimé sous vos photos. Une fois terminé, il arrive directement dans votre dossier.</p>

        <div className="st-choix" role="group" aria-label="Façon de créer">
          {CHOIX.map((c) => (
            <button key={c.k} type="button" className="st-c" aria-pressed={parcours === c.k} onClick={() => setParam('p', c.k === 'modele' ? '' : c.k)}>
              <span className={`es-pastille${c.jaune ? ' att' : ''}`}>{c.tag}</span>
              <h2>{c.titre}</h2>
              <p>{c.txt}</p>
            </button>
          ))}
        </div>

        {parcours === 'modele' && <Modeles />}
        {parcours === 'libre' && <FormatsVierges />}
        {parcours === 'canva' && <Canva />}
      </main>
      <Help />
    </div>
  )
}

const TB_ORIGIN = 'https://widget.templatesbooth.com'
const TB_WIDGET = 'w_w8ug6cp9me'

/** Occasions (IDs anglais des catégories TemplatesBooth, config du widget). */
const OCCASIONS: { k: string; l: string; ids: number[]; mots?: RegExp }[] = [
  { k: 'tous', l: 'Toutes', ids: [] },
  { k: 'mariage', l: 'Mariage', ids: [6], mots: /mariage|wedding/ },
  { k: 'anniversaire', l: 'Anniversaire', ids: [51, 642], mots: /anniv|birthday/ },
  { k: 'diplome', l: 'Diplômes', ids: [49, 636], mots: /dipl|gala|promo/ },
  { k: 'noel', l: 'Noël', ids: [22], mots: /noel|noël|christmas/ },
  { k: 'nouvel-an', l: 'Nouvel An', ids: [23], mots: /nouvel|reveillon|réveillon/ },
  { k: 'hiver', l: 'Hiver', ids: [47] },
  { k: 'halloween', l: 'Halloween', ids: [21], mots: /halloween/ },
  { k: 'art-deco', l: 'Art déco', ids: [25] },
  { k: 'soiree', l: 'Casino et soirée', ids: [128, 121], mots: /soir|casino/ },
  { k: 'entreprise', l: 'Entreprise', ids: [258], mots: /entreprise|seminaire|séminaire|corporate|salon/ },
  { k: 'famille', l: 'Baptême et famille', ids: [123, 50, 126], mots: /bapt|communion|naissance|famille/ },
]
const FORMATS_TB: { k: string; l: string }[] = [
  { k: '26strip', l: 'Marque-page (2 bandes)' },
  { k: '46postcard-p', l: 'Portrait 10×15' },
  { k: '46postcard-l', l: 'Paysage 10×15' },
  { k: '46postcard-h', l: 'Demi-demi 10×15' },
]
const PHOTOS = [1, 2, 3, 4]
/** Modèles importés ouverts dans le canevas TTS : désactivé tant que l'import n'est pas complet. */
const CANEVAS_TTS = false

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * « Partir d'un modèle » : le widget TemplatesBooth (catalogue, éditeur aux polices d'origine, formulaire),
 * aux couleurs Time To Smile. Rempli d'avance avec le client et lié à son devis (champ quote_id) :
 * l'envoi revient par webhook (api/templatesbooth) dans la fiche mission.
 * Une borne à bandes ne voit que les bandes 2×6.
 */
function Modeles() {
  const { identity } = useSession()
  const [d, setD] = useState<Dossier | null>(null)
  const [pret, setPret] = useState(false)
  const [envoye, setEnvoye] = useState(() => new URLSearchParams(window.location.search).has('envoye'))
  const frame = useRef<HTMLIFrameElement>(null)
  const nav = useNavigate()
  useEffect(() => { chargerDossier().then(setD, () => setD(null)) }, [])

  // Modèles TemplatesBooth déjà importés dans notre éditeur (thèmes « tb-<ID du design> »).
  // ID du design → formats importés, dans l'ordre des formats d'impression de TemplatesBooth
  // (2×6, 4×6, 5×5 non importé, 6×4) : l'index de « row » du widget désigne le format choisi.
  const importes = useRef<Map<string, (string | null)[]> | null>(null)
  const choix = useRef<{ ids: string[]; rows: number[] }>({ ids: [], rows: [] })
  const vus = useRef<number[]>([])
  const ouvrirSiImporte = () => {
    const m = importes.current
    if (!CANEVAS_TTS || !m) return
    const i = choix.current.ids.findIndex((x) => m.has(x))
    if (i < 0) return
    const id = choix.current.ids[i]
    const row = choix.current.rows.find((r) => String(Math.floor(r / 1000)) === id)
    const cle = row !== undefined ? m.get(id)![row % 1000] : null
    nav(cle ? `/editeur?theme=tb-${id}&format=${cle}` : `/formats/tb-${id}`)
  }
  useEffect(() => {
    supabase.from('themes').select('slug,fmts').like('slug', 'tb-%').then(({ data }) => {
      importes.current = new Map((data ?? []).map((t) => {
        const cles = Object.keys((t.fmts ?? {}) as Record<string, unknown>).sort()
        const de = (k: string) => cles.filter((c) => c.startsWith(k))
        return [String(t.slug).slice(3), [...de('tb26'), ...de('tb46'), null, ...de('tb64')]]
      }))
      // Lien direct ?design=<ID> vers un modèle importé : on va droit à l'éditeur.
      if (CANEVAS_TTS && design && importes.current.has(design)) { nav(`/formats/tb-${design}`, { replace: true }); return }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const design = new URLSearchParams(window.location.search).get('design')

  const r = d?.reservation
  const dateEv = parseDate(r?.evenement.date ?? identity?.evenement?.date)
  const borne = (r?.prestations[0]?.libelle ?? '').toLowerCase()
  const bandes = /bande|strip|2\s?x\s?6|marque-page/.test(borne)
  const typeEv = (r?.evenement.type ?? identity?.evenement?.type ?? '').toLowerCase()
  const [occ, setOcc] = useState<string | null>(null)
  const occasion = occ ?? OCCASIONS.find((o) => o.mots?.test(typeEv))?.k ?? 'tous'
  const [formats, setFormats] = useState<string[]>([])
  const choisis = bandes ? ['26strip'] : formats
  const [photos, setPhotos] = useState<number[]>([])
  const basculerPhotos = (n: number) => setPhotos((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n].sort()))
  const basculer = (k: string) => setFormats((f) => (f.includes(k) ? f.filter((x) => x !== k) : [...f, k]))
  const regle = [
    OCCASIONS.find((o) => o.k === occasion)?.ids.length ? `categories:${OCCASIONS.find((o) => o.k === occasion)!.ids.join(',')}` : '',
    `layouts:${(choisis.length ? choisis : FORMATS_TB.map((f) => f.k)).join(',')}`,
    photos.length ? `photos:${photos.join(',')}` : '',
  ].filter(Boolean).join(';')

  const src = useMemo(() => {
    const p = new URLSearchParams({ boxed: '1', tbw_lang: 'fr' })
    if (r?.numero) p.set('tbw_ref', r.numero)
    if (dateEv) p.set('tbw_date', iso(dateEv))
    if (regle) p.set('tbw_only', regle)
    if (design && /^\d+$/.test(design)) p.set('tbw_designs', design)
    p.set('tbw_return', `${window.location.origin}/studio?envoye=1`)
    return `${TB_ORIGIN}/w/${TB_WIDGET}/embed/?${p}`
  }, [r?.numero, dateEv?.getTime(), regle, design])

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== TB_ORIGIN || e.source !== frame.current?.contentWindow) return
      const m = e.data as { type?: string; v?: number }
      if (!m || m.v !== 2) return
      if (m.type === 'tbw:ready') {
        setPret(true)
        frame.current?.contentWindow?.postMessage({
          type: 'tbw:prefill', v: 2,
          fields: {
            name: r?.nom || `${identity?.prenom ?? ''} ${identity?.nom ?? ''}`.trim() || undefined,
            email: identity?.email,
            date: dateEv ? iso(dateEv) : undefined,
            ref: r?.numero || undefined,
            data: r?.quote_id ? { quote_id: r.quote_id } : undefined,
            lock: true,
          },
        }, TB_ORIGIN)
      }
      const ev = m as { type?: string; name?: string; payload?: { designs?: number[]; rows?: number[] } }
      // Choix d'un design importé : on continue dans l'éditeur Time To Smile.
      if (ev.type === 'tbw:event' && ev.name === 'selected') {
        const rows = ev.payload?.rows ?? []
        const nouveaux = rows.filter((r) => !vus.current.includes(r))
        vus.current = rows
        const garde = nouveaux.length ? nouveaux : rows
        choix.current = { ids: [...new Set(garde.map((r) => String(Math.floor(r / 1000))))], rows: garde }
        ouvrirSiImporte()
        return
      }
      if (ev.type === 'tbw:event' && (ev.name === 'submitted' || ev.name === 'edited')) setEnvoye(true)
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [r?.nom, r?.numero, r?.quote_id, identity?.email, identity?.prenom, identity?.nom, dateEv?.getTime(), nav])

  // On attend le dossier pour que l'envoi soit bien rattaché à la réservation.
  if (!d && identity?.kind === 'user') return <p className="st-compte">Chargement des modèles…</p>

  return (
    <section className="tb">
      {envoye && (
        <p className="cx-msg cx-ok">Merci, votre template est bien envoyé. Il apparaît dans votre espace ; vous pouvez le modifier ici tant que l'événement n'est pas passé.</p>
      )}
      {r?.template.recu && !envoye && (
        <p className="cx-msg">Vous avez déjà envoyé « {r.template.titre} ». Choisissez un autre modèle pour le remplacer, ou rouvrez le vôtre depuis le widget.</p>
      )}
      <div className="tb-filtres">
        <div className="tb-groupe">
          <span className="tb-et">1 · L'occasion</span>
          <div className="st-f" role="group" aria-label="Occasion">
            {OCCASIONS.map((o) => (
              <button key={o.k} type="button" aria-pressed={occasion === o.k} onClick={() => { setOcc(o.k); setPret(false) }}>{o.l}</button>
            ))}
          </div>
        </div>
        <div className="tb-groupe">
          <span className="tb-et">2 · Les formats souhaités <i>{bandes ? 'votre borne imprime des bandes' : 'plusieurs choix possibles'}</i></span>
          <div className="st-f" role="group" aria-label="Formats">
            {!bandes && <button type="button" aria-pressed={formats.length === 0} onClick={() => { setFormats([]); setPret(false) }}>Tous</button>}
            {FORMATS_TB.map((f) => (
              <button key={f.k} type="button" aria-pressed={choisis.includes(f.k)} disabled={bandes && f.k !== '26strip'}
                onClick={() => { if (!bandes) { basculer(f.k); setPret(false) } }}>{f.l}</button>
            ))}
          </div>
        </div>
        <div className="tb-groupe">
          <span className="tb-et">3 · Le nombre de photos <i>plusieurs choix possibles</i></span>
          <div className="st-f" role="group" aria-label="Nombre de photos">
            <button type="button" aria-pressed={photos.length === 0} onClick={() => { setPhotos([]); setPret(false) }}>Tous</button>
            {PHOTOS.map((n) => (
              <button key={n} type="button" aria-pressed={photos.includes(n)} onClick={() => { basculerPhotos(n); setPret(false) }}>{n} photo{n > 1 ? 's' : ''}</button>
            ))}
          </div>
        </div>
        <p className="tb-astuce"><b>4 · Les couleurs de votre événement</b> : bouton « Couleurs et filtres » en haut de la galerie. Vous pouvez choisir plusieurs designs et les envoyer ensemble.</p>
      </div>
      <TutoModele />
      <div className="tb-cadre">
        {!pret && <div className="tb-attente">Chargement des modèles…</div>}
        <iframe key={src} ref={frame} src={src} title="Choisir et personnaliser un modèle" allow="clipboard-write; screen-wake-lock" />
      </div>
    </section>
  )
}

const ETAPES_TUTO: [string, string][] = [
  ['Choisissez votre modèle', 'Filtrez par occasion, format et couleurs, puis cliquez sur celui qui vous plaît.'],
  ['Cliquez sur « Personnaliser ce design »', "L'éditeur s'ouvre avec votre modèle."],
  ['Changez vos textes', 'Prénoms, date, hashtag : tapez dans les cases à droite, le modèle se met à jour en direct. La corbeille supprime un texte.'],
  ['Réglez le style', 'Le bouton A change la taille, le gras, la couleur et la police.'],
  ['Placez vos textes', 'Les flèches ← ↑ ↓ → déplacent chaque texte.'],
  ['Ajoutez votre logo', '« Ajouter logo ou image », de préférence un PNG sur fond transparent, puis placez-le avec les flèches.'],
  ['Enregistrez et envoyez', 'Cliquez sur « Enregistrer », puis « Suivant » : votre modèle arrive directement dans votre réservation.'],
]

/** Aide du parcours modèle : « ? » ouvre les 7 étapes, le bouton vidéo lance le tuto filmé. */
function TutoModele() {
  const [ouvert, setOuvert] = useState(false)
  const [video, setVideo] = useState(false)
  return (
    <div className="tb-aide">
      <button type="button" className="tb-aide-btn" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
        <span className="tb-q" aria-hidden="true">?</span>Comment personnaliser mon modèle ?<i>{ouvert ? 'Fermer' : '7 étapes'}</i>
      </button>
      {ouvert && (
        <div className="tb-aide-corps">
          <ol className="tb-etapes">
            {ETAPES_TUTO.map(([t, d], i) => (
              <li key={t}><span className="tb-n">{i + 1}</span><div><b>{t}</b><p>{d}</p></div></li>
            ))}
          </ol>
          <button type="button" className="cx-btn tb-video-btn" onClick={() => setVideo(!video)}>
            <span aria-hidden="true">▶</span> {video ? 'Masquer le tuto vidéo' : 'Voir le tuto vidéo (1 minute)'}
          </button>
          {video && <video className="tb-video" src="/tuto/personnaliser.mp4?v=2" poster="/tuto/personnaliser.jpg?v=2" controls autoPlay playsInline />}
          <p className="tb-aide-pied">Un souci ? Appelez-nous au 03 74 47 12 36, on s'en occupe avec vous.</p>
        </div>
      )}
    </div>
  )
}

function FormatsVierges() {
  const nav = useNavigate()
  const F = [
    { k: 'port', l: 'Portrait', s: '10 × 15 cm', w: 44, h: 66 },
    { k: 'land', l: 'Paysage', s: '15 × 10 cm', w: 66, h: 44 },
    { k: 'mark', l: 'Marque-page', s: '2 bandes 5 × 15 cm', w: 44, h: 66, coupe: true },
  ]
  return (
    <section className="es-bloc">
      <h2>Choisissez votre format</h2>
      <p className="es-sous">Le format dépend de ce que votre borne imprime. Vous pourrez revenir ici sans perdre votre travail.</p>
      <div className="st-fmts">
        {F.map((f) => (
          <button key={f.k} type="button" className="st-fm" onClick={() => nav(`/editeur?libre=${f.k}`)}>
            <span className="st-fm-vis"><i style={{ width: f.w, height: f.h }} className={f.coupe ? 'coupe' : ''} /></span>
            <b>{f.l}</b><span>{f.s}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

function Canva() {
  const { identity } = useSession()
  const [lien, setLien] = useState('')
  const [fichier, setFichier] = useState<File | null>(null)
  const [survol, setSurvol] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const champ = useRef<HTMLInputElement>(null)

  function choisir(f: File | undefined | null) {
    setErr('')
    if (!f) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return setErr('Format non accepté : exportez votre Canva en PNG (ou en JPG).')
    if (f.size > 40 * 1024 * 1024) return setErr('Fichier trop lourd (40 Mo maximum).')
    setFichier(f)
  }

  async function envoyerFichier() {
    if (!identity || !fichier) return
    setBusy(true); setErr('')
    try {
      const key = crypto.randomUUID()
      const url = (await uploadBlobs([{ key, blob: fichier, kind: 'export' }]))[key]
      await api('send-template', { email: identity.email, prenom: identity.prenom, nom: identity.nom, template: `Design Canva · ${fichier.name}`.slice(0, 150), format: 'Canva (fichier)', png_url: url, annotated_url: url, date_event: identity.evenement?.date ?? '' })
      setOk('Fichier bien reçu')
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  async function envoyerLien(e: FormEvent) {
    e.preventDefault()
    if (!identity) return
    setBusy(true); setErr('')
    try {
      await api('send-template', { email: identity.email, prenom: identity.prenom, nom: identity.nom, lien_canva: lien.trim(), date_event: identity.evenement?.date ?? '' })
      setOk('Lien bien reçu')
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  if (ok) return (
    <section className="es-bloc">
      <h2>{ok}</h2>
      <p className="es-sous">Votre design Canva est rattaché à votre réservation. Nous préparons l'impression et revenons vers vous si besoin.</p>
    </section>
  )

  return (
    <section className="es-bloc">
      <h2>Importez votre design Canva</h2>
      <ol className="st-etapes">
        <li><b>1</b>Dans Canva, cliquez sur « Partager », puis « Télécharger ».</li>
        <li><b>2</b>Choisissez le format « PNG ».</li>
        <li className="fort"><b>3</b>Cochez « Arrière-plan transparent » si vous l'avez : les photos apparaîtront dans les zones vides. Si vous ne l'avez pas, ce n'est pas grave, envoyez-le tel quel.</li>
        <li><b>4</b>Glissez le fichier ci-dessous : il arrive directement dans votre réservation.</li>
      </ol>
      <div className={`st-depot${survol ? ' sur' : ''}`} role="button" tabIndex={0} aria-label="Déposer votre fichier Canva"
        onClick={() => champ.current?.click()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); champ.current?.click() } }}
        onDragOver={(e) => { e.preventDefault(); setSurvol(true) }} onDragLeave={() => setSurvol(false)}
        onDrop={(e) => { e.preventDefault(); setSurvol(false); choisir(e.dataTransfer.files[0]) }}>
        <input ref={champ} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => choisir(e.target.files?.[0])} />
        {fichier
          ? <><b>{fichier.name}</b><span>{(fichier.size / 1024 / 1024).toFixed(1).replace('.', ',')} Mo · cliquez pour changer de fichier</span></>
          : <><b>Glissez votre fichier Canva ici</b><span>ou cliquez pour le choisir · PNG de préférence</span></>}
      </div>
      {err && <p className="cx-msg cx-err">{err}</p>}
      <div className="es-actions"><button type="button" className="cx-btn" disabled={busy || !fichier} onClick={envoyerFichier}>{busy ? 'Envoi…' : 'Envoyer mon design'}</button></div>

      <details className="st-lien">
        <summary>Vous préférez nous partager le lien Canva ?</summary>
        <p className="es-sous">Dans Canva : « Partager », accès « Toute personne disposant du lien », droit « Peut modifier », puis copiez le lien.</p>
        <form onSubmit={envoyerLien}>
          <label className="cx-champ"><span>Lien de votre design Canva</span>
            <input type="url" required placeholder="https://www.canva.com/design/…" value={lien} onChange={(e) => setLien(e.target.value)} />
          </label>
          <div className="es-actions"><button className="cx-btn cx-btn-contour" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer le lien'}</button></div>
        </form>
      </details>
    </section>
  )
}
