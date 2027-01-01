// Smart Clinical Intake Engine:
// 1. Offline Bilingual (AR/EN) Medical Free-Text Parser (zero API key, instant, multi-patient)
// 2. Gemini Vision Handwriting OCR & Structured Extractor (Gemini Interactions API v1, model: gemini-helium, store: false)
// 3. Zero-PHI Privacy Scanner + Phone Photo Compression

import { calcScores } from "./scoring.js";
import { STATUS_META } from "./i18n.js";

const GEMINI_KEY_STORAGE = "er_flow_gemini_api_key_local";
const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1/interactions";
const GEMINI_MODEL = "gemini-helium";

// Convert Arabic-Indic digits (٠١٢٣٤٥٦٧٨٩) to Western digits (0123456789)
function normalizeDigits(str) {
  return String(str || "").replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
}

export function getSavedGeminiKey() {
  try { return localStorage.getItem(GEMINI_KEY_STORAGE) || ""; } catch { return ""; }
}

export function saveGeminiKey(key) {
  try {
    const clean = String(key || "").trim();
    if (clean) localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    else localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {}
}

// Compress large phone camera photos cleanly before sending to Vision OCR
export function compressImageFile(file, maxDim = 1600, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx2d = canvas.getContext("2d");
        ctx2d.fillStyle = "#ffffff";
        ctx2d.fillRect(0, 0, width, height);
        ctx2d.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const base64 = dataUrl.split(",")[1];
        resolve({ base64, mimeType: "image/jpeg", previewUrl: dataUrl, width, height });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// Detect potential PHI (Saudi National ID / Iqama / MRN / Phone / explicit Name label)
export function detectPotentialPhi(text) {
  const s = normalizeDigits(text);
  const warnings = [];
  if (/\b[12]\d{9}\b/.test(s)) warnings.push("National ID / Iqama (10 digits)");
  else if (/\b05\d{8}\b/.test(s)) warnings.push("Phone number");
  else if (/\b\d{7,12}\b/.test(s)) warnings.push("Long numeric ID / MRN");
  if (/(?:patient\s*name|mrn|file\s*no|اسم\s*المريض|رقم\s*الهوية|رقم\s*الملف)\s*[:：\-]?\s*\S+/i.test(s)) {
    warnings.push("Name / MRN label");
  }
  return warnings;
}

// ===================== 1. OFFLINE SMART CLINICAL TEXT PARSER =====================
const COMPLAINT_KEYWORDS = [
  { key: "chest_pain", rx: /\b(chest\s*pain|cp|acs|stemi|nstemi|angina|mi)\b|ألم\s*صدر|وجع\s*صدر|ذبحة|جلطة\s*قلب/i },
  { key: "dyspnea", rx: /\b(sob|dyspnea|shortness\s*of\s*breath|asthma|copd|apo|pulmonary\s*edema|wheez|pe)\b|ضيق\s*تنفس|ضيق\s*نفس|كتمة|ربو|وذمة\s*رئ/i },
  { key: "fever_sepsis", rx: /\b(sepsis|septic|urosepsis|fever|febrile|rigors)\b|إنتان|تسمم\s*دم|حمى|سخونة|حرارة\s*مرتفعة/i },
  { key: "abd_pain", rx: /\b(abd(?:ominal)?\s*pain|rlq|ruq|epigastric|appendicitis|cholecystitis|pancreatitis|bowel\s*obstruction)\b|ألم\s*بطن|مغص\s*بطن|زائدة|مرارة|بنكرياس/i },
  { key: "dka_glycemic", rx: /\b(dka|hhs|hypoglyc|hyperglyc|ketones|ketoacidosis)\b|حماض\s*سكري|هبوط\s*سكر|ارتفاع\s*سكر|غيبوبة\s*سكر/i },
  { key: "stroke", rx: /\b(stroke|tia|hemiparesis|aphasia|slurred|facial\s*droop|lvo|cva)\b|جلطة\s*دماغ|سكتة|ثقل\s*لسان|ضعف\s*نصفي/i },
  { key: "seizure", rx: /\b(seizure|epilep|convuls|postictal|status)\b|تشنج|صرع|نوبة\s*تشنج/i },
  { key: "gi_bleed", rx: /\b(gi\s*bleed|ugib|lgib|hematemesis|melena|hematochezia|pr\s*bleed)\b|نزيف\s*هضمي|قيء\s*دم|براز\s*أسود/i },
  { key: "trauma", rx: /\b(trauma|mvc|rta|fall|fracture|laceration|burn|head\s*injury|polytrauma)\b|حادث|إصابة|كسر|سقوط|حرق|جرح/i },
  { key: "anaphylaxis", rx: /\b(anaphylax|angioedema|urticaria|allergic\s*reaction)\b|تحسس|صدمة\s*تحسسية|وذمة\s*وعائية/i },
  { key: "renal_colic", rx: /\b(renal\s*colic|flank\s*pain|stone|nephrolith|uti|pyeloneph)\b|مغص\s*كلوي|حصوة|ألم\s*خاصرة|التهاب\s*مسالك/i },
  { key: "htn_emergency", rx: /\b(hypertensive\s*emerg|htn\s*crisis|malignant\s*htn)\b|أزمة\s*ضغط|ارتفاع\s*ضغط\s*حاد/i },
  { key: "arrhythmia", rx: /\b(palpitat|afib|a-?fib|svt|vtach|bradycardia|arrhythmia)\b|خفقان|رجفان\s*أذيني|تسارع\s*نبض|اضطراب\s*نبض/i },
  { key: "dvt_ali", rx: /\b(dvt|leg\s*swell|calf\s*pain|limb\s*ischemia)\b|جلطة\s*ساق|تورم\s*ساق|تورم\s*رجل/i },
  { key: "headache", rx: /\b(headache|migraine|sah|thunderclap|meningitis)\b|صداع|شقيقة|سحايا/i },
  { key: "syncope", rx: /\b(syncope|faint|dizz|vertigo|presyncope|loc)\b|إغماء|دوخة|دوار/i },
  { key: "back_pain", rx: /\b(back\s*pain|cauda\s*equina|sciatica|lumbar)\b|ألم\s*ظهر|ذيل\s*الفرس/i },
  { key: "toxicology", rx: /\b(overdose|poison|toxic|ingestion|intoxicat)\b|تسمم|جرعة\s*زائدة|ابتلاع/i },
  { key: "obgyn", rx: /\b(ectopic|preeclampsia|eclampsia|pv\s*bleed|pregnant|pregnancy|vaginal\s*bleed)\b|حمل\s*خارج\s*الرحم|تسمم\s*حمل|نزيف\s*مهبلي|حامل/i },
  { key: "peds_resp", rx: /\b(croup|bronchiolitis|stridor)\b|خناق|التهاب\s*قصيبات/i },
  { key: "peds_fever_dehyd", rx: /\b(febrile\s*seizure|peds?\s*fever|gastroenteritis|dehydration)\b|تشنج\s*حراري|جفاف\s*أطفال|نزلة\s*معوية/i },
  { key: "eye_emergency", rx: /\b(red\s*eye|vision\s*loss|glaucoma|corneal|chemical\s*burn\s*eye)\b|عين\s*حمراء|فقدان\s*بصر/i },
  { key: "ams_delirium", rx: /\b(ams|altered\s*mental|delirium|confus|encephalopath|drowsy|coma)\b|تغير\s*وعي|هذيان|تشوش\s*وعي|غيبوبة/i },
  { key: "psych_emergency", rx: /\b(agitat|suicid|self-?harm|psych|overdose\s*intent)\b|هياج|إيذاء\s*نفس|نفسي/i },
  { key: "soft_tissue", rx: /\b(cellulitis|abscess|diabetic\s*foot|necrotizing)\b|التهاب\s*خلوي|خراج|قدم\s*سكري/i }
];

function matchComplaintKey(text) {
  for (const c of COMPLAINT_KEYWORDS) {
    if (c.rx.test(text)) return c.key;
  }
  return "__custom__";
}

function splitIntoPatientBlocks(rawText) {
  const clean = normalizeDigits(rawText).replace(/\r\n/g, "\n").trim();
  if (!clean) return [];

  // First split by explicit divider lines (--- or ===)
  if (/^\s*[-═=]{3,}\s*$/m.test(clean)) {
    return clean.split(/^\s*[-═=]{3,}\s*$/m).map((s) => s.trim()).filter(Boolean);
  }

  // Split by blank lines if each block looks like a separate patient (contains Bed/Resus/Obs/Wait/سرير/غرفة/# or age/sex)
  const paras = clean.split(/\n\s*\n+/).map((s) => s.trim()).filter(Boolean);
  if (paras.length > 1) {
    const looksMulti = paras.filter((p) =>
      /(?:^|\s)(?:resus|bed|obs|wait|room|bay|cubicle|triage|fast\s*track|سرير|غرفة|إنعاش|ملاحظة)\s*#?\s*\d+|\b\d{1,3}\s*(?:yo|y\/o|y|سنة|عام)\b|\b[MF]\s*\/\s*\d{1,3}\b/i.test(p)
    ).length >= 2;
    if (looksMulti) return paras;
  }

  // Split by line-start Bed/Resus/سرير headers when pasted as single-spaced list
  const lines = clean.split("\n");
  const headerRx = /^\s*(?:#?\d+[\).\-]\s*)?(?:resus|bed|obs|wait|room|bay|iso|trauma|سرير|غرفة|إنعاش|ملاحظة)\s*#?\s*[A-Za-z0-9\-]+/i;
  const headerIndices = [];
  lines.forEach((ln, idx) => { if (headerRx.test(ln)) headerIndices.push(idx); });
  if (headerIndices.length >= 2) {
    const blocks = [];
    for (let i = 0; i < headerIndices.length; i++) {
      const start = headerIndices[i];
      const end = i + 1 < headerIndices.length ? headerIndices[i + 1] : lines.length;
      blocks.push(lines.slice(start, end).join("\n").trim());
    }
    return blocks.filter(Boolean);
  }

  return [clean];
}

function parseSinglePatientBlock(block, index) {
  const txt = normalizeDigits(block).trim();
  const now = Date.now();

  // 1. Bed / Label
  let bed = "";
  const bedMatch = txt.match(/(?:resus|bed|obs|wait|room|bay|iso|trauma|cubicle|fast\s*track|سرير|غرفة|إنعاش|ملاحظة)\s*#?\s*[A-Za-z0-9\-]+/i);
  if (bedMatch) {
    bed = bedMatch[0].replace(/\s+/g, " ").trim();
  } else {
    bed = `Bed ${index + 1}`;
  }

  // 2. Sex & Age
  let sex = "M";
  let age = "";
  const mfSlash = txt.match(/\b([MF])\s*[\/\-]\s*(\d{1,3})\b/i);
  const ageSlashMf = txt.match(/\b(\d{1,3})\s*(?:yo|y\/o|yrs?|years?|y)?\s*[\/\-,\s]\s*([MF]|male|female)\b/i);
  const arAgeSex = txt.match(/(ذكر|رجل|أنثى|انثى|امرأة|طفل|طفلة)\s*(?:عمره|عمرها|بعمر)?\s*(\d{1,3})/i);
  const arAgeOnly = txt.match(/(?:عمره|عمرها|العمر|سن)\s*[:：]?\s*(\d{1,3})|(\d{1,3})\s*(?:سنة|عام|سنه)/i);

  if (mfSlash) {
    sex = mfSlash[1].toUpperCase() === "F" ? "F" : "M";
    age = mfSlash[2];
  } else if (ageSlashMf) {
    age = ageSlashMf[1];
    sex = /^f/i.test(ageSlashMf[2]) ? "F" : "M";
  } else if (arAgeSex) {
    sex = /(أنثى|انثى|امرأة|طفلة)/i.test(arAgeSex[1]) ? "F" : "M";
    age = arAgeSex[2];
  } else {
    if (/\b(female|woman|lady|pregnant)\b|أنثى|انثى|امرأة|سيدة|حامل/i.test(txt)) sex = "F";
    if (arAgeOnly) age = arAgeOnly[1] || arAgeOnly[2] || "";
    else {
      const yoMatch = txt.match(/\b(\d{1,3})\s*(?:yo|y\/o|yrs?\s*old|years?\s*old)\b/i);
      if (yoMatch) age = yoMatch[1];
    }
  }

  // 3. Vitals
  const bpMatch = txt.match(/(?:bp|ضغط(?:\s*الدم)?)\s*[:：=]?\s*(\d{2,3})\s*[\/\\]\s*(\d{2,3})/i)
    || txt.match(/\b(\d{2,3})\s*\/\s*(\d{2,3})\s*(?:mmhg)?/i);
  const sbp = bpMatch ? bpMatch[1] : "";
  const dbp = bpMatch ? bpMatch[2] : "";

  const hrMatch = txt.match(/(?:hr|pr|pulse|نبض)\s*[:：=]?\s*(\d{2,3})/i);
  const hr = hrMatch ? hrMatch[1] : "";

  const rrMatch = txt.match(/(?:rr|resp|تنفس)\s*[:：=]?\s*(\d{1,2})/i);
  const rr = rrMatch ? rrMatch[1] : "";

  const spo2Match = txt.match(/(?:spo2|o2\s*sat|sat|أكسجين|اكسجين|تشبع)\s*[:：=]?\s*(\d{2,3})\s*%?/i);
  const spo2 = spo2Match ? spo2Match[1] : "";

  const o2 = /(?:on\s*o2|o2\s*(?:mask|nc|nasal|l\/m|lpm|\d+l)|nrb|على\s*أكسجين|أكسجين\s*إضافي)/i.test(txt) ? "yes" : "no";

  const tempMatch = txt.match(/(?:temp|t)\s*[:：=]?\s*(3[4-9](?:\.\d)?|4[0-2](?:\.\d)?)|(?:حرارة)\s*[:：=]?\s*(3[4-9](?:\.\d)?|4[0-2](?:\.\d)?)/i);
  const temp = tempMatch ? (tempMatch[1] || tempMatch[2] || "") : "";

  const rbsMatch = txt.match(/(?:rbs|bg|glucose|sugar|سكر(?:\s*الدم)?)\s*[:：=]?\s*(\d{2,4})/i);
  const rbs = rbsMatch ? rbsMatch[1] : "";

  let avpu = "A";
  if (/\b(unresponsive|coma|gcs\s*[3-8])\b|غيبوبة|لا\s*يستجيب/i.test(txt)) avpu = "U";
  else if (/\b(avpu\s*[:=]?\s*p|responds\s*to\s*pain)\b/i.test(txt)) avpu = "P";
  else if (/\b(avpu\s*[:=]?\s*v|drowsy|lethargic)\b|نعسان|استجابة\s*للصوت/i.test(txt)) avpu = "V";
  else if (/\b(avpu\s*[:=]?\s*c|confus|delir|disorient|ams)\b|تشوش|تغير\s*وعي|هذيان/i.test(txt)) avpu = "C";

  const vObj = { ts: now, sbp, dbp, hr, rr, spo2, temp, o2, avpu, rbs };
  const hasVitals = !!(sbp || hr || rr || spo2 || temp);
  if (hasVitals) Object.assign(vObj, calcScores(vObj));

  // 4. Complaint & Working Dx
  const complaint = matchComplaintKey(txt);
  const stopAtNextSection = (s) => String(s || "")
    .split(/(?=\s+(?:أعطي|أخذ|اعطي|علاج|مطلوب|طلبات|متابعة|بانتظار|تحاليل|خطة\s*الطوارئ|إذا|لو|في\s*حال|gave|given|meds?|need|plan|pending|orders?|contingency|if\s+|labs?\s*:|k\+\s*\d|hb\s*\d|wbc\s*\d|lactate\s*\d|cr\s*\d|hs-?troponin\s*\d))/i)[0]
    .trim();

  let workingDx = "";
  const dxMatch = txt.match(/(?:working\s*dx|dx|imp(?:ression)?|r\/o|تشخيص(?:\s*مبدئي)?|اشتباه)\s*[:：\-]?\s*([^\n;،]+)/i);
  if (dxMatch) workingDx = stopAtNextSection(dxMatch[1]).replace(/\.$/, "").trim().slice(0, 140);

  let customComplaint = "";
  if (complaint === "__custom__") {
    const coMatch = txt.match(/(?:c\/o|cc|complaint|الشكوى|يشتكي\s*من|جاي\s*ب)\s*[:：\-]?\s*([^\n;،]+)/i);
    customComplaint = stopAtNextSection(coMatch ? coMatch[1] : workingDx || txt.split("\n")[0].slice(0, 80)).slice(0, 140);
  }

  // 5. Given Meds
  const medsFound = [];
  const givenLine = txt.match(/(?:gave|given|meds?|tx|rx|أعطي|أخذ|اعطي|علاج)\s*[:：\-]?\s*([^\n]+)/i);
  if (givenLine) {
    const cleanMeds = stopAtNextSection(givenLine[1]).trim();
    if (cleanMeds) medsFound.push(cleanMeds);
  } else {
    const drugRx = /\b(?:aspirin|asa|gtn|nitro|morphine|paracetamol|acetaminophen|ondansetron|zofran|ceftriaxone|tazocin|piperacillin|salbutamol|ventolin|hydrocortisone|dexamethasone|diclofenac|voltaren|pantoprazole|epinephrine|adrenaline|insulin|heparin|clexane|amiodarone|midazolam|\d+(?:\.\d+)?\s*l\s*(?:ns|lr)|normal\s*saline|ringer)\b(?:\s*\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml|u|l))?/gi;
    const matches = txt.match(drugRx);
    if (matches) medsFound.push([...new Set(matches.map((m) => m.trim()))].join(", "));
  }
  const givenMeds = medsFound.join("; ").slice(0, 600);

  // 6. Pending Tasks / Orders
  const tasks = [];
  const addTask = (str) => {
    const clean = str.trim();
    if (clean.length >= 2 && !tasks.some((x) => x.text.toLowerCase() === clean.toLowerCase())) {
      tasks.push({ id: `t-${now}-${tasks.length}-${Math.floor(Math.random() * 999)}`, text: clean.slice(0, 220), done: false });
    }
  };
  const planLine = txt.match(/(?:need|plan|pending|chase|todo|orders?|مطلوب|طلبات|متابعة|بانتظار)\s*[:：\-]?\s*([^\n]+)/i);
  if (planLine) {
    const cleanPlan = planLine[1]
      .split(/(?=\s+(?:خطة\s*الطوارئ|إذا|لو|في\s*حال|contingency|if\s+))/i)[0]
      .trim();
    cleanPlan.split(/[,،+•;\/]/).forEach((part) => addTask(part));
  }
  // Also auto-detect common pending labs/imaging mentions if no explicit plan line
  if (!tasks.length) {
    const orderHits = txt.match(/\b(?:12-?lead\s*ecg|ecg|ekg|troponin|trop|cbc|vbg|abg|lactate|ct\s*head|ct\s*brain|ctpa|ct\s*kub|ct\s*abd|cxr|x-?ray|u\/s|ultrasound|blood\s*cultures?|urinalysis|beta-?hcg|d-?dimer)\b/gi);
    if (orderHits) [...new Set(orderHits)].slice(0, 6).forEach((o) => addTask(`Follow up / Do ${o}`));
  }

  // 7. Disposition & Consult Team
  let disposition = "workup";
  if (/\b(icu|ccu|intubat|critical\s*care)\b|عناية\s*مركزة/i.test(txt)) disposition = "admit_icu";
  else if (/\b(admit|admission|ward)\b|تنويم/i.test(txt)) disposition = "admit_ward";
  else if (/\b(discharge|d\/c|home|go\s*home)\b|خروج|للبيت/i.test(txt)) disposition = "discharge";
  else if (/\b(consult|refer|referral)\b|استشارة|تحويل/i.test(txt)) disposition = "pending_consult";
  else if (/\b(obs|observation|reassess)\b|ملاحظة/i.test(txt)) disposition = "obs";
  else if (/\b(pending|await|chase|results)\b|بانتظار\s*نتائج/i.test(txt)) disposition = "pending_results";

  let consultTeam = "none";
  if (/\b(icu|ccu)\b|عناية\s*مركزة/i.test(txt)) consultTeam = "icu";
  else if (/\b(cardio|cardiology)\b|قلب/i.test(txt)) consultTeam = "cardio";
  else if (/\b(gs|general\s*surg|surgery)\b|جراحة\s*عامة/i.test(txt)) consultTeam = "gs";
  else if (/\b(im|internal\s*med|medicine)\b|باطنية/i.test(txt)) consultTeam = "im";
  else if (/\b(ortho|orthoped)\b|عظام/i.test(txt)) consultTeam = "ortho";
  else if (/\b(nsg|neurosurg)\b|جراحة\s*أعصاب/i.test(txt)) consultTeam = "nsg";
  else if (/\b(neuro|neurology)\b|أعصاب/i.test(txt)) consultTeam = "neuro";
  else if (/\b(peds|pediatric)\b|أطفال/i.test(txt)) consultTeam = "peds";
  else if (/\b(obgyn|ob\/gyn|gyne)\b|نساء\s*وولادة/i.test(txt)) consultTeam = "obgyn";
  else if (/\b(uro|urology)\b|مسالك/i.test(txt)) consultTeam = "uro";

  // 8. Priority Status
  let status = "yellow";
  const isCritical = (hasVitals && (vObj.news2 >= 7 || vObj.qsofa >= 2 || vObj.hasRedSingle || (vObj.map && vObj.map < 65) || (vObj.shockIndex && vObj.shockIndex >= 1.0)))
    || /\b(resus|red|critical|shock|unstable|code)\b|حرج|إنعاش|أحمر/i.test(txt);
  const isGreen = !isCritical && (disposition === "discharge" || /\b(green|improv|pain-?free|better)\b|متحسن|أخضر/i.test(txt));
  const isGray = !isCritical && !isGreen && /\b(wait|stable|gray)\b|مستقر|منتظر/i.test(txt);
  if (isCritical) status = "red";
  else if (isGreen) status = "green";
  else if (isGray) status = "gray";

  return {
    selected: true,
    bed,
    age,
    sex,
    status,
    complaint,
    customComplaint,
    workingDx,
    disposition,
    consultTeam,
    givenMeds,
    contingency: "",
    intervalMin: STATUS_META[status].defaultMin,
    notes: txt.slice(0, 1500),
    vitals: hasVitals ? vObj : null,
    tasks,
    phiWarnings: detectPotentialPhi(txt)
  };
}

export function parseFreeTextClinical(rawText) {
  const blocks = splitIntoPatientBlocks(rawText);
  return {
    source: "offline_parser",
    rawTranscription: rawText.trim(),
    patients: blocks.map((b, i) => parseSinglePatientBlock(b, i))
  };
}

// ===================== 2. GEMINI VISION OCR & STRUCTURED EXTRACTOR =====================
const GEMINI_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    rawTranscription: {
      type: "string",
      description: "Clean verbatim transcription of the handwritten or typed clinical notes (with any patient names, IDs, MRNs, or phone numbers redacted as [REDACTED])."
    },
    patients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          bed: { type: "string" },
          age: { type: "string" },
          sex: { type: "string", enum: ["M", "F"] },
          status: { type: "string", enum: ["red", "yellow", "green", "gray"] },
          complaint: { type: "string" },
          customComplaint: { type: "string" },
          workingDx: { type: "string" },
          disposition: { type: "string", enum: ["workup", "pending_results", "pending_consult", "obs", "admit_ward", "admit_icu", "discharge"] },
          consultTeam: { type: "string", enum: ["none", "im", "cardio", "gs", "icu", "ortho", "neuro", "nsg", "peds", "obgyn", "uro", "ent", "ophth", "psych"] },
          givenMeds: { type: "string" },
          contingency: { type: "string" },
          notes: { type: "string" },
          vitals: {
            type: "object",
            properties: {
              sbp: { type: "string" },
              dbp: { type: "string" },
              hr: { type: "string" },
              rr: { type: "string" },
              spo2: { type: "string" },
              temp: { type: "string" },
              o2: { type: "string", enum: ["no", "yes"] },
              avpu: { type: "string", enum: ["A", "C", "V", "P", "U"] },
              rbs: { type: "string" }
            }
          },
          tasks: {
            type: "array",
            items: { type: "string" }
          }
        },
        required: ["bed", "sex", "status", "complaint"]
      }
    }
  },
  required: ["rawTranscription", "patients"]
};

