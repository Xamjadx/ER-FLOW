// Embedded ER Clinical Calculators Engine (8 Tools):
// HEART, Wells PE, PERC Rule, Wells DVT, GCS, CURB-65, Anion Gap / Corrected Na+ & Ca+, Pediatric Dosing

import { getLatestVitals } from "./scoring.js";
import { attachExtraCalculators } from "./calculators-extra.js";

const HEART_CRITERIA = [
  {
    key: "H",
    title: { ar: "H — التاريخ المرضي للألم (History)", en: "H — History" },
    opts: [
      { pts: 0, ar: "قليل الاشتباه (غير نمطي)", en: "Slightly suspicious" },
      { pts: 1, ar: "متوسط الاشتباه (أعراض مختلطة)", en: "Moderately suspicious" },
      { pts: 2, ar: "عالي الاشتباه (نمطي للذبحة/ACS)", en: "Highly suspicious" }
    ]
  },
  {
    key: "E",
    title: { ar: "E — تخطيط القلب (ECG)", en: "E — ECG" },
    opts: [
      { pts: 0, ar: "طبيعي (Normal)", en: "Normal" },
      { pts: 1, ar: "تغيرات غير نوعية / LBBB / منظم قلب", en: "Non-specific repolarization / LBBB / PM" },
      { pts: 2, ar: "انخفاض ST واضح (Significant ST depression)", en: "Significant ST depression" }
    ]
  },
  {
    key: "A",
    title: { ar: "A — العمر (Age)", en: "A — Age" },
    opts: [
      { pts: 0, ar: "أقل من 45 سنة (< 45)", en: "< 45 years" },
      { pts: 1, ar: "45 إلى 64 سنة (45–64)", en: "45 – 64 years" },
      { pts: 2, ar: "65 سنة فأكثر (≥ 65)", en: "≥ 65 years" }
    ]
  },
  {
    key: "R",
    title: { ar: "R — عوامل الخطورة (HTN, DM, Smoking, Lipids, Obesity, FHx)", en: "R — Risk Factors (HTN, DM, Smoking, Lipids, BMI>30, FHx)" },
    opts: [
      { pts: 0, ar: "لا توجد عوامل خطورة معروفة", en: "No known risk factors" },
      { pts: 1, ar: "1 إلى 2 عامل خطورة", en: "1 – 2 risk factors" },
      { pts: 2, ar: "3 عوامل فأكثر أو تاريخ تصلب شرايين (CAD/Stroke/PAD)", en: "≥ 3 risk factors OR history of atherosclerotic disease" }
    ]
  },
  {
    key: "T",
    title: { ar: "T — التروبونين الأولي (Initial Troponin)", en: "T — Initial Troponin" },
    opts: [
      { pts: 0, ar: "ضمن الحد الطبيعي (≤ normal limit)", en: "≤ normal limit" },
      { pts: 1, ar: "1 إلى 3 أضعاف الطبيعي (1–3×)", en: "1 – 3× normal limit" },
      { pts: 2, ar: "أكثر من 3 أضعاف الطبيعي (> 3×)", en: "> 3× normal limit" }
    ]
  }
];

const WELLS_PE_ITEMS = [
  { id: "pe_dvt", pts: 3.0, ar: "علامات وأعراض سريرية لـ DVT (تورم الساق وألم على مسار الأوردة العميقة)", en: "Clinical signs & symptoms of DVT (leg swelling, deep vein tenderness)" },
  { id: "pe_likely", pts: 3.0, ar: "الجلطة الرئوية (PE) هي التشخيص الأول أو بنفس احتمال أي تشخيص بديل", en: "PE is #1 diagnosis OR equally likely" },
  { id: "pe_hr", pts: 1.5, ar: "معدل نبض القلب > 100 نبضة/دقيقة (HR > 100)", en: "Heart rate > 100 bpm" },
  { id: "pe_immob", pts: 1.5, ar: "عدم حركة ≥ 3 أيام أو عملية جراحية خلال آخر 4 أسابيع", en: "Immobilization ≥ 3 days OR surgery in previous 4 weeks" },
  { id: "pe_prev", pts: 1.5, ar: "إصابة سابقة مؤكدة بـ PE أو DVT", en: "Previous objectively diagnosed PE or DVT" },
  { id: "pe_hemo", pts: 1.0, ar: "نفث دم (Hemoptysis)", en: "Hemoptysis" },
  { id: "pe_ca", pts: 1.0, ar: "ورم خبيث نشط (يتعالج حالياً أو خلال آخر 6 أشهر أو رعاية تلطيفية)", en: "Malignancy (active, treated within 6 months, or palliative)" }
];

const PERC_ITEMS = [
  { id: "perc_age", ar: "العمر ≥ 50 سنة (Age ≥ 50)", en: "Age ≥ 50 years" },
  { id: "perc_hr", ar: "معدل النبض ≥ 100 نبضة/دقيقة (HR ≥ 100)", en: "Heart rate ≥ 100 bpm" },
  { id: "perc_spo2", ar: "تشبع الأكسجين < 95% على هواء الغرفة (SpO2 < 95%)", en: "SpO2 < 95% on room air" },
  { id: "perc_leg", ar: "تورم أحادي في الساق (Unilateral leg swelling)", en: "Unilateral leg swelling" },
  { id: "perc_hemo", ar: "نفث دم (Hemoptysis)", en: "Hemoptysis" },
  { id: "perc_surg", ar: "جراحة أو إصابة خلال آخر 4 أسابيع (Recent surgery/trauma)", en: "Recent surgery or trauma (≤ 4 weeks)" },
  { id: "perc_prev", ar: "تاريخ سابق لـ PE أو DVT (Prior PE/DVT)", en: "Prior PE or DVT" },
  { id: "perc_est", ar: "استخدام هرمونات / إستروجين (OCP / HRT)", en: "Exogenous estrogen / hormone use" }
];

const WELLS_DVT_ITEMS = [
  { id: "dvt_ca", pts: 1, ar: "سرطان نشط (يتعالج حالياً أو خلال 6 أشهر أو رعاية تلطيفية)", en: "Active cancer (treatment ongoing, within 6 mo, or palliative)" },
  { id: "dvt_paral", pts: 1, ar: "شلل أو ضعف أو جبيرة حديثة للطرف السفلي", en: "Paralysis, paresis, or recent plaster immobilization of lower extremity" },
  { id: "dvt_bed", pts: 1, ar: "ملازمة السرير ≥ 3 أيام أو جراحة كبرى خلال آخر 12 أسبوعاً", en: "Recently bedridden ≥ 3 days or major surgery within 12 weeks" },
  { id: "dvt_tend", pts: 1, ar: "ألم موضعي عند الجس على مسار الأوردة العميقة", en: "Localized tenderness along the deep venous system" },
  { id: "dvt_entire", pts: 1, ar: "تورم الساق بالكامل (Entire leg swollen)", en: "Entire leg swollen" },
  { id: "dvt_calf", pts: 1, ar: "زيادة محيط بطة الساق ≥ 3 سم مقارنة بالأخرى (10 سم أسفل الركبة)", en: "Calf swelling ≥ 3 cm compared to asymptomatic leg" },
  { id: "dvt_edema", pts: 1, ar: "وذمة انطباعية (Pitting edema) محصورة بالساق المصابة", en: "Pitting edema confined to the symptomatic leg" },
  { id: "dvt_veins", pts: 1, ar: "أوردة سطحية جانبية متوسعة (غير دوالي معتادة)", en: "Collateral superficial veins (non-varicose)" },
  { id: "dvt_prev", pts: 1, ar: "تاريخ سابق مؤكد لـ DVT", en: "Previously documented DVT" },
  { id: "dvt_alt", pts: -2, ar: "تشخيص بديل بنفس احتمال الـ DVT أو أكثر احتمالاً (يخصم نقطتين)", en: "Alternative diagnosis at least as likely as DVT" }
];

