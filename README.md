# `clearcut.` — Grocery Packaging Truth, Corporate Ownership & FDA Recall MCP Server

**0% brand sponsorships. No diet lectures. Primary-record verification across 471,613 U.S. grocery, beverage, supplement, and pet-food products.**

`clearcut.` gives AI agents (Claude, ChatGPT, Cursor, OpenClaw, Hermes, and personal shopping assistants) deterministic, statute-backed answers to:
- **Does the front of the box match the back?** (`CLEARCUT` · `BOUGHT OUT` · `STRAIGHT UP` · `CAUGHT`)
- **If the box had to tell the truth, what would it say?** (Deterministic *Honest Label* under 21 CFR § 101.4 descending weight order)
- **Who quietly bought this indie-looking brand?** (e.g., *Rao's → Campbell's $2.7B*, *Siete → PepsiCo $1.2B*, *Clif/Zbar → Mondelēz $2.9B*, *Orijen → Mars $4.5B*)
- **What is a verified clean 1:1 swap at the shopper's store?** (*Target, Walmart, Whole Foods, Costco, Kroger, Trader Joe's, Aldi, Erewhon*)
- **Is anything in the cart under an active FDA recall today?** (Live FDA Breaking Recalls RSS + openFDA Class I & II Food Enforcement)

---

## Option A — Remote Streamable HTTP (Recommended, Zero Install)

- **Endpoint:** `https://callout-engine.pages.dev/mcp` *(replace with your custom domain once attached)*
- **Transport:** Streamable HTTP (`JSON-RPC 2.0`)
- **Discovery:** `GET /mcp` · `GET /llms.txt` · `GET /.well-known/agent.json` · HTTP `Link: </mcp>; rel="mcp-server"` on `/` and `/item/*`

```json
{
  "mcpServers": {
    "clearcut": {
      "url": "https://callout-engine.pages.dev/mcp"
    }
  }
}
```

## Option B — Local `npx` stdio Proxy (Claude Desktop, Cursor, Official MCP Registry, Smithery, Glama, PulseMCP)

Zero runtime dependencies (`node >= 18`). Forwards newline-delimited stdio JSON-RPC 2.0 cleanly to the remote `/mcp` oracle:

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

Override the target domain with `--url https://<domain>/mcp` or `CLEARCUT_MCP_URL=https://<domain>/mcp`.

---

### Exposed Tools (5)

Every structured tool response includes a clickable `citation_markdown` receipt, `verified_at` ISO timestamp, and a `bulk_cart_api` pointer (`POST /api/agent/cart`) for authenticated 1–40 item shopping cart audits.

| Tool | Input | What It Returns |
| :--- | :--- | :--- |
| `check_product_truth` | `{ query, store? }` | Blunt verdict (`CLEARCUT` \| `BOUGHT OUT` \| `STRAIGHT UP` \| `CAUGHT`), Honest Label, Claims vs. Facts (`21 CFR § 101.4` / `§ 101.9` / FDA PDCAAS), parent ownership, top-10 weight-ordered ingredients, and store-matched clean swaps |
| `audit_ingredient_label` | `{ product_name, ingredients, brand_name?, sugars_g?, protein_g?, serving_size_g? }` | Deterministic ephemeral audit on any back-of-box ingredient list (100% product coverage) |
| `who_owns_brand` | `{ brand_name }` | M&A acquisition history (parent, deal size, year) + parent company `% caught` truth record across indexed U.S. filings |
| `find_clean_swap` | `{ query, store? }` | Verified `CLEARCUT` 1:1 swaps in the exact same Form × Function × Species bucket, tailored to `target`, `walmart`, `wholefoods`, `costco`, `kroger`, `traderjoes`, `aldi`, or `erewhon` |
| `check_fda_recalls` | `{ query? }` | Live merged FDA Breaking Recalls RSS + openFDA Class I & II Food Enforcement alerts |

---

## Direct Markdown & JSON Dossiers (No MCP Client Needed)

Append `.md` or `.json` to any item URL—or send `Accept: text/markdown` / `Accept: application/json`:

- `https://callout-engine.pages.dev/item/clif-kid-zbar--fdc_2190443.md`
- `https://callout-engine.pages.dev/item/kraft-mayo-with-olive-oil--fdc_2675960.json`

## Partner API Keys & Higher Limits (`POST /api/agent/cart`)

Single lookups via `POST /mcp` are free and read-only (`60 req/min/IP`). For authenticated 1–40 item shopping cart audits (`$0.05/cart`) or higher dedicated rate limits, open a request on [GitHub Issues](https://github.com/ethanalfert/clearcut-mcp/issues).

## License

MIT — 0% brand sponsorships. Primary federal record verification (not medical or diet advice).
