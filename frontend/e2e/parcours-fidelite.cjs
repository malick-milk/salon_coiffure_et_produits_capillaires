/**
 * PARCOURS : carte de fidélité (docs/16_FIDELITE.md, maquettes validées le 31 décembre 2026). Demandé par la QA du 31/12.
 * Préparation : base fraîche (migrate:fresh --seed), API sur 8000, Vite sur 5173.
 * Utilisation : node e2e/parcours-fidelite.cjs ./captures
 *
 * 1. La propriétaire ajoute 3 tampons à Mariama depuis la liste Clients (motif obligatoire) : « Offert à utiliser ».
 * 2. Mariama voit « Votre prochain resserrage est offert » dans son compte (ordinateur et téléphone, sans débordement),
 *    et la réservation d'un resserrage annonce « Offert, appliqué au salon », sans total à 0 F.
 * L'application de l'offert au planning et les droits (caisse, analyste) sont couverts par les tests
 * (admin/pages/Fidelite.test.tsx, LoyaltyCardTest.php, LoyaltyCardEdgeCasesTest.php) : la base de démo n'a pas de compte caisse.
 */
const { chromium, devices } = require('playwright')
const SHOTS = process.argv[2] || '.'
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }

async function login(page, email, password, after) {
  await page.goto(BASE + '/connexion')
  await page.getByLabel('E-mail ou téléphone').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL(after)
}

;(async () => {
  const browser = await chromium.launch()
  const errors = []

  // 1. Propriétaire : trois corrections « Ajouter 1 tampon »
  const actx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const admin = await actx.newPage()
  admin.on('pageerror', (e) => errors.push(e.message))
  await login(admin, 'admin@dabohair.test', 'admin-dabo-2026', /\/admin/)
  await admin.goto(BASE + '/admin/clients?search=Mariama')
  const corriger = admin.getByRole('button', { name: 'Corriger la carte de Mariama Sow' })
  await corriger.waitFor()
  log(await admin.getByRole('columnheader', { name: 'Fidélité' }).isVisible(), 'colonne « Fidélité » dans la liste Clients')
  for (let i = 1; i <= 3; i++) {
    await corriger.click()
    const panel = admin.getByRole('region', { name: 'Corriger la carte de fidélité de Mariama Sow' })
    const save = panel.getByRole('button', { name: 'Enregistrer la correction' })
    if (i === 1) log(await save.isDisabled(), 'motif obligatoire : bouton désactivé sans motif')
    await panel.getByLabel('Motif (obligatoire)').fill(`Resserrage n° ${i} fait avant l’ouverture du site`)
    await save.click()
    await panel.waitFor({ state: 'detached' })
  }
  await admin.getByText('Offert à utiliser').waitFor()
  log(true, 'après 3 tampons : « Offert à utiliser »')
  await admin.screenshot({ path: `${SHOTS}/fidelite-clients.png` })
  // Échap ferme le panneau et rend le focus au lien
  await corriger.click()
  await admin.keyboard.press('Escape')
  await admin.waitForTimeout(300)
  log(await corriger.evaluate((el) => el === document.activeElement), 'Échap : panneau fermé, focus rendu à « Corriger »')
  await actx.close()

  // 2. Cliente : carte pleine (ordinateur puis téléphone) et récapitulatif de réservation
  for (const [name, opts] of [['ordinateur', { viewport: { width: 1280, height: 900 } }], ['téléphone', devices['iPhone 13']]]) {
    const ctx = await browser.newContext(opts)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    await login(page, 'mariama@client.test', 'demo-dabo-2026', /\/(compte|$)/)
    await page.goto(BASE + '/compte')
    const card = page.locator('section[aria-labelledby="carte-fidelite"]')
    await card.getByRole('heading', { name: 'Votre prochain resserrage est offert' }).waitFor()
    log(true, `${name} : « Votre prochain resserrage est offert »`)
    log(await card.getByRole('list', { name: '3 tampons sur 3' }).isVisible(), `${name} : 3 tampons sur 3`)
    await card.getByRole('button', { name: 'Voir mes tampons' }).click()
    log((await card.getByText('Tampon ajouté par le salon').count()) === 3, `${name} : historique de 3 tampons`)
    log(!(await card.innerText()).includes('fait avant l’ouverture'), `${name} : le motif interne n’est pas montré à la cliente`)
    const box = await card.boundingBox()
    log(box.x + box.width <= page.viewportSize().width, `${name} : la carte tient dans l’écran`)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    log(!wide, `${name} : aucun défilement horizontal`)
    await card.screenshot({ path: `${SHOTS}/fidelite-compte-${name === 'téléphone' ? 'telephone' : 'ordinateur'}.png` })
    if (name === 'ordinateur') {
      await page.goto(BASE + '/reserver?prestation=resserrage-twist')
      const recap = page.getByRole('complementary', { name: 'Récapitulatif' })
      await recap.getByText('Offert, appliqué au salon').waitFor()
      log(true, 'réservation : « Offert, appliqué au salon »')
      log(!(await recap.getByText('Total', { exact: true }).count()), 'réservation : pas de total à 0 F promis en ligne')
    }
    await ctx.close()
  }

  log(errors.length === 0, `aucune erreur JavaScript ${errors.join(' | ')}`)
  await browser.close()
  console.log(failures ? `\n${failures} échec(s)` : '\nTout est bon')
  process.exit(failures ? 1 : 0)
})()
