// Interactive Smart Scan & Review Modal Controller
// Supports: Handwritten Paper Photo (Gemini Vision OCR), Free Clinical Text (Offline or Gemini AI),
// Voice Dictation (Web Speech API), Zero-PHI Warnings, Editable Review Cards, and Auto-Merge by Bed.

import {
  getSavedGeminiKey,
  saveGeminiKey,
  compressImageFile,
  parseFreeTextClinical,
  extractWithGemini
} from "./smart-intake.js";
import { calcScores } from "./scoring.js";
import { STATUS_META } from "./i18n.js";

const SAMPLE_MULTI_NOTE_AR = `Resus 2 - M/64
ضغط 86/52 نبض 126 تنفس 28 أكسجين 89% على أكسجين حرارة 39.1 تشوش وعي
الشكوى: حمى وهبوط ضغط واشتباه إنتان بولي
التشخيص: R/O Septic Shock / Urosepsis
أعطي: 1L NS bolus, IV Ceftriaxone 2g
مطلوب: VBG + Lactate, 2x Blood cultures, استشارة ICU

---

Bed 7 - F/48
BP 154/92 HR 104 RR 20 SpO2 97% T 36.8 RBS 180
ألم صدر منذ ساعتين يمتد للكتف الأيسر، سكري وضغط
Dx: R/O NSTEMI
Gave: Aspirin 300mg PO, SL GTN
Plan: 12-Lead ECG STAT, hs-Troponin 0h & 2h, استشارة قلب`;

