<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Fictional sellers and their offers. An offer is one seller's price for one product.
 * Stock is not stored: it is the number of the offer's keys with status 'available'.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sellers', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100)->unique();
            $table->string('slug', 100)->unique();
            $table->decimal('rating', 3, 2)->default(0); // 0.00–5.00
            $table->integer('reviews_count')->default(0);
            $table->boolean('is_verified')->default(false);
            $table->timestamps();
        });

        DB::statement('ALTER TABLE sellers ADD CONSTRAINT sellers_rating_range CHECK (rating BETWEEN 0 AND 5)');
        DB::statement('ALTER TABLE sellers ADD CONSTRAINT sellers_reviews_count_non_negative CHECK (reviews_count >= 0)');

        Schema::create('offers', function (Blueprint $table) {
            $table->id();
            // restrictOnDelete: products and sellers with offers (and therefore order history) can't be deleted.
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->foreignId('seller_id')->index()->constrained()->restrictOnDelete();
            $table->integer('price_cents');
            $table->char('currency', 3)->default('EUR');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            // One offer per seller per product. Also serves lookups by product_id.
            $table->unique(['product_id', 'seller_id']);
        });

        DB::statement('ALTER TABLE offers ADD CONSTRAINT offers_price_positive CHECK (price_cents > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('offers');
        Schema::dropIfExists('sellers');
    }
};
