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

function isBlockedPrivateOrMetadataHost(hostname, allowLoopback = true) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (h === "127.0.0.1" || h === "localhost" || h === "::1") {
    return !allowLoopback;
  }
  if (h.includes(":")) {
    // IPv6 literals: block unspecified (::), link-local (fe80::/10), ULA (fc00::/7), IPv4-mapped (::ffff:)
    if (
      h === "::" ||
      /^0*(?::0*)+$/.test(h) ||
      /^fe[89ab][0-9a-f]?:/i.test(h) ||
      /^f[cd][0-9a-f]{0,2}:/i.test(h) ||
      /^::ffff:/i.test(h)
    ) {
      return true;
    }
    return false;
  }
  // IPv4 private / link-local / metadata / loopback / CGNAT ranges
  if (/^0\./.test(h) || h === "0.0.0.0") return true;
  if (/^10\./.test(h)) return true;
  if (/^127\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true;
  if (h === "metadata.google.internal" || h.endsWith(".internal") || h.endsWith(".local")) return true;
  return false;
}

/**
 * Validates a caller-pinned JWKS URL to prevent SSRF and trust-anchor hijacking.
 * Requires `https:` for remote hosts (explicit loopback `http://127.0.0.1` / `localhost` / `[::1]`
 * allowed when `allowLoopback` is true for local development and tests).
 */
export function validateJwksUrl(rawUrl, { allowLoopback = true } = {}) {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) {
    throw new Error("Invalid JWKS URL: empty");
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    throw new Error(`Invalid JWKS URL: ${trimmed.slice(0, 120)}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error("Refusing JWKS URL containing embedded credentials");
  }
  if (parsed.search || parsed.hash) {
    throw new Error("Refusing JWKS URL with query parameters or hash fragment");
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isExactLoopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
  if (parsed.protocol === "http:") {
    if (!allowLoopback || !isExactLoopback) {
      throw new Error(`Refusing insecure non-HTTPS JWKS URL: ${trimmed.slice(0, 120)}`);
    }
  } else if (parsed.protocol === "https:") {
    if (isBlockedPrivateOrMetadataHost(host, allowLoopback)) {
      throw new Error(`Refusing private or metadata JWKS host: ${host.slice(0, 80)}`);
    }
  } else {
    throw new Error(`Refusing unsupported JWKS URL protocol: ${parsed.protocol}`);
  }
  return parsed.toString();
}

/**
 * Computes the canonical 12-hex-char SHA-256 item digest matching `functions/_receipt_jws.js`.
 */
export async function computeItemsDigestHex(items) {
  const list = Array.isArray(items)
    ? items.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean).sort()
    : [String(items || "").trim().toLowerCase()];
  const digest = await crypto.subtle.digest("SHA-256", TEXT_ENCODER.encode(list.join("|")));
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < 6; i++) hex += bytes[i].toString(16).padStart(2, "0");
  return hex;
}

/**
 * Fetches and caches `/.well-known/jwks.json` in memory (default 15m TTL).
 */
export async function fetchJwksCached(jwksUrl = DEFAULT_JWKS_URL, {
  fetchImpl = globalThis.fetch,
  ttlMs = 15 * 60 * 1000,
  timeoutMs = 5000,
  forceRefresh = false,
  allowLoopback = true,
} = {}) {
  const url = validateJwksUrl(jwksUrl || DEFAULT_JWKS_URL, { allowLoopback });
  const now = Date.now();
  const cached = JWKS_CACHE.get(url);
  if (!forceRefresh && cached && now < cached.expiresAt) {
    return cached.jwks;
  }
  const res = await fetchImpl(url, {
    method: "GET",
    headers: { Accept: "application/jwk-set+json, application/json" },
    redirect: "error",
    credentials: "omit",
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
    if (!header || typeof header !== "object" || Array.isArray(header) || header.alg !== "EdDSA") {
      return { valid: false, error: `unsupported_alg:${String(header && header.alg)}` };
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return { valid: false, error: "malformed_payload" };
    }
    if (typeof header.kid !== "string" || !header.kid.trim()) {
      return { valid: false, error: "missing_kid" };
    }
    const keys = Array.isArray(jwksDoc && jwksDoc.keys) ? jwksDoc.keys : [];
    const matchingKey = keys.find(
      (k) => k && k.kty === "OKP" && k.crv === "Ed25519" && k.x && k.kid === header.kid
    );
    if (!matchingKey) {
      return { valid: false, error: `unknown_kid:${String(header.kid)}` };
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
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || nowSec > payload.exp + maxClockSkewSec) {
      return { valid: false, error: "token_expired" };
    }
    if (typeof payload.iat !== "number" || !Number.isFinite(payload.iat) || payload.iat > nowSec + maxClockSkewSec) {
      return { valid: false, error: "token_iat_future" };
    }
    if (payload.nbf !== undefined) {
      if (typeof payload.nbf !== "number" || !Number.isFinite(payload.nbf) || payload.nbf > nowSec + maxClockSkewSec) {
        return { valid: false, error: "token_not_yet_valid" };
      }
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
  const { fetchImpl = globalThis.fetch, ttlMs, timeoutMs, nowSec, expectedIss, maxClockSkewSec, allowLoopback } = opts;
  const validatedUrl = validateJwksUrl(jwksUrl || DEFAULT_JWKS_URL, { allowLoopback });
  const jwks = await fetchJwksCached(validatedUrl, { fetchImpl, ttlMs, timeoutMs, allowLoopback });
  let res = await verifyClearanceJws(jwsToken, jwks, { nowSec, expectedIss, maxClockSkewSec });
  if (!res.valid && String(res.error || "").startsWith("unknown_kid:")) {
    const refreshed = await fetchJwksCached(validatedUrl, { fetchImpl, ttlMs, timeoutMs, forceRefresh: true, allowLoopback });
    res = await verifyClearanceJws(jwsToken, refreshed, { nowSec, expectedIss, maxClockSkewSec });
  }
  return res;
}
