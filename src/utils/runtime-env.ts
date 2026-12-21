/**
 * Read NODE_ENV at call time without `process.env.NODE_ENV` dot access.
 * `bun build` statically replaces dot access with the build-time value
 * ("development"), which would disable production-only guards in the bundle.
 */
export function isProductionEnv(): boolean {
    return process.env["NODE_ENV"] === "production";
}
