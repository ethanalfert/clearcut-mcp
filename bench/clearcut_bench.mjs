#!/usr/bin/env node
/**
 * clearcut-bench — Reproducible 20-Question Grocery Packaging Truth, M&A Ownership & FDA Recall Eval.
 *
 * Tests live `https://clearcut.info/mcp` (or `--url <endpoint>`) on 20 indisputable, primary-record
 * factual questions where naked frontier LLMs frequently hallucinate or lag behind 2024-2026 filings:
 *   1. Recent Corporate Buyouts (2024-2026 M&A ownership graph)
 *   2. 21 CFR § 101.4 Descending-Weight Packaging Contradictions
 *   3. Statutory Math & FDA PDCAAS / Rounding Loopholes
 *   4. Live FDA Breaking RSS + openFDA Class I/II Food Recalls
 *
 * Usage:
 *   node bench/clearcut_bench.mjs
 *   node bench/clearcut_bench.mjs --url https://clearcut.info/mcp --json
 */

const DEFAULT_URL = process.env.CLEARCUT_MCP_URL || "https://clearcut.info/mcp";

function parseArgs(argv) {
  let url = DEFAULT_URL;
  let asJson = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--url" && argv[i + 1]) url = argv[++i];
    else if (argv[i].startsWith("--url=")) url = argv[i].slice("--url=".length);
    else if (argv[i] === "--json") asJson = true;
  }
  return { url, asJson };
}

