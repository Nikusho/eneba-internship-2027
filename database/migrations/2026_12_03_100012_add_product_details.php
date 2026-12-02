<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Product details (docs/PRODUCT_DETAILS.md): gameplay features and verified console facts on
 * products, and PC system requirements per platform and tier. Additive only: existing columns
 * keep their data (products.description is already `text`).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->jsonb('features')->nullable();        // list of short strings
            $table->jsonb('console_details')->nullable(); // list of {label, value}
        });

        Schema::create('system_requirements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->string('platform', 10); // windows | macos | linux
            $table->string('tier', 12);     // minimum | recommended
            $table->string('os', 255)->nullable();
            $table->string('processor', 255)->nullable();
            $table->string('memory', 100)->nullable();
            $table->string('graphics', 255)->nullable();
            $table->string('directx', 50)->nullable();
            $table->string('storage', 100)->nullable();
            $table->string('notes', 500)->nullable();
            $table->timestamps();
            $table->unique(['product_id', 'platform', 'tier']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('system_requirements');
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn(['features', 'console_details']);
        });
    }
};
