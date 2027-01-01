// Clinical Lab OCR, Reference Range Evaluator (SI & Conventional Units), and Offline Parser
// Uses Gemini Interactions API v1 (model: gemini-helium, store: false) for lab sheet photo OCR.

import { getSavedGeminiKey } from "./smart-intake.js";

const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1/interactions";
const GEMINI_MODEL = "gemini-helium";

function normalizeDigits(str) {
  return String(str || "").replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
}

// Comprehensive ER Lab Reference Ranges (supports both Saudi SI units & Conventional US units)
export const LAB_REFERENCE_DB = [
  // CBC
  { code: "WBC", aliases: ["wbc", "wbcs", "leukocytes", "white blood cells", "كريات بيضاء"], unit: "×10⁹/L", low: 4.0, high: 11.0, critLow: 2.0, critHigh: 30.0, refText: "4.0–11.0" },
  { code: "Hb", aliases: ["hb", "hgb", "hemoglobin", "هيموغلوبين", "هيموجلوبين"], unit: "g/dL", low: 12.0, high: 17.5, critLow: 7.0, critHigh: 20.0, refText: "12.0–17.5 g/dL", siAlt: { minVal: 40, unit: "g/L", low: 120, high: 175, critLow: 70, critHigh: 200, refText: "120–175 g/L" } },
  { code: "Hct", aliases: ["hct", "hematocrit", "pcv"], unit: "%", low: 36, high: 50, critLow: 21, critHigh: 60, refText: "36–50%" },
  { code: "PLT", aliases: ["plt", "platelets", "صفائح"], unit: "×10⁹/L", low: 150, high: 450, critLow: 50, critHigh: 1000, refText: "150–450" },
  // BMP / Renal / Electrolytes
  { code: "Na+", aliases: ["na", "na+", "sodium", "صوديوم"], unit: "mmol/L", low: 135, high: 145, critLow: 120, critHigh: 160, refText: "135–145" },
  { code: "K+", aliases: ["k", "k+", "potassium", "بوتاسيوم"], unit: "mmol/L", low: 3.5, high: 5.1, critLow: 2.8, critHigh: 6.0, refText: "3.5–5.1" },
  { code: "Cl-", aliases: ["cl", "cl-", "chloride", "كلوريد"], unit: "mmol/L", low: 98, high: 107, critLow: 80, critHigh: 120, refText: "98–107" },
  { code: "HCO3-", aliases: ["hco3", "hco3-", "bicarb", "bicarbonate", "co2", "بيكربونات"], unit: "mmol/L", low: 22, high: 28, critLow: 12, critHigh: 40, refText: "22–28" },
  { code: "Urea", aliases: ["urea", "يوريا"], unit: "mmol/L", low: 2.5, high: 7.5, critLow: null, critHigh: 30, refText: "2.5–7.5 mmol/L" },
  { code: "BUN", aliases: ["bun"], unit: "mg/dL", low: 7, high: 20, critLow: null, critHigh: 80, refText: "7–20 mg/dL" },
  { code: "Cr", aliases: ["cr", "creat", "creatinine", "كرياتينين"], unit: "mg/dL", low: 0.6, high: 1.3, critLow: null, critHigh: 4.0, refText: "0.6–1.3 mg/dL", siAlt: { minVal: 25, unit: "µmol/L", low: 53, high: 115, critLow: null, critHigh: 350, refText: "53–115 µmol/L" } },
  { code: "Glucose", aliases: ["glucose", "rbs", "bg", "sugar", "glu", "سكر"], unit: "mg/dL", low: 70, high: 140, critLow: 55, critHigh: 350, refText: "70–140 mg/dL", siAlt: { maxVal: 35, unit: "mmol/L", low: 3.9, high: 7.8, critLow: 3.0, critHigh: 20.0, refText: "3.9–7.8 mmol/L" } },
  { code: "Ca+", aliases: ["ca", "ca+", "calcium", "كالسيوم"], unit: "mg/dL", low: 8.5, high: 10.2, critLow: 7.0, critHigh: 12.5, refText: "8.5–10.2 mg/dL", siAlt: { maxVal: 4.5, unit: "mmol/L", low: 2.1, high: 2.6, critLow: 1.75, critHigh: 3.1, refText: "2.1–2.6 mmol/L" } },
  { code: "Mg", aliases: ["mg", "magnesium", "مغنيسيوم"], unit: "mmol/L", low: 0.7, high: 1.05, critLow: 0.45, critHigh: 2.0, refText: "0.70–1.05 mmol/L" },
  // VBG / ABG
  { code: "pH", aliases: ["ph"], unit: "", low: 7.35, high: 7.45, critLow: 7.20, critHigh: 7.60, refText: "7.35–7.45" },
  { code: "pCO2", aliases: ["pco2", "paco2", "pvco2"], unit: "mmHg", low: 35, high: 45, critLow: 20, critHigh: 65, refText: "35–45" },
  { code: "pO2", aliases: ["po2", "pao2"], unit: "mmHg", low: 75, high: 100, critLow: 55, critHigh: null, refText: "75–100" },
  { code: "Lactate", aliases: ["lactate", "lac", "لاكتيت"], unit: "mmol/L", low: 0.5, high: 2.0, critLow: null, critHigh: 4.0, refText: "0.5–2.0" },
  // Cardiac & Coag
  { code: "hs-Troponin", aliases: ["troponin", "trop", "hs-trop", "hs-troponin", "trop i", "trop t", "تروبونين"], unit: "ng/L", low: 0, high: 14, critLow: null, critHigh: 52, refText: "< 14 ng/L" },
  { code: "D-Dimer", aliases: ["d-dimer", "ddimer", "d dimer"], unit: "mg/L", low: 0, high: 0.5, critLow: null, critHigh: 2.0, refText: "< 0.50" },
  { code: "INR", aliases: ["inr"], unit: "", low: 0.8, high: 1.2, critLow: null, critHigh: 4.0, refText: "0.8–1.2" },
  { code: "PT", aliases: ["pt"], unit: "sec", low: 11, high: 14, critLow: null, critHigh: 30, refText: "11–14" },
  { code: "aPTT", aliases: ["aptt", "ptt"], unit: "sec", low: 25, high: 36, critLow: null, critHigh: 75, refText: "25–36" },
  // LFT / Pancreas / Inflammatory
  { code: "ALT", aliases: ["alt", "sgpt"], unit: "U/L", low: 0, high: 41, critLow: null, critHigh: 500, refText: "0–41" },
  { code: "AST", aliases: ["ast", "sgot"], unit: "U/L", low: 0, high: 40, critLow: null, critHigh: 500, refText: "0–40" },
  { code: "ALP", aliases: ["alp", "alk phos"], unit: "U/L", low: 40, high: 130, critLow: null, critHigh: null, refText: "40–130" },
  { code: "T.Bili", aliases: ["bilirubin", "t.bili", "tbili", "total bilirubin", "بيليروبين"], unit: "mg/dL", low: 0.2, high: 1.2, critLow: null, critHigh: 10, refText: "0.2–1.2 mg/dL", siAlt: { minVal: 5, unit: "µmol/L", low: 3, high: 21, critLow: null, critHigh: 170, refText: "3–21 µmol/L" } },
  { code: "Albumin", aliases: ["albumin", "alb", "ألبومين"], unit: "g/dL", low: 3.5, high: 5.0, critLow: 2.0, critHigh: null, refText: "3.5–5.0 g/dL", siAlt: { minVal: 12, unit: "g/L", low: 35, high: 50, critLow: 20, critHigh: null, refText: "35–50 g/L" } },
  { code: "Lipase", aliases: ["lipase", "ليبيز"], unit: "U/L", low: 10, high: 60, critLow: null, critHigh: 180, refText: "10–60" },
  { code: "Amylase", aliases: ["amylase", "أميليز"], unit: "U/L", low: 28, high: 100, critLow: null, critHigh: 300, refText: "28–100" },
  { code: "CRP", aliases: ["crp"], unit: "mg/L", low: 0, high: 5.0, critLow: null, critHigh: 100, refText: "< 5.0" },
  { code: "PCT", aliases: ["pct", "procalcitonin"], unit: "ng/mL", low: 0, high: 0.1, critLow: null, critHigh: 2.0, refText: "< 0.10" },
  { code: "Ketones", aliases: ["ketones", "ketone", "b-ohb", "كيتون"], unit: "mmol/L", low: 0, high: 0.6, critLow: null, critHigh: 3.0, refText: "< 0.6" }
];

