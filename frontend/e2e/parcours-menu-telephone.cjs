/**
 * PARCOURS DE BOUT EN BOUT : menu de l'ERP au téléphone (maquette « A · menu replié », validée le 21 décembre 2026).
 * Ce que le navigateur simulé de Vitest ne sait pas faire, vérifié ici dans un vrai Chromium :
 * - barre compacte (60 px) ; bouton « Menu » qui annonce son état (aria-expanded) ;
 * - <dialog> modal : focus dans le panneau, jamais sur la page derrière ; Échap ferme ; focus rendu à « Menu » ;
 * - page derrière inerte et sans défilement ; fermeture par « Fermer », par le fond sombre, par une rubrique ;
 * - aucun débordement de côté ; cibles d'au moins 44 px ; passage en écran large = panneau fermé, menu latéral.
 * Utilisation : API Laravel + site lancés (base fraîche), puis
 *   node e2e/parcours-menu-telephone.cjs ./captures
 */
const { chromium } = require('playwright')
const SHOTS = process.argv[2] || '.'
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
const overflow = (p) => p.evaluate(() => document.documentElement.style.overflow)
// Le <dialog> se ferme aussitôt ; React rend le défilement juste après : on attend (2 s au plus) au lieu de lire trop tôt
const scrollsAgain = (p) => p.waitForFunction(() => document.documentElement.style.overflow === '', null, { timeout: 2000 }).then(() => true, () => false)

async function login(page, email, pw) {
  await page.goto(BASE + '/connexion')
  await page.getByLabel('E-mail ou téléphone').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(pw)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/connexion'))
}

;(async () => {
  const browser = await chromium.launch()
  const errors = []
  const p = await (await browser.newContext(PHONE)).newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  await login(p, 'admin@dabohair.test', 'admin-dabo-2026')
  await p.goto(BASE + '/admin')
  await p.getByRole('heading', { level: 1, name: 'Tableau de bord' }).waitFor()

  // Fermé
  const btn = p.getByRole('button', { name: /^Menu(,|$)/ }) // « Menu, 6 éléments à traiter » quand il y a du travail (28 décembre 2026)
  const bar = await btn.locator('xpath=..').boundingBox() // la barre noire = le parent du bouton « Menu »
  log(bar.height <= 60, `Barre compacte : ${Math.round(bar.height)} px (avant : environ 270 px de menu)`)
  log(await p.getByRole('navigation', { name: 'Menu ERP' }).count() === 0, 'Panneau fermé : aucun repère « Menu ERP » en double')
  log(await btn.getAttribute('aria-expanded') === 'false', '« Menu » annonce « replié » (aria-expanded=false)')
  await p.screenshot({ path: `${SHOTS}/130-menu-telephone-ferme.png` })

  // Ouvert au clavier
  await btn.focus()
  await p.keyboard.press('Enter')
  const panel = p.getByRole('dialog', { name: 'Menu' })
  await panel.waitFor()
  const nav = panel.getByRole('navigation', { name: 'Menu ERP' })
  log(await btn.getAttribute('aria-expanded') === 'true', '« Menu » annonce « déplié » (aria-expanded=true)')
  log(await nav.getByRole('link', { name: 'Journal d’audit' }).count() === 1, 'Toutes les rubriques sont dans le panneau, groupées')
  log(await overflow(p) === 'hidden', 'La page derrière ne défile plus')
  const small = await nav.locator('a, button').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim()))
  log(small.length === 0, `Cibles d’au moins 44 px${small.length ? ' : ' + small.join(', ') : ''}`)
  await p.screenshot({ path: `${SHOTS}/131-menu-telephone-ouvert.png` })

  // Focus : jamais derrière. Après le dernier lien, la norme le fait passer par la barre du navigateur (BODY)
  // puis le ramène dans le panneau.
  let leaked = null; let sawBody = false; let cameBack = false
  for (let i = 0; i < 45 && !leaked; i++) {
    await p.keyboard.press('Tab')
    const w = await p.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? 'body' : a.closest('dialog') ? 'in' : `${a.tagName} ${(a.textContent || '').slice(0, 30)}` })
    if (w === 'body') sawBody = true
    else if (w === 'in') { if (sawBody) cameBack = true }
    else leaked = w
  }
  log(!leaked, `Tabulation : aucun élément de la page derrière ne reçoit le focus${leaked ? ' (' + leaked + ')' : ''}`)
  log(cameBack, 'Tabulation : après le dernier lien, le focus revient dans le panneau')
  // Inerte : même un focus() forcé par script n'atteint pas un lien de la page derrière
  const behind = await p.evaluate(() => { const el = document.querySelector('main a, main button'); if (!el) return 'aucun'; el.focus(); return document.activeElement === el ? 'focus pris' : 'refusé' })
  log(behind === 'refusé', `Page derrière inerte (focus forcé sur un lien : ${behind})`)

  await p.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  log(await p.evaluate(() => document.activeElement?.getAttribute('aria-controls')) === 'menu-erp-telephone', 'Échap ferme et rend le focus à « Menu »')
  log(await scrollsAgain(p), 'Échap : la page défile de nouveau')

  // Fermetures au doigt
  await btn.tap(); await panel.waitFor()
  await panel.getByRole('button', { name: 'Fermer' }).tap()
  await panel.waitFor({ state: 'hidden' })
  log(true, '« Fermer » ferme le panneau')
  await btn.tap(); await panel.waitFor()
  await p.waitForTimeout(600) // le fond ignore les touchers des 500 premières ms (double toucher sur « Menu »)
  await p.mouse.click(375, 420) // à droite du panneau (316 px) : le fond sombre
  await panel.waitFor({ state: 'hidden' })
  log(true, 'Toucher le fond sombre ferme le panneau')
  await btn.tap(); await panel.waitFor()
  await nav.getByRole('link', { name: 'Commandes' }).tap()
  await p.getByRole('heading', { level: 1, name: 'Commandes' }).waitFor()
  log(!(await panel.isVisible()), 'Une rubrique ouvre sa page et ferme le panneau')
  await btn.tap(); await panel.waitFor()
  log(await nav.getByRole('link', { name: 'Commandes' }).getAttribute('aria-current') === 'page', 'La rubrique de la page courante est signalée (aria-current)')
  await nav.getByRole('link', { name: 'Commandes' }).tap()
  await panel.waitFor({ state: 'hidden' })
  log(true, 'Toucher la rubrique DÉJÀ ouverte ferme aussi le panneau')
  const width = await p.evaluate(() => document.documentElement.scrollWidth)
  log(width <= 390, `Aucun débordement de côté (${width} px)`)

  // Passage en écran large, panneau ouvert
  await btn.tap(); await panel.waitFor()
  await p.setViewportSize({ width: 1280, height: 900 })
  await panel.waitFor({ state: 'hidden' })
  log(await p.getByRole('navigation', { name: 'Menu ERP' }).isVisible(), 'Écran large : panneau refermé, menu latéral affiché')
  log(await scrollsAgain(p), 'Écran large : la page défile')
  log(await btn.isHidden(), 'Écran large : pas de bouton « Menu »')

  log(errors.length === 0, `Aucune erreur JavaScript${errors.length ? ' : ' + errors.join(' | ') : ''}`)
  await browser.close()
  console.log(failures ? `\n${failures} échec(s)` : '\nParcours menu téléphone : tout est bon')
  process.exit(failures ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
