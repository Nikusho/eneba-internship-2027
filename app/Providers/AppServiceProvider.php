<?php

namespace App\Providers;

use App\Checkout\PaymentGateway;
use App\Checkout\SimulatedPaymentGateway;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Decision D6: simulated payments. Tests swap in a declining gateway.
        $this->app->bind(PaymentGateway::class, SimulatedPaymentGateway::class);
    }

    public function boot(): void
    {
        // Login: 5 attempts per minute for each email + IP pair (slows password guessing for one
        // account), plus 20 per minute per IP (slows trying many accounts from one machine).
        RateLimiter::for('login', fn (Request $request) => [
            Limit::perMinute(5)->by(Str::lower((string) $request->input('email')).'|'.$request->ip()),
            Limit::perMinute(20)->by('ip:'.$request->ip()),
        ]);
    }
}
