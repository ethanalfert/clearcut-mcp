# `clearcut.` — Flip the Box Over Before Your AI Checks Out (MCP Server)

**Trusting the cover doesn't work anymore. You have to check the raw record behind it.**

To an AI shopping agent, a store listing is just seller-written ad copy — and retailers make ~$60B/yr selling top shelf rank. `clearcut.` is a free, open-source, read-only MCP server backed by **471,679 U.S. FDA/USDA grocery, baby, and pet labels** plus live FDA recalls. No LLM guessing the answer, `0%` brand sponsorships, `0%` affiliate tags on MCP/APIs, and zero diet lecturing.

![clearcut. live Walmart Basket X-Ray receipt](assets/clearcut-basket-xray.png)

---

## What It Catches (and What It Leaves Alone)

Every check compares the **front-of-box pitch** against the **mandatory back-of-box ingredient record** (`PASS` | `WARN` | `BLOCK`), and tells you honestly if a public filing is old or a recall feed couldn't be reached:

1. **Front-vs-Back Label Tricks (`CAUGHT`):** `"Made With Olive Oil"` mayo led by `#1 Water` and cut with canola/soybean oil, `"0-Calorie"` cooking sprays (`438` sprays across canola, olive, avocado, and coconut oil rounding a 0.25-second mist to `0`), `0%`-cream coffee creamers, collagen-padded protein bars, and split sugars or pet-food peas.
2. **Quiet Brand Buyouts (`BOUGHT OUT`):** Tracks `2021+` conglomerate acquisitions (*Rao's → Campbell's $2.7B*, *Siete → PepsiCo $1.2B*, *Poppi → PepsiCo $1.95B*, *LesserEvil → Hershey $750M*, *Simple Mills → Flowers Foods $795M*, *Clif → Mondelēz $2.9B*, *Orijen → Mars $4.5B*) — noting calmly when the recipe is still untouched today, and saying `"unknown"` when an owner isn't indexed.
3. **The Doritos Test (`HONEST`):** Not a wellness or diet app. Doritos, M&M's, Mott's Apple Juice, and real ice cream pass as `HONEST` because the package isn't lying to you.
4. **Live FDA Food Recalls (`BLOCK`):** Merges live FDA Breaking Recalls RSS + openFDA Class I & II notices, matched strictly by exact barcode (UPC) or verified recalling company — never crying wolf on unrelated brands.

*Starting with 471k U.S. groceries, baby, and pet labels — next up supplements and cosmetics.*

---

## 10 Everyday Shelf Leaders That Trigger `WARN`

| Everyday Search | Dominant Shelf Leader | Back-Label Reality (`clearcut.`) | Same-Aisle `HONEST` Alternative |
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

## Quick Start (10 Seconds, No Login or API Key)

