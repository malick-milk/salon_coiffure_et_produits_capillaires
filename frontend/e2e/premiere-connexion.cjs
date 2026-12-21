/**
 * Première connexion d'un compte du personnel (20 décembre 2026) : un compte créé par la gérante a un mot de passe
 * PROVISOIRE ; l'ERP demande d'abord d'en choisir un personnel (écran « Bienvenue … », vérifié par le serveur).
 * Utilisé par les parcours qui créent un compte de caisse puis s'en servent.
 */
const NOUVEAU = 'Caisse-perso-2027'

/** À appeler une fois la connexion TERMINÉE (sinon la navigation l'interrompt et la session n'existe pas encore) */
async function choisirMotDePasse(page, base, provisoire, nouveau = NOUVEAU) {
  await page.goto(base + '/admin')
  await page.getByRole('heading', { name: /^Bienvenue / }).waitFor()
  await page.getByLabel('Mot de passe provisoire').fill(provisoire)
  await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(nouveau)
  await page.getByLabel('Nouveau mot de passe, encore une fois').fill(nouveau)
  await page.getByRole('button', { name: 'Enregistrer et entrer dans l’ERP' }).click()
  // L'ERP est ouvert : on attend le contenu (<main>), présent à toutes les largeurs. Pas le repère « Menu ERP » :
  // au téléphone, il est rangé dans le panneau fermé du bouton « Menu » (21 décembre 2026), donc jamais visible.
  await page.getByRole('heading', { name: /^Bienvenue / }).waitFor({ state: 'detached' })
  await page.getByRole('main').waitFor()
}

module.exports = { choisirMotDePasse, NOUVEAU }
