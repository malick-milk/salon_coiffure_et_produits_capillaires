<?php

namespace App\Support;

use App\Models\Product;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * « QUELLE GAMME POUR MOI ? » (maquette validée le 2 décembre 2026) : Awa relie elle-même une gamme à une réponse
 * du questionnaire, dans l'ERP (Nouvelle gamme, section 5, et « Modifier »). Les libellés restent fixes ici et dans
 * frontend/src/content/quiz.ts (mêmes codes). Une réponse = une seule gamme (colonne unique products.quiz_answer).
 */
final class Quiz
{
    /** code => [libellé, question] */
    public const ANSWERS = [
        'child' => ['Mon enfant', 'who'],
        'locs' => ['Mes locs', 'who'],
        'beginner' => ['Débuter', 'goal'],
        'length' => ['Longueur et volume', 'goal'],
        'repair' => ['Réparer', 'goal'],
        'growth' => ['Faire pousser', 'goal'],
    ];

    /** Adresses utilisées avant le 2 décembre 2026 dans quiz.ts : reprises automatiquement par la migration */
    public const LEGACY_SLUGS = [
        'gamme-salma-hair' => 'child', 'gamme-locs' => 'locs', 'gamme-a-l-avocat-debutants' => 'beginner',
        'gamme-au-coco' => 'length', 'gamme-a-l-avocat' => 'repair', 'gamme-a-la-palme' => 'growth',
    ];

    /**
     * Relie la gamme à une réponse (ou la détache avec null). Une réponse déjà prise par une autre gamme n'est donnée
     * qu'avec $replace = true (« confirmer » dans l'ERP) : l'autre gamme est alors détachée.
     */
    public static function assign(Product $bundle, ?string $answer, bool $replace): void
    {
        if ($answer !== null && ! $bundle->is_bundle) {
            throw ValidationException::withMessages(['quiz_answer' => 'Seule une gamme peut être proposée par le questionnaire.']);
        }
        if ($answer === $bundle->quiz_answer) {
            return;
        }
        DB::transaction(function () use ($bundle, $answer, $replace) {
            $holder = $answer ? Product::query()->where('quiz_answer', $answer)->whereKeyNot($bundle->id)->lockForUpdate()->first() : null;
            if ($holder && ! $replace) {
                throw ValidationException::withMessages(['quiz_answer' => '« '.self::ANSWERS[$answer][0].' » propose déjà '.$holder->name.'. Confirmez pour proposer cette gamme à la place.']);
            }
            $holder?->update(['quiz_answer' => null]);
            $bundle->update(['quiz_answer' => $answer]);
        });
    }

    /** Le questionnaire tel que les clientes le voient : chaque réponse, sa gamme, et si elle est proposée */
    public static function overview(): array
    {
        $products = Product::query()->whereNotNull('quiz_answer')->get()->keyBy('quiz_answer');

        return collect(self::ANSWERS)->map(function (array $a, string $code) use ($products) {
            $p = $products->get($code);

            return ['answer' => $code, 'label' => $a[0], 'question' => $a[1],
                'product' => $p ? ['id' => $p->id, 'name' => $p->name, 'is_active' => $p->is_active, 'in_stock' => $p->stockStatus() !== 'out_of_stock'] : null,
                'visible' => $p !== null && $p->is_active && $p->stockStatus() !== 'out_of_stock'];
        })->values()->all();
    }
}