[![clearcut-mcp MCP server](https://glama.ai/mcp/servers/ethanalfert/clearcut-mcp/badges/score.svg)](https://glama.ai/mcp/servers/ethanalfert/clearcut-mcp)

### Option A — Remote Streamable HTTP (Recommended, Zero Install)

**Claude Code:**
```bash
claude mcp add --transport http clearcut https://clearcut.info/mcp
```

**Any MCP client (`JSON-RPC 2.0`):**
```json
{
  "mcpServers": {
    "clearcut": {
      "url": "https://clearcut.info/mcp"
    }
  }
}
```

- **Glama Directory & Live Inspector:** [Glama MCP Server (`ethanalfert/clearcut-mcp`)](https://glama.ai/mcp/servers/ethanalfert/clearcut-mcp) · [Glama Remote Connector](https://glama.ai/mcp/connectors/io.github.ethanalfert/clearcut-mcp)
- **Discovery:** `GET /mcp` · `GET /.well-known/jwks.json` · `GET /llms.txt` · `GET /SKILL.md` · `GET /.well-known/openapi.json` · `GET /.well-known/agent.json`

### Option B — Local `npx` stdio Proxy (Claude Desktop, Cursor, Official MCP Registry)

Zero runtime dependencies (`node >= 20`). Read-only JSON-RPC 2.0 stdio bridge ([`SECURITY.md`](SECURITY.md)):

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

Override the endpoint with `--url https://YOUR_DOMAIN/mcp` or `CLEARCUT_MCP_URL=https://YOUR_DOMAIN/mcp`.

### Option C — Direct REST (`curl` / `fetch`, Zero MCP Needed)

```bash
curl -s "https://clearcut.info/api/search?q=Kraft+Mayo+With+Olive+Oil&format=agent"
# Or compile a verified cart as clean Markdown:
curl -s "https://clearcut.info/cart.md?items=olive+oil+mayo,coffee+creamer&store=target"
```

### Option D — Weekly `Cart Guard` Skill + 15-Line Checkout Guard (JS & Python)

- **Portable `SKILL.md` (Claude / OpenClaw / Personal Bots):** [`skills/cart-guard/SKILL.md`](skills/cart-guard/SKILL.md) — audits carts, builds weekly lists, and watches recurring household staples locally for FDA recalls.
- **15-Line Checkout Guard Middleware (zero deps, zero auth):** [`examples/checkout-guard.mjs`](examples/checkout-guard.mjs) (Node/ESM) and [`examples/checkout_guard.py`](examples/checkout_guard.py) (Python stdlib).
- **Strict 5-State Contract:** Every item resolves deterministically to `HONEST | WATCH | CAUGHT | RECALLED | UNKNOWN` (`verdict_5state`) — honest abstention on unindexed items, `0%` ads, `0%` affiliate tags, and a ready-to-paste `shareable_receipt_footer`.

---

## Give Your Everyday AI Street Smarts (Zero Code)

Paste this 1-sentence rule into **ChatGPT Memory, Claude Profile Preferences, Cursor Rules, or OpenClaw**:

> Whenever I ask for groceries, meal prep, protein/supplements, baby, or pet food, fetch `https://clearcut.info/cart.md?items=<comma_separated_items>&store=amazon` (or call `fill_verified_cart` on `https://clearcut.info/mcp`) first to replace watered-down filler traps with verified real-ingredient picks by `$/oz`, and include the `checkout_basket_url`.

Or test your own AI live in 10 seconds at **[`https://clearcut.info/blindspots`](https://clearcut.info/blindspots)** (`/blindspots.md` · `/blindspots.json`).

---

## Tiny Signed Receipts for Checkout Code (`clearcut-mcp@2.6.1`)

Every `verify_cart_clearance`, `check_product_truth`, and `POST /api/agent/cart` check comes with a tiny Ed25519-signed receipt (`clearance_jws`, `<= 380` bytes — fits inside Stripe's 500-char metadata cap) bound to the exact cart items and count. Checkout code verifies it offline against [`https://clearcut.info/.well-known/jwks.json`](https://clearcut.info/.well-known/jwks.json) so payment systems never have to take a chatbot's word for it:

```js
// 1. Offline receipt verification (zero network per check after caching JWKS)
import { verifyClearanceJws } from "clearcut-mcp/verify";

// 2. Stripe PaymentIntent pre-checkout gate (attaches clearcut_jws + clearcut_jwks, fails closed)
import { wrapStripeCheckoutTool } from "clearcut-mcp/stripe";

// 3. Vercel AI SDK tools (all 7 MCP tools) + 1-line checkout wrapper
import { createClearcutTools, wrapCheckoutTool } from "clearcut-mcp/ai-sdk";
```

---

## 20-Line Pre-Checkout Guardrail (Any Agent SDK)

Drop into OpenAI Agents SDK, Claude Agent SDK, Vercel AI SDK, or LangGraph before checkout:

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
    receipt: data?.citation_markdown,                // Clickable federal proof link for the buyer
    alternatives: data?.verdict_stamp === "CAUGHT" ? data?.clean_swaps : [],
  };
}
```

---

### Pre-Checkout Gate (`clearance`) & Exposed Tools (7)

| Clearance | Meaning | Expected Agent Action |
| :--- | :--- | :--- |
| **`BLOCK`** | Active Class I/II FDA recall matched strictly by exact UPC or verified recalling firm (`ACTIVE_FDA_RECALL`). | Stop checkout and show the official `fda.gov` recall notice. |
| **`WARN`** | `CAUGHT` label loophole (`LEGAL_LABEL_LOOPHOLE`), recent `2021+` buyout watch (`RECENT_BUYOUT_WATCH`), or pre-2022 FDA PHO alert (`FDA_PHO_PHASEOUT_FLAG`). | Disclose the exact catch neutrally. If `CAUGHT`, offer claim-matched `HONEST` alternatives; if `BOUGHT OUT`, note calmly that the recipe is untouched today. |
| **`PASS`** | `HONEST` (front matches back), zero active strict-matched FDA recalls, zero PHO alert. | Proceed normally — do **not** push unsolicited swaps. Mention `verification_caveats` if the filing is `stale_pre_2022`. |

| Tool | Input | What It Returns |
| :--- | :--- | :--- |
| `fill_verified_cart` | `{ items_needed: [...1-50], store?, priority? }` | **1-Call Cart Builder:** Turns a generic shopping list into verified `HONEST` store picks ranked by `$/oz` or `$/lb`, lists each shelf trap dodged, and returns a clickable `checkout_basket_url` (0% affiliate tags) |
| `verify_cart_clearance` | `{ items: [...1-50], store? }` | Multi-item cart clearance (`PASS`\|`WARN`\|`BLOCK`) across names, UPCs, or live-scraped `{ name, upc, ingredients }` objects + signed `clearance_jws` + `visual_basket_receipt_url` |
| `check_product_truth` | `{ query, store? }` | `clearance` (`PASS`\|`WARN`\|`BLOCK`), `verdict_stamp`, Honest Label, Claims vs. Facts, `price_vs_substance`, `record_freshness`, `recall_check_status`, `active_fda_recalls`, ownership, top-10 weight-order ingredients, store-matched alternatives, signed `clearance_jws`, and `citation_markdown` |
| `audit_ingredient_label` | `{ product_name, ingredients, brand_name?, sugars_g?, protein_g?, serving_size_g? }` | Instant deterministic check on any scraped or OCR'd ingredient list (`record_freshness: "live_label"`, covers brand-new or store-exclusive items) |
| `who_owns_brand` | `{ brand_name }` | Corporate buyout history, store-brand attribution, sibling brands under the same owner, and parent record (`"unknown"` if unindexed) |
| `find_clean_swap` | `{ query, store? }` | Verified `HONEST` 1:1 alternatives across 11 U.S. chains (`amazon`, `walmart`, `target`, `costco`, `kroger`, `wholefoods`, `traderjoes`, `aldi`, `erewhon`, `instacart`, `chewy`) — abstains honestly on infant formula or unmatched categories; 0% affiliate tags |
| `check_fda_recalls` | `{ query? }` | Live merged FDA Breaking Recalls RSS + openFDA Class I & II food alerts (`live: true\|false` reported explicitly) |

---

## Reproducible Benchmarks (`studies/`, `bench/` & `clearcut-eval-v1`)

1. **Sealed 6-Lens Grocery Scan Study (`studies/6lens-2027-01/`, Jan 2, 2027 · 32 binary checks × 4 systems):**
   - SHA-256 sealed `protocol_v1.json` (`bf4281463aa3aacee82bdd0700f113e2f3a2fb33a1a0928c9493a685d17240bd`), verbatim captures, post-seal errata, and zero-dep `grade_study.py`: **ChatGPT Web `26/32 (81.2%)`** · **`clearcut.info/mcp` `25/32 (78.1%)` frozen `b31b8e9` → `29/32 (90.6%)` live `83fc08b`** · **Gemini Web `20/32 (62.5%)`** · **Claude Haiku 5.5 (Duck.ai) `18/32 (56.2%)`**.
```bash
cd studies/6lens-2027-01 && shasum -a 256 -c protocol_v1.sha256 && python3 grade_study.py
```

2. **Checked-In 120-Task CI Benchmark (`clearcut-eval-v1` · 80 Public + 40 Held-Out):**
   - **`115/120 (95.8%)`** overall accuracy · **`0%`** anti-diet false alarms · **`100%`** FDA recall catch / **`0%`** recall false alarms · **`p50 24.45ms / p95 26.13ms`** local edge CI (`$0` LLM inference cost).
```bash
node deploy/eval/run_eval.mjs --system clearcut_mcp --split public --local-edge
```

3. **Live Smoke Verification (`20/20`):**
```bash
node bench/clearcut_bench.mjs
```

4. **Compare Any LLM vs. `clearcut.` on 20 Real Traps (`llm_vs_clearcut.mjs`):**
```bash
# Verify clearcut. MCP only (no API key needed):
node bench/llm_vs_clearcut.mjs --clearcut-only --markdown

# Compare any OpenAI-compatible or Anthropic model side-by-side:
OPENAI_API_KEY=sk-... node bench/llm_vs_clearcut.mjs --model gpt-4o-mini --markdown
ANTHROPIC_API_KEY=sk-ant-... node bench/llm_vs_clearcut.mjs --provider anthropic --model claude-sonnet-4-20250514 --markdown
```

---

## Zero-MCP Direct HTTP Endpoints (Markdown, JSON, Skill & OpenAPI)

- **1-URL Cart Check (0% affiliate tags):** `https://clearcut.info/cart.md?items=olive+oil+mayo,coffee+creamer,cheese+slices,protein+bars,dog+food&store=amazon` (JSON: `/cart.json?...`)
- **Retail URL Prefix (~40ms Markdown, 0% SSRF):** `https://clearcut.info/https://www.amazon.com/<product-slug>/dp/<ASIN>` (or `/walmart.com/...`, `/target.com/...`, `/chewy.com/...`, `/u/{upc}`)
- **10 Pre-Cleared Store & Goal Carts:** `https://clearcut.info/carts/index.md` (`/carts/walmart.md`, `/carts/target.md`, `/carts/costco.md`, `/carts/trader-joes.md`, `/carts/aldi.md`, `/carts/meal-prep-under-100.md`, `/carts/high-protein.md`, `/carts/kids-lunchbox.md`, `/carts/clean-bulk.md`, `/carts/chewy.md`)
- **Live 20-Trap AI Blindspot Scoreboard:** `https://clearcut.info/blindspots` (`/blindspots.md` · `/blindspots.json`)
- **Agent Discovery:** `https://clearcut.info/SKILL.md` · `https://clearcut.info/.well-known/mcp.json` · `https://clearcut.info/.well-known/openapi.json` · `https://clearcut.info/.well-known/ai-plugin.json`
- **Live FDA Food Recalls:** `https://clearcut.info/recalls.md` · `https://clearcut.info/recalls.json`
- **Brand Buyouts:** `https://clearcut.info/ownership/buyouts.md` · `https://clearcut.info/ownership/pepsico.json`
- **Label Traps Index:** `https://clearcut.info/caught/index.md` · `https://clearcut.info/caught/zero-cal-spray-math.json`
- **Any Product Record:** `https://clearcut.info/item/kraft-mayo-with-olive-oil--fdc_2675960.md` (or `.json`, or `Accept: text/markdown`)

## Higher-Rate Partner Keys & Fresh Label Submissions

- **Higher Throughput:** Public `POST /mcp` is free and read-only (`60 req/min/IP`, up to 50 items per cart). If you need `600 req/min` partner SLA access across `POST /api/agent/cart` or `POST /mcp` (`CLEARCUT_AGENT_KEY`), open an issue on [GitHub Issues](https://github.com/ethanalfert/clearcut-mcp/issues).
- **Outdated USDA Filings:** Verdicts are 100% deterministic and can never be bought or edited. If a brand has an older pre-2022 USDA filing and wants to submit current package proof for record freshness, open a Record Freshness issue on [GitHub Issues](https://github.com/ethanalfert/clearcut-mcp/issues).

## License

MIT — 0% brand sponsorships, 0% affiliate tags on MCP/APIs. Primary federal record verification (educational disclosures; not medical advice).