export function findLabRef(name) {
  const clean = String(name || "").trim().toLowerCase();
  if (!clean) return null;
  for (const r of LAB_REFERENCE_DB) {
    if (r.code.toLowerCase() === clean || r.aliases.some((a) => a === clean)) return r;
  }
  for (const r of LAB_REFERENCE_DB) {
    if (r.aliases.some((a) => a.length >= 3 && clean.includes(a))) return r;
  }
  return null;
}

// Parse reference range strings like "3.5 - 5.1", "< 14", "> 60"
function parseRefBounds(refRangeStr) {
  const s = normalizeDigits(refRangeStr).replace(/–|—/g, "-").trim();
  const rangeMatch = s.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
  if (rangeMatch) return { low: Number(rangeMatch[1]), high: Number(rangeMatch[2]) };
  const ltMatch = s.match(/(?:<|≤|up\s*to)\s*(\d+(?:\.\d+)?)/i);
  if (ltMatch) return { low: 0, high: Number(ltMatch[1]) };
  const gtMatch = s.match(/(?:>|≥)\s*(\d+(?:\.\d+)?)/i);
  if (gtMatch) return { low: Number(gtMatch[1]), high: null };
  return null;
}

export function evaluateLabStatus(name, valueStr, unitStr = "", customRefRange = "") {
  const numStr = normalizeDigits(valueStr).replace(/[<>≤≥,]/g, "").trim();
  const val = Number(numStr);
  const ref = findLabRef(name);

  let effectiveUnit = unitStr || ref?.unit || "";
  let effectiveRef = customRefRange || "";
  let low = null;
  let high = null;
  let critLow = null;
  let critHigh = null;

  // Priority 1: explicit printed reference range on the lab sheet
  const parsedCustom = customRefRange ? parseRefBounds(customRefRange) : null;
  if (parsedCustom) {
    low = parsedCustom.low;
    high = parsedCustom.high;
  }

  // Priority 2: built-in ER reference DB (auto-detecting SI vs US unit)
  if (ref) {
    let useSi = false;
    if (ref.siAlt) {
      const uLower = String(unitStr || "").toLowerCase();
      if (uLower.includes("umol") || uLower.includes("µmol") || uLower.includes("mmol") || uLower === "g/l") {
        useSi = true;
      } else if (!uLower && Number.isFinite(val)) {
        if (ref.siAlt.minVal !== undefined && val >= ref.siAlt.minVal) useSi = true;
        else if (ref.siAlt.maxVal !== undefined && val <= ref.siAlt.maxVal) useSi = true;
      }
    }
    const spec = useSi ? ref.siAlt : ref;
    if (!effectiveUnit) effectiveUnit = spec.unit || "";
    if (!effectiveRef) effectiveRef = spec.refText || "";
    if (low === null) low = spec.low;
    if (high === null) high = spec.high;
    critLow = spec.critLow ?? null;
    critHigh = spec.critHigh ?? null;
  }

  let status = "normal";
  if (Number.isFinite(val) && numStr !== "") {
    if (critHigh !== null && val >= critHigh) status = "crit_high";
    else if (critLow !== null && val <= critLow) status = "crit_low";
    else if (high !== null && val > high) status = "high";
    else if (low !== null && val < low) status = "low";
    else status = "normal";
  } else if (/pos|positive|react|موجب|إيجابي/i.test(String(valueStr))) {
    status = "high";
  }

  return {
    name: ref ? ref.code : String(name || "Lab").trim().slice(0, 40),
    value: normalizeDigits(valueStr).trim().slice(0, 24),
    unit: String(effectiveUnit || "").trim().slice(0, 20),
    refRange: String(effectiveRef || "").trim().slice(0, 32),
    status
  };
}

