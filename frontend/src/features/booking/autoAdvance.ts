/**
 * Réglages de l'avance automatique du tunnel de réservation (maquette validée le 28 décembre 2026).
 * Fichier à part : un fichier de composants qui exporte aussi des valeurs gêne le rechargement à chaud.
 */
/** Le temps de voir la carte s'allumer en or avec sa coche avant de passer à la suite */
export const ADVANCE_DELAY_MS = 300
/**
 * Toucher « fantôme » (revue QA du 28 décembre 2026) : un double toucher sur la prestation faisait avancer,
 * puis le 2e toucher tombait sur la carte de l'étape suivante, au même endroit (« Peu importe »), et la choisissait
 * à la place de la cliente. On ignore donc toute réponse arrivée moins de 350 ms après l'arrivée sur l'étape SUIVANTE.
 */
export const GHOST_TAP_MS = 350
export const isGhostTap = (stepOpenedAt: number, now: number) => now - stepOpenedAt < GHOST_TAP_MS
