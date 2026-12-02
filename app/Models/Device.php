<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

/** A device or operating system a product works on (docs/COMPATIBILITY.md). */
#[Fillable(['slug', 'name', 'position'])]
class Device extends Model
{
    protected function casts(): array
    {
        return ['position' => 'integer'];
    }

    /** @return BelongsToMany<Product, $this> */
    public function products(): BelongsToMany
    {
        return $this->belongsToMany(Product::class, 'product_device');
    }
}
