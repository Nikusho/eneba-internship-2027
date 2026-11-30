<?php

namespace Database\Seeders;

use App\Models\Order;
use App\Models\ProductKey;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Ramsey\Uuid\Uuid;

/**
 * Synthetic purchase history for fictional demo buyers, so "best sellers" has data.
 *
 * Repeatable and append-only: each demo order has a fixed idempotency key. An order that
 * already exists is skipped entirely; existing orders (demo or real) are never updated or
 * deleted. A planned order is skipped if there isn't enough stock left for it.
 */
class DemoOrderSeeder extends Seeder
{
    /** Fictional buyers. They can't sign in: their passwords are random and never stored anywhere. */
    private const BUYERS = 5;

    /**
     * [buyer number, days ago, [[product slug, quantity], ...]]
     * Most orders are within the last 30 days (the best-sellers window).
     */
    private const ORDERS = [
        [1, 2, [['elden-ring-steam-global', 1]]],
        [2, 3, [['elden-ring-steam-global', 2]]],
        [3, 5, [['elden-ring-steam-global', 1], ['hades-steam-global', 1]]],
        [4, 6, [['baldurs-gate-3-steam-global', 1]]],
        [5, 8, [['baldurs-gate-3-steam-global', 1]]],
        [1, 9, [['cyberpunk-2077-steam-global', 1]]],
        [2, 11, [['cyberpunk-2077-steam-global', 1], ['the-witcher-3-wild-hunt-steam-global', 1]]],
        [3, 12, [['pokemon-scarlet-nintendo-eshop-eu', 1]]],
        [4, 14, [['the-legend-of-zelda-tears-of-the-kingdom-nintendo-eshop-eu', 1]]],
        [5, 15, [['ea-sports-fc-25-ea-app-global', 2]]],
        [1, 17, [['stardew-valley-steam-global', 1]]],
        [2, 19, [['god-of-war-ragnarok-playstation-eu', 1]]],
        [3, 21, [['hogwarts-legacy-steam-global', 1]]],
        [4, 24, [['red-dead-redemption-2-steam-global', 1]]],
        [5, 27, [['hollow-knight-steam-global', 1], ['celeste-steam-global', 1]]],
        [1, 45, [['grand-theft-auto-v-steam-global', 1]]],
        [2, 60, [['sid-meiers-civilization-vi-steam-global', 1]]],
    ];

    public function run(): void
    {
        $buyerIds = $this->ensureBuyers();
        $existing = DB::table('orders')->whereIn('user_id', $buyerIds)->pluck('idempotency_key')->flip();

        // Cheapest active offer per product (one query), with its stock. Used to pick offers.
        $offers = DB::table('offers')
            ->join('products', 'products.id', '=', 'offers.product_id')
            ->join('sellers', 'sellers.id', '=', 'offers.seller_id')
            ->where('offers.is_active', true)
            ->select('offers.id', 'offers.price_cents', 'products.slug', 'products.title', 'sellers.name as seller_name')
            ->selectRaw("(select count(*) from product_keys k where k.offer_id = offers.id and k.status = 'available') as stock")
            ->orderBy('offers.price_cents')->orderBy('offers.id')
            ->get()->groupBy('slug');

        foreach (self::ORDERS as $n => [$buyer, $daysAgo, $lines]) {
            $idempotencyKey = Uuid::uuid5(Uuid::NAMESPACE_URL, 'demo-order:'.($n + 1))->toString();
            if (isset($existing[$idempotencyKey])) {
                continue; // already seeded: never modified
            }
            $this->createOrder($buyerIds[$buyer - 1], $idempotencyKey, $n + 1, $daysAgo, $lines, $offers);
        }
    }

    /** @return list<int> */
    private function ensureBuyers(): array
    {
        $rows = [];
        for ($i = 1; $i <= self::BUYERS; $i++) {
            $rows[] = [
                'name' => "Demo Buyer {$i}",
                'email' => "demo-buyer-{$i}@example.test",
                'password' => bcrypt(Str::random(40)),
                'created_at' => now(), 'updated_at' => now(),
            ];
        }
        DB::table('users')->insertOrIgnore($rows); // existing users are left untouched

        return DB::table('users')->whereIn('email', array_column($rows, 'email'))->orderBy('email')->pluck('id')->all();
    }

    /** @param list<array{0: string, 1: int}> $lines */
    private function createOrder(int $userId, string $idempotencyKey, int $number, int $daysAgo, array $lines, $offers): void
    {
        DB::transaction(function () use ($userId, $idempotencyKey, $number, $daysAgo, $lines, $offers) {
            $paidAt = now()->subDays($daysAgo)->setTime(10 + $number % 10, 15);
            $items = [];

            foreach ($lines as [$slug, $quantity]) {
                // Cheapest offer that has enough stock.
                $offer = collect($offers[$slug] ?? [])->first(fn ($o) => $o->stock >= $quantity);
                if (! $offer) {
                    return; // not enough stock left: skip this demo order entirely
                }
                $keyIds = DB::table('product_keys')
                    ->where('offer_id', $offer->id)->where('status', ProductKey::STATUS_AVAILABLE)
                    ->orderBy('id')->limit($quantity)->lock('for update skip locked')
                    ->pluck('id');
                if ($keyIds->count() < $quantity) {
                    return;
                }
                $offer->stock -= $quantity;
                $items[] = compact('offer', 'quantity', 'keyIds');
            }

            $total = array_sum(array_map(fn ($i) => $i['offer']->price_cents * $i['quantity'], $items));
            $order = (new Order)->forceFill([
                'user_id' => $userId,
                'status' => Order::STATUS_PAID,
                'currency' => 'EUR',
                'subtotal_cents' => $total,
                'total_cents' => $total,
                'payment_provider' => 'simulated',
                'payment_reference' => sprintf('SIM-DEMO-%04d', $number),
                'idempotency_key' => $idempotencyKey,
                'request_hash' => hash('sha256', $idempotencyKey),
                'paid_at' => $paidAt,
                'created_at' => $paidAt,
                'updated_at' => $paidAt,
            ]);
            $order->save();

            foreach ($items as ['offer' => $offer, 'quantity' => $quantity, 'keyIds' => $keyIds]) {
                $itemId = DB::table('order_items')->insertGetId([
                    'order_id' => $order->id,
                    'offer_id' => $offer->id,
                    'product_title' => $offer->title,
                    'seller_name' => $offer->seller_name,
                    'unit_price_cents' => $offer->price_cents,
                    'quantity' => $quantity,
                    'line_total_cents' => $offer->price_cents * $quantity,
                    'created_at' => $paidAt, 'updated_at' => $paidAt,
                ]);
                DB::table('product_keys')->whereIn('id', $keyIds)->update([
                    'status' => ProductKey::STATUS_SOLD, 'order_item_id' => $itemId, 'sold_at' => $paidAt, 'updated_at' => $paidAt,
                ]);
            }
        });
    }
}
