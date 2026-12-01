<?php

namespace App\Checkout;

use RuntimeException;

/**
 * Checkout refused for a reason the buyer can act on. Thrown inside the checkout transaction,
 * so everything it did is rolled back. Rendered as { message, code, quote? }.
 */
final class CheckoutRejected extends RuntimeException
{
    /** @param array<string, mixed>|null $quote a fresh quote, so the buyer sees what changed */
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $status,
        public readonly ?array $quote = null,
    ) {
        parent::__construct($message);
    }
}
