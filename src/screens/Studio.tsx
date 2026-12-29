import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { EspaceTop } from '../components/EspaceTop'
import { Help } from '../components/Help'
import { ThemeThumb } from '../components/ThemeThumb'
import { readInfo } from '../data/formats'
import { api } from '../lib/api'
import { useSession } from '../lib/session'
import { CATEGORIES, STYLES, fold, formatCount, loadThemes, type Theme } from '../lib/themes'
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

  const [themes, setThemes] = useState<Theme[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { loadThemes().then(setThemes, (e) => setErr(e.message)) }, [])

  const CHOIX: { k: Parcours; tag: string; titre: string; txt: string; jaune?: boolean }[] = [
    { k: 'modele', tag: 'Le plus simple', jaune: true, titre: "Partir d'un modèle", txt: `${themes ? themes.length : 'Plus de 140'} designs prêts : vos prénoms et votre date sont déjà en place.` },
    { k: 'libre', tag: 'Page vierge', titre: 'Créer de A à Z', txt: 'Fond, textes, photos, logo : composez librement.' },
    { k: 'canva', tag: 'Déjà prêt', titre: 'Envoyer mon Canva', txt: 'Partagez le lien de votre design en accès « peut modifier ».' },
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

        {parcours === 'modele' && <Galerie themes={themes} err={err} params={params} setParam={setParam} />}
        {parcours === 'libre' && <FormatsVierges />}
        {parcours === 'canva' && <Canva />}
      </main>
      <Help />
    </div>
  )
}

