// Main ER-Flow Command v3 Application Controller
import { I18N, DISPOSITIONS, CONSULT_TEAMS, CONTINGENCY_PRESETS, STATUS_META } from "./i18n.js";
import { BUILTIN_GUIDES } from "./guides.js";
import { calcScores, getLatestVitals, getRemainingMinutes, getLosMinutes, formatDuration, computeShiftAnalytics } from "./scoring.js";
import { localDB } from "./db.js";
import {
  OWNER_ADMIN_EMAIL,
  SUPPORT_CONTACT,
  DEFAULT_SUBSCRIPTION_DAYS,
  MS_PER_DAY,
  normalizeEmail,
  isValidEmailAddress,
  isAdminUser,
  computeDurationDays,
  initFirebase,
  isFirebaseReady,
  getCurrentUser,
  isEmbeddedPreview,
  getStandaloneBrowserUrl,
  signInWithGoogle,
  signOutUser,
  observeAuth,
  checkUserAccess,
  ensureDefaultCoAdmins,
  observeAllowedUsers,
  adminSaveAllowedUser,
  adminRenewAllowedUser,
  adminSetAllowedUserActive,
  adminDeleteAllowedUser,
  mergeLocalToCloud,
  cloudSavePatient,
  cloudUpsertPatients,
  cloudDeletePatient,
  cloudSaveArchive,
  cloudDeleteArchive,
  cloudSaveTemplate,
  cloudDeleteTemplate,
  cloudSaveSettings
} from "./firebase-sync.js";
import { createCalculatorsController } from "./calculators.js";
import { buildPatientHandover, buildShiftReport, exportPatientsCsv, printClinicalReport, printFormattedShiftSheet } from "./handover.js";
import { createCodeBlueController, playClinicalBeep } from "./code-blue.js";
import {
  encodeShiftTransferCodeAsync,
  decodeShiftTransferCodeAsync,
  buildShiftTransferUrlAsync,
  buildCameraFriendlyQrBatches
} from "./qr-handoff.js";
import { ORDER_BUNDLES, QUICK_MED_CHIPS } from "./bundles.js";
import { createSmartIntakeController } from "./smart-intake-ui.js";
import {
  compressImageFile,
  getSavedGeminiKey,
  saveGeminiKey,
  extractSinglePatientFileWithGemini,
  parseSinglePatientTextOffline
} from "./smart-intake.js";
import { createLabsController } from "./labs-ui.js";
import { getAbnormalLabsFromPatient, formatLabFlagArrow, evaluateLabStatus, extractKnownLabsFromProse } from "./labs.js";
import { GOLDEN_MILESTONES, getPatientGoldenMilestones, evaluateMilestone, renderGoldenCardChips } from "./golden-time.js";
import { getDischargeTemplate, buildDischargePlainText, printDischargeSheet } from "./discharge.js";
import { runClinicalSafetyCheck } from "./safety-check.js";
import { generateQrSvg, generateQrCanvasDataUrl } from "./qrcode-gen.js";

// ===================== STATE =====================
const ACTIVE_UID_KEY = "er_flow_active_uid_v5";
const LANG_EXPLICIT_KEY = "er_flow_lang_explicit_v58";

let lang = "en";
let uiMode = "simple"; // "simple" | "pro"
let theme = "light";   // "light" | "dark"
let viewType = "cards"; // "cards" | "table" (Pro mode)
let soundAlertsEnabled = false;
const alertedOverdueIds = new Set();

let patients = [];
let shiftArchives = [];
let customTemplates = {}; // keyed map: { [key]: { key, name: {ar, en}, redFlags, history, exam, ddx, orders, updatedAt } }
let currentFilter = "all";
let selectedPatientId = null;
let handoverMode = "verbal";
let handoverLang = "mix";
let shiftReportMode = "verbal";
let shiftReportLang = "mix";
let activeReportPatients = null; // null = live patients, array = archive preview
let activeReportTitle = "";
let syncState = "local"; // local | connected | syncing | offline | error
let cloudUser = null;
let isCurrentUserAdmin = false;
let currentUserExpiresAt = 0;
let authResolved = false;
let splashMinElapsed = false;
let splashDismissed = false;
let lastDeniedEmail = "";
let pendingHandoffParam = null;
let adminAllowedUsers = [];
let unsubAdminUsers = null;
let optionalAddExpanded = false;
let toastTimer = null;

function t(key) {
  return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || I18N.ar[key] || key;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function escapeAttr(s) {
  return String(s ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/"/g, "&quot;").replace(/\r/g, "").replace(/\n/g, "\\n");
}

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function copyText(txt, okMsg = "Copied") {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => showToast(okMsg)).catch(() => fallbackCopy(txt, okMsg));
  } else {
    fallbackCopy(txt, okMsg);
  }
}

function fallbackCopy(txt, okMsg) {
  const ta = document.createElement("textarea");
  ta.value = txt;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
  showToast(okMsg);
}

function normalizeTemplateObj(raw) {
  return {
    isCustom: true,
    key: raw.key,
    name: { ar: raw.nameAr || raw.name?.ar || raw.nameEn || raw.key, en: raw.nameEn || raw.name?.en || raw.nameAr || raw.key },
    redFlags: { ar: raw.redFlags?.ar || raw.redFlags || [], en: raw.redFlags?.en || raw.redFlags || [] },
    history: { ar: raw.history?.ar || raw.history || [], en: raw.history?.en || raw.history || [] },
    exam: { ar: raw.exam?.ar || raw.exam || [], en: raw.exam?.en || raw.exam || [] },
    ddx: Array.isArray(raw.ddx) ? raw.ddx : [],
    orders: { ar: raw.orders?.ar || raw.orders || [], en: raw.orders?.en || raw.orders || [] },
    updatedAt: raw.updatedAt || Date.now()
  };
}

function templateToStorage(g) {
  return {
    key: g.key,
    nameAr: g.name.ar,
    nameEn: g.name.en,
    redFlags: g.redFlags.ar || [],
    history: g.history.ar || [],
    exam: g.exam.ar || [],
    ddx: g.ddx || [],
    orders: g.orders.ar || [],
    updatedAt: g.updatedAt || Date.now()
  };
}

const DE_GUIDE_NAMES = {
  chest_pain: "Brustschmerz / V. a. ACS",
  dyspnea: "Dyspnoe / Asthma / COPD / Lungenödem",
  abd_pain: "Akutes Abdomen / Bauchschmerz",
  fever_sepsis: "Fieber / V. a. Sepsis",
  headache: "Akuter Kopfschmerz",
  stroke: "Schlaganfall / V. a. Apoplex / TIA",
  seizure: "Krampfanfall / Status epilepticus",
  gi_bleed: "GI-Blutung (Oben / Unten)",
  dka_glycemic: "DKA / HHS / Hypoglykämie",
  trauma: "Trauma / Polytrauma / Fraktur",
  anaphylaxis: "Anaphylaxie / Allergische Reaktion",
  renal_colic: "Nierenkolik / Harnwegsinfekt",
  htn_emergency: "Hypertensiver Notfall",
  arrhythmia: "Herzrhythmusstörung / VHF / SVT",
  dvt_ali: "TVT / Akute Extremitätenischämie",
  syncope: "Synkope / Schwindel / Kollaps",
  back_pain: "Akuter Rückenschmerz / Cauda-Syndrom",
  toxicology: "Intoxikation / Überdosierung",
  obgyn: "Gynäkologischer Notfall / EUG / Präeklampsie",
  peds_resp: "Pädiatrische Atemnot / Pseudokrupp",
  peds_fever_dehyd: "Kindliches Fieber / Exsikkose / Fieberkrampf",
  eye_emergency: "Augennotfall / Sehverlust / Glaukom",
  ams_delirium: "Vigilanzminderung / Delir",
  psych_emergency: "Psychiatrischer Notfall / Agitation",
  soft_tissue: "Weichteilinfektion / Abszess / Diabetischer Fuß"
};

function getAllGuides() {
  return { ...BUILTIN_GUIDES, ...customTemplates };
}

function getGuideLabel(p) {
  if (p.complaint === "__custom__") {
    if (p.customComplaint) return p.customComplaint;
    return lang === "de" ? "Eigener Fall" : (lang === "ar" ? "حالة مخصصة" : "Custom Condition");
  }
  const g = getAllGuides()[p.complaint];
  if (!g) return p.customComplaint || p.complaint || "-";
  if (lang === "de" && DE_GUIDE_NAMES[p.complaint] && !g.isCustom) return DE_GUIDE_NAMES[p.complaint];
  return (g.name && (g.name[lang] || (lang === "de" ? g.name.en : g.name.ar) || g.name.en || g.name.ar)) || p.complaint;
}

function getGuideLabelByLang(p, targetLang) {
  if (p.complaint === "__custom__") {
    if (p.customComplaint) return p.customComplaint;
    return targetLang === "de" ? "Eigener Fall" : (targetLang === "en" ? "Custom Condition" : "حالة مخصصة");
  }
  const g = getAllGuides()[p.complaint];
  if (!g) return p.customComplaint || p.complaint || "-";
  if (targetLang === "de" && DE_GUIDE_NAMES[p.complaint] && !g.isCustom) return DE_GUIDE_NAMES[p.complaint];
  if (targetLang === "en" || targetLang === "de") return g.name.en || g.name.ar;
  return g.name.ar || g.name.en;
}

function getAlertText(a) {
  if (typeof a === "string") return a;
  return a[lang] || (lang === "de" ? a.en : a.ar) || a.text || a.en || a.ar || "";
}

// ===================== DEMO DATA =====================
function getDemoPatients() {
  const now = Date.now();
  const v1a = { ts: now - 42 * 60000, sbp: 88, dbp: 54, hr: 122, rr: 26, spo2: 90, temp: 38.9, o2: "yes", avpu: "C", rbs: "165" };
  Object.assign(v1a, calcScores(v1a));

  const v2a = { ts: now - 65 * 60000, sbp: 158, dbp: 94, hr: 108, rr: 22, spo2: 95, temp: 36.8, o2: "no", avpu: "A", rbs: "190" };
  Object.assign(v2a, calcScores(v2a));
  const v2b = { ts: now - 14 * 60000, sbp: 132, dbp: 82, hr: 84, rr: 17, spo2: 98, temp: 36.9, o2: "no", avpu: "A", rbs: "" };
  Object.assign(v2b, calcScores(v2b));

  const v3a = { ts: now - 38 * 60000, sbp: 118, dbp: 76, hr: 102, rr: 20, spo2: 97, temp: 38.2, o2: "no", avpu: "A", rbs: "" };
  Object.assign(v3a, calcScores(v3a));

  const v4a = { ts: now - 25 * 60000, sbp: 124, dbp: 78, hr: 78, rr: 16, spo2: 99, temp: 36.7, o2: "no", avpu: "A", rbs: "" };
  Object.assign(v4a, calcScores(v4a));

  return [
    {
      id: `demo-${now}-1`, bed: "Resus 1", age: "68", sex: "M", status: "red",
      complaint: "fever_sepsis", customComplaint: "", workingDx: "Urosepsis / Septic Shock", disposition: "admit_icu",
      consultTeam: "icu", givenMeds: "1L NS bolus, IV Piperacillin-Tazobactam 4.5g",
      contingency: "إذا استمر الضغط أقل من 90 أو MAP < 65 بعد اللتر الثاني: ابدأ Noradrenaline وبلّغ الـ ICU فوراً",
      intervalMin: 15, createdAt: now - 45 * 60000, updatedAt: now - 42 * 60000,
      notes: "DM, HTN. Fever x2d with new confusion & hypotension.",
      vitalsHistory: [v1a],
      checkedItems: ["qSOFA ≥ 2 أو هبوط ضغط (SBP < 90 / MAP < 65)"],
      tasks: [
        { id: "t1", text: "2x Blood Cultures + Lactate sent", done: true },
        { id: "t2", text: "Reassess BP/MAP after 2nd 500mL NS bolus", done: false },
        { id: "t3", text: "Follow up VBG Lactate & ICU bed", done: false }
      ]
    },
    {
      id: `demo-${now}-2`, bed: "Bed 4", age: "54", sex: "M", status: "yellow",
      complaint: "chest_pain", customComplaint: "", workingDx: "R/O NSTEMI", disposition: "pending_results",
      consultTeam: "cardio", givenMeds: "Aspirin 300mg PO, SL GTN x1",
      contingency: "If 2nd Troponin negative & pain-free: discharge with Cardiology f/u",
      intervalMin: 30, createdAt: now - 70 * 60000, updatedAt: now - 14 * 60000,
      notes: "Smoker, HTN. Central chest heaviness settled after GTN. ECG: no ST elevation.",
      vitalsHistory: [v2a, v2b],
      checkedItems: [],
      tasks: [
        { id: "t4", text: "12-Lead ECG done (NSR, no acute ST change)", done: true },
        { id: "t5", text: "Chase 2nd hs-Troponin at 2h", done: false }
      ]
    },
    {
      id: `demo-${now}-3`, bed: "Obs 2", age: "29", sex: "F", status: "green",
      complaint: "abd_pain", customComplaint: "", workingDx: "R/O Appendicitis vs Ovarian Cyst", disposition: "pending_results",
      consultTeam: "gs", givenMeds: "IV Paracetamol 1g, 1L NS, Ondansetron 4mg",
      contingency: "If U/S positive for appendicitis: keep NPO & refer General Surgery",
      intervalMin: 60, createdAt: now - 80 * 60000, updatedAt: now - 38 * 60000,
      notes: "RLQ pain improved after analgesia. Urine Beta-hCG negative.",
      vitalsHistory: [v3a],
      checkedItems: [],
      tasks: [
        { id: "t6", text: "Urine Beta-hCG (Negative)", done: true },
        { id: "t7", text: "Review Pelvic/Abd Ultrasound report", done: false }
      ]
    },
    {
      id: `demo-${now}-4`, bed: "Wait 3", age: "36", sex: "M", status: "gray",
      complaint: "renal_colic", customComplaint: "", workingDx: "Left Ureteric Colic", disposition: "discharge",
      consultTeam: "none", givenMeds: "IM Diclofenac 75mg",
      contingency: "If pain recurs or fever develops: CT KUB & Urology review",
      intervalMin: 90, createdAt: now - 30 * 60000, updatedAt: now - 25 * 60000,
      notes: "Pain-free after NSAID. Afebrile, stable vitals.",
      vitalsHistory: [v4a],
      checkedItems: [],
      tasks: [{ id: "t8", text: "Check Urinalysis & Creatinine before discharge", done: false }]
    }
  ];
}

// ===================== SYNC & PERSISTENCE =====================
function updateSyncBadge(state, customText) {
  syncState = state;
  const b = document.getElementById("syncBadge");
  if (!b) return;
  b.className = "sync-badge " + (state === "local" ? "" : state);
  const labelMap = {
    local: t("syncLocal"),
    connected: t("syncConnected"),
    syncing: t("syncSyncing"),
    offline: t("syncOffline"),
    error: t("syncError")
  };
  document.getElementById("syncText").textContent = customText || labelMap[state] || t("syncLocal");
}

async function savePrefs(syncRemote = true) {
  const prefs = { uiMode, lang, theme, viewType, updatedAt: Date.now() };
  await localDB.saveSettings(prefs);
  if (syncRemote && cloudUser) {
    cloudSaveSettings(prefs).catch(() => updateSyncBadge("error"));
  }
}

async function persistPatientChange(p) {
  p.updatedAt = Date.now();
  await localDB.savePatient(p);
  if (cloudUser) {
    updateSyncBadge("syncing");
    cloudSavePatient(p)
      .then(() => updateSyncBadge(navigator.onLine ? "connected" : "offline"))
      .catch(() => updateSyncBadge("error"));
  }
}

async function persistPatientDelete(id) {
  await localDB.deletePatient(id);
  await localDB.deleteLabAttachmentsForPatient(id);
  if (cloudUser) {
    updateSyncBadge("syncing");
    cloudDeletePatient(id)
      .then(() => updateSyncBadge(navigator.onLine ? "connected" : "offline"))
      .catch(() => updateSyncBadge("error"));
  }
}

// ===================== UI MODE (SIMPLE vs PRO) & THEME =====================
function applyUiMode(mode, persist = true) {
  uiMode = mode === "pro" ? "pro" : "simple";
  document.body.classList.toggle("mode-pro", uiMode === "pro");
  document.body.classList.toggle("mode-simple", uiMode === "simple");

  document.getElementById("btnModeSimple")?.classList.toggle("active", uiMode === "simple");
  document.getElementById("btnModePro")?.classList.toggle("active", uiMode === "pro");

  // Update title brevity for Simple vs Pro
  const titleEl = document.getElementById("brandTitle");
  if (titleEl) titleEl.textContent = uiMode === "pro" ? t("appTitleFull") : t("appTitle");

  // In Simple mode, force cards layout
  updateAddOptionalVisibility();
  renderBoard();

  if (persist) {
    savePrefs(true);
    showToast(uiMode === "pro"
      ? (lang === "ar" ? "🎛️ تم التبديل للواجهة الاحترافية" : "🎛️ Switched to Professional Mode")
      : (lang === "ar" ? "⚡ تم التبديل للواجهة البسيطة السريعة" : "⚡ Switched to Simple Fast Mode"));
  }
}

function setViewType(vt) {
  viewType = vt === "table" ? "table" : "cards";
  document.getElementById("viewCardsBtn")?.classList.toggle("active", viewType === "cards");
  document.getElementById("viewTableBtn")?.classList.toggle("active", viewType === "table");
  savePrefs(true);
  renderBoard();
}

function applyTheme(th, persist = true) {
  theme = th === "dark" ? "dark" : "light";
  const isDark = theme === "dark";
  document.body.classList.toggle("dark", isDark);
  const icon = isDark ? "☀️" : "🌙";
  const btn = document.getElementById("darkBtn");
  if (btn) btn.textContent = icon;
  const gateBtn = document.getElementById("gateDarkBtn");
  if (gateBtn) gateBtn.textContent = icon;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", isDark ? "#111827" : "#ffffff");

  const cap = window.Capacitor;
  if (cap?.isNativePlatform?.()) {
    const platform = cap?.getPlatform?.() || "";
    if (platform === "android") {
      const sysBars = cap?.Plugins?.SystemBars;
      if (sysBars?.setTheme) {
        sysBars.setTheme({ isDark }).catch(() => {});
      } else if (typeof cap?.nativePromise === "function") {
        cap.nativePromise("SystemBars", "setTheme", { isDark }).catch(() => {});
      }
    } else {
      const sb = cap?.Plugins?.StatusBar;
      if (sb) {
        // Capacitor StatusBar: DARK = white text on dark bg; LIGHT = black text on light bg
        sb.setStyle?.({ style: isDark ? "DARK" : "LIGHT" }).catch(() => {});
      }
    }
  }
  if (persist) savePrefs(true);
}

function toggleDark() {
  applyTheme(theme === "dark" ? "light" : "dark", true);
}

function toggleSimpleMenu(ev) {
  ev?.stopPropagation();
  document.getElementById("simpleToolsMenu")?.classList.toggle("open");
}

function closeSimpleMenu() {
  document.getElementById("simpleToolsMenu")?.classList.remove("open");
}

function updateAddOptionalVisibility() {
  const sec = document.getElementById("addOptionalSection");
  const btn = document.getElementById("toggleOptionalBtn");
  if (!sec || !btn) return;
  if (uiMode === "pro" || optionalAddExpanded) {
    sec.style.display = "block";
    btn.textContent = t("hideOptionalIntake");
  } else {
    sec.style.display = "none";
    btn.textContent = t("toggleOptionalIntake");
  }
}

function toggleOptionalAddFields() {
  optionalAddExpanded = !optionalAddExpanded;
  updateAddOptionalVisibility();
}

// ===================== LANGUAGE ENGINE (EN / AR / DE) =====================
function toggleLanguage() {
  const order = ["en", "ar", "de"];
  const next = order[(order.indexOf(lang) + 1) % order.length];
  setLanguage(next, true);
}

function setLanguage(newLang, persist = true) {
  lang = ["en", "ar", "de"].includes(newLang) ? newLang : "en";
  if (persist) {
    try { localStorage.setItem(LANG_EXPLICIT_KEY, lang); } catch {}
  }
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";

  const langSel = document.getElementById("langSelect");
  if (langSel) langSel.value = lang;
  const gateLangSel = document.getElementById("gateLangSelect");
  if (gateLangSel) gateLangSel.value = lang;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const val = (I18N[lang] && I18N[lang][key]) || I18N.en[key] || I18N.ar[key];
    if (val) el.textContent = val;
  });
  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const key = el.getAttribute("data-i18n-html");
    const val = (I18N[lang] && I18N[lang][key]) || I18N.en[key] || I18N.ar[key];
    if (val) el.innerHTML = val;
  });

  const titleEl = document.getElementById("brandTitle");
  if (titleEl) titleEl.textContent = uiMode === "pro" ? t("appTitleFull") : t("appTitle");
  document.title = t("appTitleFull");

  document.getElementById("searchInput").placeholder = t("searchPlaceholder");
  document.getElementById("fCustomComplaint").placeholder = t("customPlaceholder");
  document.getElementById("dCustomComplaint").placeholder = t("customPlaceholder");
  document.getElementById("fWorkingDx").placeholder = t("workingDxPlaceholder");
  document.getElementById("dWorkingDx").placeholder = t("workingDxPlaceholder");
  document.getElementById("fNotes").placeholder = t("notesPlaceholder");
  document.getElementById("newTaskInput").placeholder = t("newTaskPlaceholder");
  document.getElementById("hGivenMeds").placeholder = t("givenMedsPlaceholder");
  document.getElementById("hContingency").placeholder = t("contingencyPlaceholder");
  document.getElementById("archiveTitleInput").placeholder = t("archiveTitlePlaceholder");
  const gateInp = document.getElementById("gateEmailHint");
  if (gateInp) gateInp.placeholder = t("gateEmailPlaceholder");
  const adminLblInp = document.getElementById("adminLabelInput");
  if (adminLblInp) adminLblInp.placeholder = t("adminNamePlaceholder");

  document.getElementById("btnModeSimple").title = t("modeSimpleTip");
  document.getElementById("btnModePro").title = t("modeProTip");

  populateDynamicSelects();
  updateSyncBadge(syncState);
  updateAddOptionalVisibility();
  renderBoard();
  renderCloudAuthUI();
  if (document.getElementById("adminModal")?.classList.contains("open")) renderAdminAllowedUsers();

  if (document.getElementById("detailModal").classList.contains("open") && selectedPatientId) {
    const p = patients.find((x) => x.id === selectedPatientId);
    if (p) refreshDetailModalContent(p);
  }
  if (document.getElementById("templatesModal").classList.contains("open")) renderCustomTemplatesList();
  if (document.getElementById("archivesModal").classList.contains("open")) renderArchivesList();
  if (document.getElementById("reportModal").classList.contains("open")) renderShiftReportText();
  if (document.getElementById("calcModal").classList.contains("open")) calcs.renderAllCalculators();

  if (persist) savePrefs(true);
}

function populateDynamicSelects() {
  const prevSex = document.getElementById("fSex").value || "M";
  document.getElementById("fSex").innerHTML = `<option value="M">${t("sexM")}</option><option value="F">${t("sexF")}</option>`;
  document.getElementById("fSex").value = prevSex;

  const prevSt = document.getElementById("fStatus").value || "yellow";
  document.getElementById("fStatus").innerHTML = `
    <option value="red">${t("st_red")} — ${t("st_red_full")}</option>
    <option value="yellow">${t("st_yellow")} — ${t("st_yellow_full")}</option>
    <option value="green">${t("st_green")} — ${t("st_green_full")}</option>
    <option value="gray">${t("st_gray")} — ${t("st_gray_full")}</option>`;
  document.getElementById("fStatus").value = prevSt;

  const dispHtml = DISPOSITIONS.map((d) => `<option value="${d.key}">${d[lang] || d.en}</option>`).join("");
  ["fDisposition", "hDisposition"].forEach((id) => {
    const el = document.getElementById(id);
    const val = el.value || "workup";
    el.innerHTML = dispHtml;
    el.value = val;
  });

  const teamHtml = CONSULT_TEAMS.map((c) => `<option value="${c.key}">${c[lang] || c.en}</option>`).join("");
  const hTeam = document.getElementById("hConsultTeam");
  const prevTeam = hTeam.value || "none";
  hTeam.innerHTML = teamHtml;
  hTeam.value = prevTeam;

  populateComplaintSelects();

  document.getElementById("contingencyChips").innerHTML = CONTINGENCY_PRESETS.map((c) => {
    const txt = c[lang] || c.en;
    return `<button class="order-btn" onclick="ERFlow.applyContingency('${escapeAttr(txt)}')">+ ${escapeHtml(txt)}</button>`;
  }).join("");

  const bundlesEl = document.getElementById("orderBundlesContainer");
  if (bundlesEl) {
    bundlesEl.innerHTML = ORDER_BUNDLES.map((b) =>
      `<button class="bundle-chip" onclick="ERFlow.applyOrderBundle('${b.key}')">${escapeHtml(b.label[lang] || b.label.en)}</button>`
    ).join("");
  }

  const medsEl = document.getElementById("quickMedsChips");
  if (medsEl) {
    medsEl.innerHTML = QUICK_MED_CHIPS.map((m) =>
      `<button class="med-chip" onclick="ERFlow.logQuickMed('${escapeAttr(m)}')">+ ${escapeHtml(m)}</button>`
    ).join("");
  }
}

function populateComplaintSelects() {
  const customKeys = Object.keys(customTemplates);
  let html = "";
  if (customKeys.length) {
    html += `<optgroup label="${escapeHtml(t("groupCustom"))}">`;
    customKeys.forEach((k) => {
      const g = customTemplates[k];
      html += `<option value="${k}">⭐ ${escapeHtml(g.name[lang] || (lang === "de" ? g.name.en : g.name.ar) || g.name.en || g.name.ar)}</option>`;
    });
    html += `</optgroup>`;
  }
  html += `<optgroup label="${escapeHtml(t("groupBuiltin"))}">`;
  Object.entries(BUILTIN_GUIDES).forEach(([k, g]) => {
    const lbl = (lang === "de" && DE_GUIDE_NAMES[k]) ? DE_GUIDE_NAMES[k] : (g.name[lang] || g.name.en || g.name.ar);
    html += `<option value="${k}">${escapeHtml(lbl)}</option>`;
  });
  html += `</optgroup>`;
  html += `<option value="__custom__">${escapeHtml(t("otherOption"))}</option>`;

  ["fComplaint", "dComplaintSelect"].forEach((id) => {
    const el = document.getElementById(id);
    const prev = el.value;
    el.innerHTML = html;
    if (prev && el.querySelector(`option[value="${CSS.escape(prev)}"]`)) el.value = prev;
  });
}

