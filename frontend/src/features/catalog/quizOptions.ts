import { quiz } from '@/content/quiz'
import type { ProductSummary } from '@/types/api'

/**
 * Les réponses possibles avec les gammes EN VENTE. Partagé avec la page « Nos gammes » : son bouton « Pas sûre ? »
 * ne s'affiche que si le questionnaire a quelque chose à proposer (bug du 28 novembre 2026 : bouton qui n'ouvrait rien).
 */
export function quizOptions(gammes: ProductSummary[]) {
  // Clé = la réponse choisie dans l'ERP pour la gamme (quiz_answer) ; une gamme en rupture n'est jamais proposée
  const sellable = new Map(gammes.filter((g) => g.is_bundle && g.quiz_answer && g.stock_status !== 'out_of_stock').map((g) => [g.quiz_answer as string, g]))
  const goals = quiz.goal.filter((c) => sellable.has(c.answer))
  const whos = quiz.who.filter((c) => (c.answer ? sellable.has(c.answer) : goals.length > 0))
  return { sellable, goals, whos }
}
