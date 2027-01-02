// Firebase Auth (Google Sign-In popup) + Firestore Enterprise real-time sync engine
// Uses per-user isolated subcollections (/users/{uid}/patients, /users/{uid}/shiftArchives,
// /users/{uid}/customTemplates) and /userSettings/{uid} to prevent cross-user ID collisions.

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithCredential,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  getDoc,
  getDocFromServer,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

export const OperationType = {
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write"
};

export const OWNER_ADMIN_EMAIL = "amjad.pro.use@gmail.com";
export const DEFAULT_CO_ADMINS = [
  { email: "dr.amgad.daffallah@gmail.com", label: "د. أمجد — Admin" },
  { email: "amj.gxg@gmail.com", label: "د. أمجد (AMJ.GXG) — Admin" },
  { email: "amjaddaf2@gmail.com", label: "د. أمجد (AMJADDAF2) — Admin" }
];
export const SUPPORT_CONTACT = {
  email: "dr.amgad.daffallah@gmail.com",
  whatsappDisplay: "+249962769660",
  whatsappWa: "249962769660"
};
export const DEFAULT_SUBSCRIPTION_DAYS = 31;
export const MS_PER_DAY = 86400000;

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const MAX_TS = 4102444800000; // 2100-01-01T00:00:00Z

let app = null;
let auth = null;
let db = null;
let firebaseReady = false;
let unsubscribers = [];
let sessionIsAdmin = false;

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function isValidEmailAddress(email) {
  const e = normalizeEmail(email);
  return e.length >= 5 && e.length <= 160 && EMAIL_RE.test(e);
}

export function isBootstrapAdminUser(user) {
  return !!(user && user.emailVerified === true && normalizeEmail(user.email) === OWNER_ADMIN_EMAIL);
}

export function isAdminUser(user) {
  return isBootstrapAdminUser(user) || (!!user && user.emailVerified === true && sessionIsAdmin);
}

export function computeDurationDays(amount, unit = "days") {
  if (unit === "unlimited") return 0;
  const n = Math.max(1, Math.round(Number(amount) || 0));
  if (unit === "years") return Math.min(36500, n * 365);
  if (unit === "months") return Math.min(36500, n * DEFAULT_SUBSCRIPTION_DAYS);
  return Math.min(36500, n);
}

function clampInt(val, min, max, fallback) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampTs(val, fallback = Date.now()) {
  return clampInt(val, 1, MAX_TS, Math.min(MAX_TS, Math.max(1, Math.round(fallback))));
}

function safeDocId(raw, prefix) {
  const clean = String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
  return clean || `${prefix}_${Date.now()}`;
}

export function handleFirestoreError(error, operationType, path) {
  const u = auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId || null,
      providerInfo: u?.providerData?.map((p) => ({ providerId: p.providerId, email: p.email })) || []
    }
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizePatientForFirestore(p, uid, existingCreatedAt = null) {
  const now = Date.now();
  const createdAt = clampTs(existingCreatedAt || p.createdAt, now);
  const updatedAt = Math.max(createdAt, clampTs(p.updatedAt, now));

  const vitals = (Array.isArray(p.vitalsHistory) ? p.vitalsHistory : []).slice(-120).map((v) => ({
    ts: clampTs(v.ts, now),
    sbp: String(v.sbp ?? "").slice(0, 10),
    dbp: String(v.dbp ?? "").slice(0, 10),
    hr: String(v.hr ?? "").slice(0, 10),
    rr: String(v.rr ?? "").slice(0, 10),
    spo2: String(v.spo2 ?? "").slice(0, 10),
    temp: String(v.temp ?? "").slice(0, 10),
    o2: v.o2 === "yes" ? "yes" : "no",
    avpu: ["A", "C", "V", "P", "U"].includes(v.avpu) ? v.avpu : "A",
    rbs: String(v.rbs ?? "").slice(0, 10),
    news2: clampInt(v.news2, 0, 30, 0),
    qsofa: clampInt(v.qsofa, 0, 3, 0),
    map: v.map !== null && v.map !== undefined ? Math.round(Number(v.map)) : null,
    shockIndex: v.shockIndex !== null && v.shockIndex !== undefined ? Math.round(Number(v.shockIndex) * 100) / 100 : null,
    hasRedSingle: !!v.hasRedSingle,
    alerts: Array.isArray(v.alerts) ? v.alerts.slice(0, 12) : []
  }));

  const tasks = (Array.isArray(p.tasks) ? p.tasks : []).slice(0, 100).map((tk) => ({
    id: String(tk.id || "t-" + now).slice(0, 60),
    text: String(tk.text || "").slice(0, 300),
    done: !!tk.done
  }));

  const checkedItems = (Array.isArray(p.checkedItems) ? p.checkedItems : [])
    .slice(0, 100)
    .map((x) => String(x).slice(0, 200));

  const validLabStatuses = new Set(["normal", "high", "low", "crit_high", "crit_low"]);
  const labs = (Array.isArray(p.labs) ? p.labs : []).slice(-30).map((panel, idx) => ({
    id: String(panel?.id || `lab_${now}_${idx}`).slice(0, 60),
    ts: clampTs(panel?.ts, now),
    panelName: String(panel?.panelName || "Lab Panel").slice(0, 80),
    hasPhoto: !!panel?.hasPhoto,
    items: (Array.isArray(panel?.items) ? panel.items : []).slice(0, 50).map((it) => ({
      name: String(it?.name || "Lab").slice(0, 40),
      value: String(it?.value ?? "").slice(0, 24),
      unit: String(it?.unit || "").slice(0, 20),
      refRange: String(it?.refRange || "").slice(0, 32),
      status: validLabStatuses.has(it?.status) ? it.status : "normal"
    }))
  }));

  const VALID_GOLDEN_KEYS = new Set([
    "ecg_10", "ct_20", "tpa_45", "abx_60", "lactate_30",
    "epi_5", "dka_fluids_30", "efast_15", "analgesia_30"
  ]);
  const goldenTimes = {};
  if (p.goldenTimes && typeof p.goldenTimes === "object" && !Array.isArray(p.goldenTimes)) {
    for (const [k, v] of Object.entries(p.goldenTimes)) {
      if (VALID_GOLDEN_KEYS.has(k) && v != null && Number.isFinite(Number(v)) && Number(v) > 0) {
        goldenTimes[k] = clampTs(v, now);
      }
    }
  }

  return {
    ownerId: uid,
    bed: String(p.bed || "Bed").slice(0, 60) || "Bed",
    age: String(p.age ?? "").slice(0, 12),
    sex: p.sex === "F" ? "F" : "M",
    status: ["red", "yellow", "green", "gray"].includes(p.status) ? p.status : "yellow",
    complaint: String(p.complaint || "__custom__").slice(0, 80) || "__custom__",
    customComplaint: String(p.customComplaint || "").slice(0, 200),
    workingDx: String(p.workingDx || "").slice(0, 200),
    disposition: String(p.disposition || "workup").slice(0, 40),
    consultTeam: String(p.consultTeam || "none").slice(0, 40),
    givenMeds: String(p.givenMeds || "").slice(0, 800),
    contingency: String(p.contingency || "").slice(0, 800),
    intervalMin: clampInt(p.intervalMin, 5, 240, 30),
    createdAt,
    updatedAt,
    notes: String(p.notes || "").slice(0, 5000),
    vitalsHistory: vitals,
    checkedItems,
    tasks,
    labs,
    goldenTimes
  };
}

