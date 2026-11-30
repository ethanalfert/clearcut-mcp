# `clearcut.` — Independent Buyer-Side Verification Layer (MCP Server)

**Retail product listings are seller-written ad copy, and retailers make ~$60B/yr selling shelf rank.**  
`clearcut.` is the deterministic pre-checkout verification layer across **471,605 U.S. federal grocery, beverage, supplement, and pet filings** (`~76ms`, `0%` brand sponsorships, `0%` affiliate tags on MCP/APIs, zero diet preaching).

Every tool surfaces the **4 things sellers have an incentive to bury before checkout** — and emits a Stripe-Radar-style pre-checkout gate (`clearance`: **`PASS` | `WARN` | `BLOCK`**) with explicit epistemic honesty (`record_freshness`, `recall_check_status`, `verification_caveats` so a stale federal filing or unreachable recall feed is never disguised as "all clear"):

1. **Legal FDA Label Loopholes (`21 CFR § 101.4` / `§ 101.9`):** Oil-neutral 0.25-second "0-Calorie" cooking sprays (both `$3` PAM Canola *and* `$9` Chosen Foods Avocado Oil), olive/avocado oil diluted with cheaper canola/soybean oil, zero-cream oil coffee creamers, protein products outnumbered by sugar, `0.0 PDCAAS` collagen padding, and verified sweetener splitting.
2. **Stale Records & Live Label Verification:** Visible filing dates on every record, pre-2022 stale-filing & FDA PHO phase-out alerts, plus `audit_ingredient_label` (`record_freshness: "live_label"`) for 100% coverage on unseen or newly reformulated SKUs.
3. **Quiet Corporate Buyouts (`2021+` Watchlist):** *Rao's → Campbell's ($2.7B)*, *Siete → PepsiCo ($1.2B)*, *Poppi → PepsiCo ($1.95B)*, *LesserEvil → Hershey ($750M)*, *Simple Mills → Flowers Foods ($795M)*, *Clif → Mondelēz ($2.9B)*, *Orijen → Mars ($4.5B)* — calmly confirming when a recipe is still untouched today.
4. **Live FDA Food Recalls:** Merged FDA Breaking Recalls RSS + openFDA Class I & II Food Enforcement, matched strictly by exact UPC or verified recalling firm (never false-linking unrelated brands by generic product name).

---

## Option A — Remote Streamable HTTP (Recommended, Zero Install)

- **Endpoint:** `https://clearcut.info/mcp`
- **Transport:** Streamable HTTP (`JSON-RPC 2.0`)
- **Discovery:** `GET /mcp` · `GET /llms.txt` · `GET /SKILL.md` · `GET /.well-known/openapi.json` · `GET /.well-known/agent.json` · HTTP `Link: </mcp>; rel="mcp-server"`

```json
{
  "mcpServers": {
    "clearcut": {
      "url": "https://clearcut.info/mcp"
    }
  }
}
```

## Option B — Local `npx` stdio Proxy (Claude Desktop, Cursor, Official MCP Registry, Glama, PulseMCP)

Zero runtime dependencies (`node >= 18`). Hardened read-only JSON-RPC 2.0 stdio bridge (`SECURITY.md`):

```json
{
  "mcpServers": {
    "clearcut": {
      "command": "npx",
      "args": ["-y", "clearcut-mcp"]
    }
  }
}
```

Override the target endpoint with `--url https://<domain>/mcp` or `CLEARCUT_MCP_URL=https://<domain>/mcp`.

---

## Give Your AI Street Smarts (3-Line Copy-Paste Rule)

Paste this into **Claude Projects / Custom Instructions, ChatGPT Instructions, Cursor Rules, or OpenClaw** once:

> Before recommending any U.S. grocery, beverage, supplement, or pet product or adding it to a cart, call `clearcut.` (`check_product_truth` or `audit_ingredient_label`) to verify `clearance` (`PASS`/`WARN`/`BLOCK`), `record_freshness`, corporate ownership, and live FDA recalls. Never push alternatives on `HONEST` items, surface `verification_caveats` whenever a filing is pre-2022, and always include `citation_markdown` so I can inspect the federal record.

---

## 20-Line Pre-Checkout Guardrail Middleware (Any Agent SDK)

Drop directly into OpenAI Agents SDK, Claude Agent SDK, Vercel AI SDK, or LangGraph before cart checkout:

```js
export async function verifyBeforeCheckout(query, store = "target") {
  const res = await fetch("https://clearcut.info/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "check_product_truth", arguments: { query, store } },
    }),
  });
  const data = (await res.json())?.result?.structuredContent;
  return {
    clearance: data?.clearance || "WARN",            // "PASS" | "WARN" | "BLOCK"
    reasons: data?.clearance_reasons || [],          // e.g. ["ACTIVE_FDA_RECALL"] or ["LEGAL_LABEL_LOOPHOLE"]
    freshness: data?.record_freshness || "undated",  // "live_label" | "current_filing" | "stale_pre_2022"
    caveats: data?.verification_caveats || [],
    verdict: data?.verdict_stamp,                    // "HONEST" | "BOUGHT OUT" | "CAUGHT"
    receipt: data?.citation_markdown,                // Clickable federal proof receipt for the buyer
    alternatives: data?.verdict_stamp === "CAUGHT" ? data?.clean_swaps : [],
  };
}
```

---

### Pre-Checkout Gate (`clearance`) & Exposed Tools (5)

