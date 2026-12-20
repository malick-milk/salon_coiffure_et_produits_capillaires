/**
 * PARCOURS DE BOUT EN BOUT : coiffeuses, absences, nouvel employé et analyste de données (maquettes validées le 20 décembre 2026).
 * 1. ERP « Coiffeuses » : déclarer une absence (maladie) → la coiffeuse disparaît du site ; son rendez-vous est listé
 *    avec « Annuler » (la cliente est prévenue) ; retirer l'absence → elle revient.
 * 2. « Sur le site » : masquer puis rendre visible.
 * 3. « Nouvel employé » : métier « Analyste de données », compte ERP, mot de passe provisoire affiché une fois.
 * 4. L'analyste se connecte : il doit d'abord choisir son mot de passe, puis voit les chiffres sans l'identité des clientes.
 * 5. Téléphone : la page Coiffeuses tient dans l'écran.
 * Utilisation : API Laravel + site lancés (base fraîche), puis
 *   node e2e/parcours-coiffeuses.cjs ./captures
 */
const { chromium } = require('playwright')
const SHOTS = process.argv[2]
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
const iso = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10) }

async function login(page, email, pw) {
  await page.goto(BASE + '/connexion')
  await page.getByLabel('E-mail ou téléphone').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(pw)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/connexion'))
}
const publicStylists = async (page) => (await (await page.request.get(BASE + '/api/v1/stylists')).json()).data.map((s) => s.display_name)