export async function extractWithGemini({ apiKey, imageBase64, imageMime, freeText, validGuideKeys }) {
  const key = String(apiKey || "").trim();
  if (!key) throw new Error("MISSING_GEMINI_KEY");
  if (!imageBase64 && !String(freeText || "").trim()) {
    throw new Error("Please attach a handwritten note photo or enter clinical text first.");
  }

  const prompt = [
    "You are an expert Emergency Medicine clinical scribe & handwriting OCR assistant.",
    "Task: Read the provided handwritten paper note image (Arabic, English, or bilingual medical shorthand) and/or free clinical text, transcribe it accurately, and structure EVERY patient found into the JSON schema.",
    "CRITICAL PRIVACY RULE (Zero-PHI): NEVER include patient full names, National IDs, Iqama numbers, MRN/file numbers, or phone numbers anywhere in the JSON. Redact them if present in the image/text.",
    "Use Western digits (0-9) for all numbers (convert Arabic-Indic digits).",
    `For 'complaint', pick the closest matching key from this exact list: ${validGuideKeys.join(", ")}. If none fits, set complaint='__custom__' and put the short complaint in 'customComplaint'.`,
    "Extract vitals into string numbers (sbp, dbp, hr, rr, spo2, temp, rbs), o2 ('yes' if on supplemental oxygen else 'no'), avpu ('A','C','V','P','U'). Leave unknown vitals as empty strings.",
    "Extract pending orders/follow-ups as concise items in 'tasks', and already administered meds/IV fluids in 'givenMeds'.",
    freeText && freeText.trim() ? `\nAdditional clinician text:\n${freeText.trim()}` : ""
  ].filter(Boolean).join("\n");

  const inputBlocks = [];
  if (imageBase64) {
    inputBlocks.push({
      type: "image",
      mime_type: imageMime || "image/jpeg",
      data: imageBase64
    });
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
        schema: GEMINI_RESPONSE_SCHEMA
      }
    })
  });

  if (!res.ok) {
    let errMsg = `Gemini API HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      errMsg = errJson?.error?.message || errMsg;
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
  if (!outputText) throw new Error("Empty response from Gemini API");

  // Clean accidental markdown fences if any
  const cleaned = outputText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(cleaned);
  const now = Date.now();

  const normalizedPatients = (Array.isArray(parsed.patients) ? parsed.patients : []).map((raw, idx) => {
    const vRaw = raw.vitals || {};
    const vObj = {
      ts: now,
      sbp: normalizeDigits(vRaw.sbp || ""),
      dbp: normalizeDigits(vRaw.dbp || ""),
      hr: normalizeDigits(vRaw.hr || ""),
      rr: normalizeDigits(vRaw.rr || ""),
      spo2: normalizeDigits(vRaw.spo2 || ""),
      temp: normalizeDigits(vRaw.temp || ""),
      o2: vRaw.o2 === "yes" ? "yes" : "no",
      avpu: ["A", "C", "V", "P", "U"].includes(vRaw.avpu) ? vRaw.avpu : "A",
      rbs: normalizeDigits(vRaw.rbs || "")
    };
    const hasVitals = !!(vObj.sbp || vObj.hr || vObj.rr || vObj.spo2 || vObj.temp);
    if (hasVitals) Object.assign(vObj, calcScores(vObj));

    let status = ["red", "yellow", "green", "gray"].includes(raw.status) ? raw.status : "yellow";
    if (hasVitals && (vObj.news2 >= 7 || vObj.qsofa >= 2 || (vObj.map && vObj.map < 65) || (vObj.shockIndex && vObj.shockIndex >= 1.0))) {
      status = "red";
    }

    const complaint = validGuideKeys.includes(raw.complaint) ? raw.complaint : "__custom__";
    const notesStr = String(raw.notes || "").slice(0, 1500);

    return {
      selected: true,
      bed: String(raw.bed || `Bed ${idx + 1}`).slice(0, 60),
      age: normalizeDigits(raw.age || "").slice(0, 12),
      sex: raw.sex === "F" ? "F" : "M",
      status,
      complaint,
      customComplaint: complaint === "__custom__" ? String(raw.customComplaint || raw.workingDx || "Custom").slice(0, 160) : "",
      workingDx: String(raw.workingDx || "").slice(0, 160),
      disposition: String(raw.disposition || "workup"),
      consultTeam: String(raw.consultTeam || "none"),
      givenMeds: String(raw.givenMeds || "").slice(0, 600),
      contingency: String(raw.contingency || "").slice(0, 600),
      intervalMin: STATUS_META[status].defaultMin,
      notes: notesStr,
      vitals: hasVitals ? vObj : null,
      tasks: (Array.isArray(raw.tasks) ? raw.tasks : [])
        .map((tk, ti) => ({ id: `t-${now}-${idx}-${ti}`, text: String(tk || "").trim().slice(0, 220), done: false }))
        .filter((tk) => tk.text),
      phiWarnings: detectPotentialPhi(`${raw.bed || ""} ${notesStr} ${raw.workingDx || ""}`)
    };
  });

  return {
    source: "gemini_ai",
    rawTranscription: String(parsed.rawTranscription || ""),
    patients: normalizedPatients
  };
}

// Single-Patient Chart / File Photo OCR Extractor (for the compact bar at the top of a patient's file)
const SINGLE_PATIENT_FILE_SCHEMA = {
  type: "object",
  properties: {
    bed: { type: "string", description: "Bed/room label if visible (e.g. Resus 1, Bed 4)." },
    age: { type: "string", description: "Age in years (digits only, empty if unknown)." },
    sex: { type: "string", enum: ["M", "F", ""] },
    status: { type: "string", enum: ["red", "yellow", "green", "gray", ""] },
    complaint: { type: "string", description: "Closest matching key from validGuideKeys or '__custom__' or ''." },
    customComplaint: { type: "string" },
    workingDx: { type: "string" },
    disposition: { type: "string", enum: ["workup", "pending_results", "pending_consult", "obs", "admit_ward", "admit_icu", "discharge", ""] },
    consultTeam: { type: "string", enum: ["none", "im", "cardio", "gs", "icu", "ortho", "neuro", "nsg", "peds", "obgyn", "uro", "ent", "ophth", "psych", ""] },
    givenMeds: { type: "string", description: "IV fluids / medications already given." },
    contingency: { type: "string", description: "If-then watch-out plan if noted." },
    notes: { type: "string", description: "Concise de-identified clinical summary: PMH, allergies, HPI, key exam findings." },
    vitals: {
      type: "object",
      properties: {
        sbp: { type: "string" },
        dbp: { type: "string" },
        hr: { type: "string" },
        rr: { type: "string" },
        spo2: { type: "string" },
        temp: { type: "string" },
        o2: { type: "string", enum: ["no", "yes", ""] },
        avpu: { type: "string", enum: ["A", "C", "V", "P", "U", ""] },
        rbs: { type: "string" }
      }
    },
    tasks: {
      type: "array",
      items: { type: "string" },
      description: "Pending orders, labs, imaging, consults, or follow-up actions."
    },
    labs: {
      type: "array",
      description: "Any laboratory test results visible on this patient chart.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          value: { type: "string" },
          unit: { type: "string" },
          refRange: { type: "string" },
          flag: { type: "string", enum: ["normal", "high", "low", "crit_high", "crit_low"] }
        },
        required: ["name", "value"]
      }
    }
  }
};

export async function extractSinglePatientFileWithGemini({ apiKey, imageBase64, imageMime, freeText, validGuideKeys }) {
  const key = String(apiKey || getSavedGeminiKey() || "").trim();
  if (!key) throw new Error("MISSING_GEMINI_KEY");
  const hasText = !!String(freeText || "").trim();
  if (!imageBase64 && !hasText) throw new Error("No chart image or clinical text provided.");

  const prompt = [
    "You are an expert Emergency Medicine clinical chart OCR & text-structuring assistant.",
    "Read the provided patient chart photo and/or unstructured clinical note (Arabic, English, German, or mixed medical shorthand) for ONE patient and sort every clinical detail into the exact fields of the JSON schema.",
    "CRITICAL PRIVACY RULE (Zero-PHI): IGNORE and NEVER output patient full name, National ID, Iqama, MRN/file number, DOB, or phone number.",
    "Use Western digits (0-9) for all numbers.",
    `For 'complaint', pick the closest key from: ${validGuideKeys.join(", ")}. If none fits and a chief complaint is visible, set complaint='__custom__' and fill 'customComplaint'. Leave fields empty strings if not mentioned.`,
    "If vitals are present, populate vitals (sbp, dbp, hr, rr, spo2, temp, rbs, o2, avpu).",
    "Extract already-given IV fluids/meds into 'givenMeds', pending orders/consults into 'tasks', if-then watch-outs into 'contingency', lab results into 'labs', and concise PMH/HPI/Exam context into 'notes'.",
    hasText ? `\nClinician free text for this patient:\n${String(freeText).trim()}` : ""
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
        schema: SINGLE_PATIENT_FILE_SCHEMA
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
  if (!outputText) throw new Error("Empty response from Gemini API");

  const cleaned = outputText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const raw = JSON.parse(cleaned);
  const now = Date.now();

  const vRaw = raw.vitals || {};
  const vObj = {
    ts: now,
    sbp: normalizeDigits(vRaw.sbp || ""),
    dbp: normalizeDigits(vRaw.dbp || ""),
    hr: normalizeDigits(vRaw.hr || ""),
    rr: normalizeDigits(vRaw.rr || ""),
    spo2: normalizeDigits(vRaw.spo2 || ""),
    temp: normalizeDigits(vRaw.temp || ""),
    o2: vRaw.o2 === "yes" ? "yes" : "no",
    avpu: ["A", "C", "V", "P", "U"].includes(vRaw.avpu) ? vRaw.avpu : "A",
    rbs: normalizeDigits(vRaw.rbs || "")
  };
  const hasVitals = !!(vObj.sbp || vObj.hr || vObj.rr || vObj.spo2 || vObj.temp || vObj.rbs);
  if (hasVitals) Object.assign(vObj, calcScores(vObj));

  const validComplaint = raw.complaint && (validGuideKeys.includes(raw.complaint) || raw.complaint === "__custom__")
    ? raw.complaint
    : "";

  return {
    bed: String(raw.bed || "").trim().slice(0, 60),
    age: normalizeDigits(raw.age || "").trim().slice(0, 12),
    sex: raw.sex === "F" ? "F" : (raw.sex === "M" ? "M" : ""),
    status: ["red", "yellow", "green", "gray"].includes(raw.status) ? raw.status : "",
    complaint: validComplaint,
    customComplaint: String(raw.customComplaint || "").trim().slice(0, 200),
    workingDx: String(raw.workingDx || "").trim().slice(0, 200),
    disposition: String(raw.disposition || "").trim().slice(0, 40),
    consultTeam: String(raw.consultTeam || "").trim().slice(0, 40),
    givenMeds: String(raw.givenMeds || "").trim().slice(0, 800),
    contingency: String(raw.contingency || "").trim().slice(0, 800),
    notes: String(raw.notes || "").trim().slice(0, 2500),
    vitals: hasVitals ? vObj : null,
    tasks: (Array.isArray(raw.tasks) ? raw.tasks : [])
      .map((tk) => String(tk || "").trim().slice(0, 260))
      .filter(Boolean)
      .slice(0, 25),
    labs: (Array.isArray(raw.labs) ? raw.labs : []).slice(0, 40)
  };
}

// Offline instant single-patient text auto-sorter (Arabic / English / German)
// Non-destructive: only populates fields actually detected in the pasted/typed text so existing patient file fields are never clobbered.
export function parseSinglePatientTextOffline(rawText) {
  const txt = normalizeDigits(rawText).replace(/\r\n/g, "\n").trim();
  if (!txt) return null;

  const base = parseSinglePatientBlock(txt, 0);

  // Detect whether each field was genuinely present in the text (avoid default fallbacks overwriting open patient file)
  const hasExplicitBed = /(?:resus|bed|obs|wait|room|bay|iso|trauma|cubicle|fast\s*track|سرير|غرفة|إنعاش|ملاحظة)\s*#?\s*[A-Za-z0-9\-]+/i.test(txt);
  const hasExplicitSex = /\b([MF])\s*[\/\-]\s*\d{1,3}\b|\b\d{1,3}\s*(?:yo|y\/o|yrs?|years?|y)?\s*[\/\-,\s]\s*([MF]|male|female)\b|\b(male|female|man|woman|lady|pregnant|männlich|weiblich)\b|ذكر|رجل|أنثى|انثى|امرأة|سيدة|حامل|طفل|طفلة/i.test(txt);
  const hasExplicitStatus = /\b(resus|red|critical|shock|unstable|code|green|improv|pain-?free|better|wait|stable|gray|kritisch)\b|حرج|إنعاش|أحمر|متحسن|أخضر|مستقر|منتظر/i.test(txt)
    || (base.vitals && (base.vitals.news2 >= 7 || base.vitals.qsofa >= 2 || base.vitals.hasRedSingle || (base.vitals.map && base.vitals.map < 65) || (base.vitals.shockIndex && base.vitals.shockIndex >= 1.0)));
  const hasExplicitDispo = /\b(icu|ccu|intubat|critical\s*care|admit|admission|ward|discharge|d\/c|home|go\s*home|consult|refer|referral|obs|observation|reassess|pending|await|chase|results)\b|عناية\s*مركزة|تنويم|خروج|للبيت|استشارة|تحويل|ملاحظة|بانتظار\s*نتائج/i.test(txt);
  const hasExplicitCustomComplaint = /(?:c\/o|cc|complaint|الشكوى|يشتكي\s*من|جاي\s*ب)\s*[:：\-]?\s*([^\n.;،]+)/i.test(txt);

  // Extract Contingency ("إذا ... / لو ... / If ... / Contingency: ...")
  let contingency = "";
  const contExplicit = txt.match(/(?:contingency|if-?then|خطة\s*الطوارئ|تنبيه\s*متابعة|انتبه)\s*[:：\-]?\s*([^\n]+)/i);
  if (contExplicit) {
    contingency = contExplicit[1].trim().slice(0, 400);
  } else {
    const condMatch = txt.match(/(?:إذا|لو|في\s*حال|\bif\b|\bbei\b)\s+([^\n.;،]{8,220})/i);
    if (condMatch) contingency = condMatch[0].trim().slice(0, 400);
  }

  return {
    bed: hasExplicitBed ? base.bed : "",
    age: base.age || "",
    sex: hasExplicitSex ? base.sex : "",
    status: hasExplicitStatus ? base.status : "",
    complaint: base.complaint !== "__custom__" ? base.complaint : (hasExplicitCustomComplaint ? "__custom__" : ""),
    customComplaint: base.complaint === "__custom__" && hasExplicitCustomComplaint ? base.customComplaint : "",
    workingDx: base.workingDx || "",
    disposition: hasExplicitDispo ? base.disposition : "",
    consultTeam: base.consultTeam && base.consultTeam !== "none" ? base.consultTeam : "",
    givenMeds: base.givenMeds || "",
    contingency,
    notes: txt.slice(0, 2000),
    vitals: base.vitals || null,
    tasks: (base.tasks || []).map((tk) => tk.text).filter(Boolean).slice(0, 25),
    labs: []
  };
}