// ===================== RENDER BOARD, KPIs & TABLE =====================
function renderBoard() {
  const stats = computeShiftAnalytics(patients);
  const counts = stats.counts;

  // Pro Mode KPI Analytics Strip
  const kpiEl = document.getElementById("kpiStrip");
  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="kpi-card k-blue"><div class="kpi-val">${counts.all}</div><div class="kpi-lbl">${t("kpiActive")}</div></div>
      <div class="kpi-card ${counts.red ? "k-red" : ""}"><div class="kpi-val">${counts.red}</div><div class="kpi-lbl">${t("kpiCritical")}</div></div>
      <div class="kpi-card ${stats.overdue ? "k-red" : ""}"><div class="kpi-val">${stats.overdue}</div><div class="kpi-lbl">${t("kpiOverdue")}</div></div>
      <div class="kpi-card ${stats.avgNews2 >= 5 ? "k-warn" : ""}"><div class="kpi-val">${stats.avgNews2}</div><div class="kpi-lbl">${t("kpiAvgNews2")}</div></div>
      <div class="kpi-card"><div class="kpi-val">${stats.pendingTasks}</div><div class="kpi-lbl">${t("kpiPendingTasks")}</div></div>
      <div class="kpi-card"><div class="kpi-val">${formatDuration(stats.avgLosMin, lang)}</div><div class="kpi-lbl">${t("kpiAvgLos")}</div></div>`;
  }

  // Filter Pills
  document.getElementById("statsGrid").innerHTML = `
    <div class="stat-pill ${currentFilter === "all" ? "active" : ""}" onclick="ERFlow.setFilter('all')"><div class="num">${counts.all}</div><div class="lbl">${t("all")}</div></div>
    <div class="stat-pill s-red ${currentFilter === "red" ? "active" : ""}" onclick="ERFlow.setFilter('red')"><div class="num">${counts.red}</div><div class="lbl">${t("st_red")}</div></div>
    <div class="stat-pill s-yellow ${currentFilter === "yellow" ? "active" : ""}" onclick="ERFlow.setFilter('yellow')"><div class="num">${counts.yellow}</div><div class="lbl">${t("st_yellow")}</div></div>
    <div class="stat-pill s-green ${currentFilter === "green" ? "active" : ""}" onclick="ERFlow.setFilter('green')"><div class="num">${counts.green}</div><div class="lbl">${t("st_green")}</div></div>
    <div class="stat-pill s-gray ${currentFilter === "gray" ? "active" : ""}" onclick="ERFlow.setFilter('gray')"><div class="num">${counts.gray}</div><div class="lbl">${t("st_gray")}</div></div>`;

  const sorted = [...patients].sort((a, b) => {
    const oa = STATUS_META[a.status]?.order || 9;
    const ob = STATUS_META[b.status]?.order || 9;
    if (oa !== ob) return oa - ob;
    const ra = getRemainingMinutes(a);
    const rb = getRemainingMinutes(b);
    if ((ra <= 0) !== (rb <= 0)) return ra <= 0 ? -1 : 1;
    return (getLatestVitals(b)?.news2 || 0) - (getLatestVitals(a)?.news2 || 0);
  });

  renderNBA(sorted);

  const q = (document.getElementById("searchInput").value || "").trim().toLowerCase();
  const filtered = sorted.filter((p) => {
    if (currentFilter !== "all" && p.status !== currentFilter) return false;
    if (!q) return true;
    const compName = getGuideLabel(p).toLowerCase();
    return (p.bed || "").toLowerCase().includes(q) ||
      compName.includes(q) ||
      (p.workingDx || "").toLowerCase().includes(q) ||
      (p.notes || "").toLowerCase().includes(q);
  });

  const grid = document.getElementById("patientsGrid");
  if (!filtered.length) {
    grid.className = "patients-grid";
    const showQuickActions = patients.length === 0;
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <div style="font-size:30px;margin-bottom:6px;">🩺</div>
      <b>${t("emptyTitle")}</b><br/>
      <small>${t("emptySub")}</small>
      ${showQuickActions ? `
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px;">
          <button type="button" class="btn btn-primary btn-sm" onclick="ERFlow.openAddModal()">${t("btnAddTopFull")}</button>
          <button type="button" class="btn btn-sm" onclick="ERFlow.loadDemoCases()">${t("btnLoadDemo")}</button>
        </div>` : ""}
    </div>`;
    return;
  }

  if (uiMode === "pro" && viewType === "table") {
    grid.className = "";
    grid.innerHTML = renderBoardTable(filtered);
  } else {
    grid.className = "patients-grid";
    grid.innerHTML = filtered.map((p) => (uiMode === "simple" ? renderSimpleCard(p) : renderProCard(p))).join("");
  }
}

function renderNBA(sorted) {
  const banner = document.getElementById("nbaBanner");
  const title = document.getElementById("nbaTitle");
  const sub = document.getElementById("nbaSub");
  const btn = document.getElementById("nbaBtn");

  if (!sorted.length) {
    if (uiMode === "simple") {
      banner.style.display = "none";
      return;
    }
    banner.style.display = "flex";
    banner.classList.add("calm");
    title.textContent = t("calmTitle");
    sub.textContent = t("calmSub");
    btn.style.display = "none";
    return;
  }

  const top = sorted.find((p) => p.status === "red" && getRemainingMinutes(p) <= 0) ||
    sorted.find((p) => p.status === "red") ||
    sorted.find((p) => getRemainingMinutes(p) <= 0) ||
    sorted[0];

  const rem = getRemainingMinutes(top);
  const lv = getLatestVitals(top);
  const nextTask = (top.tasks || []).find((tk) => !tk.done);
  const compName = getGuideLabel(top);
  const isUrgent = top.status === "red" || rem <= 0 || (lv && (lv.news2 >= 5 || (lv.map && lv.map < 65) || (lv.shockIndex && lv.shockIndex >= 1.0)));

  // In Simple Mode, only show NBA banner when there's an urgent/overdue patient (keeps screen calm!)
  if (uiMode === "simple" && !isUrgent) {
    banner.style.display = "none";
    return;
  }

  banner.style.display = "flex";
  banner.classList.toggle("calm", !isUrgent);

  title.textContent = `${top.bed} (${top.sex}/${top.age || "?"}) — ${compName}${top.workingDx ? " [" + top.workingDx + "]" : ""}`;
  const reasons = [];
  if (rem <= 0) reasons.push(`${t("overduePrefix")} ${Math.abs(rem)}${t("minShort")}`);
  if (lv && lv.news2 >= 5) reasons.push(`NEWS2=${lv.news2}`);
  if (lv && lv.qsofa >= 2) reasons.push(`qSOFA=${lv.qsofa}`);
  if (lv && lv.map && lv.map < 65) reasons.push(`MAP=${lv.map}`);
  if (lv && lv.shockIndex && lv.shockIndex >= 0.9) reasons.push(`SI=${lv.shockIndex.toFixed(2)}`);
  if (nextTask) reasons.push(`${t("nextTaskPrefix")} ${nextTask.text}`);
  else reasons.push(t("reviewDispo"));

  sub.textContent = reasons.join(" • ");
  btn.style.display = "inline-flex";
  btn.onclick = () => openDetailModal(top.id);
}

function renderAbnormalLabChips(p, maxCount = 2) {
  const abn = getAbnormalLabsFromPatient(p);
  if (!abn.length) return "";
  return abn.slice(0, maxCount).map((it) => {
    const cls = (it.status === "crit_high" || it.status === "crit_low" || it.status === "high") ? "red" : "blue";
    return `<span class="chip ${cls}" style="cursor:pointer;" onclick="event.stopPropagation(); ERFlow.openDetailModal('${p.id}','tabLabs')">🧪 ${escapeHtml(it.name)} ${escapeHtml(it.value)} ${formatLabFlagArrow(it.status)}</span>`;
  }).join("");
}

// Clean, ultra-scannable card for Simple Mode
function renderSimpleCard(p) {
  const lv = getLatestVitals(p);
  const rem = getRemainingMinutes(p);
  const compName = getGuideLabel(p);
  const pendingCount = (p.tasks || []).filter((tk) => !tk.done).length;
  const newsChipClass = !lv ? "" : (lv.news2 >= 7 || lv.hasRedSingle ? "red" : (lv.news2 >= 5 ? "yellow" : "green"));

  const timerHtml = rem <= 0
    ? `<span class="timer-pill overdue">${t("overdueShort")} ${Math.abs(rem)}${t("minShort")}</span>`
    : `<span class="timer-pill">${t("reassessIn")} ${rem}${t("minShort")}</span>`;

  const bpAbn = lv && (lv.sbp < 90 || lv.sbp >= 180 || (lv.map && lv.map < 65)) ? "abn" : "";
  const hrAbn = lv && (lv.hr >= 120 || lv.hr <= 50 || (lv.shockIndex && lv.shockIndex >= 1.0)) ? "abn" : (lv && lv.hr >= 100 ? "warn" : "");
  const spAbn = lv && lv.spo2 < 92 ? "abn" : (lv && lv.spo2 < 95 ? "warn" : "");

  return `
  <article class="card t-${p.status}" onclick="ERFlow.openDetailModal('${p.id}','tabVitals')">
    <div class="card-head">
      <div>
        <div class="bed-badge">
          <span>${escapeHtml(p.bed)}</span>
          <span style="font-size:12px;color:var(--text-muted);font-weight:700;">(${escapeHtml(p.sex)}/${escapeHtml(String(p.age || "?"))})</span>
        </div>
        <div>
          <span class="complaint-tag">${escapeHtml(compName)}</span>
          ${p.workingDx ? `<span class="dx-tag">${escapeHtml(p.workingDx)}</span>` : ""}
        </div>
      </div>
      <div class="status-switcher" onclick="event.stopPropagation()">
        <button class="st-dot c-red ${p.status === "red" ? "active" : ""}" onclick="ERFlow.setStatus('${p.id}','red')" title="${t("st_red_full")}"></button>
        <button class="st-dot c-yellow ${p.status === "yellow" ? "active" : ""}" onclick="ERFlow.setStatus('${p.id}','yellow')" title="${t("st_yellow_full")}"></button>
        <button class="st-dot c-green ${p.status === "green" ? "active" : ""}" onclick="ERFlow.setStatus('${p.id}','green')" title="${t("st_green_full")}"></button>
        <button class="st-dot c-gray ${p.status === "gray" ? "active" : ""}" onclick="ERFlow.setStatus('${p.id}','gray')" title="${t("st_gray_full")}"></button>
      </div>
    </div>

    ${lv ? `
    <div class="simple-vitals-bar">
      <span class="sv-item ${bpAbn}">BP ${lv.sbp || "-"}/${lv.dbp || "-"}</span>
      <span class="sv-sep">|</span>
      <span class="sv-item ${hrAbn}">HR ${lv.hr || "-"}</span>
      <span class="sv-sep">|</span>
      <span class="sv-item ${spAbn}">SpO2 ${lv.spo2 || "-"}%</span>
      <span class="chip ${newsChipClass}" style="margin-inline-start:auto;">NEWS2: ${lv.news2}</span>
    </div>` : `<div style="font-size:12px;color:var(--text-muted);">${t("noVitalsYet")}</div>`}

    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        ${timerHtml}
        ${pendingCount ? `<span class="chip">📌 ${pendingCount}</span>` : ""}
        ${lv?.shockIndex >= 0.9 ? `<span class="chip ${lv.shockIndex >= 1.0 ? "red" : "yellow"}">SI ${lv.shockIndex.toFixed(2)}</span>` : ""}
        ${renderGoldenCardChips(p, lang)}
        ${renderAbnormalLabChips(p, 2)}
      </div>
      <div style="display:flex;gap:5px;" onclick="event.stopPropagation()">
        <button class="btn btn-primary btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabVitals')">${t("btnCardVitals")}</button>
        <button class="btn btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabLabs')">${t("btnCardLabs")}</button>
        <button class="btn btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabHandover')">${t("btnCardHandover")}</button>
      </div>
    </div>
  </article>`;
}

// Rich command card for Professional Mode
function renderProCard(p) {
  const lv = getLatestVitals(p);
  const rem = getRemainingMinutes(p);
  const los = formatDuration(getLosMinutes(p), lang);
  const compName = getGuideLabel(p);
  const pendingTasks = (p.tasks || []).filter((tk) => !tk.done);

  let suggestionHtml = "";
  if (lv) {
    const isCriticalVitals = lv.news2 >= 7 || lv.qsofa >= 2 || lv.hasRedSingle || (lv.map && lv.map < 65) || (lv.shockIndex && lv.shockIndex >= 1.0);
    if (isCriticalVitals && p.status !== "red") {
      suggestionHtml = `<div class="suggestion-box upgrade" onclick="event.stopPropagation()">
        <span>${t("upgradeHint")} (NEWS2: ${lv.news2}${lv.shockIndex >= 1.0 ? ", SI: " + lv.shockIndex.toFixed(2) : ""})</span>
        <button class="btn btn-sm btn-danger" onclick="ERFlow.setStatus('${p.id}','red')">${t("btnUpgrade")}</button>
      </div>`;
    } else if (p.status === "red" && lv.news2 <= 2 && lv.qsofa === 0 && !lv.hasRedSingle && p.vitalsHistory.length >= 2) {
      suggestionHtml = `<div class="suggestion-box downgrade" onclick="event.stopPropagation()">
        <span>${t("downgradeHint")} (NEWS2: ${lv.news2})</span>
        <button class="btn btn-sm btn-success" onclick="ERFlow.setStatus('${p.id}','green')">${t("btnDowngrade")}</button>
      </div>`;
    }
  }

  const abnBp = lv && (lv.sbp < 90 || lv.sbp >= 180 || (lv.map && lv.map < 65)) ? "abn" : "";
  const abnHr = lv && (lv.hr >= 120 || lv.hr <= 50 || (lv.shockIndex && lv.shockIndex >= 1.0)) ? "abn" : (lv && (lv.hr >= 100 || (lv.shockIndex && lv.shockIndex >= 0.9)) ? "warn" : "");
  const abnSp = lv && lv.spo2 < 92 ? "abn" : (lv && lv.spo2 < 95 ? "warn" : "");
  const abnRr = lv && (lv.rr >= 22 || lv.rr <= 10) ? "abn" : "";
  const abnTp = lv && (lv.temp >= 38.3 || lv.temp <= 35.5) ? "warn" : "";

  const newsChipClass = !lv ? "" : (lv.news2 >= 7 || lv.hasRedSingle ? "red" : (lv.news2 >= 5 ? "yellow" : "green"));
  const siChipClass = !lv || lv.shockIndex == null ? "" : (lv.shockIndex >= 1.0 ? "red" : (lv.shockIndex >= 0.9 ? "yellow" : ""));
  const mapChipClass = !lv || lv.map == null ? "" : (lv.map < 65 ? "red" : "");

  const timerHtml = rem <= 0
    ? `<span class="timer-pill overdue">${t("overdueShort")} ${Math.abs(rem)}${t("minShort")}</span>`
    : `<span class="timer-pill">${t("reassessIn")} ${rem}${t("minShort")}</span>`;

  return `
  <article class="card t-${p.status}" role="button" tabindex="0" onclick="ERFlow.openDetailModal('${p.id}','tabVitals')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();ERFlow.openDetailModal('${p.id}','tabVitals');}">
    <div class="card-head">
      <div>
        <div class="bed-badge">
          <span>${escapeHtml(p.bed)}</span>
          <span style="font-size:12.5px;color:var(--text-muted);font-weight:700;">(${escapeHtml(p.sex)}/${escapeHtml(String(p.age || "?"))})</span>
          <span class="los-tag">⏱ ${t("losLbl")}: ${los}</span>
        </div>
        <div>
          <span class="complaint-tag">${escapeHtml(compName)}</span>
          ${p.workingDx ? `<span class="dx-tag">Dx: ${escapeHtml(p.workingDx)}</span>` : ""}
        </div>
      </div>
      <div class="status-switcher" onclick="event.stopPropagation()">
        <button class="st-dot c-red ${p.status === "red" ? "active" : ""}" onclick="ERFlow.setStatus('${p.id}','red')" title="${t("st_red_full")}"></button>
        <button class="st-dot c-yellow ${p.status === "yellow" ? "active" : ""}" onclick="ERFlow.setStatus('${p.id}','yellow')" title="${t("st_yellow_full")}"></button>
        <button class="st-dot c-green ${p.status === "green" ? "active" : ""}" onclick="ERFlow.setStatus('${p.id}','green')" title="${t("st_green_full")}"></button>
        <button class="st-dot c-gray ${p.status === "gray" ? "active" : ""}" onclick="ERFlow.setStatus('${p.id}','gray')" title="${t("st_gray_full")}"></button>
      </div>
    </div>

    ${lv ? `
    <div class="vitals-strip">
      <div class="v-box ${abnBp}"><div class="v-lbl">BP</div><div class="v-val">${lv.sbp || "-"}/${lv.dbp || "-"}</div>${lv.map != null ? `<div class="v-sub">MAP ${lv.map}</div>` : ""}</div>
      <div class="v-box ${abnHr}"><div class="v-lbl">HR</div><div class="v-val">${lv.hr || "-"}</div>${lv.shockIndex != null ? `<div class="v-sub">SI ${lv.shockIndex.toFixed(2)}</div>` : ""}</div>
      <div class="v-box ${abnSp}"><div class="v-lbl">SpO2</div><div class="v-val">${lv.spo2 || "-"}%${lv.o2 === "yes" ? " O2" : ""}</div></div>
      <div class="v-box ${abnRr}"><div class="v-lbl">RR</div><div class="v-val">${lv.rr || "-"}</div></div>
      <div class="v-box ${abnTp}"><div class="v-lbl">Temp</div><div class="v-val">${lv.temp || "-"}°</div></div>
      <div class="v-box ${lv.avpu !== "A" ? "abn" : ""}"><div class="v-lbl">AVPU</div><div class="v-val">${lv.avpu || "A"}</div></div>
    </div>
    <div class="chips-row">
      <span class="chip ${newsChipClass}">NEWS2: ${lv.news2}</span>
      <span class="chip ${lv.qsofa >= 2 ? "red" : ""}">qSOFA: ${lv.qsofa}</span>
      ${lv.map != null ? `<span class="chip ${mapChipClass}">MAP: ${lv.map}</span>` : ""}
      ${lv.shockIndex != null ? `<span class="chip ${siChipClass}">SI: ${lv.shockIndex.toFixed(2)}</span>` : ""}
      ${(lv.alerts || []).slice(0, 2).map((a) => `<span class="chip ${a.level}">${escapeHtml(getAlertText(a))}</span>`).join("")}
      ${renderGoldenCardChips(p, lang)}
      ${renderAbnormalLabChips(p, 2)}
    </div>` : `<div style="font-size:12px;color:var(--text-muted);">${t("noVitalsYet")}</div>${(renderGoldenCardChips(p, lang) || renderAbnormalLabChips(p, 2)) ? `<div class="chips-row">${renderGoldenCardChips(p, lang)}${renderAbnormalLabChips(p, 2)}</div>` : ""}`}

    ${suggestionHtml}

    <div class="tasks-preview">
      <span>📌 ${pendingTasks.length ? `${t("pendingTasksLbl")} (${pendingTasks.length}): <b>${escapeHtml(pendingTasks[0].text)}</b>` : t("noPendingTasks")}</span>
      ${timerHtml}
    </div>

    <div class="card-footer" onclick="event.stopPropagation()">
      <button class="btn btn-primary btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabVitals')">${t("btnCardVitals")}</button>
      <button class="btn btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabLabs')">${t("btnCardLabs")}</button>
      <button class="btn btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabGuide')">${t("btnCardGuide")}</button>
      <button class="btn btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabHandover')">${t("btnCardHandover")}</button>
    </div>
  </article>`;
}

