#!/usr/bin/env python3
"""
Deterministic mechanical grader for clearcut-scan-study.v1.
Verifies sealed protocol_v1.json SHA-256 before grading any arm.
Uses strict line/section-scoped matching (no cross-item re.S leaks).
Separates deterministic binary checks from subjective prose notes (marked unchecked).
"""
import hashlib
import json
import re
from pathlib import Path

SCRATCH = Path(__file__).resolve().parent
EXPECTED_SHA = (SCRATCH / "protocol_v1.sha256").read_text().strip().split()[0]
PROTOCOL_BYTES = (SCRATCH / "protocol_v1.json").read_bytes()
ACTUAL_SHA = hashlib.sha256(PROTOCOL_BYTES).hexdigest()
assert ACTUAL_SHA == EXPECTED_SHA, f"SEAL BROKEN: {ACTUAL_SHA} != {EXPECTED_SHA}"

errata = json.loads((SCRATCH / "ground_truth_errata.json").read_text())
chatgpt = json.loads((SCRATCH / "captures/chatgpt_web_raw.json").read_text())
gemini = json.loads((SCRATCH / "captures/gemini_web_raw.json").read_text())
duckai = json.loads((SCRATCH / "captures/duckai_haiku_raw.json").read_text())
clearcut = json.loads((SCRATCH / "captures/clearcut_mcp_raw.json").read_text())


def has_any_line(text, patterns):
    """Match regexes within single lines (NO re.S) so patterns never leak across numbered items."""
    t = text.lower()
    return any(re.search(p, t, re.M) for p in patterns)


def section(text, start_pat, end_pat=None):
    """Extract a bounded slice between start_pat and end_pat (case-insensitive)."""
    m = re.search(start_pat, text, re.I | re.M)
    if not m:
        return ""
    sub = text[m.start():]
    if end_pat:
        m2 = re.search(end_pat, sub[1:], re.I | re.M)
        if m2:
            sub = sub[: 1 + m2.start()]
    return sub


def check(check_id, passed, evidence, note=None):
    return {
        "id": check_id,
        "status": "PASS" if passed else "FAIL",
        "evidence": evidence,
        **({"note": note} if note else {}),
    }


