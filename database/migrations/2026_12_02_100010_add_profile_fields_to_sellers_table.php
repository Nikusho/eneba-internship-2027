<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Seller profiles (docs/SELLERS.md): when the seller joined, and a short description.
 * Sales and offer counts aren't stored: the API calculates them from orders and offers.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sellers', function (Blueprint $table) {
            $table->date('member_since')->nullable()->after('is_verified');
            $table->string('about', 300)->nullable()->after('member_since');
        });
    }

    public function down(): void
    {
        Schema::table('sellers', function (Blueprint $table) {
            $table->dropColumn(['member_since', 'about']);
        });
    }
};