const GCS_CRITERIA = [
  {
    key: "E",
    title: { ar: "E — فتح العين (Eye Opening)", en: "E — Eye Opening" },
    opts: [
      { pts: 4, ar: "تلقائي (Spontaneous)", en: "Spontaneous" },
      { pts: 3, ar: "للصوت (To speech)", en: "To verbal command" },
      { pts: 2, ar: "للألم (To pressure/pain)", en: "To pain / pressure" },
      { pts: 1, ar: "لا يوجد (None)", en: "None" }
    ]
  },
  {
    key: "V",
    title: { ar: "V — الاستجابة اللفظية (Verbal Response)", en: "V — Verbal Response" },
    opts: [
      { pts: 5, ar: "مدرك وواعٍ (Oriented)", en: "Oriented" },
      { pts: 4, ar: "مشوش (Confused)", en: "Confused" },
      { pts: 3, ar: "كلمات غير مفهومة (Inappropriate words)", en: "Words / inappropriate" },
      { pts: 2, ar: "أصوات فقط (Sounds)", en: "Incomprehensible sounds" },
      { pts: 1, ar: "لا يوجد (None / Intubated)", en: "None" }
    ]
  },
  {
    key: "M",
    title: { ar: "M — الاستجابة الحركية (Motor Response)", en: "M — Motor Response" },
    opts: [
      { pts: 6, ar: "يطيع الأوامر (Obeys commands)", en: "Obeys commands" },
      { pts: 5, ar: "يحدد مكان الألم (Localizes pain)", en: "Localizes pain" },
      { pts: 4, ar: "يسحب الطرف (Normal flexion / withdraws)", en: "Normal flexion / withdraws" },
      { pts: 3, ar: "ثني غير طبيعي (Abnormal flexion / Decorticate)", en: "Abnormal flexion (Decorticate)" },
      { pts: 2, ar: "بسط غير طبيعي (Extension / Decerebrate)", en: "Extension (Decerebrate)" },
      { pts: 1, ar: "لا يوجد (None)", en: "None" }
    ]
  }
];

const CURB65_ITEMS = [
  { id: "c_conf", ar: "C — تشوش وعي جديد (Confusion / AMT ≤ 8)", en: "C — New Confusion (AMT ≤ 8 or altered mental status)" },
  { id: "c_urea", ar: "U — ارتفاع اليوريا (Urea > 7 mmol/L أو BUN > 19 mg/dL)", en: "U — Urea > 7 mmol/L (BUN > 19 mg/dL)" },
  { id: "c_rr", ar: "R — معدل التنفس ≥ 30 نفس/دقيقة (RR ≥ 30)", en: "R — Respiratory Rate ≥ 30 /min" },
  { id: "c_bp", ar: "B — ضغط الدم منخفض (SBP < 90 أو DBP ≤ 60)", en: "B — Blood Pressure (SBP < 90 or DBP ≤ 60 mmHg)" },
  { id: "c_age", ar: "65 — العمر ≥ 65 سنة (Age ≥ 65)", en: "65 — Age ≥ 65 years" }
];

