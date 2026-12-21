<?php

namespace Tests\Feature;

use App\Exceptions\InsufficientStockException;
use App\Exceptions\SlotUnavailableException;
use App\Models\Employee;
use App\Models\EmployeeDocument;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use App\Support\Files;
use Database\Seeders\DemoHrSeeder;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Tests\TestCase;

/**
 * « Fermer le flux après chaque opération » (21 décembre 2026) : quand une opération échoue en cours de route,
 * rien ne doit rester ouvert ni à moitié fait. Ni tampon de sortie, ni fichier sans fiche en base, ni détail
 * technique dans la réponse. Le cours : docs/APPRENDRE_ERREURS_ET_RESSOURCES.md.
 */
class ResourceCleanupTest extends TestCase
{
    use RefreshDatabase;

    private const FRENCH_500 = 'Une erreur inattendue est survenue. L’équipe est prévenue ; réessayez dans un instant.';

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.debug' => false]); // comportement de la production
        $this->actingAs(tap(User::factory()->create())->assignRole('super_admin'));
    }

    private function product(): Product
    {
        return Product::query()->orderBy('id')->firstOrFail();
    }

    private function employee(): Employee
    {
        if (! Employee::query()->exists()) {
            (new DemoHrSeeder)->run();
        }

        return Employee::query()->orderBy('id')->firstOrFail();
    }

    public function test_photo_si_la_base_echoue_le_fichier_est_supprime_et_le_tampon_referme(): void
    {
        Storage::fake('public');
        $product = $this->product();
        ProductImage::query()->where('product_id', $product->id)->delete();
        ProductImage::creating(fn () => throw new RuntimeException('SQLSTATE[HY000] base coupée'));
        $level = ob_get_level();

        $res = $this->post("/api/v1/admin/products/{$product->id}/images", ['image' => UploadedFile::fake()->image('photo.jpg', 800, 600)], ['Accept' => 'application/json'])
            ->assertStatus(500);

        $this->assertSame([], Storage::disk('public')->allFiles(), 'aucun fichier orphelin sur le disque');
        $this->assertSame($level, ob_get_level(), 'le tampon de sortie est refermé');
        $res->assertExactJson(['message' => self::FRENCH_500]);
    }

    public function test_photo_reussie_le_tampon_de_sortie_est_referme(): void
    {
        Storage::fake('public');
        $product = $this->product();
        ProductImage::query()->where('product_id', $product->id)->delete();
        $level = ob_get_level();

        $this->post("/api/v1/admin/products/{$product->id}/images", ['image' => UploadedFile::fake()->image('photo.jpg', 800, 600)], ['Accept' => 'application/json'])
            ->assertCreated();

        $this->assertSame($level, ob_get_level());
        $this->assertCount(1, Storage::disk('public')->allFiles('produits'));
    }

    public function test_piece_rh_si_la_base_echoue_aucune_piece_d_identite_ne_reste_sur_le_disque(): void
    {
        Storage::fake('local');
        $employee = $this->employee();
        EmployeeDocument::creating(fn () => throw new RuntimeException('SQLSTATE[HY000] base coupée'));

        $res = $this->post("/api/v1/admin/hr/employees/{$employee->id}/documents", ['kind' => 'id_card', 'document' => UploadedFile::fake()->create('cni.pdf', 100, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertStatus(500);

        $this->assertSame([], Storage::disk('local')->allFiles(), 'loi 2008-12 : pas de pièce d’identité orpheline');
        $this->assertSame(0, DB::table('employee_documents')->count());
        $this->assertSame(0, DB::table('activity_log')->where('event', 'document_added')->count(), 'pas de journal pour une action annulée');
        $res->assertExactJson(['message' => self::FRENCH_500]);
    }

    public function test_piece_rh_si_la_suppression_en_base_echoue_le_fichier_reste_disponible(): void
    {
        Storage::fake('local');
        $employee = $this->employee();
        $id = $this->post("/api/v1/admin/hr/employees/{$employee->id}/documents", ['kind' => 'other', 'document' => UploadedFile::fake()->create('attestation.pdf', 50, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertCreated()->json('data.documents.0.id');
        $path = (string) DB::table('employee_documents')->where('id', $id)->value('path');

        EmployeeDocument::deleting(fn () => throw new RuntimeException('SQLSTATE[HY000] base coupée'));
        $this->deleteJson("/api/v1/admin/hr/documents/{$id}")->assertStatus(500);

        // La fiche existe encore ET son fichier aussi : on peut toujours la télécharger, puis réessayer
        Storage::disk('local')->assertExists($path);
        $this->assertSame(1, DB::table('employee_documents')->where('id', $id)->count());
    }

    public function test_erreur_imprevue_message_francais_sans_detail_technique_en_production(): void
    {
        Route::get('api/v1/_test/panne', fn () => throw new RuntimeException('SQLSTATE[42S02] table secrete /var/www/dabo/.env'));

        $res = $this->getJson('/api/v1/_test/panne')->assertStatus(500)->assertExactJson(['message' => self::FRENCH_500]);
        $this->assertStringNotContainsString('SQLSTATE', $res->getContent());
        $this->assertStringNotContainsString('/var/www', $res->getContent());
    }

    public function test_les_erreurs_deja_prevues_gardent_leur_reponse(): void
    {
        Route::get('api/v1/_test/introuvable', fn () => abort(404));
        Route::get('api/v1/_test/refus', fn () => abort(422, 'Motif métier.'));

        $this->getJson('/api/v1/_test/introuvable')->assertNotFound()->assertJsonPath('message', 'Ressource introuvable.');
        $this->getJson('/api/v1/_test/refus')->assertUnprocessable()->assertJsonPath('message', 'Motif métier.');
        $this->postJson('/api/v1/auth/login', [])->assertUnprocessable()->assertJsonStructure(['errors']); // validation : inchangée
    }

    public function test_un_refus_metier_n_est_pas_signale_comme_une_panne(): void
    {
        Route::get('api/v1/_test/creneau', fn () => throw new SlotUnavailableException);
        Route::get('api/v1/_test/stock', fn () => throw new InsufficientStockException([]));

        $this->getJson('/api/v1/_test/creneau')->assertStatus(409);
        $this->getJson('/api/v1/_test/stock')->assertStatus(409);
        $this->assertSame(0, DB::table('error_reports')->count(), 'pas d’e-mail « erreur du site » pour un refus prévu');
    }

    public function test_photo_un_echec_du_disque_a_la_suppression_est_signale(): void
    {
        $disk = \Mockery::mock(Filesystem::class);
        $disk->shouldReceive('delete')->andReturn(false); // ce que renvoie un disque configuré avec 'throw' => false
        Storage::shouldReceive('disk')->with('public')->andReturn($disk);

        $this->assertFalse(Files::deleteOrReport('public', 'produits/x.webp'));
        $this->assertSame(1, DB::table('error_reports')->where('message', 'like', '%produits/x.webp%')->count());
    }

    public function test_en_developpement_le_detail_reste_visible_pour_corriger(): void
    {
        config(['app.debug' => true]);
        Route::get('api/v1/_test/panne', fn () => throw new RuntimeException('détail utile au développeur'));

        $this->getJson('/api/v1/_test/panne')->assertStatus(500)->assertJsonPath('message', 'détail utile au développeur');
    }
}