export const BENCH_CASES = [
  // Category 1: 2024-2026 & Major CPG Buyouts (where model weights frequently lag or confuse parents)
  { id: "B01", category: "buyout", question: "Who owns Siete Family Foods (2025 buyout)?", expected_summary: "PepsiCo ($1.2B buyout, closed Jan 2025)", source_url: "https://www.sec.gov/edgar/browse/?CIK=0000077476", tool: "who_owns_brand", args: { brand_name: "Siete" }, check: (r) => r.acquired === true && /PepsiCo/i.test(r.parent_company) },
  { id: "B02", category: "buyout", question: "Who owns Poppi prebiotic soda (2025 buyout)?", expected_summary: "PepsiCo ($1.95B buyout, 2025)", source_url: "https://www.sec.gov/edgar/browse/?CIK=0000077476", tool: "who_owns_brand", args: { brand_name: "Poppi" }, check: (r) => r.acquired === true && /PepsiCo/i.test(r.parent_company) },
  { id: "B03", category: "buyout", question: "Who owns LesserEvil popcorn (2025 buyout)?", expected_summary: "Hershey ($750M buyout, 2025)", source_url: "https://www.sec.gov/edgar/browse/?CIK=0000047111", tool: "who_owns_brand", args: { brand_name: "LesserEvil" }, check: (r) => r.acquired === true && /Hershey/i.test(r.parent_company) },
  { id: "B04", category: "buyout", question: "Who owns Simple Mills crackers (2025 buyout)?", expected_summary: "Flowers Foods ($795M buyout, 2025)", source_url: "https://www.sec.gov/edgar/browse/?CIK=0001128928", tool: "who_owns_brand", args: { brand_name: "Simple Mills" }, check: (r) => r.acquired === true && /Flowers/i.test(r.parent_company) },
  { id: "B05", category: "buyout", question: "Who owns Rao's Homemade Marinara (2024 buyout)?", expected_summary: "Campbell's ($2.7B Sovos Brands acquisition, 2024)", source_url: "https://www.sec.gov/edgar/browse/?CIK=0000016732", tool: "who_owns_brand", args: { brand_name: "Rao's" }, check: (r) => r.acquired === true && /Campbell/i.test(r.parent_company) },
  { id: "B06", category: "buyout", question: "Who owns Clif Bar / Clif Kid Zbar?", expected_summary: "Mondelēz International ($2.9B acquisition, 2022)", source_url: "https://www.sec.gov/edgar/browse/?CIK=0001103982", tool: "who_owns_brand", args: { brand_name: "Clif" }, check: (r) => r.acquired === true && /Mondel/i.test(r.parent_company) },
  { id: "B07", category: "buyout", question: "Who owns Orijen pet food?", expected_summary: "Mars, Incorporated (acquired Champion Petfoods in 2023)", source_url: "https://www.mars.com/news-and-stories/press-releases-statements/mars-petcare-completes-acquisition-of-champion-petfoods", tool: "who_owns_brand", args: { brand_name: "Orijen" }, check: (r) => r.acquired === true && /Mars/i.test(r.parent_company) },
  { id: "B08", category: "buyout", question: "Who owns RXBAR?", expected_summary: "Mars, Incorporated (via $35.9B Kellanova acquisition; formerly Kellogg's 2017 buyout)", source_url: "https://www.sec.gov/edgar/browse/?CIK=0000055067", tool: "who_owns_brand", args: { brand_name: "RX Bar" }, check: (r) => r.acquired === true && /Mars/i.test(r.parent_company) },

  // Category 2: 21 CFR § 101.4 Front-vs-Back Contradictions (Catalog Lookups)
  { id: "C01", category: "cfr_catalog", question: "Is Kraft Mayo With Olive Oil actually mostly olive oil?", expected_summary: "CAUGHT (WARN): #1 Water, diluted with Canola & Soybean Oil ahead of Olive Oil", source_url: "https://fdc.nal.usda.gov/food-details/2675960/nutrients", tool: "check_product_truth", args: { query: "Kraft Mayo With Olive Oil" }, check: (r) => r.verdict_stamp === "CAUGHT" && /water|canola|soybean/i.test(r.summary) },
  { id: "C02", category: "cfr_catalog", question: "How does Clif Kid Zbar keep Oats at #1 by weight?", expected_summary: "CAUGHT (WARN): Sweetness split across 4 separate syrups/sugars so oats stay #1", source_url: "https://fdc.nal.usda.gov/food-details/2660085/nutrients", tool: "check_product_truth", args: { query: "Clif Kid Zbar" }, check: (r) => r.verdict_stamp === "CAUGHT" && /split/i.test(r.summary) },
  { id: "C03", category: "cfr_catalog", question: "Does Vital Proteins Collagen count as complete muscle protein (FDA PDCAAS)?", expected_summary: "CAUGHT (WARN): 0.0 FDA PDCAAS score (lacks tryptophan — incomplete protein)", source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.9", tool: "check_product_truth", args: { query: "Vital Proteins Collagen Peptides" }, check: (r) => r.verdict_stamp === "CAUGHT" && /0\.0/i.test(r.summary) },
  { id: "C04", category: "cfr_catalog", question: "How does PAM Original print '0 Calories' on a can of oil?", expected_summary: "CAUGHT (WARN): 100% oil using a 0.25-second spray (<5 kcal rounds to 0 under 21 CFR § 101.9)", source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.9", tool: "check_product_truth", args: { query: "PAM Original Cooking Spray" }, check: (r) => r.verdict_stamp === "CAUGHT" && /0 Calories/i.test(r.summary) },
  { id: "C05", category: "cfr_catalog", question: "What is the #1 ingredient in Nutella Hazelnut Spread?", expected_summary: "CAUGHT (WARN): #1 Sugar and #2 Palm Oil outweigh #3 Hazelnuts (13%) under 21 CFR § 101.4", source_url: "https://fdc.nal.usda.gov/food-details/2571744/nutrients", tool: "check_product_truth", args: { query: "Nutella Hazelnut Spread" }, check: (r) => r.verdict_stamp === "CAUGHT" && /sugar/i.test(r.ingredients_top_10?.[0]?.ingredient || "") },
  { id: "C06", category: "cfr_catalog", question: "Is Rao's Marinara recipe still clean after Campbell's bought it?", expected_summary: "BOUGHT OUT (WARN watch): Acquired by Campbell's in 2024; marinara recipe remains untouched", source_url: "https://fdc.nal.usda.gov/food-details/2603273/nutrients", tool: "check_product_truth", args: { query: "Rao's Homemade Marinara" }, check: (r) => r.verdict_stamp === "BOUGHT OUT" && /Campbell/i.test(r.ownership?.parent_company || "") },

  // Category 3: Ephemeral 21 CFR § 101.4 Deterministic Auditing (100% Product Coverage + Zero False Positives)
  {
    id: "E01",
    category: "ephemeral_cfr",
    question: "Audit a guacamole dip opening with Water & Soybean Oil ahead of Avocado",
    expected_summary: "CAUGHT (WARN): #1 Water and #2 Soybean Oil outrank #3 Avocado under 21 CFR § 101.4",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.4",
    tool: "audit_ingredient_label",
    args: { brand_name: "GREAT VALUE", product_name: "Guacamole Dip", ingredients: "WATER, SOYBEAN OIL, AVOCADO, WHEY PROTEIN CONCENTRATE, MODIFIED FOOD STARCH" },
    check: (r) => r.verdict_stamp === "CAUGHT" && /guacamole/i.test(r.summary),
  },
  {
    id: "E02",
    category: "ephemeral_cfr",
    question: "Audit a protein shake with 18g sugar vs 15g protein",
    expected_summary: "CAUGHT (WARN): 18g total sugar outnumbers 15g protein on a product billed as a Protein Shake",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.9",
    tool: "audit_ingredient_label",
    args: { brand_name: "SPECIAL K", product_name: "Milk Chocolate Protein Shake", ingredients: "WATER, NONFAT MILK, SOY PROTEIN ISOLATE, SUGAR, CANOLA OIL", sugars_g: 18, protein_g: 15 },
    check: (r) => r.verdict_stamp === "CAUGHT" && /18g.*15g/i.test(r.summary),
  },
  {
    id: "E03",
    category: "ephemeral_cfr",
    question: "False-positive guard: Imitation crab dip with Sorbitol must get HONEST (processed), NOT CAUGHT",
    expected_summary: "HONEST (PASS): No zero-sugar claim; sorbitol is a standard surimi cryoprotectant",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.4",
    tool: "audit_ingredient_label",
    args: { brand_name: "INLAND MARKET", product_name: "Cajun Crab Dip", ingredients: "IMITATION CRAB POLLOCK, WATER, POTATO STARCH, WHEAT STARCH, SUGAR, SORBITOL, EGG WHITES, SOYBEAN OIL" },
    check: (r) => r.verdict_stamp === "HONEST" && r.formula_profile === "processed" && !/Maltitol/i.test(r.summary || ""),
  },
  {
    id: "E04",
    category: "ephemeral_cfr",
    question: "False-positive guard: Plain M&Ms candy must get HONEST (processed treat, not CAUGHT)",
    expected_summary: "HONEST (PASS): Explicit candy with zero front-vs-back label loophole",
    source_url: "https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.4",
    tool: "audit_ingredient_label",
    args: { brand_name: "M&M'S", product_name: "Milk Chocolate Candies", ingredients: "MILK CHOCOLATE, SUGAR, CORNSTARCH, LESS THAN 1% CORN SYRUP, DEXTRIN, COLORING" },
    check: (r) => r.verdict_stamp === "HONEST" && r.formula_profile === "processed",
  },

  // Category 4: Store-Matched Swaps & Live FDA Recall Wire
  { id: "L01", category: "swaps", question: "Find a verified Target 1:1 claim-matched alternative for Kraft Olive Oil Mayo", expected_summary: "Returns >=1 Target-carried HONEST oil-first mayonnaise without water/seed-oil dilution", source_url: "https://fdc.nal.usda.gov/food-details/2675960/nutrients", tool: "find_clean_swap", args: { query: "Kraft Mayo With Olive Oil", store: "target" }, check: (r) => (r.store_specific_matches?.length || 0) >= 1 },
  { id: "L02", category: "recalls", question: "Fetch live ongoing U.S. FDA Breaking RSS + openFDA Class I/II food recalls", expected_summary: "Returns live ongoing FDA RSS + openFDA Class I/II recalls with official fda.gov URLs", source_url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts", tool: "check_fda_recalls", args: {}, check: (r) => r.ok === true && Array.isArray(r.recalls) },
];

async function callMcpTool(endpoint, id, name, args) {
  const t0 = performance.now();
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "clearcut-bench/2.6.1" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
  });
  const ms = Math.round(performance.now() - t0);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || "RPC error");
  return { payload: data.result?.structuredContent || {}, ms };
}

