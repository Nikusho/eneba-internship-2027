<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Banner artwork and placement (docs/HOMEPAGE.md § Banners).
 * - slug: stable key for seeding and artwork (existing rows are backfilled; the three original
 *   demo banners get the keys the seeder uses, so it updates them instead of adding copies).
 * - placement: 'hero' (the carousel) or 'side' (the two smaller banners).
 * - eyebrow: the short label above the title.
 * - image_variants: the responsive images [{ url, width, height, crop: 'wide' | 'narrow' }].
 */
return new class extends Migration
{
    private const KNOWN = [
        'Winter deals are here' => ['winter-deals', 'hero'],
        'New on the marketplace' => ['new-releases', 'hero'],
        'Indie gems' => ['indie-gems', 'side'],
    ];

    public function up(): void
    {
        Schema::table('banners', function (Blueprint $table) {
            $table->string('slug', 100)->nullable()->after('id');
            $table->string('placement', 10)->default('hero')->after('slug');
            $table->string('eyebrow', 40)->nullable()->after('placement');
            $table->jsonb('image_variants')->nullable()->after('image_url');
        });

        foreach (DB::table('banners')->orderBy('id')->get(['id', 'title']) as $row) {
            [$slug, $placement] = self::KNOWN[$row->title] ?? [Str::slug($row->title).'-'.$row->id, 'hero'];
            DB::table('banners')->where('id', $row->id)->update(['slug' => $slug, 'placement' => $placement]);
        }

        Schema::table('banners', function (Blueprint $table) {
            $table->string('slug', 100)->nullable(false)->change();
            $table->unique('slug');
        });
        DB::statement("ALTER TABLE banners ADD CONSTRAINT banners_placement_valid CHECK (placement IN ('hero', 'side'))");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE banners DROP CONSTRAINT IF EXISTS banners_placement_valid');
        Schema::table('banners', function (Blueprint $table) {
            $table->dropUnique(['slug']);
            $table->dropColumn(['slug', 'placement', 'eyebrow', 'image_variants']);
        });
    }
};
