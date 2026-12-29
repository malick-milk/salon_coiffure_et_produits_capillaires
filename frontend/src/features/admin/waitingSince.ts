/** Depuis combien de temps une commande attend d'être traitée (vue « À traiter » des commandes) */
/** « depuis 20 min », « depuis 3 h », « depuis 2 j » */
export function waitingSince(iso: string, now: Date = new Date()): string {
  // L'API envoie l'heure de Dakar SANS fuseau (« 2026-12-29T09:00:00 ») ; Dakar = UTC toute l'année.
  // Sans le « Z », un téléphone réglé à l'heure de Paris la lirait comme une heure locale : décalage d'une heure.
  const at = /[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(at).getTime()) / 60_000))
  if (minutes < 60) return `depuis ${Math.max(1, minutes)} min`
  if (minutes < 24 * 60) return `depuis ${Math.floor(minutes / 60)} h`
  return `depuis ${Math.floor(minutes / (24 * 60))} j`
}

/** Le serveur coupe la liste à 200 : on le dit plutôt que d'afficher 200 quand l'onglet en annonce 205 */
export function confirmSubtitle(shown: number, total: number | undefined): string {
  const count = total !== undefined && total > shown ? `${shown} premiers rendez-vous sur ${total}` : `${shown} rendez-vous`
  return `${count} à confirmer · le site promet une réponse sous 2 h`
}
