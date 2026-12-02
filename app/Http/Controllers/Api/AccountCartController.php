<?php

namespace App\Http\Controllers\Api;

use App\Checkout\CartQuote;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * The signed-in user's cart (docs/CHECKOUT.md § "Where the cart lives"). It stores only offers and
 * quantities: prices and stock always come from POST /api/cart/quote and are re-checked at checkout.
 * The user always comes from the session. Changes that could pass the line limit lock the user's
 * row first, so simultaneous requests run one after another (same approach as the wishlist).
 */
class AccountCartController extends Controller
{
    public const MAX_LINES = 20; // same as the browser cart and CartRequest

    /** GET /api/cart: { data: { items: [{ offer_id, quantity }] } }, oldest line first. */
    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => ['items' => $this->items($request->user()->id)]]);
    }

    /** PUT /api/cart/items/{offer} { quantity }: set the exact quantity (idempotent). */
    public function update(Request $request, int $offer): Response|JsonResponse
    {
        $quantity = (int) $request->validate(['quantity' => ['required', 'integer', 'min:1', 'max:'.CartQuote::MAX_QUANTITY]])['quantity'];
        $active = DB::table('offers')->join('products', 'products.id', '=', 'offers.product_id')
            ->where('offers.id', $offer)->where('offers.is_active', true)->where('products.is_active', true)->exists();
        $userId = $request->user()->id;

        $full = DB::transaction(function () use ($userId, $offer, $quantity, $active) {
            $this->lockUser($userId);
            $existing = DB::table('cart_items')->where('user_id', $userId)->where('offer_id', $offer)->exists();

            if (! $existing && ! $active) {
                abort(404, 'This offer is no longer available.');
            }
            if ($existing) {
                // Lines that became unavailable can still be changed or removed; the quote flags them.
                DB::table('cart_items')->where('user_id', $userId)->where('offer_id', $offer)->update(['quantity' => $quantity, 'updated_at' => now()]);

                return false;
            }
            if (DB::table('cart_items')->where('user_id', $userId)->count() >= self::MAX_LINES) {
                return true;
            }
            DB::table('cart_items')->insert(['user_id' => $userId, 'offer_id' => $offer, 'quantity' => $quantity, 'created_at' => now(), 'updated_at' => now()]);

            return false;
        });

        if ($full) {
            return response()->json(['message' => 'Your cart is full. Remove an item to add another.', 'code' => 'cart_full', 'limit' => self::MAX_LINES], 422);
        }

        return response()->noContent();
    }

    /** DELETE /api/cart/items/{offer}: remove a line (idempotent). */
    public function destroy(Request $request, int $offer): Response
    {
        DB::table('cart_items')->where('user_id', $request->user()->id)->where('offer_id', $offer)->delete();

        return response()->noContent();
    }

    /**
     * POST /api/cart/merge { items }: move a guest cart into the account after logging in.
     *
     * For an offer in both carts the higher quantity wins, so sending the same merge twice (a lost
     * response, a retry) gives the same cart. Lines keep the account's existing ones first; new
     * ones are added until the 20-line limit. Quantities are capped at 10. Offers that don't exist
     * or aren't on sale are left out. Everything left out is reported, so the user can be told.
     */
    public function merge(Request $request): JsonResponse
    {
        $input = $request->validate([
            'items' => ['present', 'array', 'max:'.self::MAX_LINES],
            'items.*.offer_id' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ])['items'];
        $userId = $request->user()->id;
        $available = DB::table('offers')->join('products', 'products.id', '=', 'offers.product_id')
            ->whereIn('offers.id', array_column($input, 'offer_id'))->where('offers.is_active', true)->where('products.is_active', true)
            ->pluck('offers.id')->flip();

        $report = DB::transaction(function () use ($userId, $input, $available) {
            $this->lockUser($userId);
            $current = DB::table('cart_items')->where('user_id', $userId)->pluck('quantity', 'offer_id');
            $report = ['not_added' => [], 'reduced' => [], 'unavailable' => []];
            $lines = $current->count();

            foreach ($input as $item) {
                $offer = (int) $item['offer_id'];
                $wanted = (int) $item['quantity'];
                $quantity = min($wanted, CartQuote::MAX_QUANTITY);
                if ($wanted > $quantity) {
                    $report['reduced'][] = $offer;
                }

                if ($current->has($offer)) {
                    if ($quantity > $current[$offer]) {
                        DB::table('cart_items')->where('user_id', $userId)->where('offer_id', $offer)->update(['quantity' => $quantity, 'updated_at' => now()]);
                    }
                } elseif (! $available->has($offer)) {
                    $report['unavailable'][] = $offer;
                } elseif ($lines >= self::MAX_LINES) {
                    $report['not_added'][] = $offer;
                } else {
                    DB::table('cart_items')->insert(['user_id' => $userId, 'offer_id' => $offer, 'quantity' => $quantity, 'created_at' => now(), 'updated_at' => now()]);
                    $lines++;
                }
            }

            return $report;
        });

        return response()->json(['data' => ['items' => $this->items($userId)] + $report]);
    }

    /** @return list<array{offer_id: int, quantity: int}> */
    private function items(int $userId): array
    {
        return DB::table('cart_items')->where('user_id', $userId)->orderBy('id')->get(['offer_id', 'quantity'])
            ->map(fn ($row) => ['offer_id' => (int) $row->offer_id, 'quantity' => (int) $row->quantity])->all();
    }

    private function lockUser(int $userId): void
    {
        DB::table('users')->where('id', $userId)->lockForUpdate()->first();
    }
}