function sanitizeArchiveForFirestore(a, uid, existingArchivedAt = null) {
  const now = Date.now();
  const validLabStatuses = new Set(["normal", "high", "low", "crit_high", "crit_low"]);
  const validGoldenKeys = new Set([
    "ecg_10", "ct_20", "tpa_45", "abx_60", "lactate_30",
    "epi_5", "dka_fluids_30", "efast_15", "analgesia_30"
  ]);
  const safePatients = (Array.isArray(a.patients) ? a.patients : []).slice(0, 150).map((p) => {
    const gt = {};
    if (p.goldenTimes && typeof p.goldenTimes === "object" && !Array.isArray(p.goldenTimes)) {
      for (const [k, v] of Object.entries(p.goldenTimes)) {
        if (validGoldenKeys.has(k) && v != null && Number.isFinite(Number(v)) && Number(v) > 0) {
          gt[k] = clampTs(v, now);
        }
      }
    }
    return {
      id: String(p.id || "").slice(0, 80),
      bed: String(p.bed || "").slice(0, 60),
      age: String(p.age ?? "").slice(0, 12),
      sex: p.sex === "F" ? "F" : "M",
      status: ["red", "yellow", "green", "gray"].includes(p.status) ? p.status : "gray",
      complaint: String(p.complaint || "").slice(0, 80),
      customComplaint: String(p.customComplaint || "").slice(0, 200),
      workingDx: String(p.workingDx || "").slice(0, 200),
      disposition: String(p.disposition || "workup").slice(0, 40),
      consultTeam: String(p.consultTeam || "none").slice(0, 40),
      givenMeds: String(p.givenMeds || "").slice(0, 800),
      contingency: String(p.contingency || "").slice(0, 800),
      notes: String(p.notes || "").slice(0, 2000),
      createdAt: clampTs(p.createdAt, now),
      intervalMin: clampInt(p.intervalMin, 5, 240, 30),
      vitalsHistory: Array.isArray(p.vitalsHistory) ? p.vitalsHistory.slice(-15) : [],
      checkedItems: Array.isArray(p.checkedItems) ? p.checkedItems.slice(0, 40) : [],
      tasks: Array.isArray(p.tasks) ? p.tasks.slice(0, 40) : [],
      labs: (Array.isArray(p.labs) ? p.labs : []).slice(-10).map((panel, idx) => ({
        id: String(panel?.id || `lab_${now}_${idx}`).slice(0, 60),
        ts: clampTs(panel?.ts, now),
        panelName: String(panel?.panelName || "Lab Panel").slice(0, 80),
        hasPhoto: !!panel?.hasPhoto,
        items: (Array.isArray(panel?.items) ? panel.items : []).slice(0, 30).map((it) => ({
          name: String(it?.name || "Lab").slice(0, 40),
          value: String(it?.value ?? "").slice(0, 24),
          unit: String(it?.unit || "").slice(0, 20),
          refRange: String(it?.refRange || "").slice(0, 32),
          status: validLabStatuses.has(it?.status) ? it.status : "normal"
        }))
      })),
      goldenTimes: gt
    };
  });

  // Compute counts directly from safePatients so counts sum === patientCount strictly
  const counts = { red: 0, yellow: 0, green: 0, gray: 0 };
  safePatients.forEach((p) => { counts[p.status]++; });

  const avgRaw = Number(a.avgNews2);
  const avgNews2 = Number.isFinite(avgRaw) ? Math.min(30, Math.max(0, Math.round(avgRaw * 10) / 10)) : 0;

  return {
    ownerId: uid,
    title: String(a.title || "ER Shift").slice(0, 160) || "ER Shift",
    archivedAt: clampTs(existingArchivedAt || a.archivedAt, now),
    patientCount: safePatients.length,
    counts,
    avgNews2,
    summary: String(a.summary || "").slice(0, 3000),
    patients: safePatients
  };
}

