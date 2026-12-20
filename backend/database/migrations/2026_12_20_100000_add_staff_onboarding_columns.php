<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Nouvel employé et absences des coiffeuses (maquettes validées le 20 décembre 2026) :
 * - users.must_change_password : le mot de passe provisoire se change à la première connexion ;
 * - employees.job : le métier choisi (coiffeuse, caissière, analyste…), le poste du contrat reste un texte libre ;
 * - stylist_time_off.created_by : qui a déclaré l'absence (le motif, lui, reste dans l'ERP) ;
 * - stylist_time_off.batch : les lignes d'UNE déclaration (« du 2 au 4, de 9 h à 12 h » = 3 lignes) s'affichent et se retirent ensemble.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('must_change_password')->default(false)->after('is_active');
        });
        Schema::table('employees', function (Blueprint $table) {
            $table->string('job', 30)->nullable()->after('last_name');
        });
        Schema::table('stylist_time_off', function (Blueprint $table) {
            $table->foreignId('created_by')->nullable()->after('reason')->constrained('users')->nullOnDelete();
            $table->uuid('batch')->nullable()->after('created_by')->index();
        });
    }

    public function down(): void
    {
        Schema::table('stylist_time_off', function (Blueprint $table) {
            $table->dropColumn('batch');
            $table->dropConstrainedForeignId('created_by');
        });
        Schema::table('employees', fn (Blueprint $table) => $table->dropColumn('job'));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('must_change_password'));
    }
};
