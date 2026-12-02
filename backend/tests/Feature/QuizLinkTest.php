<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use App\Support\Quiz;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Relier une gamme au questionnaire « Quelle gamme pour moi ? » depuis l'ERP (maquette validée le 2 décembre 2026) */
class QuizLinkTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->actingAs(tap(User::factory()->create())->assignRole('super_admin'));
    }

    private function bundle(string $name, array $over = []): TestResponse
    {
        $id = fn (string $sku) => Product::where('sku', $sku)->value('id');

        return $this->postJson('/api/v1/admin/bundles', ['name' => $name, 'price' => 9000,
            'items' => [['product_id' => $id('DAB-SHA-001'), 'quantity' => 1], ['product_id' => $id('DAB-SPH-250'), 'quantity' => 1]], ...$over]);
    }

    public function test_une_gamme_creee_est_reliee_a_une_reponse_et_l_api_publique_le_dit(): void
    {
        $id = $this->bundle('Gamme au coco', ['quiz_answer' => 'length'])->assertCreated()->assertJsonPath('data.quiz_answer', 'length')->json('data.id');
        Product::whereKey($id)->update(['is_active' => true]);
        $public = collect($this->getJson('/api/v1/products?category=gammes')->json('data'))->firstWhere('id', $id);
        $this->assertSame('length', $public['quiz_answer']);
    }

    public function test_une_reponse_deja_prise_demande_confirmation_puis_passe_a_la_nouvelle_gamme(): void
    {
        $coco = $this->bundle('Gamme au coco', ['quiz_answer' => 'length'])->json('data.id');
        $this->bundle('Gamme à la palme', ['quiz_answer' => 'length'])->assertUnprocessable()
            ->assertJsonPath('errors.quiz_answer.0', '« Longueur et volume » propose déjà Gamme au coco. Confirmez pour proposer cette gamme à la place.');
        $this->assertSame(0, Product::where('name', 'Gamme à la palme')->count()); // rien n'est créé sans confirmation

        $palme = $this->bundle('Gamme à la palme', ['quiz_answer' => 'length', 'quiz_replace' => true])->assertCreated()->json('data.id');
        $this->assertNull(Product::find($coco)->quiz_answer);
        $this->assertSame('length', Product::find($palme)->quiz_answer);
    }

    public function test_modifier_une_gamme_changer_ou_retirer_sa_reponse(): void
    {
        $id = $this->bundle('Gamme à l’avocat', ['quiz_answer' => 'repair'])->json('data.id');
        $this->patchJson("/api/v1/admin/products/{$id}", ['quiz_answer' => 'beginner'])->assertOk()->assertJsonPath('data.quiz_answer', 'beginner');
        $this->patchJson("/api/v1/admin/products/{$id}", ['quiz_answer' => null])->assertOk()->assertJsonPath('data.quiz_answer', null);
        $this->patchJson("/api/v1/admin/products/{$id}", ['quiz_answer' => 'inconnue'])->assertUnprocessable();
        $simple = Product::where('sku', 'DAB-SPH-250')->value('id');
        $this->patchJson("/api/v1/admin/products/{$simple}", ['quiz_answer' => 'growth'])->assertUnprocessable()->assertJsonValidationErrors('quiz_answer');
    }

    public function test_le_tableau_du_questionnaire_dit_ce_que_voient_les_clientes(): void
    {
        $coco = $this->bundle('Gamme au coco', ['quiz_answer' => 'length'])->json('data.id'); // brouillon : pas encore proposée
        $rows = collect($this->getJson('/api/v1/admin/quiz')->assertOk()->json('data'))->keyBy('answer');
        $this->assertSame(array_keys(Quiz::ANSWERS), $rows->keys()->all());
        $this->assertSame(['Gamme au coco', false], [$rows['length']['product']['name'], $rows['length']['visible']]);
        Product::whereKey($coco)->update(['is_active' => true]);
        $this->assertTrue(collect($this->getJson('/api/v1/admin/quiz')->json('data'))->firstWhere('answer', 'length')['visible']);
        $this->assertNull(collect($this->getJson('/api/v1/admin/quiz')->json('data'))->firstWhere('answer', 'child')['product']);
    }

    public function test_les_gammes_reliees_par_leur_adresse_sont_reprises_par_la_migration(): void
    {
        $id = $this->bundle('Gamme au coco')->json('data.id');
        $this->assertSame('gamme-au-coco', Product::find($id)->slug);
        DB::table('products')->update(['quiz_answer' => null]);
        $migration = require database_path('migrations/2026_12_02_100000_add_quiz_answer_to_products.php');
        $migration->down();
        $migration->up();
        $this->assertSame('length', Product::find($id)->quiz_answer);
    }
}