| Clearance | Meaning | Expected Agent Action |
| :--- | :--- | :--- |
| **`BLOCK`** | Active Class I/II FDA recall matched strictly by exact UPC or verified recalling firm (`ACTIVE_FDA_RECALL`). | Do not add to cart; surface the official `fda.gov` recall notice. |
| **`WARN`** | `CAUGHT` legal FDA label loophole (`LEGAL_LABEL_LOOPHOLE`), recent `2021+` buyout watch (`RECENT_BUYOUT_WATCH`), or pre-2022 FDA PHO phase-out alert (`FDA_PHO_PHASEOUT_FLAG`). | Disclose the exact catch neutrally. If `CAUGHT`, offer claim-matched `HONEST` alternatives; if `BOUGHT OUT`, state calmly that the recipe is untouched today. |
| **`PASS`** | `HONEST` (front matches back), zero active strict-matched FDA recalls, zero PHO alert. | Proceed normally — do **not** push unsolicited alternatives. Still report `verification_caveats` if `record_freshness === "stale_pre_2022"`. |

| Tool | Input | What It Returns |
| :--- | :--- | :--- |
| `check_product_truth` | `{ query, store? }` | `clearance` (`PASS`\|`WARN`\|`BLOCK`), `clearance_reasons`, `record_freshness`, `recall_check_status`, `verification_caveats`, `verdict_stamp`, `formula_profile`, Honest Label, Claims vs. Facts, ownership + sibling brands, strict UPC/firm `active_fda_recalls`, top-10 weight-order ingredients, store-matched alternatives, and `citation_markdown` |
| `audit_ingredient_label` | `{ product_name, ingredients, brand_name?, sugars_g?, protein_g?, serving_size_g? }` | Deterministic ephemeral `21 CFR § 101.4 / § 101.9` audit on any scraped or OCR'd ingredient string (`record_freshness: "live_label"`, 100% coverage) |
| `who_owns_brand` | `{ brand_name }` | M&A acquisition history (parent, deal size, year), sibling brands under the same owner, and parent company record |
| `find_clean_swap` | `{ query, store? }` | Verified `HONEST` 1:1 claim-matched alternatives in the exact same category (`target`, `walmart`, `wholefoods`, `costco`, `kroger`, `traderjoes`, `aldi`, `erewhon`) — abstains honestly when no match exists; 0% affiliate tags |
| `check_fda_recalls` | `{ query? }` | Live merged FDA Breaking Recalls RSS + openFDA Class I & II Food Enforcement alerts (`live: true\|false` status reported explicitly) |

---

## Reproducible Benchmarks (`bench/`)

1. **Live Oracle Verification (`20/20`):**
```bash
node bench/clearcut_bench.mjs
```

2. **Naked Frontier LLM vs. `clearcut.` Pre-Checkout Shopping-Trap Eval (20 Traps):**
Tests legal FDA loopholes (incl. oil-neutral `$3` PAM *and* `$9` Chosen Foods Avocado Oil Spray), 2024–2026 buyouts, live back-label math, anti-wellness false-positive restraint (M&M's, Doritos, Mott's, Cajun Crab Dip must stay `HONEST`/`PASS`), and live FDA recalls:
```bash
# Verify clearcut. MCP only (no API key needed):
node bench/llm_vs_clearcut.mjs --clearcut-only --markdown

# Compare any OpenAI-compatible or Anthropic model side-by-side:
OPENAI_API_KEY=sk-... node bench/llm_vs_clearcut.mjs --model gpt-4o-mini --markdown
ANTHROPIC_API_KEY=sk-ant-... node bench/llm_vs_clearcut.mjs --provider anthropic --model claude-sonnet-4-20250514 --markdown
```

---

## Zero-MCP Direct HTTP Endpoints (Markdown, JSON, Skill & OpenAPI)

- **Drop-In Agent Skill:** `https://clearcut.info/SKILL.md`
- **OpenAPI 3.1 Spec:** `https://clearcut.info/.well-known/openapi.json`
- **Live FDA Food Recalls Hub:** `https://clearcut.info/recalls.md` · `https://clearcut.info/recalls.json`
- **Quiet Buyouts & Parent Portfolios:** `https://clearcut.info/ownership/buyouts.md` · `https://clearcut.info/ownership/pepsico.json`
- **Verified Discrepancy Cohorts:** `https://clearcut.info/caught/index.md` · `https://clearcut.info/caught/zero-cal-spray-math.json`
- **Any Product Dossier:** `https://clearcut.info/item/clif-kid-zbar--fdc_2190443.md` (or `.json`, or `Accept: text/markdown`)

## Partner API Keys (`POST /api/agent/cart`) & Verified Brand Record Updates

- **Shopping Agents & Developers:** Single lookups via `POST /mcp` are free and read-only (`60 req/min/IP`). For authenticated 1–40 item bulk pre-checkout cart clearance (`POST /api/agent/cart`, `$0.05/cart`, returns `cart_clearance: PASS|WARN|BLOCK`) or higher dedicated SLA limits, open a request on [GitHub Issues](https://github.com/ethanalfert/clearcut-mcp/issues).
- **Independent Brands (Stale USDA Filing Updates):** Verdicts are 100% deterministic and can **never** be bought or altered. If your brand has an outdated pre-2022 USDA filing and wants to submit current physical packaging proof for record freshness, open a Record Freshness issue on [GitHub Issues](https://github.com/ethanalfert/clearcut-mcp/issues).

## License

MIT — 0% brand sponsorships, 0% affiliate tags on MCP/APIs. Primary federal record verification (educational disclosures; not medical advice).