function sanitizeTemplateForFirestore(tpl, uid) {
  const safeKey = safeDocId(tpl.key, "custom");
  const nameAr = String(tpl.nameAr || tpl.name?.ar || "").slice(0, 160);
  const nameEn = String(tpl.nameEn || tpl.name?.en || "").slice(0, 160);
  return {
    ownerId: uid,
    key: safeKey,
    nameAr: nameAr || nameEn || safeKey,
    nameEn: nameEn || nameAr || safeKey,
    redFlags: (Array.isArray(tpl.redFlags) ? tpl.redFlags : []).slice(0, 40).map((s) => String(s).slice(0, 200)),
    history: (Array.isArray(tpl.history) ? tpl.history : []).slice(0, 40).map((s) => String(s).slice(0, 200)),
    exam: (Array.isArray(tpl.exam) ? tpl.exam : []).slice(0, 40).map((s) => String(s).slice(0, 200)),
    ddx: (Array.isArray(tpl.ddx) ? tpl.ddx : []).slice(0, 40).map((s) => String(s).slice(0, 140)),
    orders: (Array.isArray(tpl.orders) ? tpl.orders : []).slice(0, 40).map((s) => String(s).slice(0, 200)),
    updatedAt: clampTs(tpl.updatedAt, Date.now())
  };
}

function sanitizeSettingsForFirestore(prefs, uid) {
  return {
    ownerId: uid,
    uiMode: prefs.uiMode === "pro" ? "pro" : "simple",
    lang: ["en", "ar", "de"].includes(prefs.lang) ? prefs.lang : "en",
    theme: prefs.theme === "dark" ? "dark" : "light",
    viewType: prefs.viewType === "table" ? "table" : "cards",
    updatedAt: clampTs(prefs.updatedAt, Date.now())
  };
}

