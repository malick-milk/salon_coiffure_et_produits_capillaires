<?php

namespace Tests\Feature;

use App\Exceptions\SlotUnavailableException;
use App\Models\Employee;
use App\Models\EmployeeDocument;
use App\Models\User;
use Database\Seeders\DemoHrSeeder;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\UploadedFile;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Tests\TestCase;

/**
 * QA 21 décembre 2026 : le « dernier filet » de bootstrap/app.php (500 en français si APP_DEBUG=false) ne doit
 * changer AUCUNE réponse déjà prévue, et ne doit pas empêcher le signalement (report -> error_reports).
 */
class LastResortHandlerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.debug' => false]);
        Notification::fake();
    }

    public function test_l_erreur_imprevue_est_toujours_signalee_dans_error_reports(): void
    {
        Route::get('api/v1/_qa/panne', fn () => throw new RuntimeException('panne QA unique'));
        $this->getJson('/api/v1/_qa/panne')->assertStatus(500);
        $this->assertSame(1, DB::table('error_reports')->where('message', 'panne QA unique')->count());
    }

    public function test_les_reponses_prevues_sont_inchangees(): void
    {
        Route::get('api/v1/_qa/409', fn () => throw new SlotUnavailableException('Créneau déjà pris.'));
        Route::get('api/v1/_qa/modele', fn () => throw (new ModelNotFoundException)->setModel(User::class));
        Route::get('api/v1/_qa/policy', fn () => throw new AuthorizationException('non'));
        Route::get('api/v1/_qa/csrf', fn () => throw new TokenMismatchException);
        Route::get('api/v1/_qa/prete', fn () => throw new HttpResponseException(response()->json(['ok' => 'déjà prête'], 202)));
        Route::get('api/v1/_qa/429', fn () => abort(429));

        $this->getJson('/api/v1/_qa/409')->assertStatus(409)->assertExactJson(['message' => 'Créneau déjà pris.']);
        $this->getJson('/api/v1/_qa/modele')->assertNotFound()->assertJsonPath('message', 'Ressource introuvable.');
        $this->getJson('/api/v1/_qa/policy')->assertForbidden()->assertJsonPath('message', 'Accès refusé.');
        $this->getJson('/api/v1/_qa/csrf')->assertStatus(419)->assertJsonPath('message', 'Session expirée. Rechargez la page.');
        $this->getJson('/api/v1/_qa/prete')->assertStatus(202)->assertExactJson(['ok' => 'déjà prête']);
        $this->getJson('/api/v1/_qa/429')->assertStatus(429)->assertJsonPath('message', 'Trop de requêtes. Réessayez dans un instant.');
        $this->getJson('/api/v1/auth/me')->assertUnauthorized()->assertJsonPath('message', 'Non authentifié.');

        $caisse = User::factory()->create();
        $this->actingAs($caisse)->getJson('/api/v1/admin/hr/employees')->assertForbidden();
        // Aucune de ces réponses prévues n'est une panne : rien dans error_reports (le 409 métier non plus, dontReport)
        $this->assertSame([], DB::table('error_reports')->pluck('type')->all());
    }

    public function test_hors_api_le_filet_ne_s_applique_pas(): void
    {
        Route::get('_qa/panne-web', fn () => throw new RuntimeException('panne web'));
        $res = $this->get('/_qa/panne-web')->assertStatus(500);
        $this->assertStringNotContainsString('Une erreur inattendue est survenue', (string) $res->getContent());
    }

    /**
     * Les disques ont 'throw' => false et 'report' => false (config/filesystems.php) : Storage::delete() ne lève
     * JAMAIS d'exception, il renvoie false. Le try/catch + report() de destroyDocument ne s'exécute donc jamais et
     * une pièce d'identité restée sur le disque n'est signalée nulle part. Corrigé par App\Support\Files::deleteOrReport.
     */
    public function test_piece_rh_un_echec_du_disque_apres_suppression_est_signale(): void
    {
        $this->actingAs(tap(User::factory()->create())->assignRole('super_admin'));
        (new DemoHrSeeder)->run();
        Storage::fake('local');
        $employee = Employee::query()->orderBy('id')->firstOrFail();
        $id = $this->post("/api/v1/admin/hr/employees/{$employee->id}/documents", ['kind' => 'other', 'document' => UploadedFile::fake()->create('a.pdf', 10, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertCreated()->json('data.documents.0.id');
        $doc = EmployeeDocument::query()->findOrFail($id);

        $disk = \Mockery::mock(Filesystem::class);
        $disk->shouldReceive('delete')->andReturn(false); // comportement réel d'un échec avec 'throw' => false
        Storage::shouldReceive('disk')->andReturn($disk);

        $this->deleteJson("/api/v1/admin/hr/documents/{$doc->id}")->assertOk();
        $this->assertGreaterThan(0, DB::table('error_reports')->count(), 'le fichier orphelin doit être signalé');
    }
}