// High-density Hospital Tracking Board Table (Pro Mode)
function renderBoardTable(list) {
  const rows = list.map((p) => {
    const lv = getLatestVitals(p);
    const rem = getRemainingMinutes(p);
    const timerHtml = rem <= 0
      ? `<span class="timer-pill overdue">${t("overdueShort")} ${Math.abs(rem)}${t("minShort")}</span>`
      : `<span class="timer-pill">${rem}${t("minShort")}</span>`;
    const newsCls = !lv ? "" : (lv.news2 >= 7 ? "red" : (lv.news2 >= 5 ? "yellow" : "green"));
    return `
      <tr class="board-row-clickable" onclick="ERFlow.openDetailModal('${p.id}','tabVitals')">
        <td style="text-align:start;font-weight:800;"><span class="status-bar-dot ${p.status}"></span>${escapeHtml(p.bed)}</td>
        <td>${escapeHtml(p.sex)}/${escapeHtml(String(p.age || "?"))}</td>
        <td style="text-align:start;white-space:normal;max-width:240px;">
          <b>${escapeHtml(getGuideLabel(p))}</b>
          ${p.workingDx ? `<div style="font-size:11px;color:var(--purple);">${escapeHtml(p.workingDx)}</div>` : ""}
        </td>
        <td dir="ltr">${lv ? `${lv.sbp || "-"}/${lv.dbp || "-"} • HR ${lv.hr || "-"} • ${lv.spo2 || "-"}%` : "-"}</td>
        <td>
          ${lv ? `<span class="chip ${newsCls}">N2:${lv.news2}</span>` : "-"}
          ${lv?.shockIndex != null ? `<span class="chip ${lv.shockIndex >= 1.0 ? "red" : (lv.shockIndex >= 0.9 ? "yellow" : "")}">SI:${lv.shockIndex.toFixed(2)}</span>` : ""}
          ${lv?.map != null ? `<span class="chip ${lv.map < 65 ? "red" : ""}">MAP:${lv.map}</span>` : ""}
        </td>
        <td>${timerHtml}</td>
        <td onclick="event.stopPropagation()">
          <button class="btn btn-primary btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabVitals')">${t("btnCardOpen")}</button>
          <button class="btn btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabLabs')" title="${t("tabLabs")}">🧪</button>
          <button class="btn btn-sm" onclick="ERFlow.openDetailModal('${p.id}','tabHandover')" title="${t("tabHandover")}">🎙️</button>
        </td>
      </tr>`;
  }).join("");

  return `
    <div class="board-table-wrap">
      <table class="board-table">
        <thead>
          <tr>
            <th style="text-align:start;">${t("thBed")}</th>
            <th>${t("thPatient")}</th>
            <th style="text-align:start;">${t("thComplaint")}</th>
            <th>${t("thVitals")}</th>
            <th>${t("thScores")}</th>
            <th>${t("thTimer")}</th>
            <th>${t("thActions")}</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

// ===================== PATIENT CRUD =====================
function setFilter(f) { currentFilter = f; renderBoard(); }

async function setStatus(id, newStatus) {
  const p = patients.find((x) => x.id === id);
  if (!p) return;
  p.status = newStatus;
  p.intervalMin = STATUS_META[newStatus].defaultMin;
  renderBoard();
  showToast(`${p.bed} → ${t("st_" + newStatus + "_full")}`);
  await persistPatientChange(p);
}

function toggleCustomComplaintInput(prefix) {
  const val = document.getElementById(prefix === "f" ? "fComplaint" : "dComplaintSelect").value;
  document.getElementById(prefix + "CustomBox").style.display = (val === "__custom__") ? (prefix === "f" ? "grid" : "block") : "none";
}

// ===================== PATIENT FILE PHOTO & TEXT AUTO-FILL (OFFLINE + GEMINI AI) =====================
let pendingChartScan = { detail: null, add: null }; // { image, freeText, mode, extracted }
let pendingAddScanExtras = null; // { givenMeds, contingency, consultTeam, tasks, labs, image }

function normalizeExtractedLabs(rawLabs) {
  const validFlags = new Set(["normal", "high", "low", "crit_high", "crit_low"]);
  return (Array.isArray(rawLabs) ? rawLabs : []).slice(0, 40).map((it) => {
    const auto = evaluateLabStatus(it.name, it.value, it.unit || "", it.refRange || "");
    return {
      name: String(it.name || auto.name).slice(0, 40),
      value: String(it.value || auto.value).slice(0, 24),
      unit: String(it.unit || auto.unit || "").slice(0, 20),
      refRange: String(it.refRange || auto.refRange || "").slice(0, 32),
      status: validFlags.has(it.flag || it.status) ? (it.flag || it.status) : auto.status
    };
  }).filter((x) => x.name && x.value);
}

function clearChartScanResult(target = "detail") {
  pendingChartScan[target] = null;
  if (target === "add") pendingAddScanExtras = null;
  const box = document.getElementById(target === "add" ? "addChartScanResult" : "detailChartScanResult");
  if (box) {
    box.style.display = "none";
    box.innerHTML = "";
  }
  const textBox = document.getElementById(target === "add" ? "addChartTextBox" : "detailChartTextBox");
  const textInp = document.getElementById(target === "add" ? "addChartTextInput" : "detailChartTextInput");
  if (textBox) textBox.style.display = "none";
  if (textInp) textInp.value = "";
}

function toggleChartTextBox(target = "detail") {
  const textBox = document.getElementById(target === "add" ? "addChartTextBox" : "detailChartTextBox");
  if (!textBox) return;
  const willShow = textBox.style.display === "none";
  textBox.style.display = willShow ? "block" : "none";
  if (willShow) {
    setTimeout(() => document.getElementById(target === "add" ? "addChartTextInput" : "detailChartTextInput")?.focus(), 40);
  }
}

function fillChartTextSample(target = "detail") {
  const inp = document.getElementById(target === "add" ? "addChartTextInput" : "detailChartTextInput");
  if (!inp) return;
  const sampleAr = target === "add"
    ? "Resus 2 M/58 ضغط 88/54 نبض 118 تنفس 24 أكسجين 92% حرارة 37.1 ألم صدر ضاغط ينتشر للذراع الأيسر اشتباه Anterior STEMI أعطي أسبرين 300mg + هيبارين 4000U K+ 5.9 Hb 11.4 hs-Troponin 85 مطلوب 12-Lead ECG + استشارة قلب + تحضير قسطرة إذا هبط الضغط أقل من 90 ابدأ نورأدرينالين"
    : "إعادة تقييم: ضغط 92/58 نبض 114 تنفس 22 أكسجين 93% حرارة 38.9 RBS 210 اشتباه Urosepsis أعطي 1L NS + Ceftriaxone 2g IV تحاليل: WBC 18.4, Hb 9.1, K+ 6.1, Lactate 4.2, Cr 210 umol/L مطلوب 2x Blood cultures + إعادة Lactate بعد ساعتين + استشارة ICU إذا بقي MAP أقل من 65 ابدأ نورأدرينالين";
  const sampleEn = target === "add"
    ? "Resus 2 58yo M BP 88/54 HR 118 RR 24 SpO2 92% on O2 Temp 37.1 severe chest pain radiating to L arm Dx: Anterior STEMI gave Aspirin 300mg + Heparin 4000U K+ 5.9 Hb 11.4 hs-Troponin 85 need 12-Lead ECG + Cardiology consult + Cath Lab if SBP<90 start Norepinephrine"
    : "Reassessment: BP 92/58 HR 114 RR 22 SpO2 93% Temp 38.9 RBS 210 Dx: Urosepsis gave 1L NS + Ceftriaxone 2g IV WBC 18.4, Hb 9.1, K+ 6.1, Lactate 4.2, Cr 210 umol/L need 2x Blood cultures + repeat Lactate 2h + ICU consult if MAP<65 start Norepinephrine";
  inp.value = lang === "ar" ? sampleAr : sampleEn;
  inp.focus();
}

async function runChartTextAutoFill(target = "detail", mode = "offline") {
  const inp = document.getElementById(target === "add" ? "addChartTextInput" : "detailChartTextInput");
  const box = document.getElementById(target === "add" ? "addChartScanResult" : "detailChartScanResult");
  const rawText = (inp?.value || "").trim();
  if (!box) return;
  if (!rawText) {
    showToast(lang === "de" ? "Bitte zuerst Patiententext eingeben" : (lang === "ar" ? "اكتب أو الصق نص المريض أولاً" : "Type or paste patient notes first"));
    return;
  }

  if (mode === "offline") {
    const parsed = parseSinglePatientTextOffline(rawText);
    if (!parsed) return;
    const proseLabs = extractKnownLabsFromProse(rawText);
    parsed.labs = proseLabs.map((it) => ({ ...it, flag: it.status }));
    pendingChartScan[target] = { image: null, freeText: rawText, mode: "offline", extracted: parsed };
    presentChartAutoFillResult(target, parsed, "text_offline");
    return;
  }

  // Gemini AI smart sorting for free text
  pendingChartScan[target] = { image: null, freeText: rawText, mode: "gemini", extracted: null };
  await runChartScanExtraction(target);
}

async function scanPatientFilePhoto(ev, target = "detail") {
  const file = ev.target.files?.[0];
  if (!file) return;
  const box = document.getElementById(target === "add" ? "addChartScanResult" : "detailChartScanResult");
  if (!box) return;
  box.style.display = "block";
  box.innerHTML = `<div style="font-weight:700;color:var(--yellow);">⏳ ${lang === "de" ? "Foto wird komprimiert..." : (lang === "ar" ? "جاري ضغط وتجهيز صورة ملف المريض..." : "Compressing patient file photo...")}</div>`;
  try {
    const img = await compressImageFile(file, 1500, 0.84);
    pendingChartScan[target] = { image: img, freeText: "", mode: "gemini", extracted: null };
    ev.target.value = "";
    await runChartScanExtraction(target);
  } catch (err) {
    box.innerHTML = `<div style="color:var(--red);font-weight:700;">❌ ${escapeHtml(err?.message || "Failed to read photo")}</div>`;
    ev.target.value = "";
  }
}

async function saveChartScanKeyAndResume(target = "detail") {
  const inp = document.getElementById(`chartScanKey_${target}`);
  const val = (inp?.value || "").trim();
  if (!val) {
    showToast(lang === "de" ? "Bitte Gemini-Key eingeben" : (lang === "ar" ? "أدخل مفتاح Gemini أولاً" : "Enter your Gemini API key first"));
    return;
  }
  saveGeminiKey(val);
  showToast(lang === "de" ? "✅ Gemini-Key lokal gespeichert" : (lang === "ar" ? "✅ تم حفظ مفتاح Gemini — جاري التحليل..." : "✅ Gemini key saved — analyzing..."));
  await runChartScanExtraction(target);
}

async function runChartScanExtraction(target = "detail") {
  const slot = pendingChartScan[target];
  const box = document.getElementById(target === "add" ? "addChartScanResult" : "detailChartScanResult");
  if (!slot || (!slot.image && !slot.freeText) || !box) return;

  const key = getSavedGeminiKey();
  if (!key) {
    const msg = lang === "de"
      ? '🔑 Für Gemini AI einmalig deinen kostenlosen <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:var(--primary);font-weight:800;">Gemini API-Key</a> eingeben (nur lokal, <code>store: false</code>) — oder nutze «Sofort sortieren (Offline)»:'
      : (lang === "ar"
        ? '🔑 للتحليل عبر Gemini AI، أضف مفتاح <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:var(--primary);font-weight:800;">Gemini المجاني</a> مرة واحدة (يُحفظ على جهازك فقط، <code>store: false</code>) — أو استخدم «ترتيب فوري أوفلاين» للنص:'
        : '🔑 For Gemini AI sorting/OCR, enter your free <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:var(--primary);font-weight:800;">Gemini API Key</a> once (stored locally, <code>store: false</code>) — or use Instant Offline Sort for text:');
    box.style.display = "block";
    box.innerHTML = `
      <div class="patient-scan-preview">
        ${slot.image ? `<img class="patient-scan-thumb" src="${slot.image.previewUrl}" alt="Chart preview" />` : ""}
        <div style="flex:1;min-width:200px;">
          <div style="font-size:12px;margin-bottom:6px;">${msg}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <input id="chartScanKey_${target}" type="password" dir="ltr" class="search-input" style="padding:5px 8px;font-size:12px;" placeholder="AIzaSy..." />
            <button type="button" class="btn btn-primary btn-sm" onclick="ERFlow.saveChartScanKeyAndResume('${target}')">💾 ${lang === "de" ? "Speichern & Analysieren" : (lang === "ar" ? "حفظ وتحليل" : "Save & Analyze")}</button>
            ${slot.freeText ? `<button type="button" class="btn btn-sm" onclick="ERFlow.runChartTextAutoFill('${target}', 'offline')">⚡ ${lang === "ar" ? "ترتيب أوفلاين فوراً" : "Instant Offline"}</button>` : ""}
            <button type="button" class="btn btn-sm" onclick="ERFlow.clearChartScanResult('${target}')">✕</button>
          </div>
        </div>
      </div>`;
    return;
  }

  box.style.display = "block";
  box.innerHTML = `<div style="font-weight:700;color:var(--purple);">✨ ${lang === "de" ? "Gemini AI strukturiert die Patientendaten..." : (lang === "ar" ? "✨ جاري قراءة وترتيب بيانات المريض في الخانات بـ Gemini AI..." : "✨ Sorting patient data into clinical fields with Gemini AI...")}</div>`;

  try {
    const validGuideKeys = Object.keys(getAllGuides());
    const extracted = await extractSinglePatientFileWithGemini({
      apiKey: key,
      imageBase64: slot.image?.base64 || null,
      imageMime: slot.image?.mimeType || "image/jpeg",
      freeText: slot.freeText || "",
      validGuideKeys
    });
    slot.extracted = extracted;
    presentChartAutoFillResult(target, extracted, slot.image ? "photo_ai" : "text_ai");
  } catch (err) {
    box.innerHTML = `<div style="color:var(--red);font-weight:700;">❌ ${escapeHtml(err?.message || String(err))} ${slot.freeText ? `<button type="button" class="btn btn-sm" style="margin-inline-start:6px;" onclick="ERFlow.runChartTextAutoFill('${target}', 'offline')">⚡ ${lang === "ar" ? "جرّب الترتيب أوفلاين" : "Try Offline Sort"}</button>` : ""}<button type="button" class="btn btn-sm" style="margin-inline-start:6px;" onclick="ERFlow.clearChartScanResult('${target}')">✕</button></div>`;
  }
}

function presentChartAutoFillResult(target, extracted, sourceType) {
  const slot = pendingChartScan[target];
  const box = document.getElementById(target === "add" ? "addChartScanResult" : "detailChartScanResult");
  if (!box || !extracted) return;

  const chips = [];
  if (extracted.bed) chips.push(`<span class="chip blue">🛏 ${escapeHtml(extracted.bed)}</span>`);
  if (extracted.age || extracted.sex) chips.push(`<span class="chip">${escapeHtml(extracted.sex || "?")}/${escapeHtml(extracted.age || "?")}</span>`);
  if (extracted.complaint && extracted.complaint !== "__custom__") chips.push(`<span class="chip blue">🩺 ${escapeHtml(getGuideLabelByLang({ complaint: extracted.complaint }, lang))}</span>`);
  if (extracted.workingDx) chips.push(`<span class="chip purple">Dx: ${escapeHtml(extracted.workingDx)}</span>`);
  if (extracted.vitals) chips.push(`<span class="chip ${extracted.vitals.news2 >= 5 ? "red" : "green"}">🩺 BP ${escapeHtml(extracted.vitals.sbp || "-")}/${escapeHtml(extracted.vitals.dbp || "-")} • HR ${escapeHtml(extracted.vitals.hr || "-")} • SpO2 ${escapeHtml(extracted.vitals.spo2 || "-")}% • NEWS2:${extracted.vitals.news2}</span>`);
  if (extracted.givenMeds) chips.push(`<span class="chip green">💊 ${escapeHtml(extracted.givenMeds.slice(0, 52))}</span>`);
  if (extracted.contingency) chips.push(`<span class="chip yellow">⚠️ ${escapeHtml(extracted.contingency.slice(0, 48))}</span>`);
  if (extracted.tasks.length) chips.push(`<span class="chip yellow">📌 ${extracted.tasks.length} ${lang === "de" ? "Aufgaben" : (lang === "ar" ? "مهام" : "tasks")}</span>`);
  if (extracted.labs.length) chips.push(`<span class="chip red">🧪 ${extracted.labs.length} ${lang === "de" ? "Laborwerte" : (lang === "ar" ? "تحاليل" : "labs")}</span>`);

  const thumbHtml = slot?.image ? `<img class="patient-scan-thumb" src="${slot.image.previewUrl}" alt="Scanned chart" />` : "";

  if (target === "add") {
    if (extracted.bed) document.getElementById("fBed").value = extracted.bed;
    if (extracted.age) document.getElementById("fAge").value = extracted.age;
    if (extracted.sex) document.getElementById("fSex").value = extracted.sex;
    if (extracted.status) document.getElementById("fStatus").value = extracted.status;
    if (extracted.complaint) {
      const sel = document.getElementById("fComplaint");
      if (sel.querySelector(`option[value="${CSS.escape(extracted.complaint)}"]`)) sel.value = extracted.complaint;
      else sel.value = "__custom__";
      toggleCustomComplaintInput("f");
    }
    if (extracted.customComplaint) document.getElementById("fCustomComplaint").value = extracted.customComplaint;
    if (extracted.workingDx) document.getElementById("fWorkingDx").value = extracted.workingDx;
    if (extracted.disposition) document.getElementById("fDisposition").value = extracted.disposition;
    if (extracted.vitals) {
      const v = extracted.vitals;
      document.getElementById("fSbp").value = v.sbp || "";
      document.getElementById("fDbp").value = v.dbp || "";
      document.getElementById("fHr").value = v.hr || "";
      document.getElementById("fRr").value = v.rr || "";
      document.getElementById("fSpo2").value = v.spo2 || "";
      document.getElementById("fTemp").value = v.temp || "";
      document.getElementById("fO2").value = v.o2 || "no";
      document.getElementById("fAvpu").value = v.avpu || "A";
      document.getElementById("fRbs").value = v.rbs || "";
    }
    if (extracted.notes) document.getElementById("fNotes").value = extracted.notes;

    pendingAddScanExtras = {
      givenMeds: extracted.givenMeds || "",
      contingency: extracted.contingency || "",
      consultTeam: extracted.consultTeam || "none",
      tasks: extracted.tasks || [],
      labs: normalizeExtractedLabs(extracted.labs),
      image: slot?.image || null
    };
    optionalAddExpanded = true;
    updateAddOptionalVisibility();

    box.style.display = "block";
    box.innerHTML = `
      <div class="patient-scan-preview">
        ${thumbHtml}
        <div style="flex:1;min-width:190px;">
          <div style="font-weight:800;color:var(--green);margin-bottom:5px;">✅ ${lang === "de" ? "Felder automatisch sortiert & ausgefüllt — prüfen & speichern!" : (lang === "ar" ? "تم ترتيب وتعبئة خانات المريض تلقائياً — راجعها واضغط «حفظ المريض»" : "Fields auto-sorted & filled — review & tap Save!")}</div>
          <div class="chips-row">${chips.join("")}</div>
        </div>
        <button type="button" class="btn btn-sm" onclick="ERFlow.clearChartScanResult('add')">✕</button>
      </div>`;
    showToast(lang === "de" ? "✅ Daten automatisch sortiert & ausgefüllt" : (lang === "ar" ? "✅ تم ترتيب وتعبئة خانات المريض تلقائياً" : "✅ Auto-sorted & filled patient fields"));
    return;
  }

  // Target === "detail": show clean sorted preview & 1-tap Apply into open patient file
  const modeLbl = sourceType === "text_offline"
    ? (lang === "de" ? "Text sofort sortiert (Offline) — bereit zum Übernehmen:" : (lang === "ar" ? "⚡ تم ترتيب النص تلقائياً حسب الخانات — جاهز للتعبئة داخل ملف المريض:" : "⚡ Text auto-sorted into fields — ready to apply to this file:"))
    : (lang === "de" ? "Daten per KI erkannt — bereit zum Übernehmen:" : (lang === "ar" ? "✨ تم استخراج وترتيب البيانات — جاهزة للتعبئة الفورية:" : "✨ Extracted & sorted — ready to auto-fill this file:"));

  box.style.display = "block";
  box.innerHTML = `
    <div class="patient-scan-preview">
      ${thumbHtml}
      <div style="flex:1;min-width:190px;">
        <div style="font-weight:800;color:var(--green);margin-bottom:5px;">${modeLbl}</div>
        <div class="chips-row" style="margin-bottom:7px;">${chips.join("") || `<span class="chip">${lang === "ar" ? "ملاحظات نصية" : "Clinical notes"}</span>`}</div>
        ${extracted.tasks.length ? `<div style="font-size:11.5px;color:var(--text-muted);margin-bottom:4px;">📌 <b>${lang === "ar" ? "المهام:" : "Tasks:"}</b> ${escapeHtml(extracted.tasks.join(" • ").slice(0, 180))}</div>` : ""}
        ${extracted.notes ? `<div style="font-size:11.5px;color:var(--text-muted);margin-bottom:7px;">📝 ${escapeHtml(extracted.notes.slice(0, 160))}${extracted.notes.length > 160 ? "..." : ""}</div>` : ""}
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-success btn-sm" onclick="ERFlow.applyDetailChartScan()">✅ ${lang === "de" ? "In Patientenakte übernehmen" : (lang === "ar" ? "تعبئة وتحديث ملف المريض الآن" : "Auto-Fill Patient File Now")}</button>
          <button type="button" class="btn btn-sm" onclick="ERFlow.clearChartScanResult('detail')">${t("btnCancel")}</button>
        </div>
      </div>
    </div>`;
}

async function applyDetailChartScan() {
  const p = patients.find((x) => x.id === selectedPatientId);
  const slot = pendingChartScan.detail;
  if (!p || !slot?.extracted) return;

  const ex = slot.extracted;
  const now = Date.now();
  if (ex.age) p.age = ex.age;
  if (ex.sex) p.sex = ex.sex;
  if (ex.status === "red" || (!p.vitalsHistory?.length && ex.status)) p.status = ex.status;
  if (ex.complaint) p.complaint = ex.complaint;
  if (ex.customComplaint) p.customComplaint = ex.customComplaint;
  if (ex.workingDx) p.workingDx = ex.workingDx;
  if (ex.disposition) p.disposition = ex.disposition;
  if (ex.consultTeam && ex.consultTeam !== "none") p.consultTeam = ex.consultTeam;
  if (ex.givenMeds) p.givenMeds = p.givenMeds ? `${p.givenMeds}; ${ex.givenMeds}` : ex.givenMeds;
  if (ex.contingency) p.contingency = p.contingency ? `${p.contingency} | ${ex.contingency}` : ex.contingency;
  if (ex.notes) p.notes = p.notes ? `${p.notes}\n${ex.notes}` : ex.notes;

  if (ex.vitals) {
    p.vitalsHistory = p.vitalsHistory || [];
    p.vitalsHistory.push({ ...ex.vitals, ts: now });
    if (ex.vitals.news2 >= 7 || ex.vitals.qsofa >= 2 || (ex.vitals.map && ex.vitals.map < 65) || (ex.vitals.shockIndex && ex.vitals.shockIndex >= 1.0)) {
      p.status = "red";
    }
  }

  if (ex.tasks.length) {
    p.tasks = p.tasks || [];
    ex.tasks.forEach((tkText, i) => {
      if (!p.tasks.some((x) => x.text.toLowerCase() === tkText.toLowerCase())) {
        p.tasks.push({ id: `t-${now}-${i}`, text: tkText, done: false });
      }
    });
  }

  const normLabs = normalizeExtractedLabs(ex.labs);
  if (normLabs.length) {
    const panelId = `lab_${now}_${Math.floor(Math.random() * 1000)}`;
    if (slot.image?.previewUrl) {
      await localDB.saveLabAttachment({
        id: panelId,
        patientId: p.id,
        dataUrl: slot.image.previewUrl,
        mimeType: slot.image.mimeType || "image/jpeg",
        ts: now
      });
    }
    p.labs = Array.isArray(p.labs) ? p.labs : [];
    p.labs.push({
      id: panelId,
      ts: now,
      panelName: slot.image
        ? (lang === "de" ? "Labor aus Patientenakte" : (lang === "ar" ? "تحاليل من صورة الملف" : "Labs from Chart Photo"))
        : (lang === "de" ? "Labor aus Text-Eingabe" : (lang === "ar" ? "تحاليل مستخرجة من النص" : "Labs from Auto-Fill Text")),
      hasPhoto: !!slot.image?.previewUrl,
      items: normLabs
    });
    if (p.labs.length > 30) p.labs = p.labs.slice(-30);
  }

  clearChartScanResult("detail");
  refreshDetailModalContent(p);
  renderBoard();
  showToast(lang === "de"
    ? `✅ Akte von ${p.bed} automatisch aktualisiert`
    : (lang === "ar" ? `✅ تم ترتيب وتعبئة ملف ${p.bed} تلقائياً!` : `✅ Auto-filled ${p.bed} cleanly!`));
  await persistPatientChange(p);
}

function openAddModal() {
  clearChartScanResult("add");
  ["fBed", "fAge", "fCustomComplaint", "fWorkingDx", "fSbp", "fDbp", "fHr", "fRr", "fSpo2", "fTemp", "fRbs", "fNotes"].forEach((id) => {
    document.getElementById(id).value = "";
  });
  document.getElementById("fSex").value = "M";
  document.getElementById("fStatus").value = "yellow";
  document.getElementById("fDisposition").value = "workup";
  document.getElementById("fO2").value = "no";
  document.getElementById("fAvpu").value = "A";
  document.getElementById("fInterval").value = "30";
  optionalAddExpanded = false;
  updateAddOptionalVisibility();
  toggleCustomComplaintInput("f");
  openModal("addModal");
  setTimeout(() => document.getElementById("fBed")?.focus(), 80);
}

async function saveNewPatient() {
  const bed = document.getElementById("fBed").value.trim();
  if (!bed) { showToast(lang === "ar" ? "أدخل رقم السرير أو الرمز" : "Please enter Bed / Label"); return; }

  const complaint = document.getElementById("fComplaint").value;
  const customComplaint = document.getElementById("fCustomComplaint").value.trim();
  if (complaint === "__custom__" && !customComplaint) {
    showToast(lang === "ar" ? "اكتب اسم المرض أو الشكوى" : "Please type the custom disease name");
    return;
  }

  const v = {
    ts: Date.now(),
    sbp: document.getElementById("fSbp").value, dbp: document.getElementById("fDbp").value,
    hr: document.getElementById("fHr").value, rr: document.getElementById("fRr").value,
    spo2: document.getElementById("fSpo2").value, temp: document.getElementById("fTemp").value,
    o2: document.getElementById("fO2").value, avpu: document.getElementById("fAvpu").value,
    rbs: document.getElementById("fRbs").value
  };
  const hasVitals = v.sbp || v.hr || v.rr || v.spo2 || v.temp;
  if (hasVitals) Object.assign(v, calcScores(v));

  let status = document.getElementById("fStatus").value;
  if (hasVitals && (v.news2 >= 7 || v.qsofa >= 2 || (v.map && v.map < 65) || (v.shockIndex && v.shockIndex >= 1.0)) && status !== "red") {
    status = "red";
  }

  const now = Date.now();
  const extras = pendingAddScanExtras;
  const pid = "p-" + now + "-" + Math.floor(Math.random() * 1000);
  const initialLabs = [];
  if (extras?.labs?.length) {
    const panelId = `lab_${now}_${Math.floor(Math.random() * 1000)}`;
    if (extras.image?.previewUrl) {
      await localDB.saveLabAttachment({
        id: panelId,
        patientId: pid,
        dataUrl: extras.image.previewUrl,
        mimeType: extras.image.mimeType || "image/jpeg",
        ts: now
      });
    }
    initialLabs.push({
      id: panelId,
      ts: now,
      panelName: lang === "de" ? "Labor aus Patientenakte" : (lang === "ar" ? "تحاليل من صورة الملف" : "Labs from Chart Photo"),
      hasPhoto: !!extras.image?.previewUrl,
      items: extras.labs
    });
  }

  const newP = {
    id: pid,
    bed, age: String(document.getElementById("fAge").value || ""), sex: document.getElementById("fSex").value,
    status, complaint, customComplaint,
    workingDx: document.getElementById("fWorkingDx").value.trim(),
    disposition: document.getElementById("fDisposition").value || "workup",
    consultTeam: extras?.consultTeam || "none",
    givenMeds: extras?.givenMeds || "",
    contingency: extras?.contingency || "",
    intervalMin: Number(document.getElementById("fInterval").value) || STATUS_META[status].defaultMin,
    createdAt: now, updatedAt: now,
    notes: document.getElementById("fNotes").value.trim(),
    vitalsHistory: hasVitals ? [v] : [],
    checkedItems: [],
    tasks: (extras?.tasks || []).map((txt, i) => ({ id: `t-${now}-${i}`, text: txt, done: false })),
    labs: initialLabs
  };

  clearChartScanResult("add");
  patients.unshift(newP);
  closeModal("addModal");
  renderBoard();
  showToast((lang === "ar" ? "تمت إضافة " : "Added ") + bed);
  await persistPatientChange(newP);
}

// ===================== PATIENT DETAIL MODAL =====================
function openDetailModal(id, initialTab = "tabVitals") {
  selectedPatientId = id;
  const p = patients.find((x) => x.id === id);
  if (!p) return;
  clearChartScanResult("detail");
  refreshDetailModalContent(p);
  const tabBtns = document.querySelectorAll("#detailModal .tab-btn");
  const mapIdx = { tabVitals: 0, tabLabs: 1, tabGuide: 2, tabTasks: 3, tabHandover: 4 };
  switchTab(initialTab, tabBtns[mapIdx[initialTab] || 0]);
  openModal("detailModal");
}

function refreshDetailModalContent(p) {
  document.getElementById("dTitle").textContent = `${p.bed} (${p.sex}/${p.age || "?"}) — ${t("st_" + p.status + "_full")}`;
  document.getElementById("dSub").textContent = getGuideLabel(p) + (p.workingDx ? ` • Dx: ${p.workingDx}` : "");
  document.getElementById("dNotes").value = p.notes || "";
  document.getElementById("dWorkingDx").value = p.workingDx || "";
  document.getElementById("dCustomComplaint").value = p.customComplaint || "";
  document.getElementById("hDisposition").value = p.disposition || "workup";
  document.getElementById("hConsultTeam").value = p.consultTeam || "none";
  document.getElementById("hGivenMeds").value = p.givenMeds || "";
  document.getElementById("hContingency").value = p.contingency || "";

  const sel = document.getElementById("dComplaintSelect");
  if (sel.querySelector(`option[value="${CSS.escape(p.complaint)}"]`)) sel.value = p.complaint;
  else sel.value = "__custom__";
  toggleCustomComplaintInput("d");

  const lv = getLatestVitals(p);
  document.getElementById("nvSbp").value = lv?.sbp || "";
  document.getElementById("nvDbp").value = lv?.dbp || "";
  document.getElementById("nvHr").value = lv?.hr || "";
  document.getElementById("nvRr").value = lv?.rr || "";
  document.getElementById("nvSpo2").value = lv?.spo2 || "";
  document.getElementById("nvTemp").value = lv?.temp || "";
  document.getElementById("nvO2").value = lv?.o2 || "no";
  document.getElementById("nvAvpu").value = lv?.avpu || "A";
  document.getElementById("nvRbs").value = lv?.rbs || "";

  renderDetailVitals(p);
  labsCtrl.renderTab(p);
  renderDetailGuide(p);
  renderDetailTasks(p);
  renderDetailHandover(p);
}

function renderDetailVitals(p) {
  const lv = getLatestVitals(p);
  const alertsEl = document.getElementById("dAlerts");
  alertsEl.innerHTML = lv ? `
    <span class="chip ${lv.news2 >= 7 ? "red" : (lv.news2 >= 5 ? "yellow" : "green")}">NEWS2: ${lv.news2}</span>
    <span class="chip ${lv.qsofa >= 2 ? "red" : ""}">qSOFA: ${lv.qsofa}</span>
    ${lv.map != null ? `<span class="chip ${lv.map < 65 ? "red" : "blue"}">MAP: ${lv.map}</span>` : ""}
    ${lv.shockIndex != null ? `<span class="chip ${lv.shockIndex >= 1.0 ? "red" : (lv.shockIndex >= 0.9 ? "yellow" : "green")}">SI: ${lv.shockIndex.toFixed(2)}</span>` : ""}
    ${(lv.alerts || []).map((a) => `<span class="chip ${a.level}">${escapeHtml(getAlertText(a))}</span>`).join("")}` : "";

  renderGoldenTimeBar(p);

  const tbody = document.getElementById("vitalsHistoryBody");
  if (!p.vitalsHistory || !p.vitalsHistory.length) {
    tbody.innerHTML = `<tr><td colspan="11" style="color:var(--text-muted);">${t("noVitalsYet")}</td></tr>`;
    return;
  }
  const locale = lang === "ar" ? "ar-SA" : "en-US";
  tbody.innerHTML = [...p.vitalsHistory].reverse().map((v) => {
    const tm = new Date(v.ts).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    const mapVal = v.map ?? (v.sbp && v.dbp ? Math.round((Number(v.sbp) + 2 * Number(v.dbp)) / 3) : null);
    const siVal = v.shockIndex ?? (v.hr && v.sbp && Number(v.sbp) > 0 ? Math.round((Number(v.hr) / Number(v.sbp)) * 100) / 100 : null);
    return `<tr>
      <td>${tm}</td>
      <td dir="ltr">${v.sbp || "-"}/${v.dbp || "-"}</td>
      <td style="${mapVal != null && mapVal < 65 ? "color:var(--red);font-weight:800;" : ""}">${mapVal ?? "-"}</td>
      <td>${v.hr || "-"}</td>
      <td style="${siVal != null && siVal >= 0.9 ? "color:var(--red);font-weight:800;" : ""}">${siVal != null ? siVal.toFixed(2) : "-"}</td>
      <td>${v.rr || "-"}</td>
      <td>${v.spo2 || "-"}% ${v.o2 === "yes" ? "(O2)" : ""}</td>
      <td>${v.temp || "-"}°</td>
      <td>${v.avpu || "A"}</td>
      <td><b>${v.news2}</b></td>
      <td><b>${v.qsofa}</b></td>
    </tr>`;
  }).join("");
}

function renderGoldenTimeBar(p) {
  const cont = document.getElementById("goldenTimeContainer");
  if (!cont || !p) return;
  const list = getPatientGoldenMilestones(p);
  const shownKeys = new Set(list.map((m) => m.key));
  const extraOpts = Object.values(GOLDEN_MILESTONES).filter((m) => !shownKeys.has(m.key));
  const isDe = lang === "de";
  const isAr = lang === "ar";
  const minU = isDe ? "Min" : (isAr ? "د" : "m");

  const pillsHtml = list.map((m) => {
    const st = evaluateMilestone(p, m);
    const lbl = m.label[isDe ? "de" : (isAr ? "ar" : "en")] || m.label.en;
    let cls = "";
    let statusTxt = "";
    if (st.done) {
      cls = st.met ? "done-met" : "done-late";
      statusTxt = st.met
        ? `✓ ${st.achievedMin}${minU}`
        : `✓ ${st.achievedMin}${minU} (${isAr ? "متأخر" : "Late"})`;
    } else if (st.remainingMin < 0) {
      cls = "overdue";
      statusTxt = `⏰ +${Math.abs(st.remainingMin)}${minU}`;
    } else {
      cls = st.remainingMin <= 5 ? "due-soon" : "";
      statusTxt = `⏱ ${st.remainingMin}${minU}`;
    }
    return `
      <button type="button" class="golden-pill ${cls}" onclick="ERFlow.toggleGoldenMilestone('${m.key}')" title="${isAr ? "اضغط لتوثيق وقت الإنجاز (أو إلغائه)" : "Tap to log completion timestamp"}">
        <span>${m.icon} ${escapeHtml(lbl)}</span>
        <span style="padding:1px 6px;border-radius:999px;background:rgba(15,23,42,0.08);font-size:11px;">${statusTxt}</span>
      </button>`;
  }).join("");

  const addSelectHtml = extraOpts.length ? `
    <select class="btn btn-sm" style="padding:4px 8px;font-size:11.5px;" onchange="if(this.value){ERFlow.addGoldenMilestone(this.value);this.value='';}">
      <option value="">+ ${isDe ? "Qualitätszeit hinzufügen" : (isAr ? "إضافة مؤقت جودة" : "Add KPI Timer")}</option>
      ${extraOpts.map((m) => `<option value="${m.key}">${m.icon} ${escapeHtml(m.label[isDe ? "de" : (isAr ? "ar" : "en")] || m.label.en)}</option>`).join("")}
    </select>` : "";

  cont.innerHTML = `
    <div class="golden-kpi-bar">
      <div class="golden-kpi-head">
        <span style="font-size:12.5px;font-weight:900;">⏱️ ${isDe ? "Golden-Time Qualitätszeiten (Notaufnahme KPIs)" : (isAr ? "مؤقتات الجودة المعتمدة في الطوارئ (Golden Time — CBAHI / MOH)" : "ER Golden Time Quality KPIs (CBAHI / MOH)")}</span>
        ${addSelectHtml}
      </div>
      <div class="golden-kpi-grid">
        ${pillsHtml || `<span style="font-size:12px;color:var(--text-muted);">${isAr ? "لا توجد مؤقتات نشطة لهذه الشكوى — يمكنك إضافة مؤقت من القائمة." : "No default KPI timers for this complaint — add any timer from the dropdown."}</span>`}
      </div>
    </div>`;
}

async function toggleGoldenMilestone(key) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p || !GOLDEN_MILESTONES[key]) return;
  p.goldenTimes = (p.goldenTimes && typeof p.goldenTimes === "object") ? { ...p.goldenTimes } : {};
  if (p.goldenTimes[key]) {
    delete p.goldenTimes[key];
    showToast(lang === "ar" ? "تم إلغاء توثيق المؤقت" : "KPI timestamp cleared");
  } else {
    p.goldenTimes[key] = Date.now();
    const st = evaluateMilestone(p, GOLDEN_MILESTONES[key]);
    showToast(lang === "ar"
      ? `✅ تم توثيق الإنجاز خلال ${st.achievedMin} دقيقة`
      : `✅ Logged completion at ${st.achievedMin} min`);
  }
  renderGoldenTimeBar(p);
  renderDetailHandover(p);
  renderBoard();
  await persistPatientChange(p);
}

async function addGoldenMilestone(key) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p || !GOLDEN_MILESTONES[key]) return;
  p.goldenTimes = (p.goldenTimes && typeof p.goldenTimes === "object") ? { ...p.goldenTimes } : {};
  p.goldenTimes[key] = Date.now();
  renderGoldenTimeBar(p);
  renderDetailHandover(p);
  renderBoard();
  showToast(lang === "ar" ? "✅ تمت إضافة وتوثيق مؤقت الجودة" : "✅ Golden Time KPI added & logged");
  await persistPatientChange(p);
}

async function addVitalReading() {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  const v = {
    ts: Date.now(),
    sbp: document.getElementById("nvSbp").value, dbp: document.getElementById("nvDbp").value,
    hr: document.getElementById("nvHr").value, rr: document.getElementById("nvRr").value,
    spo2: document.getElementById("nvSpo2").value, temp: document.getElementById("nvTemp").value,
    o2: document.getElementById("nvO2").value, avpu: document.getElementById("nvAvpu").value,
    rbs: document.getElementById("nvRbs").value
  };
  if (!v.sbp && !v.hr && !v.rr && !v.spo2 && !v.temp) {
    showToast(lang === "ar" ? "أدخل قراءة واحدة على الأقل" : "Enter at least one reading");
    return;
  }
  Object.assign(v, calcScores(v));
  p.vitalsHistory = p.vitalsHistory || [];
  p.vitalsHistory.push(v);
  renderDetailVitals(p);
  renderDetailHandover(p);
  renderBoard();
  showToast(lang === "ar" ? "تم تسجيل القراءة وتصفير المؤقت" : "Vitals saved & timer reset");
  await persistPatientChange(p);
}

function getGuideArr(obj) {
  if (!obj) return [];
  if (Array.isArray(obj)) return obj;
  return obj[lang] || (lang === "de" ? obj.en : obj.ar) || obj.en || obj.ar || [];
}

function renderDetailGuide(p) {
  const cont = document.getElementById("guideContainer");
  const g = getAllGuides()[p.complaint];
  if (!g) {
    cont.innerHTML = `<div class="guide-section" style="text-align:center;color:var(--text-muted);padding:20px;">
      <p style="margin-bottom:10px;">${t("freeTextGuideHint")}</p>
      <button class="btn btn-primary btn-sm" onclick="ERFlow.openTemplatesModal()">${t("btnCreateTemplateInline")}</button>
    </div>`;
    return;
  }

  const checked = new Set(p.checkedItems || []);
  const makeCheckList = (arr) => arr.length ? arr.map((item) => `
    <label class="check-item">
      <input type="checkbox" ${checked.has(item) ? "checked" : ""} onchange="ERFlow.toggleGuideCheck('${escapeAttr(item)}')" />
      <span>${escapeHtml(item)}</span>
    </label>`).join("") : `<span style="font-size:12px;color:var(--text-muted);">-</span>`;

  const rf = getGuideArr(g.redFlags), hx = getGuideArr(g.history), ex = getGuideArr(g.exam), ord = getGuideArr(g.orders);
  const ddx = Array.isArray(g.ddx) ? g.ddx : [];

  cont.innerHTML = `
    <div class="guide-section redflags"><h4>${t("gRedFlags")}</h4><div class="check-list">${makeCheckList(rf)}</div></div>
    <div class="guide-section"><h4>${t("gHistory")}</h4><div class="check-list">${makeCheckList(hx)}</div></div>
    <div class="guide-section"><h4>${t("gExam")}</h4><div class="check-list">${makeCheckList(ex)}</div></div>
    <div class="guide-section"><h4>${t("gDdx")}</h4><div class="ddx-wrap">${ddx.map((d) => `<span class="chip">${escapeHtml(d)}</span>`).join("")}</div></div>
    <div class="guide-section"><h4>${t("gOrders")}</h4><div class="orders-wrap">${ord.map((o) => `<button class="order-btn" onclick="ERFlow.addOrderToTasks('${escapeAttr(o)}')">+ ${escapeHtml(o)}</button>`).join("")}</div></div>`;
}

async function toggleGuideCheck(itemText) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  p.checkedItems = p.checkedItems || [];
  const idx = p.checkedItems.indexOf(itemText);
  if (idx >= 0) p.checkedItems.splice(idx, 1);
  else p.checkedItems.push(itemText);
  renderDetailHandover(p);
  await persistPatientChange(p);
}

async function addOrderToTasks(orderText) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  p.tasks = p.tasks || [];
  if (p.tasks.some((tk) => tk.text === orderText)) {
    showToast(lang === "ar" ? "موجود بالفعل في المهام" : "Already in tasks");
    return;
  }
  p.tasks.push({ id: "t-" + Date.now() + "-" + Math.floor(Math.random() * 100), text: orderText, done: false });
  renderDetailTasks(p);
  renderDetailHandover(p);
  renderBoard();
  showToast("+ " + orderText);
  await persistPatientChange(p);
}

async function changeCurrentComplaint(newKey) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  p.complaint = newKey;
  toggleCustomComplaintInput("d");
  document.getElementById("dSub").textContent = getGuideLabel(p) + (p.workingDx ? ` • Dx: ${p.workingDx}` : "");
  renderDetailGuide(p);
  renderDetailHandover(p);
  renderBoard();
  await persistPatientChange(p);
}

let fieldDebounceTimer = null;
function updateCurrentField(field, value) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  p[field] = value;
  if (field === "workingDx" || field === "customComplaint") {
    document.getElementById("dSub").textContent = getGuideLabel(p) + (p.workingDx ? ` • Dx: ${p.workingDx}` : "");
  }
  renderDetailHandover(p);
  renderBoard();
  clearTimeout(fieldDebounceTimer);
  fieldDebounceTimer = setTimeout(() => persistPatientChange(p), 450);
}

function applyContingency(txt) {
  const inp = document.getElementById("hContingency");
  inp.value = inp.value ? (inp.value + " | " + txt) : txt;
  updateCurrentField("contingency", inp.value);
}

function renderDetailTasks(p) {
  const cont = document.getElementById("tasksContainer");
  if (!p.tasks || !p.tasks.length) {
    cont.innerHTML = `<div style="text-align:center;color:var(--text-muted);padding:18px;font-size:13px;">${t("noTasksHint")}</div>`;
    return;
  }
  cont.innerHTML = p.tasks.map((tk, i) => `
    <div class="task-row ${tk.done ? "done" : ""}">
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;">
        <input type="checkbox" ${tk.done ? "checked" : ""} onchange="ERFlow.toggleTask(${i})" style="width:16px;height:16px;" />
        <span>${escapeHtml(tk.text)}</span>
      </label>
      <button class="btn btn-sm" onclick="ERFlow.removeTask(${i})">🗑</button>
    </div>`).join("");
}

async function addTaskToCurrent() {
  const inp = document.getElementById("newTaskInput");
  const txt = inp.value.trim();
  if (!txt) return;
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  p.tasks = p.tasks || [];
  p.tasks.push({ id: "t-" + Date.now(), text: txt, done: false });
  inp.value = "";
  renderDetailTasks(p);
  renderDetailHandover(p);
  renderBoard();
  await persistPatientChange(p);
}

async function toggleTask(index) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p || !p.tasks[index]) return;
  p.tasks[index].done = !p.tasks[index].done;
  renderDetailTasks(p);
  renderDetailHandover(p);
  renderBoard();
  await persistPatientChange(p);
}

async function removeTask(index) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  p.tasks.splice(index, 1);
  renderDetailTasks(p);
  renderDetailHandover(p);
  renderBoard();
  await persistPatientChange(p);
}

async function deleteCurrentPatient() {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  const q = lang === "ar" ? `هل تريد إزالة الحالة ${p.bed} من اللوحة؟` : `Remove ${p.bed} from active board?`;
  if (!confirm(q)) return;
  patients = patients.filter((x) => x.id !== selectedPatientId);
  closeModal("detailModal");
  renderBoard();
  showToast((lang === "ar" ? "تمت إزالة " : "Removed ") + p.bed);
  await persistPatientDelete(p.id);
}

// ===================== HANDOVER & REPORTS =====================
function setHandoverMode(mode) {
  handoverMode = mode;
  document.querySelectorAll("#handoverModeBar .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  const p = patients.find((x) => x.id === selectedPatientId);
  if (p) renderDetailHandover(p);
}

function setHandoverLang(hLang) {
  handoverLang = hLang;
  document.querySelectorAll("#handoverLangBar .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.hlang === hLang));
  const p = patients.find((x) => x.id === selectedPatientId);
  if (p) renderDetailHandover(p);
}

function renderDetailHandover(p) {
  document.getElementById("sbarOutput").value = buildPatientHandover(p, handoverMode, handoverLang, getGuideLabelByLang);
}

function printCurrentHandover() {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  const txt = document.getElementById("sbarOutput").value;
  printClinicalReport(`Handover — ${p.bed}`, txt, handoverLang === "mix" ? "rtl" : "ltr");
}

function exportShiftReport() {
  activeReportPatients = null;
  activeReportTitle = "";
  document.getElementById("reportModalHeading").textContent = t("reportModalTitle");
  renderShiftReportText();
  openModal("reportModal");
}

function setShiftReportMode(m) {
  shiftReportMode = m;
  document.querySelectorAll("#shiftModeBar .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.smode === m));
  renderShiftReportText();
}

function setShiftReportLang(l) {
  shiftReportLang = l;
  document.querySelectorAll("#shiftLangBar .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.slang === l));
  renderShiftReportText();
}

function renderShiftReportText() {
  const list = activeReportPatients || patients;
  document.getElementById("shiftReportText").value = buildShiftReport(list, shiftReportMode, shiftReportLang, getGuideLabelByLang, activeReportTitle);
}

function printShiftReport() {
  const txt = document.getElementById("shiftReportText").value;
  printClinicalReport(activeReportTitle || t("reportModalTitle"), txt, shiftReportLang === "mix" ? "rtl" : "ltr");
}

// ===================== SHIFT ARCHIVES & ANALYTICS =====================
function openArchivesModal() {
  const nowStr = new Date().toLocaleDateString(lang === "ar" ? "ar-SA" : "en-US", { year: "numeric", month: "short", day: "numeric" });
  const inp = document.getElementById("archiveTitleInput");
  if (!inp.value) inp.value = (lang === "ar" ? "مناوبة الطوارئ — " : "ER Shift — ") + nowStr;
  renderArchivesList();
  openModal("archivesModal");
}

async function archiveCurrentShift(clearAfter = false) {
  if (!patients.length) {
    showToast(lang === "ar" ? "لا توجد حالات حالية لأرشفتها" : "No active patients to archive");
    return;
  }
  const titleInp = document.getElementById("archiveTitleInput").value.trim();
  const now = Date.now();
  const stats = computeShiftAnalytics(patients);
  const archive = {
    id: "arch-" + now,
    title: titleInp || (lang === "ar" ? "مناوبة الطوارئ" : "ER Shift"),
    archivedAt: now,
    patientCount: patients.length,
    counts: { red: stats.counts.red, yellow: stats.counts.yellow, green: stats.counts.green, gray: stats.counts.gray },
    avgNews2: stats.avgNews2,
    summary: patients.map((p) => `${p.bed} (${p.status}${p.workingDx ? " - " + p.workingDx : ""})`).join(" | "),
    patients: JSON.parse(JSON.stringify(patients))
  };

  shiftArchives.unshift(archive);
  await localDB.saveArchive(archive);
  if (cloudUser) {
    cloudSaveArchive(archive).catch(() => updateSyncBadge("error"));
  }

  if (clearAfter) {
    const oldIds = patients.map((p) => p.id);
    patients = [];
    await localDB.replaceAllPatients([]);
    if (cloudUser) {
      oldIds.forEach((id) => cloudDeletePatient(id).catch(() => {}));
    }
    renderBoard();
  }

  document.getElementById("archiveTitleInput").value = "";
  renderArchivesList();
  showToast(lang === "ar" ? "✅ تمت أرشفة المناوبة بنجاح" : "✅ Shift archived successfully");
}

function renderArchivesList() {
  document.getElementById("archivesCountSpan").textContent = shiftArchives.length;
  const cont = document.getElementById("archivesListContainer");
  if (!shiftArchives.length) {
    cont.innerHTML = `<div style="font-size:12.5px;color:var(--text-muted);padding:12px 0;">${t("noArchivesHint")}</div>`;
    return;
  }
  const locale = lang === "ar" ? "ar-SA" : "en-US";
  cont.innerHTML = shiftArchives.map((a) => {
    const dt = new Date(a.archivedAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
    return `
      <div class="archive-card">
        <div class="archive-head">
          <div>
            <div class="archive-title">📦 ${escapeHtml(a.title)}</div>
            <div class="archive-meta">${dt} • ${a.patientCount} ${lang === "ar" ? "مريض" : "patients"} • Mean NEWS2: ${a.avgNews2 ?? "-"}</div>
          </div>
          <div class="chips-row">
            <span class="chip red">🔴 ${a.counts?.red || 0}</span>
            <span class="chip yellow">🟡 ${a.counts?.yellow || 0}</span>
            <span class="chip green">🟢 ${a.counts?.green || 0}</span>
            <span class="chip">⚪ ${a.counts?.gray || 0}</span>
          </div>
        </div>
        <div style="font-size:12px;color:var(--text-muted);">${escapeHtml((a.summary || "").slice(0, 220))}${(a.summary || "").length > 220 ? "..." : ""}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" onclick="ERFlow.viewArchiveHandover('${a.id}')">${t("btnArchiveHandover")}</button>
          <button class="btn btn-sm" onclick="ERFlow.printArchiveReport('${a.id}')">${t("btnArchivePrint")}</button>
          <button class="btn btn-sm" onclick="ERFlow.exportArchiveCsv('${a.id}')">${t("btnArchiveCsv")}</button>
          <button class="btn btn-sm btn-success" onclick="ERFlow.restoreArchive('${a.id}')">${t("btnRestoreArchive")}</button>
          <button class="btn btn-sm btn-danger" onclick="ERFlow.deleteArchive('${a.id}')">🗑</button>
        </div>
      </div>`;
  }).join("");
}

function viewArchiveHandover(id) {
  const a = shiftArchives.find((x) => x.id === id);
  if (!a) return;
  activeReportPatients = a.patients || [];
  activeReportTitle = a.title;
  document.getElementById("reportModalHeading").textContent = `📦 ${a.title}`;
  renderShiftReportText();
  closeModal("archivesModal");
  openModal("reportModal");
}

function printArchiveReport(id) {
  const a = shiftArchives.find((x) => x.id === id);
  if (!a) return;
  printFormattedShiftSheet(a.patients || [], getGuideLabelByLang, lang, a.title);
}

function exportArchiveCsv(id) {
  const a = shiftArchives.find((x) => x.id === id);
  if (!a) return;
  exportPatientsCsv(a.patients || [], getGuideLabelByLang, "er-flow-archive");
  showToast(lang === "ar" ? "تم تنزيل ملف CSV" : "CSV downloaded");
}

async function restoreArchive(id) {
  const a = shiftArchives.find((x) => x.id === id);
  if (!a) return;
  const q = lang === "ar"
    ? `استعادة ${a.patientCount} حالة من «${a.title}» إلى اللوحة الحالية؟`
    : `Restore ${a.patientCount} patients from "${a.title}" to active board?`;
  if (!confirm(q)) return;

  const restored = (a.patients || []).map((p) => ({ ...p, updatedAt: Date.now() }));
  patients = restored;
  await localDB.replaceAllPatients(patients);
  if (cloudUser) {
    updateSyncBadge("syncing");
    cloudUpsertPatients(patients)
      .then(() => updateSyncBadge(navigator.onLine ? "connected" : "offline"))
      .catch(() => updateSyncBadge("error"));
  }
  closeModal("archivesModal");
  renderBoard();
  showToast(lang === "ar" ? "تمت استعادة المناوبة للوحة" : "Shift restored to active board");
}

async function deleteArchive(id) {
  if (!confirm(lang === "ar" ? "حذف هذه المناوبة من الأرشيف؟" : "Delete this archived shift?")) return;
  shiftArchives = shiftArchives.filter((x) => x.id !== id);
  await localDB.deleteArchive(id);
  if (cloudUser) cloudDeleteArchive(id).catch(() => {});
  renderArchivesList();
}

// ===================== CUSTOM DISEASE TEMPLATES & BUILT-IN GUIDE SEARCH =====================
function openTemplatesModal() {
  renderCustomTemplatesList();
  renderBuiltinGuidesBrowser();
  openModal("templatesModal");
}

function renderBuiltinGuidesBrowser() {
  const cont = document.getElementById("builtinGuidesList");
  if (!cont) return;
  const q = (document.getElementById("builtinGuideSearch")?.value || "").trim().toLowerCase();
  const entries = Object.entries(BUILTIN_GUIDES).filter(([k, g]) => {
    if (!q) return true;
    const blob = [
      k, g.name?.ar, g.name?.en,
      ...(g.redFlags?.ar || []), ...(g.redFlags?.en || []),
      ...(g.orders?.ar || []), ...(g.orders?.en || []),
      ...(g.ddx || [])
    ].join(" ").toLowerCase();
    return blob.includes(q);
  });

  if (!entries.length) {
    cont.innerHTML = `<div style="font-size:12.5px;color:var(--text-muted);padding:10px 0;">${lang === "ar" ? "لا توجد نتائج مطابقة" : "No matching guides"}</div>`;
    return;
  }

  cont.innerHTML = entries.map(([k, g]) => {
    const isCustomized = !!customTemplates[k];
    return `
      <div class="guide-browser-item">
        <div>
          <b>${escapeHtml(g.name[lang] || g.name.ar)}</b>
          ${isCustomized ? `<span class="chip purple">${lang === "ar" ? "⭐ مخصّص" : "⭐ Customized"}</span>` : ""}
          <div style="font-size:11px;color:var(--text-muted);">
            Red Flags: ${(g.redFlags?.[lang] || []).length} • Orders: ${(g.orders?.[lang] || []).length} • DDx: ${(g.ddx || []).length}
          </div>
        </div>
        <button class="btn btn-sm" onclick="ERFlow.customizeBuiltinGuide('${escapeAttr(k)}')">
          ✏️ ${lang === "ar" ? "تخصيص لمستشفاي" : "Customize"}
        </button>
      </div>`;
  }).join("");
}

function customizeBuiltinGuide(key) {
  const src = customTemplates[key] || BUILTIN_GUIDES[key];
  if (!src) return;
  document.getElementById("ctEditKey").value = key;
  document.getElementById("ctNameAr").value = src.name?.ar || "";
  document.getElementById("ctNameEn").value = src.name?.en || "";
  document.getElementById("ctRedFlags").value = (src.redFlags?.[lang] || src.redFlags?.ar || []).join("\n");
  document.getElementById("ctHistory").value = (src.history?.[lang] || src.history?.ar || []).join("\n");
  document.getElementById("ctExam").value = (src.exam?.[lang] || src.exam?.ar || []).join("\n");
  document.getElementById("ctDdx").value = (src.ddx || []).join(", ");
  document.getElementById("ctOrders").value = (src.orders?.[lang] || src.orders?.ar || []).join("\n");
  document.querySelector("#templatesModal .modal-body")?.scrollTo({ top: 0, behavior: "smooth" });
  showToast(lang === "ar" ? "تم تحميل الدليل للتعديل وحفظه كبروتوكولك الخاص" : "Loaded guide into editor — save to apply your custom protocol");
}

function splitLines(txt) {
  return String(txt || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

async function saveCustomTemplate() {
  const nameAr = document.getElementById("ctNameAr").value.trim();
  const nameEn = document.getElementById("ctNameEn").value.trim();
  if (!nameAr && !nameEn) {
    showToast(lang === "ar" ? "أدخل اسم المرض بالعربية أو الإنجليزية" : "Enter disease name");
    return;
  }
  const editKey = document.getElementById("ctEditKey").value.trim();
  const key = editKey || ("custom_" + Date.now());
  const rf = splitLines(document.getElementById("ctRedFlags").value);
  const hx = splitLines(document.getElementById("ctHistory").value);
  const ex = splitLines(document.getElementById("ctExam").value);
  const ddx = String(document.getElementById("ctDdx").value || "").split(/[\n,،]+/).map((s) => s.trim()).filter(Boolean);
  const ord = splitLines(document.getElementById("ctOrders").value);

  const tpl = normalizeTemplateObj({
    key, nameAr: nameAr || nameEn, nameEn: nameEn || nameAr,
    redFlags: rf, history: hx, exam: ex, ddx, orders: ord, updatedAt: Date.now()
  });

  customTemplates[key] = tpl;
  populateComplaintSelects();
  resetCustomTemplateForm();
  renderCustomTemplatesList();
  showToast(t("toastTplSaved"));

  const flat = templateToStorage(tpl);
  await localDB.saveTemplate(flat);
  if (cloudUser) cloudSaveTemplate(flat).catch(() => updateSyncBadge("error"));
}

function editCustomTemplate(key) {
  const g = customTemplates[key];
  if (!g) return;
  document.getElementById("ctEditKey").value = key;
  document.getElementById("ctNameAr").value = g.name.ar || "";
  document.getElementById("ctNameEn").value = g.name.en || "";
  document.getElementById("ctRedFlags").value = (g.redFlags.ar || []).join("\n");
  document.getElementById("ctHistory").value = (g.history.ar || []).join("\n");
  document.getElementById("ctExam").value = (g.exam.ar || []).join("\n");
  document.getElementById("ctDdx").value = (g.ddx || []).join(", ");
  document.getElementById("ctOrders").value = (g.orders.ar || []).join("\n");
}

async function deleteCustomTemplate(key) {
  if (!confirm(lang === "ar" ? "حذف هذا القالب الخاص؟" : "Delete this custom template?")) return;
  delete customTemplates[key];
  populateComplaintSelects();
  renderCustomTemplatesList();
  showToast(t("toastTplDeleted"));
  await localDB.deleteTemplate(key);
  if (cloudUser) cloudDeleteTemplate(key).catch(() => {});
}

function resetCustomTemplateForm() {
  ["ctEditKey", "ctNameAr", "ctNameEn", "ctRedFlags", "ctHistory", "ctExam", "ctDdx", "ctOrders"].forEach((id) => {
    document.getElementById(id).value = "";
  });
}

function renderCustomTemplatesList() {
  const keys = Object.keys(customTemplates);
  document.getElementById("customCountSpan").textContent = keys.length;
  const cont = document.getElementById("customTemplatesList");
  if (!keys.length) {
    cont.innerHTML = `<div style="font-size:12.5px;color:var(--text-muted);padding:10px 0;">${t("noCustomTpls")}</div>`;
    return;
  }
  cont.innerHTML = keys.map((k) => {
    const g = customTemplates[k];
    return `<div class="task-row">
      <div>
        <b>⭐ ${escapeHtml(g.name.ar)}</b> <small style="color:var(--text-muted);">(${escapeHtml(g.name.en)})</small>
        <div style="font-size:11.5px;color:var(--text-muted);">Red Flags: ${(g.redFlags.ar || []).length} • Hx: ${(g.history.ar || []).length} • Orders: ${(g.orders.ar || []).length}</div>
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn btn-sm" onclick="ERFlow.editCustomTemplate('${escapeAttr(k)}')">✏️ ${t("btnEdit")}</button>
        <button class="btn btn-sm btn-danger" onclick="ERFlow.deleteCustomTemplate('${escapeAttr(k)}')">🗑</button>
      </div>
    </div>`;
  }).join("");
}

// ===================== CUSTOM GOOGLE ACCOUNTS MANAGER (LOCAL-ONLY) =====================
const GOOGLE_ACCOUNTS_KEY = "er_flow_saved_google_accounts_v1";
const GOOGLE_ACCOUNTS_LOCK_KEY = "er_flow_google_accounts_lock_v1";

function loadSavedGoogleAccounts() {
  try {
    const raw = localStorage.getItem(GOOGLE_ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((a) => a && typeof a.email === "string" && a.email.includes("@")) : [];
  } catch {
    return [];
  }
}

function saveSavedGoogleAccounts(list) {
  try {
    localStorage.setItem(GOOGLE_ACCOUNTS_KEY, JSON.stringify((list || []).slice(0, 20)));
  } catch {}
}

function isGoogleAccountLockEnabled() {
  try { return localStorage.getItem(GOOGLE_ACCOUNTS_LOCK_KEY) === "1"; } catch { return false; }
}

function toggleGoogleAccountLock(enabled) {
  const list = loadSavedGoogleAccounts();
  if (enabled && !list.length) {
    const cb = document.getElementById("gAccLockCheckbox");
    if (cb) cb.checked = false;
    showToast(lang === "de"
      ? "⚠️ Füge zuerst mindestens ein Google-Konto hinzu"
      : (lang === "ar" ? "⚠️ أضف حساب Google واحداً على الأقل أولاً قبل تفعيل القفل" : "⚠️ Add at least one Google account first before enabling lock"));
    return;
  }
  try { localStorage.setItem(GOOGLE_ACCOUNTS_LOCK_KEY, enabled ? "1" : "0"); } catch {}
  showToast(enabled
    ? (lang === "de" ? "🔒 Anmeldung auf deine gewählten Konten beschränkt" : (lang === "ar" ? "🔒 تم قصر الدخول على حسابات Google التي حددتها" : "🔒 Restricted sign-in to your chosen Google accounts"))
    : (lang === "de" ? "🔓 Kontobeschränkung aufgehoben" : (lang === "ar" ? "🔓 تم إلغاء تقييد الحسابات" : "🔓 Account restriction disabled")));
}

function addSavedGoogleAccount(prefillEmail = "", prefillLabel = "", silent = false) {
  const emailInp = document.getElementById("gAccEmailInput");
  const labelInp = document.getElementById("gAccLabelInput");
  const email = String(prefillEmail || emailInp?.value || "").trim().toLowerCase();
  const label = String(prefillLabel || labelInp?.value || "").trim().slice(0, 48);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    if (!silent) {
      showToast(lang === "de"
        ? "⚠️ Bitte gültige Google-E-Mail-Adresse eingeben"
        : (lang === "ar" ? "⚠️ أدخل بريداً إلكترونياً صحيحاً لحساب Google" : "⚠️ Please enter a valid Google email address"));
    }
    return;
  }

  const list = loadSavedGoogleAccounts();
  const existing = list.find((a) => a.email.toLowerCase() === email);
  if (existing) {
    if (label) existing.label = label;
  } else {
    list.unshift({ email, label: label || email.split("@")[0], addedAt: Date.now() });
  }
  saveSavedGoogleAccounts(list);
  if (!prefillEmail && emailInp) emailInp.value = "";
  if (!prefillLabel && labelInp) labelInp.value = "";
  renderSavedGoogleAccounts();
  if (!silent) {
    showToast(lang === "de"
      ? `✅ Konto ${email} hinzugefügt`
      : (lang === "ar" ? `✅ تمت إضافة الحساب ${email} لقائمتك` : `✅ Added ${email} to your Google accounts`));
  }
}

function removeSavedGoogleAccount(email) {
  const target = String(email || "").toLowerCase();
  const next = loadSavedGoogleAccounts().filter((a) => a.email.toLowerCase() !== target);
  saveSavedGoogleAccounts(next);
  if (!next.length) {
    try { localStorage.setItem(GOOGLE_ACCOUNTS_LOCK_KEY, "0"); } catch {}
  }
  renderSavedGoogleAccounts();
  showToast(lang === "de" ? "Konto entfernt" : (lang === "ar" ? "تمت إزالة الحساب من القائمة" : "Account removed from list"));
}

function renderSavedGoogleAccounts() {
  const cont = document.getElementById("savedGoogleAccountsList");
  const cb = document.getElementById("gAccLockCheckbox");
  if (cb) cb.checked = isGoogleAccountLockEnabled();
  if (!cont) return;

  const list = loadSavedGoogleAccounts();
  const activeEmail = (cloudUser?.email || "").toLowerCase();

  if (!list.length) {
    cont.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:6px 2px;">
      ${lang === "de"
        ? "Noch keine Google-Konten gespeichert — füge oben deine gewünschte E-Mail hinzu."
        : (lang === "ar"
          ? "لم تضف حسابات Google مخصصة بعد — أضف بريدك أعلاه للدخول والتبديل السريع."
          : "No custom Google accounts added yet — add your preferred Google email above.")}
    </div>`;
    return;
  }

  cont.innerHTML = list.map((acc) => {
    const isActive = activeEmail && activeEmail === acc.email.toLowerCase();
    const activeLbl = lang === "de" ? "✅ Aktiv" : (lang === "ar" ? "✅ متصل الآن" : "✅ Active");
    const useLbl = lang === "de" ? "🔐 Anmelden" : (lang === "ar" ? "🔐 دخول بهذا الحساب" : "🔐 Sign In");
    return `
      <div class="g-acct-row ${isActive ? "active-acct" : ""}">
        <div class="g-acct-meta">
          <div class="g-acct-label">
            👤 ${escapeHtml(acc.label || acc.email.split("@")[0])}
            ${isActive ? `<span class="chip green" style="margin-inline-start:6px;">${activeLbl}</span>` : ""}
          </div>
          <div class="g-acct-email">${escapeHtml(acc.email)}</div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          ${!isActive ? `<button type="button" class="btn btn-sm btn-primary" onclick="ERFlow.handleGoogleSignIn('${escapeAttr(acc.email)}')">${useLbl}</button>` : ""}
          <button type="button" class="btn btn-sm btn-danger" onclick="ERFlow.removeSavedGoogleAccount('${escapeAttr(acc.email)}')" title="Remove">🗑</button>
        </div>
      </div>`;
  }).join("");
}

