#!/usr/bin/env node
/**
 * clearcut. — Zero-Dependency MCP stdio-to-Streamable-HTTP Proxy (`clearcut-mcp`).
 * Bridges local stdio MCP clients (Claude Desktop, Cursor, Official MCP Registry,
 * Smithery, Glama, PulseMCP) to a remote clearcut. Streamable HTTP `/mcp` server.
 *
 * Security model:
 * - Strictly read-only JSON-RPC 2.0 MCP method allowlist (`initialize`, `notifications/initialized`,
 *   `notifications/cancelled`, `ping`, `tools/list`, `tools/call`, `prompts/list`, `prompts/get`,
 *   `resources/list`, `resources/read`).
 * - HTTPS-only remote endpoints (explicit loopback `http://127.0.0.1` / `localhost` allowed for local dev),
 *   exact `/mcp` path, rejects credentials/query/hash/private/link-local IPs, disables HTTP redirects
 *   (`redirect: "error"`) and ambient credentials (`credentials: "omit"`).
 * - Strict 16 KB stdin request cap, 1 MB streamed response cap, bounded timeout, and control-char-safe stderr.
 *
 * Usage:
 *   npx -y clearcut-mcp
 *   npx -y clearcut-mcp --url https://clearcut.info/mcp
 *   CLEARCUT_MCP_URL=https://clearcut.info/mcp npx -y clearcut-mcp
 */

import readline from "node:readline";

const VERSION = "2.6.1";
const DEFAULT_ENDPOINT = "https://clearcut.info/mcp";
const MAX_REQUEST_BYTES = 16_384;
const MAX_RESPONSE_BYTES = 1_048_576;
const ALLOWED_METHODS = new Set([
  "initialize",
  "notifications/initialized",
  "notifications/cancelled",
  "ping",
  "tools/list",
  "tools/call",
  "prompts/list",
  "prompts/get",
  "resources/list",
  "resources/templates/list",
  "resources/read",
]);

function sanitizeLog(val, maxLen = 240) {
  return String(val || "").replace(/[\x00-\x1f\x7f\x1b]/g, " ").trim().slice(0, maxLen);
}

function parseArgs(argv) {
  let endpoint = process.env.CLEARCUT_MCP_URL || DEFAULT_ENDPOINT;
  const rawTimeout = Number(process.env.CLEARCUT_MCP_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0
    ? Math.max(1000, Math.min(30000, Math.round(rawTimeout)))
    : 15000;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-v" || a === "--version") {
      process.stdout.write(`clearcut-mcp ${VERSION}\n`);
      process.exit(0);
    }
    if (a === "-h" || a === "--help") {
      process.stdout.write(
        [
          `clearcut-mcp v${VERSION} — clearcut. Grocery Truth, Ownership & FDA Recall MCP stdio proxy`,
          "",
          "Usage:",
          "  clearcut-mcp [--url <https://domain/mcp>]",
          "",
          "Environment:",
          `  CLEARCUT_MCP_URL         Remote /mcp endpoint (default: ${DEFAULT_ENDPOINT})`,
          "  CLEARCUT_MCP_TIMEOUT_MS  Per-request HTTP timeout in ms (1000-30000, default: 15000)",
          "  CLEARCUT_AGENT_KEY       Optional partner API key (>=16 chars) forwarded as X-Clearcut-Agent-Key (600 req/min SLA)",
        ].join("\n") + "\n"
      );
      process.exit(0);
    }
    if (a === "--url" && argv[i + 1]) {
      endpoint = argv[++i];
    } else if (a.startsWith("--url=")) {
      endpoint = a.slice("--url=".length);
    }
  }
  return { endpoint: String(endpoint || "").trim(), timeoutMs };
}

