<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Inventory: one row per fictional digital key. A key is either available, or sold and linked to
 * exactly one order item. Checkout locks available keys with FOR UPDATE SKIP LOCKED.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_keys', function (Blueprint $table) {
            $table->id();
            $table->foreignId('offer_id')->constrained()->restrictOnDelete();
            $table->string('code', 64)->unique(); // a key code exists only once, across all offers
            $table->string('status', 16)->default('available');
            $table->foreignId('order_item_id')->nullable();
            $table->timestamp('sold_at')->nullable();
            $table->timestamps();

            $table->index('offer_id'); // all keys of an offer (counts, admin queries)
            // Covers the composite foreign key below, and lookups of an order item's keys.
            $table->index(['order_item_id', 'offer_id']);

            // Composite foreign key: a sold key must point at an order item FOR THE SAME OFFER.
            // While order_item_id is NULL (available key) Postgres doesn't check it (MATCH SIMPLE).
            // restrictOnDelete: an order item can't be deleted while keys reference it.
            $table->foreign(['order_item_id', 'offer_id'], 'product_keys_order_item_same_offer_foreign')
                ->references(['id', 'offer_id'])->on('order_items')
                ->restrictOnDelete();
        });

        DB::statement("ALTER TABLE product_keys ADD CONSTRAINT product_keys_status_valid CHECK (status IN ('available', 'sold'))");
        // Inventory consistency: available keys belong to no order; sold keys always record the order item and time.
        DB::statement(<<<'SQL'
            ALTER TABLE product_keys ADD CONSTRAINT product_keys_sale_consistent CHECK (
                (status = 'available' AND order_item_id IS NULL AND sold_at IS NULL)
             OR (status = 'sold' AND order_item_id IS NOT NULL AND sold_at IS NOT NULL)
            )
            SQL);
        // Partial index for the two hot queries: stock counts and key allocation
        // (WHERE offer_id = ? AND status = 'available' ORDER BY id LIMIT n FOR UPDATE SKIP LOCKED).
        DB::statement("CREATE INDEX product_keys_available_idx ON product_keys (offer_id, id) WHERE status = 'available'");
    }

    public function down(): void
    {
        Schema::dropIfExists('product_keys');
    }
};