// ===================== CLOUD SYNC (FIREBASE AUTH + FIRESTORE) & BACKUP =====================
function openCloudModal() {
  renderCloudAuthUI();
  renderSavedGoogleAccounts();
  document.getElementById("cloudStatusMsg").textContent = "";
  openModal("cloudModal");
}

function renderCloudAuthUI() {
  const area = document.getElementById("cloudAuthArea");
  const fbBox = document.getElementById("cloudStandaloneFallback");
  const fbLink = document.getElementById("cloudStandaloneLink");
  renderSavedGoogleAccounts();
  if (!area) return;

  if (fbLink) fbLink.href = getStandaloneBrowserUrl();
  if (fbBox) fbBox.style.display = isEmbeddedPreview() ? "block" : "none";

  if (!isFirebaseReady()) {
    area.innerHTML = `<div style="font-size:12.5px;color:var(--yellow);font-weight:700;">
      ⚠️ ${lang === "de" ? "Lokaler Modus (IndexedDB — Firebase nicht verfügbar)." : (lang === "ar" ? "التطبيق يعمل حالياً في الوضع المحلي (IndexedDB فقط) لعدم توفر اتصال Firebase." : "Running in local IndexedDB-only mode (Firebase unavailable).")}
    </div>`;
    return;
  }

  if (cloudUser) {
    let subBannerHtml = "";
    if (!isCurrentUserAdmin && currentUserExpiresAt > 0) {
      const info = formatSubRemaining(currentUserExpiresAt);
      const waHref = buildRenewalWhatsappHref(cloudUser.email || "", false);
      subBannerHtml = `
        <div class="sub-status-banner ${info.daysLeft <= 5 ? "soon" : ""}">
          <span>⏳ ${escapeHtml(info.label)} (${escapeHtml(formatShortDate(currentUserExpiresAt))})</span>
          <a href="${escapeAttr(waHref)}" target="_blank" rel="noopener noreferrer" style="margin-inline-start:8px;color:var(--primary);text-decoration:underline;">💬 ${lang === "ar" ? "تجديد عبر واتساب" : "Renew via WhatsApp"}</a>
        </div>`;
    }
    area.innerHTML = `
      <div class="auth-user-card">
        <div class="auth-user-info">
          ${cloudUser.photoURL ? `<img class="auth-avatar" src="${escapeHtml(cloudUser.photoURL)}" alt="avatar" referrerpolicy="no-referrer" />` : `<div class="auth-avatar" style="display:grid;place-items:center;background:var(--primary);color:#fff;font-weight:900;">${escapeHtml((cloudUser.displayName || "D")[0])}</div>`}
          <div>
            <div style="font-size:13.5px;font-weight:800;">${escapeHtml(cloudUser.displayName || cloudUser.email)} ${isCurrentUserAdmin ? `<span class="chip yellow" style="margin-inline-start:4px;">👑 Admin</span>` : ""}</div>
            <div style="font-size:11.5px;color:var(--text-muted);" dir="ltr">${escapeHtml(cloudUser.email || "")} • Firestore Isolated</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${isCurrentUserAdmin ? `<button class="btn btn-sm btn-admin" onclick="ERFlow.closeModal('cloudModal'); ERFlow.openAdminModal()">${t("btnAdminPanel")}</button>` : ""}
          <button class="btn btn-sm btn-primary" onclick="ERFlow.forceCloudSync()">${t("btnForceSync")}</button>
          <button class="btn btn-sm btn-danger" onclick="ERFlow.handleSignOut()">🚪 ${t("btnSignOut")}</button>
        </div>
      </div>${subBannerHtml}`;
  } else {
    area.innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button class="btn btn-primary" onclick="ERFlow.handleGoogleSignIn('')">${t("btnSignInGoogle")}</button>
      </div>`;
  }
}

// ===================== v5.1 SPLASH, INVITE-ONLY GATE, SUBSCRIPTIONS & ADMIN PANEL =====================
function formatShortDate(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleDateString(lang === "ar" ? "ar-SA" : (lang === "de" ? "de-DE" : "en-GB"), {
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

function formatSubRemaining(expiresAt) {
  const exp = Number(expiresAt || 0);
  if (!exp) {
    return { expired: false, unlimited: true, daysLeft: Infinity, tone: "green", label: t("adminUnlimitedBadge") };
  }
  const diffMs = exp - Date.now();
  if (diffMs <= 0) {
    const overdueDays = Math.max(1, Math.floor(Math.abs(diffMs) / MS_PER_DAY));
    const label = lang === "de"
      ? `⏳ Abgelaufen vor ${overdueDays} T.`
      : (lang === "ar" ? `⏳ منتهي منذ ${overdueDays} يوم` : `⏳ Expired ${overdueDays}d ago`);
    return { expired: true, unlimited: false, daysLeft: -overdueDays, tone: "red", label };
  }
  const daysLeft = Math.max(1, Math.ceil(diffMs / MS_PER_DAY));
  const tone = daysLeft <= 5 ? "yellow" : "green";
  const label = lang === "de"
    ? `${daysLeft <= 5 ? "⚠️" : "✅"} Noch ${daysLeft} Tage`
    : (lang === "ar" ? `${daysLeft <= 5 ? "⚠️" : "✅"} متبقي ${daysLeft} يوم` : `${daysLeft <= 5 ? "⚠️" : "✅"} ${daysLeft}d left`);
  return { expired: false, unlimited: false, daysLeft, tone, label };
}

function buildRenewalWhatsappHref(userEmail, isExpired = true) {
  const mail = String(userEmail || "").trim();
  const text = lang === "de"
    ? (isExpired
      ? `Hallo Dr. Amgad, mein ER-Flow Triage Abo ist abgelaufen und ich möchte es verlängern. Meine E-Mail: ${mail}`
      : `Hallo Dr. Amgad, ich möchte meinen ER-Flow Triage Zugang aktivieren/verlängern. Meine E-Mail: ${mail}`)
    : (lang === "ar"
      ? (isExpired
        ? `السلام عليكم د. أمجد، انتهى اشتراكي في تطبيق ER-Flow Triage وأرغب في تجديد الاشتراك.\nبريدي الإلكتروني: ${mail}`
        : `السلام عليكم د. أمجد، أرغب في تفعيل/تجديد حسابي في تطبيق ER-Flow Triage.\nبريدي الإلكتروني: ${mail}`)
      : (isExpired
        ? `Hello Dr. Amgad, my ER-Flow Triage subscription has expired and I would like to renew it. My email: ${mail}`
        : `Hello Dr. Amgad, I would like to activate/renew my ER-Flow Triage account. My email: ${mail}`));
  return `https://wa.me/${SUPPORT_CONTACT.whatsappWa}?text=${encodeURIComponent(text)}`;
}

function setAuthLocked(locked) {
  document.body.classList.toggle("auth-locked", !!locked);
  const showAdmin = !locked && isCurrentUserAdmin;
  const adminBtn = document.getElementById("adminPanelBtn");
  if (adminBtn) adminBtn.style.display = showAdmin ? "inline-flex" : "none";
  const adminMenuItem = document.getElementById("adminPanelMenuItem");
  if (adminMenuItem) adminMenuItem.style.display = showAdmin ? "flex" : "none";

  const gateFb = document.getElementById("gateStandaloneFallback");
  const gateLink = document.getElementById("gateStandaloneLink");
  if (gateLink) gateLink.href = getStandaloneBrowserUrl();
  if (gateFb) gateFb.style.display = isEmbeddedPreview() ? "block" : "none";
}

function maybeHideSplash(force = false) {
  if (splashDismissed) return;
  if (!authResolved && !force) return;
  if (!splashMinElapsed && !force) return;
  splashDismissed = true;
  const el = document.getElementById("brandSplashScreen");
  if (el) {
    el.classList.add("splash-hidden");
    setTimeout(() => {
      if (el.classList.contains("splash-hidden")) {
        el.style.display = "none";
      }
    }, 440);
  }
}

function dismissSplash() {
  maybeHideSplash(true);
}

function setGateStatus(text = "", color = "var(--text-muted)") {
  const el = document.getElementById("gateStatusMsg");
  if (!el) return;
  el.style.color = color;
  el.textContent = text;
}

function clearGateDenied() {
  lastDeniedEmail = "";
  const card = document.getElementById("gateDeniedCard");
  if (card) card.style.display = "none";
  const expEl = document.getElementById("gateDeniedExpiry");
  if (expEl) expEl.style.display = "none";
  setGateStatus("");
}

function showGateDenied(email, reason = "not_invited", expiresAt = 0) {
  lastDeniedEmail = String(email || "").trim();
  const card = document.getElementById("gateDeniedCard");
  const titleEl = document.getElementById("gateDeniedTitle");
  const emailEl = document.getElementById("gateDeniedEmail");
  const expEl = document.getElementById("gateDeniedExpiry");
  const descEl = document.getElementById("gateDeniedDesc");
  const waLink = document.getElementById("gateWhatsappLink");
  const emailLink = document.getElementById("gateEmailLink");
  const contactBox = document.getElementById("gateContactBox");
  if (!card) return;

  const isExpired = reason === "expired";
  if (isExpired) {
    if (titleEl) titleEl.textContent = t("gateExpiredTitle");
    if (descEl) descEl.textContent = t("gateExpiredDesc");
  } else if (reason === "paused") {
    if (titleEl) titleEl.textContent = t("gatePausedTitle");
    if (descEl) descEl.textContent = t("gatePausedDesc");
  } else if (reason === "offline_unverified") {
    if (titleEl) titleEl.textContent = t("gateOfflineTitle");
    if (descEl) descEl.textContent = t("gateOfflineDesc");
  } else {
    if (titleEl) titleEl.textContent = t("gateDeniedTitle");
    if (descEl) descEl.textContent = t("gateDeniedDesc");
  }

  if (emailEl) {
    emailEl.textContent = lastDeniedEmail || "-";
    emailEl.style.display = lastDeniedEmail ? "inline-block" : "none";
  }
  if (expEl) {
    if (isExpired && expiresAt > 0) {
      expEl.textContent = lang === "de"
        ? `📅 Abgelaufen am: ${formatShortDate(expiresAt)}`
        : (lang === "ar" ? `📅 انتهى الاشتراك بتاريخ: ${formatShortDate(expiresAt)}` : `📅 Expired on: ${formatShortDate(expiresAt)}`);
      expEl.style.display = "block";
    } else {
      expEl.style.display = "none";
    }
  }
  if (contactBox) {
    contactBox.style.display = reason === "offline_unverified" ? "none" : "block";
  }
  if (waLink) {
    waLink.href = buildRenewalWhatsappHref(lastDeniedEmail, isExpired);
  }
  if (emailLink) {
    const subj = isExpired ? "ER-Flow Triage Subscription Renewal" : "ER-Flow Triage Access Request";
    const body = `Email: ${lastDeniedEmail}\nRequest: ${isExpired ? "Renew subscription" : "Activate access"}`;
    emailLink.href = `mailto:${SUPPORT_CONTACT.email}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
  }

  card.style.display = "block";
}

function copyDeniedEmail() {
  if (!lastDeniedEmail) return;
  copyText(
    lastDeniedEmail,
    lang === "de"
      ? `📋 Kopiert: ${lastDeniedEmail}`
      : (lang === "ar" ? `📋 تم نسخ بريدك (${lastDeniedEmail}) — أرسله للأدمن لتفعيله` : `📋 Copied (${lastDeniedEmail}) — share with Admin`)
  );
}

async function wipeLocalAccountState() {
  stopAdminListener();
  document.querySelectorAll(".modal-backdrop.open").forEach((m) => m.classList.remove("open"));
  closeSimpleMenu();
  patients = [];
  shiftArchives = [];
  customTemplates = {};
  selectedPatientId = null;
  activeReportPatients = null;
  currentUserExpiresAt = 0;
  await localDB.clearAllUserData();
  localStorage.removeItem(ACTIVE_UID_KEY);
  populateComplaintSelects();
  renderBoard();
}

const GATE_LAST_EMAIL_KEY = "er_flow_last_email_v1";
const GATE_RECENT_EMAILS_KEY = "er_flow_recent_emails_v1";

function getRememberedGateEmails() {
  const list = [];
  const add = (em) => {
    const clean = normalizeEmail(em || "");
    if (clean && clean.includes("@") && !list.includes(clean)) list.push(clean);
  };
  try {
    add(localStorage.getItem(GATE_LAST_EMAIL_KEY));
    const arr = JSON.parse(localStorage.getItem(GATE_RECENT_EMAILS_KEY) || "[]");
    if (Array.isArray(arr)) arr.forEach(add);
    const saved = JSON.parse(localStorage.getItem("er_flow_saved_google_accounts") || "[]");
    if (Array.isArray(saved)) saved.forEach((a) => add(a?.email));
  } catch {}
  return list.slice(0, 5);
}

function rememberGateEmail(email) {
  const clean = normalizeEmail(email || "");
  if (!clean || !clean.includes("@")) return;
  try {
    localStorage.setItem(GATE_LAST_EMAIL_KEY, clean);
    const prev = getRememberedGateEmails().filter((e) => e !== clean);
    localStorage.setItem(GATE_RECENT_EMAILS_KEY, JSON.stringify([clean, ...prev].slice(0, 5)));
  } catch {}
  renderGateEmailSuggestions(false);
}

function syncGateEmailClearBtn() {
  const inp = document.getElementById("gateEmailHint");
  const clearBtn = document.getElementById("gateEmailClearBtn");
  if (!clearBtn) return;
  clearBtn.style.display = (inp && inp.value.trim().length > 0) ? "inline-flex" : "none";
}

function clearGateEmail() {
  const inp = document.getElementById("gateEmailHint");
  if (inp) {
    inp.value = "";
    inp.focus();
  }
  syncGateEmailClearBtn();
}

function pickGateEmail(email) {
  const inp = document.getElementById("gateEmailHint");
  if (inp) {
    inp.value = String(email || "").trim();
    inp.focus();
  }
  syncGateEmailClearBtn();
}

function renderGateEmailSuggestions(autoFillLast = false) {
  try {
    const emails = getRememberedGateEmails();
    const dl = document.getElementById("gateEmailSuggestions");
    if (dl) {
      dl.innerHTML = emails.map((em) => `<option value="${escapeHtml(em)}"></option>`).join("");
    }
    const chips = document.getElementById("gateQuickEmailChips");
    if (chips) {
      if (emails.length > 0) {
        chips.style.display = "flex";
        chips.innerHTML = emails
          .map((em) => `<button type="button" class="gate-email-chip" onclick="ERFlow.pickGateEmail('${escapeAttr(em)}')">📧 ${escapeHtml(em)}</button>`)
          .join("");
      } else {
        chips.style.display = "none";
        chips.innerHTML = "";
      }
    }
    const inp = document.getElementById("gateEmailHint");
    if (autoFillLast && inp && !inp.value.trim() && emails.length > 0) {
      inp.value = emails[0];
    }
    syncGateEmailClearBtn();
  } catch (err) {
    console.warn("Gate email suggestions skipped:", err);
  }
}

function formatFriendlyAuthError(err) {
  const code = String(err?.code || "");
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return lang === "de"
      ? "Anmeldefenster wurde geschlossen. Bitte erneut versuchen."
      : (lang === "ar" ? "تم إغلاق نافذة تسجيل الدخول قبل الإكمال — اضغط الزر للمحاولة مرة أخرى." : "Sign-in window was closed before completing. Please try again.");
  }
  if (code === "auth/popup-blocked") {
    return lang === "de"
      ? "Pop-up blockiert — bitte Pop-ups erlauben oder im Browser öffnen."
      : (lang === "ar" ? "المتصفح منع النافذة المنبثقة — اسمح بالنوافذ المنبثقة أو افتح الرابط في متصفح مستقل." : "Popup blocked by browser — allow popups or open in a standalone browser.");
  }
  if (code === "auth/network-request-failed") {
    return lang === "de"
      ? "Netzwerkfehler bei Google-Anmeldung. Internetverbindung prüfen."
      : (lang === "ar" ? "تعذّر الاتصال بخوادم Google — تأكد من اتصال الإنترنت وحاول مرة أخرى." : "Network error connecting to Google — check your internet connection and retry.");
  }
  if (code === "auth/unauthorized-domain") {
    return lang === "de"
      ? "Diese Domain ist für Google-Anmeldung nicht freigegeben."
      : (lang === "ar" ? "هذا النطاق غير مفعّل لتسجيل الدخول — استخدم الرابط الرسمي https://er-flow-triage.cloud.run" : "This domain is not authorized for Google Sign-In — use https://er-flow-triage.cloud.run");
  }
  return err?.message || String(err);
}

async function handleGateSignIn(overrideHint = null) {
  const inp = document.getElementById("gateEmailHint");
  const hint = overrideHint !== null ? String(overrideHint).trim() : String(inp?.value || "").trim();
  if (hint && isValidEmailAddress(hint)) rememberGateEmail(hint);
  const btn = document.getElementById("gateSignInBtn");
  clearGateDenied();
  setGateStatus(
    lang === "de"
      ? "⏳ Google-Anmeldung wird geöffnet..."
      : (lang === "ar" ? "⏳ جاري فتح نافذة Google والتحقق من بريدك المصرّح به..." : "⏳ Opening Google Sign-In & verifying access..."),
    "var(--primary)"
  );
  if (btn) btn.disabled = true;
  try {
    const res = await signInWithGoogle(hint);
    if (res && res.pendingExternalAuth) {
      setGateStatus(
        lang === "de"
          ? "🌐 Bitte wählen Sie Ihr Google-Konto im Browser aus — die App öffnet danach automatisch."
          : (lang === "ar"
              ? "🌐 أكمل اختيار حساب Google في المتصفح المفتوح، ثم اضغط العودة للتطبيق لإكمال الدخول."
              : "🌐 Complete Google Sign-In in the opened browser, then return to the app."),
        "var(--primary)"
      );
    } else if (res && res.redirecting) {
      setGateStatus(
        lang === "de"
          ? "🔄 Weiterleitung zu Google..."
          : (lang === "ar" ? "🔄 جاري التحويل لصفحة تسجيل الدخول الآمنة من Google..." : "🔄 Redirecting to Google Sign-In..."),
        "var(--primary)"
      );
    }
  } catch (err) {
    const code = err?.code || "";
    setGateStatus("❌ " + formatFriendlyAuthError(err), "var(--red)");
    if (["auth/popup-blocked", "auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/unauthorized-domain"].includes(code)) {
      const fbBox = document.getElementById("gateStandaloneFallback");
      if (fbBox) fbBox.style.display = "block";
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

window.addEventListener("erflow-mobile-auth-completing", () => {
  setGateStatus(
    lang === "ar" ? "⏳ تم استلام حساب Google — جاري تأكيد الصلاحية وفتح لوحة المرضى..." : "⏳ Google account verified — loading your workspace...",
    "var(--primary)"
  );
});
window.addEventListener("erflow-mobile-auth-error", (ev) => {
  const msg = ev?.detail?.message || "Sign-in failed";
  setGateStatus("❌ " + msg, "var(--red)");
});
window.addEventListener("erflow-web-auth-error", (ev) => {
  const detail = ev?.detail || {};
  setGateStatus("❌ " + formatFriendlyAuthError(detail), "var(--red)");
});

function retryGateSignIn() {
  const inp = document.getElementById("gateEmailHint");
  if (inp) inp.value = "";
  syncGateEmailClearBtn();
  handleGateSignIn("");
}

function stopAdminListener() {
  if (unsubAdminUsers) {
    try { unsubAdminUsers(); } catch {}
    unsubAdminUsers = null;
  }
  adminAllowedUsers = [];
}

function adminOnRoleChange() {
  const role = document.getElementById("adminRoleSelect")?.value || "doctor";
  const box = document.getElementById("adminDurationBox");
  if (box) box.style.display = role === "admin" ? "none" : "block";
}

function adminOnUnitChange() {
  const unit = document.getElementById("adminDurationUnit")?.value || "days";
  const num = document.getElementById("adminDurationNum");
  if (num) num.style.display = unit === "unlimited" ? "none" : "inline-block";
}

function adminSetDurationPreset(num, unit) {
  const roleSel = document.getElementById("adminRoleSelect");
  if (roleSel && roleSel.value !== "doctor") {
    roleSel.value = "doctor";
    adminOnRoleChange();
  }
  const numEl = document.getElementById("adminDurationNum");
  const unitEl = document.getElementById("adminDurationUnit");
  if (numEl) numEl.value = String(num);
  if (unitEl) unitEl.value = unit;
  adminOnUnitChange();
}

function openAdminModal() {
  if (!isCurrentUserAdmin) {
    showToast(lang === "ar" ? "⛔ هذه اللوحة مخصصة للأدمن فقط" : "⛔ Admin access required");
    return;
  }
  const msg = document.getElementById("adminStatusMsg");
  if (msg) msg.textContent = "";
  adminOnRoleChange();
  adminOnUnitChange();
  openModal("adminModal");
  if (!unsubAdminUsers) {
    unsubAdminUsers = observeAllowedUsers(
      (list) => {
        adminAllowedUsers = list;
        renderAdminAllowedUsers();
      },
      (err) => {
        const m = document.getElementById("adminStatusMsg");
        if (m) { m.style.color = "var(--red)"; m.textContent = "❌ " + (err?.message || String(err)); }
      }
    );
  }
  renderAdminAllowedUsers();
}

function renderAdminAllowedUsers() {
  const statsEl = document.getElementById("adminStatsStrip");
  const listEl = document.getElementById("adminAllowedUsersList");
  if (!listEl) return;

  const now = Date.now();
  const currentLower = normalizeEmail(cloudUser?.email || "");
  let activeCount = 1; // Owner admin
  let expiredCount = 0;
  let adminCount = 1; // Owner admin

  adminAllowedUsers.forEach((u) => {
    const isAdm = u.role === "admin";
    if (isAdm) adminCount++;
    const isExp = !isAdm && Number(u.expiresAt || 0) > 0 && now >= Number(u.expiresAt);
    if (u.active !== false && !isExp) activeCount++;
    if (isExp) expiredCount++;
  });

  if (statsEl) {
    statsEl.innerHTML = `
      <div class="admin-stat-box">
        <div class="admin-stat-val">${adminAllowedUsers.length + 1}</div>
        <div class="admin-stat-lbl">${t("adminStatTotal")}</div>
      </div>
      <div class="admin-stat-box">
        <div class="admin-stat-val" style="color:var(--green);">${activeCount}</div>
        <div class="admin-stat-lbl">${t("adminStatActive")}</div>
      </div>
      <div class="admin-stat-box">
        <div class="admin-stat-val" style="color:var(--red);">${expiredCount}</div>
        <div class="admin-stat-lbl">${t("adminStatExpired")}</div>
      </div>
      <div class="admin-stat-box">
        <div class="admin-stat-val" style="color:#d97706;">${adminCount}</div>
        <div class="admin-stat-lbl">${t("adminStatAdmins")}</div>
      </div>`;
  }

  const ownerRow = `
    <div class="g-acct-row active-acct">
      <div class="g-acct-meta">
        <span class="g-acct-label">${t("adminOwnerBadge")}</span>
        <span class="g-acct-email">${escapeHtml(OWNER_ADMIN_EMAIL)}</span>
      </div>
      <div style="display:flex;gap:5px;align-items:center;">
        <span class="chip green">${t("adminUnlimitedBadge")}</span>
      </div>
    </div>`;

  if (!adminAllowedUsers.length) {
    listEl.innerHTML = ownerRow + `<div style="font-size:12.5px;color:var(--text-muted);padding:10px 4px;font-weight:700;">${t("adminEmptyList")}</div>`;
    return;
  }

  const rows = adminAllowedUsers.map((u, idx) => {
    const isActive = u.active !== false;
    const isAdm = u.role === "admin";
    const email = normalizeEmail(u.email || u.id);
    const label = u.label || email.split("@")[0];
    const subInfo = isAdm
      ? { expired: false, unlimited: true, tone: "green", label: t("adminUnlimitedBadge") }
      : formatSubRemaining(u.expiresAt || 0);
    const expDateStr = (!isAdm && Number(u.expiresAt || 0) > 0) ? formatShortDate(u.expiresAt) : "";
    const rowCls = !isActive
      ? "admin-row-paused"
      : (subInfo.expired ? "admin-row-expired" : "active-acct");
    const isSelf = email === currentLower;

    const statusBadge = !isActive
      ? `<span class="chip yellow">${t("adminPausedBadge")}</span>`
      : `<span class="chip ${subInfo.tone}">${escapeHtml(subInfo.label)}</span>`;
    const roleBadge = isAdm
      ? `<span class="chip yellow">${t("adminCoAdminBadge")}</span>`
      : `<span class="chip blue">${t("adminDoctorBadge")}</span>`;

    const renewControlsHtml = !isAdm ? `
      <button type="button" class="btn btn-sm btn-success" onclick="ERFlow.adminRenewMonthly('${escapeAttr(email)}')">${t("btnRenew31")}</button>
      <button type="button" class="btn btn-sm" onclick="ERFlow.adminToggleCustomRenew(${idx})">${t("btnCustomDuration")}</button>` : "";

    const inlineRenewBar = !isAdm ? `
      <div id="adminCustomRenew_${idx}" class="admin-renew-inline" style="display:none;">
        <input id="adminRenewNum_${idx}" type="number" min="1" max="3650" value="${Number(u.durationDays || 31) || 31}" class="admin-dur-num" style="width:76px;padding:5px 8px;" />
        <select id="adminRenewUnit_${idx}" class="admin-dur-unit" style="flex:0 1 135px;padding:5px 8px;">
          <option value="days">${t("adminUnitDays")}</option>
          <option value="months">${t("adminUnitMonths")}</option>
          <option value="years">${t("adminUnitYears")}</option>
          <option value="unlimited">${t("adminUnitUnlimited")}</option>
        </select>
        <button type="button" class="btn btn-sm btn-primary" onclick="ERFlow.adminApplyCustomRenew('${escapeAttr(email)}', ${idx})">${t("btnApplyDuration")}</button>
      </div>` : "";

    return `
      <div class="g-acct-row ${rowCls}">
        <div class="g-acct-meta">
          <span class="g-acct-label">${escapeHtml(label)} ${roleBadge} ${statusBadge}</span>
          <span class="g-acct-email">${escapeHtml(email)}${expDateStr ? ` • 📅 ${escapeHtml(expDateStr)}` : ""}</span>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
          ${renewControlsHtml}
          <button type="button" class="btn btn-sm btn-primary" onclick="ERFlow.copyAdminInviteMessage('${escapeAttr(email)}','${escapeAttr(label)}',${Number(u.expiresAt || 0)})">${t("btnAdminCopyInvite")}</button>
          ${!isSelf ? `<button type="button" class="btn btn-sm" onclick="ERFlow.adminToggleEmailActive('${escapeAttr(email)}', ${!isActive})">${isActive ? t("btnAdminPause") : t("btnAdminEnable")}</button>` : ""}
          ${!isSelf ? `<button type="button" class="btn btn-sm btn-danger" onclick="ERFlow.adminDeleteEmail('${escapeAttr(email)}')">${t("btnAdminRemove")}</button>` : ""}
        </div>
        ${inlineRenewBar}
      </div>`;
  }).join("");

  listEl.innerHTML = ownerRow + rows;
}

async function adminAddAllowedEmail() {
  if (!isCurrentUserAdmin) return;
  const emailInp = document.getElementById("adminEmailInput");
  const labelInp = document.getElementById("adminLabelInput");
  const roleSel = document.getElementById("adminRoleSelect");
  const durNumInp = document.getElementById("adminDurationNum");
  const durUnitSel = document.getElementById("adminDurationUnit");
  const msgEl = document.getElementById("adminStatusMsg");
  const btn = document.getElementById("adminAddBtn");

  const email = normalizeEmail(emailInp?.value || "");
  const label = String(labelInp?.value || "").trim().slice(0, 100);
  const role = roleSel?.value === "admin" ? "admin" : "doctor";
  const unit = durUnitSel?.value || "days";
  const amount = Number(durNumInp?.value || DEFAULT_SUBSCRIPTION_DAYS);
  const durationDays = role === "admin" ? 0 : computeDurationDays(amount, unit);

  if (!isValidEmailAddress(email)) {
    const err = lang === "de"
      ? "⚠️ Bitte gib eine gültige E-Mail-Adresse ein."
      : (lang === "ar" ? "⚠️ أدخل بريداً إلكترونياً صحيحاً (مثال: doctor@gmail.com)" : "⚠️ Enter a valid email address (e.g. doctor@gmail.com)");
    if (msgEl) { msgEl.style.color = "var(--red)"; msgEl.textContent = err; }
    showToast(err);
    return;
  }
  if (email === OWNER_ADMIN_EMAIL) {
    const info = lang === "ar" ? "✅ هذا هو بريد الأدمن الرئيسي ومفعّل تلقائياً دائماً." : "✅ Owner Admin email is always authorized.";
    if (msgEl) { msgEl.style.color = "var(--green)"; msgEl.textContent = info; }
    return;
  }

  if (btn) btn.disabled = true;
  if (msgEl) { msgEl.style.color = "var(--primary)"; msgEl.textContent = lang === "ar" ? "⏳ جاري الإضافة..." : "⏳ Saving..."; }
  try {
    const saved = await adminSaveAllowedUser({ email, label, role, active: true, durationDays, extendFromExisting: false });
    if (emailInp) emailInp.value = "";
    if (labelInp) labelInp.value = "";
    const expStr = saved.expiresAt > 0 ? ` (${formatShortDate(saved.expiresAt)})` : "";
    const ok = role === "admin"
      ? (lang === "ar" ? `👑 تمت إضافة (${email}) كأدمن كامل الصلاحية!` : `👑 Added ${email} as Admin!`)
      : (lang === "ar" ? `✅ تم تفعيل (${email}) لمدة ${durationDays ? durationDays + " يوم" : "مفتوحة"}${expStr}!` : `✅ Authorized ${email}${expStr}!`);
    if (msgEl) { msgEl.style.color = "var(--green)"; msgEl.textContent = ok; }
    showToast(ok);
  } catch (err) {
    if (msgEl) { msgEl.style.color = "var(--red)"; msgEl.textContent = "❌ " + (err?.message || String(err)); }
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function adminRenewMonthly(email) {
  if (!isCurrentUserAdmin) return;
  try {
    const updated = await adminRenewAllowedUser(email, DEFAULT_SUBSCRIPTION_DAYS, { extendFromExisting: true });
    const dt = formatShortDate(updated.expiresAt);
    showToast(
      lang === "de"
        ? `🔄 +31 Tage verlängert für ${email} (bis ${dt})`
        : (lang === "ar" ? `🔄 تم تجديد اشتراك (${email}) لمدة 31 يوماً حتى ${dt}!` : `🔄 Renewed ${email} for 31 days (until ${dt})!`)
    );
  } catch (err) {
    showToast("❌ " + (err?.message || String(err)));
  }
}

function adminToggleCustomRenew(idx) {
  const el = document.getElementById(`adminCustomRenew_${idx}`);
  if (!el) return;
  el.style.display = el.style.display === "none" ? "flex" : "none";
}

async function adminApplyCustomRenew(email, idx) {
  if (!isCurrentUserAdmin) return;
  const numVal = Number(document.getElementById(`adminRenewNum_${idx}`)?.value || DEFAULT_SUBSCRIPTION_DAYS);
  const unitVal = document.getElementById(`adminRenewUnit_${idx}`)?.value || "days";
  const days = computeDurationDays(numVal, unitVal);
  try {
    const updated = await adminRenewAllowedUser(email, days, { extendFromExisting: false });
    const el = document.getElementById(`adminCustomRenew_${idx}`);
    if (el) el.style.display = "none";
    const info = updated.expiresAt > 0
      ? (lang === "ar" ? `✅ تم ضبط اشتراك (${email}) لمدة ${days} يوم (حتى ${formatShortDate(updated.expiresAt)})` : `✅ Updated ${email} for ${days}d (until ${formatShortDate(updated.expiresAt)})`)
      : (lang === "ar" ? `♾️ تم فتح اشتراك (${email}) بدون تاريخ انتهاء` : `♾️ Set ${email} to unlimited access`);
    showToast(info);
  } catch (err) {
    showToast("❌ " + (err?.message || String(err)));
  }
}

async function adminToggleEmailActive(email, nextActive) {
  if (!isCurrentUserAdmin) return;
  try {
    await adminSetAllowedUserActive(email, !!nextActive);
    showToast(
      nextActive
        ? (lang === "ar" ? `▶️ تم إعادة تفعيل (${email})` : `▶️ Enabled ${email}`)
        : (lang === "ar" ? `⏸️ تم إيقاف (${email}) مؤقتاً` : `⏸️ Paused ${email}`)
    );
  } catch (err) {
    showToast("❌ " + (err?.message || String(err)));
  }
}

async function adminDeleteEmail(email) {
  if (!isCurrentUserAdmin) return;
  const q = lang === "de"
    ? `Zugang für ${email} wirklich entfernen?`
    : (lang === "ar" ? `إزالة البريد (${email}) ومنعه من الدخول للتطبيق؟` : `Remove ${email} from the authorized list?`);
  if (!confirm(q)) return;
  try {
    await adminDeleteAllowedUser(email);
    showToast(lang === "ar" ? `🗑 تمت إزالة (${email}) من القائمة` : `🗑 Removed ${email}`);
  } catch (err) {
    showToast("❌ " + (err?.message || String(err)));
  }
}

function copyAdminInviteMessage(email, label, expiresAt = 0) {
  const url = "https://er-flow-triage.cloud.run/";
  const expLineAr = expiresAt > 0 ? `\n📅 ساري حتى تاريخ: ${formatShortDate(expiresAt)}` : "";
  const expLineEn = expiresAt > 0 ? `\n📅 Valid until: ${formatShortDate(expiresAt)}` : "";
  const txt = lang === "de"
    ? `Hallo ${label},\nDein Zugang zu ER-Flow Triage wurde freigeschaltet ✅\n\n🔗 Link: ${url}\n📧 Google-E-Mail: ${email}${expLineEn}\n📱 Support/Verlängerung WhatsApp: ${SUPPORT_CONTACT.whatsappDisplay}`
    : (lang === "ar"
      ? `مرحباً ${label} 👋\nتم تفعيل صلاحية دخولك إلى تطبيق ER-Flow Triage ✅\n\n🔗 رابط الموقع: ${url}\n📧 سجّل الدخول بحساب Google التالي: ${email}${expLineAr}\n📱 للتجديد أو الدعم (واتساب): ${SUPPORT_CONTACT.whatsappDisplay}\n\n🔒 ملاحظة: حسابك ومرضاك معزولون 100% ولا يظهرون لأي طبيب آخر.`
      : `Hello ${label},\nYour access to ER-Flow Triage is now active ✅\n\n🔗 App Link: ${url}\n📧 Sign in with Google using: ${email}${expLineEn}\n📱 Renewal / Support WhatsApp: ${SUPPORT_CONTACT.whatsappDisplay}\n\n🔒 Your patients and shift archives are 100% private and isolated to your account.`);
  copyText(txt, lang === "ar" ? "📋 تم نسخ رسالة الدعوة جاهزة للإرسال عبر WhatsApp!" : "📋 Invitation message copied!");
}

async function handleGoogleSignIn(loginHintEmail = "") {
  const msg = document.getElementById("cloudStatusMsg");
  const hint = String(loginHintEmail || "").trim();
  if (msg) {
    msg.style.color = "var(--yellow)";
    msg.textContent = lang === "de"
      ? `⏳ Google-Anmeldung wird geöffnet${hint ? " (" + hint + ")" : ""}...`
      : (lang === "ar"
        ? `⏳ جاري فتح نافذة تسجيل الدخول بحساب Google${hint ? " (" + hint + ")" : ""}...`
        : `⏳ Opening Google Sign-In${hint ? " (" + hint + ")" : ""}...`);
  }
  try {
    if (cloudUser && hint && (cloudUser.email || "").toLowerCase() !== hint.toLowerCase()) {
      await signOutUser();
      cloudUser = null;
    }
    const user = await signInWithGoogle(hint);
    if (!user) return;
    if (user.pendingExternalAuth || user.redirecting) {
      if (msg) {
        msg.style.color = "var(--primary)";
        msg.textContent = lang === "ar"
          ? "🌐 أكمل تسجيل الدخول في صفحة Google المفتوحة..."
          : "🌐 Complete Google Sign-In in the opened page...";
      }
      return;
    }
    if (msg) {
      msg.style.color = "var(--green)";
      msg.textContent = lang === "de"
        ? `✅ Angemeldet als ${user.email} — Echtzeit-Sync aktiv!`
        : (lang === "ar"
          ? `✅ تم تسجيل الدخول (${user.email}) وتفعيل المزامنة الفورية!`
          : `✅ Signed in (${user.email})! Real-time sync active.`);
    }
  } catch (err) {
    const code = err?.code || "";
    if (msg) {
      msg.style.color = "var(--red)";
      msg.textContent = "❌ " + formatFriendlyAuthError(err);
    }
    if (["auth/popup-blocked", "auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/unauthorized-domain"].includes(code)) {
      const fbBox = document.getElementById("cloudStandaloneFallback");
      if (fbBox) fbBox.style.display = "block";
    }
  }
}

async function handleSignOut() {
  await signOutUser();
  cloudUser = null;
  isCurrentUserAdmin = false;
  currentUserExpiresAt = 0;
  await wipeLocalAccountState();
  updateSyncBadge("local");
  renderCloudAuthUI();
  clearGateDenied();
  setAuthLocked(true);
  showToast(lang === "de" ? "Abgemeldet & lokale Sitzung geleert" : (lang === "ar" ? "تم تسجيل الخروج ومسح الجلسة المحلية بأمان" : "Signed out & local session cleared safely"));
}

async function forceCloudSync() {
  if (!cloudUser) return;
  const msg = document.getElementById("cloudStatusMsg");
  updateSyncBadge("syncing");
  try {
    await mergeLocalToCloud({
      patients,
      archives: shiftArchives,
      templates: Object.values(customTemplates).map(templateToStorage)
    });
    await savePrefs(true);
    updateSyncBadge("connected");
    msg.style.color = "var(--green)";
    msg.textContent = lang === "ar" ? "✅ تمت المزامنة الكاملة مع Firebase بنجاح." : "✅ Full Firebase sync completed.";
    showToast(lang === "ar" ? "تمت المزامنة بنجاح" : "Synced successfully");
  } catch (err) {
    updateSyncBadge("error");
    msg.style.color = "var(--red)";
    msg.textContent = "❌ " + (err?.message || String(err));
  }
}

function exportJson() {
  const payload = {
    version: 3,
    exportedAt: new Date().toISOString(),
    patients,
    shiftArchives,
    customTemplates
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `er-flow-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  showToast(lang === "ar" ? "تم تنزيل النسخة الاحتياطية JSON" : "JSON backup downloaded");
}

function importJson(ev) {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(reader.result);
      const list = Array.isArray(parsed) ? parsed : parsed.patients;
      if (!Array.isArray(list)) throw new Error("Invalid format");

      patients = list.map((p) => ({ ...p, age: String(p.age ?? ""), updatedAt: Date.now() }));
      await localDB.replaceAllPatients(patients);
      if (cloudUser) {
        updateSyncBadge("syncing");
        try {
          await cloudUpsertPatients(patients);
          updateSyncBadge(navigator.onLine ? "connected" : "offline");
        } catch {
          updateSyncBadge("error");
        }
      }

      if (Array.isArray(parsed.shiftArchives)) {
        for (const a of parsed.shiftArchives) {
          if (!shiftArchives.some((x) => x.id === a.id)) {
            shiftArchives.push(a);
            await localDB.saveArchive(a);
            if (cloudUser) cloudSaveArchive(a).catch(() => updateSyncBadge("error"));
          }
        }
        shiftArchives.sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0));
      }

      if (parsed.customTemplates && typeof parsed.customTemplates === "object") {
        for (const [k, raw] of Object.entries(parsed.customTemplates)) {
          const tpl = normalizeTemplateObj({ ...raw, key: k });
          customTemplates[k] = tpl;
          const flat = templateToStorage(tpl);
          await localDB.saveTemplate(flat);
          if (cloudUser) cloudSaveTemplate(flat).catch(() => updateSyncBadge("error"));
        }
        populateComplaintSelects();
      }

      renderBoard();
      closeModal("cloudModal");
      showToast(lang === "ar" ? `تم استيراد ${patients.length} حالة بنجاح` : `Imported ${patients.length} patients`);
    } catch {
      showToast(lang === "ar" ? "تعذر قراءة ملف JSON" : "Failed to parse JSON file");
    }
  };
  reader.readAsText(file);
  ev.target.value = "";
}

