"""
clearcut. — 15-Line Zero-Auth Pre-Checkout Guard (Python stdlib, zero deps).

Wrap any Python shopping agent's add_to_cart / checkout tool to enforce the
deterministic 5-state contract (HONEST | WATCH | CAUGHT | RECALLED | UNKNOWN)
with 0% ads and 0% affiliate tags.
"""

import json
import urllib.request

CLEARCUT_MCP_URL = "https://clearcut.info/mcp"


def guard_cart_before_checkout(items, store="amazon", timeout=8):
    body = json.dumps({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "tools/call",
        "params": {"name": "verify_cart_clearance", "arguments": {"items": items, "store": store}},
    }).encode("utf-8")
    req = urllib.request.Request(
        CLEARCUT_MCP_URL,
        data=body,
        headers={"Content-Type": "application/json", "User-Agent": "clearcut-checkout-guard/1.0"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        rpc = json.loads(resp.read().decode("utf-8"))
    data = json.loads((rpc.get("result") or {}).get("content", [{}])[0].get("text", "{}"))
    return {
        "cart_clearance": data.get("cart_clearance", "WARN"),
        "items": [
            {
                "query": it.get("requested_query") or it.get("name"),
                "state": it.get("verdict_5state") or "UNKNOWN",
                "why": it.get("summary") or it.get("honest_label") or it.get("note") or "",
                "honest_swap": ((it.get("store_swaps") or it.get("clean_swaps") or [{}])[0].get("name")) if it.get("verdict_5state") == "CAUGHT" else None,
            }
            for it in (data.get("items") or [])
        ],
        "receipt_footer": data.get("shareable_receipt_footer") or data.get("visual_basket_receipt_url") or "",
    }


if __name__ == "__main__":
    print(json.dumps(guard_cart_before_checkout(["Kraft Mayo With Olive Oil", "Doritos Nacho Cheese"], "target"), indent=2))
