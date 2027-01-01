// Patient Lab Sheet Photo OCR, Auto Reference-Range Flagging & Attachment Controller
// Stores structured lab results in patient.labs (synced to IndexedDB + Firestore)
// and stores compressed lab sheet photos strictly locally in IndexedDB (labAttachments).

import {
  compressImageFile,
  getSavedGeminiKey,
  saveGeminiKey
} from "./smart-intake.js";
import {
  evaluateLabStatus,
  parseLabFreeText,
  extractLabsWithGemini,
  formatLabFlagArrow,
  computeLabTrends
} from "./labs.js";
import { localDB } from "./db.js";

const SAMPLE_LABS_TEXT = [
  "WBC: 17.8 x10^9/L (4.0-11.0)",
  "Hb: 9.2 g/dL (12.0-17.5)",
  "PLT: 215 x10^9/L (150-450)",
  "Na+: 131 mmol/L (135-145)",
  "K+: 6.2 mmol/L (3.5-5.1)",
  "Cl-: 96 mmol/L (98-107)",
  "HCO3-: 14 mmol/L (22-28)",
  "Cr: 210 µmol/L (53-115)",
  "Glucose: 380 mg/dL (70-140)",
  "Albumin: 3.2 g/dL (3.5-5.0)",
  "pH: 7.24 (7.35-7.45)",
  "Lactate: 4.4 mmol/L (0.5-2.0)",
  "hs-Troponin: 12 ng/L (< 14)"
].join("\n");

const SAMPLE_FOLLOWUP_LABS_TEXT = [
  "Hb: 7.8 g/dL (12.0-17.5)",
  "K+: 5.1 mmol/L (3.5-5.1)",
  "HCO3-: 19 mmol/L (22-28)",
  "Lactate: 2.1 mmol/L (0.5-2.0)",
  "hs-Troponin: 88 ng/L (< 14)"
].join("\n");