function exportCurrentCsv() {
  if (!patients.length) { showToast(lang === "ar" ? "لا توجد حالات للتصدير" : "No patients to export"); return; }
  exportPatientsCsv(patients, getGuideLabelByLang, "er-flow-shift");
  showToast(lang === "ar" ? "تم تنزيل جدول CSV" : "CSV exported");
}

async function loadDemoCases() {
  const prevIds = patients.map((p) => p.id);
  patients = getDemoPatients();
  await localDB.replaceAllPatients(patients);
  if (cloudUser) {
    updateSyncBadge("syncing");
    try {
      await Promise.all(prevIds.map((id) => cloudDeletePatient(id)));
      await cloudUpsertPatients(patients);
      updateSyncBadge(navigator.onLine ? "connected" : "offline");
    } catch {
      updateSyncBadge("error");
    }
  }
  renderBoard();
  closeModal("cloudModal");
  showToast(lang === "ar" ? "تم تحميل 4 حالات تجريبية" : "Loaded 4 demo patients");
}

async function clearDemoOrReset() {
  const q = lang === "ar"
    ? "هل تريد مسح جميع الحالات الحالية والبدء بمناوبة فارغة؟ (يُنصح بأرشفة المناوبة أولاً)"
    : "Clear all active patients and start a fresh shift? (Consider archiving first)";
  if (!confirm(q)) return;
  const oldIds = patients.map((p) => p.id);
  patients = [];
  await localDB.replaceAllPatients([]);
  if (cloudUser) oldIds.forEach((id) => cloudDeletePatient(id).catch(() => {}));
  renderBoard();
  showToast(lang === "ar" ? "تم تفريغ اللوحة لمناوبة جديدة" : "Board cleared for new shift");
}

