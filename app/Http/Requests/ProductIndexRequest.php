<?php

namespace App\Http\Requests;

use App\Catalog\ProductCatalog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Query parameters of GET /api/products. Prices are in cents. See docs/API.md.
 */
class ProductIndexRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:100'],
            'platform' => ['array', 'max:20'],
            'platform.*' => ['string', 'max:100'],
            'region' => ['array', 'max:20'],
            'region.*' => ['string', 'max:100'],
            'genre' => ['array', 'max:20'],
            'genre.*' => ['string', 'max:100'],
            'price_min' => ['nullable', 'integer', 'min:0'],
            'price_max' => ['nullable', 'integer', 'min:0'],
            'in_stock' => ['nullable', 'boolean'],
            // Only the offered options, so the API and the store URL accept exactly the same values.
            'discount_min' => ['nullable', 'integer', Rule::in(ProductCatalog::DISCOUNT_OPTIONS)],
            // A seller's own catalog (docs/SELLERS.md); unknown sellers are refused.
            'seller' => ['nullable', 'string', 'max:100', Rule::exists('sellers', 'slug')],
            'sort' => ['nullable', Rule::in(ProductCatalog::SORTS)],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:'.ProductCatalog::MAX_PER_PAGE],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator) {
                $min = $this->input('price_min');
                $max = $this->input('price_max');
                if (is_numeric($min) && is_numeric($max) && (int) $max < (int) $min) {
                    $validator->errors()->add('price_max', 'The maximum price must be greater than or equal to the minimum price.');
                }
            },
        ];
    }

    public function perPage(): int
    {
        return (int) ($this->validated('per_page') ?? ProductCatalog::DEFAULT_PER_PAGE);
    }
}
