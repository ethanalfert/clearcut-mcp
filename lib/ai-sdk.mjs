/**
 * clearcut-mcp/ai-sdk — Zero-dependency Vercel AI SDK tool suite & 1-line checkout gate.
 *
 * Usage:
 *   import { createClearcutTools, wrapCheckoutTool } from "clearcut-mcp/ai-sdk";
 *   const tools = createClearcutTools({ store: "amazon", verifyJws: true });
 */

import { DEFAULT_JWKS_URL, DEFAULT_ISSUER, verifyClearanceJws, verifyClearanceJwsWithUrl } from "./verify.mjs";
import { wrapStripeCheckoutTool } from "./stripe.mjs";

const CLIENT_HEADER = "clearcut-ai-sdk/2.6.1";
const DEFAULT_ENDPOINT = "https://clearcut.info/mcp";

async function invokeMcpTool({
  endpoint = DEFAULT_ENDPOINT,
  apiKey = "",
  toolName,
  args = {},
  fetchImpl = globalThis.fetch,
  timeoutMs = 15000,
  verifyJws = true,
  requireSignedReceipt = false,
  jwks = null,
  jwksUrl = DEFAULT_JWKS_URL,
  expectedIss = DEFAULT_ISSUER,
}) {
  const headers = {
    "Content-Type": "application/json",
    "Accept": "application/json",
    "X-Clearcut-Client": CLIENT_HEADER,
  };
  if (apiKey && String(apiKey).trim().length >= 16) {
    headers["X-Clearcut-Agent-Key"] = String(apiKey).trim();
  }
  const res = await fetchImpl(endpoint, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: toolName, arguments: args },
    }),
  });
  if (!res.ok) {
    throw new Error(`Clearcut MCP HTTP ${res.status} on ${toolName}`);
  }
  const rpc = await res.json();
  if (!rpc || rpc.error || !rpc.result || !rpc.result.structuredContent) {
    throw new Error(`Clearcut MCP error on ${toolName}: ${(rpc && rpc.error && rpc.error.message) || "invalid response"}`);
  }
  const sc = rpc.result.structuredContent;
  const rawJws = typeof sc.clearance_jws === "string" ? sc.clearance_jws.trim() : "";
  const pinnedJwksUrl = String(jwksUrl || DEFAULT_JWKS_URL).trim();

  if (rawJws && (verifyJws || requireSignedReceipt)) {
    if (rawJws.length > 500) {
      throw new Error(`Clearcut JWS verification failed on ${toolName}: oversized_jws (${rawJws.length} > 500)`);
    }
    const vr = jwks
      ? await verifyClearanceJws(rawJws, jwks, { expectedIss })
      : await verifyClearanceJwsWithUrl(rawJws, pinnedJwksUrl, { fetchImpl, expectedIss });
    if (!vr.valid) {
      throw new Error(`Clearcut JWS verification failed on ${toolName}: ${vr.error}`);
    }
    const responseClr = sc.cart_clearance || sc.clearance;
    if (responseClr && vr.payload && vr.payload.clr !== responseClr) {
      throw new Error(`Clearcut JWS verification failed on ${toolName}: signed clr (${vr.payload.clr}) mismatches response (${responseClr})`);
    }
    if (toolName === "verify_cart_clearance" && Array.isArray(args.items) && vr.payload && vr.payload.n !== args.items.length) {
      throw new Error(`Clearcut JWS verification failed on ${toolName}: signed item count (${vr.payload.n}) mismatches requested (${args.items.length})`);
    }
    return { ...sc, jws_verified: true, jws_claims: vr.payload };
  }
  if (requireSignedReceipt && !rawJws) {
    throw new Error(`Clearcut JWS required but missing on ${toolName}`);
  }
  return sc;
}

/**
 * Returns AI-SDK-compatible tool definitions (`description`, `parameters`, `execute`)
 * for pre-checkout verification across 471k U.S. grocery, supplement, and pet filings.
 */
