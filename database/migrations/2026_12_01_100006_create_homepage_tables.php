<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Homepage: home_blocks is the layout (which blocks, in which order). Each block type reads its content
 * from its own source: banners from the banners table, best sellers from orders, deals from offers.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('home_blocks', function (Blueprint $table) {
            $table->id();
            $table->string('type', 32);
            $table->string('title');
            $table->smallInteger('position');
            $table->boolean('is_active')->default(true);
            $table->jsonb('settings')->nullable(); // e.g. {"limit": 8, "days": 30}
            $table->timestamps();
        });

        DB::statement("ALTER TABLE home_blocks ADD CONSTRAINT home_blocks_type_valid CHECK (type IN ('banner', 'best_sellers', 'deals'))");

        Schema::create('banners', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->string('subtitle')->nullable();
            $table->string('cta_label', 50)->nullable();
            $table->string('cta_url', 2048)->nullable();
            $table->string('image_url', 2048)->nullable();
            $table->string('image_source_url', 2048)->nullable();
            $table->string('image_license', 100)->nullable();
            $table->smallInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->timestamps();
        });

        DB::statement('ALTER TABLE banners ADD CONSTRAINT banners_schedule_valid CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at)');
    }

    public function down(): void
    {
        Schema::dropIfExists('banners');
        Schema::dropIfExists('home_blocks');
    }
};
