<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * One block in the homepage layout. Its content comes from the block type's own endpoint.
 */
#[Fillable(['type', 'title', 'position', 'is_active', 'settings'])]
class HomeBlock extends Model
{
    public const TYPE_BANNER = 'banner';

    public const TYPE_BEST_SELLERS = 'best_sellers';

    public const TYPE_DEALS = 'deals';

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'is_active' => 'boolean',
            'settings' => 'array',
        ];
    }
}
