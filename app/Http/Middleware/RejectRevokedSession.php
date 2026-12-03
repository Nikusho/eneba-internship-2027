<?php

namespace App\Http\Middleware;

use App\Auth\SessionRevocation;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Refuses a session that was logged out (docs/AUTH.md § Logout): if a delayed response restored an old
 * session cookie, the request continues as a guest with a fresh session, so protected endpoints answer
 * 401 and nothing private is returned. Runs on every web and API request, after the session starts and
 * before authentication. Only signed-in sessions are looked up, so guests cost no query.
 */
class RejectRevokedSession
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->hasSession()) {
            $session = $request->session();
            // The web guard stores the user id under its own session key; only those sessions can be "resurrected".
            if ($session->has(Auth::guard('web')->getName()) && SessionRevocation::isRevoked($session->getId())) {
                Auth::guard('web')->logout();
                $session->invalidate();
                $session->regenerateToken();
                // Guards resolved earlier in this request (e.g. Sanctum's, by its session middleware) may have
                // cached the user: drop them so every later check reads the now-empty session.
                Auth::forgetGuards();
            }
        }

        return $next($request);
    }
}
