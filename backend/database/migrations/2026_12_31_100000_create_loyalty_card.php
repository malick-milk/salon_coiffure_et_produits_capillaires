<?php

use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;

/**
 * CARTE DE FIDÉLITÉ DES RESSERRAGES (docs/16_FIDELITE.md, règles validées le 30 décembre 2026,
 * maquettes validées le 31 décembre 2026) : 3 resserrages terminés, le 4e offert.
 *
 * - services.loyalty_eligible : prestations qui donnent un tampon (les deux resserrages au départ).
 * - bookings.loyalty_discount : montant offert par la carte (le rendez-vous offert a price = 0).
 * - loyalty_stamps : REGISTRE des tampons. On ajoute des lignes, on n'en modifie jamais : le solde est la somme
 *   des delta, et l'historique sert à la cliente (« Voir mes tampons »), au journal et à l'analyse.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('services', function (Blueprint $table) {
            $table->boolean('loyalty_eligible')->default(false)->after('price');
        });
        DB::table('services')->whereIn('slug', ['resserrage-twist', 'resserrage-micro-twist'])->update(['loyalty_eligible' => true]);

        Schema::table('bookings', function (Blueprint $table) {
            $table->unsignedInteger('loyalty_discount')->default(0)->after('price');
        });

        // Resserrage offert appliqué et pas encore fait : noté SUR LA FICHE de la cliente, que chaque écriture verrouille.
        // Une ligne verrouillée se lit toujours à jour : deux postes ne peuvent pas offrir deux resserrages (bug QA du 31/12).
        Schema::table('customers', function (Blueprint $table) {
            $table->foreignId('loyalty_reward_booking_id')->nullable()->constrained('bookings')->nullOnDelete();
        });

        Schema::create('loyalty_stamps', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_id')->constrained()->cascadeOnDelete(); // compte supprimé : ses tampons aussi (loi 2008-12)
            $table->foreignId('booking_id')->nullable()->constrained()->nullOnDelete();
            $table->enum('kind', ['earned', 'redeemed', 'expired', 'adjust_add', 'adjust_remove']);
            $table->smallInteger('delta');
            $table->string('reason', 255)->nullable();                                       // motif d'une correction
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete(); // qui a corrigé
            $table->timestamp('created_at')->useCurrent();
            $table->unique(['booking_id', 'kind']); // un seul tampon (et un seul retrait) par rendez-vous, même en cas de double clic
            $table->index(['customer_id', 'id']);
        });

        // Nouvelle permission « loyalty.adjust » (propriétaire seulement) : rôles resynchronisés comme le 29 décembre 2026
        (new RolesAndPermissionsSeeder)->run();
    }

    public function down(): void
    {
        Schema::dropIfExists('loyalty_stamps');
        Schema::table('customers', fn (Blueprint $table) => $table->dropConstrainedForeignId('loyalty_reward_booking_id'));
        Schema::table('bookings', fn (Blueprint $table) => $table->dropColumn('loyalty_discount'));
        Schema::table('services', fn (Blueprint $table) => $table->dropColumn('loyalty_eligible'));
        // La permission disparaît aussi (rôles et cache de spatie)
        Permission::query()->where('name', 'loyalty.adjust')->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