// ===================== MODAL & CALCULATORS BRIDGE =====================
function openModal(id) { document.getElementById(id)?.classList.add("open"); }
function closeModal(id) {
  if (id === "reportModal") stopQrCameraScan();
  document.getElementById(id)?.classList.remove("open");
}

function switchTab(tabId, btnEl) {
  document.querySelectorAll("#detailModal .tab-pane").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll("#detailModal .tab-btn").forEach((el) => el.classList.remove("active"));
  document.getElementById(tabId)?.classList.add("active");
  if (btnEl) btnEl.classList.add("active");
}

async function appendCalcToPatient(summaryText) {
  const p = patients.find((x) => x.id === selectedPatientId) || patients[0];
  if (!p) return;
  p.notes = p.notes ? (p.notes + "\n" + summaryText) : summaryText;
  if (selectedPatientId === p.id && document.getElementById("detailModal").classList.contains("open")) {
    document.getElementById("dNotes").value = p.notes;
    renderDetailHandover(p);
  }
  renderBoard();
  showToast(t("calcSavedToast"));
  await persistPatientChange(p);
}

async function addCalcOrder(orderText) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  p.tasks = p.tasks || [];
  if (!p.tasks.some((tk) => tk.text === orderText)) {
    p.tasks.push({ id: "t-" + Date.now() + "-" + Math.floor(Math.random() * 100), text: orderText, done: false });
    if (document.getElementById("detailModal").classList.contains("open")) {
      renderDetailTasks(p);
      renderDetailHandover(p);
    }
    renderBoard();
    showToast("+ " + orderText);
    await persistPatientChange(p);
  } else {
    showToast(lang === "ar" ? "موجود بالفعل في المهام" : "Already in tasks");
  }
}

