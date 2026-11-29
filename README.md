# `clearcut.` — Grocery Packaging Truth, Corporate Ownership & FDA Recall MCP Server

**0% brand sponsorships. Zero diet preaching. Primary-record packaging verification across 471,605 U.S. grocery, beverage, supplement, and pet-food products.**

`clearcut.` gives AI agents (Claude, ChatGPT, Cursor, OpenClaw, Hermes, and personal shopping assistants) deterministic, statute-backed answers to four things frontier LLMs routinely miss or hallucinate:
- **Does the front of the box match the back?** (`CLEARCUT` · `BOUGHT OUT` · `STRAIGHT UP` · `CAUGHT` — strictly self-proving `21 CFR § 101.4` / `§ 101.9` / FDA PDCAAS contradictions, never diet policing)
- **What is it actually made of by weight?** (Deterministic *Honest Label* + top-10 descending-weight decode under `21 CFR § 101.4`, including ephemeral `audit_ingredient_label` for 100% coverage on unseen products)
- **Who quietly bought this indie-looking brand?** (2024–2026 CPG M&A graph: *Rao's → Campbell's $2.7B*, *Siete → PepsiCo $1.2B*, *Poppi → PepsiCo $1.95B*, *LesserEvil → Hershey $750M*, *Simple Mills → Flowers Foods $795M*, *Clif → Mondelēz $2.9B*, *Orijen → Mars $4.5B*)
- **Is anything in the cart under an active FDA recall today?** (Live FDA Breaking Recalls RSS + openFDA Class I & II Food Enforcement, checked inline on `check_product_truth` and via `check_fda_recalls`)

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

## Option B — Local `npx` stdio Proxy (Claude Desktop, Cursor, Official MCP Registry, Smithery, Glama, PulseMCP)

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

### Exposed Tools (5)

Every response returns `verdict_meaning`, `verdict_signals` (`front_contradicts_back`, `recipe_is_clean`, `conglomerate_owned`, `swap_intent`), `agent_guidance`, `citation_markdown`, `verified_at`, `evidence_basis`, and a `bulk_cart_api` pointer (`POST /api/agent/cart`).

- **`CLEARCUT`:** Whole culinary ingredients, front matches back, independent (`swap_intent: "none_needed"`).
- **`BOUGHT OUT`:** Still a clean recipe today (front matches back), quietly owned by a conglomerate — ownership watch, **not** a recipe defect.
- **`STRAIGHT UP`:** Honest processed/indulgent product with zero label spin — never a health penalty (`flagged: false` on ingredients; neutral taxonomy in `note`; swaps strictly opt-in).
- **`CAUGHT`:** Verified front-vs-back or 21 CFR § 101.4 / § 101.9 / PDCAAS / AAFCO contradiction (`swap_intent: "front_claim_replacement"`).

| Tool | Input | What It Returns |
| :--- | :--- | :--- |
| `check_product_truth` | `{ query, store? }` | Blunt verdict (`CLEARCUT` \| `BOUGHT OUT` \| `STRAIGHT UP` \| `CAUGHT`), `evidence_basis`, Honest Label, Claims vs. Facts (`21 CFR § 101.4` / `§ 101.9` / FDA PDCAAS), parent ownership + sibling brands, inline cached `active_fda_recalls`, top-10 weight-ordered ingredients, and store-matched swaps |
| `audit_ingredient_label` | `{ product_name, ingredients, brand_name?, sugars_g?, protein_g?, serving_size_g? }` | Deterministic ephemeral audit on any back-of-box ingredient string (100% product coverage) |
| `who_owns_brand` | `{ brand_name }` | M&A acquisition history (parent, deal size, year), sibling brands under the same owner, and parent company truth record |
| `find_clean_swap` | `{ query, store? }` | Verified `CLEARCUT` 1:1 counterparts in the exact `Form × Function × Species` bucket, tailored to `target`, `walmart`, `wholefoods`, `costco`, `kroger`, `traderjoes`, `aldi`, or `erewhon` |
| `check_fda_recalls` | `{ query? }` | Live merged FDA Breaking Recalls RSS + openFDA Class I & II Food Enforcement alerts |

---

## Reproducible 20-Question Benchmark (`clearcut-bench`)

Verify deterministic accuracy & latency live against `https://clearcut.info/mcp` (covers 2024–2026 buyouts, 21 CFR § 101.4 weight contradictions, false-positive guards on imitation crab dip & M&Ms, store swaps, and live FDA recalls):

```bash
node bench/clearcut_bench.mjs
```

---

## Zero-MCP Direct HTTP Endpoints (Markdown, JSON, Skill & OpenAPI)

- **Drop-In Agent Skill:** `https://clearcut.info/SKILL.md`
- **OpenAPI 3.1 Spec:** `https://clearcut.info/.well-known/openapi.json`
- **Live FDA Food Recalls Hub:** `https://clearcut.info/recalls.md` · `https://clearcut.info/recalls.json`
- **Quiet Buyouts & Parent Portfolios:** `https://clearcut.info/ownership/buyouts.md` · `https://clearcut.info/ownership/pepsico.json`
- **Verified Discrepancy Datasets:** `https://clearcut.info/caught/index.md` · `https://clearcut.info/caught/olive-oil-dilution.json`
- **Any Product Dossier:** `https://clearcut.info/item/clif-kid-zbar--fdc_2190443.md` (or `.json`, or `Accept: text/markdown`)

## Partner API Keys & Higher Limits (`POST /api/agent/cart`)

Single lookups via `POST /mcp` are free and read-only (`60 req/min/IP`). For authenticated 1–40 item shopping cart audits (`$0.05/cart`) or higher dedicated rate limits, open a request on [GitHub Issues](https://github.com/ethanalfert/clearcut-mcp/issues).

## License

MIT — 0% brand sponsorships. Primary federal record verification (educational disclosures; not medical advice).