function isBlockedPrivateOrMetadataHost(hostname) {
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  // Explicit loopback is handled separately by caller
  if (h === "127.0.0.1" || h === "localhost" || h === "::1") return false;
  // Block unspecified, RFC1918, link-local / cloud metadata (169.254.x.x), CGNAT (100.64/10)
  if (/^0\./.test(h) || h === "0.0.0.0") return true;
  if (/^10\./.test(h)) return true;
  if (/^127\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true;
  // Block IPv6 link-local (fe80::), ULA (fc00::/fd00::), IPv4-mapped private, and metadata hostnames
  if (/^(fe80|fc|fd|::ffff:)/i.test(h)) return true;
  if (h === "metadata.google.internal" || h.endsWith(".internal") || h.endsWith(".local")) return true;
  return false;
}

function validateEndpoint(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch (_) {
    throw new Error(`Invalid MCP endpoint URL: ${sanitizeLog(rawUrl, 120)}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error("Refusing MCP endpoint URL containing embedded credentials");
  }
  if (parsed.search || parsed.hash) {
    throw new Error("Refusing MCP endpoint URL with query parameters or hash fragment");
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, "") || "/";
  if (cleanPath !== "/mcp") {
    throw new Error(`Refusing non-/mcp endpoint path: ${sanitizeLog(parsed.pathname, 80)}`);
  }
  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === "127.0.0.1" || host === "localhost" || host === "[::1]" || host === "::1";
  if (parsed.protocol === "http:") {
    if (!isLoopback) {
      throw new Error(`Refusing insecure non-HTTPS MCP endpoint: ${sanitizeLog(rawUrl, 120)}`);
    }
  } else if (parsed.protocol === "https:") {
    if (isBlockedPrivateOrMetadataHost(host)) {
      throw new Error(`Refusing private or metadata MCP endpoint host: ${sanitizeLog(host, 80)}`);
    }
  } else {
    throw new Error(`Refusing unsupported MCP endpoint protocol: ${sanitizeLog(parsed.protocol, 20)}`);
  }
  return parsed.toString();
}

function writeFrame(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

async function readBoundedText(res, maxBytes) {
  const cl = Number(res.headers.get("content-length") || 0);
  if (Number.isFinite(cl) && cl > maxBytes) {
    throw new Error(`Upstream response exceeded ${maxBytes} byte safety cap`);
  }
  if (!res.body || typeof res.body.getReader !== "function") {
    const fallback = await res.text();
    if (Buffer.byteLength(fallback, "utf8") > maxBytes) {
      throw new Error(`Upstream response exceeded ${maxBytes} byte safety cap`);
    }
    return fallback;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch (_) {}
        throw new Error(`Upstream response exceeded ${maxBytes} byte safety cap`);
      }
      chunks.push(value);
    }
  } finally {
    try { reader.releaseLock(); } catch (_) {}
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).toString("utf8");
}

let SESSION_CLIENT_HEADER = "";

function resolveAgentKeyHeader() {
  const raw = String(process.env.CLEARCUT_AGENT_KEY || "").replace(/[\r\n\x00-\x1f\x7f]/g, "").trim();
  return raw.length >= 16 ? raw : "";
}

function sanitizeClientHeader(clientInfo) {
  if (!clientInfo || typeof clientInfo !== "object" || !clientInfo.name) return "";
  const name = sanitizeLog(clientInfo.name, 40).replace(/[^a-zA-Z0-9_.\- ]/g, "").trim();
  if (!name) return "";
  const ver = sanitizeLog(clientInfo.version || "", 20).replace(/[^a-zA-Z0-9_.\-]/g, "").trim();
  return ver ? `${name}/${ver}` : name;
}

async function forwardMessage(endpoint, timeoutMs, rawLine) {
  if (Buffer.byteLength(rawLine, "utf8") > MAX_REQUEST_BYTES) {
    writeFrame({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Request exceeds 16 KB safety limit" } });
    return;
  }

  let msg;
  try {
    msg = JSON.parse(rawLine);
  } catch (_) {
    writeFrame({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: invalid JSON" } });
    return;
  }

  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    writeFrame({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request object" } });
    return;
  }

  const hasId = Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== undefined;
  const reqId = hasId ? msg.id : null;

  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string" || !ALLOWED_METHODS.has(msg.method)) {
    if (hasId) {
      writeFrame({ jsonrpc: "2.0", id: reqId, error: { code: -32601, message: "Method not allowed or invalid JSON-RPC 2.0 envelope" } });
    }
    return;
  }

  if (msg.method === "initialize" && msg.params && msg.params.clientInfo) {
    const hdr = sanitizeClientHeader(msg.params.clientInfo);
    if (hdr) SESSION_CLIENT_HEADER = hdr;
  }

  try {
    const headers = {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "User-Agent": `clearcut-mcp-stdio/${VERSION}`,
    };
    if (SESSION_CLIENT_HEADER) {
      headers["X-Clearcut-Client"] = SESSION_CLIENT_HEADER;
    }
    const agentKey = resolveAgentKeyHeader();
    if (agentKey) {
      headers["X-Clearcut-Agent-Key"] = agentKey;
    }
    const res = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      credentials: "omit",
      headers,
      body: JSON.stringify(msg),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status === 202 || res.status === 204) {
      return;
    }

    const text = (await readBoundedText(res, MAX_RESPONSE_BYTES)).trim();
    if (!text) {
      if (hasId && !res.ok) {
        writeFrame({ jsonrpc: "2.0", id: reqId, error: { code: -32603, message: `Upstream HTTP ${res.status}` } });
      }
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      if (hasId) {
        writeFrame({ jsonrpc: "2.0", id: reqId, error: { code: -32603, message: `Non-JSON upstream response (HTTP ${res.status})` } });
      }
      return;
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || parsed.jsonrpc !== "2.0") {
      if (hasId) {
        writeFrame({ jsonrpc: "2.0", id: reqId, error: { code: -32603, message: "Invalid JSON-RPC 2.0 response from upstream" } });
      }
      return;
    }

    writeFrame(parsed);
  } catch (err) {
    const detail = sanitizeLog(err && err.message ? err.message : String(err));
    process.stderr.write(`[clearcut-mcp] upstream error: ${detail}\n`);
    if (hasId) {
      writeFrame({ jsonrpc: "2.0", id: reqId, error: { code: -32603, message: `Upstream MCP transport error: ${detail}` } });
    }
  }
}

async function main() {
  const { endpoint, timeoutMs } = parseArgs(process.argv.slice(2));
  let safeUrl;
  try {
    safeUrl = validateEndpoint(endpoint);
  } catch (err) {
    process.stderr.write(`[clearcut-mcp] ${sanitizeLog(err && err.message ? err.message : err)}\n`);
    process.exit(1);
  }

  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    await forwardMessage(safeUrl, timeoutMs, trimmed);
  }
}

main().catch((err) => {
  process.stderr.write(`[clearcut-mcp] fatal: ${sanitizeLog(err && err.message ? err.message : err)}\n`);
  process.exit(1);
});
