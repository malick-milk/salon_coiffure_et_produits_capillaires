/**
 * Garde-fou des couleurs de l'ERP (direction A « ivoire et or », 21 décembre 2026).
 *
 * Pourquoi un test pour des couleurs ? Parce qu'une couleur écrite en dur
 * (`bg-[#f4f4f5]`, `'#a1a1aa'`) échappe à la palette : on ne peut plus la changer
 * en un seul endroit, et personne ne vérifie son contraste. Ce test lit le code
 * source de l'ERP et échoue dès qu'une couleur hexadécimale réapparaît, et dès
 * qu'une classe `erp-…`, `ok-…`, `bad-…`, `warn-…` désigne un jeton qui n'existe pas
 * dans `index.css` (Tailwind ignorerait la classe sans rien dire).
 */
/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { BLUE_RAMP, HEAT_WHITE_FROM } from './components/heatmapPalette'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Vitest est configuré avec `css: false` : un import `?raw` du CSS reviendrait vide,
// on lit donc le fichier sur le disque (Vitest tourne depuis le dossier frontend).
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

const erpFiles = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const button = import.meta.glob('../../components/ui/button.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
// Dans button.tsx, seules les variantes `erp…` appartiennent à l'ERP (les autres servent la boutique)
const erpButtonLines = Object.values(button)[0]?.split('\n').filter((l) => /^\s*erp\w+:/.test(l)).join('\n') ?? ''
const sources: Record<string, string> = { ...erpFiles, 'components/ui/button.tsx (variantes erp)': erpButtonLines }

/** Seules exceptions : les palettes de DONNÉES des graphiques (une série = une teinte). */
const DATA_PALETTE_LINE = /^(export )?const (SERIES|BLUE_RAMP) = /

/** Contraste WCAG entre deux couleurs hexadécimales (#rrggbb) */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

/** Familles de jetons du projet : toute classe qui commence par l'une d'elles doit exister dans index.css */
const FAMILIES = ['erp', 'ok', 'bad', 'warn', 'info', 'gold', 'ink', 'mist', 'muted', 'ivory', 'badge']
const PREFIXES = 'bg|text|border|outline|ring|ring-offset|fill|stroke|divide|placeholder|from|via|to|accent|decoration|caret|shadow'
/** Palette par défaut de Tailwind : elle contourne la palette ERP (`bg-zinc-100`, `text-red-700`…) */
const TAILWIND_DEFAULT = /\b(?:[a-z]+:)*(?:bg|text|border|ring|outline|fill|stroke|from|to|via|divide|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/

describe('couleurs de l’ERP', () => {
  it('lit bien les fichiers de l’ERP (sinon le test ne prouverait rien)', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20)
    expect(erpButtonLines).toContain('erpPrimary')
  })

  it('aucune couleur hexadécimale écrite en dur hors des palettes de données', () => {
    const offenders: string[] = []
    for (const [file, code] of Object.entries(sources)) {
      code.split('\n').forEach((line, i) => {
        if (DATA_PALETTE_LINE.test(line.trim())) return
        // `[#abc]` dans une classe Tailwind, `'#abc'` / `"#abc"` dans une chaîne, rgb()/hsl(),
        // ou une couleur de la palette par défaut de Tailwind.
        if (/\[#[0-9a-f]{3,8}\]|['"`]#[0-9a-f]{3,8}['"`]|\b(?:rgba?|hsla?)\(/i.test(line) || TAILWIND_DEFAULT.test(line)) offenders.push(`${file}:${i + 1}  ${line.trim()}`)
      })
    }
    expect(offenders).toEqual([])
  })

  it('chaque classe d’une famille de jetons (erp, ok, gold, ink…) correspond à un jeton défini dans index.css', () => {
    const defined = new Set([...css.matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]))
    const missing = new Set<string>()
    for (const code of Object.values(sources)) {
      for (const m of code.matchAll(new RegExp(`(?<![\\w-])(?:${PREFIXES})-((?:${FAMILIES.join('|')})(?:-[a-z]+)*)(?![\\w-])`, 'g'))) {
        if (m[1] && !defined.has(m[1])) missing.add(m[1])
      }
      for (const m of code.matchAll(/var\(--color-([a-z0-9-]+)\)/g)) {
        if (m[1] && !defined.has(m[1])) missing.add(m[1])
      }
    }
    expect([...missing]).toEqual([])
  })

  it('le contour de focus est lisible sur le fond ivoire (zone erp-light)', () => {
    expect(css).toMatch(/\.erp-light :focus-visible\s*\{[^}]*outline-gold-text/)
  })

  it('l’ERP n’utilise pas les variantes de bouton de la boutique (dark, subtle)', () => {
    const offenders: string[] = []
    for (const [file, code] of Object.entries(erpFiles)) {
      code.split('\n').forEach((line, i) => {
        if (/variant=["'{]+(dark|subtle)\b/.test(line)) offenders.push(`${file}:${i + 1}`)
      })
    }
    expect(offenders).toEqual([])
  })

  it('chaque case de la heatmap garde un texte lisible (>= 4,5:1)', () => {
    const ink = css.match(/--color-ink:\s*(#[0-9a-f]{6})/i)?.[1] ?? ''
    expect(ink).not.toBe('')
    BLUE_RAMP.forEach((bg, s) => {
      const text = s >= HEAT_WHITE_FROM ? '#ffffff' : ink
      expect(contrast(text, bg), `palier ${s} (${bg})`).toBeGreaterThanOrEqual(4.5)
    })
  })
})