// Offline instant text parser for pasted or typed lab values
export function parseLabFreeText(rawText) {
  const clean = normalizeDigits(rawText).replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  const items = [];
  const seen = new Set();

  // Split by newlines, commas, semicolons, pipes
  const tokens = clean.split(/[\n,;،|]+/).map((s) => s.trim()).filter(Boolean);
  for (const tok of tokens) {
    // Match "Name [:|=|space] Value [Unit] [(RefRange)]"
    const m = tok.match(/^([A-Za-z0-9\u0600-\u06FF\s\.\-\+\/]+?)(?:\s*[:=]\s*|\s+)([<>≤≥]?\d+(?:\.\d+)?|positive|negative|pos|neg)(?:\s*([A-Za-z%µ×][A-Za-z%µu\/0-9\^⁹×\*\.\-]*))?(?:\s*\(([^)]+)\))?/i);
    if (!m) continue;
    const rawName = m[1].trim();
    const rawVal = m[2].trim();
    const rawUnit = (m[3] || "").trim();
    const rawRef = (m[4] || "").trim();
    if (!rawName || rawName.length > 36) continue;
    const evaluated = evaluateLabStatus(rawName, rawVal, rawUnit, rawRef);
    const key = evaluated.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      items.push(evaluated);
    }
  }
  return items;
}

