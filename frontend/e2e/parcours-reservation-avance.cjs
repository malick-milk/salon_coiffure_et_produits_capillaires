/**
 * PARCOURS : avance automatique du tunnel de réservation (maquette validée le 28 décembre 2026), contre la vraie API.
 * Revue QA du 28 décembre 2026. Préparation : base fraîche (migrate:fresh --seed), API sur 8000, Vite sur 5173.
 * Utilisation : node e2e/parcours-reservation-avance.cjs ./captures
 *
 * Vérifie : pas de « Continuer » aux étapes 1 à 3, aucun saut d'étape (double toucher, Retour pendant le délai,
 * heure puis autre jour), focus sur le titre, lien ?prestation= → étape 2, « Envoyer la demande » à l'étape 4,
 * pas de défilement horizontal à 390 px. Le cas « moins de mouvements » (délai 0) : un double toucher
 * ne doit pas répondre à la question suivante à la place de la cliente.
 */
const { chromium } = require('playwright')
const SHOTS = process.argv[2] || '.'
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }

// Deux jours ouverts qui se suivent DANS LE MÊME MOIS : le calendrier n'affiche qu'un mois à la fois.
// Le 30 décembre, « après-demain » était le 1er janvier : absent de la grille de décembre (et jour férié).
// Calculés depuis la date du jour, jamais écrits en dur ; nextMonth = il faut d'abord cliquer « Mois suivant ».
const HOLIDAYS = ['01-01', '04-04', '05-01', '08-15', '11-01', '12-25'] // fêtes fixes : le salon peut fermer
function nextOpenDays() {
  const iso = (x) => x.toISOString().slice(0, 10)
  const d = new Date(`${iso(new Date())}T12:00:00Z`)
  const thisMonth = d.getUTCMonth()
  const open = []
  while (true) {
    d.setUTCDate(d.getUTCDate() + 1)
    if (d.getUTCDay() === 0 || HOLIDAYS.includes(iso(d).slice(5))) continue
    if (open.length && open[0].getUTCMonth() !== d.getUTCMonth()) open.length = 0 // à cheval sur deux mois : on recommence
    open.push(new Date(d))
    if (open.length === 2) break
  }
  const label = (x) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(x)
  return { days: open.map(label), nextMonth: open[0].getUTCMonth() !== thisMonth }
}

async function tunnel(browser, name, options) {
  const ctx = await browser.newContext(options)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const W = options.viewport.width
  const title = async () => (await page.locator('#step-title').innerText()).replace(/\s+/g, ' ')
  const choices = page.locator('section[aria-labelledby="step-title"] button[aria-pressed]:not([disabled])')
  const width = () => page.evaluate(() => document.documentElement.scrollWidth)
  const { days: [day1, day2], nextMonth } = nextOpenDays()

  await page.goto(BASE + '/reserver')
  await choices.first().waitFor()
  log(await page.getByRole('button', { name: 'Continuer' }).count() === 0, `${name} : aucun bouton « Continuer » à l'étape 1`)
  log(await width() === W, `${name} : étape 1 sans défilement horizontal (${await width()} px)`)

  await choices.nth(0).click()
  await page.waitForTimeout(80)
  await choices.nth(1).click()
  await page.waitForTimeout(700)
  log(/^Étape 2 sur 4/.test(await title()), `${name} : deux prestations touchées vite → étape 2, pas 3 (${await title()})`)
  log(await page.evaluate(() => document.activeElement?.id) === 'step-title', `${name} : le focus est sur le titre de l'étape`)
  await page.screenshot({ path: `${SHOTS}/reservation-avance-${name}-etape2.png` })

  await choices.first().click()
  await page.waitForTimeout(60)
  await page.getByRole('button', { name: 'Retour', exact: true }).click()
  await page.waitForTimeout(700)
  log(/^Étape 1 sur 4/.test(await title()), `${name} : « Retour » pendant le délai annule l'avance (${await title()})`)

  await page.locator('section[aria-labelledby="step-title"] button[aria-pressed="true"]').click()
  await page.waitForTimeout(700)
  log(/^Étape 2 sur 4/.test(await title()), `${name} : retoucher la prestation déjà choisie avance`)
  await choices.first().dblclick()
  await page.waitForTimeout(700)
  log(/^Étape 3 sur 4/.test(await title()), `${name} : double-clic sur une coiffeuse → étape 3 (${await title()})`)

  if (nextMonth) await page.getByRole('button', { name: 'Mois suivant' }).click()
  await page.getByRole('button', { name: day1, exact: true }).click()
  const slots = page.locator('button[aria-pressed]:not([disabled])').filter({ hasText: /^\d{2}:\d{2}$/ })
  await slots.first().waitFor()
  await slots.first().click()
  await page.waitForTimeout(50)
  await page.getByRole('button', { name: day2, exact: true }).click()
  await page.waitForTimeout(700)
  log(/^Étape 3 sur 4/.test(await title()), `${name} : heure puis autre jour pendant le délai → reste à l'étape 3`)

  await slots.first().waitFor()
  await slots.first().dblclick()
  await page.waitForTimeout(700)
  log(/^Étape 4 sur 4/.test(await title()), `${name} : double-clic sur une heure → étape 4 (${await title()})`)
  log(await page.getByRole('button', { name: 'Envoyer la demande' }).count() === 1, `${name} : l'étape 4 garde « Envoyer la demande »`)
  log(await width() === W, `${name} : étape 4 sans défilement horizontal`)

  await page.goto(BASE + '/reserver?prestation=resserrage-micro-twist')
  await page.locator('#step-title').filter({ hasText: /Étape 2 sur 4/ }).waitFor({ timeout: 10_000 }).catch(() => {})
  log(/^Étape 2 sur 4/.test(await title()), `${name} : lien ?prestation= → directement l'étape 2`)
  log(errors.length === 0, `${name} : aucune erreur JavaScript ${errors.join(' | ')}`)
  await ctx.close()
}

;(async () => {
  const browser = await chromium.launch()
  await tunnel(browser, 'telephone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await tunnel(browser, 'ordinateur', { viewport: { width: 1440, height: 900 } })

  // « Moins de mouvements » : délai 0. Un double toucher (80 ms) sur une prestation ne doit pas choisir la coiffeuse.
  // Bug trouvé le 28 décembre 2026 : le 2e toucher tombe sur la carte « Peu importe » de l'étape 2 → étape 3 sans le vouloir.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(BASE + '/reserver')
  const first = page.locator('section[aria-labelledby="step-title"] button[aria-pressed]').first()
  await first.waitFor()
  const box = await first.boundingBox()
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(80)
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(700)
  const t = (await page.locator('#step-title').innerText()).replace(/\s+/g, ' ')
  log(/^Étape 2 sur 4/.test(t), `moins de mouvements : double toucher sur une prestation → étape 2, coiffeuse pas choisie à la place de la cliente (${t})`)
  await page.screenshot({ path: `${SHOTS}/reservation-avance-moins-de-mouvements.png` })
  await ctx.close()

  await browser.close()
  console.log(failures ? `\n${failures} échec(s)` : '\nTout est vert')
  process.exit(failures ? 1 : 0)
})()