export function createCalculatorsController(ctx) {
  let calcLinkedPatientId = null;
  let heartState = { H: 0, E: 0, A: 0, R: 0, T: 0 };
  let wellsPeState = {};
  let percState = {};
  let wellsDvtState = {};
  let gcsState = { E: 4, V: 5, M: 6 };
  let curbState = {};
  let pedsEstimatedKg = null;
  let lastPedsSummary = "";
  let lastAgSummary = "";

  const escapeHtml = (s) => ctx.escapeHtml(s);
  const escapeAttr = (s) => ctx.escapeAttr(s);
  const lang = () => ctx.getLang();
  const t = (k) => ctx.t(k);
  const extras = attachExtraCalculators(null, ctx, () => calcLinkedPatientId);

  function openCalcModal(initialTab = "cTabHeart", patientId = null) {
    calcLinkedPatientId = patientId;
    const ctxBar = document.getElementById("calcContextBar");
    if (patientId) {
      const p = ctx.getPatients().find((x) => x.id === patientId);
      if (p) {
        ctxBar.style.display = "flex";
        document.getElementById("calcContextText").textContent = `${t("calcLinkedPrefix")} ${p.bed} (${p.sex}/${p.age || "?"})`;
        const ageNum = Number(p.age);
        const lv = getLatestVitals(p);
        extras.autoFillFromPatient(p);

        if (ageNum > 0) {
          heartState.A = ageNum >= 65 ? 2 : (ageNum >= 45 ? 1 : 0);
          percState.perc_age = ageNum >= 50;
          curbState.c_age = ageNum >= 65;
          if (ageNum <= 14) {
            document.getElementById("pedsEstAge").value = ageNum;
            document.getElementById("pedsAgeUnit").value = "years";
            updatePedsWeightEstimate();
          }
        }
        if (lv) {
          if (Number(lv.hr) > 100) wellsPeState.pe_hr = true;
          if (Number(lv.hr) >= 100) percState.perc_hr = true;
          if (Number(lv.spo2) > 0 && Number(lv.spo2) < 95) percState.perc_spo2 = true;
          if (Number(lv.rr) >= 30) curbState.c_rr = true;
          if ((Number(lv.sbp) > 0 && Number(lv.sbp) < 90) || (Number(lv.dbp) > 0 && Number(lv.dbp) <= 60)) curbState.c_bp = true;
          if (lv.avpu && lv.avpu !== "A") curbState.c_conf = true;
          if (lv.rbs && Number(lv.rbs) > 0) {
            const gEl = document.getElementById("agGlucose");
            if (gEl && !gEl.value) gEl.value = lv.rbs;
          }
        }
      } else {
        calcLinkedPatientId = null;
        ctxBar.style.display = "none";
      }
    } else {
      ctxBar.style.display = "none";
    }

    renderAllCalculators();
    const btn = document.querySelector(`#calcTabsBar .tab-btn[data-ctab="${initialTab}"]`);
    switchCalcTab(initialTab, btn);
    ctx.openModal("calcModal");
  }

  function openCalcForPatient(patientId) {
    if (!patientId) {
      openCalcModal("cTabHeart", null);
      return;
    }
    const p = ctx.getPatients().find((x) => x.id === patientId);
    let targetTab = "cTabHeart";
    if (p) {
      const ageNum = Number(p.age);
      if (p.complaint === "stroke") {
        targetTab = "cTabNihss";
      } else if (p.complaint === "arrhythmia") {
        targetTab = "cTabChads";
      } else if (ageNum > 0 && ageNum < 15 && p.complaint === "trauma") {
        targetTab = "cTabPecarn";
      } else if ((ageNum > 0 && ageNum < 15) || p.complaint === "peds_fever_dehyd" || p.complaint === "peds_resp") {
        targetTab = "cTabPeds";
      } else if (p.complaint === "dvt_ali") {
        targetTab = "cTabWellsDvt";
      } else if (p.complaint === "dyspnea") {
        targetTab = "cTabWellsPe";
      } else if (p.complaint === "dka_glycemic") {
        targetTab = "cTabAnionGap";
      } else if (p.complaint === "trauma" || p.complaint === "ams_delirium" || p.complaint === "headache") {
        targetTab = "cTabGcs";
      } else if (p.complaint === "fever_sepsis") {
        targetTab = "cTabCurb65";
      }
    }
    openCalcModal(targetTab, patientId);
  }

  function detachCalcPatient() {
    calcLinkedPatientId = null;
    document.getElementById("calcContextBar").style.display = "none";
    renderAllCalculators();
  }

  function switchCalcTab(tabId, btnEl) {
    document.querySelectorAll("#calcModal .tab-pane").forEach((el) => el.classList.remove("active"));
    document.querySelectorAll("#calcTabsBar .tab-btn").forEach((el) => el.classList.remove("active"));
    const pane = document.getElementById(tabId);
    if (pane) pane.classList.add("active");
    if (btnEl) btnEl.classList.add("active");
  }

  function renderAllCalculators() {
    renderHeartCalc();
    renderWellsPeCalc();
    renderPercCalc();
    renderWellsDvtCalc();
    renderGcsCalc();
    renderCurb65Calc();
    renderAnionGapCalc();
    renderPedsCalc();
    extras.renderExtras();
    if (document.getElementById("pedsEstAge")?.value) updatePedsWeightEstimate();
  }

  // --- 1. HEART ---
  function setHeartVal(key, pts) { heartState[key] = pts; renderHeartCalc(); }
  function resetHeartCalc() { heartState = { H: 0, E: 0, A: 0, R: 0, T: 0 }; renderHeartCalc(); }
  function renderHeartCalc() {
    const l = lang();
    const total = heartState.H + heartState.E + heartState.A + heartState.R + heartState.T;
    let cls = "res-green";
    let tierAr = "خطورة منخفضة (Low Risk — MACE ~0.9–1.7%)";
    let tierEn = "Low Risk (6-wk MACE ~0.9–1.7%)";
    let recAr = "مرشح للخروج المبكر مع متابعة خارجية (إذا كان التروبونين المتسلسل والانطباع السريري مطمئنين).";
    let recEn = "Candidate for early discharge with outpatient follow-up (if serial Troponin & gestalt concordant).";
    let orderRec = l === "ar" ? "متابعة Troponin الثاني وتقييم الخروج (HEART Low)" : "Check 2nd Troponin & consider early discharge (HEART Low)";

    if (total >= 4 && total <= 6) {
      cls = "res-yellow";
      tierAr = "خطورة متوسطة (Moderate Risk — MACE ~12–16.6%)";
      tierEn = "Moderate Risk (6-wk MACE ~12–16.6%)";
      recAr = "ملاحظة/تنويم، إعادة Troponin و ECG متسلسل، واستشارة القلب أو فحص إجهاد غير تداخلي.";
      recEn = "Admit / ER observation, serial Troponin & ECG, Cardiology review / non-invasive testing.";
      orderRec = l === "ar" ? "تنويم للملاحظة + Serial Troponin/ECG + استشارة القلب (HEART Mod)" : "Admit/Obs + Serial Troponin/ECG + Cardiology Consult (HEART Mod)";
    } else if (total >= 7) {
      cls = "res-red";
      tierAr = "خطورة عالية (High Risk — MACE ~50–65%)";
      tierEn = "High Risk (6-wk MACE ~50–65%)";
      recAr = "استشارة قلب عاجلة، تفعيل بروتوكول ACS، والنظر في التدخل القسطري المبكر.";
      recEn = "Urgent Cardiology consult, full ACS protocol, and early invasive strategy.";
      orderRec = l === "ar" ? "استشارة قلب عاجلة + بروتوكول ACS (HEART High)" : "Urgent Cardiology Consult + Full ACS Protocol (HEART High)";
    }

    const tierText = l === "ar" ? tierAr : tierEn;
    const recText = l === "ar" ? recAr : recEn;
    const summaryLine = `HEART Score: ${total}/10 (H:${heartState.H} E:${heartState.E} A:${heartState.A} R:${heartState.R} T:${heartState.T}) — ${tierText}`;

    const box = document.getElementById("heartResultBox");
    box.className = "calc-result-card " + cls;
    box.innerHTML = `
      <div class="calc-score-top">
        <div>
          <div class="calc-tier">${escapeHtml(tierText)}</div>
          <div class="calc-rec">${escapeHtml(recText)}</div>
        </div>
        <div class="calc-big-num">${total} <span style="font-size:13px;font-weight:700;color:var(--text-muted);">/ 10</span></div>
      </div>
      <div class="calc-actions-row">
        <button class="btn btn-sm btn-primary" onclick="ERFlow.copyText('${escapeAttr(summaryLine)}', ERFlow.t('calcCopiedToast'))">${t("calcCopyBtn")}</button>
        ${calcLinkedPatientId ? `
          <button class="btn btn-sm btn-success" onclick="ERFlow.appendCalcToPatient('${escapeAttr(summaryLine)}')">${t("calcSaveToNoteBtn")}</button>
          <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escapeAttr(orderRec)}')">${t("calcAddOrderBtn")}</button>
        ` : ""}
      </div>`;

    document.getElementById("heartFormContainer").innerHTML = HEART_CRITERIA.map((c) => `
      <div class="heart-row">
        <div class="heart-row-title">
          <span>${escapeHtml(c.title[l])}</span>
          <span class="chip">${heartState[c.key]} pts</span>
        </div>
        <div class="radio-pills">
          ${c.opts.map((o) => `
            <button type="button" class="radio-pill ${heartState[c.key] === o.pts ? "active" : ""}" onclick="ERFlow.calcs.setHeartVal('${c.key}', ${o.pts})">
              <span>${escapeHtml(o[l])}</span>
              <span class="pts-badge">+${o.pts}</span>
            </button>`).join("")}
        </div>
      </div>`).join("");
  }

  // --- 2. WELLS PE ---
  function toggleWellsPe(id) { wellsPeState[id] = !wellsPeState[id]; renderWellsPeCalc(); }
  function resetWellsPe() { wellsPeState = {}; renderWellsPeCalc(); }
  function renderWellsPeCalc() {
    const l = lang();
    let score = 0;
    WELLS_PE_ITEMS.forEach((it) => { if (wellsPeState[it.id]) score += it.pts; });
    score = Math.round(score * 10) / 10;

    const isLikely = score > 4.0;
    const threeTier = score < 2 ? (l === "ar" ? "منخفض (<2)" : "Low (<2)")
      : (score <= 6 ? (l === "ar" ? "متوسط (2–6)" : "Moderate (2–6)") : (l === "ar" ? "مرتفع (>6)" : "High (>6)"));
    const cls = isLikely ? "res-red" : (score >= 2 ? "res-yellow" : "res-green");
    const tierText = isLikely
      ? (l === "ar" ? `PE محتمل (PE Likely — > 4.0) | ثلاثي: ${threeTier}` : `PE Likely (> 4.0) | 3-Tier: ${threeTier}`)
      : (l === "ar" ? `PE مستبعد نسبياً (PE Unlikely — ≤ 4.0) | ثلاثي: ${threeTier}` : `PE Unlikely (≤ 4.0) | 3-Tier: ${threeTier}`);
    const recText = isLikely
      ? (l === "ar" ? "انتقل مباشرةً لأشعة الصدر المقطعية بالصبغة (CTPA) ولا تعتمد على D-Dimer للاستبعاد." : "Proceed directly to CTPA — do not use D-Dimer to rule out. Consider empiric anticoagulation if delayed.")
      : (l === "ar" ? "إذا كان الاشتباه منخفضاً طبّق قاعدة PERC، وإلا اطلب High-sensitivity D-Dimer." : "Apply PERC rule if low clinical gestalt; otherwise order high-sensitivity D-Dimer.");
    const orderRec = isLikely
      ? (l === "ar" ? "طلب CTPA عاجل + وظائف كلى وتخثر (Wells PE > 4)" : "Urgent CTPA + Renal/Coag (Wells PE > 4)")
      : (l === "ar" ? "طلب High-sensitivity D-Dimer (Wells PE ≤ 4)" : "Order High-sensitivity D-Dimer (Wells PE ≤ 4)");
    const summaryLine = `Wells PE Score: ${score} — ${isLikely ? "PE Likely (>4)" : "PE Unlikely (≤4)"} [${threeTier}]`;

    const box = document.getElementById("wellsPeResultBox");
    box.className = "calc-result-card " + cls;
    box.innerHTML = `
      <div class="calc-score-top">
        <div>
          <div class="calc-tier">${escapeHtml(tierText)}</div>
          <div class="calc-rec">${escapeHtml(recText)}</div>
        </div>
        <div class="calc-big-num">${score.toFixed(1)}</div>
      </div>
      <div class="calc-actions-row">
        <button class="btn btn-sm btn-primary" onclick="ERFlow.copyText('${escapeAttr(summaryLine)}', ERFlow.t('calcCopiedToast'))">${t("calcCopyBtn")}</button>
        ${calcLinkedPatientId ? `
          <button class="btn btn-sm btn-success" onclick="ERFlow.appendCalcToPatient('${escapeAttr(summaryLine)}')">${t("calcSaveToNoteBtn")}</button>
          <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escapeAttr(orderRec)}')">${t("calcAddOrderBtn")}</button>
        ` : ""}
      </div>`;

    document.getElementById("wellsPeContainer").innerHTML = WELLS_PE_ITEMS.map((it) => {
      const chk = !!wellsPeState[it.id];
      return `
        <label class="wells-item ${chk ? "checked" : ""}">
          <span class="wells-item-left">
            <input type="checkbox" ${chk ? "checked" : ""} onchange="ERFlow.calcs.toggleWellsPe('${it.id}')" />
            <span>${escapeHtml(it[l])}</span>
          </span>
          <span class="wells-pts">+${it.pts}</span>
        </label>`;
    }).join("");
  }

  // --- 3. PERC RULE (NEW) ---
  function togglePerc(id) { percState[id] = !percState[id]; renderPercCalc(); }
  function resetPerc() { percState = {}; renderPercCalc(); }
  function renderPercCalc() {
    const l = lang();
    let count = 0;
    PERC_ITEMS.forEach((it) => { if (percState[it.id]) count++; });

    const isNeg = count === 0;
    const cls = isNeg ? "res-green" : "res-yellow";
    const tierText = isNeg
      ? (l === "ar" ? "PERC سلبي (0/8) — يُستبعد PE بدون D-Dimer (عند انخفاض الاشتباه السريري)" : "PERC Negative (0/8) — PE Ruled Out (if low clinical gestalt <15%)")
      : (l === "ar" ? `PERC إيجابي (${count}/8) — لا يمكن الاستبعاد بـ PERC` : `PERC Positive (${count}/8) — Cannot Rule Out by PERC`);
    const recText = isNeg
      ? (l === "ar" ? "لا حاجة لطلب D-Dimer أو أشعة مقطعية لاستبعاد PE طالما الاشتباه السريري المبدئي منخفض (<15%)." : "No further PE workup (D-Dimer/CTPA) needed if pre-test probability is low (<15%).")
      : (l === "ar" ? "انتقل لحساب Wells PE واطلب High-sensitivity D-Dimer (أو CTPA إذا كان Wells > 4)." : "Proceed with Wells PE stratification + High-sensitivity D-Dimer (or CTPA if Wells > 4).");
    const orderRec = isNeg
      ? (l === "ar" ? "PERC سلبي (0/8) — لا حاجة لـ D-Dimer" : "PERC Negative (0/8) — No PE workup required")
      : (l === "ar" ? "PERC إيجابي — طلب D-Dimer وتقييم Wells PE" : "PERC Positive — Order D-Dimer & assess Wells PE");
    const summaryLine = `PERC Rule: ${count}/8 (${isNeg ? "PERC Negative — PE ruled out in low-risk patient" : "PERC Positive — cannot rule out PE"})`;

    const box = document.getElementById("percResultBox");
    box.className = "calc-result-card " + cls;
    box.innerHTML = `
      <div class="calc-score-top">
        <div>
          <div class="calc-tier">${escapeHtml(tierText)}</div>
          <div class="calc-rec">${escapeHtml(recText)}</div>
        </div>
        <div class="calc-big-num">${count} <span style="font-size:13px;color:var(--text-muted);">/ 8</span></div>
      </div>
      <div class="calc-actions-row">
        <button class="btn btn-sm btn-primary" onclick="ERFlow.copyText('${escapeAttr(summaryLine)}', ERFlow.t('calcCopiedToast'))">${t("calcCopyBtn")}</button>
        ${calcLinkedPatientId ? `
          <button class="btn btn-sm btn-success" onclick="ERFlow.appendCalcToPatient('${escapeAttr(summaryLine)}')">${t("calcSaveToNoteBtn")}</button>
          <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escapeAttr(orderRec)}')">${t("calcAddOrderBtn")}</button>
        ` : ""}
      </div>`;

    document.getElementById("percContainer").innerHTML = PERC_ITEMS.map((it) => {
      const chk = !!percState[it.id];
      return `
        <label class="wells-item ${chk ? "checked" : ""}">
          <span class="wells-item-left">
            <input type="checkbox" ${chk ? "checked" : ""} onchange="ERFlow.calcs.togglePerc('${it.id}')" />
            <span>${escapeHtml(it[l])}</span>
          </span>
          <span class="wells-pts">${chk ? "+1" : "0"}</span>
        </label>`;
    }).join("");
  }

  // --- 4. WELLS DVT ---
  function toggleWellsDvt(id) { wellsDvtState[id] = !wellsDvtState[id]; renderWellsDvtCalc(); }
  function resetWellsDvt() { wellsDvtState = {}; renderWellsDvtCalc(); }
  function renderWellsDvtCalc() {
    const l = lang();
    let score = 0;
    WELLS_DVT_ITEMS.forEach((it) => { if (wellsDvtState[it.id]) score += it.pts; });

    const isLikely = score >= 2;
    const threeTier = score <= 0 ? (l === "ar" ? "منخفض (≤0)" : "Low (≤0)")
      : (score <= 2 ? (l === "ar" ? "متوسط (1–2)" : "Moderate (1–2)") : (l === "ar" ? "مرتفع (≥3)" : "High (≥3)"));
    const cls = score >= 3 ? "res-red" : (isLikely ? "res-yellow" : "res-green");
    const tierText = isLikely
      ? (l === "ar" ? `DVT محتمل (≥ 2) | ثلاثي: ${threeTier}` : `DVT Likely (≥ 2) | 3-Tier: ${threeTier}`)
      : (l === "ar" ? `DVT مستبعد نسبياً (< 2) | ثلاثي: ${threeTier}` : `DVT Unlikely (< 2) | 3-Tier: ${threeTier}`);
    const recText = isLikely
      ? (l === "ar" ? "اطلب سونار دوبلر لأوردة الطرف السفلي مباشرة (Proximal Venous Duplex U/S)." : "Proceed directly to Proximal Venous Compression Duplex U/S.")
      : (l === "ar" ? "اطلب High-sensitivity D-Dimer؛ إذا كان سلبياً تُستبعد الـ DVT." : "Order high-sensitivity D-Dimer; if negative, DVT is excluded.");
    const orderRec = isLikely
      ? (l === "ar" ? "طلب Venous Duplex U/S للساق + CBC/Coag/Renal (Wells DVT ≥ 2)" : "Order Venous Duplex U/S + CBC/Coag/Renal (Wells DVT ≥ 2)")
      : (l === "ar" ? "طلب High-sensitivity D-Dimer (Wells DVT < 2)" : "Order High-sensitivity D-Dimer (Wells DVT < 2)");
    const summaryLine = `Wells DVT Score: ${score} — ${isLikely ? "DVT Likely (≥2)" : "DVT Unlikely (<2)"} [${threeTier}]`;

    const box = document.getElementById("wellsDvtResultBox");
    box.className = "calc-result-card " + cls;
    box.innerHTML = `
      <div class="calc-score-top">
        <div>
          <div class="calc-tier">${escapeHtml(tierText)}</div>
          <div class="calc-rec">${escapeHtml(recText)}</div>
        </div>
        <div class="calc-big-num">${score}</div>
      </div>
      <div class="calc-actions-row">
        <button class="btn btn-sm btn-primary" onclick="ERFlow.copyText('${escapeAttr(summaryLine)}', ERFlow.t('calcCopiedToast'))">${t("calcCopyBtn")}</button>
        ${calcLinkedPatientId ? `
          <button class="btn btn-sm btn-success" onclick="ERFlow.appendCalcToPatient('${escapeAttr(summaryLine)}')">${t("calcSaveToNoteBtn")}</button>
          <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escapeAttr(orderRec)}')">${t("calcAddOrderBtn")}</button>
        ` : ""}
      </div>`;

    document.getElementById("wellsDvtContainer").innerHTML = WELLS_DVT_ITEMS.map((it) => {
      const chk = !!wellsDvtState[it.id];
      const ptsLabel = it.pts > 0 ? `+${it.pts}` : `${it.pts}`;
      return `
        <label class="wells-item ${chk ? "checked" : ""}">
          <span class="wells-item-left">
            <input type="checkbox" ${chk ? "checked" : ""} onchange="ERFlow.calcs.toggleWellsDvt('${it.id}')" />
            <span>${escapeHtml(it[l])}</span>
          </span>
          <span class="wells-pts ${it.pts < 0 ? "neg" : ""}">${ptsLabel}</span>
        </label>`;
    }).join("");
  }

  // --- 5. GCS (NEW) ---
  function setGcsVal(key, pts) { gcsState[key] = pts; renderGcsCalc(); }
  function resetGcs() { gcsState = { E: 4, V: 5, M: 6 }; renderGcsCalc(); }
  function renderGcsCalc() {
    const l = lang();
    const total = gcsState.E + gcsState.V + gcsState.M;
    let cls = "res-green";
    let tierAr = "طبيعي / إصابة خفيفة (Mild: 13–15)";
    let tierEn = "Normal / Mild Head Injury (13–15)";
    let recAr = "مراقبة عصبية دورية وتقييم الحاجة لـ CT Brain وفق قواعد Canadian CT Head.";
    let recEn = "Serial neuro checks; apply Canadian CT Head Rule if trauma.";
    let orderRec = l === "ar" ? `تقييم عصبي متسلسل (GCS ${total}/15)` : `Serial neuro obs (GCS ${total}/15)`;

    if (total <= 8) {
      cls = "res-red";
      tierAr = "🚨 غيبوبة شديدة (Severe ≤ 8 — حماية مجرى التنفس / تنبيب!)";
      tierEn = "🚨 Severe / Coma (≤ 8 — Protect Airway / Consider Intubation!)";
      recAr = "تأمين مجرى التنفس (RSI / Intubation)، أشعة مقطعية عاجلة للدماغ، وتفعيل جراحة الأعصاب والعناية المركزة.";
      recEn = "Secure airway (RSI), urgent CT Head, check RBS/ABG, activate Neurosurgery & ICU.";
      orderRec = l === "ar" ? `حماية مجرى الهواء (GCS ${total}/15) + CT Brain STAT + RBS` : `Airway protection / RSI (GCS ${total}/15) + STAT CT Head + RBS`;
    } else if (total <= 12) {
      cls = "res-yellow";
      tierAr = "إصابة / اضطراب وعي متوسط (Moderate: 9–12)";
      tierEn = "Moderate Impairment (9–12)";
      recAr = "أشعة مقطعية للدماغ، فحص السكر وغازات الدم، ومراقبة لصيقة لمجرى التنفس وتدهور الوعي.";
      recEn = "CT Head, check RBS/VBG/tox screen, close airway & neuro monitoring.";
      orderRec = l === "ar" ? `CT Brain + فحص RBS/VBG + مراقبة عصبية كل 15د (GCS ${total}/15)` : `CT Brain + RBS/VBG + q15m neuro obs (GCS ${total}/15)`;
    }

    const tierText = l === "ar" ? tierAr : tierEn;
    const recText = l === "ar" ? recAr : recEn;
    const summaryLine = `GCS: ${total}/15 (E${gcsState.E} V${gcsState.V} M${gcsState.M}) — ${total <= 8 ? "Severe/Coma" : (total <= 12 ? "Moderate" : "Mild/Alert")}`;

    const box = document.getElementById("gcsResultBox");
    box.className = "calc-result-card " + cls;
    box.innerHTML = `
      <div class="calc-score-top">
        <div>
          <div class="calc-tier">${escapeHtml(tierText)}</div>
          <div class="calc-rec">${escapeHtml(recText)}</div>
        </div>
        <div class="calc-big-num">${total} <span style="font-size:13px;color:var(--text-muted);">/ 15</span></div>
      </div>
      <div style="font-size:12px;font-weight:800;direction:ltr;">E${gcsState.E} • V${gcsState.V} • M${gcsState.M}</div>
      <div class="calc-actions-row">
        <button class="btn btn-sm btn-primary" onclick="ERFlow.copyText('${escapeAttr(summaryLine)}', ERFlow.t('calcCopiedToast'))">${t("calcCopyBtn")}</button>
        ${calcLinkedPatientId ? `
          <button class="btn btn-sm btn-success" onclick="ERFlow.appendCalcToPatient('${escapeAttr(summaryLine)}')">${t("calcSaveToNoteBtn")}</button>
          <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escapeAttr(orderRec)}')">${t("calcAddOrderBtn")}</button>
        ` : ""}
      </div>`;

    document.getElementById("gcsContainer").innerHTML = GCS_CRITERIA.map((c) => `
      <div class="heart-row">
        <div class="heart-row-title">
          <span>${escapeHtml(c.title[l])}</span>
          <span class="chip">${c.key}${gcsState[c.key]}</span>
        </div>
        <div class="radio-pills gcs-pills">
          ${c.opts.map((o) => `
            <button type="button" class="radio-pill ${gcsState[c.key] === o.pts ? "active" : ""}" onclick="ERFlow.calcs.setGcsVal('${c.key}', ${o.pts})">
              <span>${escapeHtml(o[l])}</span>
              <span class="pts-badge">${o.pts}</span>
            </button>`).join("")}
        </div>
      </div>`).join("");
  }

  // --- 6. CURB-65 (NEW) ---
  function toggleCurb(id) { curbState[id] = !curbState[id]; renderCurb65Calc(); }
  function resetCurb65() { curbState = {}; renderCurb65Calc(); }
  function renderCurb65Calc() {
    const l = lang();
    let score = 0;
    CURB65_ITEMS.forEach((it) => { if (curbState[it.id]) score++; });

    let cls = "res-green";
    let tierAr = "خطورة منخفضة (0–1 | وفيات ~1.5%) — علاج خارجي";
    let tierEn = "Low Risk (0–1 | 30-day mortality ~1.5%) — Outpatient";
    let recAr = "مناسب للعلاج المنزلي بمضادات حيوية فموية مع تعليمات العودة (مع مراعاة الأكسجة والوضع الاجتماعي).";
    let recEn = "Consider outpatient oral antibiotics if SpO2 adequate and safe home support.";
    let orderRec = l === "ar" ? "علاج خارجي للالتهاب الرئوي + تعليمات عودة (CURB-65 Low)" : "Outpatient CAP therapy + return precautions (CURB-65 Low)";

    if (score === 2) {
      cls = "res-yellow";
      tierAr = "خطورة متوسطة (2 | وفيات ~9.2%) — تنويم قصير أو ملاحظة لصيقة";
      tierEn = "Moderate Risk (2 | 30-day mortality ~9.2%) — Short Inpatient / Obs";
      recAr = "يُنصح بالتنويم في القسم (Ward) وبدء مضاد حيوي وريدي + أكسجين عند اللزوم.";
      recEn = "Consider inpatient ward admission or supervised observation + IV/oral CAP antibiotics.";
      orderRec = l === "ar" ? "تنويم باطنية + مضاد حيوي وريدي لـ CAP (CURB-65 = 2)" : "Admit Medical Ward + CAP Antibiotics (CURB-65 = 2)";
    } else if (score >= 3) {
      cls = "res-red";
      tierAr = `🚨 التهاب رئوي شديد (${score}/5 | وفيات ~22%) — تنويم عاجل / تقييم ICU`;
      tierEn = `🚨 Severe CAP (${score}/5 | 30-day mortality ~22%) — Admit / ICU Assessment`;
      recAr = "تنويم فوري، مزارع دم + لاكتيت، مضادات حيوية وريدية مزدوجة فوراً، وتقييم الحاجة للعناية المركزة (ICU).";
      recEn = "Urgent hospitalization, blood cultures + lactate, dual IV broad-spectrum antibiotics, assess for ICU.";
      orderRec = l === "ar" ? `تقييم ICU + مزارع دم + مضادات CAP وريدية STAT (CURB-65 = ${score})` : `ICU Assessment + Blood Cultures + STAT IV CAP Antibiotics (CURB-65 = ${score})`;
    }

    const tierText = l === "ar" ? tierAr : tierEn;
    const recText = l === "ar" ? recAr : recEn;
    const summaryLine = `CURB-65 Score: ${score}/5 — ${score >= 3 ? "Severe CAP (Consider ICU)" : (score === 2 ? "Moderate (Admit/Obs)" : "Low Risk (Outpatient)")}`;

    const box = document.getElementById("curbResultBox");
    box.className = "calc-result-card " + cls;
    box.innerHTML = `
      <div class="calc-score-top">
        <div>
          <div class="calc-tier">${escapeHtml(tierText)}</div>
          <div class="calc-rec">${escapeHtml(recText)}</div>
        </div>
        <div class="calc-big-num">${score} <span style="font-size:13px;color:var(--text-muted);">/ 5</span></div>
      </div>
      <div class="calc-actions-row">
        <button class="btn btn-sm btn-primary" onclick="ERFlow.copyText('${escapeAttr(summaryLine)}', ERFlow.t('calcCopiedToast'))">${t("calcCopyBtn")}</button>
        ${calcLinkedPatientId ? `
          <button class="btn btn-sm btn-success" onclick="ERFlow.appendCalcToPatient('${escapeAttr(summaryLine)}')">${t("calcSaveToNoteBtn")}</button>
          <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escapeAttr(orderRec)}')">${t("calcAddOrderBtn")}</button>
        ` : ""}
      </div>`;

    document.getElementById("curbContainer").innerHTML = CURB65_ITEMS.map((it) => {
      const chk = !!curbState[it.id];
      return `
        <label class="wells-item ${chk ? "checked" : ""}">
          <span class="wells-item-left">
            <input type="checkbox" ${chk ? "checked" : ""} onchange="ERFlow.calcs.toggleCurb('${it.id}')" />
            <span>${escapeHtml(it[l])}</span>
          </span>
          <span class="wells-pts">+1</span>
        </label>`;
    }).join("");
  }

  // --- 7. ANION GAP, DELTA-DELTA, CORRECTED Na+ & Ca+ (NEW) ---
  function resetAnionGap() {
    ["agNa", "agCl", "agHco3", "agAlb", "agGlucose", "agCa"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    renderAnionGapCalc();
  }

  function renderAnionGapCalc() {
    const l = lang();
    const na = Number(document.getElementById("agNa")?.value);
    const cl = Number(document.getElementById("agCl")?.value);
    const hco3 = Number(document.getElementById("agHco3")?.value);
    const alb = Number(document.getElementById("agAlb")?.value);
    const glu = Number(document.getElementById("agGlucose")?.value);
    const ca = Number(document.getElementById("agCa")?.value);
    const cont = document.getElementById("agResultContainer");
    if (!cont) return;

    const lines = [];
    const cards = [];

    if (na > 0 && cl > 0 && hco3 > 0) {
      const ag = Math.round((na - (cl + hco3)) * 10) / 10;
      const albVal = alb > 0 ? alb : 4.0;
      const corrAg = Math.round((ag + 2.5 * (4.0 - albVal)) * 10) / 10;
      const isHigh = corrAg > 12;
      const deltaAg = corrAg - 12;
      const deltaHco3 = 24 - hco3;
      const deltaRatio = (isHigh && deltaHco3 > 0) ? Math.round((deltaAg / deltaHco3) * 100) / 100 : null;

      let ratioNote = "";
      if (deltaRatio !== null) {
        if (deltaRatio < 0.4) ratioNote = l === "ar" ? "حماض مختلط (Hyperchloremic NAGMA)" : "Pure/Combined NAGMA";
        else if (deltaRatio < 0.8) ratioNote = l === "ar" ? "HAGMA + NAGMA معاً" : "Combined HAGMA + NAGMA";
        else if (deltaRatio <= 2.0) ratioNote = l === "ar" ? "HAGMA نقي (مثل DKA أو Lactic acidosis)" : "Pure HAGMA (e.g. DKA / Lactic acidosis)";
        else ratioNote = l === "ar" ? "HAGMA + قلاء استقلابي أو تعويض تنفسي مزمن" : "HAGMA + Metabolic Alkalosis / Chronic Resp Acidosis";
      }

      cards.push(`
        <div class="peds-card ${isHigh ? "crit" : "med"}">
          <div class="peds-drug-name">🧪 Anion Gap ${alb > 0 ? "(Albumin-Corrected)" : ""}</div>
          <div><span class="peds-dose-main">${ag} mEq/L${alb > 0 ? ` → Corr: ${corrAg}` : ""}</span></div>
          <div class="peds-dose-sub">${isHigh ? (l === "ar" ? "🚨 فجوة أنيونية مرتفعة (HAGMA: GOLDMARK — DKA, Lactate, Renal, Toxins)" : "🚨 High Anion Gap Metabolic Acidosis (GOLDMARK)") : (l === "ar" ? "ضمن الطبيعي (8–12 mEq/L)" : "Normal range (8–12 mEq/L)")}</div>
          ${deltaRatio !== null ? `<div class="peds-dose-sub"><b>Delta Ratio (ΔAG/ΔHCO3): ${deltaRatio}</b> — ${ratioNote}</div>` : ""}
        </div>`);
      lines.push(`AG: ${ag} mEq/L${alb > 0 ? ` (Alb-corrected: ${corrAg})` : ""}${deltaRatio !== null ? ` | Delta ratio: ${deltaRatio}` : ""}`);
    }

    if (na > 0 && glu > 100) {
      const katz = Math.round((na + 0.016 * (glu - 100)) * 10) / 10;
      const hillier = Math.round((na + 0.024 * (glu - 100)) * 10) / 10;
      cards.push(`
        <div class="peds-card fluid">
          <div class="peds-drug-name">💧 Corrected Sodium (for Hyperglycemia)</div>
          <div><span class="peds-dose-main">Katz: ${katz} | Hillier: ${hillier} mEq/L</span></div>
          <div class="peds-dose-sub">${l === "ar" ? "استخدم الصوديوم المصحح لاختيار نوع السوائل في DKA/HHS (NS مقابل 0.45% NS)." : "Use corrected Na+ to guide fluid selection in DKA / HHS (0.9% vs 0.45% NS)."}</div>
        </div>`);
      lines.push(`Corrected Na+ (Glu ${glu}): Katz ${katz} / Hillier ${hillier} mEq/L`);
    }

    if (ca > 0 && alb > 0) {
      const corrCa = Math.round((ca + 0.8 * (4.0 - alb)) * 100) / 100;
      cards.push(`
        <div class="peds-card med">
          <div class="peds-drug-name">🦴 Corrected Calcium (for Albumin)</div>
          <div><span class="peds-dose-main">${corrCa} mg/dL</span></div>
          <div class="peds-dose-sub">Ca + 0.8 × (4.0 − Albumin) • ${l === "ar" ? "الطبيعي: 8.5–10.2 mg/dL" : "Normal: 8.5–10.2 mg/dL"}</div>
        </div>`);
      lines.push(`Corrected Ca+: ${corrCa} mg/dL (Alb ${alb})`);
    }

    if (!cards.length) {
      lastAgSummary = "";
      cont.innerHTML = `<div class="empty-state" style="padding:22px;">
        <b>${l === "ar" ? "أدخل Na, Cl, HCO3 لحساب Anion Gap — أو Glucose لحساب الصوديوم المصحح — أو Ca & Albumin للكالسيوم المصحح." : "Enter Na, Cl, HCO3 for Anion Gap — or Glucose for Corrected Na+ — or Ca & Albumin for Corrected Ca+."}</b>
      </div>`;
      return;
    }

    lastAgSummary = "ER Lab Calc: " + lines.join(" | ");
    cont.innerHTML = `
      <div class="calc-result-card res-blue">
        <div class="calc-tier">${l === "ar" ? "نتائج المختبر والحموضة السريعة" : "Rapid Acid-Base & Electrolyte Results"}</div>
        <div class="calc-actions-row">
          <button class="btn btn-sm btn-primary" onclick="ERFlow.calcs.copyAgSummary()">${t("calcCopyBtn")}</button>
          ${calcLinkedPatientId ? `<button class="btn btn-sm btn-success" onclick="ERFlow.calcs.saveAgSummary()">${t("calcSaveToNoteBtn")}</button>` : ""}
        </div>
      </div>
      <div class="peds-grid">${cards.join("")}</div>`;
  }

  function copyAgSummary() { if (lastAgSummary) ctx.copyText(lastAgSummary, t("calcCopiedToast")); }
  function saveAgSummary() { if (lastAgSummary) ctx.appendCalcToPatient(lastAgSummary); }

  // --- 8. PEDIATRIC WEIGHT & DOSING ---
  function estimatePedsWeightApls(ageVal, unit) {
    const a = Number(ageVal);
    if (!a || a <= 0) return null;
    if (unit === "months") {
      if (a > 12) return null;
      return { kg: Math.round(((a + 9) / 2) * 10) / 10, formula: "(Age_mo + 9) / 2" };
    }
    if (a <= 5) return { kg: 2 * (a + 4), formula: "2 × (Age + 4)" };
    return { kg: 3 * a + 7, formula: "3 × Age + 7" };
  }

  function updatePedsWeightEstimate() {
    const l = lang();
    const ageVal = document.getElementById("pedsEstAge").value;
    const unit = document.getElementById("pedsAgeUnit").value;
    const bar = document.getElementById("pedsEstimateBar");
    const est = estimatePedsWeightApls(ageVal, unit);
    if (!est) {
      pedsEstimatedKg = null;
      bar.style.display = "none";
      renderPedsCalc();
      return;
    }
    pedsEstimatedKg = est.kg;
    bar.style.display = "flex";
    let ettNote = "";
    if (unit === "years" && Number(ageVal) >= 1) {
      const cuffed = Math.round(((Number(ageVal) / 4) + 3.5) * 2) / 2;
      const depth = Math.round(cuffed * 3 * 10) / 10;
      ettNote = l === "ar"
        ? ` | أنبوب القصبة (Cuffed ETT): <b>${cuffed} mm</b> (عمق ~${depth} cm)`
        : ` | Cuffed ETT: <b>${cuffed} mm</b> (depth ~${depth} cm)`;
    }
    document.getElementById("pedsEstimateText").innerHTML = l === "ar"
      ? `الوزن التقديري (APLS: <code>${est.formula}</code>): <b>${est.kg} kg</b>${ettNote}`
      : `Estimated Weight (APLS: <code>${est.formula}</code>): <b>${est.kg} kg</b>${ettNote}`;
    renderPedsCalc();
  }

  function applyEstimatedWeight() {
    if (!pedsEstimatedKg) return;
    document.getElementById("pedsWeight").value = pedsEstimatedKg;
    renderPedsCalc();
  }

  function calcHollidaySegar(kg) {
    let hr = 0;
    if (kg <= 10) hr = kg * 4;
    else if (kg <= 20) hr = 40 + (kg - 10) * 2;
    else hr = 60 + (kg - 20) * 1;
    return { mlHr: Math.round(hr * 10) / 10, ml24h: Math.round(hr * 24) };
  }

  function capVal(raw, max) {
    if (raw >= max) return { val: max, capped: true };
    return { val: Math.round(raw * 100) / 100, capped: false };
  }

  function renderPedsCalc() {
    const l = lang();
    const w = Number(document.getElementById("pedsWeight")?.value);
    const cont = document.getElementById("pedsOutputContainer");
    if (!cont) return;
    if (!w || w <= 0) {
      cont.innerHTML = `<div class="empty-state" style="padding:26px;"><div style="font-size:28px;margin-bottom:6px;">👶</div><b>${t("pedsEnterWeightHint")}</b></div>`;
      return;
    }

    const epiArrestMg = capVal(w * 0.01, 1.0);
    const epiArrestMl = capVal(w * 0.1, 10.0);
    const epiAnaphMg = capVal(w * 0.01, 0.5);
    const epiAnaphMl = capVal(w * 0.01, 0.5);
    const bolus20 = capVal(w * 20, 1000);
    const bolus10 = capVal(w * 10, 500);
    const d10Low = capVal(w * 2, 250);
    const d10High = capVal(w * 5, 250);
    const defib1 = capVal(w * 2, 200);
    const defib2 = capVal(w * 4, 200);
    const cv1 = capVal(w * 0.5, 100);
    const cv2 = capVal(w * 1.0, 200);
    const maint = calcHollidaySegar(w);

    const para = capVal(w * 15, 1000);
    const para120Ml = Math.round((para.val / 120) * 5 * 10) / 10;
    const para250Ml = Math.round((para.val / 250) * 5 * 10) / 10;
    const ibu = capVal(w * 10, 400);
    const ibu100Ml = Math.round((ibu.val / 100) * 5 * 10) / 10;
    const onda = capVal(w * 0.15, 4);
    const dexa = capVal(w * 0.6, 16);
    const midazIv = capVal(w * 0.15, 5);
    const midazIm = capVal(w * 0.2, 10);
    const ceftri50 = capVal(w * 50, 2000);
    const ceftri80 = capVal(w * 80, 2000);
    const salb = w < 20 ? "2.5 mg" : "5 mg";
    const amox = capVal(w * 45, 1500);

    const ageVal = Number(document.getElementById("pedsEstAge").value);
    const ageUnit = document.getElementById("pedsAgeUnit").value;
    let ettCardHtml = "";
    if (ageVal >= 1 && ageUnit === "years") {
      const cuffed = Math.round(((ageVal / 4) + 3.5) * 2) / 2;
      const uncuffed = Math.round(((ageVal / 4) + 4.0) * 2) / 2;
      const depth = Math.round(cuffed * 3 * 10) / 10;
      ettCardHtml = `
        <div class="peds-card crit">
          <div class="peds-drug-name">🫁 ${l === "ar" ? "أنبوب القصبة الهوائية (ETT)" : "Endotracheal Tube (ETT)"}</div>
          <div class="peds-dose-main">Cuffed ${cuffed} mm</div>
          <div class="peds-dose-sub">Uncuffed: ${uncuffed} mm • ${l === "ar" ? "العمق عند الشفة" : "Depth at lip"}: ~${depth} cm</div>
        </div>`;
    }

    const capTag = (obj) => obj.capped ? `<span class="max-cap-tag">MAX</span>` : "";
    const taskBtn = (txt) => calcLinkedPatientId
      ? `<button class="btn btn-sm" style="padding:2px 7px;font-size:11px;" onclick="ERFlow.addCalcOrder('${escapeAttr(txt)}')" title="Add to Tasks">+ ✅</button>` : "";

    lastPedsSummary = [
      `Pediatric Dosing (Wt: ${w} kg):`,
      `• Fluid Bolus 20mL/kg: ${bolus20.val} mL NS/LR | Maintenance (4-2-1): ${maint.mlHr} mL/hr (${maint.ml24h} mL/24h)`,
      `• Epi Arrest (1:10,000 IV/IO): ${epiArrestMg.val} mg (${epiArrestMl.val} mL) | Epi Anaphylaxis (1:1,000 IM): ${epiAnaphMg.val} mg (${epiAnaphMl.val} mL)`,
      `• D10W Hypoglycemia: ${d10Low.val}–${d10High.val} mL IV | Defib: ${defib1.val} J → ${defib2.val} J`,
      `• Paracetamol 15mg/kg: ${para.val} mg | Ibuprofen 10mg/kg: ${ibu.val} mg | Ondansetron: ${onda.val} mg`,
      `• Dexamethasone (Croup): ${dexa.val} mg | Midazolam IV/IM: ${midazIv.val}/${midazIm.val} mg | Ceftriaxone: ${ceftri50.val}–${ceftri80.val} mg IV | Salbutamol Neb: ${salb}`
    ].join("\n");

    cont.innerHTML = `
      <div class="calc-result-card res-blue">
        <div class="calc-score-top">
          <div>
            <div class="calc-tier">${l === "ar" ? `ملخص جرعات الطفل السريع — الوزن: ${w} كجم` : `Rapid Pediatric Dosing Sheet — Weight: ${w} kg`}</div>
            <div class="calc-rec">${l === "ar" ? `سوائل الإنعاش: ${bolus20.val} mL • الصيانة (4-2-1): ${maint.mlHr} mL/hr (${maint.ml24h} mL/24h)` : `Fluid Bolus: ${bolus20.val} mL • Maintenance (4-2-1): ${maint.mlHr} mL/hr (${maint.ml24h} mL/24h)`}</div>
          </div>
          <div class="calc-big-num">${w} <span style="font-size:13px;">kg</span></div>
        </div>
        <div class="calc-actions-row">
          <button class="btn btn-sm btn-primary" onclick="ERFlow.calcs.copyPedsSummary()">${t("pedsCopySheet")}</button>
          ${calcLinkedPatientId ? `<button class="btn btn-sm btn-success" onclick="ERFlow.calcs.savePedsSummary()">${t("pedsSaveSheet")}</button>` : ""}
        </div>
      </div>

      <div class="guide-section">
        <h4>${t("pedsSecResus")}</h4>
        <div class="peds-grid">
          <div class="peds-card crit">
            <div class="peds-drug-head"><span class="peds-drug-name">💉 Epinephrine (Arrest IV/IO)</span>${taskBtn(`IV/IO Epinephrine 1:10,000: ${epiArrestMg.val} mg (${epiArrestMl.val} mL) [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${epiArrestMg.val} mg (${epiArrestMl.val} mL)</span>${capTag(epiArrestMg)}</div>
            <div class="peds-dose-sub">0.01 mg/kg = 0.1 mL/kg of <b>1:10,000</b> q3–5m</div>
          </div>
          <div class="peds-card crit">
            <div class="peds-drug-head"><span class="peds-drug-name">🚨 Epinephrine (Anaphylaxis IM)</span>${taskBtn(`IM Epinephrine 1:1,000: ${epiAnaphMg.val} mg (${epiAnaphMl.val} mL) [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${epiAnaphMg.val} mg (${epiAnaphMl.val} mL)</span>${capTag(epiAnaphMg)}</div>
            <div class="peds-dose-sub">0.01 mg/kg = 0.01 mL/kg of <b>1:1,000</b> IM thigh</div>
          </div>
          <div class="peds-card crit">
            <div class="peds-drug-head"><span class="peds-drug-name">🍬 Dextrose 10% (Hypoglycemia)</span>${taskBtn(`IV D10W Bolus: ${d10Low.val}–${d10High.val} mL [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${d10Low.val} – ${d10High.val} mL D10W</span>${capTag(d10High)}</div>
            <div class="peds-dose-sub">2–5 mL/kg of <b>D10W</b>, recheck RBS in 15 min</div>
          </div>
          <div class="peds-card crit">
            <div class="peds-drug-name">⚡ Defibrillation & Cardioversion</div>
            <div><span class="peds-dose-main">${defib1.val} J → ${defib2.val} J</span>${capTag(defib2)}</div>
            <div class="peds-dose-sub">Defib: 2→4 J/kg | Sync CV: ${cv1.val}–${cv2.val} J</div>
          </div>
          ${ettCardHtml}
        </div>
      </div>

      <div class="guide-section">
        <h4>${t("pedsSecFluids")}</h4>
        <div class="peds-grid">
          <div class="peds-card fluid">
            <div class="peds-drug-head"><span class="peds-drug-name">💧 IV Fluid Bolus (NS / LR)</span>${taskBtn(`IV NS/LR Bolus (20 mL/kg): ${bolus20.val} mL [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${bolus20.val} mL</span>${capTag(bolus20)}</div>
            <div class="peds-dose-sub">20 mL/kg • DKA/Cardiac 10 mL/kg = <b>${bolus10.val} mL</b></div>
          </div>
          <div class="peds-card fluid">
            <div class="peds-drug-head"><span class="peds-drug-name">⏱ Maintenance (4-2-1 Rule)</span>${taskBtn(`Maintenance IV Fluids: ${maint.mlHr} mL/hr (${maint.ml24h} mL/24h) [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${maint.mlHr} mL/hr</span></div>
            <div class="peds-dose-sub">${l === "ar" ? "إجمالي 24 ساعة" : "24h total"}: <b>${maint.ml24h} mL/24h</b></div>
          </div>
        </div>
      </div>

      <div class="guide-section">
        <h4>${t("pedsSecMeds")}</h4>
        <div class="peds-grid">
          <div class="peds-card med">
            <div class="peds-drug-head"><span class="peds-drug-name">🌡️ Paracetamol (15 mg/kg)</span>${taskBtn(`Paracetamol ${para.val} mg PO/IV q6h [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${para.val} mg</span>${capTag(para)}</div>
            <div class="peds-dose-sub">120mg/5mL: <b>${para120Ml} mL</b> | 250mg/5mL: <b>${para250Ml} mL</b></div>
          </div>
          <div class="peds-card med">
            <div class="peds-drug-head"><span class="peds-drug-name">🔥 Ibuprofen (10 mg/kg)</span>${taskBtn(`Ibuprofen ${ibu.val} mg PO q6-8h [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${ibu.val} mg</span>${capTag(ibu)}</div>
            <div class="peds-dose-sub">100mg/5mL: <b>${ibu100Ml} mL</b> (>6mo, avoid dehydration)</div>
          </div>
          <div class="peds-card med">
            <div class="peds-drug-head"><span class="peds-drug-name">🤢 Ondansetron (0.15 mg/kg)</span>${taskBtn(`Ondansetron ${onda.val} mg IV/PO [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${onda.val} mg</span>${capTag(onda)}</div>
            <div class="peds-dose-sub">IV / ODT PO single dose (Max 4 mg)</div>
          </div>
          <div class="peds-card med">
            <div class="peds-drug-head"><span class="peds-drug-name">🌬️ Dexamethasone (Croup)</span>${taskBtn(`Dexamethasone ${dexa.val} mg PO/IM/IV [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${dexa.val} mg</span>${capTag(dexa)}</div>
            <div class="peds-dose-sub">0.6 mg/kg single dose (Max 16 mg)</div>
          </div>
          <div class="peds-card med">
            <div class="peds-drug-head"><span class="peds-drug-name">🧠 Midazolam (Seizure)</span>${taskBtn(`Midazolam IV ${midazIv.val} mg / IM-IN ${midazIm.val} mg [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">IV ${midazIv.val} | IM ${midazIm.val} mg</span>${capTag(midazIm)}</div>
            <div class="peds-dose-sub">IV 0.15 mg/kg (max 5) | IM/IN 0.2 mg/kg (max 10)</div>
          </div>
          <div class="peds-card med">
            <div class="peds-drug-head"><span class="peds-drug-name">🦠 Ceftriaxone (50–80 mg/kg)</span>${taskBtn(`IV Ceftriaxone ${ceftri50.val}–${ceftri80.val} mg [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${ceftri50.val}–${ceftri80.val} mg</span>${capTag(ceftri80)}</div>
            <div class="peds-dose-sub">Meningitis: ${capVal(w * 100, 2000).val} mg IV (avoid &lt;28d)</div>
          </div>
          <div class="peds-card med">
            <div class="peds-drug-head"><span class="peds-drug-name">💨 Salbutamol Nebulizer</span>${taskBtn(`Nebulized Salbutamol ${salb} [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${salb}</span></div>
            <div class="peds-dose-sub">&lt;20 kg: 2.5 mg | ≥20 kg: 5 mg (q20m ×3)</div>
          </div>
          <div class="peds-card med">
            <div class="peds-drug-head"><span class="peds-drug-name">💊 Amoxicillin (45 mg/kg BID)</span>${taskBtn(`Amoxicillin ${amox.val} mg PO BID [Wt ${w}kg]`)}</div>
            <div><span class="peds-dose-main">${amox.val} mg BID</span>${capTag(amox)}</div>
            <div class="peds-dose-sub">90 mg/kg/day q12h (Max 1500 mg/dose)</div>
          </div>
        </div>
      </div>`;
  }

  function copyPedsSummary() { if (lastPedsSummary) ctx.copyText(lastPedsSummary, t("calcCopiedToast")); }
  function savePedsSummary() { if (lastPedsSummary) ctx.appendCalcToPatient(lastPedsSummary); }

  return {
    openCalcModal,
    openCalcForPatient,
    detachCalcPatient,
    switchCalcTab,
    renderAllCalculators,
    setHeartVal,
    resetHeartCalc,
    toggleWellsPe,
    resetWellsPe,
    togglePerc,
    resetPerc,
    toggleWellsDvt,
    resetWellsDvt,
    setGcsVal,
    resetGcs,
    toggleCurb,
    resetCurb65,
    renderAnionGapCalc,
    resetAnionGap,
    copyAgSummary,
    saveAgSummary,
    updatePedsWeightEstimate,
    applyEstimatedWeight,
    renderPedsCalc,
    copyPedsSummary,
    savePedsSummary,
    ...extras
  };
}