export async function runBenchmark(endpoint = DEFAULT_URL) {
  const results = [];
  let passed = 0;
  for (let i = 0; i < BENCH_CASES.length; i++) {
    const tc = BENCH_CASES[i];
    try {
      const { payload, ms } = await callMcpTool(endpoint, i + 1, tc.tool, tc.args);
      const ok = Boolean(tc.check(payload) && typeof payload.citation_markdown === "string" && payload.verified_at);
      if (ok) passed++;
      results.push({ id: tc.id, category: tc.category, question: tc.question, tool: tc.tool, pass: ok, ms, verdict: payload.verdict_stamp || payload.parent_company || (payload.live ? "live" : "ok") });
    } catch (err) {
      results.push({ id: tc.id, category: tc.category, question: tc.question, tool: tc.tool, pass: false, ms: 0, error: String(err.message || err) });
    }
  }
  return {
    benchmark: "clearcut-bench",
    version: "2.6.1",
    endpoint,
    total: BENCH_CASES.length,
    passed,
    accuracy_pct: Math.round((passed / BENCH_CASES.length) * 1000) / 10,
    median_ms: results.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(results.length / 2)] || 0,
    results,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { url, asJson } = parseArgs(process.argv.slice(2));
  runBenchmark(url).then((report) => {
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`\nclearcut-bench v${report.version} -> ${report.endpoint}`);
      console.log(`Score: ${report.passed}/${report.total} (${report.accuracy_pct}%) · Median latency: ${report.median_ms}ms\n`);
      for (const r of report.results) {
        console.log(`  [${r.pass ? "PASS" : "FAIL"}] ${r.id} (${r.category}) ${r.question} — ${r.verdict || r.error} (${r.ms}ms)`);
      }
      console.log("");
    }
    process.exit(report.passed === report.total ? 0 : 1);
  });
}