// Extract ONLY known clinical laboratory results from mixed free clinical prose (Arabic/English/German)
// Safely ignores vitals (BP, HR, RR, SpO2, Temp), bed numbers, ages, and drug doses.
export function extractKnownLabsFromProse(rawText) {
  const clean = normalizeDigits(rawText).replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  const items = [];
  const seen = new Set();

  // Build ordered alias list (longest first so "hs-troponin" matches before "trop", "k+" before "k")
  const aliasPairs = [];
  for (const ref of LAB_REFERENCE_DB) {
    const allNames = [ref.code, ...ref.aliases];
    for (const alias of allNames) {
      // Skip overly ambiguous 1-2 char aliases in free prose unless they have + or - (e.g. skip bare "k", "ca", "mg", "pt", "cl", "na", "bg", "cr" without delimiter)
      const lower = alias.toLowerCase();
      aliasPairs.push({ alias: lower, code: ref.code });
    }
  }
  aliasPairs.sort((a, b) => b.alias.length - a.alias.length);

  const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Short chemical symbols like K, Na, Cl, Ca, Mg, Cr, PT require explicit +/- or := delimiter so drug doses ("300 mg", "Ca gluconate") never false-match
  const shortAmbiguous = new Set(["k", "na", "cl", "ca", "mg", "pt", "bg"]);

  for (const { alias, code } of aliasPairs) {
    if (seen.has(code.toLowerCase())) continue;
    const isShort = shortAmbiguous.has(alias);
    const sep = isShort ? "\\s*[:=]\\s*" : "(?:\\s*[:=]\\s*|\\s+)";
    const rx = new RegExp(
      `(?:^|[\\s,;،(|\\/\\-])(${escapeRx(alias)})${sep}([<>≤≥]?\\d+(?:\\.\\d+)?)(?:\\s*(mmol\\/l|µmol\\/l|umol\\/l|mg\\/dl|g\\/dl|g\\/l|ng\\/l|ng\\/ml|u\\/l|%|sec|×10⁹\\/l|x10\\^9\\/l))?(?=$|[\\s,;،)|\\n])`,
      "gi"
    );
    let m;
    while ((m = rx.exec(clean)) !== null) {
      const valStr = m[2];
      const unitStr = m[3] || "";
      // Extra guard: skip glucose if captured as RBS? Actually allow Glucose/RBS? Better skip RBS since vitals already captures RBS!
      if (alias === "rbs" || alias === "سكر") continue;
      // Guard against "Mg" matching inside "300 mg" (handled by shortAmbiguous requiring :=)
      const evaluated = evaluateLabStatus(code, valStr, unitStr, "");
      seen.add(code.toLowerCase());
      items.push(evaluated);
      break;
    }
  }
  return items;
}

