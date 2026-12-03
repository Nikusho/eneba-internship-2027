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
        // Login: 5 attempts per minute per account (email), whatever the IP: behind a proxy the client IP
        // can depend on forwarded headers, so the account limit must not include it. Plus 20 per minute
        // per IP (slows trying many accounts from one machine).
        RateLimiter::for('login', fn (Request $request) => [
            Limit::perMinute(5)->by('email:'.Str::lower(trim((string) $request->input('email')))),
            Limit::perMinute(20)->by('ip:'.$request->ip()),
        ]);

        // A general ceiling for the whole API (docs/AUTH.md § Rate limits), per signed-in user or per IP.
        // Generous enough for browsing (a store page makes a few requests per filter change); the stricter
        // per-endpoint limits in routes/api.php still apply on top, each with its own counter.
        RateLimiter::for('api', fn (Request $request) => Limit::perMinute(240)
            ->by($request->user() ? 'user:'.$request->user()->getAuthIdentifier() : 'ip:'.$request->ip())
            ->response(fn () => response()->json(['message' => 'Too many requests. Please slow down.', 'code' => 'rate_limited'], 429)));
    }
}
