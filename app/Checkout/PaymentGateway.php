<?php

namespace App\Checkout;

/**
 * Takes the payment for an order. The demo uses SimulatedPaymentGateway (decision D6: no card
 * details, no real money); a real provider's test mode could implement this later.
 */
interface PaymentGateway
{
    /**
     * Charge the amount, or throw CheckoutRejected (402) if the payment is declined.
     *
     * @return string the provider's payment reference
     */
    public function charge(int $amountCents, string $currency, string $description): string;
}