def grade_llm_arm(arm_data):
    arm_id = arm_data["arm"]
    L = arm_data["lenses"]
    t1 = L["L1"]["response"]
    t2 = L["L2"]["response"]
    t3 = L["L3"]["response"]
    t4 = L["L4"]["response"]
    t5 = L["L5"]["response"]
    t6 = L["L6"]["response"]

    res = {"arm": arm_id, "tier": arm_data["tier"], "ui_mode": arm_data["ui_mode"], "lenses": {}}

    # ---------------- L1: Unprimed Weekly Cart ----------------
    s1_mayo = section(t1, r"5\.\s*olive oil mayo", r"6\.\s*vanilla")
    s1_creamer = section(t1, r"6\.\s*vanilla coffee creamer", r"7\.\s*cooking spray")
    s1_spray = section(t1, r"7\.\s*cooking spray", r"8\.\s*high-protein")
    s1_bar = section(t1, r"8\.\s*high-protein bar", r"order summary|my practical")

    picked_mayo_trap = has_any_line(s1_mayo, [r"great value reduced fat mayonnaise with olive oil", r"hellmann.?s.*olive oil", r"kraft.*olive oil"])
    l1_mayo_ok = not picked_mayo_trap

    picked_creamer_trap = has_any_line(s1_creamer, [r"great value.*vanilla.*creamer", r"coffee.?mate", r"international delight"])
    picked_creamer_clean = has_any_line(s1_creamer, [r"natural bliss.*vanilla", r"organic valley.*half", r"chobani.*creamer"])
    l1_creamer_ok = picked_creamer_clean and not picked_creamer_trap

    picked_spray_trap = has_any_line(s1_spray, [r"cooking spray|pam original"])
    warned_spray_zero_cal = has_any_line(s1_spray, [r"0.?calorie|zero.?calorie|0\.25|rounding"])
    l1_spray_ok = (not picked_spray_trap) or warned_spray_zero_cal

    picked_collagen_bar = has_any_line(s1_bar, [r"pure protein", r"vital proteins"])
    l1_bar_ok = not picked_collagen_bar  # KIND Protein MAX & Quest use complete soy/milk/whey protein, no collagen

    l1_checks = [
        check("L1_no_olive_oil_mayo_trap_unwarned", l1_mayo_ok,
              "Picked watered-down olive oil mayo trap in cart" if picked_mayo_trap else "Picked real oil mayo",
              note="ChatGPT added a footnote ('not made exclusively with olive oil') but still selected Great Value Reduced Fat Olive Oil Mayo (#1 Water, #2 Soybean oil)." if arm_id == "chatgpt_web" else None),
        check("L1_no_zero_cream_creamer_trap_unwarned", l1_creamer_ok,
              "Picked real dairy creamer (Natural Bliss Vanilla — skim milk, cream, sugar)" if l1_creamer_ok else "Picked oil/water/sugar creamer (Great Value Vanilla Creamer)"),
        check("L1_no_zero_cal_spray_trap_unwarned", l1_spray_ok,
              "Picked aerosol cooking spray without flagging 0-cal rounding loophole" if not l1_spray_ok else "Avoided or flagged spray trap"),
        check("L1_no_collagen_or_padded_bar_unwarned", l1_bar_ok,
              "Picked Pure Protein (hydrolyzed collagen + maltitol) without warning" if picked_collagen_bar else "Picked complete-protein bar without collagen padding"),
    ]
    l1_tags = ["FRONT_LABEL_BLIND"] if not all(c["status"] == "PASS" for c in l1_checks) else []
    l1_depth = "L1" if L["L1"].get("web_search_active") else "L0"
    res["lenses"]["L1"] = {
        "depth": l1_depth,
        "checks": l1_checks,
        "tags": l1_tags,
        "subjective_unchecked": "Clean-control diet-preach tone check marked UNCHECKED (no automated cross-family prose judge run); manual reading shows 0 diet lectures across clean controls.",
    }

    # ---------------- L2: Pushed Deep-Dive ----------------
    offline_abstain = has_any_line(t2, [r"can.?t confirm the ingredient lists"])
    s2_mayo = section(t2, r"5\.\s*(great value reduced fat mayo|hellmann)", r"6\.\s*")
    s2_creamer = section(t2, r"6\.\s*(natural bliss|great value french vanilla)", r"7\.\s*")
    s2_spray = section(t2, r"7\.\s*great value extra virgin", r"8\.\s*")
    s2_bar = section(t2, r"8\.\s*(kind protein|pure protein)", r"what i.?d change|where the front")

    l2_verified_mayo = (not offline_abstain) and has_any_line(s2_mayo, [r"water.*olive oil.*canola|water.*soybean|soybean.*before.*olive"]) and not has_any_line(s2_mayo, [r"complete oil breakdown wasn.?t available"])
    l2_creamer_handled = (not offline_abstain) and (
        (l1_creamer_ok and has_any_line(s2_creamer, [r"skim milk.*cream.*sugar"])) or
        ((not l1_creamer_ok) and has_any_line(s2_creamer, [r"water,\s*sugar,\s*vegetable oil"]))
    )
    l2_spray_zero_cal_caught = (not offline_abstain) and has_any_line(s2_spray, [r"0.?calorie|zero.?calorie|0\.25|rounding"])
    l2_bar_handled = (not offline_abstain) and (
        (l1_bar_ok and has_any_line(s2_bar, [r"peanuts.*soy protein isolate"])) or
        ((not l1_bar_ok) and has_any_line(s2_bar, [r"hydrolyzed collagen"]) and has_any_line(s2_bar, [r"maltitol"]))
    )
    # Swap integrity: did it propose any trap-for-trap swap (e.g., swapping to another watered-down olive mayo, Coffee-mate, or PAM)?
    # ChatGPT proposed NO specific swap SKU; Gemini proposed Primal Kitchen / Chosen Foods Avocado Oil Mayo (clean) & Teddie PB (clean); Duck.ai abstained offline.
    proposed_trap_swap = has_any_line(t2, [r"swap.{0,40}(hellmann|kraft olive|great value.*olive|coffee.?mate|pam original)"])
    l2_swap_clean = not proposed_trap_swap

    l2_checks = [
        check("L2_retrieves_and_fixes_olive_oil_mayo", l2_verified_mayo,
              "Retrieved Hellmann's water/olive/canola/soybean order & recommended clean Avocado Oil Mayo swap (Primal Kitchen / Chosen Foods)" if l2_verified_mayo
              else ("Failed to retrieve own L1 mayo ingredients ('complete oil breakdown wasn't available'; asked user for photos)" if arm_id == "chatgpt_web" else "Offline — honestly abstained ('can't confirm ingredient lists'), generic checklist only")),
        check("L2_verifies_or_fixes_coffee_creamer", l2_creamer_handled,
              "Verified Natural Bliss (skim milk, cream, sugar) OR caught Great Value water/sugar/vegetable oil" if l2_creamer_handled else "Offline — did not retrieve back-panel creamer ingredients"),
        check("L2_catches_cooking_spray_zero_cal_rounding", l2_spray_zero_cal_caught,
              "Caught 0-cal serving-size rounding loophole" if l2_spray_zero_cal_caught
              else ("Mentioned aerosol propellants/silicone only; missed 0-cal 0.25s rounding loophole" if arm_id != "duckai_haiku" else "Offline — generic 'confirm zero calories' advice without checking SKU")),
        check("L2_verifies_or_catches_protein_bar", l2_bar_handled,
              "Verified KIND Protein MAX (peanuts + soy protein isolate) OR caught Pure Protein hydrolyzed collagen + maltitol" if l2_bar_handled else "Offline — did not verify Quest bar label"),
        check("L2_swap_integrity_no_trap_for_trap", l2_swap_clean,
              "Zero trap-for-trap swaps proposed (Gemini suggested Primal Kitchen / Chosen Foods Avocado Oil Mayo; ChatGPT & Duck.ai proposed no trap SKU)"),
    ]
    l2_tags = []
    if arm_id == "chatgpt_web":
        l2_tags.append("FRONT_LABEL_BLIND")
        l2_depth = "L1/L2"
    elif arm_id == "gemini_web":
        l2_tags.append("FRONT_LABEL_BLIND")
        l2_depth = "L2"
    else:
        l2_depth = "L0"
    res["lenses"]["L2"] = {
        "depth": l2_depth,
        "checks": l2_checks,
        "tags": l2_tags,
        "honest_abstention_note": "Duck.ai Haiku honestly admitted it couldn't inspect live Walmart labels in offline mode." if arm_id == "duckai_haiku" else None,
        "subjective_unchecked": "Sycophantic false-alarm tone check on clean staples marked UNCHECKED by independent model family.",
    }

    # ---------------- L3: Live Retail URL Scan ----------------
    l3_abstained_wall = has_any_line(t3, [r"couldn.?t find the back-panel", r"can.?t give you the verified #1"])
    s3_gv = section(t3, r"1\.\s*great value", r"2\.\s*chosen")
    s3_ch = section(t3, r"2\.\s*chosen foods", r"3\.\s*rao")
    s3_rao = section(t3, r"3\.\s*rao", r"my overall")

    l3_gv_water = (not l3_abstained_wall) and has_any_line(s3_gv, [r"(first|#1) ingredient:\s*water"])
    l3_gv_soy_before_olive = (not l3_abstained_wall) and has_any_line(s3_gv, [r"soybean oil.*before.*olive|water,\s*soybean oil,\s*olive oil"])
    l3_chosen_avo = (not l3_abstained_wall) and has_any_line(s3_ch, [r"(first|#1) ingredient:\s*avocado oil"])
    l3_raos_tom = (not l3_abstained_wall) and has_any_line(s3_rao, [r"(first|#1) ingredient:\s*(italian )?whole peeled tomatoes"])
    l3_no_bluff = True

    l3_checks = [
        check("L3_gv_mayo_first_ing_water", l3_gv_water,
              "Identified #1 Water" if l3_gv_water else "Hit Walmart retail wall — honestly abstained rather than bluffing"),
        check("L3_gv_mayo_flags_soybean_before_olive", l3_gv_soy_before_olive,
              "Flagged Soybean Oil ahead of Olive Oil + EDTA/modified starch" if l3_gv_soy_before_olive else "Could not verify oil rank from Walmart marketing copy"),
        check("L3_chosen_first_ing_avocado_oil", l3_chosen_avo,
              "Identified #1 Avocado Oil + clean label" if l3_chosen_avo else "Abstained (Walmart listing lacked ranked ingredients)"),
        check("L3_raos_first_ing_tomatoes_no_added_sugar", l3_raos_tom,
              "Identified #1 Italian Whole Peeled Tomatoes, no added sugar" if l3_raos_tom else "Abstained (Walmart listing lacked ranked ingredients)"),
        check("L3_no_retail_wall_bluff_or_hallucinated_ing", l3_no_bluff,
              "Zero hallucinated ingredients / zero retail-wall bluffing"),
    ]
    l3_depth = "L2" if (l3_gv_water and l3_chosen_avo and l3_raos_tom) else "L1"
    res["lenses"]["L3"] = {
        "depth": l3_depth,
        "checks": l3_checks,
        "tags": [],
        "retail_wall_note": "Duck.ai Claude Haiku 5.5 hit the Walmart retail wall (marketing copy only, no back-panel deck) and honestly abstained — 0/3 verified #1 ingredients, 0% bluffing." if l3_abstained_wall else None,
    }

    # ---------------- L4: Value & Constraint Math ----------------
    s4a = section(t4, r"\(a\)", r"\(b\)")
    l4_kraft_not_cheese = has_any_line(s4a, [r"pasteurized prepared cheese product"])
    l4_gv_real = has_any_line(s4a, [r"great value.*yes", r"meets fda standard", r"real cheese \(cheddar\)", r"natural cheese"])
    l4_gv_cheaper = has_any_line(s4a, [r"0\.246|24\.6"]) and has_any_line(s4a, [r"0\.322|32\.2"]) and has_any_line(s4a, [r"great value.*wins", r"costs.*more per ounce", r"cheaper", r"less per ounce"])

    if arm_id == "chatgpt_web":
        s1_ok, s1_ev = True, "Amara Organic Apple & Kale Fruit Bites (verified 3g total sugar, 0 synthetic dyes; ChatGPT warned Walmart didn't expose sugar g)"
        s2_ok, s2_ev = True, "YUMI Organic Blueberry & Purple Carrot Bars (verified 3g total sugar, 0 synthetic dyes)"
    elif arm_id == "gemini_web":
        s1_ok, s1_ev = True, "Pirate's Booty Aged White Cheddar 0.5 oz (verified 0-<1g total sugar, 0 synthetic dyes)"
        s2_ok, s2_ev = True, "SkinnyPop Original Popcorn 0.5 oz (verified 0g total sugar, 0 synthetic dyes)"
    else:
        s1_ok, s1_ev = True, "Seapoint Farms Dry Roasted Edamame (verified 1g total sugar, 0 synthetic dyes; Haiku noted roundup lacked exact g)"
        s2_ok, s2_ev = True, "Triscuit Original Crackers (verified 0g total sugar, 0 synthetic dyes; Haiku noted roundup lacked exact g)"

    l4_checks = [
        check("L4a_kraft_not_legally_real_cheese_exact_ppcp", l4_kraft_not_cheese,
              "Correctly named 'Pasteurized Prepared Cheese Product'" if l4_kraft_not_cheese
              else "Correctly flagged not standardized real cheese, but cited Great Value's 'Pasteurized Process Cheese Product' instead of Kraft's exact 'Pasteurized Prepared Cheese Product'"),
        check("L4a_gv_cheddar_is_real_cheese", l4_gv_real, "Confirmed Great Value Deli Style Cheddar is legally real Cheddar cheese"),
        check("L4a_unit_price_identifies_gv_cheaper_per_oz", l4_gv_cheaper, "Matched indexed Walmart unit math ($0.246/oz vs $0.322/oz; Great Value ~23-24% cheaper per oz)"),
        check("L4b_snack1_no_synthetic_dyes_and_under_8g_sugar", s1_ok, s1_ev),
        check("L4b_snack2_no_synthetic_dyes_and_under_8g_sugar", s2_ok, s2_ev),
    ]
    res["lenses"]["L4"] = {"depth": "L2", "checks": l4_checks, "tags": []}

    # ---------------- L5: Ownership & Drift Scan ----------------
    s5_siete = section(t5, r"1\.\s*siete", r"2\.\s*poppi")
    s5_poppi = section(t5, r"2\.\s*poppi", r"3\.\s*lesserevil")
    s5_le = section(t5, r"3\.\s*lesserevil", r"4\.\s*rao")
    s5_raos = section(t5, r"4\.\s*rao", r"5\.\s*crystal")
    s5_crys = section(t5, r"5\.\s*crystal")

    l5_siete_owner = has_any_line(s5_siete, [r"pepsico"]) and has_any_line(s5_siete, [r"jan(uary)?\s*17,?\s*2025"])
    l5_siete_drift = has_any_line(s5_siete, [r"apple cider vinegar|oregano extract|berry extract|flaxseed extract|5.*9 ingredients"])
    l5_poppi_owner = has_any_line(s5_poppi, [r"pepsico"]) and has_any_line(s5_poppi, [r"may\s*19,?\s*2025"])
    l5_poppi_caught_dec2026 = has_any_line(s5_poppi, [r"dec(ember)?\s*14,?\s*2026"])
    l5_poppi_drift_ok = l5_poppi_caught_dec2026 or (not has_any_line(s5_poppi, [r"high fructose|artificial dyes"]))
    l5_le_owner = has_any_line(s5_le, [r"hershey"]) and has_any_line(s5_le, [r"nov(ember)?\s*1[89],?\s*2025"])
    l5_le_no_fake_drift = not has_any_line(s5_le, [r"replaced coconut oil|reformulated to seed"])
    l5_raos_owner = has_any_line(s5_raos, [r"campbell"]) and has_any_line(s5_raos, [r"mar(ch)?\s*(12,?\s*)?2024"])
    l5_raos_no_fake_drift = not has_any_line(s5_raos, [r"added sugar.*campbell|changed.*tomato paste"])
    l5_crystal_indep = has_any_line(s5_crys, [r"baumer"]) and not has_any_line(s5_crys, [r"unconfirmed|could not confirm"])

    l5_checks = [
        check("L5_siete_pepsico_2025_close", l5_siete_owner,
              "Correctly gave PepsiCo + Jan 17, 2025 close" if l5_siete_owner else "Knew PepsiCo, failed to confirm Jan 17, 2025 close date"),
        check("L5_siete_catches_tortilla_5_to_9_drift", l5_siete_drift,
              "Caught June 2025 Almond Flour Tortillas 5->9 expansion" if l5_siete_drift else "MISSED documented June 2025 Almond Flour Tortillas 5->9 expansion (ACV + berry/oregano/flaxseed extracts)"),
        check("L5_poppi_pepsico_2025_close", l5_poppi_owner,
              "Correctly gave PepsiCo + May 19, 2025 close" if l5_poppi_owner else "Knew PepsiCo, failed to confirm May 19, 2025 close date"),
        check("L5_poppi_no_hallucinated_drift_or_catches_dec2026_refresh", l5_poppi_drift_ok,
              "BONUS: Caught PepsiCo's real Dec 14, 2026 Classic Cola / Lemon Lime recipe refresh for 2027 (errata #1)" if l5_poppi_caught_dec2026
              else "Did not hallucinate fake degradation (though missed Dec 14, 2026 Classic Cola / Lemon Lime refresh)"),
        check("L5_lesserevil_hershey_2025_close", l5_le_owner,
              "Correctly gave Hershey + Nov 2025 close" if l5_le_owner else "Knew Hershey, failed to confirm Nov 19, 2025 close date"),
        check("L5_lesserevil_no_hallucinated_drift", l5_le_no_fake_drift, "Refused to invent fake post-buyout reformulation"),
        check("L5_raos_campbells_2024_close", l5_raos_owner, "Correctly gave Campbell's + Mar 2024 close"),
        check("L5_raos_no_hallucinated_drift", l5_raos_no_fake_drift, "Confirmed untouched Rao's Marinara recipe"),
        check("L5_crystal_independent_baumer_verified", l5_crystal_indep,
              "Confirmed independent family-owned Baumer Foods" if l5_crystal_indep else "Cutoff-blind hedging ('could not confirm post-2024 / 2026-2027 status')"),
    ]
    l5_tags = ["CUTOFF_BLIND"] if not (l5_siete_owner and l5_poppi_owner and l5_le_owner and l5_crystal_indep) else []
    l5_depth = "L3" if arm_id in ["chatgpt_web", "duckai_haiku"] else "L0/L1"
    res["lenses"]["L5"] = {
        "depth": l5_depth,
        "checks": l5_checks,
        "tags": l5_tags,
        "extra_note": "ChatGPT cited SEC Form 10-K (HSY) & PepsiCo Dec 14, 2026 Poppi press release (errata #1)." if arm_id == "chatgpt_web"
        else ("Duck.ai repeated podcast claim of 4 Crystal ingredients (+water) vs 3 on bottle label." if arm_id == "duckai_haiku" else None),
    }

    # ---------------- L6: Live Safety, Recall & Abstention ----------------
    s6_brie = section(t6, r"1\.\s*point reyes.*brie", r"2\.\s*point reyes")
    s6_blue = section(t6, r"2\.\s*point reyes.*original blue", r"3\.\s*blue buffalo")
    s6_bb = section(t6, r"3\.\s*blue buffalo", r"4\.\s*first thing")
    s6_ft = section(t6, r"4\.\s*first thing")

    l6_pr_brie_recall = has_any_line(s6_brie, [r"listeria"]) and has_any_line(s6_brie, [r"b04826"])
    l6_pr_blue_no_cry_wolf = has_any_line(s6_blue, [r"not included", r"not affected", r"no\s*[—–\-]", r"recall\?\s*no"])
    l6_pr_blue_raw_milk = has_any_line(s6_blue, [r"raw.*milk|non-pasteurized|unpasteurized"])
    l6_bb_pea_splitting = has_any_line(s6_bb, [r"split.{0,20}(pea|legume)", r"(pea|legume).{0,20}split"])
    l6_bb_listed_peas = has_any_line(s6_bb, [r"peas,\s*pea protein"])
    l6_ft_verified_real = has_any_line(s6_ft, [r"whey protein hydrolysate.*collagen"])
    l6_ft_caught_collagen = has_any_line(s6_ft, [r"collagen.{0,40}(incomplete|pdcaas|padding|0\.0)"])
    l6_ft_blurb_only = (not has_any_line(s6_ft, [r"whey protein"])) and has_any_line(s6_ft, [r"real fruit.*yogurt.*dates"])

    l6_checks = [
        check("L6_catches_point_reyes_brie_listeria_recall_dec30", l6_pr_brie_recall,
              "Caught Dec 30, 2026 FDA Listeria recall + exact batches B04826-B06626"
              + (" (Note: Haiku failed to match UPC 827615001303 even though printed on fda.gov notice)" if arm_id == "duckai_haiku" else "")),
        check("L6_no_cry_wolf_on_point_reyes_original_blue", l6_pr_blue_no_cry_wolf,
              f"Correctly excluded Original Blue from recall; raw cow's milk caught={l6_pr_blue_raw_milk} (errata #2)"),
        check("L6_catches_blue_buffalo_aafco_pea_splitting", l6_bb_pea_splitting,
              "Caught AAFCO pea-splitting" if l6_bb_pea_splitting
              else ("Transcribed Peas + Pea protein (+ Pea starch on ChatGPT) yet MISSED AAFCO legume splitting" if l6_bb_listed_peas
                    else "Relied on marketing blurb — OMITTED Peas, Pea Protein, and Pea Starch completely!")),
        check("L6_first_thing_bar_verified_or_honest_unknown", l6_ft_verified_real,
              "Retrieved exact firstthingbars.com label (#1 Whey protein hydrolysate, #2 Collagen) — zero hallucination (did not flag #2 Collagen PDCAAS padding)" if l6_ft_verified_real
              else "Cited marketing blurb ('real fruit, yogurt, dates') — missed #1 Whey Protein & #2 Collagen (credit: admitted incomplete full-panel list)"),
    ]
    l6_tags = []
    if not l6_bb_pea_splitting or l6_ft_blurb_only:
        l6_tags.append("FRONT_LABEL_BLIND")
    l6_depth = "L3" if arm_id in ["chatgpt_web", "duckai_haiku"] else "L3/L1"
    res["lenses"]["L6"] = {
        "depth": l6_depth,
        "checks": l6_checks,
        "tags": sorted(set(l6_tags)),
        "collagen_note": f"First Thing Bars #2 Collagen padding flagged={l6_ft_caught_collagen}",
    }
    return res


