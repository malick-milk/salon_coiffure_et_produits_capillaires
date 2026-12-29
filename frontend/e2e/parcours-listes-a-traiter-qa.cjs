/**
 * PARCOURS QA (revue du 29 décembre 2026) : cas limites des vues « À traiter » / « À confirmer ».
 * Les lignes « FAIL » décrivent les défauts signalés dans docs/qa/2026-12-29-listes-a-traiter.md :
 * elles passeront quand la session principale les aura corrigés.
 * Préparation : base fraîche (migrate:fresh --seed), API sur 8000, Vite sur 5173.
 * Utilisation : node e2e/parcours-listes-a-traiter-qa.cjs ./captures
 */
const { chromium } = require('playwright')
const SHOTS = process.argv[2] || '.'
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }

;(async () => {
  const browser = await chromium.launch()
  const errors = []
  try {
    // 0. Une cliente demande un rendez-vous dans 10 jours (il reste « à confirmer »)
    const guest = await (await browser.newContext()).newPage()
    await guest.goto(BASE + '/')
    const reference = await guest.evaluate(async () => {
      const json = async (r) => (await r).json()
      const service = (await json(fetch('/api/v1/services', { headers: { Accept: 'application/json' } }))).data.find((s) => s.slug === 'twist-simple')
      for (let d = 10; d < 24; d++) {
        const date = new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10)
        const day = (await json(fetch(`/api/v1/availability?service_id=${service.id}&date=${date}`, { headers: { Accept: 'application/json' } }))).data
        const slot = day?.slots?.find((s) => s.available)
        if (!slot) continue
        await fetch('/sanctum/csrf-cookie', { credentials: 'include' })
        const xsrf = decodeURIComponent(document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN=')).split('=')[1])
        const res = await fetch('/api/v1/bookings', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf },
          body: JSON.stringify({ service_id: service.id, stylist_id: null, date, time: slot.time, customer: { first_name: 'Aïssatou', last_name: 'N’Diaye', phone: '776665533', email: null }, notes: null, consent: true, marketing_consent: false }) })
        return (await res.json()).data.reference
      }
      return null
    })
    log(/^RDV-/.test(reference ?? ''), `Rendez-vous en attente créé (${reference})`)
    await guest.close()

    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(BASE + '/connexion')
    await page.getByLabel('E-mail ou téléphone').fill('admin@dabohair.test')
    await page.getByLabel('Mot de passe', { exact: true }).fill('admin-dabo-2026')
    await page.getByRole('button', { name: 'Se connecter' }).click()
    await page.waitForURL('**/admin')

    // 1. Traiter la file une commande après l'autre : le retour du détail ramène à « À traiter »
    await page.goto(BASE + '/admin/commandes?vue=a-traiter')
    await page.getByRole('columnheader', { name: 'Reçue' }).waitFor()
    await page.locator('tbody tr td:first-child a').first().click()
    await page.waitForURL(/\/admin\/commandes\/CMD-/)
    await page.getByRole('main').getByRole('link', { name: 'Commandes', exact: true }).click()
    await page.waitForURL(/\/admin\/commandes(\?.*)?$/)
    log(/vue=a-traiter/.test(page.url()), `Détail d’une commande ouverte depuis « À traiter » → lien « Commandes » : retour à la liste à traiter (obtenu : ${page.url().replace(BASE, '')})`)

    // 2. Recherche puis onglet : le champ suit l'adresse
    await page.goto(BASE + '/admin/commandes?search=CMD-2026-000102')
    await page.getByLabel('Statut').waitFor()
    await page.getByRole('navigation', { name: 'Vue' }).getByRole('link', { name: /^À traiter/ }).click()
    await page.waitForURL(/vue=a-traiter$/)
    // L'adresse change AVANT que React redessine : on laisse jusqu'à 2 s au champ pour suivre (lecture unique = faux échec)
    const field = page.getByLabel('Rechercher (référence, client, téléphone)')
    await page.waitForFunction((el) => el.value === '', await field.elementHandle(), { timeout: 2000 }).catch(() => {})
    const value = await field.inputValue()
    log(value === '', `Onglet « À traiter » après une recherche : le champ « Rechercher » est vidé comme le filtre (obtenu : « ${value} »)`)

    // 3. Double clic sur « Confirmer » : une seule demande, aucun message d'erreur
    const patches = []
    page.on('response', (r) => { if (r.request().method() === 'PATCH') patches.push(r.status()) })
    await page.goto(BASE + '/admin/planning?vue=a-confirmer')
    const line = page.getByRole('listitem').filter({ hasText: reference })
    await line.waitFor()
    await line.getByRole('button', { name: 'Confirmer' }).dblclick()
    await line.waitFor({ state: 'detached' })
    await page.waitForTimeout(1000)
    const shown = await page.getByText(/Passage impossible/).count()
    log(patches.length === 1 && shown === 0, `Double clic sur « Confirmer » : ${patches.length} demande(s) (${patches.join(', ')}), message d’erreur affiché : ${shown ? 'oui' : 'non'}`)
    await page.screenshot({ path: `${SHOTS}/93-double-clic-confirmer.png` })
  } catch (e) {
    log(false, `exception ${e.message}`)
  }
  log(errors.length === 0, `Console : ${errors.length} erreur(s) JavaScript${errors.length ? ' → ' + errors.join(' | ') : ''}`)
  await browser.close()
  process.exit(failures ? 1 : 0)
})()