export function createLabsController(ctx) {
  let pendingImage = null; // { base64, mimeType, previewUrl }
  let draftPanel = null;   // { panelName, items: [{ name, value, unit, refRange, status }] }
  let lastPatientId = null;
  let showAbnormalOnly = false;
  let statusBanner = { msg: "", tone: "" };

  const isAr = () => ctx.getLang() === "ar";
  const isDe = () => ctx.getLang() === "de";
  const esc = (s) => ctx.escapeHtml(s);

  function statusMeta(status) {
    const ar = isAr();
    const de = isDe();
    switch (status) {
      case "crit_high":
        return { cls: "lab-crit", label: de ? "🚨 Kritisch hoch ↑↑" : (ar ? "🚨 حرج مرتفع ↑↑" : "🚨 Crit High ↑↑"), short: "↑↑" };
      case "high":
        return { cls: "lab-high", label: de ? "🔴 Erhöht ↑" : (ar ? "🔴 زائد ↑" : "🔴 High ↑"), short: "↑" };
      case "crit_low":
        return { cls: "lab-crit", label: de ? "🚨 Kritisch niedrig ↓↓" : (ar ? "🚨 حرج منخفض ↓↓" : "🚨 Crit Low ↓↓"), short: "↓↓" };
      case "low":
        return { cls: "lab-low", label: de ? "🔵 Erniedrigt ↓" : (ar ? "🔵 ناقص ↓" : "🔵 Low ↓"), short: "↓" };
      default:
        return { cls: "lab-normal", label: de ? "🟢 Normalbereich ✓" : (ar ? "🟢 طبيعي ✓" : "🟢 Normal ✓"), short: "✓" };
    }
  }

  function statusOptionsHtml(selected) {
    const ar = isAr();
    const de = isDe();
    const opts = [
      { v: "normal", t: de ? "🟢 Normalbereich" : (ar ? "🟢 طبيعي (Normal)" : "🟢 Normal Range") },
      { v: "high", t: de ? "🔴 Erhöht (High ↑)" : (ar ? "🔴 زائد (High ↑)" : "🔴 High ↑") },
      { v: "crit_high", t: de ? "🚨 Kritisch hoch (↑↑)" : (ar ? "🚨 حرج مرتفع (Crit ↑↑)" : "🚨 Critical High ↑↑") },
      { v: "low", t: de ? "🔵 Erniedrigt (Low ↓)" : (ar ? "🔵 ناقص (Low ↓)" : "🔵 Low ↓") },
      { v: "crit_low", t: de ? "🚨 Kritisch niedrig (↓↓)" : (ar ? "🚨 حرج منخفض (Crit ↓↓)" : "🚨 Critical Low ↓↓") }
    ];
    return opts.map((o) => `<option value="${o.v}" ${o.v === selected ? "selected" : ""}>${o.t}</option>`).join("");
  }

  function resetDraftForPatient(patientId) {
    if (lastPatientId !== patientId) {
      lastPatientId = patientId;
      pendingImage = null;
      draftPanel = null;
      statusBanner = { msg: "", tone: "" };
      showAbnormalOnly = false;
    }
  }

  function setStatus(msg, tone = "") {
    statusBanner = { msg, tone };
    const el = document.getElementById("labScanStatusMsg");
    if (el) {
      el.textContent = msg;
      el.style.color = tone === "error" ? "var(--red)" : (tone === "ok" ? "var(--green)" : "var(--yellow)");
    }
  }

  function renderTab(patient) {
    const cont = document.getElementById("tabLabsContainer");
    if (!cont || !patient) return;
    resetDraftForPatient(patient.id);

    const ar = isAr();
    const hasKey = !!getSavedGeminiKey();
    const panels = Array.isArray(patient.labs) ? patient.labs : [];

    // Update tab badge count of abnormal labs
    const badgeEl = document.getElementById("tabLabsBadge");
    if (badgeEl) {
      let abnCount = 0;
      panels.forEach((pn) => (pn.items || []).forEach((it) => { if (it.status && it.status !== "normal") abnCount++; }));
      if (abnCount > 0) {
        badgeEl.textContent = String(abnCount);
        badgeEl.style.display = "inline-flex";
      } else {
        badgeEl.style.display = "none";
      }
    }

    const keyBadgeHtml = hasKey
      ? `<span class="chip green">${ar ? "🔑 Gemini AI جاهز لقراءة صور التحاليل" : "🔑 Gemini AI Ready for Lab OCR"}</span>`
      : `<span class="chip yellow">${ar ? "⚙️ أضف مفتاح Gemini لقراءة صور التحاليل (أو استخدم النص أوفلاين)" : "⚙️ Add Gemini Key for Photo OCR (or paste offline)"}</span>`;

    const imagePreviewHtml = pendingImage ? `
      <div class="smart-preview-wrap" style="display:flex;">
        <img class="smart-preview-img" src="${pendingImage.previewUrl}" alt="Lab sheet preview" />
        <div style="flex:1;">
          <div style="font-size:12.5px;font-weight:800;color:var(--green);">${ar ? "✅ صورة ورقة التحاليل جاهزة للقراءة والإرفاق" : "✅ Lab sheet photo ready for OCR & attachment"}</div>
          <div style="font-size:11px;color:var(--text-muted);">${ar ? "تُحفظ الصورة محلياً فقط على جهازك (IndexedDB) لحماية الخصوصية." : "Photo is kept locally on this device only (Zero-PHI)."}</div>
        </div>
        <button type="button" class="btn btn-sm btn-danger" onclick="ERFlow.labs.clearPendingImage()">🗑</button>
      </div>` : "";

    const draftHtml = draftPanel ? renderDraftEditor(ar) : "";
    const trendsHtml = renderLabTrends(panels, ar, isDe());
    const historyHtml = renderSavedPanels(patient, panels, ar);

    cont.innerHTML = `
      <div class="guide-section" style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
          ${keyBadgeHtml}
          <button type="button" class="btn btn-sm" onclick="ERFlow.labs.toggleKeyPanel()">🔑 ${ar ? "مفتاح Gemini" : "Gemini Key"}</button>
        </div>

        <div id="labKeyPanel" class="guide-section" style="display:none;background:var(--surface);margin-bottom:10px;">
          <p style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">
            ${ar
              ? 'نفس مفتاح المسح الذكي — يُحفظ على جهازك فقط لقراءة صور التحاليل عبر <b>Gemini AI</b> (<code>store: false</code>). احصل عليه مجاناً من <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:var(--primary);font-weight:700;">aistudio.google.com/apikey</a>'
              : 'Shared with Smart Scan — stored locally only for <b>Gemini AI</b> lab OCR (<code>store: false</code>). Free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:var(--primary);font-weight:700;">aistudio.google.com/apikey</a>'}
          </p>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <input id="labGeminiKeyInput" type="password" dir="ltr" class="search-input" placeholder="AIzaSy..." value="${esc(getSavedGeminiKey())}" />
            <button type="button" class="btn btn-primary btn-sm" onclick="ERFlow.labs.saveKey()">💾 ${ar ? "حفظ" : "Save"}</button>
          </div>
        </div>

        <div class="smart-dropzone" style="margin-bottom:8px;">
          <div>
            <div style="font-size:13.5px;font-weight:800;">🧪 ${ar ? "تصوير أو رفع ورقة تحاليل المريض (CBC / BMP / VBG / Troponin...)" : "Snap or Upload Patient Lab Sheet (CBC / BMP / VBG...)"}</div>
            <div style="font-size:11.5px;color:var(--text-muted);">${ar ? "يتعرف التطبيق تلقائياً على القيم ويصنّفها (زائد / ناقص / Normal Range) مع إرفاق الصورة بملف المريض." : "Auto-extracts values, flags High / Low / Critical / Normal Range, and attaches the sheet to this case."}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <label class="btn btn-primary btn-sm" style="cursor:pointer;">
              <span>📷 ${ar ? "تصوير الورقة" : "Camera"}</span>
              <input type="file" accept="image/*" capture="environment" style="display:none;" onchange="ERFlow.labs.handlePhotoSelected(event)" />
            </label>
            <label class="btn btn-sm" style="cursor:pointer;">
              <span>🖼️ ${ar ? "رفع صورة" : "Upload Photo"}</span>
              <input type="file" accept="image/*" style="display:none;" onchange="ERFlow.labs.handlePhotoSelected(event)" />
            </label>
          </div>
        </div>

        ${imagePreviewHtml}

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:5px;">
          <label style="font-size:11.5px;font-weight:700;color:var(--text-muted);">${ar ? "أو الصق / اكتب قيم التحاليل نصياً (أوفلاين):" : "Or paste / type lab values (offline):"}</label>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" onclick="ERFlow.labs.fillSampleLabs()">🧪 ${ar ? "مثال تحاليل (0h)" : "Sample Labs (0h)"}</button>
            <button type="button" class="btn btn-sm" onclick="ERFlow.labs.fillFollowUpSampleLabs()">📈 ${ar ? "مثال متابعة (2h)" : "2h Repeat Sample"}</button>
          </div>
        </div>
        <textarea id="labFreeTextInput" class="transfer-code-ta" style="min-height:68px;direction:ltr;margin-top:0;margin-bottom:8px;" placeholder="WBC 16.5, Hb 9.4, K+ 6.1, Na+ 132, HCO3 15, Cr 190 umol/L, Lactate 4.2, pH 7.25"></textarea>

        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="btn btn-purple btn-sm" onclick="ERFlow.labs.runGeminiOcr()">✨ ${ar ? "قراءة الصورة / التحاليل بـ Gemini AI" : "Extract with Gemini AI"}</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="ERFlow.labs.runOfflineParse()">⚡ ${ar ? "تحليل نصي فوري (أوفلاين)" : "Instant Offline Parse"}</button>
          <button type="button" class="btn btn-sm" onclick="ERFlow.labs.startManualPanel()">+ ${ar ? "إدخال يدوي" : "Manual Entry"}</button>
        </div>
        <div id="labScanStatusMsg" style="margin-top:7px;font-size:12.5px;font-weight:700;color:${statusBanner.tone === "error" ? "var(--red)" : (statusBanner.tone === "ok" ? "var(--green)" : "var(--yellow)")};">${esc(statusBanner.msg)}</div>
      </div>

      ${draftHtml}
      ${trendsHtml}
      ${historyHtml}
    `;
  }

  function renderLabTrends(panels, ar, de) {
    const trends = computeLabTrends(panels);
    if (!trends.length) return "";
    const title = de
      ? "📈 Labor-Verlauf & Delta-Tracker (Serienkontrolle)"
      : (ar ? "📈 تتبع تغيّر التحاليل عبر الزمن (Lab Delta / Trend)" : "📈 Serial Lab Delta / Trend Tracker");

    const rows = trends.map((t) => {
      const sign = t.delta > 0 ? "+" : "";
      const pct = t.pctChange !== null ? ` (${sign}${t.pctChange}%)` : "";
      const arrow = t.direction === "up" ? "↗" : (t.direction === "down" ? "↘" : "→");
      const tone = t.clinicalAlert?.tone || (t.currStatus === "normal" ? "green" : "yellow");
      const alertText = t.clinicalAlert ? (de ? t.clinicalAlert.de : (ar ? t.clinicalAlert.ar : t.clinicalAlert.en)) : "";
      const elapsedLbl = t.elapsedMin > 0
        ? (t.elapsedMin >= 60 ? `${Math.floor(t.elapsedMin / 60)}h ${t.elapsedMin % 60}m` : `${t.elapsedMin}m`)
        : (ar ? "الآن" : "now");

      return `
        <div class="lab-trend-item tone-${tone}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong dir="ltr">${esc(t.name)}</strong>
            <span dir="ltr" style="font-weight:800;font-size:13px;">
              ${t.prevVal} <span style="opacity:.65;">→</span> ${t.currVal} <small style="font-weight:600;color:var(--text-muted);">${esc(t.unit)}</small>
            </span>
            <span class="chip ${tone}" dir="ltr">${arrow} ${sign}${t.delta}${pct} • Δ${elapsedLbl}</span>
          </div>
          ${alertText ? `<div class="lab-trend-alert">${esc(alertText)}</div>` : ""}
        </div>`;
    }).join("");

    return `
      <div class="lab-trend-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <h4 style="margin:0;font-size:13.5px;">${title}</h4>
          <span class="chip blue">${trends.length} ${de ? "Parameter" : (ar ? "مقارنات متسلسلة" : "serial trends")}</span>
        </div>
        <div class="lab-trend-list">${rows}</div>
      </div>`;
  }

  function renderDraftEditor(ar) {
    const items = draftPanel.items || [];
    const critCount = items.filter((i) => i.status === "crit_high" || i.status === "crit_low").length;
    const abnCount = items.filter((i) => i.status === "high" || i.status === "low").length;
    const normCount = items.filter((i) => i.status === "normal").length;

    const rowsHtml = items.map((it, idx) => {
      const sm = statusMeta(it.status);
      return `
        <tr class="lab-row ${sm.cls}">
          <td><input class="lab-inp" dir="ltr" value="${esc(it.name)}" onchange="ERFlow.labs.updateDraftItem(${idx}, 'name', this.value)" placeholder="K+ / Hb" /></td>
          <td><input class="lab-inp lab-val-inp" dir="ltr" value="${esc(it.value)}" onchange="ERFlow.labs.updateDraftItem(${idx}, 'value', this.value)" placeholder="5.8" /></td>
          <td><input class="lab-inp lab-unit-inp" dir="ltr" value="${esc(it.unit)}" onchange="ERFlow.labs.updateDraftItem(${idx}, 'unit', this.value)" placeholder="mmol/L" /></td>
          <td><input class="lab-inp lab-ref-inp" dir="ltr" value="${esc(it.refRange)}" onchange="ERFlow.labs.updateDraftItem(${idx}, 'refRange', this.value)" placeholder="3.5–5.1" /></td>
          <td>
            <select class="lab-status-sel ${sm.cls}" onchange="ERFlow.labs.updateDraftStatus(${idx}, this.value)">
              ${statusOptionsHtml(it.status)}
            </select>
          </td>
          <td><button type="button" class="btn btn-sm btn-danger" onclick="ERFlow.labs.removeDraftRow(${idx})" title="Remove">✕</button></td>
        </tr>`;
    }).join("");

    return `
      <div class="guide-section lab-draft-box">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <h4 style="margin:0;">🔎 ${ar ? "مراجعة التحاليل قبل الإرفاق بملف المريض (يمكنك تعديل أي قيمة أو تصنيف)" : "Review & Verify Labs Before Attaching (Editable)"}</h4>
          <div class="chips-row">
            ${critCount ? `<span class="chip red">🚨 ${critCount} ${ar ? "حرج" : "Crit"}</span>` : ""}
            ${abnCount ? `<span class="chip yellow">⚠️ ${abnCount} ${ar ? "غير طبيعي" : "Abn"}</span>` : ""}
            <span class="chip green">✓ ${normCount} ${ar ? "طبيعي" : "Normal"}</span>
          </div>
        </div>

        <div class="field" style="margin-bottom:8px;">
          <label>${ar ? "عنوان مجموعة التحاليل (Panel Name)" : "Panel Name"}</label>
          <input value="${esc(draftPanel.panelName)}" oninput="ERFlow.labs.updateDraftPanelName(this.value)" placeholder="CBC + BMP + VBG" />
        </div>

        <div class="table-wrap">
          <table class="lab-table">
            <thead>
              <tr>
                <th>${ar ? "التحليل" : "Test"}</th>
                <th>${ar ? "النتيجة" : "Result"}</th>
                <th>${ar ? "الوحدة" : "Unit"}</th>
                <th>${ar ? "المدى الطبيعي" : "Normal Range"}</th>
                <th>${ar ? "التصنيف (زائد / ناقص / طبيعي)" : "Flag (High / Low / Normal)"}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:10px;">
          <button type="button" class="btn btn-sm" onclick="ERFlow.labs.addDraftRow()">+ ${ar ? "إضافة سطر تحليل" : "Add Test Row"}</button>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" onclick="ERFlow.labs.cancelDraft()">${ar ? "إلغاء" : "Cancel"}</button>
            <button type="button" class="btn btn-success" onclick="ERFlow.labs.saveDraftToPatient()">✅ ${ar ? "حفظ وإرفاق بملف المريض" : "Save & Attach to Patient"}${pendingImage ? (ar ? " (+ الصورة)" : " (+ Photo)") : ""}</button>
          </div>
        </div>
      </div>`;
  }

  function hasElectrolytesForCalc(items) {
    const names = (items || []).map((i) => String(i.name || "").toLowerCase());
    return names.some((n) => ["na", "na+", "sodium", "cl", "cl-", "hco3", "hco3-", "bicarb", "albumin", "alb", "glucose", "rbs", "ca", "ca+"].includes(n));
  }

  function renderSavedPanels(patient, panels, ar) {
    if (!panels.length) {
      return `
        <div class="empty-state" style="padding:20px;">
          <div style="font-size:24px;margin-bottom:4px;">🧪</div>
          <b>${ar ? "لا توجد تحاليل مرفقة لهذا المريض بعد" : "No labs attached to this patient yet"}</b>
          <div style="font-size:12px;margin-top:3px;">${ar ? "صوّر ورقة التحاليل أو الصق القيم بالأعلى لتحليلها وتصنيفها تلقائياً." : "Snap a lab sheet photo or paste values above to auto-flag and attach."}</div>
        </div>`;
    }

    const locale = ar ? "ar-SA" : "en-US";
    const sorted = [...panels].sort((a, b) => (b.ts || 0) - (a.ts || 0));

    const cardsHtml = sorted.map((panel) => {
      const dt = new Date(panel.ts || Date.now()).toLocaleString(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
      const allItems = Array.isArray(panel.items) ? panel.items : [];
      const abnItems = allItems.filter((i) => i.status && i.status !== "normal");
      const visibleItems = showAbnormalOnly ? abnItems : allItems;
      const canCalc = hasElectrolytesForCalc(allItems);

      const rows = visibleItems.map((it) => {
        const realIdx = allItems.indexOf(it);
        const sm = statusMeta(it.status);
        return `
          <tr class="lab-row ${sm.cls}">
            <td style="font-weight:800;text-align:start;" dir="ltr">${esc(it.name)}</td>
            <td style="font-weight:900;font-size:13.5px;" dir="ltr">${esc(it.value)} <span style="font-size:11px;font-weight:600;color:var(--text-muted);">${esc(it.unit)}</span></td>
            <td style="font-size:11.5px;color:var(--text-muted);" dir="ltr">${esc(it.refRange || "-")}</td>
            <td>
              <select class="lab-status-sel compact ${sm.cls}" onchange="ERFlow.labs.overrideSavedFlag('${esc(panel.id)}', ${realIdx}, this.value)" title="${ar ? "تغيير التصنيف يدوياً" : "Override flag"}">
                ${statusOptionsHtml(it.status || "normal")}
              </select>
            </td>
          </tr>`;
      }).join("");

      return `
        <div class="lab-panel-card">
          <div class="lab-panel-head">
            <div>
              <div style="font-size:14px;font-weight:800;">🧪 ${esc(panel.panelName || "Lab Panel")}</div>
              <div style="font-size:11.5px;color:var(--text-muted);">
                ${dt} • ${allItems.length} ${ar ? "تحليل" : "tests"}
                ${abnItems.length ? ` • <b style="color:var(--red);">${abnItems.length} ${ar ? "غير طبيعي" : "abnormal"}</b>` : ` • <b style="color:var(--green);">${ar ? "الكل ضمن الطبيعي" : "All normal"}</b>`}
                ${panel.hasPhoto ? ` • <span class="chip blue" style="padding:1px 6px;">📎 ${ar ? "صورة مرفقة" : "Photo"}</span>` : ""}
              </div>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${panel.hasPhoto ? `<button type="button" class="btn btn-sm btn-primary" onclick="ERFlow.labs.viewPanelPhoto('${esc(panel.id)}')">🖼️ ${ar ? "عرض الورقة" : "View Sheet"}</button>` : ""}
              ${canCalc ? `<button type="button" class="btn btn-sm btn-purple" onclick="ERFlow.labs.sendToAnionGap('${esc(panel.id)}')">🧮 Anion Gap / Na+</button>` : ""}
              <button type="button" class="btn btn-sm" onclick="ERFlow.labs.copyPanelText('${esc(panel.id)}')">📋</button>
              <button type="button" class="btn btn-sm btn-danger" onclick="ERFlow.labs.deletePanel('${esc(panel.id)}')">🗑</button>
            </div>
          </div>

          <div class="table-wrap">
            <table class="lab-table">
              <thead>
                <tr>
                  <th style="text-align:start;">${ar ? "التحليل" : "Test"}</th>
                  <th>${ar ? "القيمة" : "Value"}</th>
                  <th>${ar ? "الطبيعي" : "Normal Range"}</th>
                  <th>${ar ? "التصنيف" : "Flag"}</th>
                </tr>
              </thead>
              <tbody>
                ${rows || `<tr><td colspan="4" style="color:var(--green);font-weight:700;">✓ ${ar ? "جميع النتائج ضمن المدى الطبيعي" : "All results within normal range"}</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>`;
    }).join("");

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <h4 style="margin:0;font-size:13.5px;">🗂️ ${ar ? "تحاليل المريض المرفقة" : "Attached Patient Lab Panels"} (${panels.length})</h4>
        <div class="seg-bar" style="margin-bottom:0;">
          <button type="button" class="seg-btn ${!showAbnormalOnly ? "active" : ""}" onclick="ERFlow.labs.setAbnormalFilter(false)">${ar ? "كل التحاليل" : "All Tests"}</button>
          <button type="button" class="seg-btn ${showAbnormalOnly ? "active" : ""}" onclick="ERFlow.labs.setAbnormalFilter(true)">⚠️ ${ar ? "غير الطبيعي فقط" : "Abnormal Only"}</button>
        </div>
      </div>
      ${cardsHtml}
    `;
  }

  function getActivePatient() {
    return ctx.getActivePatient();
  }

  function rerender() {
    const p = getActivePatient();
    if (p) renderTab(p);
  }

  function toggleKeyPanel() {
    const el = document.getElementById("labKeyPanel");
    if (el) el.style.display = el.style.display === "none" ? "block" : "none";
  }

  function saveKey() {
    const inp = document.getElementById("labGeminiKeyInput");
    if (!inp) return;
    saveGeminiKey(inp.value.trim());
    ctx.showToast(isAr() ? "✅ تم حفظ مفتاح Gemini على جهازك" : "✅ Gemini key saved locally");
    rerender();
  }

  async function handlePhotoSelected(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    setStatus(isAr() ? "⏳ جاري ضغط وتجهيز صورة ورقة التحاليل..." : "⏳ Compressing lab sheet photo...", "info");
    try {
      pendingImage = await compressImageFile(file, 1500, 0.82);
      setStatus(isAr() ? "✅ الصورة جاهزة — اضغط «قراءة الصورة بـ Gemini AI» أو أدخل القيم يدوياً لإرفاقها." : "✅ Photo ready — tap Extract with Gemini AI or enter values manually.", "ok");
      rerender();
    } catch {
      setStatus(isAr() ? "❌ تعذر قراءة الصورة" : "❌ Failed to read photo", "error");
    }
    ev.target.value = "";
  }

  function clearPendingImage() {
    pendingImage = null;
    rerender();
  }

  function fillSampleLabs() {
    const ta = document.getElementById("labFreeTextInput");
    if (ta) ta.value = SAMPLE_LABS_TEXT;
    runOfflineParse(isAr() ? "تحاليل أولية (0h)" : "Baseline Labs (0h)");
  }

  function fillFollowUpSampleLabs() {
    const ta = document.getElementById("labFreeTextInput");
    if (ta) ta.value = SAMPLE_FOLLOWUP_LABS_TEXT;
    runOfflineParse(isAr() ? "تحاليل متابعة (2h Repeat)" : "2h Repeat Labs");
  }

  function runOfflineParse(defaultName = "") {
    const raw = document.getElementById("labFreeTextInput")?.value || "";
    const items = parseLabFreeText(raw);
    if (!items.length) {
      setStatus(isAr() ? "⚠️ اكتب أو الصق قيماً مثل: K+ 6.1, Hb 9.2, WBC 16.5 أو اضغط «مثال تحاليل (0h)»" : "⚠️ Paste lab values like 'K+ 6.1, Hb 9.2, WBC 16.5' or tap Sample Labs", "error");
      return;
    }
    draftPanel = {
      panelName: defaultName || (isAr() ? "تحاليل الطوارئ (CBC / BMP / VBG)" : "ER Lab Panel"),
      items
    };
    setStatus(isAr() ? `✅ تم استخراج وتصنيف ${items.length} تحليل — راجعها واضغط حفظ وإرفاق.` : `✅ Parsed & flagged ${items.length} labs — review and save.`, "ok");
    rerender();
  }

  async function runGeminiOcr() {
    const freeText = document.getElementById("labFreeTextInput")?.value || "";
    if (!pendingImage && !freeText.trim()) {
      setStatus(isAr() ? "⚠️ صوّر ورقة التحاليل أو الصق نص التحاليل أولاً." : "⚠️ Attach a lab sheet photo or paste text first.", "error");
      return;
    }
    const key = getSavedGeminiKey();
    if (!key) {
      const panel = document.getElementById("labKeyPanel");
      if (panel) panel.style.display = "block";
      setStatus(isAr() ? "🔑 أدخل مفتاح Google AI Studio (Gemini) المجاني لقراءة صور التحاليل، أو استخدم «تحليل نصي فوري» أوفلاين." : "🔑 Enter your free Gemini API key for photo OCR, or use Instant Offline Parse.", "error");
      return;
    }

    setStatus(isAr() ? "✨ جاري قراءة ورقة التحاليل وتصنيف المدى الطبيعي عبر Gemini AI..." : "✨ Reading lab report & flagging ranges with Gemini AI...", "info");
    try {
      const res = await extractLabsWithGemini({
        apiKey: key,
        imageBase64: pendingImage?.base64 || null,
        imageMime: pendingImage?.mimeType || "image/jpeg",
        freeText
      });
      if (!res.items.length) {
        setStatus(isAr() ? "⚠️ لم يتم العثور على قيم تحاليل واضحة في الصورة." : "⚠️ No readable lab results found in image.", "error");
        return;
      }
      draftPanel = res;
      setStatus(isAr() ? `✨ تم استخراج ${res.items.length} تحليل من الورقة وتصنيفها تلقائياً — راجعها ثم احفظ.` : `✨ Extracted & flagged ${res.items.length} labs — review & save.`, "ok");
      rerender();
    } catch (err) {
      setStatus("❌ " + (err?.message || String(err)), "error");
    }
  }

  function startManualPanel() {
    draftPanel = {
      panelName: isAr() ? "تحاليل الطوارئ" : "ER Labs",
      items: [{ name: "", value: "", unit: "", refRange: "", status: "normal" }]
    };
    setStatus("", "");
    rerender();
  }

  function updateDraftPanelName(val) {
    if (draftPanel) draftPanel.panelName = val;
  }

  function updateDraftItem(idx, field, val) {
    if (!draftPanel || !draftPanel.items[idx]) return;
    const it = draftPanel.items[idx];
    it[field] = val;
    // Auto re-evaluate clinical status when name, value, unit, or refRange changes
    if (["name", "value", "unit", "refRange"].includes(field) && it.name && it.value) {
      const reEval = evaluateLabStatus(it.name, it.value, it.unit, it.refRange);
      if (!it.unit && reEval.unit) it.unit = reEval.unit;
      if (!it.refRange && reEval.refRange) it.refRange = reEval.refRange;
      it.status = reEval.status;
      rerender();
    }
  }

  function updateDraftStatus(idx, newStatus) {
    if (!draftPanel || !draftPanel.items[idx]) return;
    draftPanel.items[idx].status = newStatus;
    rerender();
  }

  function addDraftRow() {
    if (!draftPanel) startManualPanel();
    draftPanel.items.push({ name: "", value: "", unit: "", refRange: "", status: "normal" });
    rerender();
  }

  function removeDraftRow(idx) {
    if (!draftPanel) return;
    draftPanel.items.splice(idx, 1);
    if (!draftPanel.items.length) draftPanel = null;
    rerender();
  }

  function cancelDraft() {
    draftPanel = null;
    setStatus("", "");
    rerender();
  }

  async function saveDraftToPatient() {
    const p = getActivePatient();
    if (!p || !draftPanel) return;
    const cleanItems = (draftPanel.items || [])
      .filter((it) => String(it.name || "").trim() && String(it.value || "").trim())
      .slice(0, 50)
      .map((it) => ({
        name: String(it.name).trim().slice(0, 40),
        value: String(it.value).trim().slice(0, 24),
        unit: String(it.unit || "").trim().slice(0, 20),
        refRange: String(it.refRange || "").trim().slice(0, 32),
        status: ["normal", "high", "low", "crit_high", "crit_low"].includes(it.status) ? it.status : "normal"
      }));

    if (!cleanItems.length) {
      setStatus(isAr() ? "⚠️ أدخل اسماً وقيمة لتحليل واحد على الأقل" : "⚠️ Enter at least one test name & value", "error");
      return;
    }

    const now = Date.now();
    const panelId = `lab_${now}_${Math.floor(Math.random() * 1000)}`;
    const hasPhoto = !!pendingImage?.previewUrl;

    if (hasPhoto) {
      await localDB.saveLabAttachment({
        id: panelId,
        patientId: p.id,
        dataUrl: pendingImage.previewUrl,
        mimeType: pendingImage.mimeType || "image/jpeg",
        ts: now
      });
    }

    p.labs = Array.isArray(p.labs) ? p.labs : [];
    p.labs.push({
      id: panelId,
      ts: now,
      panelName: String(draftPanel.panelName || "Lab Panel").trim().slice(0, 80) || "Lab Panel",
      hasPhoto,
      items: cleanItems
    });
    if (p.labs.length > 30) p.labs = p.labs.slice(-30);

    draftPanel = null;
    pendingImage = null;
    statusBanner = { msg: "", tone: "" };

    await ctx.onPatientLabsUpdated(p);
    ctx.showToast(isAr()
      ? `✅ تم حفظ وإرفاق ${cleanItems.length} تحليل بملف ${p.bed}`
      : `✅ Attached ${cleanItems.length} labs to ${p.bed}`);
    renderTab(p);
  }

  async function overrideSavedFlag(panelId, itemIdx, newStatus) {
    const p = getActivePatient();
    if (!p || !Array.isArray(p.labs)) return;
    const panel = p.labs.find((x) => x.id === panelId);
    if (!panel || !panel.items?.[itemIdx]) return;
    panel.items[itemIdx].status = newStatus;
    await ctx.onPatientLabsUpdated(p);
    ctx.showToast(isAr() ? "تم تحديث تصنيف التحليل" : "Lab flag updated");
    renderTab(p);
  }

  async function deletePanel(panelId) {
    const p = getActivePatient();
    if (!p || !Array.isArray(p.labs)) return;
    const q = isAr() ? "حذف مجموعة التحاليل هذه (والصورة المرفقة)؟" : "Delete this lab panel (and attached photo)?";
    if (!confirm(q)) return;
    p.labs = p.labs.filter((x) => x.id !== panelId);
    await localDB.deleteLabAttachment(panelId);
    await ctx.onPatientLabsUpdated(p);
    ctx.showToast(isAr() ? "تم حذف مجموعة التحاليل" : "Lab panel deleted");
    renderTab(p);
  }

  async function viewPanelPhoto(panelId) {
    const att = await localDB.getLabAttachment(panelId);
    if (!att || !att.dataUrl) {
      ctx.showToast(isAr()
        ? "ℹ️ الصورة محفوظة محلياً فقط على الجهاز الذي التقطها (حماية Zero-PHI)."
        : "ℹ️ Photo is stored locally only on the device that captured it (Zero-PHI).");
      return;
    }
    const imgEl = document.getElementById("labLightboxImg");
    const titleEl = document.getElementById("labLightboxTitle");
    const p = getActivePatient();
    const panel = p?.labs?.find((x) => x.id === panelId);
    if (imgEl) imgEl.src = att.dataUrl;
    if (titleEl) titleEl.textContent = `🖼️ ${p?.bed || ""} — ${panel?.panelName || "Lab Sheet"}`;
    ctx.openModal("labImageLightbox");
  }

  function copyPanelText(panelId) {
    const p = getActivePatient();
    const panel = p?.labs?.find((x) => x.id === panelId);
    if (!panel) return;
    const lines = [
      `🧪 ${p.bed} (${p.sex}/${p.age || "?"}) — ${panel.panelName}`,
      ...(panel.items || []).map((it) => {
        const arrow = formatLabFlagArrow(it.status);
        return `• ${it.name}: ${it.value}${it.unit ? " " + it.unit : ""} [${arrow}]${it.refRange ? ` (Ref: ${it.refRange})` : ""}`;
      })
    ];
    ctx.copyText(lines.join("\n"), isAr() ? "📋 تم نسخ نتائج التحاليل" : "📋 Lab results copied");
  }

  function sendToAnionGap(panelId) {
    const p = getActivePatient();
    const panel = p?.labs?.find((x) => x.id === panelId);
    if (!panel) return;

    const findNum = (names) => {
      const item = (panel.items || []).find((it) => names.includes(String(it.name || "").trim().toLowerCase()));
      if (!item) return null;
      const num = Number(String(item.value).replace(/[<>≤≥,]/g, "").trim());
      if (!Number.isFinite(num)) return null;
      return { num, unit: String(item.unit || "").toLowerCase() };
    };

    const na = findNum(["na", "na+", "sodium"]);
    const cl = findNum(["cl", "cl-", "chloride"]);
    const hco3 = findNum(["hco3", "hco3-", "bicarb", "bicarbonate", "co2"]);
    const alb = findNum(["albumin", "alb"]);
    const glu = findNum(["glucose", "rbs", "bg", "glu", "sugar"]);
    const ca = findNum(["ca", "ca+", "calcium"]);

    ctx.openAnionGapWithLabs(p.id, {
      na: na ? na.num : "",
      cl: cl ? cl.num : "",
      hco3: hco3 ? hco3.num : "",
      // Auto-convert SI g/L -> g/dL, mmol/L -> mg/dL for calculator inputs
      alb: alb ? (alb.unit === "g/l" || alb.num > 12 ? +(alb.num / 10).toFixed(1) : alb.num) : "",
      glu: glu ? (glu.unit.includes("mmol") || glu.num <= 35 ? Math.round(glu.num * 18) : glu.num) : "",
      ca: ca ? (ca.unit.includes("mmol") || ca.num <= 4.5 ? +(ca.num * 4).toFixed(1) : ca.num) : ""
    });
  }

  function setAbnormalFilter(flag) {
    showAbnormalOnly = !!flag;
    rerender();
  }

  return {
    renderTab,
    toggleKeyPanel,
    saveKey,
    handlePhotoSelected,
    clearPendingImage,
    fillSampleLabs,
    fillFollowUpSampleLabs,
    runOfflineParse,
    runGeminiOcr,
    startManualPanel,
    updateDraftPanelName,
    updateDraftItem,
    updateDraftStatus,
    addDraftRow,
    removeDraftRow,
    cancelDraft,
    saveDraftToPatient,
    overrideSavedFlag,
    deletePanel,
    viewPanelPhoto,
    copyPanelText,
    sendToAnionGap,
    setAbnormalFilter
  };
}
