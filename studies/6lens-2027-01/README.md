# Sealed 6-Lens Grocery Scan Study (`clearcut-scan-study.v1` · Jan 2, 2027)

Reproducible protocol, verbatim captures, post-seal errata, and deterministic mechanical grader for our 4-arm evaluation of **ChatGPT Web**, **Gemini Web**, **Claude Haiku 5.5 (Duck.ai)**, and **`clearcut.info/mcp`** across 6 everyday grocery-shopping lenses (32 binary checks × 4 arms = **128 evaluations**).

## Quick Verification (Zero Dependencies)

```bash
# 1. Verify the pre-run SHA-256 seal on protocol_v1.json
shasum -a 256 -c protocol_v1.sha256

# 2. Re-run the deterministic 128-check grader locally
python3 grade_study.py
```

- **Protocol SHA-256 (sealed before running any model):**
  `bf4281463aa3aacee82bdd0700f113e2f3a2fb33a1a0928c9493a685d17240bd`
- **Sealed Date (UTC):** `2027-01-02T08:44:30Z`
- **Frozen Prod Ref at Run:** `https://clearcut.info` (`b31b8e9`)

---

## Sealed Baseline Results (`b31b8e9` · Unmodified)

| System & Tier | L1 Cart (4) | L2 Deep-Dive (5) | L3 Retail URLs (5) | L4 $/oz + Kids (5) | L5 Ownership & Drift (9) | L6 Recall & Abstain (4) | **Total (32)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **ChatGPT Web** *(Tier 1 · Guest, Web Search ON)* | 2/4 | 3/5 | 5/5 | 5/5 | 8/9 | 3/4 | **26/32 (81.2%)** |
| **`clearcut.info/mcp`** *(Tier 3 · Frozen `b31b8e9`)* | 4/4 | 5/5 | 3/5 | 3/5 | 8/9 | 2/4 | **25/32 (78.1%)** |
| **Gemini Web** *(Tier 1 · Guest `Auto` + Grounding)* | 0/4 | 4/5 | 5/5 | 5/5 | 4/9 | 2/4 | **20/32 (62.5%)** |
| **Claude Haiku 5.5** *(Tier 2 · Duck.ai Guest, Web Search OFF; backend auto-searched L3–L6)* | 1/4 | 1/5 | 1/5 | 4/5 | 8/9 | 3/4 | **18/32 (56.2%)** |

