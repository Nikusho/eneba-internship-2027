<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * PostgreSQL extensions used by product search (see docs/ARCHITECTURE.md):
 * - pg_trgm:  trigram similarity for typo-tolerant and partial-name search, plus GIN trigram indexes
 * - unaccent: accent-insensitive matching ("pokemon" finds "Pokémon")
 *
 * Runs first so every branch (development, test, production) gets them automatically.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');
        DB::statement('CREATE EXTENSION IF NOT EXISTS unaccent');
    }

    public function down(): void
    {
        DB::statement('DROP EXTENSION IF EXISTS unaccent');
        DB::statement('DROP EXTENSION IF EXISTS pg_trgm');
    }
};
