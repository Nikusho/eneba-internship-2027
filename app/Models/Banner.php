<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/** A homepage banner (docs/HOMEPAGE.md § Banners): 'hero' carousel slide or 'side' banner. */
#[Fillable([
    'slug', 'placement', 'eyebrow', 'title', 'subtitle', 'cta_label', 'cta_url',
    'image_url', 'image_variants', 'image_source_url', 'image_license',
    'position', 'is_active', 'starts_at', 'ends_at',
])]
class Banner extends Model
{
    public const PLACEMENT_HERO = 'hero';

    public const PLACEMENT_SIDE = 'side';

    protected static function booted(): void
    {
        // A stable key is required; derive one from the title when none is given.
        static::creating(function (Banner $banner) {
            $banner->slug ??= Str::slug($banner->title).'-'.Str::lower(Str::random(6));
        });
    }

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'is_active' => 'boolean',
            'image_variants' => 'array',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
        ];
    }
}
