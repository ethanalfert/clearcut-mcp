/**
 * clearcut. — 15-Line Zero-Auth Pre-Checkout Guard (Node/ESM, zero deps).
 *
 * Wrap any shopping agent's `add_to_cart` or `checkout` call to enforce the
 * deterministic 5-state contract (`HONEST | WATCH | CAUGHT | RECALLED | UNKNOWN`)
 * in ~50ms with 0% ads and 0% affiliate tags.
 */

const CLEARCUT_MCP_URL = "https://clearcut.info/mcp";

export async function guardCartBeforeCheckout(items, store = "amazon") {
  const res = await fetch(CLEARCUT_MCP_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "verify_cart_clearance", arguments: { items, store } },
    }),
  });
  const rpc = await res.json();
  const data = JSON.parse(rpc?.result?.content?.[0]?.text || "{}");
  return {
    cart_clearance: data.cart_clearance || "WARN",
    items: (data.items || []).map((it) => ({
      query: it.requested_query || it.name,
      state: it.verdict_5state || "UNKNOWN",
      why: it.verdict_summary || it.note || "",
      honest_swap: it.alternatives?.[0]?.name || null,
    })),
    receipt_footer: data.shareable_receipt_footer || data.visual_basket_receipt_url || "",
  };
}

// Quick test: node deploy/mcp/examples/checkout-guard.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  const out = await guardCartBeforeCheckout(["Kraft Mayo With Olive Oil", "Doritos Nacho Cheese"], "target");
  console.log(JSON.stringify(out, null, 2));
}
