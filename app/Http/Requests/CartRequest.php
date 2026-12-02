<?php

namespace App\Http\Requests;

use App\Checkout\CartQuote;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * A cart as sent by the browser: { items: [{ offer_id, quantity }] } (+ expected_total_cents for checkout).
 * Checkout also takes `source`: 'cart' (default) or 'buy_now', an express checkout of exactly one
 * offer that leaves the user's cart untouched (docs/CHECKOUT.md § Buy now).
 */
class CartRequest extends FormRequest
{
    public function rules(): array
    {
        $buyNow = $this->routeIs('api.checkout') && $this->input('source') === 'buy_now';
        $rules = [
            'items' => ['required', 'array', 'min:1', 'max:'.($buyNow ? 1 : 20)],
            'items.*.offer_id' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:'.CartQuote::MAX_QUANTITY],
        ];
        if ($this->routeIs('api.checkout')) {
            $rules['expected_total_cents'] = ['required', 'integer', 'min:0'];
            $rules['source'] = ['nullable', Rule::in(['cart', 'buy_now'])];
        }

        return $rules;
    }

    /** @return list<array{offer_id: int, quantity: int}> */
    public function items(): array
    {
        return array_map(
            fn ($item) => ['offer_id' => (int) $item['offer_id'], 'quantity' => (int) $item['quantity']],
            $this->validated('items'),
        );
    }

    /** Buy now: an express checkout of one offer that leaves the cart alone. */
    public function isBuyNow(): bool
    {
        return $this->validated('source') === 'buy_now';
    }
}
