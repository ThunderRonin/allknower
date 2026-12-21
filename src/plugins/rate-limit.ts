import { rateLimit } from "elysia-rate-limit";
import type { Options } from "elysia-rate-limit";
import { env } from "../env.ts";
import { parseTrustedProxies, resolveClientIp } from "../utils/client-ip.ts";

const trustedProxies = parseTrustedProxies(env.TRUSTED_PROXIES ?? "");

/**
 * Generate a per-client rate-limit key.
 *
 * Nested Elysia route instances do not receive `app.server`, so the plugin's
 * default generator cannot call `requestIP()` and returns an empty key. This
 * generator resolves the socket IP through the root Bun server provider and
 * honours X-Forwarded-For only from trusted proxies.
 */
export function generateClientRateLimitKey(request: Request): string {
    return resolveClientIp(request, trustedProxies) ?? "unknown";
}

export function createRateLimit(options: Omit<Partial<Options>, "generator">) {
    return rateLimit({
        ...options,
        generator: (request) => generateClientRateLimitKey(request),
    });
}
