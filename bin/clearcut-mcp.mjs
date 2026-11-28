#!/usr/bin/env node
/**
 * clearcut. — Zero-Dependency MCP stdio-to-Streamable-HTTP Proxy (`clearcut-mcp`).
 * Bridges local stdio MCP clients (Claude Desktop, Cursor, Official MCP Registry,
 * Smithery, Glama, PulseMCP) to any remote clearcut. Streamable HTTP `/mcp` server.
 *
 * Usage:
 *   npx -y clearcut-mcp
 *   npx -y clearcut-mcp --url https://clearcut.food/mcp
 *   CLEARCUT_MCP_URL=https://clearcut.food/mcp npx -y clearcut-mcp
 */

import readline from "node:readline";

const VERSION = "2.3.0";
const DEFAULT_ENDPOINT = "https://callout-engine.pages.dev/mcp";

function parseArgs(argv) {
  let endpoint = process.env.CLEARCUT_MCP_URL || DEFAULT_ENDPOINT;
  let timeoutMs = Number(process.env.CLEARCUT_MCP_TIMEOUT_MS || 15000);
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
          "  CLEARCUT_MCP_TIMEOUT_MS  Per-request HTTP timeout in ms (default: 15000)",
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
  return { endpoint: String(endpoint || "").trim(), timeoutMs: Math.max(1000, Math.min(60000, timeoutMs || 15000)) };
}

function validateEndpoint(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch (_) {
    throw new Error(`Invalid MCP endpoint URL: ${rawUrl}`);
  }
  const isLocalHttp = parsed.protocol === "http:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
  if (parsed.protocol !== "https:" && !isLocalHttp) {
    throw new Error(`Refusing insecure non-HTTPS MCP endpoint: ${rawUrl}`);
  }
  return parsed.toString();
}

function writeFrame(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

async function forwardMessage(endpoint, timeoutMs, rawLine) {
  let msg;
  try {
    msg = JSON.parse(rawLine);
  } catch (_) {
    writeFrame({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: invalid JSON" } });
    return;
  }

  const hasId = msg && typeof msg === "object" && Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== undefined;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": `clearcut-mcp-stdio/${VERSION}`,
      },
      body: JSON.stringify(msg),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status === 202 || res.status === 204) {
      return;
    }

    const text = (await res.text()).trim();
    if (!text) {
      if (hasId && !res.ok) {
        writeFrame({ jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: `Upstream HTTP ${res.status}` } });
      }
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      if (hasId) {
        writeFrame({ jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: `Non-JSON upstream response (HTTP ${res.status})` } });
      }
      return;
    }

    if (hasId || (parsed && typeof parsed === "object" && parsed.jsonrpc === "2.0")) {
      writeFrame(parsed);
    }
  } catch (err) {
    const detail = err && err.message ? err.message : String(err);
    process.stderr.write(`[clearcut-mcp] upstream error: ${detail}\n`);
    if (hasId) {
      writeFrame({ jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: `Upstream MCP transport error: ${detail}` } });
    }
  }
}

async function main() {
  const { endpoint, timeoutMs } = parseArgs(process.argv.slice(2));
  let safeUrl;
  try {
    safeUrl = validateEndpoint(endpoint);
  } catch (err) {
    process.stderr.write(`[clearcut-mcp] ${err.message}\n`);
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
  process.stderr.write(`[clearcut-mcp] fatal: ${err && err.message ? err.message : err}\n`);
  process.exit(1);
});
