<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Sessions ended by logout (docs/AUTH.md § Logout). A request still in flight when the user logs out
 * can save the old session again and send its cookie back; a session ID listed here can never
 * authenticate again. Only a SHA-256 hash of the ID is stored. Rows expire after the session lifetime.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('revoked_sessions', function (Blueprint $table) {
            $table->char('id_hash', 64)->primary();
            $table->timestamp('revoked_at');
            $table->timestamp('expires_at')->index(); // pruned on later logouts
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('revoked_sessions');
    }
};
