import { useState } from 'react'
import JSZip from 'jszip'
import { supabase } from '../lib/supabase'

/**
 * Outil interne : dépôt des modèles TemplatesBooth convertis (fichiers « <ID>__<format>.webp »)
 * dans le bucket « template », dossier tb/<ID>/. Les fiches thèmes sont créées à part.
 */
export default function ImportTb() {
  const [log, setLog] = useState<string[]>([])
  const [n, setN] = useState(0)

  async function deposer(files: FileList | null) {
    if (!files) return
    const lignes: string[] = []
    // Les lots arrivent en .zip : on les déplie en fichiers « <ID>__<format>.webp » / « <ID>__theme.json »
    const tous: File[] = []
    for (const f of Array.from(files)) {
      if (!f.name.endsWith('.zip')) { tous.push(f); continue }
      const z = await JSZip.loadAsync(await f.arrayBuffer())
      for (const e of Object.values(z.files)) {
        const base = e.name.split('/').pop()!
        if (!e.dir && base) tous.push(new File([await e.async('blob')], base))
      }
    }
    for (const f of tous) {
      const m = f.name.match(/^(\d+)__([\w-]+\.(webp|json))$/)
      if (!m) { lignes.push(`ignoré ${f.name}`); continue }
      const { error } = await supabase.storage.from('template').upload(`tb/${m[1]}/${m[2]}`, f, {
        upsert: true, cacheControl: '31536000', contentType: m[3] === 'webp' ? 'image/webp' : 'application/json',
      })
      lignes.push(`${error ? 'ERREUR' : 'ok'} ${f.name}${error ? ' ' + error.message : ''}`)
    }
    // Fiche thème : une fois les images en place
    for (const f of tous.filter((x) => x.name.endsWith('__theme.json'))) {
      const { data, error } = await supabase.rpc('tb_import_theme', { p: JSON.parse(await f.text()) })
      lignes.push(`${error ? 'ERREUR thème ' + error.message : 'thème ' + data}`)
    }
    setN((x) => x + 1)
    setLog((l) => [...lignes, ...l].slice(0, 400))
  }

  return (
    <main style={{ padding: 24, fontFamily: 'system-ui', fontSize: 13 }}>
      <h1 style={{ fontSize: 16 }}>Import TemplatesBooth</h1>
      <input id="tb-files" type="file" multiple onChange={(e) => { deposer(e.target.files); e.target.value = '' }} />
      <p id="tb-lots">Lots déposés : {n}</p>
      <pre id="tb-log">{log.join('\n')}</pre>
    </main>
  )
}