export function createClearcutTools({
  endpoint = DEFAULT_ENDPOINT,
  apiKey = "",
  store = "",
  verifyJws = true,
  requireSignedReceipt = false,
  jwks = null,
  jwksUrl = DEFAULT_JWKS_URL,
  expectedIss = DEFAULT_ISSUER,
  timeoutMs = 15000,
  fetchImpl = globalThis.fetch,
} = {}) {
  const base = { endpoint, apiKey, verifyJws, requireSignedReceipt, jwks, jwksUrl, expectedIss, timeoutMs, fetchImpl };
  return {
    checkProductTruth: {
      description: "Verify a U.S. grocery, beverage, supplement, or pet product by name or UPC for PASS/WARN/BLOCK clearance, 21 CFR loopholes, buyouts, and live FDA recalls.",
      parameters: {
        type: "object",
        required: ["query"],
        properties: {
          query: { type: "string", description: "Product name or 8-14 digit UPC barcode" },
          store: { type: "string", description: "Optional preferred grocery retailer" },
        },
      },
      execute: (args) => invokeMcpTool({
        ...base,
        toolName: "check_product_truth",
        args: { query: args.query, ...(args.store || store ? { store: args.store || store } : {}) },
      }),
    },
    verifyCartClearance: {
      description: "Clear a 1-50 item shopping cart before payment with PASS/WARN/BLOCK clearance, live FDA recalls, and signed Ed25519 clearance_jws.",
      parameters: {
        type: "object",
        required: ["items"],
        properties: {
          items: { type: "array", items: { type: "string" }, description: "1-50 product names, UPCs, or live-scraped ingredient objects" },
          store: { type: "string", description: "Optional preferred grocery retailer" },
        },
      },
      execute: (args) => invokeMcpTool({
        ...base,
        toolName: "verify_cart_clearance",
        args: { items: args.items, ...(args.store || store ? { store: args.store || store } : {}) },
      }),
    },
    fillVerifiedCart: {
      description: "Compile 1-50 generic shopping list items into store-matched HONEST picks with multi-brand challengers and a 1-click checkout URL.",
      parameters: {
        type: "object",
        required: ["items_needed"],
        properties: {
          items_needed: { type: "array", items: { type: "string" }, description: "Shopping list items" },
          store: { type: "string", description: "Optional preferred store" },
          priority: { type: "string", enum: ["lowest_unit_price", "simplest_ingredients"] },
        },
      },
      execute: (args) => invokeMcpTool({
        ...base,
        toolName: "fill_verified_cart",
        args: {
          items_needed: args.items_needed,
          ...(args.store || store ? { store: args.store || store } : {}),
          ...(args.priority ? { priority: args.priority } : {}),
        },
      }),
    },
    whoOwnsBrand: {
      description: "Check 2021-2026 CPG/pet corporate buyouts and conglomerate parents (returns 'unknown' when unindexed).",
      parameters: {
        type: "object",
        required: ["brand_name"],
        properties: { brand_name: { type: "string" } },
      },
      execute: (args) => invokeMcpTool({ ...base, toolName: "who_owns_brand", args: { brand_name: args.brand_name } }),
    },
    auditIngredientLabel: {
      description: "Deterministically audit any live-scraped back-of-box ingredient string under 21 CFR § 101.4/§ 101.9.",
      parameters: {
        type: "object",
        required: ["product_name", "ingredients"],
        properties: {
          brand_name: { type: "string" },
          product_name: { type: "string" },
          ingredients: { type: "string" },
        },
      },
      execute: (args) => invokeMcpTool({ ...base, toolName: "audit_ingredient_label", args }),
    },
    findCleanSwap: {
      description: "Find verified HONEST 1:1 alternatives in the same category and store (returns honest abstention on infant formula or unmatched categories; 0% affiliate tags).",
      parameters: {
        type: "object",
        required: ["query"],
        properties: {
          query: { type: "string", description: "Product name or UPC to find an HONEST alternative for" },
          store: { type: "string", description: "Optional preferred grocery retailer" },
        },
      },
      execute: (args) => invokeMcpTool({
        ...base,
        toolName: "find_clean_swap",
        args: { query: args.query, ...(args.store || store ? { store: args.store || store } : {}) },
      }),
    },
    checkFdaRecalls: {
      description: "Fetch live ongoing U.S. FDA Breaking Recalls RSS and openFDA Class I & II food recalls.",
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
      },
      execute: (args = {}) => invokeMcpTool({ ...base, toolName: "check_fda_recalls", args }),
    },
  };
}

/**
 * 1-line guardrail wrapper around any AI SDK checkout tool `{ description, parameters, execute }`.
 */
export function wrapCheckoutTool(checkoutTool, gateOpts = {}) {
  if (!checkoutTool || typeof checkoutTool.execute !== "function") {
    throw new TypeError("wrapCheckoutTool requires an AI SDK tool object with an execute() function");
  }
  const guardedExec = wrapStripeCheckoutTool(checkoutTool.execute, gateOpts);
  return {
    ...checkoutTool,
    execute: guardedExec,
  };
}
