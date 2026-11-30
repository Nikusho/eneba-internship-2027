<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A product is one edition of a game: game + platform + region (e.g. "Elden Ring (PC) Steam Key GLOBAL").
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('title');
            // Lowercase, accent-free copy of the title, kept in sync by the Product model. Used for fuzzy search.
            $table->string('search_text');
            $table->text('description');
            // restrictOnDelete: a platform or region can't be deleted while products use it.
            $table->foreignId('platform_id')->index()->constrained()->restrictOnDelete();
            $table->foreignId('region_id')->index()->constrained()->restrictOnDelete();
            $table->string('publisher')->nullable();
            $table->string('developer')->nullable();
            $table->date('release_date')->nullable()->index();
            // Recommended retail price in cents (EUR). The reference for deal discounts.
            $table->integer('retail_price_cents');
            // Placeholder images until the authorised assets are reviewed; source and licence recorded per image.
            $table->string('cover_image_url', 2048)->nullable();
            $table->string('image_source_url', 2048)->nullable();
            $table->string('image_license', 100)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        DB::statement('ALTER TABLE products ADD CONSTRAINT products_retail_price_positive CHECK (retail_price_cents > 0)');
        // Trigram index: typo-tolerant and partial-name search on the normalised title.
        DB::statement('CREATE INDEX products_search_text_trgm_idx ON products USING gin (search_text gin_trgm_ops)');

        Schema::create('product_genre', function (Blueprint $table) {
            // cascadeOnDelete: the link rows belong to the product/genre and go with them.
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('genre_id')->index()->constrained()->cascadeOnDelete();
            $table->primary(['product_id', 'genre_id']); // also serves lookups by product_id
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_genre');
        Schema::dropIfExists('products');
    }
};
