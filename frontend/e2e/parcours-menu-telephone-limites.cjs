/**
 * PARCOURS DE BOUT EN BOUT (QA, 21 décembre 2026) : cas limites du menu de l'ERP au téléphone.
 * Complète parcours-menu-telephone.cjs sur ce qu'il ne joue pas :
 * - bouton « retour » du navigateur panneau ouvert (autre page, puis même page avec un autre filtre) ;
 * - double toucher sur « Menu » (le 2e toucher tombe sur le fond sombre) ;
 * - déconnexion depuis le panneau : une seule requête, rien ne reste bloqué, arrivée sur l'accueil ;
 * Utilisation : API Laravel + site lancés (base fraîche), puis
 *   node e2e/parcours-menu-telephone-limites.cjs ./captures
 */
const { chromium } = require('playwright')
const SHOTS = process.argv[2] || '.'
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
const state = (p) => p.evaluate(() => ({
  open: document.getElementById('menu-erp-telephone')?.open ?? null,
  overflow: document.documentElement.style.overflow,
  path: location.pathname + location.search,
}))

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
  const btn = p.getByRole('button', { name: /^Menu(,|$)/ }) // « Menu, 6 éléments à traiter » quand il y a du travail (28 décembre 2026)
  const panel = p.getByRole('dialog', { name: 'Menu' })

  // 1. « Retour » vers une autre page, panneau ouvert
  await btn.tap(); await panel.waitFor()
  await panel.getByRole('link', { name: 'Commandes' }).tap()
  await p.getByRole('heading', { level: 1, name: 'Commandes' }).waitFor()
  await btn.tap(); await panel.waitFor()
  await p.goBack()
  await p.getByRole('heading', { level: 1, name: 'Tableau de bord' }).waitFor()
  await p.waitForTimeout(300)
  let s = await state(p)
  log(s.open === false && s.overflow === '', `« Retour » vers une autre page : panneau fermé, page qui défile (${JSON.stringify(s)})`)

  // 2. « Retour » après un filtre (même page, autre ?status=) : l'adresse change, pas le chemin
  await p.goto(BASE + '/admin/commandes')
  await p.getByRole('heading', { level: 1, name: 'Commandes' }).waitFor()
  await p.getByLabel('Statut').selectOption({ index: 1 })
  await p.waitForURL((u) => u.search.includes('status='))
  // L'adresse change avant que React ait fini d'afficher la nouvelle entrée d'historique. Toucher « Menu » à
  // cet instant ouvrirait le panneau, que l'arrivée de cette entrée refermerait aussitôt (fermeture sur
  // location.key) : un geste à quelques millisecondes, impossible pour une personne. On laisse la page se poser.
  await p.waitForLoadState('networkidle')
  await p.waitForTimeout(300)
  await btn.tap(); await panel.waitFor()
  await p.goBack()
  await p.waitForURL((u) => !u.search.includes('status='))
  await p.waitForTimeout(300)
  s = await state(p)
  log(s.open === false && s.overflow === '', `« Retour » après un filtre de Commandes : panneau fermé (${JSON.stringify(s)})`)
  await p.screenshot({ path: `${SHOTS}/140-menu-retour-apres-filtre.png` })
  if (s.open) { await p.keyboard.press('Escape'); await panel.waitFor({ state: 'hidden' }) }

  // 3. Double toucher sur « Menu » : le panneau doit rester ouvert
  const b = await btn.boundingBox()
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  await p.waitForTimeout(150)
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  await p.waitForTimeout(400)
  s = await state(p)
  log(s.open === true, `Double toucher sur « Menu » : le panneau reste ouvert (${JSON.stringify(s)})`)
  if (!s.open) { await btn.tap(); await panel.waitFor() }

  // 4. Déconnexion depuis le panneau, double toucher
  //    (on arrive sur l'accueil : la bannière du carrousel qui attend son tour est inerte EXPRÈS, elle ne compte pas)
  let logouts = 0
  p.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/auth/logout')) logouts++ })
  const lo = await panel.getByRole('button', { name: 'Se déconnecter' }).boundingBox()
  await p.touchscreen.tap(lo.x + 30, lo.y + lo.height / 2)
  await p.touchscreen.tap(lo.x + 30, lo.y + lo.height / 2).catch(() => {})
  await p.waitForTimeout(2000)
  s = await state(p)
  log(s.overflow === '' && await p.evaluate(() => document.querySelectorAll('[inert]:not([aria-roledescription="publicité"])').length === 0), 'Déconnexion depuis le panneau : la page n’est ni bloquée ni inerte')
  log(logouts === 1, `Déconnexion : une seule requête envoyée malgré le double toucher (${logouts})`)
  log(s.path === '/', `Déconnexion : arrivée sur l’accueil, comme prévu par useLogout(() => navigate('/')) (obtenu : ${s.path})`)
  await p.screenshot({ path: `${SHOTS}/141-menu-apres-deconnexion.png` })

  log(errors.length === 0, `Aucune erreur JavaScript${errors.length ? ' : ' + errors.join(' | ') : ''}`)
  await browser.close()
  console.log(failures ? `\n${failures} échec(s)` : '\nParcours menu téléphone (cas limites) : tout est bon')
  process.exit(failures ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
