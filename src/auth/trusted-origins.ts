const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Expand origins whose hostname is a loopback alias into every loopback
 * spelling with the same scheme and port.
 *
 * The Portal sends its configured `ALLKNOWER_URL` as the `Origin` header when
 * logging in, while better-auth checks it against `trustedOrigins` seeded from
 * `BETTER_AUTH_URL`. Operators commonly mix `localhost` and `127.0.0.1` for
 * the same service, which is safe to accept for loopback hosts.
 */
export function buildTrustedOrigins(origins: string[]): string[] {
    const trusted = new Set<string>();
    for (const origin of origins) {
        if (!origin) continue;
        trusted.add(origin);
        try {
            const url = new URL(origin);
            if (!LOOPBACK_HOSTS.includes(url.hostname)) continue;
            const port = url.port ? `:${url.port}` : "";
            for (const host of LOOPBACK_HOSTS) {
                trusted.add(`${url.protocol}//${host}${port}`);
            }
        } catch {
            // Keep non-URL entries as-is; better-auth handles validation.
        }
    }
    return [...trusted];
}
