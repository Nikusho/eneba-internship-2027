<?php

namespace App\Http\Controllers\Api;

use App\Auth\SessionRevocation;
use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/**
 * Cookie-based SPA authentication (Laravel Sanctum, same origin). See docs/AUTH.md.
 * The session cookie is HttpOnly, so the browser's JavaScript never sees a token.
 */
class AuthController extends Controller
{
    /** POST /api/auth/register: create the account and sign in. */
    public function register(RegisterRequest $request): JsonResponse
    {
        $user = User::create($request->validated()); // password hashed by the model's 'hashed' cast

        Auth::guard('web')->login($user);
        $request->session()->regenerate(); // new session id: prevents session fixation

        return response()->json(['data' => $this->present($user)], 201);
    }

    /** POST /api/auth/login. Rate-limited per email + IP (AppServiceProvider). */
    public function login(LoginRequest $request): JsonResponse
    {
        if (! Auth::guard('web')->attempt($request->validated())) {
            // One message for "no such account" and "wrong password", so emails can't be probed.
            throw ValidationException::withMessages(['email' => 'These credentials don’t match our records.']);
        }

        $request->session()->regenerate();

        return response()->json(['data' => $this->present(Auth::guard('web')->user())]);
    }

    /**
     * POST /api/auth/logout: end this session completely. Its ID is revoked server-side first, so a
     * request still in flight that saves the old session again can't sign the browser back in
     * (docs/AUTH.md § Logout). Other sessions of the same user (other browsers) are not affected.
     */
    public function logout(Request $request): Response
    {
        SessionRevocation::revoke($request->session()->getId());
        Auth::guard('web')->logout();
        $request->session()->invalidate();      // drop all session data
        $request->session()->regenerateToken(); // new CSRF token

        return response()->noContent();
    }

    /**
     * GET /api/auth/user: the signed-in user, or `null` for guests. Asking "who am I?" isn't an
     * error, so guests get 200 rather than 401 (protected endpoints still answer 401).
     */
    public function user(Request $request): JsonResponse
    {
        $user = $request->user('sanctum');

        return response()->json(['data' => $user ? $this->present($user) : null]);
    }

    /** Only what the frontend needs: never ids, password hashes or tokens. */
    private function present(User $user): array
    {
        return [
            'name' => $user->name,
            'email' => $user->email,
            'member_since' => $user->created_at?->toDateString(),
        ];
    }
}
