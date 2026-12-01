<?php

namespace App\Http\Requests;

use App\Checkout\CartQuote;
use Illuminate\Foundation\Http\FormRequest;

/** A cart as sent by the browser: { items: [{ offer_id, quantity }] } (+ expected_total_cents for checkout). */
class CartRequest extends FormRequest
{
    public function rules(): array
    {
        $rules = [
            'items' => ['required', 'array', 'min:1', 'max:20'],
            'items.*.offer_id' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:'.CartQuote::MAX_QUANTITY],
        ];
        if ($this->routeIs('api.checkout')) {
            $rules['expected_total_cents'] = ['required', 'integer', 'min:0'];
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
}