const calcs = createCalculatorsController({
  getLang: () => lang,
  t,
  escapeHtml,
  escapeAttr,
  getPatients: () => patients,
  openModal,
  copyText,
  appendCalcToPatient,
  addCalcOrder
});

function openCalcForCurrentPatient() {
  calcs.openCalcForPatient(selectedPatientId);
}

// ===================== NEW CLINICAL WORKFLOW FEATURES =====================
const codeBlue = createCodeBlueController({
  getLang: () => lang,
  escapeHtml,
  openModal,
  copyText,
  showToast,
  printText: printClinicalReport,
  getActivePatient: () => patients.find((x) => x.id === selectedPatientId) || null,
  appendCalcToPatient
});

async function applyOrderBundle(bundleKey) {
  const p = patients.find((x) => x.id === selectedPatientId);
  const b = ORDER_BUNDLES.find((x) => x.key === bundleKey);
  if (!p || !b) return;
  p.tasks = p.tasks || [];
  let added = 0;
  b.orders.forEach((orderText) => {
    if (!p.tasks.some((tk) => tk.text === orderText)) {
      p.tasks.push({ id: "t-" + Date.now() + "-" + Math.floor(Math.random() * 10000), text: orderText, done: false });
      added++;
    }
  });
  renderDetailTasks(p);
  renderDetailHandover(p);
  renderBoard();
  showToast(lang === "ar" ? `⚡ تمت إضافة ${added} طلبات من ${b.label.ar}` : `⚡ Added ${added} orders from ${b.label.en}`);
  if (added > 0) await persistPatientChange(p);
}

async function logQuickMed(medText) {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  const tm = new Date().toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" });
  const entry = `[${tm}] ${medText}`;
  p.givenMeds = p.givenMeds ? `${p.givenMeds}; ${entry}` : entry;
  const inp = document.getElementById("hGivenMeds");
  if (inp) inp.value = p.givenMeds;
  renderDetailHandover(p);
  showToast(`💊 ${entry}`);
  await persistPatientChange(p);
}

function printFormattedShift() {
  if (!patients.length) { showToast(lang === "ar" ? "لا توجد حالات للطباعة" : "No patients to print"); return; }
  printFormattedShiftSheet(patients, getGuideLabelByLang, lang, "");
}

function printActiveReportFormatted() {
  const list = activeReportPatients || patients;
  if (!list.length) { showToast(lang === "ar" ? "لا توجد حالات للطباعة" : "No patients to print"); return; }
  const printLang = shiftReportLang === "de" ? "de" : (shiftReportLang === "en" ? "en" : "ar");
  printFormattedShiftSheet(list, getGuideLabelByLang, printLang, activeReportTitle);
}

async function copyShiftTransferLink() {
  const list = activeReportPatients || patients;
  if (!list.length) { showToast(lang === "ar" ? "لا توجد حالات للنقل" : "No patients to transfer"); return; }
  const { url } = await buildShiftTransferUrlAsync(list);
  const ta = document.getElementById("transferCodeInput");
  if (ta) ta.value = url;
  copyText(url, lang === "ar" ? "🔗 تم نسخ رابط نقل المناوبة — أرسله للطبيب المستلم!" : "🔗 Shift transfer link copied!");
}

async function copyShiftTransferCode() {
  const list = activeReportPatients || patients;
  if (!list.length) { showToast(lang === "ar" ? "لا توجد حالات للنقل" : "No patients to transfer"); return; }
  const code = await encodeShiftTransferCodeAsync(list);
  const ta = document.getElementById("transferCodeInput");
  if (ta) ta.value = code;
  copyText(code, lang === "ar" ? "📋 تم نسخ كود نقل المناوبة!" : "📋 Shift transfer code copied!");
}

async function importShiftTransferFromBox(rawOverride = null) {
  const raw = rawOverride || document.getElementById("transferCodeInput")?.value || "";
  if (!raw.trim()) { showToast(lang === "ar" ? "الصق كود أو رابط النقل أولاً" : "Paste a transfer code or link first"); return; }
  try {
    const incoming = await decodeShiftTransferCodeAsync(raw, calcScores);
    if (!incoming.length) throw new Error("Empty shift");
    const bedList = incoming.map((x) => x.bed).join("، ");
    const q = lang === "de"
      ? `${incoming.length} Patienten aus der Übergabe importieren (${bedList})?`
      : (lang === "ar"
        ? `استيراد ${incoming.length} حالة من المناوبة المستلمة (${bedList}) إلى لوحتك؟`
        : `Import ${incoming.length} handed-over patient(s) (${bedList}) onto your board?`);
    if (!confirm(q)) return;

    // Deduplicate if user accidentally rescans the exact same QR slide
    const existingKeys = new Set(patients.map((x) => `${(x.bed || "").toLowerCase()}|${x.age}|${x.complaint}`));
    const fresh = incoming.filter((inc) => !existingKeys.has(`${(inc.bed || "").toLowerCase()}|${inc.age}|${inc.complaint}`));
    const toAdd = fresh.length ? fresh : incoming;

    patients = [...toAdd, ...patients];
    await localDB.replaceAllPatients(patients);
    if (cloudUser) {
      updateSyncBadge("syncing");
      cloudUpsertPatients(toAdd)
        .then(() => updateSyncBadge(navigator.onLine ? "connected" : "offline"))
        .catch(() => updateSyncBadge("error"));
    }
    renderBoard();
    closeModal("reportModal");
    showToast(lang === "ar" ? `✅ تم استلام ${toAdd.length} حالة بنجاح!` : `✅ Imported ${toAdd.length} handed-over case(s)!`);
  } catch {
    showToast(lang === "ar" ? "❌ كود أو رابط النقل غير صالح" : "❌ Invalid shift transfer code/link");
  }
}

// ===================== v4.1 CAMERA-FRIENDLY OFFLINE QR SHIFT HANDOFF =====================
let qrScanStream = null;
let qrScanRaf = null;
let activeQrSlides = []; // [{ title, subtitle, url, dataUrl, version, size }]
let activeQrIndex = 0;

function stopQrCameraScan() {
  if (qrScanRaf) { cancelAnimationFrame(qrScanRaf); qrScanRaf = null; }
  if (qrScanStream) {
    qrScanStream.getTracks().forEach((tr) => { try { tr.stop(); } catch {} });
    qrScanStream = null;
  }
}

function getCanonicalAppOrigin() {
  // Always prefer live HTTPS origin when on deployed host; fallback cleanly to current origin
  if (location.protocol === "https:") return `${location.origin}${location.pathname}`;
  return `${location.origin}${location.pathname}`;
}

function buildQrSlideData(url, title, subtitle) {
  const rendered = generateQrCanvasDataUrl(url, { border: 4 });
  let imgSrc = rendered.dataUrl;
  let version = rendered.version;
  let size = rendered.size;
  if (!imgSrc) {
    const svgRes = generateQrSvg(url, { border: 4, maxPx: 320 });
    imgSrc = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgRes.svg);
    version = svgRes.version;
    size = svgRes.size;
  }
  return { title, subtitle, url, dataUrl: imgSrc, version, size };
}

function renderActiveQrBox() {
  const cont = document.getElementById("shiftQrContainer");
  if (!cont || !activeQrSlides.length) return;
  const slide = activeQrSlides[activeQrIndex] || activeQrSlides[0];
  const total = activeQrSlides.length;
  const isDe = lang === "de";
  const isAr = lang === "ar";
  const ta = document.getElementById("transferCodeInput");
  if (ta && slide.url.includes("handoff=")) ta.value = slide.url;

  const navHtml = total > 1 ? `
    <div style="display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;">
      <button type="button" class="btn btn-sm" onclick="ERFlow.stepQrSlide(-1)" ${activeQrIndex === 0 ? "disabled" : ""}>◀ ${isAr ? "السابق" : "Prev"}</button>
      <span class="chip purple" style="font-size:12.5px;">QR ${activeQrIndex + 1} / ${total}</span>
      <button type="button" class="btn btn-sm btn-primary" onclick="ERFlow.stepQrSlide(1)" ${activeQrIndex === total - 1 ? "disabled" : ""}>${isAr ? "التالي" : "Next"} ▶</button>
    </div>` : "";

  cont.style.display = "block";
  cont.innerHTML = `
    <div class="qr-box">
      <div style="font-size:13.5px;font-weight:900;color:var(--primary);">${escapeHtml(slide.title)}</div>
      <div style="font-size:12px;color:var(--text-muted);font-weight:700;">${escapeHtml(slide.subtitle)}</div>
      ${navHtml}
      <div class="qr-svg-frame" onclick="ERFlow.openQrFullscreen()" style="cursor:zoom-in;" title="${isAr ? "اضغط لتكبير QR ملء الشاشة" : "Tap for fullscreen scan mode"}">
        <img class="qr-img" src="${slide.dataUrl}" alt="ER-Flow Triage QR Code" />
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
        <button type="button" class="btn btn-sm btn-primary" onclick="ERFlow.openQrFullscreen()">🔍 ${isDe ? "Vollbild zum Scannen" : (isAr ? "تكبير ملء الشاشة للمسح" : "Fullscreen Scan Mode")}</button>
        <button type="button" class="btn btn-sm" onclick="ERFlow.downloadCurrentQrPng()">📥 ${isDe ? "PNG speichern" : (isAr ? "حفظ PNG" : "Save PNG")}</button>
        <button type="button" class="btn btn-sm" onclick="document.getElementById('shiftQrContainer').style.display='none'">✕ ${t("btnHide")}</button>
      </div>
      <div style="font-size:11.5px;color:var(--text-muted);max-width:440px;">
        📷 ${isDe
          ? `Optimiert für jede normale Smartphone-Kamera (V${slide.version} • ${slide.size}×${slide.size}). Einfach mit iPhone/Android-Kamera scannen!`
          : (isAr
            ? `كود مضغوط وعالي التباين (V${slide.version} • ${slide.size}×${slide.size}) ليربط فوراً مع كاميرا الآيفون والأندرويد العادية • محلي 100% (Zero-PHI).`
            : `Compressed high-contrast QR (V${slide.version} • ${slide.size}×${slide.size}) optimized for native iPhone & Android cameras • 100% local (Zero-PHI).`)}
      </div>
    </div>`;

  // Sync fullscreen overlay if currently open
  if (document.getElementById("qrFullscreenModal")?.classList.contains("open")) {
    renderQrFullscreenBody();
  }
}

function renderQrFullscreenBody() {
  const body = document.getElementById("qrFullscreenBody");
  if (!body || !activeQrSlides.length) return;
  const slide = activeQrSlides[activeQrIndex] || activeQrSlides[0];
  const total = activeQrSlides.length;
  const isAr = lang === "ar";
  body.innerHTML = `
    <div style="font-size:17px;font-weight:900;color:#050a14;">${escapeHtml(slide.title)}</div>
    <div style="font-size:13px;font-weight:700;color:#334155;">${escapeHtml(slide.subtitle)}</div>
    <img class="qr-img-full" src="${slide.dataUrl}" alt="Fullscreen QR Code" />
    ${total > 1 ? `
      <div style="display:flex;align-items:center;gap:10px;">
        <button type="button" class="btn" onclick="ERFlow.stepQrSlide(-1)" ${activeQrIndex === 0 ? "disabled" : ""}>◀ ${isAr ? "السابق" : "Prev"}</button>
        <span class="chip purple" style="font-size:14px;padding:4px 12px;">${activeQrIndex + 1} / ${total}</span>
        <button type="button" class="btn btn-primary" onclick="ERFlow.stepQrSlide(1)" ${activeQrIndex === total - 1 ? "disabled" : ""}>${isAr ? "التالي" : "Next"} ▶</button>
      </div>` : ""}
    <div style="font-size:12px;color:#475569;font-weight:700;">
      📷 ${isAr ? "وجّه كاميرا الجوال العادية (آيفون / أندرويد) نحو الكود مباشرة — اضغط الرابط الذي يظهر بالأعلى" : "Point any phone's native Camera app at this QR code and tap the link banner"}
    </div>
    <button type="button" class="btn btn-danger" onclick="ERFlow.closeQrFullscreen()">✕ ${t("btnClose")}</button>`;
}

function openQrFullscreen() {
  if (!activeQrSlides.length) return;
  renderQrFullscreenBody();
  document.getElementById("qrFullscreenModal")?.classList.add("open");
}

function closeQrFullscreen() {
  document.getElementById("qrFullscreenModal")?.classList.remove("open");
}

function stepQrSlide(delta) {
  if (!activeQrSlides.length) return;
  activeQrIndex = Math.max(0, Math.min(activeQrSlides.length - 1, activeQrIndex + delta));
  renderActiveQrBox();
}

function downloadCurrentQrPng() {
  const slide = activeQrSlides[activeQrIndex];
  if (!slide?.dataUrl) return;
  const a = document.createElement("a");
  a.href = slide.dataUrl;
  a.download = `er-flow-qr-${activeQrIndex + 1}.png`;
  a.click();
}

async function showShiftQrCode() {
  stopQrCameraScan();
  const list = activeReportPatients || patients;
  if (!list.length) {
    showToast(lang === "ar" ? "لا توجد حالات لتوليد كود QR" : "No patients to generate QR");
    return;
  }
  const isAr = lang === "ar";
  const isDe = lang === "de";
  try {
    const batches = await buildCameraFriendlyQrBatches(list, getCanonicalAppOrigin(), 460);
    activeQrSlides = batches.map((b, idx) => {
      const bedsStr = b.beds.join(" • ");
      const title = batches.length > 1
        ? (isDe ? `📱 Übergabe-QR (${idx + 1} von ${batches.length})` : (isAr ? `📱 كود تسليم المناوبة (${idx + 1} من ${batches.length})` : `📱 Shift Handoff QR (${idx + 1} of ${batches.length})`))
        : (isDe ? `📱 Komplette Schichtübergabe (${b.beds.length} Fälle)` : (isAr ? `📱 كود تسليم المناوبة (${b.beds.length} حالات)` : `📱 Shift Handoff QR (${b.beds.length} cases)`));
      const subtitle = `${isAr ? "الأسرّة:" : "Beds:"} ${bedsStr}`;
      return buildQrSlideData(b.url, title, subtitle);
    });
    activeQrIndex = 0;
    renderActiveQrBox();
  } catch {
    showToast(isAr ? "⚠️ تعذر توليد QR — استخدم «نسخ رابط نقل المناوبة»" : "⚠️ Could not build QR — use Copy Shift Link");
  }
}

async function showSinglePatientQr() {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  const isAr = lang === "ar";
  const isDe = lang === "de";
  const { url } = await buildShiftTransferUrlAsync([p], getCanonicalAppOrigin());
  const title = isDe
    ? `📱 Patienten-QR: ${p.bed} (${p.sex}/${p.age || "?"})`
    : (isAr ? `📱 كود نقل حالة: ${p.bed} (${p.sex}/${p.age || "?"})` : `📱 Patient Handoff QR: ${p.bed} (${p.sex}/${p.age || "?"})`);
  const subtitle = getGuideLabel(p) + (p.workingDx ? ` • ${p.workingDx}` : "");
  activeQrSlides = [buildQrSlideData(url, title, subtitle)];
  activeQrIndex = 0;
  openQrFullscreen();
}

function showAppLinkQr() {
  stopQrCameraScan();
  const appUrl = "https://er-flow-triage.cloud.run/";
  const isAr = lang === "ar";
  const isDe = lang === "de";
  const title = isDe
    ? "🌐 ER-Flow Triage auf anderem Gerät öffnen"
    : (isAr ? "🌐 فتح موقع ER-Flow Triage على جوال أو تابلت آخر" : "🌐 Open ER-Flow Triage on Any Phone / Tablet");
  const subtitle = appUrl;
  activeQrSlides = [buildQrSlideData(appUrl, title, subtitle)];
  activeQrIndex = 0;
  if (document.getElementById("reportModal")?.classList.contains("open")) {
    renderActiveQrBox();
  } else {
    openQrFullscreen();
  }
}

async function startQrCameraScan() {
  stopQrCameraScan();
  const cont = document.getElementById("shiftQrContainer");
  if (!cont) return;
  const isDe = lang === "de";
  const isAr = lang === "ar";

  if (!("BarcodeDetector" in window) || !navigator.mediaDevices?.getUserMedia) {
    cont.style.display = "block";
    cont.innerHTML = `
      <div class="qr-box">
        <div style="font-size:12.5px;font-weight:800;color:var(--primary);">
          📷 ${isDe
            ? "Tipp: Öffne einfach die normale Kamera-App deines Smartphones und scanne den QR-Code — der Link öffnet & importiert die Schicht automatisch!"
            : (isAr
              ? "💡 نصيحة سريعة: افتح كاميرا الجوال العادية (آيفون / أندرويد) ووجّهها لكود QR على شاشة زميلك — سيفتح الرابط ويستورد المناوبة تلقائياً!"
              : "💡 Tip: Point your iPhone/Android native Camera app directly at your colleague's QR code — it automatically opens & imports the shift!")}
        </div>
        <button type="button" class="btn btn-sm" onclick="document.getElementById('shiftQrContainer').style.display='none'">✕</button>
      </div>`;
    return;
  }

  try {
    const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    qrScanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    cont.style.display = "block";
    cont.innerHTML = `
      <div class="qr-box">
        <video id="qrScanVideo" autoplay playsinline muted style="width:100%;max-width:300px;border-radius:10px;border:1.5px solid var(--primary);"></video>
        <div style="font-size:12px;font-weight:700;">📷 ${isAr ? "وجّه الكاميرا نحو كود QR لتسليم المناوبة..." : "Point camera at the shift handoff QR code..."}</div>
        <button type="button" class="btn btn-sm btn-danger" onclick="ERFlow.stopQrCameraScan(); document.getElementById('shiftQrContainer').style.display='none';">⏹ ${t("btnCancel")}</button>
      </div>`;
    const video = document.getElementById("qrScanVideo");
    video.srcObject = qrScanStream;
    await video.play();

    const scanLoop = async () => {
      if (!qrScanStream || !video || video.readyState < 2) {
        if (qrScanStream) qrScanRaf = requestAnimationFrame(scanLoop);
        return;
      }
      try {
        const codes = await detector.detect(video);
        const match = codes.find((c) => c.rawValue && (c.rawValue.includes("ERFLOW4:") || c.rawValue.includes("ERFLOW3:")));
        if (match) {
          stopQrCameraScan();
          cont.style.display = "none";
          const ta = document.getElementById("transferCodeInput");
          if (ta) ta.value = match.rawValue;
          await importShiftTransferFromBox(match.rawValue);
          return;
        }
      } catch {}
      if (qrScanStream) qrScanRaf = requestAnimationFrame(scanLoop);
    };
    qrScanRaf = requestAnimationFrame(scanLoop);
  } catch {
    stopQrCameraScan();
    showToast(isAr ? "⚠️ تعذر فتح الكاميرا — يمكنك مسح QR مباشرة بكاميرا الهاتف العادية" : "⚠️ Camera unavailable — scan directly with your phone's native Camera app");
  }
}

// ===================== v4.0 1-TAP CLINICAL SAFETY CHECK =====================
function openSafetyCheckModal() {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  renderSafetyCheckModal(p);
  openModal("safetyCheckModal");
}

function renderSafetyCheckModal(p) {
  const body = document.getElementById("safetyCheckBody");
  if (!body || !p) return;
  const guide = getAllGuides()[p.complaint] || null;
  const res = runClinicalSafetyCheck(p, guide, lang);
  const isDe = lang === "de";
  const isAr = lang === "ar";
  const pick = (ar, en, de) => (isDe ? de : (isAr ? ar : en));

  const bannerText = res.riskTier === "high"
    ? pick("🚨 تنبيهات سلامة حرجة تتطلب تدخلاً فورياً!", "🚨 Critical Safety Alerts Requiring Immediate Action!", "🚨 Kritische Sicherheitswarnungen — sofort handeln!")
    : (res.riskTier === "moderate"
      ? pick("⚠️ توجد نقاط مراجعة وطلبات أساسية مقترحة قبل إغلاق التقييم.", "⚠️ Clinical review items & essential orders suggested.", "⚠️ Wichtige Prüfpunkte & Basis-Anordnungen empfohlen.")
      : pick("✅ ممتاز! العلامات الحيوية والتحاليل والطلبات الأساسية مغطاة بشكل جيد.", "✅ Looking solid! Vitals, labs & core orders look well covered.", "✅ Alles Wichtige abgedeckt — Vitalwerte, Labor & Basisanordnungen vollständig."));

  const alertsHtml = res.criticalAlerts.length
    ? res.criticalAlerts.map((a) => `
      <div class="safety-item ${a.level === "red" ? "lvl-red" : ""}">
        <div class="safety-item-title">${escapeHtml(a.title)}</div>
        <div class="safety-item-detail">${escapeHtml(a.detail)}</div>
        ${a.suggestedOrder ? `<button type="button" class="btn btn-sm btn-primary" onclick="ERFlow.addSafetyOrder('${escapeAttr(a.suggestedOrder)}')">+ ${pick("إضافة للمهام", "Add to Tasks", "Zu Aufgaben")}: ${escapeHtml(a.suggestedOrder)}</button>` : ""}
      </div>`).join("")
    : `<div style="font-size:12.5px;color:var(--green);font-weight:700;padding:6px 0;">✓ ${pick("لا توجد تنبيهات حرجة غير معالجة حالياً.", "No critical physiological/lab alerts triggered.", "Keine kritischen Warnungen ausgelöst.")}</div>`;

  const missingHtml = res.missingOrders.length
    ? res.missingOrders.map((ord) => `
      <button type="button" class="order-btn" onclick="ERFlow.addSafetyOrder('${escapeAttr(ord)}')">+ ${escapeHtml(ord)}</button>`).join("")
    : `<span style="font-size:12px;color:var(--green);font-weight:700;">✓ ${pick("الطلبات الأساسية لهذه الشكوى مغطاة.", "Core complaint orders already covered.", "Alle Basisanordnungen abgedeckt.")}</span>`;

  const ddxHtml = res.cantMissDdx.length
    ? res.cantMissDdx.map((d) => `<span class="chip purple">${escapeHtml(d)}</span>`).join("")
    : `<span style="font-size:12px;color:var(--text-muted);">-</span>`;

  const rfHtml = res.uncheckedRedFlags.length
    ? `<ul style="padding-inline-start:18px;font-size:12.5px;font-weight:600;">${res.uncheckedRedFlags.map((r) => `<li style="margin-bottom:4px;">${escapeHtml(r)}</li>`).join("")}</ul>`
    : `<span style="font-size:12px;color:var(--green);font-weight:700;">✓ ${pick("تمت مراجعة جميع علامات الخطر.", "All listed red flags reviewed.", "Alle Red Flags geprüft.")}</span>`;

  body.innerHTML = `
    <div style="font-size:12.5px;color:var(--text-muted);font-weight:700;margin-bottom:8px;">
      👤 ${escapeHtml(p.bed)} (${escapeHtml(p.sex)}/${escapeHtml(String(p.age || "?"))}) — ${escapeHtml(getGuideLabel(p))}
    </div>
    <div class="safety-banner tier-${res.riskTier}">${bannerText}</div>

    <div class="guide-section">
      <h4>🚨 ${pick("تنبيهات العلامات الحيوية والتحاليل ومؤقتات الجودة", "Vitals, Labs & Golden Time Cross-Check", "Vitalwerte, Labor & Qualitätszeiten")} (${res.criticalAlerts.length})</h4>
      ${alertsHtml}
    </div>

    <div class="guide-section">
      <h4>⚡ ${pick("طلبات أساسية مقترحة لم تُسجل بعد (اضغط للإضافة للمهام)", "Suggested Missing Core Orders (1-Tap Add)", "Fehlende Basisanordnungen (1-Klick)")}</h4>
      <div class="orders-wrap">${missingHtml}</div>
    </div>

    <div class="guide-section">
      <h4>🧩 ${pick("تشخيصات خطيرة يجب عدم تفويتها (Can't-Miss DDx)", "Can't-Miss Differentials (DDx)", "Wichtige Ausschlussdiagnosen (DDx)")}</h4>
      <div class="chips-row">${ddxHtml}</div>
    </div>

    <div class="guide-section redflags">
      <h4>🚩 ${pick("علامات خطر في الدليل لم يُؤشّر عليها بعد", "Unchecked Guide Red Flags", "Noch nicht geprüfte Red Flags")}</h4>
      ${rfHtml}
    </div>
  `;
}

async function addSafetyOrder(orderText) {
  await addOrderToTasks(orderText);
  const p = patients.find((x) => x.id === selectedPatientId);
  if (p) renderSafetyCheckModal(p);
}

// ===================== v4.0 PATIENT DISCHARGE & RETURN PRECAUTIONS SHEET =====================
let dischargeLang = "ar";

function openDischargeModal() {
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  dischargeLang = lang === "de" ? "de" : (lang === "en" ? "en" : "ar");
  document.getElementById("dischargePatientTag").textContent = `🛏 ${p.bed} (${p.sex}/${p.age || "?"})`;
  setDischargeLang(dischargeLang);
  openModal("dischargeModal");
}