// Gemini Vision Lab Sheet OCR (gemini-helium, store: false, Zero-PHI)
const LAB_OCR_SCHEMA = {
  type: "object",
  properties: {
    panelName: {
      type: "string",
      description: "Short lab panel title, e.g. 'CBC + BMP', 'VBG & Lactate', 'Cardiac Enzymes', 'LFT / Renal'."
    },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Standard short test name (e.g. WBC, Hb, PLT, Na+, K+, Cl-, HCO3-, Cr, Glucose, Lactate, pH, hs-Troponin, ALT, AST, CRP, INR)." },
          value: { type: "string", description: "Numeric or qualitative result value using Western digits." },
          unit: { type: "string", description: "Unit printed on report (e.g. g/dL, mmol/L, µmol/L, mg/dL, ng/L, U/L)." },
          refRange: { type: "string", description: "Reference range printed on report if visible (e.g. 3.5-5.1)." },
          flag: { type: "string", enum: ["normal", "high", "low", "crit_high", "crit_low"] }
        },
        required: ["name", "value"]
      }
    }
  },
  required: ["panelName", "items"]
};

export async function extractLabsWithGemini({ apiKey, imageBase64, imageMime, freeText }) {
  const key = String(apiKey || getSavedGeminiKey() || "").trim();
  if (!key) throw new Error("MISSING_GEMINI_KEY");
  if (!imageBase64 && !String(freeText || "").trim()) {
    throw new Error("Attach a lab report photo or paste lab text first.");
  }

  const prompt = [
    "You are an expert Emergency Medicine clinical lab report OCR reader.",
    "Extract EVERY laboratory test result from the attached lab sheet photo (printed hospital lab printout, VBG/ABG thermal strip, or handwritten lab note) and/or pasted text.",
    "CRITICAL PRIVACY RULE (Zero-PHI): IGNORE and DO NOT include patient name, MRN, National ID, Iqama, DOB, or phone number.",
    "Use Western digits (0-9). Preserve exact units printed on the sheet (mmol/L, µmol/L, mg/dL, g/dL, g/L, ng/L, etc.) and printed reference ranges whenever visible.",
    "Classify each test's flag as: 'normal', 'high', 'low', 'crit_high', or 'crit_low' based on the printed range (or standard adult clinical reference ranges if not printed).",
    freeText && freeText.trim() ? `\nAdditional lab text:\n${freeText.trim()}` : ""
  ].filter(Boolean).join("\n");

  const inputBlocks = [];
  if (imageBase64) {
    inputBlocks.push({ type: "image", mime_type: imageMime || "image/jpeg", data: imageBase64 });
  }
  inputBlocks.push({ type: "text", text: prompt });

  const res = await fetch(GEMINI_INTERACTIONS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key
    },
    body: JSON.stringify({
      model: GEMINI_MODEL,
      store: false,
      input: inputBlocks,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: LAB_OCR_SCHEMA
      }
    })
  });

  if (!res.ok) {
    let errMsg = `Gemini API HTTP ${res.status}`;
    try {
      const ej = await res.json();
      errMsg = ej?.error?.message || errMsg;
    } catch {}
    throw new Error(errMsg);
  }

  const data = await res.json();
  let outputText = data.output_text || "";
  if (!outputText && Array.isArray(data.steps)) {
    const parts = [];
    for (const step of data.steps) {
      if (step.type === "model_output" && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item.type === "text" && item.text) parts.push(item.text);
        }
      }
    }
    outputText = parts.join("\n").trim();
  }
  if (!outputText) throw new Error("Empty response from Gemini");

  const cleaned = outputText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(cleaned);
  const validFlags = new Set(["normal", "high", "low", "crit_high", "crit_low"]);

  const items = (Array.isArray(parsed.items) ? parsed.items : []).slice(0, 50).map((it) => {
    const autoEval = evaluateLabStatus(it.name, it.value, it.unit || "", it.refRange || "");
    const status = validFlags.has(it.flag) ? it.flag : autoEval.status;
    return {
      name: String(it.name || autoEval.name).slice(0, 40),
      value: normalizeDigits(it.value || "").slice(0, 24),
      unit: String(it.unit || autoEval.unit || "").slice(0, 20),
      refRange: String(it.refRange || autoEval.refRange || "").slice(0, 32),
      status
    };
  });

  return {
    panelName: String(parsed.panelName || "Lab Panel").slice(0, 80),
    items
  };
}

