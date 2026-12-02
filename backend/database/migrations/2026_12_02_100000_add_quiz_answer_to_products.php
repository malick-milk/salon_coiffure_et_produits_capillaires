<?php

use App\Support\Quiz;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * QUESTIONNAIRE RELIÉ DEPUIS L'ERP (2 décembre 2026) : products.quiz_answer = la réponse qui propose cette gamme.
 * Unique : une réponse ne propose qu'une gamme. Les gammes reliées avant par leur adresse sont reprises.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('quiz_answer', 20)->nullable()->unique()->after('is_bundle');
        });
        foreach (Quiz::LEGACY_SLUGS as $slug => $answer) {
            DB::table('products')->where('slug', $slug)->where('is_bundle', true)->whereNull('deleted_at')->update(['quiz_answer' => $answer]);
        }
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropUnique(['quiz_answer']);
            $table->dropColumn('quiz_answer');
        });
    }
};
