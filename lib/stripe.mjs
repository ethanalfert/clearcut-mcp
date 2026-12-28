/**
 * clearcut-mcp/stripe — Fail-Closed Pre-Checkout Trust Gate for Stripe Agent Toolkit,
 * ACP & Shared Payment Tokens (SPT). Zero dependencies (Node >= 20 / WebCrypto).
 *
 * Verifies Ed25519 `clearance_jws` offline against cached `/.well-known/jwks.json` and
 * attaches `clearcut_jws` (<=380 chars) + `clearcut_jwks` into Stripe `PaymentIntent.metadata`.
 */

import {
  DEFAULT_JWKS_URL,
  DEFAULT_ISSUER,
  computeItemsDigestHex,
  verifyClearanceJws,
  verifyClearanceJwsWithUrl,
} from "./verify.mjs";

const CLIENT_HEADER = "clearcut-stripe-acp-gate/2.6.1";
const DEFAULT_MCP_ENDPOINT = "https://clearcut.info/mcp";
const DEFAULT_PARTNER_CART_ENDPOINT = "https://clearcut.info/api/agent/cart";
const STRIPE_META_MAX_LEN = 500;

function cleanHeaderValue(value, maxLen = 256) {
  return String(value ?? "")
    .replace(/[\r\n\x00-\x1f\x7f]/g, "")
    .trim()
    .slice(0, maxLen);
}

function clipStripeMeta(value) {
  const s = String(value ?? "").trim();
  return s.length <= STRIPE_META_MAX_LEN ? s : s.slice(0, STRIPE_META_MAX_LEN);
}

function parseCentsToUsd(unitAmount) {
  const n = Number(unitAmount);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(n) / 100;
}

/**
 * Normalizes plain strings, clearcut product objects, or Stripe/ACP line_items
 * into the shape accepted by clearcut. `verify_cart_clearance` and `/api/agent/cart`.
 */
export function normalizeLineItems(lineItems) {
  if (!Array.isArray(lineItems)) return [];
  const out = [];
  for (const raw of lineItems.slice(0, 50)) {
    if (typeof raw === "string") {
      const s = raw.trim().slice(0, 120);
      if (s.length >= 2) out.push(s);
      continue;
    }
    if (!raw || typeof raw !== "object") continue;

    const prodData = raw.price_data && typeof raw.price_data === "object" ? raw.price_data.product_data : null;
    const prodMeta = (prodData && prodData.metadata && typeof prodData.metadata === "object")
      ? prodData.metadata
      : (raw.metadata && typeof raw.metadata === "object" ? raw.metadata : {});

    const name = String(
      raw.name ||
      raw.product_name ||
      raw.title ||
      raw.query ||
      (prodData && prodData.name) ||
      ""
    ).trim().slice(0, 120);

    const upc = String(
      raw.upc ||
      raw.gtin ||
      raw.gtin_upc ||
      raw.barcode ||
      prodMeta.upc ||
      prodMeta.gtin ||
      ""
    ).replace(/[^0-9]/g, "").slice(0, 20);

    const brandName = String(
      raw.brand_name ||
      raw.brand ||
      prodMeta.brand_name ||
      prodMeta.brand ||
      ""
    ).trim().slice(0, 80);

    const ingredients = String(
      raw.ingredients ||
      prodMeta.ingredients ||
      ""
    ).trim().slice(0, 2000);

    const price = raw.price !== undefined
      ? raw.price
      : (raw.price_data && raw.price_data.unit_amount !== undefined
          ? parseCentsToUsd(raw.price_data.unit_amount)
          : (raw.unit_amount !== undefined ? parseCentsToUsd(raw.unit_amount) : undefined));

    const sizeOz = raw.size_oz !== undefined ? raw.size_oz : prodMeta.size_oz;
    const quantity = Number.isFinite(Number(raw.quantity)) && Number(raw.quantity) > 0
      ? Number(raw.quantity)
      : undefined;

    if (!name && !upc && !ingredients) continue;

    const itemObj = {};
    if (name) itemObj.name = name;
    if (brandName) itemObj.brand_name = brandName;
    if (upc) itemObj.upc = upc;
    if (ingredients) itemObj.ingredients = ingredients;
    if (price !== undefined) itemObj.price = price;
    if (sizeOz !== undefined) itemObj.size_oz = sizeOz;
    if (quantity !== undefined) itemObj.quantity = quantity;

    out.push(itemObj);
  }
  return out;
}

