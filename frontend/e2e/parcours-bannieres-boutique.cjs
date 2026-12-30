/**
 * PARCOURS : les bannières (hero) du haut de la Boutique (maquettes validées les 29 et 30 décembre 2026 :
 * bienvenue, promotion de lancement jusqu'au 14 janvier 2027, carte de fidélité).
 * Revue QA du 29 décembre 2026 : accueil des clientes + promotion de lancement, une toutes les 10 s,
 * seulement sur la boutique sans filtre ; l'accueil (même carrousel) ne doit pas régresser.
 *
 * Utilisation (API sur 8000, Vite sur 5173, base fraîche : php artisan migrate:fresh --seed) :
 *   node e2e/parcours-bannieres-boutique.cjs ./captures
 */
const { chromium } = require('playwright')
const SHOTS = process.argv[2] || '.'
const BASE = 'http://localhost:5173'
let failures = 0
const log = (ok, msg) => { if (!ok) failures++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`) }

;(async () => {
  const browser = await chromium.launch()
  const errors = []
  const watch = (page) => page.on('pageerror', (e) => errors.push(e.message))

  // 1. Ordinateur 1440 × 900
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await desk.newPage()
  watch(page)
  await page.goto(BASE + '/boutique')
  await page.getByText('11 produits').waitFor()
  const hero = page.getByRole('region', { name: 'Bienvenue sur la boutique' })
  log(await hero.isVisible(), 'Boutique : carrousel « Bienvenue sur la boutique » affiché')
  const slides = hero.locator('[aria-roledescription="publicité"]')
  // La promotion de lancement commence le 15 janvier 2027 (content/shop.ts) : sa bannière « bientôt » part ce jour-là
  const beforePromo = new Date().toISOString().slice(0, 10) < '2027-01-15'
  // + la carte de fidélité (3e annonce, 30 décembre 2026), qui reste après le 15 janvier
  const expectedSlides = beforePromo ? 3 : 2
  log((await slides.count()) === expectedSlides, `Boutique : ${expectedSlides} bannières (${await slides.count()})`)
  const loyalty = slides.nth(expectedSlides - 1)
  const loyaltyText = await loyalty.textContent()
  log(loyaltyText.includes('3 resserrages, le 4e offert') && (await loyalty.getAttribute('aria-hidden')) === 'true', 'Fidélité : « 3 resserrages, le 4e offert », en attente de son tour')
  const h1 = await page.locator('h1').allTextContents()
  log(h1.length === 1 && h1[0] === 'Boutique', `Boutique : un seul h1 = « Boutique » (${JSON.stringify(h1)})`)
  const welcome = slides.nth(0)
  const promo = slides.nth(1)
  log(!/gamme/i.test(await welcome.innerText()), 'Bannière d’accueil : aucune gamme citée')
  if (beforePromo) {
    log((await promo.getAttribute('aria-hidden')) === 'true' && (await promo.evaluate((e) => e.inert)), 'Bannière cachée : aria-hidden et inert')
    const promoText = await promo.textContent()
    log(promoText.includes('Promotion de lancement : à partir du vendredi 15 janvier') && !/\d\s?%/.test(promoText), 'Promotion : « à partir du vendredi 15 janvier », aucun pourcentage inventé')
  }
  await page.screenshot({ path: `${SHOTS}/01-boutique-ordinateur.png` })

  // 2. Ancre « Découvrir les produits » : la liste arrive sous l'en-tête collant, le Tab suivant va dans la liste
  await hero.getByRole('link', { name: /Découvrir les produits/ }).click()
  await page.waitForTimeout(1000)
  const top = await page.evaluate(() => Math.round(document.getElementById('produits').getBoundingClientRect().top))
  const headerBottom = await page.evaluate(() => Math.round(document.querySelector('header').getBoundingClientRect().bottom))
  log(page.url().endsWith('/boutique#produits') && top >= headerBottom && top < headerBottom + 60, `Ancre : #produits à ${top} px, sous l'en-tête (${headerBottom} px)`)
  await page.keyboard.press('Tab')
  log((await page.evaluate(() => document.activeElement.id)) === 'catalog-search', 'Ancre : le Tab suivant arrive sur « Rechercher »')

  // 3. Défilement toutes les 10 s, pause au survol (au moins deux bannières en toute saison : bienvenue et fidélité)
  {
    await page.goto(BASE + '/boutique')
    await page.getByText('11 produits').waitFor()
    await page.mouse.move(5, 895)
    const t0 = Date.now()
    await page.waitForFunction(() => document.querySelector('[data-active="true"]')?.getAttribute('aria-label')?.startsWith('2 sur '), null, { timeout: 15000 })
    const secs = (Date.now() - t0) / 1000
    log(secs > 8.5 && secs < 11.5, `Défilement : bannière suivante après ${secs.toFixed(1)} s (attendu 10 s)`)
    await hero.hover()
    await page.waitForTimeout(11000)
    log((await hero.locator('[data-active="true"]').getAttribute('aria-label')).startsWith('2 sur '), 'Défilement : arrêté tant que la souris est dessus')
  }

  // 4. Pas de bannière dès qu'on cherche, filtre ou change de page ; le tri seul la garde
  for (const [q, expected] of [['?search=leave', 0], ['?category=serums', 0], ['?in_stock=1', 0], ['?min_price=1000', 0], ['?page=2', 0], ['?sort=name', 1]]) {
    await page.goto(BASE + '/boutique' + q)
    await page.locator('p[aria-live]').filter({ hasText: /produit/ }).first().waitFor()
    log((await hero.count()) === expected, `Boutique${q} : ${expected ? 'bannières affichées' : 'pas de bannière'}`)
  }

  // 5. Accueil : non-régression (même carrousel, h1 sur la 1re publicité, libellé « Offres du moment »)
  await page.goto(BASE + '/')
  await page.getByRole('heading', { name: 'Produits phares' }).waitFor()
  log((await page.getByRole('region', { name: 'Offres du moment' }).count()) === 1, 'Accueil : carrousel « Offres du moment »')
  const homeH1 = await page.locator('h1').count()
  const slideH1 = await page.getByRole('region', { name: 'Offres du moment' }).locator('[data-active="true"] h1').count()
  log(homeH1 === 1 && slideH1 === 1, `Accueil : un seul h1, porté par la 1re publicité (${homeH1} h1)`)
  await desk.close()

  // 6. Téléphone : aucune page plus large que l'écran (320 = zoom 200 %, 360 = Android courant, 375 = iPhone SE, 390)
  for (const width of [320, 360, 375, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
    const p = await ctx.newPage()
    watch(p)
    await p.goto(BASE + '/boutique')
    await p.getByText('11 produits').waitFor()
    await p.waitForTimeout(500)
    const sw = await p.evaluate(() => document.documentElement.scrollWidth)
    log(sw === width, `Téléphone ${width} px : pas de défilement horizontal (largeur de page ${sw} px)`)
    if (width === 360) await p.screenshot({ path: `${SHOTS}/02-boutique-360.png` })
    if (width === 390) {
      // Après un tri, la cliente doit voir des produits, pas la bannière (le tri ramène en haut de page)
      await p.locator('#catalog-sort').scrollIntoViewIfNeeded()
      await p.selectOption('#catalog-sort', 'price_asc')
      await p.waitForURL('**/boutique?sort=price_asc')
      await p.waitForTimeout(800)
      const resultsTop = await p.evaluate(() => Math.round(document.querySelector('section[aria-label="Résultats"]').getBoundingClientRect().top))
      log(resultsTop < 844 - 80, `Téléphone : après « Prix croissant », les produits sont à l'écran (haut des résultats à ${resultsTop} px, écran 844 px)`)
      await p.screenshot({ path: `${SHOTS}/03-apres-tri-390.png` })
    }
    await ctx.close()
  }

  log(errors.length === 0, `Console : ${errors.length} erreur(s) JavaScript ${errors.length ? JSON.stringify(errors) : ''}`)
  await browser.close()
  process.exit(failures ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
