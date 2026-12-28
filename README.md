# `clearcut.` — Buyer-Side Grocery Verification Layer (MCP Server)

**To an AI shopping agent, a retail product listing is seller-written ad copy — and retailers make ~$60B/yr selling top shelf rank.**  
`clearcut.` is the independent pre-checkout verification layer across **471,679 U.S. federal grocery, beverage, supplement, and pet filings** (`clearcut-eval-v1`: `115/120 (95.8%)`, `p50 24.45ms / p95 26.13ms` local edge CI, `0%` brand sponsorships, `0%` affiliate tags on MCP/APIs, zero diet preaching).

Every check compares the **front-of-box ad** against the **back-of-box mandatory legal admission** — emitting a deterministic pre-checkout gate (`clearance`: **`PASS` | `WARN` | `BLOCK`**) with explicit epistemic honesty (`record_freshness`, `recall_check_status`, `verification_caveats` so a stale federal filing or unreachable recall feed is never disguised as verified certainty):

1. **Legal FDA Label Loopholes (`21 CFR § 101.4` / `§ 101.9`):** Oil-neutral 0.25-second `"0-Calorie"` cooking sprays (`438` sprays across canola, soybean, olive, avocado & coconut oil all rounding `<5 kcal` to `0`), olive/avocado oil diluted with cheaper canola/soybean oil, zero-cream oil coffee creamers, protein products outnumbered by sugar, `0.0 PDCAAS` collagen padding, and verified sweetener splitting.
2. **Stale Records & Live Label Verification:** Visible filing dates on every record, pre-2022 stale-filing & FDA PHO phase-out alerts, plus `audit_ingredient_label` (`record_freshness: "live_label"`) for 100% coverage on unseen or newly reformulated SKUs.
3. **Quiet Corporate Buyouts (`2021+` Watchlist) & Store-Brand Truth:** *Rao's → Campbell's ($2.7B)*, *Siete → PepsiCo ($1.2B)*, *Poppi → PepsiCo ($1.95B)*, *LesserEvil → Hershey ($750M)*, *Simple Mills → Flowers Foods ($795M)*, *Clif → Mondelēz ($2.9B)*, *Orijen → Mars ($4.5B)* — calmly confirming when a recipe is still untouched today, and separating retailer store brands (*Kirkland → Costco*, *Great Value → Walmart*, *365 → Amazon/Whole Foods*) from unmapped corporate filers.
4. **Live FDA Food Recalls:** Merged FDA Breaking Recalls RSS + openFDA Class I & II Food Enforcement, matched strictly by exact UPC or verified recalling firm (never false-linking unrelated brands by generic product name).

---

## Why Shopping Agents Need a Buyer-Side Gate (10/10 Everyday Shelf Leaders Trigger `WARN`)

Cheap ingredient substitutions generate the gross margin that buys eye-level and `#1` Sponsored shelf placement:

| Everyday Search | Dominant Shelf Leader | Back-Label Legal Admission (`clearcut.`) | Same-Aisle `HONEST` Counterpart |
| :--- | :--- | :--- | :--- |
| `olive oil mayonnaise` | **Kraft Mayo With Olive Oil** (`CAUGHT`) | `#1 Water`, cut with refined canola & soybean oil | **Sir Kensington's Avocado Oil Mayo** (`8 ing`, `#1 Avocado Oil`) |
| `0 calorie cooking spray` | **PAM Original Spray** (`CAUGHT`) | `0.25s` mist rounds `100% oil` (`<5 kcal`) to `0 Calories` | **Chosen Foods 100% Pure Avocado Oil** (`1 ing`, liquid oil) |
| `vanilla coffee creamer` | **Coffee-mate French Vanilla** (`CAUGHT`) | `#1 Water`, `#2 Sugar`, `#3 Vegetable Oil` (`0%` real cream) | **Organic Valley French Vanilla Half & Half** (`5 ing`, real milk & cream) |
| `kids organic oatmeal bar` | **Clif Kid Zbar** (`CAUGHT` · Mondelēz) | Splits sweetness across `4` syrups/sugars so Oats keep `#1` | **Lärabar Cherry Pie Bar** (`3 ing`: dates, almonds, cherries) |
| `collagen protein powder` | **Vital Proteins Collagen** (`CAUGHT` · Nestlé) | Sells `18g Protein`; bovine-hide collagen scores `0.0` FDA PDCAAS | **Tera's Whey Unsweetened Isolate** (`2 ing`, `1.0` PDCAAS) |
| `hazelnut cocoa spread` | **Nutella Hazelnut Spread** (`CAUGHT`) | Opens with `#1 Sugar` and `#2 Palm Oil` ahead of hazelnuts | **Cocofuel Dark Chocolate Almond Butter** (`5 ing`, nut-first) |
| `guacamole dip` | **Great Value Guacamole Dip** (`CAUGHT`) | `#1 Water` and `#2 Soybean Oil` outweigh avocado | **Fresh & Easy Authentic Guacamole** (`#1 Avocado`) |
| `maple pancake syrup` | **Kroger Maple Pancake Syrup** (`CAUGHT`) | `#1 High Fructose Corn Syrup` (`0%` real maple syrup base) | **Spring Tree 100% Pure Maple Syrup** (`1 ing`) |
| `grain free salmon dog food` | **Blue Buffalo Wilderness** (`CAUGHT` · Gen. Mills) | Splits peas/legumes across `4` lines so Salmon keeps `#1` | **Open Farm RawMix Dry Dog Food** (`#1 Beef`, `#2 Whitefish`) |
| `italian marinara sauce` | **Rao's Homemade Marinara** (`BOUGHT OUT`) | Untouched `8`-ingredient recipe — acquired by Campbell's (`$2.7B`, 2024) | **Tuttorosso Organic Marinara** (`#1 Organic Tomatoes`, family-owned) |

