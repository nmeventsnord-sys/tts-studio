/** Dates de Zing : texte libre (« 25/09/2027 », « Samedi 19 Septembre 2026 », « 2027-06-14 »). */
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre']

export function parseDate(s: string | null | undefined): Date | null {
  if (!s) return null
  const t = s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return new Date(+m[1], +m[2] - 1, +m[3])
  m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/)
  if (m) return new Date(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1])
  m = t.match(/(\d{1,2})(?:er)?\s+([a-z]+)\s+(\d{4})/)
  if (m) {
    const i = MOIS.findIndex((x) => m![2].startsWith(x.slice(0, 4)))
    if (i >= 0) return new Date(+m[3], i, +m[1])
  }
  return null
}

const jour0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
/** Nombre de jours entre aujourd'hui et la date (négatif si passée). */
export const joursAvant = (d: Date) => Math.round((jour0(d).getTime() - jour0(new Date()).getTime()) / 86400000)
export const ajouterJours = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const dateLongue = (d: Date) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase())
export const dateCourte = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '')
export const jourMois = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
