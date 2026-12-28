/**
 * PARCOURS : pastilles du menu de l'ERP et nombre dans le titre de l'onglet (maquette validée le 28 décembre 2026).
 * Revue QA du 28 décembre 2026. Préparation : base fraîche (migrate:fresh --seed), API sur 8000, Vite sur 5173.
 * Utilisation : node e2e/parcours-pastilles-erp.cjs ./captures
 *
 * Bug trouvé le 28 décembre 2026 : le « (N) » du titre disparaît quand la page affichée pose son <title> APRÈS
 * l'arrivée des compteurs (page chargée à la demande, titre qui attend les données : détail d'une commande).
 */
const { chromium } = require('playwright')
const SHOTS = process.argv[2] || '.'
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }

async function login(page) {
  await page.goto(BASE + '/connexion')
  await page.getByLabel('E-mail ou téléphone').fill('admin@dabohair.test')
  await page.getByLabel('Mot de passe', { exact: true }).fill('admin-dabo-2026')
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL(/\/admin/)
}
// Les compteurs vus par la page elle-même (fetch du navigateur : même session que l'application)
const counters = (page) => page.evaluate(async () => (await (await fetch('/api/v1/admin/counters', { headers: { Accept: 'application/json' } })).json()).data)

;(async () => {
  const browser = await chromium.launch()

  // 1. Ordinateur : le nombre reste dans le titre sur CHAQUE page ouverte depuis le menu
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await login(page)
  await page.getByRole('navigation', { name: 'Menu ERP' }).getByRole('link', { name: /^Commandes,/ }).waitFor()
  const c = await counters(page)
  const total = c.orders_to_process + c.bookings_to_confirm
  const menu = page.getByRole('navigation', { name: 'Menu ERP' })
  for (const name of ['Commandes', 'Tableau de bord', 'Planning', 'Produits et stock', 'Tableau de bord']) {
    await menu.getByRole('link', { name: new RegExp(`^${name}(,|$)`) }).click()
    await page.getByRole('heading', { level: 1 }).first().waitFor()
    await page.waitForTimeout(1500)
    const t = await page.title()
    log(t.startsWith(`(${total}) `), `onglet après « ${name} » : « ${t} »`)
  }
  await menu.getByRole('link', { name: /^Commandes,/ }).click()
  await page.locator('a[href^="/admin/commandes/CMD"]').first().click()
  await page.waitForTimeout(2500)
  log((await page.title()).startsWith(`(${total}) `), `onglet sur le détail d'une commande : « ${await page.title()} »`)

  // 2. Déconnexion : plus de nombre dans le titre
  await page.getByRole('button', { name: 'Se déconnecter' }).first().click()
  await page.waitForURL(BASE + '/')
  await page.waitForTimeout(1000)
  log(!/^\(/.test(await page.title()), `après déconnexion : « ${await page.title()} »`)
  log(errors.length === 0, `aucune erreur JavaScript ${errors.join(' | ')}`)
  await ctx.close()

  // 3. Téléphone 390 px : la pastille du bouton Menu (même « 99+ ») reste dans l'écran, aucun défilement horizontal
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const m = await mctx.newPage()
  await login(m)
  await m.route('**/api/v1/admin/counters', (r) => r.fulfill({ json: { data: { orders_to_process: 123, bookings_to_confirm: 7 } } }))
  await m.goto(BASE + '/admin')
  const badge = m.getByTestId('pastille-menu')
  await badge.waitFor()
  const box = await badge.boundingBox()
  log(await badge.innerText() === '99+' && box.x >= 0 && box.x + box.width <= 390 && box.y >= 0, `pastille « 99+ » dans l'écran ${JSON.stringify(box)}`)
  log(await m.getByRole('button', { name: /^Menu/ }).getAttribute('aria-label') === 'Menu, 130 éléments à traiter', 'bouton Menu lu « Menu, 130 éléments à traiter »')
  log(await m.evaluate(() => document.documentElement.scrollWidth) === 390, 'téléphone : aucun défilement horizontal')
  await m.screenshot({ path: `${SHOTS}/pastilles-erp-telephone-99.png` })
  await mctx.close()

  await browser.close()
  console.log(failures ? `\n${failures} échec(s)` : '\nTout est vert')
  process.exit(failures ? 1 : 0)
})()
