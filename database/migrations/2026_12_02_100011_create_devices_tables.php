<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Device compatibility (docs/COMPATIBILITY.md), the same shape as genres: a lookup table and a
 * link table, so each product edition can list several verified devices (or none).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('devices', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 50)->unique();
            $table->string('name', 50);
            $table->smallInteger('position')->default(0); // display order: PC systems, then consoles
            $table->timestamps();
        });

        Schema::create('product_device', function (Blueprint $table) {
            // cascadeOnDelete: a link belongs to both its product and its device.
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('device_id')->index()->constrained()->cascadeOnDelete();
            $table->primary(['product_id', 'device_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_device');
        Schema::dropIfExists('devices');
    }
};