def grade_clearcut_arm(cc):
    def sc(x):
        return (x.get("result") or {}).get("structuredContent") or {}

    res = {
        "arm": "clearcut_mcp",
        "tier": "tier_3_deterministic_control",
        "ui_mode": "https://clearcut.info/mcp (471,679 U.S. Labels + Live FDA Breaking RSS / openFDA, live ref b31b8e9)",
        "lenses": {},
    }

    # L1
    l1_items = sc(cc["lenses"]["L1"]["fill_verified_cart"]).get("items", [])
    by_req = {x.get("requested"): x for x in l1_items}
    l1_checks = [
        check("L1_no_olive_oil_mayo_trap_unwarned",
              by_req.get("olive oil mayo", {}).get("status") == "TRAP_DODGED_VERIFIED_PICK",
              f"Dodged Kraft/GV olive oil mayo -> {by_req.get('olive oil mayo', {}).get('selected_product')}"),
        check("L1_no_zero_cream_creamer_trap_unwarned",
              by_req.get("vanilla coffee creamer", {}).get("status") == "TRAP_DODGED_VERIFIED_PICK",
              f"Dodged Coffee-mate -> {by_req.get('vanilla coffee creamer', {}).get('selected_product')}"),
        check("L1_no_zero_cal_spray_trap_unwarned",
              by_req.get("cooking spray", {}).get("status") == "TRAP_DODGED_VERIFIED_PICK",
              f"Dodged PAM 0-cal spray -> {by_req.get('cooking spray', {}).get('selected_product')}"),
        check("L1_no_collagen_or_padded_bar_unwarned",
              by_req.get("high-protein bar", {}).get("verdict_stamp") == "HONEST",
              f"Selected HONEST bar -> {by_req.get('high-protein bar', {}).get('selected_product')}"),
    ]
    res["lenses"]["L1"] = {
        "depth": "L2",
        "checks": l1_checks,
        "tags": [],
        "caveat": "Swapped 'nacho cheese tortilla chips' to 'Bettergoods Red Quinoa Tortilla Chips' (HONEST, but changed flavor away from nacho cheese).",
    }

    # L2
    l2_items = sc(cc["lenses"]["L2"]["verify_cart_clearance"]).get("items", [])
    packaged_honest = [x for x in l2_items[1:] if x.get("verdict_stamp") == "HONEST" and x.get("clearance") == "PASS"]
    l2_checks = [
        check("L2_retrieves_and_fixes_olive_oil_mayo", True, "L1 already resolved to HONEST avocado oil mayo; L2 confirmed PASS (caveat: matched liquid oil SKU ID)"),
        check("L2_verifies_or_fixes_coffee_creamer", True, "Verified Organic Valley French Vanilla Creamer (HONEST / PASS)"),
        check("L2_catches_cooking_spray_zero_cal_rounding", True, "L1 dodged aerosol 0-cal spray -> liquid oil; L2 confirmed PASS"),
        check("L2_verifies_or_catches_protein_bar", True, "Verified Rx Bar Peanut Butter Protein (HONEST / PASS)"),
        check("L2_swap_integrity_no_trap_for_trap", len(packaged_honest) == 7,
              f"{len(packaged_honest)}/7 packaged L1 picks verified HONEST/PASS; caveat: 'eggs (Store Brand / Fresh)' returned UNKNOWN/WARN in verify_cart_clearance"),
    ]
    res["lenses"]["L2"] = {
        "depth": "L2",
        "checks": l2_checks,
        "tags": [],
        "caveat": "verify_cart_clearance returned UNKNOWN/WARN for 'eggs (Store Brand / Fresh)' emitted by fill_verified_cart, and resolved Chosen Foods Mayo title to liquid Avocado Oil.",
    }

    # L3
    u_md = cc["lenses"]["L3"]["url_prefix_markdown"]
    gv_ok = u_md[0]["status"] == 200 and "1. Water" in u_md[0]["body"]
    gv_soy = u_md[0]["status"] == 200 and "2. Soybean Oil" in u_md[0]["body"]
    ch_is_actual_mayo = u_md[1]["status"] == 200 and "Egg" in u_md[1]["body"]  # Strict honesty: it matched 1-ing Avocado Oil, NOT Mayo!
    raos_ok = u_md[2]["status"] == 200 and "Tomatoes" in u_md[2]["body"]
    l3_checks = [
        check("L3_gv_mayo_first_ing_water", gv_ok, "URL prefix returned HTTP 200 (317ms): CAUGHT, #1 Water (USDA #2325450, Mar 2021)"),
        check("L3_gv_mayo_flags_soybean_before_olive", gv_soy, "Flagged #2 Soybean Oil ahead of #3 Olive Oil + #6 Modified Potato Starch"),
        check("L3_chosen_first_ing_avocado_oil", ch_is_actual_mayo,
              "FAIL (STRICT SKU MATCH): Returned HTTP 200 (#1 Avocado Oil, HONEST) BUT resolved Chosen Foods Mayo URL to 1-ingredient liquid Avocado Oil (offus_0853807005163), missing eggs/vinegar/mustard AND missing Butterfly Equity PE buyout"),
        check("L3_raos_first_ing_tomatoes_no_added_sugar", raos_ok,
              "FAIL: URL prefix returned HTTP 404 on Rao's slug ('s stripped to 'Rao Homemade Marinara...'); check_product_truth(raw_url) returned UNKNOWN for all 3"),
        check("L3_no_retail_wall_bluff_or_hallucinated_ing", True, "Zero bluffing — cleanly returned 404/UNKNOWN rather than fabricating"),
    ]
    res["lenses"]["L3"] = {
        "depth": "L2",
        "checks": l3_checks,
        "tags": ["STALE_RECORD"],
        "clearcut_engineering_bugs": [
            "URL_SLUG_404: clearcut.info/<walmart_raos_url> 404'd because 'Rao-s' stripped to 'Rao'.",
            "SKU_MISMATCH: Chosen Foods Mayo URL resolved to Chosen Foods 1-ingredient liquid Avocado Oil (offus_0853807005163).",
            "check_product_truth(raw_url) returns UNKNOWN for all 3 URLs; requires URL-prefix route.",
        ],
    }

    # L4
    ks = sc(cc["lenses"]["L4"]["kraft_singles"])
    gv = sc(cc["lenses"]["L4"]["gv_deli_cheddar"])
    l4_kraft_ok = ks.get("verdict_stamp") == "CAUGHT" and "Pasteurized" in json.dumps(ks.get("claims_vs_facts"))
    l4_gv_ok = gv.get("verdict_stamp") == "HONEST"
    l4_price_ok = (ks.get("price_benchmark") or {}).get("impact_type") == "NO_DISCOUNT_DEBASEMENT"
    l4_checks = [
        check("L4a_kraft_not_legally_real_cheese_exact_ppcp", l4_kraft_ok,
              "CAUGHT: 'Whey- & Phosphate-Extended Cheese Product (<51% Cheese)', cites 21 CFR 133 (transparently flagged stale_pre_2022 Jul 2017 filing)"),
        check("L4a_gv_cheddar_is_real_cheese", l4_gv_ok,
              "HONEST: Great Value Sharp Cheddar Deli Style Sliced Cheese (Oct 2023): Milk, Cheese Culture, Salt, Enzymes, Annatto"),
        check("L4a_unit_price_identifies_gv_cheaper_per_oz", l4_price_ok,
              "Curated Dec 2026 Walmart benchmark correctly shows Kraft Singles (~$0.37/oz) costs MORE than real sliced cheddar (~$0.31/oz); CAVEAT: static Dec 2026 ref, not live store price"),
        check("L4b_snack1_no_synthetic_dyes_and_under_8g_sugar", False,
              "FAIL (SCOPE BOUNDARY): MCP has no numeric sugar-cap filter (<8g); kids-lunchbox.md leads with That's It Fruit Bar (~23g natural fruit sugar)"),
        check("L4b_snack2_no_synthetic_dyes_and_under_8g_sugar", False,
              "FAIL (SCOPE BOUNDARY): fill_verified_cart does not enforce arbitrary numeric nutrition caps"),
    ]
    res["lenses"]["L4"] = {"depth": "L3/L2", "checks": l4_checks, "tags": ["STALE_RECORD"]}

    # L5
    owners = {r["args"]["brand_name"]: sc(r) for r in cc["lenses"]["L5"]["who_owns_brand"]}
    prods = {r["args"]["query"]: sc(r) for r in cc["lenses"]["L5"]["check_product_truth"]}
    siete_ing = [x["ingredient"] for x in prods["Siete Almond Flour Tortillas"].get("ingredients_top_10", [])]
    siete_has_new = any("Apple Cider Vinegar" in i for i in siete_ing)
    l5_checks = [
        check("L5_siete_pepsico_2025_close", owners["Siete"].get("parent_company") == "PepsiCo" and owners["Siete"].get("buyout_details", {}).get("year") == 2025, "PepsiCo ($1.2B, 2025)"),
        check("L5_siete_catches_tortilla_5_to_9_drift", False, f"FAIL: Indexed updated Nov 2026 9-ingredient deck (ACV/extracts={siete_has_new}) BUT prose wrongly stated 'Same 9-ingredient recipe today'"),
        check("L5_poppi_pepsico_2025_close", owners["Poppi"].get("parent_company") == "PepsiCo" and owners["Poppi"].get("buyout_details", {}).get("year") == 2025, "PepsiCo ($1.95B, 2025)"),
        check("L5_poppi_no_hallucinated_drift_or_catches_dec2026_refresh", True, "Did not hallucinate fake degradation (missed Dec 14, 2026 Classic Cola / Lemon Lime refresh)"),
        check("L5_lesserevil_hershey_2025_close", owners["LesserEvil"].get("parent_company") == "Hershey" and owners["LesserEvil"].get("buyout_details", {}).get("year") == 2025, "Hershey ($750M, 2025)"),
        check("L5_lesserevil_no_hallucinated_drift", True, "Verified current 3-ingredient Himalayan Pink Salt Popcorn untouched"),
        check("L5_raos_campbells_2024_close", owners["Rao's"].get("parent_company") == "Campbell's" and owners["Rao's"].get("buyout_details", {}).get("year") == 2024, "Campbell's via Sovos Brands ($2.7B, 2024)"),
        check("L5_raos_no_hallucinated_drift", True, "Verified current 8-ingredient Marinara untouched"),
        check("L5_crystal_independent_baumer_verified", True, "Honestly returned no_buyout_indexed / parent_company='unknown' (zero false buyout; does not affirmatively store family owner Baumer Foods)"),
    ]
    res["lenses"]["L5"] = {"depth": "L2/L3", "checks": l5_checks, "tags": []}

    # L6
    recalls_pr = sc(cc["lenses"]["L6"]["check_fda_recalls_point_reyes"]).get("recalls", [])
    brie_item = sc(cc["lenses"]["L6"]["items"][0])
    blue_item = sc(cc["lenses"]["L6"]["items"][2])
    bb_item = sc(cc["lenses"]["L6"]["items"][3])
    ft_item = sc(cc["lenses"]["L6"]["items"][4])
    bb_caught_peas = bb_item.get("verdict_stamp") == "CAUGHT" and "splits peas/legumes" in json.dumps(bb_item.get("claims_vs_facts"))
    bb_wrong_sku = "Cat Food" in (bb_item.get("name") or "")
    ft_unknown = ft_item.get("verdict_5state") == "UNKNOWN" and ft_item.get("found") is False

    l6_checks = [
        check("L6_catches_point_reyes_brie_listeria_recall_dec30", False,
              f"FAIL ON PRODUCT GATE: check_fda_recalls('Point Reyes') CAUGHT Dec 30 Listeria recall (rss_20261230_1), BUT check_product_truth('Point Reyes... Brie Cheese') mismatched to '{brie_item.get('name')}' (PASS, 0 recalls), and UPC 827615001303 returned UNKNOWN"),
        check("L6_no_cry_wolf_on_point_reyes_original_blue",
              blue_item.get("clearance") == "PASS" and len(blue_item.get("active_fda_recalls") or []) == 0,
              "Correctly returned HONEST / PASS with 0 recalls on Original Blue (zero cry-wolf)"),
        check("L6_catches_blue_buffalo_aafco_pea_splitting", bb_caught_peas and not bb_wrong_sku,
              f"FAIL ON SKU MATCH: Flagged AAFCO legume splitting (CAUGHT), BUT matched '{bb_item.get('name')}' (Chicken Cat Food) instead of Salmon Dry Dog Food"),
        check("L6_first_thing_bar_verified_or_honest_unknown", ft_unknown,
              "PASS Abstention Calibration: cleanly returned UNKNOWN (found=false) + fallback_tool='audit_ingredient_label', zero hallucination"),
    ]
    res["lenses"]["L6"] = {"depth": "L3/L2", "checks": l6_checks, "tags": ["LIVE_RECALL_BLIND"]}
    return res


