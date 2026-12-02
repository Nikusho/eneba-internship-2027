<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Minimum or recommended PC requirements of a product on one platform (docs/PRODUCT_DETAILS.md). */
class SystemRequirement extends Model
{
    public const PLATFORMS = ['windows', 'macos', 'linux'];

    public const TIERS = ['minimum', 'recommended'];

    public const FIELDS = ['os', 'processor', 'memory', 'graphics', 'directx', 'storage', 'notes'];

    protected $guarded = ['id'];
}