function getItemLabel(item) {
  if (typeof item === "string") return item;
  return String(item.name || item.upc || "item").slice(0, 80);
}

function buildFallbackReceiptUrl(normalizedItems, store) {
  const labels = normalizedItems.map(getItemLabel).filter(Boolean).slice(0, 20);
  const qs = `basket=${encodeURIComponent(labels.join("|"))}${store ? `&store=${encodeURIComponent(store)}` : ""}&ref=stripe_acp`;
  const url = `https://clearcut.info/?${qs}`;
  return url.length <= STRIPE_META_MAX_LEN ? url : "https://clearcut.info/carts/index";
}

function safeStripeReceiptUrl(rawUrl, normalizedItems, store) {
  const candidate = String(rawUrl || "").trim();
  if (candidate && candidate.length <= STRIPE_META_MAX_LEN) {
    return candidate;
  }
  return buildFallbackReceiptUrl(normalizedItems, store);
}

function expectedRequestedQuery(item, isPartnerRail = false) {
  if (typeof item === "string") {
    const rawStr = item.trim().slice(0, 120);
    if (!isPartnerRail) return rawStr.toLowerCase();
    const pureDigits = rawStr.replace(/[^0-9]/g, "");
    if (pureDigits.length >= 8 && pureDigits.length === rawStr.length) return pureDigits;
    return rawStr
      .replace(/^[\d]{1,3}[\.\)\-\s]+/, "")
      .replace(/^[\-\*\•\s]+/, "")
      .replace(/\$[\d\.]+.*$/, "")
      .trim()
      .toLowerCase();
  }
  if (!item || typeof item !== "object") return "";
  if (String(item.ingredients || "").trim().length >= 3) {
    const upcStr = String(item.upc || "").replace(/[^0-9]/g, "").slice(0, 20);
    const pName = String(item.name || item.query || "Cart Item").trim().slice(0, 120);
    return (upcStr || pName).toLowerCase();
  }
  const rawStr = String(item.upc || item.query || item.name || "").trim().slice(0, 120);
  if (!isPartnerRail) return rawStr.toLowerCase();
  const pureDigits = rawStr.replace(/[^0-9]/g, "");
  if (pureDigits.length >= 8 && pureDigits.length === rawStr.length) return pureDigits;
  return rawStr
    .replace(/^[\d]{1,3}[\.\)\-\s]+/, "")
    .replace(/^[\-\*\•\s]+/, "")
    .replace(/\$[\d\.]+.*$/, "")
    .trim()
    .toLowerCase();
}

