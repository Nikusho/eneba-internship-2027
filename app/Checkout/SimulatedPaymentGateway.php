<?php

namespace App\Checkout;

use Illuminate\Support\Str;

/** Always approves, instantly. No card data exists anywhere in the system. */
final class SimulatedPaymentGateway implements PaymentGateway
{
    public function charge(int $amountCents, string $currency, string $description): string
    {
        return 'SIM-'.Str::upper((string) Str::ulid());
    }
}
