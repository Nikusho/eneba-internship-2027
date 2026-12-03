<?php

namespace App\Auth;

use Illuminate\Support\Facades\DB;

/**
 * Server-side revocation of logged-out sessions (docs/AUTH.md § Logout).
 *
 * Why: Laravel saves the session at the end of every request and sends its cookie back. A request that
 * was already running when the user logged out finishes afterwards, saves the old (signed-in) session
 * again and returns the old cookie, so the browser would be signed in again. Logout therefore records
 * the old session ID here, and RejectRevokedSession refuses it on any later request.
 *
 * Storage: the `revoked_sessions` table (durable across restarts and deploys, unlike a cache), keyed by
 * a SHA-256 hash of the ID so the table never holds a usable session ID. A row is kept for the session
 * lifetime plus a margin; after that the old session has expired anyway.
 */
final class SessionRevocation
{
    public static function hash(string $sessionId): string
    {
        return hash('sha256', $sessionId);
    }

    public static function revoke(string $sessionId): void
    {
        $now = now();
        DB::table('revoked_sessions')->upsert(
            [['id_hash' => self::hash($sessionId), 'revoked_at' => $now, 'expires_at' => $now->copy()->addMinutes(self::ttlMinutes())]],
            ['id_hash'],
            ['expires_at'],
        );
        // Housekeeping without a scheduler: each logout removes a batch of expired rows.
        DB::table('revoked_sessions')->where('expires_at', '<', $now)->limit(500)->delete();
    }

    public static function isRevoked(string $sessionId): bool
    {
        return DB::table('revoked_sessions')
            ->where('id_hash', self::hash($sessionId))
            ->where('expires_at', '>', now())
            ->exists();
    }

    /** Session lifetime plus a day: a revoked ID must outlive any copy of its session. */
    public static function ttlMinutes(): int
    {
        return (int) config('session.lifetime', 120) + 24 * 60;
    }
}
