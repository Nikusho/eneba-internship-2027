<?php

namespace App\Checkout;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\ProductKey;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * The checkout (docs/CHECKOUT.md, docs/ARCHITECTURE.md §3). One database transaction:
 * re-price the cart, lock keys, take the (simulated) payment, create the paid order,
 * mark the keys sold. Any failure rolls everything back.
 */
final class CheckoutService
{
    public function __construct(private readonly PaymentGateway $payments) {}

    /**
     * @param  list<array{offer_id: int, quantity: int}>  $items
     * @param  bool  $keepCart  Buy now: leave the user's saved cart untouched (docs/CHECKOUT.md § Buy now)
     * @return array{0: Order, 1: bool} the order, and whether it was created by this call
     *                                  (false = a repeated request with the same idempotency key)
     */
    public function checkout(User $user, string $idempotencyKey, array $items, int $expectedTotalCents, bool $keepCart = false): array
    {
        $requestHash = self::hash($items, $expectedTotalCents);

        // 1. Same key again (double-click, retry): return the order it already created.
        if ($existing = $this->existingOrder($user, $idempotencyKey, $requestHash)) {
            return [$existing, false];
        }

        try {
            $order = DB::transaction(fn () => $this->placeOrder($user, $idempotencyKey, $requestHash, $items, $expectedTotalCents, $keepCart));
        } catch (UniqueConstraintViolationException) {
            // 2. Two identical requests arrived at the same moment: both passed step 1, and the database's
            //    unique (user_id, idempotency_key) let only one insert win. Return the winner's order.
            $existing = $this->existingOrder($user, $idempotencyKey, $requestHash);
            if (! $existing) {
                throw new CheckoutRejected('checkout_conflict', 'Please try again.', 409);
            }

            return [$existing, false];
        }

        return [$order, true];
    }

    private function placeOrder(User $user, string $idempotencyKey, string $requestHash, array $items, int $expectedTotalCents, bool $keepCart): Order
    {
        // a) Current prices and stock, with the offer rows locked so prices can't change mid-checkout.
        $quote = CartQuote::build($items, lock: true);
        if ($quote['has_problems']) {
            throw new CheckoutRejected('cart_changed', 'Some items are no longer available in the quantity you chose.', 409, $quote);
        }
        // b) Never charge a price the buyer didn't see.
        if ($quote['total_cents'] !== $expectedTotalCents) {
            throw new CheckoutRejected('price_changed', 'Prices changed since you last saw your cart. Please review the new total.', 409, $quote);
        }

        // c) Reserve the exact keys. SKIP LOCKED: keys another checkout is holding are skipped, never
        //    shared, so the same key can't be sold twice, and buyers don't wait on each other.
        $keysByOffer = [];
        foreach ($quote['lines'] as $line) {
            $keyIds = ProductKey::query()
                ->where('offer_id', $line['offer_id'])
                ->where('status', ProductKey::STATUS_AVAILABLE)
                ->orderBy('id')
                ->limit($line['quantity'])
                ->lock('for update skip locked')
                ->pluck('id');

            if ($keyIds->count() < $line['quantity']) {
                throw new CheckoutRejected('insufficient_stock', 'Someone else just bought the last keys of an item in your cart.', 409, CartQuote::build($items));
            }
            $keysByOffer[$line['offer_id']] = $keyIds;
        }

        // d) Payment. A decline throws and rolls back everything above.
        $paymentReference = $this->payments->charge($quote['total_cents'], 'EUR', 'Marketplace demo order');

        // e) The order, its items (with prices copied), and the keys marked sold.
        $order = Order::create([
            'user_id' => $user->id,
            'status' => Order::STATUS_PAID,
            'currency' => 'EUR',
            'subtotal_cents' => $quote['total_cents'],
            'total_cents' => $quote['total_cents'],
            'payment_provider' => 'simulated',
            'payment_reference' => $paymentReference,
            'idempotency_key' => $idempotencyKey,
            'request_hash' => $requestHash,
            'paid_at' => now(),
        ]);

        foreach ($quote['lines'] as $line) {
            $item = OrderItem::create([
                'order_id' => $order->id,
                'offer_id' => $line['offer_id'],
                'product_title' => $line['product']['title'],
                'seller_name' => $line['seller']['name'],
                'unit_price_cents' => $line['unit_price_cents'],
                'quantity' => $line['quantity'],
                'line_total_cents' => $line['line_total_cents'],
            ]);
            ProductKey::whereIn('id', $keysByOffer[$line['offer_id']])->update([
                'status' => ProductKey::STATUS_SOLD,
                'order_item_id' => $item->id,
                'sold_at' => now(),
                'updated_at' => now(),
            ]);
        }

        // f) The purchased lines leave the account's cart, in the same transaction: a failed
        //    checkout keeps them, and a replayed request (same Idempotency-Key) never gets here.
        //    Buy now leaves the cart alone, even when the same offer is in it.
        if (! $keepCart) {
            DB::table('cart_items')->where('user_id', $user->id)->whereIn('offer_id', array_column($quote['lines'], 'offer_id'))->delete();
        }

        return $order;
    }

    private function existingOrder(User $user, string $idempotencyKey, string $requestHash): ?Order
    {
        $order = Order::where('user_id', $user->id)->where('idempotency_key', $idempotencyKey)->first();
        if ($order && $order->request_hash !== $requestHash) {
            throw new CheckoutRejected('idempotency_key_reused', 'This checkout key was already used for a different cart.', 422);
        }

        return $order;
    }

    /** Fingerprint of the request: same items (in any order) + same expected total = same request. */
    private static function hash(array $items, int $expectedTotalCents): string
    {
        $normalised = collect($items)->sortBy('offer_id')->map(fn ($i) => [$i['offer_id'], $i['quantity']])->values()->all();

        return hash('sha256', json_encode([$normalised, $expectedTotalCents]));
    }
}
