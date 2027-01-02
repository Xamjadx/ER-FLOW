// Offline-first IndexedDB storage engine for ER-Flow Command v3
// Automatically migrates legacy localStorage data from v2 on first run.

const DB_NAME = "ERFlowCommandDB";
const DB_VERSION = 2;

const LEGACY_KEYS = {
  patients: "er_flow_patients_v2",
  templates: "er_flow_custom_templates_v1",
  theme: "er_flow_theme_v2",
  lang: "er_flow_lang_v2"
};

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB not supported"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = ev.target.result;
      if (!db.objectStoreNames.contains("patients")) {
        db.createObjectStore("patients", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("shiftArchives")) {
        db.createObjectStore("shiftArchives", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("customTemplates")) {
        db.createObjectStore("customTemplates", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("labAttachments")) {
        const labStore = db.createObjectStore("labAttachments", { keyPath: "id" });
        labStore.createIndex("byPatient", "patientId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function runTx(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    try {
      result = fn(store);
    } catch (err) {
      reject(err);
      return;
    }
    tx.oncomplete = () => resolve(result?.result !== undefined ? result.result : result);
    tx.onerror = () => reject(tx.error);
  });
}

async function getAll(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function getOne(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export const localDB = {
  async initAndMigrate() {
    try {
      const migrated = await getOne("settings", "migration_v3");
      if (migrated) return;

      // Migrate legacy v2 patients if present
      const rawPatients = localStorage.getItem(LEGACY_KEYS.patients);
      if (rawPatients) {
        try {
          const parsed = JSON.parse(rawPatients);
          if (Array.isArray(parsed) && parsed.length) {
            await this.replaceAllPatients(parsed.map((p) => ({
              ...p,
              age: p.age !== undefined && p.age !== null ? String(p.age) : "",
              updatedAt: p.updatedAt || p.createdAt || Date.now()
            })));
          }
        } catch {}
      }

      // Migrate legacy custom templates
      const rawTpls = localStorage.getItem(LEGACY_KEYS.templates);
      if (rawTpls) {
        try {
          const parsed = JSON.parse(rawTpls);
          if (parsed && typeof parsed === "object") {
            for (const [key, g] of Object.entries(parsed)) {
              await this.saveTemplate({
                key,
                nameAr: g.name?.ar || g.nameAr || key,
                nameEn: g.name?.en || g.nameEn || key,
                redFlags: Array.isArray(g.redFlags) ? g.redFlags : (g.redFlags?.ar || []),
                history: Array.isArray(g.history) ? g.history : (g.history?.ar || []),
                exam: Array.isArray(g.exam) ? g.exam : (g.exam?.ar || []),
                ddx: Array.isArray(g.ddx) ? g.ddx : [],
                orders: Array.isArray(g.orders) ? g.orders : (g.orders?.ar || []),
                updatedAt: Date.now()
              });
            }
          }
        } catch {}
      }

      // Migrate preferences (default launch language: English)
      const legacyTheme = localStorage.getItem(LEGACY_KEYS.theme) === "dark" ? "dark" : "light";
      const legacyLang = localStorage.getItem(LEGACY_KEYS.lang) === "ar" ? "ar" : "en";
      const existingPrefs = await getOne("settings", "prefs");
      if (!existingPrefs) {
        await this.saveSettings({
          uiMode: "simple",
          lang: legacyLang,
          theme: legacyTheme,
          viewType: "cards",
          updatedAt: Date.now()
        });
      }

      await runTx("settings", "readwrite", (s) => s.put({ id: "migration_v3", done: true, ts: Date.now() }));
    } catch (err) {
      console.warn("IndexedDB migration warning:", err);
    }
  },

  // Patients
  async getAllPatients() {
    try { return await getAll("patients"); } catch { return []; }
  },
  async savePatient(patient) {
    try { await runTx("patients", "readwrite", (s) => s.put(patient)); } catch (e) { console.error(e); }
  },
  async deletePatient(id) {
    try { await runTx("patients", "readwrite", (s) => s.delete(id)); } catch (e) { console.error(e); }
  },
  async replaceAllPatients(list) {
    try {
      await runTx("patients", "readwrite", (s) => {
        s.clear();
        (list || []).forEach((item) => s.put(item));
      });
    } catch (e) { console.error(e); }
  },

  // Shift Archives
  async getAllArchives() {
    try {
      const list = await getAll("shiftArchives");
      return list.sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0));
    } catch { return []; }
  },
  async saveArchive(archive) {
    try { await runTx("shiftArchives", "readwrite", (s) => s.put(archive)); } catch (e) { console.error(e); }
  },
  async deleteArchive(id) {
    try { await runTx("shiftArchives", "readwrite", (s) => s.delete(id)); } catch (e) { console.error(e); }
  },
  async replaceAllArchives(list) {
    try {
      await runTx("shiftArchives", "readwrite", (s) => {
        s.clear();
        (list || []).forEach((item) => s.put(item));
      });
    } catch (e) { console.error(e); }
  },

  // Custom Templates
  async getAllTemplates() {
    try { return await getAll("customTemplates"); } catch { return []; }
  },
  async saveTemplate(tpl) {
    try { await runTx("customTemplates", "readwrite", (s) => s.put(tpl)); } catch (e) { console.error(e); }
  },
  async deleteTemplate(key) {
    try { await runTx("customTemplates", "readwrite", (s) => s.delete(key)); } catch (e) { console.error(e); }
  },
  async replaceAllTemplates(list) {
    try {
      await runTx("customTemplates", "readwrite", (s) => {
        s.clear();
        (list || []).forEach((item) => s.put(item));
      });
    } catch (e) { console.error(e); }
  },

  // Settings
  async getSettings() {
    try {
      const s = await getOne("settings", "prefs");
      return s || { id: "prefs", uiMode: "simple", lang: "en", theme: "light", viewType: "cards", updatedAt: 0 };
    } catch {
      return { id: "prefs", uiMode: "simple", lang: "en", theme: "light", viewType: "cards", updatedAt: 0 };
    }
  },
  async saveSettings(prefs) {
    try {
      await runTx("settings", "readwrite", (s) => s.put({ id: "prefs", ...prefs, updatedAt: prefs.updatedAt || Date.now() }));
    } catch (e) { console.error(e); }
  },

  async hasInitializedDemoFlag() {
    try { return !!(await getOne("settings", "demo_seeded")); } catch { return false; }
  },
  async setInitializedDemoFlag() {
    try { await runTx("settings", "readwrite", (s) => s.put({ id: "demo_seeded", done: true })); } catch {}
  },

  // Lab Photo Attachments (stored strictly locally in IndexedDB, never sent to Firestore)
  async saveLabAttachment(att) {
    try { await runTx("labAttachments", "readwrite", (s) => s.put(att)); } catch (e) { console.error(e); }
  },
  async getLabAttachment(id) {
    try { return await getOne("labAttachments", id); } catch { return null; }
  },
  async deleteLabAttachment(id) {
    try { await runTx("labAttachments", "readwrite", (s) => s.delete(id)); } catch (e) { console.error(e); }
  },
  async deleteLabAttachmentsForPatient(patientId) {
    try {
      const all = await getAll("labAttachments");
      const toDelete = all.filter((a) => a.patientId === patientId);
      if (!toDelete.length) return;
      await runTx("labAttachments", "readwrite", (s) => {
        toDelete.forEach((a) => s.delete(a.id));
      });
    } catch (e) { console.error(e); }
  },

  // Strict per-account isolation: wipe local clinical stores on sign-out or account switch
  async clearAllUserData() {
    const stores = ["patients", "shiftArchives", "customTemplates", "labAttachments"];
    for (const st of stores) {
      try {
        await runTx(st, "readwrite", (s) => s.clear());
      } catch (e) { console.error(e); }
    }
    try {
      await runTx("settings", "readwrite", (s) => s.delete("demo_seeded"));
    } catch {}
  }
};
