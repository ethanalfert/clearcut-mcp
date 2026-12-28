# Security Policy

## Architecture & Minimal Trust Surface

`clearcut-mcp` is a zero-dependency (`dependencies: {}`), strictly read-only stdio-to-Streamable-HTTP bridge for the public `clearcut.` Model Context Protocol endpoint:

- **Zero runtime dependencies & zero install scripts:** No third-party npm packages, no `postinstall`/`preinstall` hooks.
- **No filesystem or secret access:** `clearcut-mcp` does not read local files, does not touch the host filesystem, and reads only three optional configuration environment variables (`CLEARCUT_MCP_URL`, `CLEARCUT_MCP_TIMEOUT_MS`, `CLEARCUT_AGENT_KEY`).
- **Transport & SSRF protections:**
  - Enforces `https://` for remote endpoints (explicit loopback `http://127.0.0.1` / `localhost` permitted solely for local testing).
  - Enforces exact `/mcp` path and rejects embedded URL credentials, query parameters, hash fragments, RFC1918 private IPs, and cloud link-local/metadata addresses (`169.254.169.254`, `fe80::`, `metadata.google.internal`).
  - Disables HTTP redirects (`redirect: "error"`) and ambient credentials (`credentials: "omit"`).
  - Enforces a strict MCP JSON-RPC 2.0 method allowlist, a `16 KB` stdin request limit, a `1 MB` streamed upstream response cap, bounded per-request timeouts (`1s–30s`), and control-character sanitization on stderr logs.
- **Strictly read-only upstream oracle:** All 7 exposed MCP tools (`fill_verified_cart`, `verify_cart_clearance`, `check_product_truth`, `audit_ingredient_label`, `who_owns_brand`, `find_clean_swap`, `check_fda_recalls`), plus read-only MCP `prompts` and `resources`, cannot mutate any canonical product record.

## Reporting a Vulnerability

Please report suspected security issues responsibly via [GitHub Security Advisories](https://github.com/ethanalfert/clearcut-mcp/security/advisories/new) (preferred for private disclosure) rather than opening a public issue.