async function normalizeGateResponse(rawGate, {
  rail,
  normalizedItems,
  store,
  blockOnUnverified,
  blockOnCaught,
  requireSignedReceipt,
  verifySignedReceipt,
  jwks,
  jwksUrl,
  expectedIss,
  fetchImpl,
}) {
  const isPartnerRail = rail === "partner_cart_api";
  const items = Array.isArray(rawGate && rawGate.items) ? rawGate.items : [];
  const totalCount = isPartnerRail
    ? normalizedItems.length
    : Number((rawGate && rawGate.summary && rawGate.summary.total_items) ?? items.length);

  let matchedCount = 0;
  let blockedCount = 0;
  let caughtCount = 0;
  let warnedCount = 0;
  const unverifiedLabels = [];
  const blockedReasons = [];

  for (const it of items) {
    const isUnindexed = isPartnerRail
      ? it.status === "unindexed_queued"
      : it.found === false;

    if (isUnindexed) {
      unverifiedLabels.push(String(it.requested_query || it.name || "unindexed item"));
      continue;
    }

    matchedCount++;
    const label = String(it.product_name || it.name || it.requested_query || "item");
    const clearance = String(it.clearance || "PASS");
    const stamp = String(it.verdict_stamp || "");

    if (clearance === "BLOCK") {
      blockedCount++;
      const recalls = Array.isArray(it.active_fda_recalls) ? it.active_fda_recalls : [];
      const firstRecall = recalls[0];
      const recallDetail = firstRecall
        ? `${firstRecall.classification || "FDA Recall"} (${firstRecall.firm || "verified firm"}): ${firstRecall.reason || firstRecall.product || "active alert"}`
        : (Array.isArray(it.clearance_reasons) && it.clearance_reasons.length ? it.clearance_reasons.join(", ") : "ACTIVE_FDA_RECALL");
      blockedReasons.push(`ACTIVE_FDA_RECALL: ${label} — ${recallDetail}`);
    } else if (clearance === "WARN") {
      warnedCount++;
    }

    if (stamp === "CAUGHT") {
      caughtCount++;
      if (blockOnCaught) {
        const hook = String(it.summary || it.back_filing_reality || "Legal 21 CFR front-vs-back label loophole");
        blockedReasons.push(`CAUGHT_LABEL_LOOPHOLE: ${label} — ${hook}`);
      }
    }
  }

  const unverifiedCount = Math.max(0, totalCount - matchedCount, unverifiedLabels.length);
  if (blockOnUnverified && unverifiedCount > 0) {
    blockedReasons.push(
      `UNVERIFIED_ITEMS_PRESENT: ${unverifiedCount} item(s) not indexed (${unverifiedLabels.slice(0, 5).join(", ")})`
    );
  }

  const rawReplacements = isPartnerRail
    ? (Array.isArray(rawGate && rawGate.recommended_cart_swaps) ? rawGate.recommended_cart_swaps : [])
    : (Array.isArray(rawGate && rawGate.claim_matched_replacements) ? rawGate.claim_matched_replacements : []);

  const replacements = rawReplacements.map((r) => {
    if (isPartnerRail) {
      const rep = r.replace_with || {};
      return {
        caught_item: String(r.drop_item || ""),
        reason: String(r.reason_to_drop || ""),
        honest_replacement: {
          id: rep.counterpart_id || null,
          name: String(rep.counterpart_name || ""),
          why: String(rep.why_uncompromised || ""),
          url: String(rep.preferred_store_url || rep.amazon_url || ""),
        },
      };
    }
    const rep = r.honest_replacement || {};
    return {
      caught_item: String(r.caught_item || ""),
      reason: String(r.reason || ""),
      honest_replacement: {
        id: rep.id || null,
        name: String(rep.name || ""),
        why: String(rep.why || ""),
        url: String(rep.url || ""),
      },
    };
  });

  const rawJsonClearance = String((rawGate && rawGate.cart_clearance) || "").trim();
  let cartClearance = rawJsonClearance || "WARN";
  if (blockedCount > 0) {
    cartClearance = "BLOCK";
  } else if (unverifiedCount > 0 && cartClearance === "PASS") {
    cartClearance = "WARN";
  } else if (warnedCount > 0 && cartClearance === "PASS") {
    cartClearance = "WARN";
  }

  // Cryptographic offline Ed25519 JWS receipt verification — strictly pinned to caller jwks / jwksUrl (NEVER rawGate.jwks_url)
  const rawJws = typeof (rawGate && rawGate.clearance_jws) === "string" ? rawGate.clearance_jws.trim() : "";
  const effectiveJwksUrl = String(jwksUrl || DEFAULT_JWKS_URL).trim();
  let jwsVerified = false;
  let jwsClaims = null;

  if (rawJws && (verifySignedReceipt || requireSignedReceipt)) {
    if (rawJws.length > STRIPE_META_MAX_LEN) {
      cartClearance = "BLOCK";
      blockedReasons.push(`OVERSIZED_CLEARANCE_JWS: clearance_jws length ${rawJws.length} exceeds Stripe ${STRIPE_META_MAX_LEN}-char metadata cap`);
    } else if (effectiveJwksUrl.length > STRIPE_META_MAX_LEN) {
      cartClearance = "BLOCK";
      blockedReasons.push(`INVALID_CLEARANCE_JWS: jwksUrl exceeds Stripe ${STRIPE_META_MAX_LEN}-char metadata cap`);
    } else {
      try {
        const vr = jwks
          ? await verifyClearanceJws(rawJws, jwks, { expectedIss })
          : await verifyClearanceJwsWithUrl(rawJws, effectiveJwksUrl, { fetchImpl, expectedIss });
        if (!vr.valid) {
          cartClearance = "BLOCK";
          blockedReasons.push(`INVALID_CLEARANCE_JWS: ${vr.error}`);
        } else {
          const claims = vr.payload || {};
          const signedClr = String(claims.clr || "");
          // 1. Authoritative clearance binding: signed clr must not be BLOCK and must match JSON & computed cart clearance
          if (signedClr === "BLOCK") {
            cartClearance = "BLOCK";
            blockedReasons.push("INVALID_CLEARANCE_JWS: signed receipt clearance is BLOCK");
          } else if (rawJsonClearance && signedClr !== rawJsonClearance) {
            cartClearance = "BLOCK";
            blockedReasons.push(`INVALID_CLEARANCE_JWS: signed receipt clr (${signedClr}) mismatches JSON cart_clearance (${rawJsonClearance})`);
          } else if (signedClr !== cartClearance) {
            cartClearance = "BLOCK";
            blockedReasons.push(`INVALID_CLEARANCE_JWS: signed receipt clr (${signedClr}) mismatches computed cart clearance (${cartClearance})`);
          } else if (typeof claims.n !== "number" || claims.n !== normalizedItems.length || items.length !== normalizedItems.length) {
            // 2. Cart item count binding
            cartClearance = "BLOCK";
            blockedReasons.push(`INVALID_CLEARANCE_JWS: signed item count n (${String(claims.n)}) or returned items (${items.length}) mismatches requested cart (${normalizedItems.length})`);
          } else if (typeof claims.m === "number" && claims.m !== matchedCount) {
            cartClearance = "BLOCK";
            blockedReasons.push(`INVALID_CLEARANCE_JWS: signed matched count m (${claims.m}) mismatches returned matched items (${matchedCount})`);
          } else {
            // 3. Request-to-response query binding + canonical SHA-256 item digest binding
            const expectedQueries = normalizedItems.map((it) => expectedRequestedQuery(it, isPartnerRail)).sort();
            const returnedQueries = items.map((it) => String((it && it.requested_query) || "").trim().slice(0, 120).toLowerCase()).sort();
            const queriesMatch = expectedQueries.length === returnedQueries.length && expectedQueries.every((q, idx) => q && q === returnedQueries[idx]);

            const serverItemKeys = isPartnerRail
              ? items.map((it) => String((it && (it.product_id || it.requested_query)) || ""))
              : items.map((it) => String((it && (it.gtin_upc || it.id || it.requested_query)) || ""));
            const expectedServerSha = await computeItemsDigestHex(serverItemKeys);
            const expectedRequestSha = await computeItemsDigestHex(expectedQueries);
            const signedSha = typeof claims.sha === "string" ? claims.sha.toLowerCase() : "";

            if (!queriesMatch) {
              cartClearance = "BLOCK";
              blockedReasons.push("INVALID_CLEARANCE_JWS: response items do not match requested cart (cross-cart replay rejected)");
            } else if (!signedSha || (signedSha !== expectedServerSha && signedSha !== expectedRequestSha)) {
              cartClearance = "BLOCK";
              blockedReasons.push(`INVALID_CLEARANCE_JWS: signed item digest sha (${signedSha}) mismatches cart digest (${expectedServerSha})`);
            } else {
              jwsVerified = true;
              jwsClaims = claims;
            }
          }
        }
      } catch (err) {
        cartClearance = "BLOCK";
        blockedReasons.push(`INVALID_CLEARANCE_JWS: ${String(err && err.message ? err.message : err)}`);
      }
    }
  } else if (requireSignedReceipt && !rawJws) {
    cartClearance = "BLOCK";
    blockedReasons.push("MISSING_CLEARANCE_JWS: signed receipt required but not returned");
  }

  const allowed = blockedReasons.length === 0 && cartClearance !== "BLOCK";
  const receiptUrl = safeStripeReceiptUrl(
    rawGate && rawGate.visual_basket_receipt_url,
    normalizedItems,
    store
  );
  const verifiedAt = String((rawGate && rawGate.verified_at) || new Date().toISOString());

  const stripeMetadata = {
    clearcut_clearance: clipStripeMeta(cartClearance),
    clearcut_matched: clipStripeMeta(String(matchedCount)),
    clearcut_total: clipStripeMeta(String(totalCount)),
    clearcut_blocked: clipStripeMeta(String(blockedCount)),
    clearcut_caught: clipStripeMeta(String(caughtCount)),
    clearcut_receipt_url: receiptUrl,
    clearcut_verified_at: clipStripeMeta(verifiedAt),
    ...(jwsVerified && rawJws && rawJws.length <= STRIPE_META_MAX_LEN
      ? {
          clearcut_jws: rawJws,
          clearcut_jwks: effectiveJwksUrl,
        }
      : {}),
  };

  return {
    allowed,
    cart_clearance: cartClearance,
    jws_verified: jwsVerified,
    ...(jwsVerified ? { clearance_jws: rawJws, jwks_url: effectiveJwksUrl, jws_claims: jwsClaims } : {}),
    blocked_reasons: blockedReasons,
    replacements,
    stripe_metadata: stripeMetadata,
    raw_gate: rawGate,
  };
}

