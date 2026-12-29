import { api } from './api'

export type TemplateEnvoye = { recu: boolean; titre: string; format: string; apercu: string | null; envoye_le: string | null }

export type Reservation = {
  numero: string
  quote_id: string
  nom: string
  reserve_le: string | null
  statut: string
  evenement: { type: string; date: string; heure: string; lieu: string; personnes: number | null }
  prestations: { libelle: string; montant: number }[]
  total_ttc: number
  acompte: number
  montant_recu: number
  livraison: { mode: string; adresse: string; date: string; heure: string; adresse_recuperation: string; date_recuperation: string; heure_recuperation: string }
  devis_pdf: string | null
  lien_photos: string | null
  photos_mdp: string | null
  template_statut: string
  template: TemplateEnvoye
}
export type Souhaits = Record<string, string>
export type Dossier = { reservation: Reservation; souhaits: { donnees: Souhaits; created_at: string } | null }

export const chargerDossier = () => api<Dossier>('espace', { action: 'dossier' })
export const enregistrerSouhaits = (donnees: Souhaits) => api('espace', { action: 'livraison', donnees })
export const demanderModification = (objet: string, message: string) => api('espace', { action: 'modification', objet, message })

export const euros = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0 })
export const TEL = '03 74 47 12 36'
export const TEL_LIEN = 'tel:+33374471236'
