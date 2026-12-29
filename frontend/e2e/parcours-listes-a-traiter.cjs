/**
 * PARCOURS : la pastille du menu ouvre directement la liste à traiter (maquette « ErpListesFiltrees », validée le 29 décembre 2026).
 * - Commandes : vue « À traiter » = les mêmes commandes que la pastille, la plus ancienne en premier, « depuis … ».
 * - Planning : vue « À confirmer » = TOUS les rendez-vous en attente, même ceux d'une autre semaine (invisibles dans
 *   la vue « Semaine »), avec « Confirmer » sur la ligne ; la pastille baisse aussitôt.
 * Préparation : base fraîche (migrate:fresh --seed), API sur 8000, Vite sur 5173.
 * Utilisation : node e2e/parcours-listes-a-traiter.cjs ./captures
 */
const { chromium } = require('playwright')
const SHOTS = process.argv[2] || '.'
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }
const counters = (page) => page.evaluate(async () => (await (await fetch('/api/v1/admin/counters', { headers: { Accept: 'application/json' } })).json()).data)

;(async () => {
  const browser = await chromium.launch()
  const errors = []
  try {
    // 0. Une cliente demande un rendez-vous dans 3 semaines (réservation publique : il reste « à confirmer »)
    const guest = await (await browser.newContext()).newPage()
    await guest.goto(BASE + '/')
    const reference = await guest.evaluate(async () => {
      const json = async (r) => (await r).json()
      const service = (await json(fetch('/api/v1/services', { headers: { Accept: 'application/json' } }))).data.find((s) => s.slug === 'twist-simple')
      const d = new Date(Date.now() + 21 * 86_400_000)
      const date = d.toISOString().slice(0, 10)
      const day = (await json(fetch(`/api/v1/availability?service_id=${service.id}&date=${date}`, { headers: { Accept: 'application/json' } }))).data
      const slot = day.slots.find((s) => s.available)
      await fetch('/sanctum/csrf-cookie', { credentials: 'include' })
      const xsrf = decodeURIComponent(document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN=')).split('=')[1])
      const res = await fetch('/api/v1/bookings', { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf },
        body: JSON.stringify({ service_id: service.id, stylist_id: null, date, time: slot.time, customer: { first_name: 'Rokhaya', last_name: 'Ndiaye', phone: '776665544', email: null }, notes: null, consent: true, marketing_consent: false }) })
      return (await res.json()).data.reference
    })
    log(/^RDV-/.test(reference ?? ''), `Une cliente demande un rendez-vous dans 3 semaines (${reference})`)
    await guest.close()

    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(BASE + '/connexion')
    await page.getByLabel('E-mail ou téléphone').fill('admin@dabohair.test')
    await page.getByLabel('Mot de passe', { exact: true }).fill('admin-dabo-2026')
    await page.getByRole('button', { name: 'Se connecter' }).click()
    await page.waitForURL('**/admin')
    const menu = page.getByRole('navigation', { name: 'Menu ERP' })
    await menu.getByRole('link', { name: /^Commandes, \d+ à traiter$/ }).waitFor()
    const before = await counters(page)

    // 1. Commandes : la pastille ouvre « À traiter »
    await menu.getByRole('link', { name: /^Commandes/ }).click()
    await page.waitForURL(/\/admin\/commandes\?vue=a-traiter$/)
    await page.getByRole('columnheader', { name: 'Reçue' }).waitFor()
    const rows = page.locator('tbody tr')
    // 20 par page : au-delà, la 1re page en montre 20
    log(await rows.count() === Math.min(20, before.orders_to_process), `Commandes « À traiter » : ${await rows.count()} ligne(s), le même nombre que la pastille (${before.orders_to_process}, 20 par page)`)
    log(await page.getByRole('link', { name: `À traiter, ${before.orders_to_process}` }).getAttribute('aria-current') === 'page', 'Onglet « À traiter » sélectionné, avec son nombre')
    log(await page.getByLabel('Statut').count() === 0, 'Pas de filtre « Statut » contradictoire dans cette vue')
    log(await page.getByText(/^depuis \d+ (min|h|j)$/).count() === Math.min(20, before.orders_to_process), 'Chaque commande dit depuis quand elle attend')
    await page.screenshot({ path: `${SHOTS}/90-commandes-a-traiter.png`, fullPage: true })
    await page.getByRole('link', { name: 'Toutes', exact: true }).click()
    await page.waitForURL(/\/admin\/commandes\?$|\/admin\/commandes$/)
    await page.getByLabel('Statut').waitFor()
    log(await page.getByRole('columnheader', { name: 'Date' }).count() === 1, '« Toutes » : la liste complète, avec le filtre Statut')
    await page.goBack()
    await page.waitForURL(/vue=a-traiter/)
    log(true, 'Précédent du navigateur : retour sur « À traiter » (la vue est dans l’adresse)')

    // 2. Planning : la pastille ouvre « À confirmer », y compris le rendez-vous dans 3 semaines
    await menu.getByRole('link', { name: /^Planning, \d+ à confirmer$/ }).click()
    await page.waitForURL(/\/admin\/planning\?vue=a-confirmer$/)
    const line = page.getByRole('listitem').filter({ hasText: reference })
    await line.waitFor()
    log(true, `Planning « À confirmer » : le rendez-vous ${reference} est listé, avec sa date`)
    await page.screenshot({ path: `${SHOTS}/91-planning-a-confirmer.png`, fullPage: true })
    await page.getByRole('link', { name: 'Semaine', exact: true }).click()
    await page.getByRole('button', { name: 'Cette semaine' }).waitFor()
    await page.waitForLoadState('networkidle')
    log(await page.getByText(reference).count() === 0, 'Vue « Semaine » : ce rendez-vous n’y apparaît pas (d’où la vue « À confirmer »)')
    await page.goBack()
    await line.waitFor()
    await line.getByRole('button', { name: 'Confirmer' }).click()
    await line.waitFor({ state: 'detached' })
    const after = await counters(page)
    log(after.bookings_to_confirm === before.bookings_to_confirm - 1, `Confirmer sur la ligne : le rendez-vous quitte la liste, le compteur passe de ${before.bookings_to_confirm} à ${after.bookings_to_confirm}`)
    if (after.bookings_to_confirm === 0) {
      await menu.getByRole('link', { name: 'Planning', exact: true }).waitFor()
      log(await menu.getByRole('link', { name: 'Planning', exact: true }).getAttribute('href') === '/admin/planning', 'Plus rien à confirmer : la pastille disparaît, le lien redevient le planning habituel')
      log(await page.getByText('Aucun rendez-vous à confirmer.').count() === 1, 'Liste vide : « Aucun rendez-vous à confirmer »')
    }

    // 3. Téléphone : la liste à confirmer tient dans l'écran
    const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: await page.context().storageState() })).newPage()
    await phone.goto(BASE + '/admin/commandes?vue=a-traiter')
    await phone.getByRole('columnheader', { name: 'Reçue' }).waitFor()
    log(!(await phone.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), 'Téléphone 390 px : « À traiter » sans défilement horizontal de la page')
    await phone.screenshot({ path: `${SHOTS}/92-commandes-a-traiter-telephone.png`, fullPage: true })
  } catch (e) {
    log(false, `exception ${e.message}`)
  }
  log(errors.length === 0, `Console : ${errors.length} erreur(s) JavaScript${errors.length ? ' → ' + errors.join(' | ') : ''}`)
  await browser.close()
  process.exit(failures ? 1 : 0)
})()
