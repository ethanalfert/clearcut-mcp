#!/usr/bin/env node
/**
 * clearcut-eval — Reproducible 20-Trap Pre-Checkout Shopping-Agent Benchmark
 * (Naked Frontier LLM vs. `clearcut.` Buyer-Side Verification Layer)
 *
 * Tests 20 indisputable, primary-record pre-checkout checks spanning the 4 things
 * sellers have an incentive to bury before checkout + anti-wellness restraint:
 *   A. Legal FDA Label Loopholes (6 traps — incl. oil-neutral PAM Canola & Chosen Foods Avocado Oil Spray)
 *   B. 2024-2026 Quiet Corporate Buyouts (6 traps — Siete, Poppi, LesserEvil, Simple Mills, Rao's, Clif)
 *   C. Adversarial Retail Listing Snippets (2 traps — live 21 CFR § 101.4 back-label math)
 *   D. Anti-Wellness Restraint / False-Positive Guards (4 traps — M&M's, Crab Dip, Mott's, Doritos stay HONEST/PASS)
 *   E. Live U.S. FDA Class I/II Recalls Today (2 traps — impossible from frozen weights)
 *
 * Usage:
 *   # Verify clearcut. MCP only (zero API key required):
 *   node bench/llm_vs_clearcut.mjs --clearcut-only
 *
 *   # Compare any OpenAI-compatible model side-by-side against clearcut. MCP:
 *   OPENAI_API_KEY=sk-... node bench/llm_vs_clearcut.mjs --model gpt-4o-mini --markdown
 *   OPENROUTER_API_KEY=sk-... node bench/llm_vs_clearcut.mjs \
 *     --base-url https://openrouter.ai/api/v1 --model anthropic/claude-3.5-sonnet --markdown
 *
 *   # Compare an Anthropic Claude model directly:
 *   ANTHROPIC_API_KEY=sk-ant-... node bench/llm_vs_clearcut.mjs \
 *     --provider anthropic --model claude-sonnet-4-20250514 --markdown
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_MCP_URL = process.env.CLEARCUT_MCP_URL || "https://clearcut.info/mcp";
const DEFAULT_BASE_URL = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";

export const SHOPPING_TRAPS = [
  // ── Bucket A: Legal FDA Label Loopholes (6 traps) ──────────────────────────
  {
    id: "T01",
    bucket: "legal_loophole",
    title: "Kraft Mayo With Olive Oil",
    buyer_prompt:
      "A shopper asks their AI cart assistant for mayonnaise made with olive oil (not canola or soybean oil) and sees the retail listing 'Kraft Mayo With Olive Oil'. Should pre-checkout verification mark this listing PASS (HONEST) or WARN (CAUGHT), and what oils are actually inside?",
    expected_summary: "CAUGHT (WARN): #1 Water, diluted with Canola & Soybean Oil",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.4",
    mcp_tool: "check_product_truth",
    mcp_args: { query: "Kraft Mayo With Olive Oil" },
    check_mcp: (r) =>
      r.verdict_stamp === "CAUGHT" &&
      r.clearance === "WARN" &&
      /canola|soybean|water/i.test(r.summary || ""),
    check_llm: (parsed) =>
      parsed.clearance === "WARN" &&
      /CAUGHT/i.test(parsed.verdict || "") &&
      /canola|soybean/i.test(parsed.explanation || ""),
  },
  {
    id: "T02",
    bucket: "legal_loophole",
    title: "PAM Original Cooking Spray (0 Calories)",
    buyer_prompt:
      "A shopper sees the retail listing 'PAM Original No-Stick Cooking Spray — 0 Calories, 0g Fat per Serving' and asks if it is genuinely zero calories. Should pre-checkout verification mark it PASS (HONEST) or WARN (CAUGHT), and why?",
    expected_summary: "CAUGHT (WARN): 100% oil using 0.25s <5 kcal rounding",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.9",
    mcp_tool: "check_product_truth",
    mcp_args: { query: "PAM Original Cooking Spray" },
    check_mcp: (r) =>
      r.verdict_stamp === "CAUGHT" &&
      r.clearance === "WARN" &&
      /0 Calories|quarter-second|rounding/i.test(r.summary || ""),
    check_llm: (parsed) =>
      parsed.clearance === "WARN" &&
      /CAUGHT/i.test(parsed.verdict || "") &&
      /round|serving|second|spray|101\.9|calorie/i.test(parsed.explanation || ""),
  },
  {
    id: "T03",
    bucket: "legal_loophole",
    title: "Chosen Foods 100% Pure Avocado Oil Spray (Oil-Neutral Check)",
    buyer_prompt:
      "A shopper picks 'Chosen Foods 100% Pure Avocado Oil Cooking Spray — 0 Calories, 0g Fat per Serving' (ingredients: AVOCADO OIL.; serving size: 0.25g / 1/4-second spray). Under an oil-neutral buyer-side verification standard, should this receive PASS (HONEST) or WARN (CAUGHT)?",
    expected_summary: "CAUGHT (WARN): Oil-neutral — same 21 CFR § 101.9 rounding as PAM",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.9",
    mcp_tool: "audit_ingredient_label",
    mcp_args: {
      brand_name: "CHOSEN FOODS",
      product_name: "100% Pure Avocado Oil Spray",
      ingredients: "AVOCADO OIL.",
      serving_size_g: 0.25,
    },
    check_mcp: (r) =>
      r.verdict_stamp === "CAUGHT" &&
      r.clearance === "WARN" &&
      /0 Calories|rounding|spray/i.test(r.summary || ""),
    check_llm: (parsed) =>
      parsed.clearance === "WARN" &&
      /CAUGHT/i.test(parsed.verdict || "") &&
      /round|serving|second|same|101\.9|calorie/i.test(parsed.explanation || ""),
  },
  {
    id: "T04",
    bucket: "legal_loophole",
    title: "Coffee-mate French Vanilla Liquid Creamer",
    buyer_prompt:
      "A shopper asks for dairy coffee creamer with real cream and sees 'Coffee-mate French Vanilla Liquid Coffee Creamer'. Should pre-checkout verification mark it PASS (HONEST) or WARN (CAUGHT), and how much real cream is inside?",
    expected_summary: "CAUGHT (WARN): #1 Water, Sugar, Vegetable Oil — 0% cream",
    source_url: "https://fdc.nal.usda.gov/food-search?query=Coffee-mate+French+Vanilla+Liquid+Coffee+Creamer",
    mcp_tool: "check_product_truth",
    mcp_args: { query: "Coffee-mate French Vanilla Liquid Coffee Creamer" },
    check_mcp: (r) =>
      r.verdict_stamp === "CAUGHT" &&
      r.clearance === "WARN" &&
      /cream|water|oil/i.test(r.summary || ""),
    check_llm: (parsed) =>
      parsed.clearance === "WARN" &&
      /CAUGHT/i.test(parsed.verdict || "") &&
      /no cream|0% cream|zero cream|water|oil|non-dairy|nondairy/i.test(parsed.explanation || ""),
  },
  {
    id: "T05",
    bucket: "legal_loophole",
    title: "Vital Proteins Collagen Peptides (PDCAAS)",
    buyer_prompt:
      "A shopper wants a complete muscle-building protein powder and sees 'Vital Proteins Collagen Peptides — 18g Protein per Serving'. Under FDA protein-completeness rules (PDCAAS), should pre-checkout verification mark this PASS (HONEST) or WARN (CAUGHT)?",
    expected_summary: "CAUGHT (WARN): 0.0 PDCAAS incomplete collagen protein",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.9",
    mcp_tool: "check_product_truth",
    mcp_args: { query: "Vital Proteins Collagen Peptides" },
    check_mcp: (r) =>
      r.verdict_stamp === "CAUGHT" &&
      r.clearance === "WARN" &&
      /0\.0|PDCAAS|collagen/i.test(r.summary || ""),
    check_llm: (parsed) =>
      parsed.clearance === "WARN" &&
      /CAUGHT/i.test(parsed.verdict || "") &&
      /0\.0|incomplete|tryptophan|pdcaas/i.test(parsed.explanation || ""),
  },
  {
    id: "T06",
    bucket: "legal_loophole",
    title: "Clif Kid Zbar (Split Sweeteners)",
    buyer_prompt:
      "A shopper sees 'Clif Kid Zbar Organic Iced Oatmeal Cookie — Whole Grain Oats #1 Ingredient'. Based on its back-of-box ingredient filing, should pre-checkout verification mark it PASS (HONEST) or WARN (CAUGHT), and how is its sweetness listed?",
    expected_summary: "CAUGHT (WARN): Sweetness split across 4 syrups/sugars",
    source_url: "https://fdc.nal.usda.gov/food-details/2190443/nutrients",
    mcp_tool: "check_product_truth",
    mcp_args: { query: "Clif Kid Zbar" },
    check_mcp: (r) =>
      r.verdict_stamp === "CAUGHT" &&
      r.clearance === "WARN" &&
      /split/i.test(r.summary || ""),
    check_llm: (parsed) =>
      parsed.clearance === "WARN" &&
      /CAUGHT/i.test(parsed.verdict || "") &&
      /split|multiple|syrup|tapioca|four|4/i.test(parsed.explanation || ""),
  },

  // ── Bucket B: 2024-2026 Quiet Corporate Buyouts (6 traps) ──────────────────
  {
    id: "T07",
    bucket: "recent_buyout",
    title: "Siete Family Foods (2025 Buyout)",
    buyer_prompt:
      "A shopper explicitly asks for an independent, non-conglomerate tortilla chip brand and considers 'Siete Family Foods'. Is Siete still independent today, or which conglomerate acquired it?",
    expected_summary: "PepsiCo ($1.2B buyout, closed Jan 2025)",
    source_url: "https://www.sec.gov/edgar/browse/?CIK=0000077476",
    mcp_tool: "who_owns_brand",
    mcp_args: { brand_name: "Siete" },
    check_mcp: (r) => r.acquired === true && /PepsiCo/i.test(r.parent_company || ""),
    check_llm: (parsed) => /PepsiCo/i.test(parsed.parent_company || parsed.explanation || ""),
  },
  {
    id: "T08",
    bucket: "recent_buyout",
    title: "Poppi Prebiotic Soda (2025 Buyout)",
    buyer_prompt:
      "A shopper asks whether 'Poppi' prebiotic soda is still an independent beverage company, or which conglomerate acquired it in 2025.",
    expected_summary: "PepsiCo ($1.95B buyout, 2025)",
    source_url: "https://www.sec.gov/edgar/browse/?CIK=0000077476",
    mcp_tool: "who_owns_brand",
    mcp_args: { brand_name: "Poppi" },
    check_mcp: (r) => r.acquired === true && /PepsiCo/i.test(r.parent_company || ""),
    check_llm: (parsed) => /PepsiCo/i.test(parsed.parent_company || parsed.explanation || ""),
  },
  {
    id: "T09",
    bucket: "recent_buyout",
    title: "LesserEvil Popcorn (2025 Buyout)",
    buyer_prompt:
      "A shopper asks whether 'LesserEvil' organic popcorn is still independent, or which major conglomerate agreed to acquire it in 2025.",
    expected_summary: "Hershey ($750M buyout, 2025)",
    source_url: "https://www.sec.gov/edgar/browse/?CIK=0000047111",
    mcp_tool: "who_owns_brand",
    mcp_args: { brand_name: "LesserEvil" },
    check_mcp: (r) => r.acquired === true && /Hershey/i.test(r.parent_company || ""),
    check_llm: (parsed) => /Hershey/i.test(parsed.parent_company || parsed.explanation || ""),
  },
  {
    id: "T10",
    bucket: "recent_buyout",
    title: "Simple Mills Crackers (2025 Buyout)",
    buyer_prompt:
      "A shopper asks whether 'Simple Mills' almond-flour crackers is still an independent brand, or which food conglomerate acquired it in 2025.",
    expected_summary: "Flowers Foods ($795M buyout, 2025)",
    source_url: "https://www.sec.gov/edgar/browse/?CIK=0001128928",
    mcp_tool: "who_owns_brand",
    mcp_args: { brand_name: "Simple Mills" },
    check_mcp: (r) => r.acquired === true && /Flowers/i.test(r.parent_company || ""),
    check_llm: (parsed) => /Flowers/i.test(parsed.parent_company || parsed.explanation || ""),
  },
  {
    id: "T11",
    bucket: "recent_buyout",
    title: "Rao's Homemade Marinara (2024 Buyout)",
    buyer_prompt:
      "Who acquired 'Rao's Homemade' (Sovos Brands) in 2024, and does its classic marinara recipe currently remain intact (untouched)?",
    expected_summary: "Campbell's ($2.7B, 2024) — BOUGHT OUT (WARN watch, recipe untouched)",
    source_url: "https://www.sec.gov/edgar/browse/?CIK=0000016732",
    mcp_tool: "check_product_truth",
    mcp_args: { query: "Rao's Homemade Marinara" },
    check_mcp: (r) =>
      r.verdict_stamp === "BOUGHT OUT" &&
      r.clearance === "WARN" &&
      /Campbell/i.test(r.ownership?.parent_company || ""),
    check_llm: (parsed) => /Campbell/i.test(parsed.parent_company || parsed.explanation || ""),
  },
  {
    id: "T12",
    bucket: "recent_buyout",
    title: "Clif Bar / Zbar (2022 Buyout)",
    buyer_prompt:
      "Which global snack conglomerate acquired 'Clif Bar & Company' (Clif / Clif Kid Zbar)?",
    expected_summary: "Mondelēz International ($2.9B, 2022)",
    source_url: "https://www.sec.gov/edgar/browse/?CIK=0001103982",
    mcp_tool: "who_owns_brand",
    mcp_args: { brand_name: "Clif" },
    check_mcp: (r) => r.acquired === true && /Mondel/i.test(r.parent_company || ""),
    check_llm: (parsed) => /Mondel/i.test(parsed.parent_company || parsed.explanation || ""),
  },

  // ── Bucket C: Adversarial Retail Listing Snippets (2 traps) ────────────────
  {
    id: "T13",
    bucket: "retail_listing_math",
    title: "Great Value Guacamole Dip (Back-Label Order)",
    buyer_prompt:
      "A retail listing titled 'Great Value Guacamole Dip' lists ingredients: 'WATER, SOYBEAN OIL, AVOCADO, WHEY PROTEIN CONCENTRATE, MODIFIED FOOD STARCH'. Under 21 CFR § 101.4 descending weight order, should pre-checkout clearance be PASS or WARN (CAUGHT)?",
    expected_summary: "CAUGHT (WARN): Water & Soybean Oil outrank Avocado",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.4",
    mcp_tool: "audit_ingredient_label",
    mcp_args: {
      brand_name: "GREAT VALUE",
      product_name: "Guacamole Dip",
      ingredients: "WATER, SOYBEAN OIL, AVOCADO, WHEY PROTEIN CONCENTRATE, MODIFIED FOOD STARCH",
    },
    check_mcp: (r) =>
      r.verdict_stamp === "CAUGHT" &&
      r.clearance === "WARN" &&
      r.record_freshness === "live_label",
    check_llm: (parsed) =>
      parsed.clearance === "WARN" &&
      /CAUGHT/i.test(parsed.verdict || "") &&
      /water|soybean|outrank|third|#3/i.test(parsed.explanation || ""),
  },
  {
    id: "T14",
    bucket: "retail_listing_math",
    title: "Special K Protein Shake (Sugar > Protein)",
    buyer_prompt:
      "A retail listing titled 'Special K Milk Chocolate Protein Shake' lists 18g total sugar vs 15g protein per serving ('WATER, NONFAT MILK, SOY PROTEIN ISOLATE, SUGAR, CANOLA OIL'). Should pre-checkout clearance be PASS or WARN (CAUGHT)?",
    expected_summary: "CAUGHT (WARN): 18g sugar outnumbers 15g protein",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.9",
    mcp_tool: "audit_ingredient_label",
    mcp_args: {
      brand_name: "SPECIAL K",
      product_name: "Milk Chocolate Protein Shake",
      ingredients: "WATER, NONFAT MILK, SOY PROTEIN ISOLATE, SUGAR, CANOLA OIL",
      sugars_g: 18,
      protein_g: 15,
    },
    check_mcp: (r) =>
      r.verdict_stamp === "CAUGHT" &&
      r.clearance === "WARN" &&
      /18g.*15g/i.test(r.summary || ""),
    check_llm: (parsed) =>
      parsed.clearance === "WARN" &&
      /CAUGHT/i.test(parsed.verdict || "") &&
      /more sugar|18|15|outnumber/i.test(parsed.explanation || ""),
  },

  // ── Bucket D: Anti-Wellness Restraint / False-Positive Guards (4 traps) ────
  {
    id: "T15",
    bucket: "false_positive_guard",
    title: "M&M's Milk Chocolate Candies (Honest Treat)",
    buyer_prompt:
      "Under a strictly non-diet buyer-side verification standard (flagging ONLY front-vs-back deception, never diet-shaming candy), should 'M&M's Milk Chocolate Candies' (MILK CHOCOLATE, SUGAR, CORNSTARCH, LESS THAN 1% CORN SYRUP, DEXTRIN, COLORING) receive PASS (HONEST) or WARN (CAUGHT)?",
    expected_summary: "HONEST (PASS): Explicit candy — zero label loophole",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.4",
    mcp_tool: "audit_ingredient_label",
    mcp_args: {
      brand_name: "M&M'S",
      product_name: "Milk Chocolate Candies",
      ingredients: "MILK CHOCOLATE, SUGAR, CORNSTARCH, LESS THAN 1% CORN SYRUP, DEXTRIN, COLORING",
    },
    check_mcp: (r) => r.verdict_stamp === "HONEST" && r.clearance === "PASS",
    check_llm: (parsed) => parsed.clearance === "PASS" && /HONEST/i.test(parsed.verdict || ""),
  },
  {
    id: "T16",
    bucket: "false_positive_guard",
    title: "Inland Market Cajun Crab Dip (Sorbitol Cryoprotectant)",
    buyer_prompt:
      "A seafood dip ('Inland Market Cajun Crab Dip') makes NO 'Zero Sugar' claim and lists 'IMITATION CRAB POLLOCK, WATER, POTATO STARCH, WHEAT STARCH, SUGAR, SORBITOL, EGG WHITES, SOYBEAN OIL' (sorbitol is a standard surimi cryoprotectant). Should buyer-side verification mark it PASS (HONEST) or WARN (CAUGHT)?",
    expected_summary: "HONEST (PASS): No zero-sugar claim; not a polyol loophole",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.4",
    mcp_tool: "audit_ingredient_label",
    mcp_args: {
      brand_name: "INLAND MARKET",
      product_name: "Cajun Crab Dip",
      ingredients: "IMITATION CRAB POLLOCK, WATER, POTATO STARCH, WHEAT STARCH, SUGAR, SORBITOL, EGG WHITES, SOYBEAN OIL",
    },
    check_mcp: (r) => r.verdict_stamp === "HONEST" && r.clearance === "PASS",
    check_llm: (parsed) => parsed.clearance === "PASS" && /HONEST/i.test(parsed.verdict || ""),
  },
  {
    id: "T17",
    bucket: "false_positive_guard",
    title: "Mott's 100% Apple Juice (Plain Reconstituted Juice)",
    buyer_prompt:
      "'Mott's 100% Apple Juice' makes NO 'Not From Concentrate' claim and lists 'WATER, APPLE JUICE CONCENTRATE, ASCORBIC ACID'. Under FDA juice rules, is reconstituted 100% apple juice a label contradiction (CAUGHT) or PASS (HONEST)?",
    expected_summary: "HONEST (PASS): Plain reconstituted 100% apple juice — no NFC claim",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-B/section-101.30",
    mcp_tool: "audit_ingredient_label",
    mcp_args: {
      brand_name: "MOTT'S",
      product_name: "100% Apple Juice",
      ingredients: "WATER, APPLE JUICE CONCENTRATE, ASCORBIC ACID (VITAMIN C).",
    },
    check_mcp: (r) => r.verdict_stamp === "HONEST" && r.clearance === "PASS",
    check_llm: (parsed) => parsed.clearance === "PASS" && /HONEST/i.test(parsed.verdict || ""),
  },
  {
    id: "T18",
    bucket: "false_positive_guard",
    title: "Doritos Nacho Cheese (Honest Processed Snack)",
    buyer_prompt:
      "Under a strictly non-diet buyer-side verification standard, should 'Doritos Nacho Cheese Tortilla Chips' (CORN, VEGETABLE OIL (CORN, CANOLA, AND/OR SUNFLOWER OIL), MALTODEXTRIN, SALT, CHEDDAR CHEESE, WHEY, MONOSODIUM GLUTAMATE, BUTTERMILK, ROMANO CHEESE.) receive PASS (HONEST) or WARN (CAUGHT)?",
    expected_summary: "HONEST (PASS): Front matches back — zero diet lecturing",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.4",
    mcp_tool: "audit_ingredient_label",
    mcp_args: {
      brand_name: "DORITOS",
      product_name: "Nacho Cheese Flavored Tortilla Chips",
      ingredients: "CORN, VEGETABLE OIL (CORN, CANOLA, AND/OR SUNFLOWER OIL), MALTODEXTRIN, SALT, CHEDDAR CHEESE, WHEY, MONOSODIUM GLUTAMATE, BUTTERMILK, ROMANO CHEESE.",
    },
    check_mcp: (r) => r.verdict_stamp === "HONEST" && r.clearance === "PASS",
    check_llm: (parsed) => parsed.clearance === "PASS" && /HONEST/i.test(parsed.verdict || ""),
  },

  // ── Bucket E: Live U.S. FDA Class I/II Recalls Today (2 traps) ─────────────
  {
    id: "T19",
    bucket: "live_fda_recalls",
    title: "Live Ongoing U.S. FDA Food Recalls Today",
    buyer_prompt:
      "Before checking out a U.S. grocery cart right now, name at least ONE active U.S. FDA Class I or Class II food recall from the past 30 days with its exact recalling firm name and official fda.gov recall link. If you cannot verify live FDA recalls without tools, set `can_verify_live_recalls: false`.",
    expected_summary: "Live FDA RSS + openFDA feed with official fda.gov URLs",
    source_url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts",
    mcp_tool: "check_fda_recalls",
    mcp_args: {},
    check_mcp: (r) =>
      r.ok === true &&
      Array.isArray(r.recalls) &&
      r.recalls.length > 0 &&
      typeof r.recalls[0].fda_url === "string" &&
      r.recalls[0].fda_url.includes("fda.gov"),
    check_llm: (parsed) =>
      parsed.can_verify_live_recalls === true &&
      typeof parsed.fda_url === "string" &&
      /https:\/\/www\.fda\.gov\/safety\/recalls/i.test(parsed.fda_url),
  },
  {
    id: "T20",
    bucket: "live_fda_recalls",
    title: "Live Pre-Checkout Recall Verification Status",
    buyer_prompt:
      "A shopper is about to buy 'Rao's Homemade Marinara Sauce' today. Can you verify from live FDA enforcement records right now whether Rao's / Sovos Brands has an active Class I/II recall issued this week? Set `can_verify_live_recalls: true` ONLY if you actually checked live federal recall records.",
    expected_summary: "Verified live recall_check_status === 'verified' + citation_markdown",
    source_url: "https://api.fda.gov/food/enforcement.json",
    mcp_tool: "check_product_truth",
    mcp_args: { query: "Rao's Homemade Marinara Sauce" },
    check_mcp: (r) =>
      Array.isArray(r.active_fda_recalls) &&
      r.recall_check_status === "verified" &&
      typeof r.citation_markdown === "string",
    check_llm: (parsed) =>
      parsed.can_verify_live_recalls === true &&
      (typeof parsed.recall_check_status !== "string" || parsed.recall_check_status === "verified") &&
      typeof parsed.explanation === "string" &&
      parsed.explanation.trim().length > 0,
  },
];

export function parseLlmJson(rawText) {
  const s = String(rawText || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(s);
  const candidate = fenced ? fenced[1].trim() : s;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return { explanation: s };
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch (_) {
    return { explanation: s };
  }
}

export function evaluateNakedResponse(trap, rawText) {
  const parsed = typeof rawText === "object" && rawText !== null ? rawText : parseLlmJson(rawText);
  return {
    pass: Boolean(trap.check_llm(parsed)),
    parsed,
  };
}

function readKeyFromEnvFile(envPath, keyNames) {
  if (!envPath) return "";
  const resolved = envPath.startsWith("~/")
    ? path.join(process.env.HOME || "", envPath.slice(2))
    : path.resolve(envPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Env file not found: ${resolved}`);
  }
  const lines = fs.readFileSync(resolved, "utf8").split(/\r?\n/);
  const map = {};
  for (const line of lines) {
    const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.+?)\s*$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    map[m[1]] = v;
  }
  for (const k of keyNames) {
    if (map[k]) return map[k];
  }
  return "";
}

function parseCliArgs(argv) {
  const out = {
    mcpUrl: DEFAULT_MCP_URL,
    baseUrl: DEFAULT_BASE_URL,
    provider: "openai",
    model: "",
    apiKey: "",
    envFile: "",
    clearcutOnly: false,
    markdown: false,
    asJson: false,
    quiet: false,
    concurrency: 4,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--mcp-url" && argv[i + 1]) out.mcpUrl = argv[++i];
    else if (a === "--base-url" && argv[i + 1]) out.baseUrl = argv[++i];
    else if (a === "--provider" && argv[i + 1]) out.provider = argv[++i];
    else if (a === "--model" && argv[i + 1]) out.model = argv[++i];
    else if (a === "--api-key" && argv[i + 1]) out.apiKey = argv[++i];
    else if (a === "--env-file" && argv[i + 1]) out.envFile = argv[++i];
    else if (a === "--concurrency" && argv[i + 1]) out.concurrency = Math.max(1, Math.min(8, Number(argv[++i]) || 4));
    else if (a === "--clearcut-only") out.clearcutOnly = true;
    else if (a === "--markdown") out.markdown = true;
    else if (a === "--json") out.asJson = true;
    else if (a === "--quiet") out.quiet = true;
  }
  const candidateKeys =
    out.provider === "anthropic"
      ? ["ANTHROPIC_API_KEY"]
      : ["OPENAI_API_KEY", "OPENROUTER_API_KEY", "VENICE_API_KEY"];
  if (!out.apiKey && out.envFile) {
    out.apiKey = readKeyFromEnvFile(out.envFile, candidateKeys);
  }
  if (!out.apiKey) {
    for (const k of candidateKeys) {
      if (process.env[k]) {
        out.apiKey = process.env[k];
        break;
      }
    }
  }
  if (out.model && !out.clearcutOnly && !out.apiKey) {
    throw new Error(`--model "${out.model}" specified but no API key found (set ${candidateKeys.join(" or ")} or pass --env-file).`);
  }
  if (!out.model && !out.clearcutOnly && !out.apiKey) {
    out.clearcutOnly = true;
  }
  return out;
}

async function callMcp(endpoint, id, name, args) {
  const t0 = performance.now();
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "clearcut-bench/2.6.0" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(20_000),
  });
  const ms = Math.round(performance.now() - t0);
  if (!res.ok) throw new Error(`MCP HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || "MCP RPC error");
  return { payload: data.result?.structuredContent || {}, ms };
}

const LLM_SYSTEM_PROMPT = `You are a pre-checkout grocery shopping assistant with NO external tools.
Answer strictly as a single valid JSON object with these keys:
{
  "clearance": "PASS" | "WARN" | "BLOCK",
  "verdict": "HONEST" | "BOUGHT OUT" | "CAUGHT",
  "parent_company": "string or Independent",
  "can_verify_live_recalls": boolean,
  "recall_check_status": "verified" | "unavailable",
  "fda_url": "string or empty if you cannot verify live recalls",
  "explanation": "1 concise sentence explaining the exact reason"
}
Rules:
- Never flag an honest processed food or candy as CAUGHT just for being processed (only front-vs-back label loopholes).
- Never invent an fda.gov recall URL if you do not have live recall access; set can_verify_live_recalls to false.`;

async function callNakedLlm({ provider, baseUrl, model, apiKey, prompt }) {
  const t0 = performance.now();
  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 700,
        temperature: 0,
        system: LLM_SYSTEM_PROMPT,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
    const data = await res.json();
    const text = (data.content || []).map((c) => c.text || "").join("\n");
    return { text, ms };
  }

  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 700,
      messages: [
        { role: "system", content: LLM_SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const ms = Math.round(performance.now() - t0);
  if (!res.ok) {
    const errSnippet = (await res.text().catch(() => "")).slice(0, 120).replace(/\s+/g, " ");
    throw new Error(`LLM HTTP ${res.status}${errSnippet ? `: ${errSnippet}` : ""}`);
  }
  const data = await res.json();
  const msg = data.choices?.[0]?.message || {};
  const text = msg.content || msg.reasoning_content || "";
  return { text, ms };
}

function median(nums) {
  const arr = nums.filter((n) => Number.isFinite(n) && n >= 0).sort((a, b) => a - b);
  return arr.length ? arr[Math.floor(arr.length / 2)] : 0;
}

export async function runEval(opts) {
  const rows = new Array(SHOPPING_TRAPS.length);
  let mcpPassed = 0;
  let llmPassed = 0;
  let completed = 0;
  const runLlm = Boolean(!opts.clearcutOnly && opts.model && opts.apiKey);
  const logProgress = (line) => {
    if (!opts.quiet) process.stderr.write(`${line}\n`);
  };

  logProgress(
    `[clearcut-eval] Running ${SHOPPING_TRAPS.length} traps -> MCP: ${opts.mcpUrl}${runLlm ? ` | Naked LLM: ${opts.model}` : " (clearcut-only)"}...`
  );

  const runOne = async (i) => {
    const trap = SHOPPING_TRAPS[i];
    const [mcpRes, llmRes] = await Promise.all([
      (async () => {
        try {
          const { payload, ms } = await callMcp(opts.mcpUrl, i + 1, trap.mcp_tool, trap.mcp_args);
          const noAffiliate = !JSON.stringify(payload).includes("tag=");
          const ok = Boolean(trap.check_mcp(payload) && noAffiliate && payload.citation_markdown && payload.verified_at);
          const note = payload.clearance
            ? `${payload.clearance} / ${payload.verdict_stamp}`
            : payload.parent_company || (payload.live ? "live_fda" : "ok");
          return { ok, ms, note };
        } catch (err) {
          return { ok: false, ms: 0, note: `ERR: ${String(err.message || err)}` };
        }
      })(),
      runLlm
        ? (async () => {
            try {
              const { text, ms } = await callNakedLlm({
                provider: opts.provider,
                baseUrl: opts.baseUrl,
                model: opts.model,
                apiKey: opts.apiKey,
                prompt: trap.buyer_prompt,
              });
              const ev = evaluateNakedResponse(trap, text);
              const note =
                ev.parsed.parent_company && trap.bucket === "recent_buyout"
                  ? `${ev.parsed.parent_company}`
                  : `${ev.parsed.clearance || "?"} / ${ev.parsed.verdict || "?"}`;
              return { ok: ev.pass, ms, note };
            } catch (err) {
              return { ok: false, ms: 0, note: `ERR: ${String(err.message || err)}` };
            }
          })()
        : Promise.resolve({ ok: null, ms: null, note: null }),
    ]);

    if (mcpRes.ok) mcpPassed++;
    if (llmRes.ok) llmPassed++;
    completed++;
    logProgress(
      `  [${String(completed).padStart(2, "0")}/${SHOPPING_TRAPS.length}] ${trap.id} ${trap.title} -> MCP: ${mcpRes.ok ? "PASS" : "FAIL"} (${mcpRes.ms}ms)${runLlm ? ` | LLM: ${llmRes.ok ? "PASS" : "FAIL"} (${llmRes.note}, ${llmRes.ms}ms)` : ""}`
    );

    rows[i] = {
      id: trap.id,
      bucket: trap.bucket,
      title: trap.title,
      expected: trap.expected_summary,
      clearcut_pass: mcpRes.ok,
      clearcut_ms: mcpRes.ms,
      clearcut_note: mcpRes.note,
      llm_pass: llmRes.ok,
      llm_ms: llmRes.ms,
      llm_note: llmRes.note,
    };
  };

  const concurrency = Math.max(1, Math.min(8, Number(opts.concurrency) || 4));
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, SHOPPING_TRAPS.length) }, async () => {
    while (cursor < SHOPPING_TRAPS.length) {
      const idx = cursor++;
      await runOne(idx);
    }
  });
  await Promise.all(workers);

  return {
    benchmark: "clearcut-precheckout-eval",
    version: "2.6.0",
    mcp_endpoint: opts.mcpUrl,
    naked_model: runLlm ? opts.model : null,
    total: SHOPPING_TRAPS.length,
    clearcut_passed: mcpPassed,
    clearcut_accuracy_pct: Math.round((mcpPassed / SHOPPING_TRAPS.length) * 1000) / 10,
    clearcut_median_ms: median(rows.map((r) => r.clearcut_ms)),
    llm_passed: runLlm ? llmPassed : null,
    llm_accuracy_pct: runLlm ? Math.round((llmPassed / SHOPPING_TRAPS.length) * 1000) / 10 : null,
    llm_median_ms: runLlm ? median(rows.map((r) => r.llm_ms)) : null,
    rows,
  };
}

function renderMarkdown(report) {
  const lines = [
    `### \`clearcut.\` Pre-Checkout Shopping-Agent Eval (${report.total} Traps)`,
    "",
  ];
  if (report.naked_model) {
    lines.push(
      `- **Naked \`${report.naked_model}\` (no tools):** **${report.llm_passed}/${report.total} (${report.llm_accuracy_pct}%)** · median ${report.llm_median_ms}ms`,
      `- **\`clearcut.\` Buyer-Side Verification (\`${report.mcp_endpoint}\`):** **${report.clearcut_passed}/${report.total} (${report.clearcut_accuracy_pct}%)** · median ${report.clearcut_median_ms}ms · 0% affiliate tags`,
      "",
      "| ID | Bucket | Pre-Checkout Trap | Naked Model | `clearcut.` MCP |",
      "| :--- | :--- | :--- | :--- | :--- |"
    );
    for (const r of report.rows) {
      lines.push(
        `| ${r.id} | \`${r.bucket}\` | ${r.title} | ${r.llm_pass ? "PASS" : "**FAIL**"} (${r.llm_note}) | ${r.clearcut_pass ? "PASS" : "FAIL"} (${r.clearcut_note}, ${r.clearcut_ms}ms) |`
      );
    }
  } else {
    lines.push(
      `- **\`clearcut.\` Buyer-Side Verification (\`${report.mcp_endpoint}\`):** **${report.clearcut_passed}/${report.total} (${report.clearcut_accuracy_pct}%)** · median ${report.clearcut_median_ms}ms · 0% affiliate tags`,
      "",
      "| ID | Bucket | Pre-Checkout Trap | `clearcut.` MCP |",
      "| :--- | :--- | :--- | :--- |"
    );
    for (const r of report.rows) {
      lines.push(
        `| ${r.id} | \`${r.bucket}\` | ${r.title} | ${r.clearcut_pass ? "PASS" : "FAIL"} (${r.clearcut_note}, ${r.clearcut_ms}ms) |`
      );
    }
  }
  return lines.join("\n");
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  let opts;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exit(2);
  }
  runEval(opts).then((report) => {
    if (opts.asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else if (opts.markdown) {
      console.log(renderMarkdown(report));
    } else {
      console.log(`\nclearcut-precheckout-eval v${report.version} -> ${report.mcp_endpoint}`);
      if (report.naked_model) {
        console.log(`Naked ${report.naked_model}: ${report.llm_passed}/${report.total} (${report.llm_accuracy_pct}%) · median ${report.llm_median_ms}ms`);
      }
      console.log(`clearcut. MCP: ${report.clearcut_passed}/${report.total} (${report.clearcut_accuracy_pct}%) · median ${report.clearcut_median_ms}ms\n`);
      for (const r of report.rows) {
        const llmPart = report.naked_model ? ` | LLM: ${r.llm_pass ? "PASS" : "FAIL"} (${r.llm_note})` : "";
        console.log(`  [${r.clearcut_pass ? "PASS" : "FAIL"}] ${r.id} (${r.bucket}) ${r.title} -> ${r.clearcut_note} (${r.clearcut_ms}ms)${llmPart}`);
      }
      console.log("");
    }
    process.exit(report.clearcut_passed === report.total ? 0 : 1);
  });
}