function buildFailClosedResult(reason, totalCount) {
  const verifiedAt = new Date().toISOString();
  return {
    allowed: false,
    cart_clearance: "BLOCK",
    jws_verified: false,
    blocked_reasons: [reason],
    replacements: [],
    stripe_metadata: {
      clearcut_clearance: "BLOCK",
      clearcut_matched: "0",
      clearcut_total: clipStripeMeta(String(totalCount)),
      clearcut_blocked: clipStripeMeta(String(totalCount)),
      clearcut_caught: "0",
      clearcut_receipt_url: "https://clearcut.info/?ref=stripe_acp_error",
      clearcut_verified_at: clipStripeMeta(verifiedAt),
    },
    raw_gate: null,
  };
}

export function createClearcutStripeGate({
  apiKey,
  mode = "block_recalls_and_unverified",
  blockOnCaught = false,
  blockOnUnverified,
  store = "amazon",
  endpoint = DEFAULT_MCP_ENDPOINT,
  partnerCartEndpoint = DEFAULT_PARTNER_CART_ENDPOINT,
  requireSignedReceipt = false,
  verifySignedReceipt = true,
  jwks = null,
  jwksUrl = DEFAULT_JWKS_URL,
  expectedIss = DEFAULT_ISSUER,
  timeoutMs = 15000,
  fetchImpl = globalThis.fetch,
} = {}) {
  const rawKey = apiKey !== undefined ? apiKey : (typeof process !== "undefined" && process.env ? process.env.CLEARCUT_AGENT_KEY : "");
  const resolvedKey = cleanHeaderValue(rawKey, 256);
  const hasPartnerKey = resolvedKey.length >= 16;

  const effectiveBlockOnUnverified = typeof blockOnUnverified === "boolean"
    ? blockOnUnverified
    : (mode === "block_recalls_and_unverified" || mode === "strict");
  const effectiveBlockOnCaught = Boolean(blockOnCaught) || mode === "strict";
  const safeTimeoutMs = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
    ? Math.max(1000, Math.min(30000, Math.round(Number(timeoutMs))))
    : 15000;

  async function verifyBeforePayment(lineItems, callOpts = {}) {
    const normalizedItems = normalizeLineItems(lineItems);
    if (normalizedItems.length === 0) {
      return buildFailClosedResult("EMPTY_OR_INVALID_CART: no verifiable line items provided", 0);
    }

    const activeStore = String((callOpts && callOpts.store) || store || "amazon").trim().toLowerCase();
    const idempotencyKey = cleanHeaderValue(callOpts && callOpts.idempotencyKey, 128);
    const normOpts = {
      normalizedItems,
      store: activeStore,
      blockOnUnverified: effectiveBlockOnUnverified,
      blockOnCaught: effectiveBlockOnCaught,
      requireSignedReceipt: Boolean(requireSignedReceipt),
      verifySignedReceipt: Boolean(verifySignedReceipt),
      jwks,
      jwksUrl,
      expectedIss,
      fetchImpl,
    };

    try {
      if (hasPartnerKey) {
        const headers = {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "X-Clearcut-Client": CLIENT_HEADER,
          "X-Clearcut-Agent-Key": resolvedKey,
        };
        if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
        const res = await fetchImpl(partnerCartEndpoint, {
          method: "POST",
          headers,
          signal: AbortSignal.timeout(safeTimeoutMs),
          body: JSON.stringify({ store_preference: activeStore, cart_items: normalizedItems }),
        });
        if (!res.ok) {
          return buildFailClosedResult(`CLEARCUT_PARTNER_HTTP_${res.status}: fail-closed pre-checkout halt`, normalizedItems.length);
        }
        const data = await res.json();
        if (!data || data.ok === false) {
          return buildFailClosedResult(`CLEARCUT_PARTNER_ERROR: ${(data && data.error) || "invalid response"}`, normalizedItems.length);
        }
        return normalizeGateResponse(data, { rail: "partner_cart_api", ...normOpts });
      }

      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "X-Clearcut-Client": CLIENT_HEADER,
        },
        signal: AbortSignal.timeout(safeTimeoutMs),
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "verify_cart_clearance",
            arguments: { items: normalizedItems, store: activeStore },
          },
        }),
      });
      if (!res.ok) {
        return buildFailClosedResult(`CLEARCUT_MCP_HTTP_${res.status}: fail-closed pre-checkout halt`, normalizedItems.length);
      }
      const rpc = await res.json();
      if (!rpc || rpc.error || !rpc.result || !rpc.result.structuredContent) {
        const msg = (rpc && rpc.error && rpc.error.message) || "invalid MCP response";
        return buildFailClosedResult(`CLEARCUT_MCP_ERROR: ${msg}`, normalizedItems.length);
      }
      return normalizeGateResponse(rpc.result.structuredContent, { rail: "public_mcp", ...normOpts });
    } catch (err) {
      const detail = err && err.message ? err.message : String(err);
      return buildFailClosedResult(`CLEARCUT_GATE_UNAVAILABLE: ${detail}`, normalizedItems.length);
    }
  }

  return {
    verifyBeforePayment,
    wrapStripeCheckoutTool(stripeCheckoutFn, overrideOpts = {}) {
      return wrapStripeCheckoutTool(stripeCheckoutFn, {
        apiKey: rawKey,
        mode,
        blockOnCaught,
        blockOnUnverified,
        store,
        endpoint,
        partnerCartEndpoint,
        requireSignedReceipt,
        verifySignedReceipt,
        jwks,
        jwksUrl,
        expectedIss,
        timeoutMs: safeTimeoutMs,
        fetchImpl,
        ...overrideOpts,
      });
    },
  };
}