;(async () => {
  const browser = await chromium.launch()
  const errors = []
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage()
  page.on('pageerror', (e) => errors.push(e.message))

  // 1. Absence
  await login(page, 'admin@dabohair.test', 'admin-dabo-2026')
  await page.goto(BASE + '/admin')
  await page.getByRole('navigation', { name: 'Menu ERP' }).getByRole('link', { name: 'Coiffeuses' }).click()
  await page.getByRole('heading', { level: 1, name: 'Coiffeuses' }).waitFor()
  await page.getByRole('row', { name: /Awa Dabo/ }).waitFor()
  log(await page.getByRole('row', { name: /Awa Dabo/ }).getByText('Disponible', { exact: true }).count() === 1, 'Coiffeuses : Awa Dabo disponible et visible')
  log((await publicStylists(page)).includes('Awa Dabo'), 'Site : Awa Dabo proposée à la réservation')

  await page.getByRole('button', { name: 'Déclarer une absence pour Awa Dabo' }).click()
  await page.getByRole('heading', { name: 'Déclarer une absence · Awa Dabo' }).waitFor()
  await page.getByText('Maladie', { exact: true }).click()
  await page.getByLabel('Au (inclus)').fill(iso(11))
  await page.getByRole('button', { name: 'Enregistrer l’absence' }).click()
  await page.getByText(/Absence de Awa Dabo enregistrée/).waitFor()
  const row = page.getByRole('row', { name: /Awa Dabo/ })
  await row.getByText(/Absente jusqu’au/).waitFor()
  log(/Absente jusqu’au/.test(await row.textContent()) && /Maladie · masquée sur le site/.test(await row.textContent()), 'Coiffeuses : « Absente jusqu’au … », motif visible dans l’ERP seulement')
  log(!(await publicStylists(page)).includes('Awa Dabo'), 'Site : Awa Dabo n’est plus proposée pendant son absence')
  const publicJson = await (await page.request.get(BASE + '/api/v1/stylists')).text()
  log(!/sick|Maladie/.test(publicJson), 'Site : le motif n’apparaît nulle part')

  const toHandle = page.getByRole('heading', { name: /rendez-vous pendant une absence/ })
  await toHandle.waitFor()
  log(await page.getByText('Mariama Diop').count() >= 1 || await page.getByText(/Mariama/).count() >= 1, 'Rendez-vous de Mariama pendant l’absence listé')
  await page.screenshot({ path: `${SHOTS}/120-coiffeuses-absence.png`, fullPage: true })
  await page.getByRole('button', { name: /^Annuler le rendez-vous de/ }).first().click()
  await page.getByText(/La cliente recevra : « Votre coiffeuse est indisponible/).waitFor()
  await page.getByRole('button', { name: 'Annuler le rendez-vous', exact: true }).click()
  await page.getByText(/annulé, la cliente est prévenue/).waitFor()
  log(true, 'Rendez-vous annulé avec le motif « coiffeuse indisponible »')

  await page.getByRole('button', { name: 'Retirer cette absence de Awa Dabo' }).click()
  await page.getByRole('button', { name: 'Oui, retirer l’absence de Awa Dabo' }).click() // confirmation (rapport QA)
  await page.waitForFunction(() => !document.body.textContent.includes('Absente jusqu’au'))
  log((await publicStylists(page)).includes('Awa Dabo'), 'Absence retirée : Awa Dabo de nouveau proposée')

  // 2. Visible / masquée
  const toggle = page.getByRole('switch', { name: 'Awa Dabo visible sur le site' })
  await toggle.click()
  await page.getByText('Awa Dabo est masquée sur le site.').waitFor()
  log(!(await publicStylists(page)).includes('Awa Dabo'), 'Masquée : plus proposée sur le site')
  await toggle.click()
  await page.getByText('Awa Dabo est de nouveau visible sur le site.').waitFor()
  log((await publicStylists(page)).includes('Awa Dabo'), 'Visible : de nouveau proposée')

  // 3. Nouvel employé analyste
  await page.goto(BASE + '/admin/contrats')
  await page.getByRole('link', { name: 'Nouvel employé' }).click()
  await page.getByRole('heading', { level: 1, name: 'Nouvel employé' }).waitFor()
  await page.getByLabel('Prénom *', { exact: true }).fill('Malick')
  await page.getByLabel('Nom *', { exact: true }).fill('Sarr')
  await page.locator('label', { hasText: 'Analyses et exports' }).click()
  log(await page.getByLabel('Poste *').inputValue() === 'Analyste de données', 'Le métier remplit le poste')
  log(await page.getByRole('checkbox', { name: 'Créer son compte ERP' }).isChecked(), 'Le métier propose un compte ERP')
  log(await page.getByRole('heading', { name: /Ce que verra : Analyste de données/ }).count() === 1, 'Encadré « Ce que verra un analyste »')
  await page.getByLabel('E-mail (pour se connecter) *').fill('malick@dabohair.test')
  await page.screenshot({ path: `${SHOTS}/121-nouvel-employe.png`, fullPage: true })
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.getByText(/Compte ERP créé pour malick@dabohair.test/).waitFor()
  const password = (await page.locator('code').first().textContent()).trim()
  log(/^[A-Za-z0-9]{12}$/.test(password), 'Mot de passe provisoire affiché une fois')
  await page.reload()
  await page.getByRole('heading', { level: 1 }).waitFor()
  log(await page.getByText(password).count() === 0, 'Après rechargement : le mot de passe provisoire n’est plus affiché')

  // 4. L'analyste
  const analyst = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage()
  analyst.on('pageerror', (e) => errors.push(e.message))
  await login(analyst, 'malick@dabohair.test', password)
  await analyst.goto(BASE + '/admin')
  await analyst.getByRole('heading', { name: 'Bienvenue Malick' }).waitFor()
  log(true, 'Première connexion : il doit choisir son mot de passe')
  await analyst.getByLabel('Mot de passe provisoire').fill(password)
  await analyst.getByLabel('Nouveau mot de passe', { exact: true }).fill('Analyse-2027')
  await analyst.getByLabel('Nouveau mot de passe, encore une fois').fill('Analyse-2027')
  await analyst.getByRole('button', { name: 'Enregistrer et entrer dans l’ERP' }).click()
  const menu = analyst.getByRole('navigation', { name: 'Menu ERP' })
  await menu.getByRole('link', { name: 'Analyses' }).waitFor()
  const links = await menu.getByRole('link').allTextContents()
  log(['Tableau de bord', 'Analyses', 'Commandes', 'Planning', 'Produits et stock'].every((l) => links.some((t) => t.includes(l))), 'Analyste : tableau de bord, analyses, commandes, planning, produits')
  log(!links.some((t) => /Clients|Contrats|Équipe|Coiffeuses|Journal/.test(t)), 'Analyste : ni clients, ni contrats, ni comptes, ni coiffeuses')
  await analyst.getByRole('heading', { level: 1 }).first().waitFor()
  await analyst.waitForLoadState('networkidle')
  const dashboard = await analyst.locator('main').textContent()
  log(/Cliente n°\d+/.test(dashboard) && !/Mariama|Diop/.test(dashboard), 'Tableau de bord : « Cliente n°… », jamais le nom')
  await analyst.screenshot({ path: `${SHOTS}/122-analyste-tableau-de-bord.png`, fullPage: true })
  await analyst.goto(BASE + '/admin/commandes')
  await analyst.waitForLoadState('networkidle')
  log(!/Mariama|77\d{7}/.test(await analyst.locator('main').textContent()), 'Commandes : ni nom ni téléphone de cliente')
  const hr = await analyst.request.get(BASE + '/api/v1/admin/hr/employees', { headers: { Accept: 'application/json', Referer: BASE + '/admin' } }) // Sanctum : Referer obligatoire
  log(hr.status() === 403, 'API Contrats et RH refusée à l’analyste (403)')

  // 5. Téléphone
  const phone = await (await browser.newContext(PHONE)).newPage()
  await login(phone, 'admin@dabohair.test', 'admin-dabo-2026')
  await phone.goto(BASE + '/admin/coiffeuses')
  await phone.getByRole('heading', { level: 1, name: 'Coiffeuses' }).waitFor()
  const width = await phone.evaluate(() => document.documentElement.scrollWidth)
  log(width <= 390, `Téléphone : la page tient dans l’écran (${width} px)`)
  const declare = await phone.getByRole('button', { name: 'Déclarer une absence pour Awa Dabo' }).boundingBox()
  log(declare !== null && declare.x >= 0 && declare.x + declare.width <= 390, 'Téléphone : « Déclarer une absence » visible sans défiler de côté (une carte par coiffeuse)')
  await phone.screenshot({ path: `${SHOTS}/123-coiffeuses-telephone.png`, fullPage: true })

  log(errors.length === 0, `Aucune erreur JavaScript${errors.length ? ' : ' + errors.join(' | ') : ''}`)
  await browser.close()
  console.log(failures ? `\n${failures} échec(s)` : '\nParcours coiffeuses : tout est bon')
  process.exit(failures ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