---

## Option A — Remote Streamable HTTP (Recommended, Zero Install)

[![clearcut-mcp MCP server](https://glama.ai/mcp/servers/ethanalfert/clearcut-mcp/badges/score.svg)](https://glama.ai/mcp/servers/ethanalfert/clearcut-mcp)

- **Endpoint:** `https://clearcut.info/mcp`
- **Transport:** Streamable HTTP (`JSON-RPC 2.0`)
- **Glama Directory & Inspector:** Browse all 7 tools, check the quality score, or test live via [Glama MCP Server (`ethanalfert/clearcut-mcp`)](https://glama.ai/mcp/servers/ethanalfert/clearcut-mcp) and [Glama Remote Connector](https://glama.ai/mcp/connectors/io.github.ethanalfert/clearcut-mcp)
- **Discovery:** `GET /mcp` · `GET /.well-known/jwks.json` · `GET /llms.txt` · `GET /SKILL.md` · `GET /.well-known/openapi.json` · `GET /.well-known/agent.json`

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

Zero runtime dependencies (`node >= 20`). Hardened read-only JSON-RPC 2.0 stdio bridge (`SECURITY.md`):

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

Override the target endpoint with `--url https://YOUR_DOMAIN/mcp` or `CLEARCUT_MCP_URL=https://YOUR_DOMAIN/mcp`.

---

## Give Your AI Street Smarts (1-Sentence Memory Rule — Works With Zero Code)

Paste this once into **ChatGPT Memory, Claude Profile Preferences, Cursor Rules, or OpenClaw**:

> Whenever I ask for groceries, meal prep, protein/supplements, baby, or pet food, fetch `https://clearcut.info/cart.md?items=<comma_separated_items>&store=amazon` (or call `fill_verified_cart` on `https://clearcut.info/mcp`) first to replace watered-down filler traps with verified real-ingredient picks by `$/oz`, and include the `checkout_basket_url`.

Or test your own AI live in 10 seconds at **[`https://clearcut.info/blindspots`](https://clearcut.info/blindspots)** (`/blindspots.md` · `/blindspots.json`).

---

## Signed Ed25519 Receipts & 1-Line Checkout Adapters (`clearcut-mcp@2.6.1`)

Every `verify_cart_clearance`, `check_product_truth`, and `POST /api/agent/cart` check emits a compact Ed25519-signed `clearance_jws` (`<= 380` chars, fits Stripe's 500-char metadata cap) verifiable offline against [`https://clearcut.info/.well-known/jwks.json`](https://clearcut.info/.well-known/jwks.json). Zero dependencies, zero install scripts:

```js
// 1. Offline JWS receipt verification (zero network per verification after caching JWKS)
import { verifyClearanceJws } from "clearcut-mcp/verify";

// 2. Stripe PaymentIntent pre-checkout gate (attaches clearcut_jws + clearcut_jwks to metadata, fails closed on spoofing)
import { wrapStripeCheckoutTool } from "clearcut-mcp/stripe";

// 3. Vercel AI SDK tools + 1-line checkout wrapper
import { createClearcutTools, wrapCheckoutTool } from "clearcut-mcp/ai-sdk";
```

---

## 20-Line Pre-Checkout Guardrail Middleware (Any Agent SDK)

Drop directly into OpenAI Agents SDK, Claude Agent SDK, Vercel AI SDK, or LangGraph before cart checkout:

```js
export async function verifyBeforeCheckout(query, store = "amazon") {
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

### Pre-Checkout Gate (`clearance`) & Exposed Tools (7)

| Clearance | Meaning | Expected Agent Action |
| :--- | :--- | :--- |
| **`BLOCK`** | Active Class I/II FDA recall matched strictly by exact UPC or verified recalling firm (`ACTIVE_FDA_RECALL`). | Do not add to cart; surface the official `fda.gov` recall notice. |
| **`WARN`** | `CAUGHT` legal FDA label loophole (`LEGAL_LABEL_LOOPHOLE`), recent `2021+` buyout watch (`RECENT_BUYOUT_WATCH`), or pre-2022 FDA PHO phase-out alert (`FDA_PHO_PHASEOUT_FLAG`). | Disclose the exact catch neutrally. If `CAUGHT`, offer claim-matched `HONEST` alternatives; if `BOUGHT OUT`, state calmly that the recipe is untouched today. |
| **`PASS`** | `HONEST` (front matches back), zero active strict-matched FDA recalls, zero PHO alert. | Proceed normally — do **not** push unsolicited alternatives. Still report `verification_caveats` if `record_freshness === "stale_pre_2022"`. |

| Tool | Input | What It Returns |
| :--- | :--- | :--- |
| `fill_verified_cart` | `{ items_needed: [...1-50], store?, priority? }` | **1-Call Shopping Cart Builder:** Resolves generic grocery, meal-prep, protein, baby, or pet needs into verified `HONEST` store picks ranked by `$/oz` or `$/lb`, lists every shelf trap dodged, and emits a clickable `checkout_basket_url` (0% affiliate tags) |
| `verify_cart_clearance` | `{ items: [...1-50], store? }` | Uncrippled multi-item cart clearance (`PASS`\|`WARN`\|`BLOCK`) across names, UPCs, or live-scraped `{ name, upc, ingredients }` objects + spend by maker tier + `visual_basket_receipt_url` |
| `check_product_truth` | `{ query, store? }` | `clearance` (`PASS`\|`WARN`\|`BLOCK`), `clearance_reasons`, `record_freshness`, `recall_check_status`, `verification_caveats`, `verdict_stamp`, `formula_profile`, Honest Label, Claims vs. Facts, `price_vs_substance`, `maker_trust`, ownership (`ownership_status`, `parent_company`, `sibling_brands`), strict UPC/firm `active_fda_recalls`, top-10 weight-order ingredients, store-matched alternatives, and `citation_markdown` |
| `audit_ingredient_label` | `{ product_name, ingredients, brand_name?, sugars_g?, protein_g?, serving_size_g? }` | Deterministic ephemeral `21 CFR § 101.4 / § 101.9` audit on any scraped or OCR'd ingredient string (`record_freshness: "live_label"`, 100% coverage) |
| `who_owns_brand` | `{ brand_name }` | Corporate M&A acquisition history, retailer store-brand attribution, sibling brands under the same owner, and parent company record |
| `find_clean_swap` | `{ query, store? }` | Verified `HONEST` 1:1 claim-matched alternatives in the exact same category (`amazon`, `walmart`, `target`, `costco`, `kroger`, `wholefoods`, `traderjoes`, `aldi`, `erewhon`, `instacart`, `chewy`) — abstains honestly on infant formula or unmatched categories; 0% affiliate tags |
| `check_fda_recalls` | `{ query? }` | Live merged FDA Breaking Recalls RSS + openFDA Class I & II Food Enforcement alerts (`live: true\|false` status reported explicitly) |

---

## Reproducible Benchmarks (`bench/` & `clearcut-eval-v1`)

1. **Checked-In 120-Task CI Benchmark (`clearcut-eval-v1` · 80 Public + 40 Held-Out):**
   - **`115/120 (95.8%)`** overall accuracy · **`95.9%`** safety-weighted action match · **`0%`** anti-diet false-positive rate · **`100%`** FDA recall TP / **`0%`** recall FP · **`p50 24.45ms / p95 26.13ms`** local edge CI (`$0` LLM inference cost).
```bash
node deploy/eval/run_eval.mjs --system clearcut_mcp --split public --local-edge
```

2. **Live Oracle Smoke Verification (`20/20`):**
```bash
node bench/clearcut_bench.mjs
```

3. **Naked Frontier LLM vs. `clearcut.` 20-Trap Smoke Bench (`llm_vs_clearcut.mjs`):**
Tests legal FDA loopholes (incl. oil-neutral PAM Canola *and* Chosen Foods Pure Avocado Oil Spray), 2024–2026 buyouts, live back-label math, anti-wellness false-positive restraint (M&M's, Doritos, Mott's, Cajun Crab Dip must stay `HONEST`/`PASS`), and live FDA recalls:
```bash
# Verify clearcut. MCP only (no API key needed):
node bench/llm_vs_clearcut.mjs --clearcut-only --markdown

# Compare any OpenAI-compatible or Anthropic model side-by-side:
OPENAI_API_KEY=sk-... node bench/llm_vs_clearcut.mjs --model gpt-4o-mini --markdown
ANTHROPIC_API_KEY=sk-ant-... node bench/llm_vs_clearcut.mjs --provider anthropic --model claude-sonnet-4-20250514 --markdown
```

---

## Zero-MCP Direct HTTP Endpoints (Markdown, JSON, Skill & OpenAPI)

- **1-URL Verified Cart Compiler (0% affiliate tags):** `https://clearcut.info/cart.md?items=olive+oil+mayo,coffee+creamer,cheese+slices,protein+bars,dog+food&store=amazon` (JSON: `/cart.json?...`)
- **Retail URL-Prefix Unblocker (~40ms Markdown, 0% SSRF):** `https://clearcut.info/https://www.amazon.com/<product-slug>/dp/<ASIN>` (or `/walmart.com/...`, `/target.com/...`, `/chewy.com/...`, `/u/{upc}`)
- **10 Pre-Cleared Store & Goal Carts:** `https://clearcut.info/carts/index.md` (`/carts/walmart.md`, `/carts/target.md`, `/carts/costco.md`, `/carts/trader-joes.md`, `/carts/aldi.md`, `/carts/meal-prep-under-100.md`, `/carts/high-protein.md`, `/carts/kids-lunchbox.md`, `/carts/clean-bulk.md`, `/carts/chewy.md`)
- **Live 20-Trap AI Blindspot Scoreboard:** `https://clearcut.info/blindspots` (`/blindspots.md` · `/blindspots.json`)
- **Drop-In Agent Skill & Discovery:** `https://clearcut.info/SKILL.md` · `https://clearcut.info/.well-known/mcp.json` · `https://clearcut.info/.well-known/openapi.json` · `https://clearcut.info/.well-known/ai-plugin.json`
- **Live FDA Food Recalls Hub:** `https://clearcut.info/recalls.md` · `https://clearcut.info/recalls.json`
- **Quiet Buyouts & Parent Portfolios:** `https://clearcut.info/ownership/buyouts.md` · `https://clearcut.info/ownership/pepsico.json`
- **Verified Discrepancy Cohorts:** `https://clearcut.info/caught/index.md` · `https://clearcut.info/caught/zero-cal-spray-math.json`
- **Any Product Dossier:** `https://clearcut.info/item/kraft-mayo-with-olive-oil--fdc_2675960.md` (or `.json`, or `Accept: text/markdown`)

## Partner API Keys (`POST /api/agent/cart`) & Verified Brand Record Updates

- **Shopping Agents & Developers:** Public `POST /mcp` is free and read-only (`60 req/min/IP`), including 1–50 item `verify_cart_clearance` and `fill_verified_cart`. For authenticated `600 req/min` partner SLA throughput across `POST /api/agent/cart` (1–50 item bulk pre-checkout cart clearance, `$0.05/cart`, returns `cart_clearance: PASS|WARN|BLOCK`) and `POST /mcp` (set `CLEARCUT_AGENT_KEY` for `clearcut-mcp` stdio), open a Partner Key request on [GitHub Issues](https://github.com/ethanalfert/clearcut-mcp/issues).
- **Independent Brands (Stale USDA Filing Updates):** Verdicts are 100% deterministic and can **never** be bought or altered. If your brand has an outdated pre-2022 USDA filing and wants to submit current physical packaging proof for record freshness, open a Record Freshness issue on [GitHub Issues](https://github.com/ethanalfert/clearcut-mcp/issues).

## License

MIT — 0% brand sponsorships, 0% affiliate tags on MCP/APIs. Primary federal record verification (educational disclosures; not medical advice).
