<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Vite;
use Symfony\Component\HttpFoundation\Response;

/**
 * Content-Security-Policy and Permissions-Policy on every response (docs/AUTH.md § Security headers).
 * HSTS, X-Content-Type-Options, X-Frame-Options and Referrer-Policy already come from the production
 * image (serversideup/php's nginx); they are repeated here only where nginx doesn't apply (local).
 *
 * The CSP allows only our own origin: the built SPA (scripts and styles from /build), covers and banners
 * (/covers, /banners), fonts bundled by Vite, and API calls to /api. 'unsafe-inline' is needed for
 * style ATTRIBUTES only (React `style` props, e.g. the generated cover gradients); scripts stay 'self'.
 * While the Vite dev server is running (public/hot), the CSP is skipped: it injects inline scripts and
 * a websocket that a strict policy would block. Production never runs the dev server.
 */
class SecurityHeaders
{
    public const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
        ."font-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-src 'none'; "
        ."frame-ancestors 'self'; form-action 'self'; base-uri 'self'; object-src 'none'";

    public const PERMISSIONS = 'accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), '
        .'magnetometer=(), microphone=(), midi=(), payment=(), publickey-credentials-get=(), usb=(), '
        .'browsing-topics=(), clipboard-read=(), clipboard-write=(self)';

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (! Vite::isRunningHot()) {
            $csp = self::CSP.($request->isSecure() ? '; upgrade-insecure-requests' : '');
            $response->headers->set('Content-Security-Policy', $csp);
        }
        $response->headers->set('Permissions-Policy', self::PERMISSIONS);
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        if (! $response->headers->has('X-Frame-Options')) {
            $response->headers->set('X-Frame-Options', 'SAMEORIGIN');
        }

        return $response;
    }
}