function Galerie({ themes, err, params, setParam }: { themes: Theme[] | null; err: string; params: URLSearchParams; setParam: (k: string, v: string) => void }) {
  const nav = useNavigate()
  const info = useMemo(readInfo, [])
  const [zoom, setZoom] = useState<Theme | null>(null)
  const q = params.get('q') ?? ''
  const cat = params.get('cat') ?? 'mariage'
  const style = params.get('style') ?? ''

  const trouves = useMemo(() => {
    const mots = fold(q).split(/\s+/).filter(Boolean)
    return (themes ?? []).filter((t) => {
      const txt = fold([t.name, t.font_name, t.style, t.category, t.slug].filter(Boolean).join(' '))
      return mots.every((w) => txt.includes(w))
    })
  }, [themes, q])
  // Avec une recherche : toutes catégories ; sinon la catégorie choisie.
  const base = useMemo(() => (q ? trouves : trouves.filter((t) => t.category === cat)), [trouves, q, cat])
  const affiches = useMemo(() => (style ? base.filter((t) => t.style === style) : base), [base, style])
  const styles = useMemo(() => {
    const s = new Set(base.map((t) => t.style).filter(Boolean) as string[])
    return [...STYLES.filter((x) => s.has(x)), ...[...s].filter((x) => !(STYLES as readonly string[]).includes(x)).sort()]
  }, [base])

  const ouvrir = (t: Theme) => nav(`/formats/${t.slug ?? t.id}`)

  return (
    <section>
      <div className="st-barre">
        <div className="st-ligne">
          <input className="st-rech" type="search" value={q} onChange={(e) => setParam('q', e.target.value)}
            placeholder="Rechercher un modèle : eucalyptus, or, noir, champêtre…" aria-label="Rechercher un modèle" />
          <div className="st-f">
            {CATEGORIES.map((c) => (
              <button key={c.key} type="button" aria-pressed={!q && cat === c.key} onClick={() => { setParam('q', ''); setParam('cat', c.key) }}>
                {c.label}<b>{(themes ?? []).filter((t) => t.category === c.key).length}</b>
              </button>
            ))}
          </div>
        </div>
        {styles.length > 0 && (
          <div className="st-f st-s">
            <button type="button" aria-pressed={!style} onClick={() => setParam('style', '')}>Tous les styles</button>
            {styles.map((s) => <button key={s} type="button" aria-pressed={style === s} onClick={() => setParam('style', s)}>{s}</button>)}
          </div>
        )}
      </div>

      {err && <p className="cx-msg cx-err">{err}</p>}
      <p className="st-compte">
        {!themes ? 'Chargement des modèles…' : q ? `${affiches.length} modèle${affiches.length > 1 ? 's' : ''} pour « ${q} »` : `${affiches.length} modèle${affiches.length > 1 ? 's' : ''}`}
      </p>

      <div className="st-grille">
        {!themes && Array.from({ length: 8 }, (_, i) => <div key={i} className="st-k st-skel"><div className="st-th" /><div className="st-b"><b>&nbsp;</b></div></div>)}
        {themes && affiches.length === 0 && (
          <p className="st-vide">Aucun modèle ne correspond. Essayez un autre mot, ou <button type="button" className="cx-lien" onClick={() => setParam('p', 'libre')}>créez votre template de A à Z</button>.</p>
        )}
        {affiches.map((t) => {
          const n = formatCount(t)
          return (
            <article className="st-k" key={t.id}>
              <div className="st-th" onClick={() => (t.preview_url ? setZoom(t) : ouvrir(t))} role="button" tabIndex={0} aria-label={`Agrandir ${t.name}`}
                onKeyDown={(e) => e.key === 'Enter' && (t.preview_url ? setZoom(t) : ouvrir(t))}>
                {t.preview_url ? <img src={t.preview_url} alt="" loading="lazy" /> : <ThemeThumb theme={t} info={info} />}
                {t.style && <span className="st-st">{t.style}</span>}
              </div>
              <div className="st-b">
                <b>{t.name}</b>
                <span>{n} format{n > 1 ? 's' : ''}{t.font_name ? ` · ${t.font_name}` : ''}</span>
                <button type="button" className="st-go" onClick={() => ouvrir(t)} disabled={!n}>Personnaliser</button>
              </div>
            </article>
          )
        })}
      </div>

      {zoom && (
        <div className="st-lb" onClick={() => setZoom(null)} role="dialog" aria-label={zoom.name}>
          <img src={zoom.preview_url!} alt="" />
          <div className="st-lb-bas" onClick={(e) => e.stopPropagation()}>
            <b>{zoom.name}</b>
            <button type="button" className="cx-btn" onClick={() => ouvrir(zoom)}>Personnaliser ce modèle</button>
          </div>
        </div>
      )}
    </section>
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
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState(false)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!identity) return
    setBusy(true); setErr('')
    try {
      await api('send-template', { email: identity.email, prenom: identity.prenom, nom: identity.nom, lien_canva: lien.trim(), date_event: identity.evenement?.date ?? '' })
      setOk(true)
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  if (ok) return (
    <section className="es-bloc">
      <h2>Lien bien reçu</h2>
      <p className="es-sous">Votre design Canva est rattaché à votre dossier. Nous préparons l'impression et revenons vers vous si besoin.</p>
    </section>
  )

  return (
    <section className="es-bloc">
      <h2>Envoyez votre design Canva</h2>
      <ol className="st-etapes">
        <li><b>1</b>Ouvrez votre design dans Canva, puis « Partager ».</li>
        <li><b>2</b>« Accès via le lien » : choisissez « Toute personne disposant du lien ».</li>
        <li className="fort"><b>3</b>Réglez le droit sur « Peut modifier » : sans cela, nous ne pouvons pas préparer l'impression.</li>
        <li><b>4</b>Copiez le lien et collez-le ci-dessous.</li>
      </ol>
      <form onSubmit={envoyer}>
        <label className="cx-champ" style={{ marginTop: 14 }}><span>Lien de votre design Canva</span>
          <input type="url" required placeholder="https://www.canva.com/design/…" value={lien} onChange={(e) => setLien(e.target.value)} />
        </label>
        {err && <p className="cx-msg cx-err">{err}</p>}
        <div className="es-actions"><button className="cx-btn" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer mon design'}</button></div>
      </form>
    </section>
  )
}