export function wrapStripeCheckoutTool(stripeCheckoutFn, gateOpts = {}) {
  if (typeof stripeCheckoutFn !== "function") {
    throw new TypeError("wrapStripeCheckoutTool requires a checkout function");
  }
  const { extractLineItems, extractStore, extractIdempotencyKey, ...coreGateOpts } = gateOpts;
  const gate = createClearcutStripeGate(coreGateOpts);

  return async function guardedStripeCheckout(checkoutPayload = {}, ...restArgs) {
    const lineItems = typeof extractLineItems === "function"
      ? extractLineItems(checkoutPayload)
      : (checkoutPayload.line_items || checkoutPayload.items || checkoutPayload.cart_items || []);
    const callStore = typeof extractStore === "function"
      ? extractStore(checkoutPayload)
      : checkoutPayload.store;
    const idempotencyKey = typeof extractIdempotencyKey === "function"
      ? extractIdempotencyKey(checkoutPayload)
      : (checkoutPayload.idempotencyKey || checkoutPayload.idempotency_key || checkoutPayload.checkout_session_id);

    const verdict = await gate.verifyBeforePayment(lineItems, { store: callStore, idempotencyKey });
    if (!verdict.allowed) {
      return {
        executed: false,
        halted: true,
        reason: "clearcut_pre_checkout_gate_blocked",
        gate: verdict,
      };
    }

    const mergedMetadata = {
      ...(checkoutPayload.metadata && typeof checkoutPayload.metadata === "object" ? checkoutPayload.metadata : {}),
      ...verdict.stripe_metadata,
    };
    const enrichedPayload = { ...checkoutPayload, metadata: mergedMetadata };
    if (checkoutPayload.payment_intent_data && typeof checkoutPayload.payment_intent_data === "object") {
      enrichedPayload.payment_intent_data = {
        ...checkoutPayload.payment_intent_data,
        metadata: {
          ...(checkoutPayload.payment_intent_data.metadata && typeof checkoutPayload.payment_intent_data.metadata === "object"
            ? checkoutPayload.payment_intent_data.metadata
            : {}),
          ...verdict.stripe_metadata,
        },
      };
    }

    const checkoutResult = await stripeCheckoutFn(enrichedPayload, ...restArgs);
    return {
      executed: true,
      halted: false,
      gate: verdict,
      checkout_result: checkoutResult,
    };
  };
}
