/**
 * Garde-fou du FOCUS CLAVIER dans les zones claires de l'ERP (revue QA du 21 décembre 2026).
 *
 * `.erp-light :focus-visible` (index.css) colore le contour en or foncé, mais il ne touche que
 * l'élément qui a le focus. Quand ce dernier est caché (`sr-only` : bouton radio, case à cocher,
 * champ fichier dans une étiquette stylée), c'est l'ÉTIQUETTE qui doit montrer le focus :
 * - avec `has-[:focus-visible]:ring-…`, sinon le focus est invisible ;
 * - en or FONCÉ (`ring-gold-text`) : l'or vif `ring-gold` ne fait que 2,1:1 sur blanc
 *   et 1,97:1 sur l'ivoire (WCAG 1.4.11 demande 3:1).
 */
import { describe, expect, it } from 'vitest'

const sources = import.meta.glob(['./**/*.tsx', '!./**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const lineOf = (code: string, index: number) => code.slice(0, index).split('\n').length

describe('focus clavier visible dans l’ERP (zones claires)', () => {
  it('lit bien les fichiers de l’ERP', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20)
  })

  it('aucun anneau de focus en or vif (ring-gold) : utiliser ring-gold-text', () => {
    const offenders: string[] = []
    for (const [file, code] of Object.entries(sources)) {
      for (const m of code.matchAll(/ring-gold(?![-\w])/g)) offenders.push(`${file}:${lineOf(code, m.index)}`)
    }
    expect(offenders).toEqual([])
  })

  it('chaque champ caché (sr-only) dans une étiquette rend le focus visible sur l’étiquette', () => {
    const offenders: string[] = []
    for (const [file, code] of Object.entries(sources)) {
      // `[\s\S]*?\/>` et non `[^>]*` : les fonctions fléchées (`=>`) contiennent un « > »
      for (const m of code.matchAll(/<input\b[\s\S]*?\/>/g)) {
        if (!/className="[^"]*\bsr-only\b/.test(m[0])) continue
        const before = code.slice(0, m.index)
        const labelStart = before.lastIndexOf('<label')
        const labelEnd = before.lastIndexOf('</label>')
        if (labelStart === -1 || labelEnd > labelStart) {
          // Champ caché HORS étiquette (ouvert par un bouton) : il ne doit pas recevoir le focus pour rien
          if (!/tabIndex=\{-1\}/.test(m[0])) offenders.push(`${file}:${lineOf(code, m.index)} (hors étiquette, sans tabIndex={-1})`)
          continue
        }
        if (!before.slice(labelStart).includes('has-[:focus-visible]:')) offenders.push(`${file}:${lineOf(code, m.index)}`)
      }
    }
    expect(offenders).toEqual([])
  })
})
