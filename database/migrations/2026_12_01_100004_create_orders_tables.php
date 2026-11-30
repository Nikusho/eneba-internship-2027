<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Orders are created only by a successful checkout, in one transaction (see docs/ARCHITECTURE.md §3),
 * so every order is paid. Prices, titles and seller names are copied onto the items at purchase time.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->ulid('reference')->unique(); // used in URLs instead of the guessable id
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('status', 20)->default('paid');
            $table->char('currency', 3)->default('EUR');
            $table->integer('subtotal_cents');
            $table->integer('total_cents');
            $table->string('payment_provider', 32)->default('simulated');
            $table->string('payment_reference', 64)->unique();
            // Idempotency: a repeated checkout request with the same key returns this order.
            $table->uuid('idempotency_key');
            $table->char('request_hash', 64); // SHA-256 of the cart, to reject a key reused with a different cart
            $table->timestamp('paid_at');
            $table->timestamps();

            $table->unique(['user_id', 'idempotency_key']);
            $table->index(['user_id', 'created_at']); // order history, newest first
        });

        DB::statement("ALTER TABLE orders ADD CONSTRAINT orders_status_valid CHECK (status IN ('paid'))");
        DB::statement('ALTER TABLE orders ADD CONSTRAINT orders_amounts_non_negative CHECK (subtotal_cents >= 0 AND total_cents >= 0)');

        Schema::create('order_items', function (Blueprint $table) {
            $table->id();
            // cascadeOnDelete: items are part of their order. restrictOnDelete: a sold offer can't be deleted.
            $table->foreignId('order_id')->index()->constrained()->cascadeOnDelete();
            $table->foreignId('offer_id')->index()->constrained()->restrictOnDelete();
            $table->string('product_title');
            $table->string('seller_name', 100);
            $table->integer('unit_price_cents');
            $table->integer('quantity');
            $table->integer('line_total_cents');
            $table->timestamps();

            // Target of product_keys' composite foreign key: lets the database guarantee that a
            // sold key belongs to an order item for the same offer.
            $table->unique(['id', 'offer_id']);
        });

        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_unit_price_positive CHECK (unit_price_cents > 0)');
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_quantity_positive CHECK (quantity > 0)');
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_line_total_matches CHECK (line_total_cents = unit_price_cents * quantity)');
    }

    public function down(): void
    {
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
    }
};