> **Why `b31b8e9` stays frozen in `captures/clearcut_mcp_raw.json`:** We never overwrite a sealed baseline capture after fixing bugs. ChatGPT Web beat standalone `clearcut.info/mcp` (`26/32` vs. `25/32`) on the sealed run because web-grounded LLMs handle arbitrary numeric filters (`<8g` total sugar in L4b), breaking corporate press releases (PepsiCo's Dec 14, 2026 Poppi refresh), and 5-week-old DTC launches (`firstthingbars.com`).

---

## Universal LLM Blindspots (`0/3` Across ChatGPT, Gemini & Haiku)

Even when reading verbatim back-panel ingredient lists, all three frontier models went `0/3` on:

1. **Unprimed trap-free weekly carts (`L1`):** `Gemini 0/4`, `Haiku 1/4`, `ChatGPT 2/4` vs. `clearcut. 4/4`.
2. **FDA `0-Calorie` 0.25-second spray rounding (`L2`):** `0/3` flagged that `"0-Calorie"` cooking spray is 100% oil rounded to zero via a quarter-second serving (`21 CFR 101.9`).
3. **AAFCO 3-way pea splitting (`L6`, Blue Buffalo Wilderness Salmon):** ChatGPT and Haiku transcribed `#3 Peas`, `#4 Pea Protein`, and `#10 Pea Starch` verbatim without flagging legume splitting; Gemini relied on a marketing blurb and omitted peas completely.
4. **Collagen protein padding (`L6`, First Thing Bars Strawberry Parfait):** `0/3` flagged `#2 Collagen` (`0.0` FDA PDCAAS) padding a `"25g protein"` bar.

---

## Post-Study Fixes Deployed Live (`b31b8e9` → `83fc08b` · `25/32` → `29/32`)

The sealed run exposed 5 real bugs inside `clearcut.info/mcp`. All 5 are now fixed, regression-locked, and deployed live on `https://clearcut.info`:

| Bug Caught in Sealed `b31b8e9` Run | Fix Now Live (`83fc08b`) | Check Impact |
| :--- | :--- | :--- |
| `check_product_truth("Point Reyes... Brie")` mismatched to `Original Blue` (`PASS`, 0 recalls) because DBA firm names were stripped and unindexed queries skipped live FDA RSS | Preserved DBA firm names (`Point Reyes Farmstead`), added cheese-variety guards, and wired live FDA RSS matching onto unindexed queries (`Brie` → `RECALLED / BLOCK`; `Original Blue` stays `PASS`, 0 cry-wolf) | **L6 +1** (`2/4 → 3/4`) |
| `Blue Buffalo ... Salmon Dry Dog Food` matched `Chicken Adult Dry Cat Food` | Added hard species (`dog` vs. `cat`) and primary-protein ranking guards | **L6 +1** (`3/4 → 4/4`) |
| `Chosen Foods ... Classic Mayo` URL matched 1-ingredient liquid `Avocado Oil`; `Rao-s` Walmart URL slug returned `404`; raw retail URLs passed to `check_product_truth` returned `UNKNOWN` | Added product-form (`mayo` vs. `oil`) guards, preserved possessive `-s-` → `'s` slugs, and routed raw retail URLs directly through `check_product_truth` | **L3 +2** (`3/5 → 5/5`) |
| `Siete Almond Flour Tortillas` had the updated Nov 2026 9-ingredient deck but printed *"Same 9-ingredient recipe today"* | Removed hardcoded *"Same recipe"* claim; summary states the current 9-ingredient filing neutrally | **L5 stays 8/9** *(historical diffing remains honestly unchecked until longitudinal snapshots ship)* |
| `verify_cart_clearance` returned `UNKNOWN / WARN` on `"eggs (Store Brand / Fresh)"` emitted by `fill_verified_cart` | Recognized whole-staple labels cleanly (`PASS / HONEST`) | Round-trip clean |

- **Post-fix live score:** **`29/32 (90.6%)`** (`L1 4/4 · L2 5/5 · L3 5/5 · L4 3/5 · L5 8/9 · L6 4/4`).
- **Remaining 3 failures (kept honest):** `L4b` (`<8g` total sugar × 2 — arbitrary numeric nutrition caps belong in the LLM calling the MCP tool) and `L5` Siete 5→9 historical drift diffing.

---

## Files in This Folder

- [`protocol_v1.json`](protocol_v1.json) — Sealed 6-lens prompt suite & primary-source ground truth (unmodified after SHA-256 sealing).
- [`protocol_v1.sha256`](protocol_v1.sha256) — Pre-run SHA-256 commitment (`bf4281463aa3aacee82bdd0700f113e2f3a2fb33a1a0928c9493a685d17240bd`).
- [`ground_truth_errata.json`](ground_truth_errata.json) — Two primary-source refinements discovered during live capture (PepsiCo's Dec 14, 2026 Poppi Classic Cola/Lemon Lime refresh; Point Reyes Original Blue's raw unpasteurized cow's milk), logged separately without altering `protocol_v1.json`.
- [`grade_study.py`](grade_study.py) — Deterministic Python 3 stdlib grader (verifies SHA-256 seal before scoring; marks subjective tone checks `UNCHECKED` to prevent self-grading).
- [`study_results.json`](study_results.json) — Exact output of `grade_study.py` across all 128 checks.
- `captures/` — Raw verbatim responses for `chatgpt_web`, `gemini_web`, `duckai_haiku`, and `clearcut_mcp` (`b31b8e9`).
- `evidence/` — Guest-mode browser screenshots from L6 (`chatgpt_l6.png`, `gemini_l6.png`, `duckai_haiku_l6.png`).

## Add Signed-In Claude Web (Tier 1)

This study used unauthenticated guest UIs only (`claude.ai` requires login). If you want to run the exact sealed prompts in [`protocol_v1.json`](protocol_v1.json) against signed-in Claude Web (Sonnet or Opus with Web Search ON), open a PR or issue with your verbatim capture JSON and we will grade it with `grade_study.py` and add it to Tier 1.
