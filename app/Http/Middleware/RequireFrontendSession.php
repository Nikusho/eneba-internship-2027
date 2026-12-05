<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Register and login only for our own frontend (docs/AUTH.md § Cross-origin requests).
 *
 * Sanctum starts the session and checks the CSRF token only when a request's Referer or Origin is one of
 * our stateful domains. Any other request (another site, a lookalike host, no headers) gets no session and
 * no CSRF check, so without this guard login would check the password and registration would create the
 * account before failing. Such requests are refused with the same 419 as a missing CSRF token, before the
 * controller and the login rate limit run.
 */
class RequireFrontendSession
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->hasSession()) {
            throw new TokenMismatchException('CSRF token mismatch.');
        }

        return $next($request);
    }
}
