<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The signed-in user's cart (docs/CHECKOUT.md, decision D11). Only offers and quantities: prices
 * always come from the quote and are re-checked at checkout. Guests keep a cart in the browser.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cart_items', function (Blueprint $table) {
            $table->id();
            // cascadeOnDelete: a cart belongs to its user; offers are never deleted once sold.
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('offer_id')->index()->constrained()->cascadeOnDelete();
            $table->smallInteger('quantity');
            $table->timestamps();

            $table->unique(['user_id', 'offer_id']);
        });

        // Same limit as the API and the browser cart.
        DB::statement('ALTER TABLE cart_items ADD CONSTRAINT cart_items_quantity_range CHECK (quantity BETWEEN 1 AND 10)');
    }

    public function down(): void
    {
        Schema::dropIfExists('cart_items');
    }
};
