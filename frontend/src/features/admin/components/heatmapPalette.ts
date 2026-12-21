/**
 * Palette de DONNÉES de la carte de chaleur « Affluence » (fichier à part : un fichier .tsx
 * qui exporte autre chose que des composants casse le rechargement à chaud de Vite).
 */

/** Rampe séquentielle bleue (une seule teinte, du clair au foncé) */
export const BLUE_RAMP = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b']

/** À partir de ce palier, le texte passe en blanc (contraste >= 4,5:1 vérifié par erpColors.test.ts) */
export const HEAT_WHITE_FROM = 4