function isCapacitorNative() {
  try {
    return Boolean(window.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

function withTimeout(promise, ms, label = "timeout") {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Operation timed out (${label})`);
      err.code = "timeout";
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function fetchJsonWithTimeout(url, ms = 5500) {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
  try {
    const res = await fetch(url, { cache: "no-cache", signal: ctrl?.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function initFirebase() {
  try {
    let cfg;
    try {
      cfg = await fetchJsonWithTimeout("./firebase-applet-config.json", 5500);
    } catch {
      const res = await fetch("./firebase-applet-config.json");
      if (!res.ok) throw new Error("Missing firebase-applet-config.json");
      cfg = await res.json();
    }
    app = initializeApp(cfg);
    if (isCapacitorNative()) {
      // Avoid WKWebView auth hang in iOS Capacitor by explicitly using IndexedDB persistence
      try {
        auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
      } catch {
        auth = getAuth(app);
      }
    } else {
      auth = getAuth(app);
    }
    try {
      db = initializeFirestore(
        app,
        { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) },
        cfg.firestoreDatabaseId
      );
    } catch {
      db = getFirestore(app, cfg.firestoreDatabaseId);
    }
    firebaseReady = true;
    if (isCapacitorNative()) {
      ensureAppUrlListener();
      // Handle cold-start deep link if Android restarted the activity while Chrome was open
      window.Capacitor?.Plugins?.App?.getLaunchUrl?.()
        .then((res) => {
          if (res?.url) handleIncomingMobileAuthUrl(res.url);
        })
        .catch(() => {});
    } else {
      // Complete any pending web signInWithRedirect without blocking app boot
      getRedirectResult(auth).catch((err) => {
        const code = String(err?.code || "");
        if (code && code !== "auth/no-auth-event" && code !== "auth/null-user") {
          window.dispatchEvent(new CustomEvent("erflow-web-auth-error", {
            detail: { code, message: err?.message || String(err) }
          }));
        }
      });
    }
    return { ready: true, projectId: cfg.projectId, databaseId: cfg.firestoreDatabaseId };
  } catch (err) {
    console.warn("Firebase offline/local-only mode:", err);
    firebaseReady = false;
    return { ready: false, error: err.message };
  }
}

export function isFirebaseReady() {
  return firebaseReady;
}

export function getCurrentUser() {
  return auth?.currentUser || null;
}

export function isEmbeddedPreview() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getStandaloneBrowserUrl() {
  const u = new URL(window.location.href);
  if (u.hostname === "127.0.0.1") u.hostname = "localhost";
  return u.toString();
}

const MOBILE_AUTH_BRIDGE_URL = "https://er-flow-triage.cloud.run/mobile-auth.html";
const MOBILE_OAUTH_STATE_STORAGE_KEY = "erflow_mobile_oauth_state_v1";
const MOBILE_OAUTH_TTL_MS = 10 * 60 * 1000;
let appUrlListenerRegistered = false;
let lastHandledCallbackUrl = "";

function generateAuthNonce() {
  const bytes = new Uint8Array(18);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function savePendingOAuthState(state) {
  try {
    localStorage.setItem(MOBILE_OAUTH_STATE_STORAGE_KEY, JSON.stringify({ state, ts: Date.now() }));
  } catch {}
}

function verifyAndConsumeOAuthState(state) {
  if (!state) return false;
  try {
    const raw = localStorage.getItem(MOBILE_OAUTH_STATE_STORAGE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || saved.state !== state) return false;
    if (Date.now() - Number(saved.ts || 0) > MOBILE_OAUTH_TTL_MS) {
      localStorage.removeItem(MOBILE_OAUTH_STATE_STORAGE_KEY);
      return false;
    }
    localStorage.removeItem(MOBILE_OAUTH_STATE_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function parseMobileAuthCallbackUrl(rawUrl) {
  if (!rawUrl || !String(rawUrl).startsWith("com.erflow.triage://auth-callback")) return null;
  const str = String(rawUrl);
  const hashIdx = str.indexOf("#");
  const queryIdx = str.indexOf("?");
  let payload = "";
  if (queryIdx >= 0 && (hashIdx < 0 || queryIdx < hashIdx)) {
    payload = hashIdx >= 0 ? str.slice(queryIdx + 1, hashIdx) : str.slice(queryIdx + 1);
  } else if (hashIdx >= 0) {
    payload = str.slice(hashIdx + 1);
  }
  const p = new URLSearchParams(payload);
  return {
    state: p.get("state") || "",
    idToken: p.get("idToken") || "",
    accessToken: p.get("accessToken") || "",
    error: p.get("error") || ""
  };
}

async function handleIncomingMobileAuthUrl(rawUrl) {
  if (!rawUrl || rawUrl === lastHandledCallbackUrl) return;
  const parsed = parseMobileAuthCallbackUrl(rawUrl);
  if (!parsed) return;

  if (!verifyAndConsumeOAuthState(parsed.state)) {
    return;
  }
  lastHandledCallbackUrl = rawUrl;
  window.Capacitor?.Plugins?.Browser?.close?.().catch?.(() => {});

  if (parsed.error) {
    window.dispatchEvent(new CustomEvent("erflow-mobile-auth-error", { detail: { message: parsed.error } }));
    return;
  }
  if (!parsed.idToken && !parsed.accessToken) {
    window.dispatchEvent(new CustomEvent("erflow-mobile-auth-error", { detail: { message: "Sign-in callback missing Google credentials." } }));
    return;
  }
  if (!auth) {
    window.dispatchEvent(new CustomEvent("erflow-mobile-auth-error", { detail: { message: "Firebase is not initialized yet." } }));
    return;
  }

  window.dispatchEvent(new CustomEvent("erflow-mobile-auth-completing"));
  try {
    const credential = GoogleAuthProvider.credential(parsed.idToken || null, parsed.accessToken || null);
    await signInWithCredential(auth, credential);
  } catch (err) {
    window.dispatchEvent(new CustomEvent("erflow-mobile-auth-error", { detail: { message: err?.message || String(err) } }));
  }
}

function ensureAppUrlListener() {
  if (appUrlListenerRegistered || !isCapacitorNative()) return;
  const appPlugin = window.Capacitor?.Plugins?.App;
  if (!appPlugin?.addListener) return;
  appUrlListenerRegistered = true;

  appPlugin.addListener("appUrlOpen", ({ url }) => {
    if (url) handleIncomingMobileAuthUrl(url);
  });
}

async function openMobileAuthInExternalBrowser(loginHintEmail = "") {
  ensureAppUrlListener();
  const state = generateAuthNonce();
  savePendingOAuthState(state);

  const url = new URL(MOBILE_AUTH_BRIDGE_URL);
  url.searchParams.set("state", state);
  const hint = String(loginHintEmail || "").trim();
  if (hint) url.searchParams.set("hint", hint);
  const targetUrl = url.toString();

  const cap = window.Capacitor;
  const extBrowser = cap?.Plugins?.ExternalBrowser;
  const capBrowser = cap?.Plugins?.Browser;

  // Prefer real external browser (Chrome) via ExternalBrowserPlugin on Android to avoid Custom Tabs premature dismissal
  if (extBrowser?.openExternalUrl) {
    await extBrowser.openExternalUrl({ url: targetUrl });
    return;
  }
  if (typeof cap?.nativePromise === "function" && cap?.getPlatform?.() === "android") {
    try {
      await cap.nativePromise("ExternalBrowser", "openExternalUrl", { url: targetUrl });
      return;
    } catch {}
  }
  if (capBrowser?.open) {
    await capBrowser.open({ url: targetUrl });
    return;
  }
  window.open(targetUrl, "_system");
}

export async function signInWithGoogle(loginHintEmail = "") {
  if (!firebaseReady || !auth) throw new Error("Firebase is not initialized");

  // Native iOS/Android Capacitor shell:
  // 1) Try native 1-tap Credential Manager / GIDSignIn when SHA-1/iOS OAuth is active
  // 2) Automatically launch real external Chrome/Safari via mobile-auth.html -> com.erflow.triage://auth-callback
  if (isCapacitorNative()) {
    ensureAppUrlListener();
    const cap = window.Capacitor;
    const nativeAuth = cap?.Plugins?.FirebaseAuthentication;
    const callNative = (method, opts) => {
      if (nativeAuth && typeof nativeAuth[method] === "function") {
        return nativeAuth[method](opts);
      }
      if (typeof cap?.nativePromise === "function") {
        return cap.nativePromise("FirebaseAuthentication", method, opts);
      }
      return null;
    };

    const isCancel = (err) => {
      const m = String(err?.message || err?.code || "").toLowerCase();
      return m.includes("cancel") || m.includes("dismiss") || m.includes("12501") || m.includes("aborted");
    };

    const platform = cap?.getPlatform?.() || "";
    let result = null;

    // 1) Try native 1-tap Google Sign-In first
    try {
      const promise = callNative("signInWithGoogle", platform === "android"
        ? { useCredentialManager: true }
        : { mode: "popup" }
      );
      if (promise) {
        result = await promise;
      }
    } catch (err) {
      if (isCancel(err)) throw err;
      console.warn("Native 1-tap Google Sign-In unavailable, launching external browser OAuth:", err);
    }

    // 2) Open real external browser (Chrome/Safari) — appUrlOpen completes signInWithCredential automatically on return
    if (!result) {
      await openMobileAuthInExternalBrowser(loginHintEmail);
      return { pendingExternalAuth: true };
    }

    const idToken = result?.credential?.idToken;
    const accessToken = result?.credential?.accessToken;
    if (!idToken && !accessToken) {
      throw new Error("Google sign-in did not return credentials.");
    }
    const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
    const cred = await signInWithCredential(auth, credential);
    return cred.user;
  }

  if (window.location.hostname === "127.0.0.1") {
    const u = new URL(window.location.href);
    u.hostname = "localhost";
    window.location.replace(u.toString());
    return null;
  }
  const hint = String(loginHintEmail || "").trim();
  const provider = new GoogleAuthProvider();
  const params = { prompt: "select_account" };
  if (isValidEmailAddress(hint)) params.login_hint = normalizeEmail(hint);
  provider.setCustomParameters(params);
  try {
    const cred = await signInWithPopup(auth, provider);
    return cred.user;
  } catch (err) {
    const code = String(err?.code || "");
    if (
      !isEmbeddedPreview() &&
      (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment")
    ) {
      await signInWithRedirect(auth, provider);
      return { redirecting: true };
    }
    throw err;
  }
}

export async function signOutUser() {
  stopListeners();
  if (isCapacitorNative()) {
    try {
      await window.Capacitor?.Plugins?.FirebaseAuthentication?.signOut?.();
    } catch {}
  }
  if (auth) await signOut(auth);
}

export function stopListeners() {
  unsubscribers.forEach((u) => {
    try { u(); } catch {}
  });
  unsubscribers = [];
}

export function observeAuth(callbacks) {
  if (!firebaseReady || !auth) return () => {};
  return onAuthStateChanged(auth, async (user) => {
    stopListeners();
    if (!user) {
      callbacks.onSignedOut?.();
      return;
    }

    const proceed = await callbacks.onSignedIn?.(user);
    const uid = user.uid;
    if (proceed === false || auth?.currentUser?.uid !== uid) {
      stopListeners();
      return;
    }

    // Non-blocking connectivity probe so real-time patient listeners attach immediately
    withTimeout(getDocFromServer(doc(db, "userSettings", uid)), 5000, "settings_probe").catch((err) => {
      if (auth?.currentUser?.uid !== uid) return;
      const msg = String(err?.message || "").toLowerCase();
      if (!navigator.onLine || msg.includes("offline") || err?.code === "unavailable" || err?.code === "timeout") {
        callbacks.onStatus?.("offline");
      }
    });

    // 1. User-scoped Patients listener
    const patientsCol = collection(db, "users", uid, "patients");
    unsubscribers.push(
      onSnapshot(
        patientsCol,
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          callbacks.onPatientsSnapshot?.(items, snap.metadata.fromCache);
        },
        (err) => {
          callbacks.onError?.(err);
          try { handleFirestoreError(err, OperationType.LIST, `users/${uid}/patients`); } catch {}
        }
      )
    );

    // 2. User-scoped Shift Archives listener
    const archivesCol = collection(db, "users", uid, "shiftArchives");
    unsubscribers.push(
      onSnapshot(
        archivesCol,
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0));
          callbacks.onArchivesSnapshot?.(items);
        },
        (err) => {
          callbacks.onError?.(err);
          try { handleFirestoreError(err, OperationType.LIST, `users/${uid}/shiftArchives`); } catch {}
        }
      )
    );

    // 3. User-scoped Custom Templates listener
    const tplsCol = collection(db, "users", uid, "customTemplates");
    unsubscribers.push(
      onSnapshot(
        tplsCol,
        (snap) => {
          const items = snap.docs.map((d) => ({ key: d.id, ...d.data() }));
          callbacks.onTemplatesSnapshot?.(items);
        },
        (err) => {
          callbacks.onError?.(err);
          try { handleFirestoreError(err, OperationType.LIST, `users/${uid}/customTemplates`); } catch {}
        }
      )
    );

    // 4. User Settings listener
    const settingsRef = doc(db, "userSettings", uid);
    unsubscribers.push(
      onSnapshot(
        settingsRef,
        (snap) => {
          if (snap.exists()) {
            callbacks.onSettingsSnapshot?.(snap.data());
          }
        },
        (err) => {
          callbacks.onError?.(err);
          try { handleFirestoreError(err, OperationType.GET, `userSettings/${uid}`); } catch {}
        }
      )
    );
  });
}

// Merge local IndexedDB data into user's own Firestore subcollections on sign-in
export async function mergeLocalToCloud(localData) {
  const user = auth?.currentUser;
  if (!user || !db) return;

  const uid = user.uid;
  try {
    // Patients
    const pSnap = await getDocs(collection(db, "users", uid, "patients"));
    const remotePMap = new Map(pSnap.docs.map((d) => [d.id, d.data()]));
    for (const p of localData.patients || []) {
      const pid = safeDocId(p.id, "p");
      if (pid.startsWith("demo-") && remotePMap.size > 0) continue;
      const remote = remotePMap.get(pid);
      if (!remote || (p.updatedAt || 0) > (remote.updatedAt || 0)) {
        const payload = sanitizePatientForFirestore(p, uid, remote?.createdAt || null);
        await setDoc(doc(db, "users", uid, "patients", pid), payload);
      }
    }

    // Archives
    const aSnap = await getDocs(collection(db, "users", uid, "shiftArchives"));
    const remoteAMap = new Map(aSnap.docs.map((d) => [d.id, d.data()]));
    for (const a of localData.archives || []) {
      const aid = safeDocId(a.id, "arch");
      if (!remoteAMap.has(aid)) {
        const payload = sanitizeArchiveForFirestore(a, uid, null);
        await setDoc(doc(db, "users", uid, "shiftArchives", aid), payload);
      }
    }

    // Templates
    const tSnap = await getDocs(collection(db, "users", uid, "customTemplates"));
    const remoteTMap = new Map(tSnap.docs.map((d) => [d.id, d.data()]));
    for (const tpl of localData.templates || []) {
      const payload = sanitizeTemplateForFirestore(tpl, uid);
      const remote = remoteTMap.get(payload.key);
      if (!remote || (payload.updatedAt || 0) > (remote.updatedAt || 0)) {
        await setDoc(doc(db, "users", uid, "customTemplates", payload.key), payload);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/mergeLocalToCloud`);
  }
}

export async function cloudSavePatient(p, existingCreatedAt = null) {
  const user = auth?.currentUser;
  if (!user || !db) return;
  const pid = safeDocId(p.id, "p");
  const path = `users/${user.uid}/patients/${pid}`;
  try {
    await setDoc(doc(db, "users", user.uid, "patients", pid), sanitizePatientForFirestore(p, user.uid, existingCreatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudUpsertPatients(list) {
  const user = auth?.currentUser;
  if (!user || !db) return;
  const uid = user.uid;
  const colPath = `users/${uid}/patients`;
  try {
    const snap = await getDocs(collection(db, "users", uid, "patients"));
    const remoteMap = new Map(snap.docs.map((d) => [d.id, d.data()]));
    for (const p of list || []) {
      const pid = safeDocId(p.id, "p");
      const remote = remoteMap.get(pid);
      const payload = sanitizePatientForFirestore(p, uid, remote?.createdAt || null);
      await setDoc(doc(db, "users", uid, "patients", pid), payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, colPath);
  }
}

export async function cloudDeletePatient(id) {
  const user = auth?.currentUser;
  if (!user || !db) return;
  const pid = safeDocId(id, "p");
  const path = `users/${user.uid}/patients/${pid}`;
  try {
    await deleteDoc(doc(db, "users", user.uid, "patients", pid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudSaveArchive(a) {
  const user = auth?.currentUser;
  if (!user || !db) return;
  const aid = safeDocId(a.id, "arch");
  const path = `users/${user.uid}/shiftArchives/${aid}`;
  try {
    await setDoc(doc(db, "users", user.uid, "shiftArchives", aid), sanitizeArchiveForFirestore(a, user.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeleteArchive(id) {
  const user = auth?.currentUser;
  if (!user || !db) return;
  const aid = safeDocId(id, "arch");
  const path = `users/${user.uid}/shiftArchives/${aid}`;
  try {
    await deleteDoc(doc(db, "users", user.uid, "shiftArchives", aid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudSaveTemplate(tpl) {
  const user = auth?.currentUser;
  if (!user || !db) return;
  const payload = sanitizeTemplateForFirestore(tpl, user.uid);
  const path = `users/${user.uid}/customTemplates/${payload.key}`;
  try {
    await setDoc(doc(db, "users", user.uid, "customTemplates", payload.key), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function cloudDeleteTemplate(key) {
  const user = auth?.currentUser;
  if (!user || !db) return;
  const safeKey = safeDocId(key, "custom");
  const path = `users/${user.uid}/customTemplates/${safeKey}`;
  try {
    await deleteDoc(doc(db, "users", user.uid, "customTemplates", safeKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function cloudSaveSettings(prefs) {
  const user = auth?.currentUser;
  if (!user || !db) return;
  const path = `userSettings/${user.uid}`;
  try {
    await setDoc(doc(db, "userSettings", user.uid), sanitizeSettingsForFirestore(prefs, user.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ===================== v5.1 INVITE-ONLY ALLOWLIST, MULTI-ADMIN & SUBSCRIPTIONS =====================
function evaluateAllowlistRecord(data, offline = false) {
  if (!data) {
    sessionIsAdmin = false;
    return { allowed: false, isAdmin: false, isBootstrapAdmin: false, reason: "not_invited" };
  }
  if (data.active !== true) {
    sessionIsAdmin = false;
    return { allowed: false, isAdmin: false, isBootstrapAdmin: false, reason: "paused", record: data };
  }
  const role = data.role === "admin" ? "admin" : "doctor";
  if (role === "admin") {
    sessionIsAdmin = true;
    return { allowed: true, isAdmin: true, isBootstrapAdmin: false, reason: "co_admin", record: data, expiresAt: 0, offline };
  }
  const expiresAt = Number(data.expiresAt || 0);
  if (expiresAt > 0 && Date.now() >= expiresAt) {
    sessionIsAdmin = false;
    return { allowed: false, isAdmin: false, isBootstrapAdmin: false, reason: "expired", record: data, expiresAt, offline };
  }
  sessionIsAdmin = false;
  return { allowed: true, isAdmin: false, isBootstrapAdmin: false, reason: offline ? "invited_cached" : "invited", record: data, expiresAt, offline };
}

export async function checkUserAccess(user) {
  sessionIsAdmin = false;
  if (!user || !user.email) {
    return { allowed: false, isAdmin: false, isBootstrapAdmin: false, reason: "no_user" };
  }
  if (user.emailVerified !== true) {
    return { allowed: false, isAdmin: false, isBootstrapAdmin: false, reason: "unverified" };
  }
  const emailLower = normalizeEmail(user.email);
  if (emailLower === OWNER_ADMIN_EMAIL) {
    sessionIsAdmin = true;
    return { allowed: true, isAdmin: true, isBootstrapAdmin: true, reason: "owner_admin", expiresAt: 0, offline: false };
  }
  if (!db) {
    return { allowed: false, isAdmin: false, isBootstrapAdmin: false, reason: "offline_unverified" };
  }

  const ref = doc(db, "allowedUsers", emailLower);
  try {
    const snap = await withTimeout(getDocFromServer(ref), 6000, "allowlist");
    if (!snap.exists()) {
      return { allowed: false, isAdmin: false, isBootstrapAdmin: false, reason: "not_invited" };
    }
    return evaluateAllowlistRecord(snap.data(), false);
  } catch (err) {
    const msg = String(err?.message || "").toLowerCase();
    const isOffline = !navigator.onLine || msg.includes("offline") || err?.code === "unavailable" || err?.code === "timeout";
    if (isOffline) {
      try {
        const cached = await getDoc(ref);
        if (cached.exists()) {
          return evaluateAllowlistRecord(cached.data(), true);
        }
      } catch {}
      return { allowed: false, isAdmin: false, isBootstrapAdmin: false, reason: "offline_unverified" };
    }
    return { allowed: false, isAdmin: false, isBootstrapAdmin: false, reason: "error", error: err?.message || String(err) };
  }
}

export async function ensureDefaultCoAdmins() {
  const user = auth?.currentUser;
  if (!isAdminUser(user) || !db) return;
  for (const adminDef of DEFAULT_CO_ADMINS) {
    const emailLower = normalizeEmail(adminDef.email);
    if (!isValidEmailAddress(emailLower) || emailLower === OWNER_ADMIN_EMAIL) continue;
    const ref = doc(db, "allowedUsers", emailLower);
    try {
      let snap = null;
      try { snap = await getDocFromServer(ref); } catch { snap = await getDoc(ref); }
      const existing = snap?.exists() ? snap.data() : null;
      // Only seed or upgrade if missing or not yet marked as active admin
      if (!existing || existing.role !== "admin" || existing.active !== true) {
        const now = Date.now();
        const createdAt = existing ? clampTs(existing.createdAt, now) : clampTs(now, now);
        const updatedAt = Math.max(createdAt, clampTs(now, now));
        await setDoc(ref, {
          email: emailLower,
          label: String(existing?.label || adminDef.label).trim().slice(0, 100),
          role: "admin",
          active: true,
          expiresAt: 0,
          durationDays: 0,
          renewedAt: clampTs(now, now),
          addedBy: existing?.addedBy ? String(existing.addedBy).slice(0, 128) : user.uid,
          createdAt,
          updatedAt
        });
      }
    } catch (err) {
      console.warn("Co-admin bootstrap skip:", emailLower, err?.message || err);
    }
  }
}

export async function adminListAllowedUsers() {
  const user = auth?.currentUser;
  if (!isAdminUser(user) || !db) throw new Error("Admin access required");
  try {
    const snap = await getDocs(collection(db, "allowedUsers"));
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "allowedUsers");
  }
}

export function observeAllowedUsers(onSnap, onErr) {
  const user = auth?.currentUser;
  if (!isAdminUser(user) || !db) return () => {};
  return onSnapshot(
    collection(db, "allowedUsers"),
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const aAdmin = a.role === "admin" ? 1 : 0;
          const bAdmin = b.role === "admin" ? 1 : 0;
          if (aAdmin !== bAdmin) return bAdmin - aAdmin;
          return (b.createdAt || 0) - (a.createdAt || 0);
        });
      onSnap?.(items);
    },
    (err) => {
      onErr?.(err);
      try { handleFirestoreError(err, OperationType.LIST, "allowedUsers"); } catch {}
    }
  );
}

export async function adminSaveAllowedUser({
  email,
  label = "",
  role = "doctor",
  active = true,
  durationDays = DEFAULT_SUBSCRIPTION_DAYS,
  extendFromExisting = false
}) {
  const user = auth?.currentUser;
  if (!isAdminUser(user) || !db) throw new Error("Admin access required");
  const emailLower = normalizeEmail(email);
  if (!isValidEmailAddress(emailLower)) {
    throw new Error("Invalid email format");
  }
  if (emailLower === OWNER_ADMIN_EMAIL) {
    throw new Error("Owner admin is managed automatically");
  }
  const safeRole = role === "admin" ? "admin" : "doctor";
  const safeDays = safeRole === "admin" ? 0 : clampInt(durationDays, 0, 36500, DEFAULT_SUBSCRIPTION_DAYS);
  const ref = doc(db, "allowedUsers", emailLower);
  const now = Date.now();
  try {
    let existing = null;
    try {
      const snap = await getDocFromServer(ref);
      if (snap.exists()) existing = snap.data();
    } catch {
      const snap = await getDoc(ref);
      if (snap.exists()) existing = snap.data();
    }
    const createdAt = existing ? clampTs(existing.createdAt, now) : clampTs(now, now);
    const updatedAt = Math.max(createdAt, clampTs(now, now));
    let expiresAt = 0;
    if (safeRole === "doctor" && safeDays > 0) {
      const existingExp = Number(existing?.expiresAt || 0);
      const baseTs = (extendFromExisting && existingExp > now) ? existingExp : now;
      expiresAt = clampTs(baseTs + safeDays * MS_PER_DAY, now + DEFAULT_SUBSCRIPTION_DAYS * MS_PER_DAY);
    }
    const payload = {
      email: emailLower,
      label: String(label || existing?.label || "").trim().slice(0, 100),
      role: safeRole,
      active: active !== false,
      expiresAt,
      durationDays: safeDays,
      renewedAt: clampTs(now, now),
      addedBy: existing?.addedBy ? String(existing.addedBy).slice(0, 128) : user.uid,
      createdAt,
      updatedAt
    };
    await setDoc(ref, payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `allowedUsers/${emailLower}`);
  }
}

export async function adminRenewAllowedUser(email, durationDays = DEFAULT_SUBSCRIPTION_DAYS, { extendFromExisting = true } = {}) {
  const user = auth?.currentUser;
  if (!isAdminUser(user) || !db) throw new Error("Admin access required");
  const emailLower = normalizeEmail(email);
  if (!isValidEmailAddress(emailLower)) throw new Error("Invalid email format");
  const ref = doc(db, "allowedUsers", emailLower);
  try {
    let snap = null;
    try { snap = await getDocFromServer(ref); } catch { snap = await getDoc(ref); }
    if (!snap?.exists()) throw new Error("User record not found");
    const existing = snap.data();
    const now = Date.now();
    const createdAt = clampTs(existing.createdAt, now);
    const updatedAt = Math.max(createdAt, clampTs(now, now));
    const safeRole = existing.role === "admin" ? "admin" : "doctor";
    const safeDays = safeRole === "admin" ? 0 : clampInt(durationDays, 0, 36500, DEFAULT_SUBSCRIPTION_DAYS);
    let expiresAt = 0;
    if (safeRole === "doctor" && safeDays > 0) {
      const existingExp = Number(existing.expiresAt || 0);
      const baseTs = (extendFromExisting && existingExp > now) ? existingExp : now;
      expiresAt = clampTs(baseTs + safeDays * MS_PER_DAY, now + DEFAULT_SUBSCRIPTION_DAYS * MS_PER_DAY);
    }
    const payload = {
      email: emailLower,
      label: String(existing.label || "").slice(0, 100),
      role: safeRole,
      active: true,
      expiresAt,
      durationDays: safeDays,
      renewedAt: clampTs(now, now),
      addedBy: String(existing.addedBy || user.uid).slice(0, 128),
      createdAt,
      updatedAt
    };
    await setDoc(ref, payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `allowedUsers/${emailLower}`);
  }
}

export async function adminSetAllowedUserActive(email, active) {
  const user = auth?.currentUser;
  if (!isAdminUser(user) || !db) throw new Error("Admin access required");
  const emailLower = normalizeEmail(email);
  if (!isValidEmailAddress(emailLower)) throw new Error("Invalid email format");
  const ref = doc(db, "allowedUsers", emailLower);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("User record not found");
    const existing = snap.data();
    const now = Date.now();
    const createdAt = clampTs(existing.createdAt, now);
    const safeRole = existing.role === "admin" ? "admin" : "doctor";
    const existingExp = clampInt(existing.expiresAt ?? 0, 0, MAX_TS, 0);
    const existingDays = clampInt(existing.durationDays ?? (existingExp > 0 ? DEFAULT_SUBSCRIPTION_DAYS : 0), 0, 36500, DEFAULT_SUBSCRIPTION_DAYS);
    const payload = {
      email: emailLower,
      label: String(existing.label || "").slice(0, 100),
      role: safeRole,
      active: !!active,
      expiresAt: safeRole === "admin" ? 0 : existingExp,
      durationDays: safeRole === "admin" ? 0 : existingDays,
      renewedAt: clampTs(existing.renewedAt || createdAt, now),
      addedBy: String(existing.addedBy || user.uid).slice(0, 128),
      createdAt,
      updatedAt: Math.max(createdAt, clampTs(now, now))
    };
    await setDoc(ref, payload);
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `allowedUsers/${emailLower}`);
  }
}

export async function adminDeleteAllowedUser(email) {
  const user = auth?.currentUser;
  if (!isAdminUser(user) || !db) throw new Error("Admin access required");
  const emailLower = normalizeEmail(email);
  if (!isValidEmailAddress(emailLower)) throw new Error("Invalid email format");
  if (emailLower === OWNER_ADMIN_EMAIL || emailLower === normalizeEmail(user.email)) {
    throw new Error("Cannot delete owner admin or your own active admin account");
  }
  try {
    await deleteDoc(doc(db, "allowedUsers", emailLower));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `allowedUsers/${emailLower}`);
  }
}