export function createSmartIntakeController(ctx) {
  let attachedImage = null; // { base64, mimeType, previewUrl, name }
  let draftPatients = [];
  let rawTranscription = "";
  let lastSource = "";
  let recognition = null;
  let isDictating = false;

  const lang = () => ctx.getLang();
  const esc = (s) => ctx.escapeHtml(s);

  function open() {
    const keyInp = document.getElementById("smartGeminiKey");
    if (keyInp) keyInp.value = getSavedGeminiKey();
    const keyStatus = document.getElementById("smartKeyBadge");
    updateKeyBadge();
    renderReviewSection();
    ctx.openModal("smartIntakeModal");
    if (keyStatus) updateKeyBadge();
  }

  function updateKeyBadge() {
    const hasKey = !!getSavedGeminiKey();
    const el = document.getElementById("smartKeyBadge");
    if (!el) return;
    el.className = "chip " + (hasKey ? "green" : "yellow");
    el.textContent = hasKey
      ? (lang() === "ar" ? "🔑 مفتاح Gemini محفوظ محلياً" : "🔑 Gemini Key Saved Locally")
      : (lang() === "ar" ? "⚙️ بدون مفتاح Gemini (التحليل النصي الأوفلاين يعمل مجاناً)" : "⚙️ No Gemini Key (Offline text parser works free)");
  }

  function toggleKeyPanel() {
    const panel = document.getElementById("smartKeyPanel");
    if (!panel) return;
    panel.style.display = panel.style.display === "none" ? "block" : "none";
  }

  function saveKeyFromInput() {
    const val = document.getElementById("smartGeminiKey")?.value || "";
    saveGeminiKey(val);
    updateKeyBadge();
    const panel = document.getElementById("smartKeyPanel");
    if (panel && val.trim()) panel.style.display = "none";
    ctx.showToast(val.trim()
      ? (lang() === "ar" ? "✅ تم حفظ مفتاح Gemini على جهازك فقط" : "✅ Gemini API key saved locally on this device")
      : (lang() === "ar" ? "تم مسح مفتاح Gemini" : "Gemini API key cleared"));
  }

  async function handleImageSelected(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    const statusEl = document.getElementById("smartStatusMsg");
    statusEl.style.color = "var(--yellow)";
    statusEl.textContent = lang() === "ar" ? "⏳ جاري ضغط وتجهيز صورة الورقة..." : "⏳ Compressing photo...";
    try {
      const res = await compressImageFile(file);
      attachedImage = { ...res, name: file.name };
      const previewWrap = document.getElementById("smartImagePreviewWrap");
      const previewImg = document.getElementById("smartImagePreview");
      if (previewImg) previewImg.src = res.previewUrl;
      if (previewWrap) previewWrap.style.display = "flex";
      statusEl.style.color = "var(--green)";
      statusEl.textContent = lang() === "ar"
        ? `✅ تم تجهيز الصورة (${res.width}×${res.height}) — اضغط «✨ قراءة بـ Gemini AI» لتحويل خط اليد إلى بطاقات مرضى.`
        : `✅ Photo ready (${res.width}×${res.height}) — click "✨ Read with Gemini AI" to transcribe handwriting.`;
    } catch (err) {
      statusEl.style.color = "var(--red)";
      statusEl.textContent = "❌ " + err.message;
    }
    ev.target.value = "";
  }

  function clearAttachedImage() {
    attachedImage = null;
    const previewWrap = document.getElementById("smartImagePreviewWrap");
    if (previewWrap) previewWrap.style.display = "none";
    const statusEl = document.getElementById("smartStatusMsg");
    if (statusEl) statusEl.textContent = "";
  }

  function fillSampleText() {
    const ta = document.getElementById("smartFreeText");
    if (ta) ta.value = SAMPLE_MULTI_NOTE_AR;
    ctx.showToast(lang() === "ar" ? "تم إدراج مثال لملاحظات مريضَين — اضغط «تحليل فوري» لتجربته" : "Inserted 2-patient sample note — click Instant Parse!");
  }

  function openWithVoice() {
    open();
    setTimeout(() => {
      document.getElementById("smartFreeText")?.focus();
      if (!isDictating) toggleVoiceDictation();
    }, 120);
  }

  function updateVoiceUiState(active, interimText = "") {
    const btn = document.getElementById("smartVoiceBtn");
    const topBtn = document.getElementById("topVoiceBtn");
    const liveBar = document.getElementById("smartVoiceLiveBar");
    const liveTxt = document.getElementById("smartVoiceInterimText");
    if (btn) {
      btn.classList.toggle("btn-danger", active);
      btn.textContent = active
        ? (lang() === "ar" ? "⏹️ إيقاف وتحليل تلقائي" : "⏹️ Stop & Auto-Parse")
        : (lang() === "ar" ? "🎙️ إملاء صوتي" : "🎙️ Voice Dictate");
    }
    if (topBtn) {
      topBtn.classList.toggle("btn-danger", active);
      topBtn.classList.toggle("btn-purple", !active);
    }
    if (liveBar) liveBar.style.display = active ? "flex" : "none";
    if (liveTxt) {
      liveTxt.textContent = interimText
        ? interimText
        : (lang() === "ar" ? "🔴 جاري الاستماع... تحدث الآن (مثال: سرير 4 ذكر 55 سنة ضغط 150 على 90 ألم صدر...)" : "🔴 Listening... speak now (e.g. Bed 4, 55yo male, BP 150/90, chest pain...)");
    }
  }

  function toggleVoiceDictation() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const statusEl = document.getElementById("smartStatusMsg");
    if (!SpeechRec) {
      const msg = lang() === "ar"
        ? "⚠️ المتصفح لا يدعم الإملاء الصوتي المباشر (جرّب Chrome أو Safari على الجوال، أو استخدم زر الميكروفون في لوحة مفاتيح هاتفك داخل صندوق النص)."
        : "⚠️ Direct browser dictation unavailable here (use Chrome/Safari or your phone keyboard microphone inside the text box).";
      if (statusEl) { statusEl.style.color = "var(--yellow)"; statusEl.textContent = msg; }
      ctx.showToast(lang() === "ar" ? "استخدم ميكروفون لوحة المفاتيح أو Chrome/Safari" : "Use Chrome/Safari or keyboard mic");
      document.getElementById("smartFreeText")?.focus();
      return;
    }

    if (isDictating && recognition) {
      recognition.stop();
      return;
    }

    let capturedAnything = false;
    const chosenVoiceLang = document.getElementById("smartVoiceLang")?.value || (lang() === "ar" ? "ar-SA" : "en-US");

    recognition = new SpeechRec();
    recognition.lang = chosenVoiceLang;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      isDictating = true;
      updateVoiceUiState(true);
    };

    recognition.onresult = (event) => {
      const ta = document.getElementById("smartFreeText");
      if (!ta) return;
      let finalChunk = "";
      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const tr = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalChunk += tr + " ";
        else interimChunk += tr;
      }
      if (finalChunk.trim()) {
        capturedAnything = true;
        ta.value = ta.value ? `${ta.value}\n${finalChunk.trim()}` : finalChunk.trim();
      }
      updateVoiceUiState(true, interimChunk.trim());
    };

    recognition.onerror = (ev) => {
      isDictating = false;
      updateVoiceUiState(false);
      if (ev?.error === "not-allowed" && statusEl) {
        statusEl.style.color = "var(--red)";
        statusEl.textContent = lang() === "ar"
          ? "⚠️ يرجى السماح بصلاحية الميكروفون في المتصفح لتشغيل الإملاء الصوتي."
          : "⚠️ Please allow microphone permission in your browser to use voice dictation.";
      }
    };

    recognition.onend = () => {
      isDictating = false;
      updateVoiceUiState(false);
      const taVal = (document.getElementById("smartFreeText")?.value || "").trim();
      if (capturedAnything && taVal) {
        runOfflineParse();
      }
    };

    try {
      recognition.start();
    } catch {
      isDictating = false;
      updateVoiceUiState(false);
    }
  }

  function runOfflineParse() {
    const raw = document.getElementById("smartFreeText")?.value || "";
    const statusEl = document.getElementById("smartStatusMsg");
    if (!raw.trim()) {
      statusEl.style.color = "var(--red)";
      statusEl.textContent = lang() === "ar"
        ? "⚠️ اكتب أو الصق نصاً طبياً أولاً (أو اضغط «🧪 مثال سريع» لتجربته). لقراءة صورة ورقة بخط اليد استخدم زر «✨ قراءة بـ Gemini AI»."
        : "⚠️ Enter or paste clinical text first (or click Sample). To read handwritten paper photos, use Gemini AI.";
      return;
    }

    const result = parseFreeTextClinical(raw);
    draftPatients = result.patients;
    rawTranscription = result.rawTranscription;
    lastSource = "offline";
    statusEl.style.color = "var(--green)";
    statusEl.textContent = lang() === "ar"
      ? `✅ تم استخراج وترتيب ${draftPatients.length} حالة محلياً (أوفلاين) — راجع الحقول بالأسفل ثم اضغط اعتماد.`
      : `✅ Parsed ${draftPatients.length} patient(s) offline — review fields below before importing.`;
    renderReviewSection();
  }

  async function runGeminiExtract() {
    const statusEl = document.getElementById("smartStatusMsg");
    const freeText = document.getElementById("smartFreeText")?.value || "";
    const apiKey = getSavedGeminiKey() || (document.getElementById("smartGeminiKey")?.value || "").trim();

    if (!apiKey) {
      const panel = document.getElementById("smartKeyPanel");
      if (panel) panel.style.display = "block";
      statusEl.style.color = "var(--yellow)";
      statusEl.textContent = lang() === "ar"
        ? "🔑 لقراءة صور خط اليد عبر Gemini AI، الصق مفتاح Google AI Studio المجاني في خانة الإعدادات بالأعلى (يُحفظ على جهازك فقط)."
        : "🔑 Paste your free Google AI Studio Gemini API Key above (saved locally only) to enable Vision OCR.";
      document.getElementById("smartGeminiKey")?.focus();
      return;
    }

    if (!attachedImage && !freeText.trim()) {
      statusEl.style.color = "var(--red)";
      statusEl.textContent = lang() === "ar"
        ? "⚠️ صوّر/ارفع ورقة ملاحظات أو اكتب نصاً أولاً."
        : "⚠️ Attach a handwritten note photo or type clinical text first.";
      return;
    }

    saveGeminiKey(apiKey);
    updateKeyBadge();

    statusEl.style.color = "var(--yellow)";
    statusEl.textContent = lang() === "ar"
      ? "✨ جاري قراءة خط اليد وتحليل الحالات بذكاء Gemini (gemini-helium)..."
      : "✨ Reading handwriting & structuring cases with Gemini AI (gemini-helium)...";

    try {
      const validGuideKeys = Object.keys(ctx.getAllGuides());
      const res = await extractWithGemini({
        apiKey,
        imageBase64: attachedImage?.base64 || null,
        imageMime: attachedImage?.mimeType || "image/jpeg",
        freeText,
        validGuideKeys
      });
      draftPatients = res.patients;
      rawTranscription = res.rawTranscription;
      lastSource = "gemini";
      statusEl.style.color = "var(--green)";
      statusEl.textContent = lang() === "ar"
        ? `✨ نجح التعرف الذكي! تم استخراج ${draftPatients.length} حالة — راجعها وعدّل ما يلزم قبل الرفع للمناوبة.`
        : `✨ Gemini extracted ${draftPatients.length} case(s) — review and edit before importing.`;
      renderReviewSection();
    } catch (err) {
      statusEl.style.color = "var(--red)";
      statusEl.textContent = "❌ " + (err?.message || String(err));
    }
  }

  function updateDraftField(idx, field, value) {
    const d = draftPatients[idx];
    if (!d) return;
    if (field === "selected") d.selected = !!value;
    else if (field.startsWith("v_")) {
      const vKey = field.slice(2);
      d.vitals = d.vitals || { ts: Date.now(), sbp: "", dbp: "", hr: "", rr: "", spo2: "", temp: "", o2: "no", avpu: "A", rbs: "" };
      d.vitals[vKey] = value;
      Object.assign(d.vitals, calcScores(d.vitals));
      renderReviewSection();
      return;
    } else if (field === "tasksText") {
      const now = Date.now();
      d.tasks = String(value || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
        .map((text, ti) => ({ id: `t-${now}-${idx}-${ti}`, text, done: false }));
    } else {
      d[field] = value;
      if (field === "status") d.intervalMin = STATUS_META[value]?.defaultMin || 30;
    }
    updateConfirmButtonCount();
  }

  function removeDraft(idx) {
    draftPatients.splice(idx, 1);
    renderReviewSection();
  }

  function updateConfirmButtonCount() {
    const btn = document.getElementById("smartCommitBtn");
    if (!btn) return;
    const count = draftPatients.filter((d) => d.selected).length;
    btn.disabled = count === 0;
    btn.textContent = lang() === "ar"
      ? `✅ اعتماد وإضافة للمناوبة (${count} مرضى) + مزامنة`
      : `✅ Confirm & Add to Shift (${count} patient${count === 1 ? "" : "s"})`;
  }

  function renderReviewSection() {
    const cont = document.getElementById("smartReviewContainer");
    if (!cont) return;
    if (!draftPatients.length) {
      cont.innerHTML = "";
      return;
    }

    const l = lang();
    const guides = ctx.getAllGuides();
    const buildComplaintOpts = (selectedKey) => {
      let opts = Object.entries(guides).map(([k, g]) =>
        `<option value="${k}" ${selectedKey === k ? "selected" : ""}>${esc(g.name?.[l] || g.name?.ar || k)}</option>`
      ).join("");
      opts += `<option value="__custom__" ${selectedKey === "__custom__" ? "selected" : ""}>${esc(ctx.t("otherOption"))}</option>`;
      return opts;
    };

    const existingBeds = new Set(ctx.getPatients().map((p) => (p.bed || "").trim().toLowerCase()));

    cont.innerHTML = `
      <div class="guide-section" style="border-color:var(--primary);margin-top:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <h4 style="margin:0;">📋 ${l === "ar" ? `مراجعة الحالات المستخرجة قبل الرفع (${draftPatients.length})` : `Review Extracted Cases Before Saving (${draftPatients.length})`}</h4>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;">
            <input type="checkbox" id="smartMergeByBed" checked style="width:15px;height:15px;" />
            <span>${l === "ar" ? "🔄 دمج تلقائي إذا تطابق رقم السرير" : "🔄 Auto-merge if Bed already exists"}</span>
          </label>
        </div>

        ${lastSource === "gemini" && rawTranscription ? `
          <details style="margin-bottom:10px;background:var(--surface);border:1px solid var(--border);border-radius:9px;padding:8px 10px;">
            <summary style="cursor:pointer;font-size:12px;font-weight:800;color:var(--primary);">📝 ${l === "ar" ? "عرض النص المقروء من الورقة (OCR Transcription)" : "View Raw OCR Transcription"}</summary>
            <pre style="white-space:pre-wrap;font-family:inherit;font-size:12px;margin-top:6px;color:var(--text-muted);">${esc(rawTranscription)}</pre>
          </details>` : ""}

        ${draftPatients.map((d, idx) => {
          const v = d.vitals;
          const isExisting = existingBeds.has((d.bed || "").trim().toLowerCase());
          const tasksText = (d.tasks || []).map((tk) => tk.text).join("\n");
          return `
            <div class="review-card t-${d.status}">
              <div class="review-card-head">
                <label style="display:flex;align-items:center;gap:8px;font-weight:800;cursor:pointer;">
                  <input type="checkbox" ${d.selected ? "checked" : ""} onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'selected', this.checked)" style="width:17px;height:17px;" />
                  <span>#${idx + 1} — ${esc(d.bed)}</span>
                  ${isExisting ? `<span class="chip blue">${l === "ar" ? "🔄 سرير موجود (سيُدمج)" : "🔄 Matches existing bed"}</span>` : ""}
                </label>
                <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">
                  ${v ? `<span class="chip ${v.news2 >= 7 ? "red" : (v.news2 >= 5 ? "yellow" : "green")}">NEWS2: ${v.news2}</span>` : ""}
                  ${v?.map != null ? `<span class="chip ${v.map < 65 ? "red" : "blue"}">MAP: ${v.map}</span>` : ""}
                  ${v?.shockIndex != null ? `<span class="chip ${v.shockIndex >= 1.0 ? "red" : (v.shockIndex >= 0.9 ? "yellow" : "")}">SI: ${v.shockIndex.toFixed(2)}</span>` : ""}
                  <button class="btn btn-sm btn-danger" onclick="ERFlow.smartIntake.removeDraft(${idx})">✕</button>
                </div>
              </div>

              ${d.phiWarnings && d.phiWarnings.length ? `
                <div class="suggestion-box upgrade" style="margin-bottom:8px;">
                  <span>🔒 ${l === "ar" ? `تنبيه خصوصية: تم رصد (${d.phiWarnings.join(", ")}) — تأكد من حذف أي اسم مريض أو رقم هوية/ملف قبل الاعتماد!` : `Privacy Warning: Detected (${d.phiWarnings.join(", ")}) — strip any Name/ID/MRN before saving!`}</span>
                </div>` : ""}

              <div class="form-grid" style="margin-bottom:8px;">
                <div class="field"><label>${ctx.t("lblBed")}</label><input value="${esc(d.bed)}" oninput="ERFlow.smartIntake.updateDraftField(${idx}, 'bed', this.value)" /></div>
                <div class="field"><label>${ctx.t("lblAge")}</label><input value="${esc(d.age)}" oninput="ERFlow.smartIntake.updateDraftField(${idx}, 'age', this.value)" /></div>
                <div class="field"><label>${ctx.t("lblSex")}</label>
                  <select onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'sex', this.value)">
                    <option value="M" ${d.sex === "M" ? "selected" : ""}>M</option>
                    <option value="F" ${d.sex === "F" ? "selected" : ""}>F</option>
                  </select>
                </div>
                <div class="field"><label>${ctx.t("lblInitialStatus")}</label>
                  <select onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'status', this.value)">
                    <option value="red" ${d.status === "red" ? "selected" : ""}>🔴 Red</option>
                    <option value="yellow" ${d.status === "yellow" ? "selected" : ""}>🟡 Yellow</option>
                    <option value="green" ${d.status === "green" ? "selected" : ""}>🟢 Green</option>
                    <option value="gray" ${d.status === "gray" ? "selected" : ""}>⚪ Gray</option>
                  </select>
                </div>
              </div>

              <div class="form-grid" style="margin-bottom:8px;">
                <div class="field"><label>${ctx.t("lblComplaint")}</label>
                  <select onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'complaint', this.value)">${buildComplaintOpts(d.complaint)}</select>
                </div>
                <div class="field"><label>${ctx.t("lblWorkingDx")}</label><input value="${esc(d.workingDx)}" oninput="ERFlow.smartIntake.updateDraftField(${idx}, 'workingDx', this.value)" /></div>
                <div class="field"><label>${ctx.t("lblGivenMeds")}</label><input value="${esc(d.givenMeds)}" oninput="ERFlow.smartIntake.updateDraftField(${idx}, 'givenMeds', this.value)" /></div>
              </div>

              <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(82px,1fr));margin-bottom:8px;">
                <div class="field"><label>SBP</label><input type="number" value="${esc(v?.sbp || "")}" onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'v_sbp', this.value)" /></div>
                <div class="field"><label>DBP</label><input type="number" value="${esc(v?.dbp || "")}" onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'v_dbp', this.value)" /></div>
                <div class="field"><label>HR</label><input type="number" value="${esc(v?.hr || "")}" onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'v_hr', this.value)" /></div>
                <div class="field"><label>RR</label><input type="number" value="${esc(v?.rr || "")}" onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'v_rr', this.value)" /></div>
                <div class="field"><label>SpO2%</label><input type="number" value="${esc(v?.spo2 || "")}" onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'v_spo2', this.value)" /></div>
                <div class="field"><label>Temp</label><input type="number" step="0.1" value="${esc(v?.temp || "")}" onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'v_temp', this.value)" /></div>
                <div class="field"><label>RBS</label><input type="number" value="${esc(v?.rbs || "")}" onchange="ERFlow.smartIntake.updateDraftField(${idx}, 'v_rbs', this.value)" /></div>
              </div>

              <div class="form-grid" style="margin-bottom:0;">
                <div class="field"><label>${l === "ar" ? "المهام / الطلبات (سطر لكل مهمة)" : "Pending Tasks (one per line)"}</label>
                  <textarea style="min-height:54px;" oninput="ERFlow.smartIntake.updateDraftField(${idx}, 'tasksText', this.value)">${esc(tasksText)}</textarea>
                </div>
                <div class="field"><label>${l === "ar" ? "الملاحظات / PMH" : "Notes / PMH"}</label>
                  <textarea style="min-height:54px;" oninput="ERFlow.smartIntake.updateDraftField(${idx}, 'notes', this.value)">${esc(d.notes)}</textarea>
                </div>
              </div>
            </div>`;
        }).join("")}

        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:12px;">
          <button class="btn" onclick="ERFlow.smartIntake.clearDrafts()">${l === "ar" ? "مسح المراجعة" : "Clear Review"}</button>
          <button id="smartCommitBtn" class="btn btn-success" onclick="ERFlow.smartIntake.commitReviewedPatients()"></button>
        </div>
      </div>`;

    updateConfirmButtonCount();
  }

  function clearDrafts() {
    draftPatients = [];
    rawTranscription = "";
    renderReviewSection();
  }

  async function commitReviewedPatients() {
    const selected = draftPatients.filter((d) => d.selected);
    if (!selected.length) return;
    const mergeByBed = !!document.getElementById("smartMergeByBed")?.checked;

    const { added, merged } = await ctx.commitSmartPatients(selected, mergeByBed);

    // Clear state & close modal cleanly
    draftPatients = [];
    rawTranscription = "";
    attachedImage = null;
    const ta = document.getElementById("smartFreeText");
    if (ta) ta.value = "";
    const previewWrap = document.getElementById("smartImagePreviewWrap");
    if (previewWrap) previewWrap.style.display = "none";
    const statusEl = document.getElementById("smartStatusMsg");
    if (statusEl) statusEl.textContent = "";
    renderReviewSection();
    ctx.closeModal("smartIntakeModal");

    const l = lang();
    const parts = [];
    if (added) parts.push(l === "ar" ? `إضافة ${added} حالة جديدة` : `Added ${added} new`);
    if (merged) parts.push(l === "ar" ? `تحديث/دمج ${merged} سرير موجود` : `Merged ${merged} existing`);
    ctx.showToast("✅ " + parts.join(" • "));
  }

  return {
    open,
    openWithVoice,
    toggleKeyPanel,
    saveKeyFromInput,
    handleImageSelected,
    clearAttachedImage,
    fillSampleText,
    toggleVoiceDictation,
    runOfflineParse,
    runGeminiExtract,
    updateDraftField,
    removeDraft,
    clearDrafts,
    commitReviewedPatients
  };
}
