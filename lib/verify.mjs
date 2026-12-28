/**
 * clearcut-mcp/verify — Zero-dependency offline Ed25519 JWS verifier for Clearcut receipts.
 * Works natively in Node >= 20, Cloudflare Workers, Deno, Bun, and modern browsers via WebCrypto.
 */

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();
export const DEFAULT_JWKS_URL = "https://clearcut.info/.well-known/jwks.json";
export const DEFAULT_ISSUER = "clearcut.info";

const JWKS_CACHE = new Map();

export function resetJwksCacheForTests() {
  JWKS_CACHE.clear();
}

function base64UrlDecode(str) {
  const clean = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) {
    throw new Error("Invalid base64url encoding");
  }
  const pad = clean.length % 4 === 0 ? "" : "=".repeat(4 - (clean.length % 4));
  const bin = atob(clean + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJsonPart(b64) {
  return JSON.parse(TEXT_DECODER.decode(base64UrlDecode(b64)));
}

/**
 * Fetches and caches `/.well-known/jwks.json` in memory (default 15m TTL).
 */
export async function fetchJwksCached(jwksUrl = DEFAULT_JWKS_URL, {
  fetchImpl = globalThis.fetch,
  ttlMs = 15 * 60 * 1000,
  timeoutMs = 5000,
  forceRefresh = false,
} = {}) {
  const url = String(jwksUrl || DEFAULT_JWKS_URL).trim();
  const now = Date.now();
  const cached = JWKS_CACHE.get(url);
  if (!forceRefresh && cached && now < cached.expiresAt) {
    return cached.jwks;
  }
  const res = await fetchImpl(url, {
    method: "GET",
    headers: { Accept: "application/jwk-set+json, application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch JWKS (${res.status}) from ${url}`);
  }
  const jwks = await res.json();
  if (!jwks || !Array.isArray(jwks.keys)) {
    throw new Error("Invalid JWKS document: missing keys[]");
  }
  JWKS_CACHE.set(url, { jwks, expiresAt: now + Math.max(5000, ttlMs) });
  return jwks;
}

/**
 * Verifies a compact Clearcut Ed25519 JWS receipt offline against a JWKS document.
 */
export async function verifyClearanceJws(jwsToken, jwksDoc, {
  nowSec = Math.floor(Date.now() / 1000),
  expectedIss = DEFAULT_ISSUER,
  maxClockSkewSec = 30,
} = {}) {
  try {
    const token = String(jwsToken || "").trim();
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
      return { valid: false, error: "malformed_jws" };
    }
    const header = decodeJsonPart(parts[0]);
    const payload = decodeJsonPart(parts[1]);
    if (!header || header.alg !== "EdDSA") {
      return { valid: false, error: `unsupported_alg:${String(header && header.alg)}` };
    }
    const keys = Array.isArray(jwksDoc && jwksDoc.keys) ? jwksDoc.keys : [];
    const matchingKey = keys.find(
      (k) => k && k.kty === "OKP" && k.crv === "Ed25519" && k.x && (!header.kid || k.kid === header.kid)
    );
    if (!matchingKey) {
      return { valid: false, error: `unknown_kid:${String(header.kid || "")}` };
    }

    const pubCryptoKey = await crypto.subtle.importKey(
      "jwk",
      { kty: "OKP", crv: "Ed25519", x: matchingKey.x },
      { name: "Ed25519" },
      false,
      ["verify"]
    );
    const sigBytes = base64UrlDecode(parts[2]);
    const signingInputBytes = TEXT_ENCODER.encode(`${parts[0]}.${parts[1]}`);
    const sigOk = await crypto.subtle.verify(
      { name: "Ed25519" },
      pubCryptoKey,
      sigBytes,
      signingInputBytes
    );
    if (!sigOk) {
      return { valid: false, error: "invalid_signature" };
    }
    if (expectedIss && payload.iss !== expectedIss) {
      return { valid: false, error: `invalid_iss:${String(payload.iss)}` };
    }
    if (typeof payload.exp !== "number" || nowSec > payload.exp + maxClockSkewSec) {
      return { valid: false, error: "token_expired" };
    }
    if (typeof payload.iat !== "number" || payload.iat > nowSec + maxClockSkewSec) {
      return { valid: false, error: "token_iat_future" };
    }
    if (!["PASS", "WARN", "BLOCK"].includes(payload.clr)) {
      return { valid: false, error: `invalid_clr:${String(payload.clr)}` };
    }
    return { valid: true, header, payload };
  } catch (err) {
    return { valid: false, error: `verify_exception:${String(err && err.message ? err.message : err)}` };
  }
}

/**
 * Convenience helper: verifies a Clearcut JWS by fetching & caching `jwksUrl` (with 1 forced refresh on unknown `kid`).
 */
export async function verifyClearanceJwsWithUrl(jwsToken, jwksUrl = DEFAULT_JWKS_URL, opts = {}) {
  const { fetchImpl = globalThis.fetch, ttlMs, timeoutMs, nowSec, expectedIss, maxClockSkewSec } = opts;
  const jwks = await fetchJwksCached(jwksUrl, { fetchImpl, ttlMs, timeoutMs });
  let res = await verifyClearanceJws(jwsToken, jwks, { nowSec, expectedIss, maxClockSkewSec });
  if (!res.valid && String(res.error || "").startsWith("unknown_kid:")) {
    const refreshed = await fetchJwksCached(jwksUrl, { fetchImpl, ttlMs, timeoutMs, forceRefresh: true });
    res = await verifyClearanceJws(jwsToken, refreshed, { nowSec, expectedIss, maxClockSkewSec });
  }
  return res;
}
