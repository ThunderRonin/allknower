import { afterEach, describe, expect, it } from "bun:test";
import {
    getBunServer,
    normalizeIp,
    parseTrustedProxies,
    resolveClientIp,
    sanitizeClientIpHeader,
    setBunServerProvider,
    CLIENT_IP_HEADER,
    type BunServerLike,
} from "../src/utils/client-ip.ts";

function fakeServer(address: string | null): BunServerLike {
    return { requestIP: () => (address ? { address } : null) };
}

afterEach(() => {
    setBunServerProvider(() => undefined);
});

describe("client-ip helpers", () => {
    it("normalizes IPv4-mapped IPv6 addresses", () => {
        expect(normalizeIp("::ffff:127.0.0.1")).toBe("127.0.0.1");
        expect(normalizeIp("2001:db8::1")).toBe("2001:db8::1");
    });

    it("parses trusted proxy lists and ignores invalid entries", () => {
        expect(parseTrustedProxies(" 10.0.0.5, ::ffff:192.168.1.2 , not-an-ip, ::1 ")).toEqual([
            "10.0.0.5",
            "192.168.1.2",
            "::1",
        ]);
    });

    it("uses the direct socket IP for untrusted peers and ignores spoofed XFF", () => {
        const request = new Request("http://localhost/api/auth/sign-in/email", {
            headers: { "x-forwarded-for": "203.0.113.9" },
        });
        expect(resolveClientIp(request, [], fakeServer("198.51.100.4"))).toBe("198.51.100.4");
    });

    it("resolves XFF right-to-left through a trusted loopback proxy", () => {
        const request = new Request("http://localhost/api/auth/sign-in/email", {
            headers: { "x-forwarded-for": "198.51.100.7, 203.0.113.9" },
        });
        expect(resolveClientIp(request, [], fakeServer("::ffff:127.0.0.1"))).toBe("203.0.113.9");
    });

    it("uses configured trusted proxy peers for XFF", () => {
        const request = new Request("http://localhost/api/auth/sign-in/email", {
            headers: { "x-forwarded-for": "203.0.113.10" },
        });
        expect(resolveClientIp(request, ["10.0.0.5"], fakeServer("10.0.0.5"))).toBe("203.0.113.10");
    });

    it("falls back to the loopback socket address when XFF only contains trusted hops", () => {
        const request = new Request("http://localhost/health", {
            headers: { "x-forwarded-for": "127.0.0.1, ::1" },
        });
        expect(resolveClientIp(request, [], fakeServer("127.0.0.1"))).toBe("127.0.0.1");
    });

    it("returns null when no Bun server is available", () => {
        const request = new Request("http://localhost/health", {
            headers: { "x-forwarded-for": "203.0.113.9" },
        });
        expect(resolveClientIp(request, [], undefined)).toBeNull();
    });

    it("reads the registered Bun server provider lazily", () => {
        setBunServerProvider(() => fakeServer("198.51.100.20"));
        expect(getBunServer()).toBeDefined();
        const request = new Request("http://localhost/health");
        expect(resolveClientIp(request)).toBe("198.51.100.20");
    });

    it("overwrites or removes client-supplied client-IP headers", () => {
        const request = new Request("http://localhost/health", {
            headers: { [CLIENT_IP_HEADER]: "1.2.3.4" },
        });
        sanitizeClientIpHeader(request, "198.51.100.4");
        expect(request.headers.get(CLIENT_IP_HEADER)).toBe("198.51.100.4");

        sanitizeClientIpHeader(request, null);
        expect(request.headers.get(CLIENT_IP_HEADER)).toBeNull();
    });
});
