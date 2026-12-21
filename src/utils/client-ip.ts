import { isIP } from "node:net";

/** Header populated by AllKnower's auth route and trusted by better-auth for client IP. */
export const CLIENT_IP_HEADER = "x-allknower-client-ip";

/** Loopback addresses are always trusted to supply X-Forwarded-For (same-host reverse proxy). */
export const LOOPBACK_PROXIES = ["127.0.0.1", "::1"] as const;

export type BunServerLike = {
    requestIP?: (request: Request) => { address?: string } | null;
};

let serverProvider: () => BunServerLike | undefined = () => undefined;

/** Registers a lazy getter for the root Bun server (available once app.listen() resolves). */
export function setBunServerProvider(provider: () => BunServerLike | undefined): void {
    serverProvider = provider;
}

export function getBunServer(): BunServerLike | undefined {
    return serverProvider();
}

/** Normalize IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1) to plain IPv4. */
export function normalizeIp(raw: string): string {
    const trimmed = raw.trim();
    if (trimmed.toLowerCase().startsWith("::ffff:")) {
        const v4 = trimmed.slice(7);
        if (isIP(v4) === 4) return v4;
    }
    return trimmed;
}

/** Parse a comma-separated TRUSTED_PROXIES value into normalized, valid IP addresses. */
export function parseTrustedProxies(raw: string): string[] {
    return raw
        .split(",")
        .map(normalizeIp)
        .filter((ip) => isIP(ip) !== 0);
}

function requestSocketIp(request: Request, server: BunServerLike | undefined): string | null {
    if (!server?.requestIP) return null;
    try {
        const address = server.requestIP(request)?.address;
        if (!address) return null;
        const normalized = normalizeIp(address);
        return isIP(normalized) !== 0 ? normalized : null;
    } catch {
        return null;
    }
}

/**
 * Resolve the real client IP for rate limiting.
 *
 * - Uses the Bun socket address (`server.requestIP`) when available.
 * - Only trusts `X-Forwarded-For` when the socket peer is loopback or listed in
 *   `trustedProxies`; walks the chain right-to-left, skipping trusted hops, so
 *   client-supplied leftmost entries cannot spoof the key.
 * - Returns null when no server is attached (in-process tests) so callers can
 *   choose a fallback key.
 */
export function resolveClientIp(
    request: Request,
    trustedProxies: readonly string[] = [],
    server: BunServerLike | undefined = getBunServer(),
): string | null {
    const trusted = new Set<string>([...LOOPBACK_PROXIES, ...trustedProxies.map(normalizeIp)]);
    const direct = requestSocketIp(request, server);

    if (direct && trusted.has(direct)) {
        const forwarded = request.headers.get("x-forwarded-for");
        if (forwarded) {
            const hops = forwarded
                .split(",")
                .map(normalizeIp)
                .filter((ip) => isIP(ip) !== 0);
            for (let i = hops.length - 1; i >= 0; i--) {
                if (!trusted.has(hops[i])) return hops[i];
            }
        }
    }

    return direct;
}

/** Overwrite the trusted client-IP header (or remove any client-supplied spoof). */
export function sanitizeClientIpHeader(request: Request, ip: string | null): void {
    request.headers.delete(CLIENT_IP_HEADER);
    if (ip) request.headers.set(CLIENT_IP_HEADER, ip);
}
