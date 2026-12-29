import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { parseDate } from '../lib/dates'
import { listerClients, ouvrirVue, type ClientEquipe } from '../lib/espace'
import '../styles/connexion.css'

/** Vue équipe (/equipe) : liste des clients, clic = leur espace tel qu'ils le voient, en lecture seule. */
export default function Equipe() {
  const nav = useNavigate()
  const [connecte, setConnecte] = useState<boolean | null>(null)
  const [clients, setClients] = useState<ClientEquipe[] | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  const [busy, setBusy] = useState(false)

  const charger = () => listerClients().then((r) => { setClients(r.clients); setErr('') }, (e) => setErr((e as Error).message))
  useEffect(() => {
    ouvrirVue(null)
    supabase.auth.getSession().then(({ data }) => { setConnecte(!!data.session); if (data.session) charger() })
  }, [])

  async function entrer(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: mdp })
    setBusy(false)
    if (error) return setErr('Email ou mot de passe incorrect.')
    setConnecte(true); charger()
  }

  const liste = useMemo(() => {
    const t = q.trim().toLowerCase()
    const auj = Date.now() - 86400000
    return (clients ?? [])
      .filter((c) => !t || `${c.nom} ${c.email} ${c.numero} ${c.lieu} ${c.date}`.toLowerCase().includes(t))
      .map((c) => ({ ...c, t: parseDate(c.date)?.getTime() ?? 0 }))
      .sort((a, b) => (a.t >= auj ? 0 : 1) - (b.t >= auj ? 0 : 1) || (a.t >= auj ? a.t - b.t : b.t - a.t))
  }, [clients, q])

  return (
    <div className="cx es">
      <main className="es-wrap">
        <p className="es-sur">Time To Smile · équipe</p>
        <h1 style={{ marginTop: 6 }}>Espaces clients</h1>
        <p className="es-sous">Cliquez sur un client pour voir son espace exactement comme lui, en lecture seule.</p>
        {err && <p className="cx-msg cx-err">{err}</p>}
        {connecte === false && (
          <form className="es-bloc" onSubmit={entrer} style={{ maxWidth: 420 }}>
            <label className="cx-champ"><span>Email du compte Zing</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
            <label className="cx-champ" style={{ marginTop: 12 }}><span>Mot de passe</span><input type="password" required value={mdp} onChange={(e) => setMdp(e.target.value)} autoComplete="current-password" /></label>
            <div className="es-actions"><button className="cx-btn" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button></div>
          </form>
        )}
        {connecte && clients && (
          <>
            <label className="cx-champ" style={{ margin: '16px 0' }}><span>Rechercher ({liste.length})</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, email, numéro de devis, lieu, date…" />
            </label>
            <div className="eq-liste">
              {liste.slice(0, 200).map((c, i) => (
                <button key={`${c.email}-${c.numero}-${i}`} type="button" className="eq-ligne" onClick={() => { ouvrirVue(c.email); nav('/') }}>
                  <b>{c.nom || c.email}</b>
                  <span>{[c.type, c.date, c.lieu].filter(Boolean).join(' · ')}</span>
                  <span>{c.email} · {c.numero}</span>
                  <i>{c.mode === 'retrait' ? 'Retrait' : 'Livraison'}{c.template ? ' · template reçu' : ''}{c.photos ? ' · photos' : ''}</i>
                </button>
              ))}
            </div>
          </>
        )}
        {connecte && !clients && !err && <p className="es-sous">Chargement…</p>}
      </main>
    </div>
  )
}