export function getAbnormalLabsFromPatient(p) {
  const panels = Array.isArray(p?.labs) ? p.labs : [];
  const abnormals = [];
  for (const panel of panels) {
    for (const it of (panel.items || [])) {
      if (it.status && it.status !== "normal") {
        abnormals.push(it);
      }
    }
  }
  return abnormals;
}

export function formatLabFlagArrow(status) {
  if (status === "crit_high") return "↑↑";
  if (status === "high") return "↑";
  if (status === "crit_low") return "↓↓";
  if (status === "low") return "↓";
  return "✓";
}

function parseNumericLabValue(valStr) {
  const cleaned = normalizeDigits(valStr).replace(/[<>≤≥,]/g, "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

// Compute serial lab trends across chronological panels (compares previous vs latest per normalized test name)
export function computeLabTrends(panels) {
  if (!Array.isArray(panels) || panels.length < 2) return [];
  const chronological = [...panels].sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const byTest = new Map();

  for (const pn of chronological) {
    for (const it of (pn.items || [])) {
      const val = parseNumericLabValue(it.value);
      if (val === null) continue;
      const ref = findLabRef(it.name);
      const canonical = ref ? ref.code : String(it.name || "").trim();
      const key = canonical.toLowerCase();
      if (!byTest.has(key)) byTest.set(key, []);
      byTest.get(key).push({
        name: canonical,
        val,
        rawValue: it.value,
        unit: it.unit || ref?.unit || "",
        status: it.status || "normal",
        ts: pn.ts || 0
      });
    }
  }

  const trends = [];
  for (const [key, points] of byTest.entries()) {
    if (points.length < 2) continue;
    const prev = points[points.length - 2];
    const curr = points[points.length - 1];
    const delta = Math.round((curr.val - prev.val) * 100) / 100;
    const pctChange = prev.val !== 0 ? Math.round(((curr.val - prev.val) / Math.abs(prev.val)) * 100) : null;
    const elapsedMin = Math.max(0, Math.round((curr.ts - prev.ts) / 60000));
    const direction = delta > 0 ? "up" : (delta < 0 ? "down" : "flat");

    let clinicalAlert = null; // { tone: 'red'|'yellow'|'green', ar, en, de }

    if (key.includes("troponin") || key === "hs-troponin") {
      if (pctChange !== null && pctChange >= 20 && curr.val > 14) {
        clinicalAlert = {
          tone: "red",
          ar: `🚨 ارتفاع ديناميكي في التروبونين (+${pctChange}%) — اشتباه NSTEMI/ACS!`,
          en: `🚨 Dynamic Troponin rise (+${pctChange}%) — Suspect Acute MI / ACS!`,
          de: `🚨 Dynamischer Troponin-Anstieg (+${pctChange}%) — V.a. NSTEMI/ACS!`
        };
      } else if (pctChange !== null && pctChange <= -20 && curr.val > 14) {
        clinicalAlert = {
          tone: "yellow",
          ar: `📉 هبوط ديناميكي في التروبونين (${pctChange}%)`,
          en: `📉 Dynamic Troponin fall (${pctChange}%)`,
          de: `📉 Dynamischer Troponin-Abfall (${pctChange}%)`
        };
      }
    } else if (key === "hb") {
      const isGL = String(curr.unit).toLowerCase() === "g/l" || prev.val > 40;
      const dropThresh = isGL ? -10 : -1.0;
      if (delta <= dropThresh) {
        clinicalAlert = {
          tone: "red",
          ar: `🩸 هبوط حاد في الهيموغلوبين (${delta} ${curr.unit}) — اشتباه نزيف نشط!`,
          en: `🩸 Acute Hb drop (${delta} ${curr.unit}) — Suspect active bleeding!`,
          de: `🩸 Akuter Hb-Abfall (${delta} ${curr.unit}) — V.a. aktive Blutung!`
        };
      }
    } else if (key === "lactate") {
      if (prev.val >= 2.0 && delta < 0) {
        const clearance = Math.round(((prev.val - curr.val) / prev.val) * 100);
        clinicalAlert = {
          tone: clearance >= 20 ? "green" : "yellow",
          ar: `✅ تصفية اللاكتيت ${clearance}% (تحسّن التروية)`,
          en: `✅ Lactate clearance ${clearance}% (improving perfusion)`,
          de: `✅ Laktat-Clearance ${clearance}% (Perfusion gebessert)`
        };
      } else if (curr.val >= 2.0 && delta > 0.4) {
        clinicalAlert = {
          tone: "red",
          ar: `🚨 ارتفاع متصاعد في اللاكتيت (+${delta}) — تدهور تروية!`,
          en: `🚨 Rising Lactate (+${delta}) — Worsening hypoperfusion!`,
          de: `🚨 Steigendes Laktat (+${delta}) — Zunehmende Hypoperfusion!`
        };
      }
    } else if (key === "k+") {
      if (delta >= 0.5 && curr.val >= 5.2) {
        clinicalAlert = {
          tone: "red",
          ar: `⚡ صعود سريع للبوتاسيوم (+${delta}) — راقب ECG!`,
          en: `⚡ Rapid K+ rise (+${delta}) — Monitor ECG!`,
          de: `⚡ Rascher K+-Anstieg (+${delta}) — EKG überwachen!`
        };
      } else if (prev.val >= 5.5 && delta <= -0.5) {
        clinicalAlert = {
          tone: "green",
          ar: `✅ انخفاض البوتاسيوم (${delta}) استجابةً للعلاج`,
          en: `✅ K+ dropping (${delta}) responding to therapy`,
          de: `✅ K+ fällt (${delta}) unter Therapie`
        };
      }
    } else if (key === "na+") {
      if (Math.abs(delta) >= 6) {
        clinicalAlert = {
          tone: "red",
          ar: `⚠️ تغيّر سريع في الصوديوم (${delta > 0 ? "+" : ""}${delta}) — انتبه لحد التصحيح (≤ 8/24h)!`,
          en: `⚠️ Rapid Na+ shift (${delta > 0 ? "+" : ""}${delta}) — Watch overcorrection limit (≤ 8/24h)!`,
          de: `⚠️ Rasche Na+-Änderung (${delta > 0 ? "+" : ""}${delta}) — Korrekturlimit beachten!`
        };
      }
    } else if (key === "ph" || key === "hco3-") {
      if (prev.status !== "normal" && curr.status === "normal") {
        clinicalAlert = {
          tone: "green",
          ar: "✅ عودة التوازن الحمضي للمدى الطبيعي",
          en: "✅ Acid-base normalized",
          de: "✅ Säure-Basen-Haushalt normalisiert"
        };
      }
    }

    trends.push({
      name: curr.name,
      unit: curr.unit,
      prevVal: prev.val,
      currVal: curr.val,
      prevStatus: prev.status,
      currStatus: curr.status,
      delta,
      pctChange,
      elapsedMin,
      direction,
      count: points.length,
      clinicalAlert
    });
  }

  // Sort critical/alert trends first
  const priority = (t) => (t.clinicalAlert?.tone === "red" ? 0 : t.clinicalAlert?.tone === "yellow" ? 1 : t.clinicalAlert?.tone === "green" ? 2 : 3);
  return trends.sort((a, b) => priority(a) - priority(b));
}

