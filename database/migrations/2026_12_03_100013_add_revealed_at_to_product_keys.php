<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * "Display key" (docs/CHECKOUT.md § Key reveal): when the buyer first displayed each sold key.
 * Set once by POST /api/orders/{reference}/items/{line}/keys and never overwritten. Additive and
 * nullable, so it is safe while older code is still running.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_keys', function (Blueprint $table) {
            $table->timestamp('revealed_at')->nullable()->after('sold_at');
        });
        // Only a sold key can have been displayed to a buyer.
        DB::statement("ALTER TABLE product_keys ADD CONSTRAINT product_keys_revealed_only_when_sold CHECK (revealed_at IS NULL OR status = 'sold')");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE product_keys DROP CONSTRAINT IF EXISTS product_keys_revealed_only_when_sold');
        Schema::table('product_keys', function (Blueprint $table) {
            $table->dropColumn('revealed_at');
        });
    }
};
