/**
 * PARCOURS DE BOUT EN BOUT : hero encadré et pied de page (maquettes « Hero A et footer », validées le 31 décembre 2026).
 * Vérifié dans un vrai Chromium (ce que jsdom ne mesure pas) :
 * - hero : cadre de 1 152 px au plus, centré, avec de la marge ; photo de 440 px sur ordinateur, 4/3 sur téléphone ;
 *   rien ne sort du cadre (accueil et /boutique, qui réutilise AdCarousel) ; aucun défilement de côté (320 à 1440 px) ;
 * - pied de page : WhatsApp en nouvel onglet (annoncé), horaires résumés depuis l'API, liens Boutique / Salon ;
 * - téléphone : liens du pied de page d'au moins 44 px de haut ; un lien qui reçoit le focus au clavier n'est jamais
 *   caché sous la barre du bas.
 * Ne crée aucune donnée : base fraîche conseillée, mais pas obligatoire.
 * Utilisation : API Laravel + site lancés, puis
 *   node e2e/parcours-pied-de-page.cjs ./captures
 */
const { chromium } = require('playwright')
const SHOTS = process.argv[2] || '.'
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }

;(async () => {
  const browser = await chromium.launch()
  const errors = []

  // 1. Hero encadré, à toutes les largeurs, sur l'accueil et la boutique
  for (const w of [320, 390, 768, 1024, 1440]) {
    const mobile = w < 768
    const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' })
    const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(`${w} px : ${e.message}`))
    for (const path of ['/', '/boutique']) {
      await p.goto(BASE + path, { waitUntil: 'networkidle' })
      const r = await p.evaluate(() => {
        const frame = document.querySelector('section[aria-roledescription="carrousel"]')?.firstElementChild
        if (!frame) return null
        const fr = frame.getBoundingClientRect()
        const outside = [...frame.querySelectorAll('*')].filter((el) => {
          const b = el.getBoundingClientRect()
          return b.width > 0 && (b.left < fr.left - 0.5 || b.right > fr.right + 0.5 || b.bottom > fr.bottom + 0.5)
        }).length
        const img = frame.querySelector('[data-active="true"] img').getBoundingClientRect()
        return { sw: document.documentElement.scrollWidth, width: fr.width, left: fr.left, outside, imgW: img.width, imgH: img.height }
      })
      if (!r) { log(false, `${w} px ${path} : carrousel introuvable`); continue }
      log(r.sw === w, `${w} px ${path} : pas de défilement de côté (largeur de page ${r.sw} px)`)
      log(r.width <= 1152 && r.left >= 12, `${w} px ${path} : cadre de ${Math.round(r.width)} px (1 152 au plus), marge de ${Math.round(r.left)} px`)
      log(r.outside === 0, `${w} px ${path} : rien ne sort du cadre (${r.outside} élément(s) dehors)`)
      if (w >= 1024) log(Math.round(r.imgH) === 440, `${w} px ${path} : photo de 440 px de haut (obtenu ${Math.round(r.imgH)})`)
      else if (w < 640) log(Math.abs(r.imgW / r.imgH - 4 / 3) < 0.02, `${w} px ${path} : photo au format 4/3 (obtenu ${Math.round(r.imgW)} × ${Math.round(r.imgH)})`)
    }
    await ctx.close()
  }

  // 2. Pied de page au téléphone
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(BASE + '/', { waitUntil: 'networkidle' })
  const footer = p.getByRole('contentinfo')
  const band = footer.getByRole('region', { name: 'Une question avant de réserver ?' })
  const wa = band.getByRole('link', { name: 'Écrire sur WhatsApp (nouvel onglet)' })
  log(await wa.getAttribute('href') === 'https://wa.me/221776026200' && await wa.getAttribute('target') === '_blank', 'WhatsApp : wa.me/221776026200, nouvel onglet annoncé')
  // Résumé si les 7 jours sont identiques, sinon lien vers les horaires détaillés : les deux sont justes
  // (le parcours ne dépend pas des horaires de la base de démonstration, remarque du superviseur du 31/12/2026)
  const summary = await footer.getByText(/^Tous les jours, \d+ h/).first().isVisible().catch(() => false)
  const fallback = await footer.getByRole('link', { name: 'Voir les horaires du salon' }).isVisible().catch(() => false)
  log(summary !== fallback, `Horaires : ${summary ? 'résumés depuis l’API' : 'lien vers les horaires détaillés'} (un seul des deux)`)
  log(await footer.getByRole('navigation', { name: 'Salon' }).getByRole('link', { name: 'Carte de fidélité' }).getAttribute('href') === '/compte', 'Carte de fidélité -> /compte')
  await footer.scrollIntoViewIfNeeded()
  await p.waitForTimeout(300)
  await footer.screenshot({ path: `${SHOTS}/pied-de-page-390.png` })

  // Cibles tactiles : règle du projet, 44 px au moins
  const small = await footer.evaluate((f) => [...f.querySelectorAll('a, button')].map((a) => ({ t: a.textContent.trim(), h: Math.round(a.getBoundingClientRect().height) })).filter((x) => x.h < 44))
  log(small.length === 0, `Téléphone : liens du pied de page d’au moins 44 px de haut${small.length ? ` (${small.length} trop petits : ${small.map((x) => `${x.t} ${x.h} px`).join(', ')})` : ''}`)

  // Focus clavier : jamais caché sous la barre d'onglets du bas
  await footer.getByRole('link', { name: 'Réserver une prestation' }).focus()
  const hidden = []
  for (let i = 0; i < 25; i++) {
    const r = await p.evaluate(() => {
      const a = document.activeElement
      if (!a?.closest('footer')) return null
      const b = a.getBoundingClientRect()
      const bars = [...document.querySelectorAll('nav')].map((n) => n.closest('[class*="fixed"]') ?? n).filter((n) => getComputedStyle(n).position === 'fixed' && n.getBoundingClientRect().top > innerHeight / 2)
      const barTop = Math.min(innerHeight, ...bars.map((n) => n.getBoundingClientRect().top))
      return { t: a.textContent.trim(), bottom: b.bottom, barTop }
    })
    if (!r) break
    if (r.bottom > r.barTop + 0.5) hidden.push(r.t)
    await p.keyboard.press('Tab')
  }
  log(hidden.length === 0, `Clavier : aucun lien du pied de page caché sous la barre du bas${hidden.length ? ` (cachés : ${hidden.join(', ')})` : ''}`)

  log(errors.length === 0, `Aucune erreur JavaScript${errors.length ? ' : ' + errors.join(' | ') : ''}`)
  await browser.close()
  console.log(failures ? `\n${failures} échec(s)` : '\nParcours pied de page : tout est bon')
  process.exit(failures ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
