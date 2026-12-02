/**
 * « QUELLE GAMME POUR MOI ? » (maquette validée le 25 novembre 2026) : 2 questions, UNE gamme proposée.
 *
 * Depuis le 2 décembre 2026, la GAMME de chaque réponse se choisit dans l'ERP (Nouvelle gamme, section 5,
 * ou « Modifier ») : plus besoin de toucher à ce fichier. Il ne garde que les questions et les réponses.
 * Les codes (child, locs…) sont les mêmes qu'au serveur (App\Support\Quiz::ANSWERS).
 * Une réponse sans gamme en vente est masquée toute seule ; si aucune ne correspond, le bloc entier reste caché.
 */
export type QuizAnswer = 'child' | 'locs' | 'beginner' | 'length' | 'repair' | 'growth'
export interface QuizChoice { label: string; answer: QuizAnswer | '' }

export const quiz = {
  title: 'Quelle gamme pour moi ?',
  subtitle: '2 questions, une seule réponse.',
  /** 1re question : pour qui. « Pour moi » ouvre la 2e question ; les autres mènent directement à une gamme */
  who: [
    { label: 'Pour moi', answer: '' },
    { label: 'Mon enfant', answer: 'child' },
    { label: 'Mes locs', answer: 'locs' },
  ] as QuizChoice[],
  /** 2e question (pour moi) : l'objectif */
  goal: [
    { label: 'Débuter', answer: 'beginner' },
    { label: 'Longueur et volume', answer: 'length' },
    { label: 'Réparer', answer: 'repair' },
    { label: 'Faire pousser', answer: 'growth' },
  ] as QuizChoice[],
}
