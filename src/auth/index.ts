import { betterAuth } from "better-auth";
import { bearer } from "better-auth/plugins";
import { prismaAdapter } from "better-auth/adapters/prisma";
import prisma from "../db/client.ts";
import { env } from "../env.ts";
import { buildTrustedOrigins } from "./trusted-origins.ts";

/**
 * better-auth instance for AllKnower.
 *
 * AllKnower is a self-hosted service — authentication is intentionally
 * simple: email/password for the single owner, with session management
 * handled by better-auth + PostgreSQL.
 */
export const auth = betterAuth({
    database: prismaAdapter(prisma, {
        provider: "postgresql",
    }),
    emailAndPassword: {
        enabled: true,
        requireEmailVerification: false, // self-hosted, owner trusts themselves
    },
    session: {
        expiresIn: 60 * 60 * 24 * 30, // 30 days
        updateAge: 60 * 60 * 24,       // refresh if older than 1 day
        cookieCache: {
            enabled: true,
            maxAge: 5 * 60, // 5 min client-side cache
        },
    },
    trustedOrigins: buildTrustedOrigins([
        env.BETTER_AUTH_URL,
        env.ALLCODEX_URL,
    ]),
    plugins: [
        bearer(), // enables Authorization: Bearer <token> for programmatic clients
    ],
});

export type Auth = typeof auth;
