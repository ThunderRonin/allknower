import { describe, expect, it } from "bun:test";
import { buildTrustedOrigins } from "../src/auth/trusted-origins.ts";

describe("buildTrustedOrigins", () => {
    it("expands localhost into all loopback spellings with the same port", () => {
        expect(buildTrustedOrigins(["http://localhost:3001"])).toEqual([
            "http://localhost:3001",
            "http://127.0.0.1:3001",
            "http://[::1]:3001",
        ]);
    });

    it("keeps non-loopback origins untouched", () => {
        expect(buildTrustedOrigins(["https://allcodex.example.com", "http://localhost:8080"])).toEqual([
            "https://allcodex.example.com",
            "http://localhost:8080",
            "http://127.0.0.1:8080",
            "http://[::1]:8080",
        ]);
    });

    it("deduplicates origins and drops empty entries", () => {
        expect(buildTrustedOrigins(["http://127.0.0.1:3001", "", "http://localhost:3001"])).toEqual([
            "http://127.0.0.1:3001",
            "http://localhost:3001",
            "http://[::1]:3001",
        ]);
    });
});
