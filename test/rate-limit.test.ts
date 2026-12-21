import { afterEach, describe, expect, it } from "bun:test";
import { Elysia } from "elysia";
import { createRateLimit } from "../src/plugins/rate-limit.ts";
import { setBunServerProvider, type BunServerLike } from "../src/utils/client-ip.ts";

afterEach(() => {
    setBunServerProvider(() => undefined);
});

function appWithLimit() {
    return new Elysia()
        .use(createRateLimit({ scoping: "scoped", max: 1, duration: 60_000 }))
        .get("/x", () => "ok");
}

function fakeServer(address: string | ((request: Request) => string | null)): BunServerLike {
    return {
        requestIP: (request) => {
            const resolved = typeof address === "function" ? address(request) : address;
            return resolved ? { address: resolved } : null;
        },
    };
}

describe("createRateLimit", () => {
    it("rate-limits per socket IP and ignores spoofed XFF from untrusted peers", async () => {
        setBunServerProvider(() =>
            fakeServer((request) => request.headers.get("x-test-ip")),
        );
        const app = appWithLimit();

        const hit = (ip: string, xff?: string) =>
            app.handle(
                new Request("http://localhost/x", {
                    headers: {
                        "x-test-ip": ip,
                        ...(xff ? { "x-forwarded-for": xff } : {}),
                    },
                }),
            );

        expect((await hit("198.51.100.1")).status).toBe(200);
        // Spoofed XFF from an untrusted peer must not move the bucket.
        expect((await hit("198.51.100.1", "203.0.113.9")).status).toBe(429);
        // A different socket IP has its own bucket.
        expect((await hit("198.51.100.2")).status).toBe(200);
    });

    it("honours X-Forwarded-For from a loopback trusted proxy", async () => {
        setBunServerProvider(() => fakeServer("::ffff:127.0.0.1"));
        const app = appWithLimit();

        const hit = (clientIp: string) =>
            app.handle(
                new Request("http://localhost/x", {
                    headers: { "x-forwarded-for": clientIp },
                }),
            );

        expect((await hit("198.51.100.1")).status).toBe(200);
        expect((await hit("198.51.100.1")).status).toBe(429);
        expect((await hit("198.51.100.2")).status).toBe(200);
    });
});