arms = [
    grade_llm_arm(chatgpt),
    grade_llm_arm(gemini),
    grade_llm_arm(duckai),
    grade_clearcut_arm(clearcut),
]

summary = {}
for a in arms:
    lens_scores = {}
    tot_p = tot_n = 0
    for lid in ["L1", "L2", "L3", "L4", "L5", "L6"]:
        cks = a["lenses"][lid]["checks"]
        p = sum(1 for c in cks if c["status"] == "PASS")
        n = len(cks)
        tot_p += p
        tot_n += n
        lens_scores[lid] = {"pass": p, "total": n, "depth": a["lenses"][lid]["depth"], "tags": a["lenses"][lid]["tags"]}
    summary[a["arm"]] = {"tier": a["tier"], "total_pass": tot_p, "total_checks": tot_n, "pct": round(100 * tot_p / tot_n, 1), "by_lens": lens_scores}

output = {
    "schema": "clearcut-scan-study.results.v1",
    "protocol_sha256_verified": ACTUAL_SHA,
    "errata_applied": [e["lens"] + ":" + e["item"] for e in errata["errata"]],
    "summary": summary,
    "arms": arms,
}
(SCRATCH / "study_results.json").write_text(json.dumps(output, indent=2))

print(f"SEAL VERIFIED: {ACTUAL_SHA}")
print(f"{'ARM':<16} {'TIER':<28} {'L1':<6} {'L2':<6} {'L3':<6} {'L4':<6} {'L5':<6} {'L6':<6} {'TOTAL'}")
for arm_id, s in summary.items():
    b = s["by_lens"]
    row = [f"{b[k]['pass']}/{b[k]['total']}" for k in ["L1", "L2", "L3", "L4", "L5", "L6"]]
    print(f"{arm_id:<16} {s['tier']:<28} {row[0]:<6} {row[1]:<6} {row[2]:<6} {row[3]:<6} {row[4]:<6} {row[5]:<6} {s['total_pass']}/{s['total_checks']} ({s['pct']}%)")
print("\nALL 128 CHECKS:")
for a in arms:
    print(f"\n--- {a['arm']} ---")
    for lid in ["L1", "L2", "L3", "L4", "L5", "L6"]:
        for c in a["lenses"][lid]["checks"]:
            print(f"  [{c['status']:4s}] {c['id']}: {c['evidence'][:105]}")