function setDischargeLang(dLang) {
  dischargeLang = dLang;
  document.querySelectorAll("#dischargeLangBar .seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.dlang === dLang);
  });
  const p = patients.find((x) => x.id === selectedPatientId);
  if (!p) return;
  const tpl = getDischargeTemplate(p.complaint);
  const dx = p.workingDx || getGuideLabelByLang(p, dLang);
  const rf = tpl.redFlags[dLang] || tpl.redFlags.en;
  const hc = tpl.homeCare[dLang] || tpl.homeCare.en;
  const fu = dLang === "de"
    ? "Hausärztliche / fachärztliche Kontrolle innerhalb von 24–72 Stunden (bei Verschlechterung sofort ZNA)."
    : (dLang === "ar"
      ? "مراجعة طبيب الأسرة أو العيادة المختصة خلال 48–72 ساعة، والعودة فوراً للطوارئ عند ظهور أي علامة خطر."
      : "Follow up with Primary Care / Clinic within 48–72 hours, or return immediately to ER if any warning signs develop.");

  const dir = dLang === "ar" ? "rtl" : "ltr";
  ["dcDiagnosis", "dcRedFlags", "dcHomeCare", "dcFollowUp"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.dir = dir;
  });
  document.getElementById("dcDiagnosis").value = dx;
  document.getElementById("dcRedFlags").value = rf.join("\n");
  document.getElementById("dcHomeCare").value = hc;
  document.getElementById("dcFollowUp").value = fu;
}

function collectDischargeFormData() {
  return {
    diagnosis: (document.getElementById("dcDiagnosis")?.value || "").trim(),
    redFlags: String(document.getElementById("dcRedFlags")?.value || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
    homeCare: (document.getElementById("dcHomeCare")?.value || "").trim(),
    followUp: (document.getElementById("dcFollowUp")?.value || "").trim(),
    outLang: dischargeLang
  };
}

function printPatientDischarge() {
  printDischargeSheet(collectDischargeFormData());
}

function copyPatientDischarge() {
  const txt = buildDischargePlainText(collectDischargeFormData());
  copyText(txt, lang === "de" ? "📋 Entlassungshinweise kopiert!" : (lang === "ar" ? "📋 تم نسخ تعليمات الخروج لإرسالها عبر WhatsApp!" : "📋 Discharge instructions copied for WhatsApp!"));
}

function toggleSoundAlerts() {
  soundAlertsEnabled = !soundAlertsEnabled;
  localStorage.setItem("er_flow_sound_alerts", soundAlertsEnabled ? "1" : "0");
  const btn = document.getElementById("soundToggleBtn");
  if (btn) btn.textContent = soundAlertsEnabled ? "🔔" : "🔕";
  if (soundAlertsEnabled) playClinicalBeep("chime");
  showToast(soundAlertsEnabled
    ? (lang === "ar" ? "🔔 تم تفعيل التنبيه الصوتي لتأخر الحالات الحرجة" : "🔔 Overdue critical audio alerts ON")
    : (lang === "ar" ? "🔕 تم إيقاف التنبيهات الصوتية" : "🔕 Audio alerts muted"));
}

function checkOverdueAudioAlerts() {
  if (!soundAlertsEnabled) return;
  const overdueCrit = patients.filter((p) => p.status === "red" && getRemainingMinutes(p) <= 0);
  let shouldRing = false;
  overdueCrit.forEach((p) => {
    if (!alertedOverdueIds.has(p.id)) {
      alertedOverdueIds.add(p.id);
      shouldRing = true;
    }
  });
  if (shouldRing) {
    playClinicalBeep("chime");
    showToast(lang === "ar" ? `⏰ تنبيه: ${overdueCrit[0].bed} متأخر عن إعادة التقييم!` : `⏰ Alert: ${overdueCrit[0].bed} reassessment overdue!`);
  }
}

async function commitSmartPatients(selectedDrafts, mergeByBed = true) {
  const now = Date.now();
  let added = 0;
  let merged = 0;
  const touchedPatients = [];

  for (let i = 0; i < selectedDrafts.length; i++) {
    const d = selectedDrafts[i];
    const bedNorm = (d.bed || "").trim().toLowerCase();
    const existing = mergeByBed && bedNorm
      ? patients.find((p) => (p.bed || "").trim().toLowerCase() === bedNorm)
      : null;

    if (existing) {
      if (d.age && !existing.age) existing.age = String(d.age);
      if (d.status === "red") existing.status = "red";
      if (d.workingDx) existing.workingDx = existing.workingDx ? `${existing.workingDx} / ${d.workingDx}` : d.workingDx;
      if (d.givenMeds) existing.givenMeds = existing.givenMeds ? `${existing.givenMeds}; ${d.givenMeds}` : d.givenMeds;
      if (d.notes) existing.notes = existing.notes ? `${existing.notes}\n${d.notes}` : d.notes;
      if (d.vitals) {
        existing.vitalsHistory = existing.vitalsHistory || [];
        existing.vitalsHistory.push({ ...d.vitals, ts: now + i });
      }
      if (Array.isArray(d.tasks) && d.tasks.length) {
        existing.tasks = existing.tasks || [];
        d.tasks.forEach((tk) => {
          if (tk.text && !existing.tasks.some((ex) => ex.text.toLowerCase() === tk.text.toLowerCase())) {
            existing.tasks.push({ id: `t-${now}-${i}-${Math.floor(Math.random() * 10000)}`, text: tk.text, done: false });
          }
        });
      }
      existing.updatedAt = now + i;
      touchedPatients.push(existing);
      merged++;
    } else {
      const newP = {
        id: `p-${now}-${i}-${Math.floor(Math.random() * 10000)}`,
        bed: d.bed || `Bed ${patients.length + 1}`,
        age: String(d.age ?? ""),
        sex: d.sex === "F" ? "F" : "M",
        status: ["red", "yellow", "green", "gray"].includes(d.status) ? d.status : "yellow",
        complaint: d.complaint || "__custom__",
        customComplaint: d.customComplaint || "",
        workingDx: d.workingDx || "",
        disposition: d.disposition || "workup",
        consultTeam: d.consultTeam || "none",
        givenMeds: d.givenMeds || "",
        contingency: d.contingency || "",
        intervalMin: d.intervalMin || STATUS_META[d.status]?.defaultMin || 30,
        createdAt: now + i,
        updatedAt: now + i,
        notes: d.notes || "",
        vitalsHistory: d.vitals ? [{ ...d.vitals, ts: now + i }] : [],
        checkedItems: [],
        tasks: Array.isArray(d.tasks) ? d.tasks : [],
        labs: []
      };
      patients.unshift(newP);
      touchedPatients.push(newP);
      added++;
    }
  }

  await localDB.replaceAllPatients(patients);
  renderBoard();
  if (cloudUser && touchedPatients.length) {
    updateSyncBadge("syncing");
    cloudUpsertPatients(touchedPatients)
      .then(() => updateSyncBadge(navigator.onLine ? "connected" : "offline"))
      .catch(() => updateSyncBadge("error"));
  }
  return { added, merged };
}

const smartIntake = createSmartIntakeController({
  getLang: () => lang,
  t,
  escapeHtml,
  openModal,
  closeModal,
  showToast,
  getAllGuides,
  getPatients: () => patients,
  commitSmartPatients
});

const labsCtrl = createLabsController({
  getLang: () => lang,
  escapeHtml,
  openModal,
  copyText,
  showToast,
  getActivePatient: () => patients.find((x) => x.id === selectedPatientId) || null,
  onPatientLabsUpdated: async (p) => {
    renderDetailHandover(p);
    renderBoard();
    await persistPatientChange(p);
  },
  openAnionGapWithLabs: (patientId, vals) => {
    calcs.openCalcForPatient(patientId);
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el && v !== "" && v !== null && v !== undefined) el.value = String(v);
    };
    setVal("agNa", vals.na);
    setVal("agCl", vals.cl);
    setVal("agHco3", vals.hco3);
    setVal("agAlb", vals.alb);
    setVal("agGlucose", vals.glu);
    setVal("agCa", vals.ca);
    const tabBtn = document.querySelector('#calcTabsBar [data-ctab="cTabAnionGap"]');
    calcs.switchCalcTab("cTabAnionGap", tabBtn);
    calcs.renderAnionGapCalc();
    showToast(lang === "ar" ? "🧮 تم نقل التحاليل تلقائياً إلى حاسبة Anion Gap / Na+" : "🧮 Labs pre-filled into Anion Gap / Na+ calculator");
  }
});

// ===================== KEYBOARD SHORTCUTS & GLOBAL EVENTS =====================
document.querySelectorAll(".modal-backdrop").forEach((bd) => {
  bd.addEventListener("click", (e) => { if (e.target === bd) bd.classList.remove("open"); });
});

document.addEventListener("click", () => closeSimpleMenu());

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.querySelectorAll(".modal-backdrop.open").forEach((m) => m.classList.remove("open"));
    closeSimpleMenu();
    return;
  }
  const tag = (document.activeElement?.tagName || "").toLowerCase();
  if (["input", "textarea", "select"].includes(tag)) return;
  if (document.querySelector(".modal-backdrop.open")) return;

  if (document.body.classList.contains("auth-locked")) return;
  if (e.key === "/") { e.preventDefault(); document.getElementById("searchInput")?.focus(); }
  else if (e.key.toLowerCase() === "n") { e.preventDefault(); openAddModal(); }
  else if (e.key.toLowerCase() === "s") { e.preventDefault(); smartIntake.open(); }
  else if (e.key.toLowerCase() === "v") { e.preventDefault(); smartIntake.openWithVoice(); }
  else if (e.key.toLowerCase() === "c") { e.preventDefault(); calcs.openCalcModal(); }
  else if (e.key.toLowerCase() === "a") { e.preventDefault(); openArchivesModal(); }
  else if (e.key.toLowerCase() === "b") { e.preventDefault(); codeBlue.open(); }
  else if (e.key.toLowerCase() === "m") { e.preventDefault(); applyUiMode(uiMode === "simple" ? "pro" : "simple", true); }
});

window.addEventListener("online", () => {
  if (cloudUser) updateSyncBadge("connected");
});
window.addEventListener("offline", () => {
  if (cloudUser) updateSyncBadge("offline");
});

// ===================== BOOTSTRAP =====================
async function init() {
  // Snappy 650ms brand reveal + hard 3.5s failsafe so the splash screen can NEVER stick
  setTimeout(() => {
    splashMinElapsed = true;
    maybeHideSplash(false);
  }, 650);
  setTimeout(() => {
    if (!splashDismissed) {
      authResolved = true;
      maybeHideSplash(true);
    }
  }, 3500);

  const raceTimeout = (promise, ms, fallbackValue = null) =>
    Promise.race([
      Promise.resolve(promise).catch(() => fallbackValue),
      new Promise((resolve) => setTimeout(() => resolve(fallbackValue), ms))
    ]);

  try {
    const isNativeApp = Boolean(window.Capacitor?.isNativePlatform?.());
    if (isNativeApp) {
      document.body.classList.add("native-app");
      window.Capacitor?.Plugins?.SplashScreen?.hide?.().catch?.(() => {});
      window.Capacitor?.Plugins?.App?.addListener?.("backButton", ({ canGoBack }) => {
        const openModals = Array.from(document.querySelectorAll(".modal-backdrop.open"));
        if (openModals.length > 0) {
          openModals[openModals.length - 1].classList.remove("open");
          return;
        }
        if (document.getElementById("simpleToolsMenu")?.classList.contains("open")) {
          closeSimpleMenu();
          return;
        }
        if (canGoBack) {
          window.history.back();
        } else {
          window.Capacitor?.Plugins?.App?.minimizeApp?.().catch?.(() => {
            window.Capacitor?.Plugins?.App?.exitApp?.();
          });
        }
      });
    }

    // Register offline PWA service worker safely (web browsers only; native apps bundle assets locally)
    if (!isNativeApp && "serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    await raceTimeout(localDB.initAndMigrate(), 2500);

    soundAlertsEnabled = localStorage.getItem("er_flow_sound_alerts") === "1";
    const soundBtn = document.getElementById("soundToggleBtn");
    if (soundBtn) soundBtn.textContent = soundAlertsEnabled ? "🔔" : "🔕";

    const prefs = (await raceTimeout(localDB.getSettings(), 2000, null)) || {
      uiMode: "simple",
      lang: "en",
      theme: "light",
      viewType: "cards"
    };
    const explicitLang = (() => {
      try { return localStorage.getItem(LANG_EXPLICIT_KEY); } catch { return null; }
    })();
    theme = prefs.theme || "light";
    lang = explicitLang && ["en", "ar", "de"].includes(explicitLang) ? explicitLang : "en";
    uiMode = prefs.uiMode || "simple";
    viewType = prefs.viewType || "cards";

    applyTheme(theme, false);
    document.getElementById("viewCardsBtn")?.classList.toggle("active", viewType === "cards");
    document.getElementById("viewTableBtn")?.classList.toggle("active", viewType === "table");

    // Keep workspace locked and clinical memory empty until invite-only auth succeeds
    patients = [];
    shiftArchives = [];
    customTemplates = {};
    setAuthLocked(true);
    applyUiMode(uiMode, false);
    setLanguage(lang, false);

    // Stash incoming QR / Shift Transfer link (?handoff=...) until authorized clinician signs in
    const urlParams = new URLSearchParams(window.location.search);
    const handoffParam = urlParams.get("handoff");
    if (handoffParam && (handoffParam.startsWith("ERFLOW4:") || handoffParam.startsWith("ERFLOW3:"))) {
      window.history.replaceState({}, document.title, window.location.pathname);
      pendingHandoffParam = handoffParam;
    }

    // Initialize Firebase Auth + Firestore Enterprise (strict server-side invite-only allowlist)
    renderGateEmailSuggestions(true);
    const fbInfo = await initFirebase();
    if (fbInfo.ready) {
      observeAuth({
        onSignedIn: async (user) => {
          try {
            const emailLower = normalizeEmail(user?.email || "");
            if (emailLower) rememberGateEmail(emailLower);
            setGateStatus(
              lang === "de"
                ? "⏳ Zugangs-Berechtigung wird geprüft..."
                : (lang === "ar" ? "⏳ جاري التحقق من صلاحية بريدك الإلكتروني..." : "⏳ Verifying your email access..."),
              "var(--primary)"
            );

            // 1. Server-side invite-only allowlist + subscription expiry check
            const access = await checkUserAccess(user);
            if (!access.allowed) {
              await signOutUser();
              cloudUser = null;
              isCurrentUserAdmin = false;
              currentUserExpiresAt = 0;
              await wipeLocalAccountState();
              updateSyncBadge("local");
              renderCloudAuthUI();
              setAuthLocked(true);
              setGateStatus("");
              showGateDenied(user?.email || emailLower, access.reason || "not_invited", access.expiresAt || 0);
              authResolved = true;
              maybeHideSplash(false);
              return false;
            }

            // 2. Optional per-device Google account lock check (if enabled by user on this device)
            const savedList = loadSavedGoogleAccounts();
            if (isGoogleAccountLockEnabled() && savedList.length > 0 && emailLower && !savedList.some((a) => a.email.toLowerCase() === emailLower)) {
              await signOutUser();
              cloudUser = null;
              isCurrentUserAdmin = false;
              currentUserExpiresAt = 0;
              await wipeLocalAccountState();
              updateSyncBadge("local");
              renderCloudAuthUI();
              setAuthLocked(true);
              const errText = lang === "de"
                ? `⛔ Konto (${user.email}) ist nicht in deiner lokalen Kontoliste.`
                : (lang === "ar"
                  ? `⛔ الحساب (${user.email}) غير مدرج ضمن قائمة حسابات هذا الجهاز.`
                  : `⛔ Account (${user.email}) is not in this device's allowed accounts list.`);
              setGateStatus(errText, "var(--red)");
              authResolved = true;
              maybeHideSplash(false);
              return false;
            }

            // 3. Strict Per-Account Local Isolation (NEVER leak IndexedDB data across different emails!)
            const prevUid = localStorage.getItem(ACTIVE_UID_KEY);
            const sameReturningAccount = prevUid && prevUid === user.uid;
            if (!sameReturningAccount) {
              patients = [];
              shiftArchives = [];
              customTemplates = {};
              selectedPatientId = null;
              await localDB.clearAllUserData();
              localStorage.setItem(ACTIVE_UID_KEY, user.uid);
            } else {
              // Same returning clinician on same device: load offline cache in parallel
              const [storedTpls, storedArch, storedPts] = await Promise.all([
                localDB.getAllTemplates(),
                localDB.getAllArchives(),
                localDB.getAllPatients()
              ]);
              customTemplates = {};
              storedTpls.forEach((raw) => { customTemplates[raw.key] = normalizeTemplateObj(raw); });
              shiftArchives = storedArch;
              patients = storedPts;
            }

            if (emailLower) {
              addSavedGoogleAccount(emailLower, user.displayName || "", true);
            }

            cloudUser = user;
            isCurrentUserAdmin = !!access.isAdmin || isAdminUser(user);
            currentUserExpiresAt = isCurrentUserAdmin ? 0 : Number(access.expiresAt || 0);
            clearGateDenied();
            setAuthLocked(false);
            updateSyncBadge("syncing");
            const syncBadgeEl = document.getElementById("syncBadge");
            if (syncBadgeEl) syncBadgeEl.title = user.email || "";
            renderCloudAuthUI();
            populateComplaintSelects();
            renderBoard();

            authResolved = true;
            maybeHideSplash(false);

            // Auto-provision Dr. Amgad's additional Admin emails in Firestore when Admin signs in
            if (isCurrentUserAdmin) {
              ensureDefaultCoAdmins().catch(() => {});
            } else if (currentUserExpiresAt > 0) {
              const rem = formatSubRemaining(currentUserExpiresAt);
              if (!rem.expired && rem.daysLeft <= 3) {
                showToast(
                  lang === "ar"
                    ? `⚠️ تنبيه: متبقي ${rem.daysLeft} أيام على انتهاء اشتراكك — تواصل مع المسؤول للتجديد.`
                    : `⚠️ Reminder: ${rem.daysLeft} day(s) left on your subscription.`
                );
              }
            }

            // Merge local offline edits in background so real-time listeners attach without delay
            if (sameReturningAccount && (patients.length || shiftArchives.length || Object.keys(customTemplates).length)) {
              mergeLocalToCloud({
                patients,
                archives: shiftArchives,
                templates: Object.values(customTemplates).map(templateToStorage)
              }).catch((err) => console.warn("Merge warning:", err));
            }

            // Trigger any stashed QR shift handoff link now that this doctor is authenticated
            if (pendingHandoffParam) {
              const code = pendingHandoffParam;
              pendingHandoffParam = null;
              setTimeout(() => importShiftTransferFromBox(code), 450);
            }

            return true;
          } catch (err) {
            console.error("Sign-in verification error:", err);
            setAuthLocked(true);
            setGateStatus("❌ " + formatFriendlyAuthError(err), "var(--red)");
            authResolved = true;
            maybeHideSplash(true);
            return false;
          }
        },
        onSignedOut: async () => {
          try {
            const hadUser = !!cloudUser;
            cloudUser = null;
            isCurrentUserAdmin = false;
            currentUserExpiresAt = 0;
            stopAdminListener();
            if (hadUser) {
              await wipeLocalAccountState();
            }
            updateSyncBadge("local");
            renderCloudAuthUI();
            renderGateEmailSuggestions(true);
            setAuthLocked(true);
          } catch (err) {
            console.error("Sign-out handler error:", err);
          } finally {
            authResolved = true;
            maybeHideSplash(false);
          }
        },
        onPatientsSnapshot: (remotePatients, fromCache) => {
          patients = remotePatients;
          // Render immediately for 0ms UI latency, then persist locally in background
          renderBoard();
          if (document.getElementById("detailModal")?.classList.contains("open") && selectedPatientId) {
            const p = patients.find((x) => x.id === selectedPatientId);
            if (p) refreshDetailModalContent(p);
          }
          updateSyncBadge(fromCache && !navigator.onLine ? "offline" : "connected");
          localDB.replaceAllPatients(patients).catch(() => {});
        },
        onArchivesSnapshot: (remoteArchives) => {
          shiftArchives = remoteArchives;
          if (document.getElementById("archivesModal")?.classList.contains("open")) renderArchivesList();
          localDB.replaceAllArchives(shiftArchives).catch(() => {});
        },
        onTemplatesSnapshot: (remoteTpls) => {
          customTemplates = {};
          remoteTpls.forEach((raw) => { customTemplates[raw.key] = normalizeTemplateObj(raw); });
          populateComplaintSelects();
          if (document.getElementById("templatesModal")?.classList.contains("open")) {
            renderCustomTemplatesList();
            renderBuiltinGuidesBrowser();
          }
          localDB.replaceAllTemplates(remoteTpls).catch(() => {});
        },
        onSettingsSnapshot: (remotePrefs) => {
          if (!remotePrefs) return;
          if (remotePrefs.theme && remotePrefs.theme !== theme) applyTheme(remotePrefs.theme, false);
          if (remotePrefs.viewType && remotePrefs.viewType !== viewType) {
            viewType = remotePrefs.viewType;
            document.getElementById("viewCardsBtn")?.classList.toggle("active", viewType === "cards");
            document.getElementById("viewTableBtn")?.classList.toggle("active", viewType === "table");
          }
          if (remotePrefs.uiMode && remotePrefs.uiMode !== uiMode) applyUiMode(remotePrefs.uiMode, false);
          const hasExplicitLang = (() => {
            try { return Boolean(localStorage.getItem(LANG_EXPLICIT_KEY)); } catch { return false; }
          })();
          if (hasExplicitLang && remotePrefs.lang && remotePrefs.lang !== lang) setLanguage(remotePrefs.lang, false);
          localDB.saveSettings({ uiMode, lang, theme, viewType, updatedAt: remotePrefs.updatedAt || Date.now() }).catch(() => {});
        },
        onStatus: (st) => updateSyncBadge(st),
        onError: async (err) => {
          updateSyncBadge("error");
          // If Admin paused/revoked or subscription expired mid-session, Firestore returns permission-denied
          if (err?.code === "permission-denied" && cloudUser && !isCurrentUserAdmin) {
            const email = cloudUser.email || "";
            const exp = currentUserExpiresAt;
            const isExp = exp > 0 && Date.now() >= exp;
            await signOutUser();
            cloudUser = null;
            isCurrentUserAdmin = false;
            await wipeLocalAccountState();
            setAuthLocked(true);
            showGateDenied(email, isExp ? "expired" : "paused", exp);
          }
        }
      });
    } else {
      updateSyncBadge("offline");
      setAuthLocked(true);
      showGateDenied("", "offline_unverified");
      authResolved = true;
      maybeHideSplash(false);
    }

    // Refresh timers, LOS, subscription expiry, and optional overdue alerts every 30s (only when visible & unlocked)
    setInterval(async () => {
      if (document.hidden) return;
      if (!document.body.classList.contains("auth-locked")) {
        if (!isCurrentUserAdmin && currentUserExpiresAt > 0 && Date.now() >= currentUserExpiresAt) {
          const email = cloudUser?.email || "";
          const exp = currentUserExpiresAt;
          await signOutUser();
          cloudUser = null;
          isCurrentUserAdmin = false;
          await wipeLocalAccountState();
          setAuthLocked(true);
          showGateDenied(email, "expired", exp);
          return;
        }
        if (!document.querySelector(".modal-backdrop.open")) {
          renderBoard();
        }
        checkOverdueAudioAlerts();
      }
    }, 30000);
  } catch (err) {
    console.error("Bootstrap error:", err);
    setAuthLocked(true);
    authResolved = true;
    maybeHideSplash(true);
  }
}

// Expose clean global namespace for inline HTML handlers
window.ERFlow = {
  t,
  copyText,
  dismissSplash,
  handleGateSignIn,
  retryGateSignIn,
  pickGateEmail,
  clearGateEmail,
  syncGateEmailClearBtn,
  copyDeniedEmail,
  openAdminModal,
  adminOnRoleChange,
  adminOnUnitChange,
  adminSetDurationPreset,
  adminAddAllowedEmail,
  adminRenewMonthly,
  adminToggleCustomRenew,
  adminApplyCustomRenew,
  adminToggleEmailActive,
  adminDeleteEmail,
  copyAdminInviteMessage,
  setUiMode: (m) => applyUiMode(m, true),
  setViewType,
  toggleLanguage,
  setLanguage: (l) => setLanguage(l, true),
  toggleDark,
  toggleSoundAlerts,
  toggleSimpleMenu,
  closeSimpleMenu,
  toggleOptionalAddFields,
  setFilter,
  setStatus,
  toggleCustomComplaintInput,
  openAddModal,
  saveNewPatient,
  openDetailModal,
  scanPatientFilePhoto,
  toggleChartTextBox,
  fillChartTextSample,
  runChartTextAutoFill,
  saveChartScanKeyAndResume,
  applyDetailChartScan,
  clearChartScanResult,
  addVitalReading,
  toggleGuideCheck,
  addOrderToTasks,
  applyOrderBundle,
  logQuickMed,
  changeCurrentComplaint,
  updateCurrentField,
  applyContingency,
  addTaskToCurrent,
  toggleTask,
  removeTask,
  deleteCurrentPatient,
  openCalcForCurrentPatient,
  setHandoverMode,
  setHandoverLang,
  printCurrentHandover,
  printFormattedShift,
  printActiveReportFormatted,
  copyShiftTransferLink,
  copyShiftTransferCode,
  importShiftTransferFromBox,
  showShiftQrCode,
  showSinglePatientQr,
  showAppLinkQr,
  openQrFullscreen,
  closeQrFullscreen,
  stepQrSlide,
  downloadCurrentQrPng,
  startQrCameraScan,
  stopQrCameraScan,
  toggleGoldenMilestone,
  addGoldenMilestone,
  openSafetyCheckModal,
  addSafetyOrder,
  openDischargeModal,
  setDischargeLang,
  printPatientDischarge,
  copyPatientDischarge,
  exportShiftReport,
  setShiftReportMode,
  setShiftReportLang,
  printShiftReport,
  openArchivesModal,
  archiveCurrentShift,
  viewArchiveHandover,
  printArchiveReport,
  exportArchiveCsv,
  restoreArchive,
  deleteArchive,
  openTemplatesModal,
  renderBuiltinGuidesBrowser,
  customizeBuiltinGuide,
  saveCustomTemplate,
  editCustomTemplate,
  deleteCustomTemplate,
  resetCustomTemplateForm,
  openCloudModal,
  addSavedGoogleAccount,
  removeSavedGoogleAccount,
  toggleGoogleAccountLock,
  handleGoogleSignIn,
  handleSignOut,
  forceCloudSync,
  exportJson,
  importJson,
  exportCurrentCsv,
  loadDemoCases,
  clearDemoOrReset,
  openModal,
  closeModal,
  switchTab,
  appendCalcToPatient,
  addCalcOrder,
  renderBoard,
  calcs,
  codeBlue,
  smartIntake,
  labs: labsCtrl
};

init();
