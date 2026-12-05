<?php

use App\Http\Middleware\RejectRevokedSession;
use App\Http\Middleware\RequireFrontendSession;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Same-origin SPA: authenticate API requests with the session cookie (Sanctum).
        $middleware->statefulApi();

        // Behind Render's load balancer, which terminates HTTPS: trust its X-Forwarded-* headers so Laravel
        // sees the real scheme (secure cookies, https:// URLs) and the real client IP (rate limits).
        // The app is only reachable through that proxy, so trusting it is safe.
        $middleware->trustProxies(at: '*');

        // A logged-out session can never authenticate again, even if a delayed response restored its cookie
        // (docs/AUTH.md § Logout). On every web and API request, after the session starts and before auth.
        $middleware->web(append: RejectRevokedSession::class);
        $middleware->api(append: RejectRevokedSession::class);
        $middleware->prependToPriorityList(before: AuthenticatesRequests::class, prepend: RejectRevokedSession::class);

        // Register and login refuse requests without our frontend's session (docs/AUTH.md § Cross-origin requests)
        // before any rate limiter counts them, so a foreign site can't use up someone's login attempts.
        $middleware->prependToPriorityList(before: ThrottleRequests::class, prepend: RequireFrontendSession::class);

        // Security hardening (docs/AUTH.md): CSP and Permissions-Policy on every response, and a general
        // per-user/IP ceiling for the whole API on top of the stricter per-endpoint limits.
        $middleware->append(SecurityHeaders::class);
        $middleware->throttleApi('api');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // One error format for the whole API: { message, code, errors? } (docs/API.md).
        $exceptions->render(function (ValidationException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json([
                    'message' => $e->getMessage(),
                    'code' => 'validation_failed',
                    'errors' => $e->errors(),
                ], $e->status);
            }
        });
        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if ($request->is('api/*')) {
                return response()->json(['message' => 'You need to sign in first.', 'code' => 'unauthenticated'], 401);
            }
        });
        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            if ($request->is('api/*')) {
                $status = $e->getStatusCode();
                $code = match ($status) {
                    404 => 'not_found',
                    405 => 'method_not_allowed',
                    419 => 'session_expired', // CSRF token missing or expired
                    429 => 'too_many_requests',
                    default => 'http_'.$status,
                };

                return response()->json([
                    'message' => $e->getMessage() ?: Response::$statusTexts[$status] ?? 'Error',
                    'code' => $code,
                ], $status, $e->getHeaders());
            }
        });
    })->create();
