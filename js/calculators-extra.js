// 5 Additional ER Clinical Calculators (Bringing total to 13):
// 9. CHA2DS2-VASc (AFib Stroke Risk)
// 10. Parkland Burn Fluid Formula
// 11. PECARN Pediatric Head Trauma Rule
// 12. Rapid NIHSS (Stroke Severity)
// 13. IV Drip & Vasopressor Titration (mL/hr)

import { IV_DRIP_PRESETS, calculateDripRate } from "./iv-drips.js";

const CHADS_ITEMS = [
  { id: "c_chf", pts: 1, ar: "C — فشل القلب أو ضعف البطين الأيسر (CHF / LVEF ≤ 40%)", en: "C — Congestive Heart Failure / LV dysfunction" },
  { id: "c_htn", pts: 1, ar: "H — ارتفاع ضغط الدم (Hypertension)", en: "H — Hypertension" },
  { id: "c_age75", pts: 2, ar: "A₂ — العمر ≥ 75 سنة (Age ≥ 75)", en: "A₂ — Age ≥ 75 years" },
  { id: "c_dm", pts: 1, ar: "D — السكري (Diabetes Mellitus)", en: "D — Diabetes Mellitus" },
  { id: "c_stroke", pts: 2, ar: "S₂ — جلطة دماغية أو TIA أو خثرة سابقة", en: "S₂ — Prior Stroke / TIA / Thromboembolism" },
  { id: "c_vasc", pts: 1, ar: "V — مرض وعائي (جلطة قلب سابقة / PAD / لويحة أبهرية)", en: "V — Vascular Disease (Prior MI, PAD, Aortic plaque)" },
  { id: "c_age65", pts: 1, ar: "A — العمر 65–74 سنة (Age 65–74)", en: "A — Age 65–74 years" },
  { id: "c_sex", pts: 1, ar: "Sc — الجنس أنثى (Female sex category)", en: "Sc — Sex category (Female)" }
];

const PECARN_UNDER2 = {
  high: [
    { id: "u2_gcs", ar: "GCS ≤ 14 أو تغير واضح في الوعي (هياج/نعاس/تباطؤ استجابة)", en: "GCS ≤ 14 or altered mental status (agitation, somnolence, slow response)" },
    { id: "u2_skull", ar: "كسر محسوس في الجمجمة (Palpable skull fracture)", en: "Palpable skull fracture" }
  ],
  inter: [
    { id: "u2_hema", ar: "ورم دموي في فروة الرأس غير جبهي (قذالي/جداري/صدغي)", en: "Occipital, parietal, or temporal scalp hematoma" },
    { id: "u2_loc", ar: "فقدان وعي ≥ 5 ثوانٍ (LOC ≥ 5 sec)", en: "Loss of consciousness ≥ 5 seconds" },
    { id: "u2_mech", ar: "آلية إصابة شديدة (حادث سير/سقوط > 0.9م/ضربة جسم عالي الطاقة)", en: "Severe injury mechanism (MVC, fall > 0.9m / 3ft, high-impact object)" },
    { id: "u2_behav", ar: "تصرف غير طبيعي حسب ملاحظة الوالدين", en: "Not acting normally per parent" }
  ]
};

const PECARN_OVER2 = {
  high: [
    { id: "o2_gcs", ar: "GCS ≤ 14 أو تغير واضح في الوعي (تشتت/نعاس/أسئلة متكررة)", en: "GCS ≤ 14 or altered mental status" },
    { id: "o2_basilar", ar: "علامات كسر قاعدة الجمجمة (عيون الراكون/علامة باتل/نزف أذن)", en: "Signs of basilar skull fracture (Battle's/Raccoon/hemotympanum/CSF leak)" }
  ],
  inter: [
    { id: "o2_loc", ar: "أي تاريخ لفقدان الوعي (Any LOC)", en: "History of loss of consciousness" },
    { id: "o2_vomit", ar: "تقيؤ بعد الإصابة (History of vomiting)", en: "History of vomiting" },
    { id: "o2_mech", ar: "آلية إصابة شديدة (حادث سير/سقوط > 1.5م/دراجة بلا خوذة)", en: "Severe mechanism (MVC, fall > 1.5m / 5ft, high-impact)" },
    { id: "o2_headache", ar: "صداع شديد (Severe headache)", en: "Severe headache" }
  ]
};

const NIHSS_ITEMS = [
  { id: "n_loc", label: { ar: "1a. مستوى الوعي (LOC)", en: "1a. Level of Consciousness" }, max: 3, opts: ["0 Alert", "1 Drowsy", "2 Stuporous", "3 Coma"] },
  { id: "n_locq", label: { ar: "1b. أسئلة الوعي (الشهر + العمر)", en: "1b. LOC Questions (Month & Age)" }, max: 2, opts: ["0 Both right", "1 One right", "2 Neither"] },
  { id: "n_locc", label: { ar: "1c. أوامر الوعي (افتح/أغلق العين واليد)", en: "1c. LOC Commands (Eyes & Grip)" }, max: 2, opts: ["0 Both right", "1 One right", "2 Neither"] },
  { id: "n_gaze", label: { ar: "2. حركة العين الأفقية (Best Gaze)", en: "2. Best Gaze" }, max: 2, opts: ["0 Normal", "1 Partial palsy", "2 Forced deviation"] },
  { id: "n_vis", label: { ar: "3. المجال البصري (Visual Fields)", en: "3. Visual Fields" }, max: 3, opts: ["0 None", "1 Partial hemianopia", "2 Complete hemianopia", "3 Bilateral blind"] },
  { id: "n_face", label: { ar: "4. شلل الوجه (Facial Palsy)", en: "4. Facial Palsy" }, max: 3, opts: ["0 Normal", "1 Minor", "2 Partial (lower)", "3 Complete"] },
  { id: "n_armL", label: { ar: "5a. قوة الذراع اليسرى (Left Arm)", en: "5a. Motor Left Arm" }, max: 4, opts: ["0 No drift", "1 Drift", "2 Some effort", "3 No effort", "4 No move"] },
  { id: "n_armR", label: { ar: "5b. قوة الذراع اليمنى (Right Arm)", en: "5b. Motor Right Arm" }, max: 4, opts: ["0 No drift", "1 Drift", "2 Some effort", "3 No effort", "4 No move"] },
  { id: "n_legL", label: { ar: "6a. قوة الساق اليسرى (Left Leg)", en: "6a. Motor Left Leg" }, max: 4, opts: ["0 No drift", "1 Drift", "2 Some effort", "3 No effort", "4 No move"] },
  { id: "n_legR", label: { ar: "6b. قوة الساق اليمنى (Right Leg)", en: "6b. Motor Right Leg" }, max: 4, opts: ["0 No drift", "1 Drift", "2 Some effort", "3 No effort", "4 No move"] },
  { id: "n_atax", label: { ar: "7. الترنح الحركي (Limb Ataxia)", en: "7. Limb Ataxia" }, max: 2, opts: ["0 Absent", "1 One limb", "2 Two limbs"] },
  { id: "n_sens", label: { ar: "8. الإحساس (Sensory)", en: "8. Sensory" }, max: 2, opts: ["0 Normal", "1 Mild/mod loss", "2 Severe/total loss"] },
  { id: "n_lang", label: { ar: "9. اللغة / الحبسة (Best Language)", en: "9. Best Language (Aphasia)" }, max: 3, opts: ["0 Normal", "1 Mild-mod", "2 Severe", "3 Mute/global"] },
  { id: "n_dys", label: { ar: "10. التلعثم (Dysarthria)", en: "10. Dysarthria" }, max: 2, opts: ["0 Normal", "1 Mild-mod", "2 Severe/anarthric"] },
  { id: "n_ext", label: { ar: "11. الإهمال النصفي (Extinction/Neglect)", en: "11. Extinction / Inattention" }, max: 2, opts: ["0 None", "1 Partial", "2 Profound"] }
];

export function attachExtraCalculators(baseApi, ctx, getLinkedPatientId) {
  let chadsState = {};
  let pecarnGroup = "over2"; // "under2" | "over2"
  let pecarnState = {};
  let nihssState = {};
  let lastParklandSummary = "";

  const lang = () => ctx.getLang();
  const t = (k) => ctx.t(k);
  const esc = (s) => ctx.escapeHtml(s);
  const escA = (s) => ctx.escapeAttr(s);

  function autoFillFromPatient(p) {
    if (!p) return;
    const ageNum = Number(p.age);
    if (ageNum > 0) {
      chadsState.c_age75 = ageNum >= 75;
      chadsState.c_age65 = ageNum >= 65 && ageNum < 75;
      if (ageNum < 2) pecarnGroup = "under2";
      else if (ageNum < 18) pecarnGroup = "over2";
    }
    chadsState.c_sex = p.sex === "F";
  }

  // --- 9. CHA2DS2-VASc ---
  function toggleChads(id) {
    chadsState[id] = !chadsState[id];
    if (id === "c_age75" && chadsState.c_age75) chadsState.c_age65 = false;
    if (id === "c_age65" && chadsState.c_age65) chadsState.c_age75 = false;
    renderChads();
  }
  function resetChads() { chadsState = {}; renderChads(); }
  function renderChads() {
    const l = lang();
    const box = document.getElementById("chadsResultBox");
    const cont = document.getElementById("chadsContainer");
    if (!box || !cont) return;

    let score = 0;
    CHADS_ITEMS.forEach((it) => { if (chadsState[it.id]) score += it.pts; });
    const isFemale = !!chadsState.c_sex;
    const nonSexScore = score - (isFemale ? 1 : 0);

    let cls = "res-green";
    let tierAr = "خطورة منخفضة — لا يُوصى بمميع دم روتيني (0 للذكر / 1 للأنثى)";
    let tierEn = "Low Risk — Anticoagulation generally not recommended";
    let recAr = "تابع التحكم بالنبض/النظم ولا يلزم مضاد تخثر فموي حالياً (إلا لسبب آخر كالتقويم الكهربائي).";
    let recEn = "Rate/rhythm management; no long-term OAC required solely for AFib stroke prevention.";
    let orderRec = l === "ar" ? `تقييم CHA2DS2-VASc = ${score} (منخفض)` : `CHA2DS2-VASc = ${score} (Low risk)`;

    if (nonSexScore === 1) {
      cls = "res-yellow";
      tierAr = `خطورة متوسطة (${score}) — يُناقش بدء DOAC (مضاد تخثر فموي)`;
      tierEn = `Moderate Risk (${score}) — Consider Oral Anticoagulation (DOAC)`;
      recAr = "وازن بين خطر الجلطة وخطر النزيف (HAS-BLED) وتابع مع عيادة القلب.";
      recEn = "Consider DOAC after assessing bleeding risk (HAS-BLED) & Cardiology follow-up.";
      orderRec = l === "ar" ? `مناقشة بدء DOAC + تقييم HAS-BLED (CHA2DS2-VASc = ${score})` : `Consider DOAC + assess HAS-BLED (CHA2DS2-VASc = ${score})`;
    } else if (nonSexScore >= 2) {
      cls = "res-red";
      tierAr = `خطورة عالية (${score}) — يُوصى ببدء مضاد تخثر فموي (DOAC / Warfarin)`;
      tierEn = `High Risk (${score}) — Oral Anticoagulation (DOAC) Recommended`;
      recAr = "يُوصى بمضاد تخثر فموي (مثل Apixaban/Rivaroxaban) بعد التأكد من وظائف الكلى وعدم وجود موانع نزيف.";
      recEn = "Start DOAC (preferred over Warfarin unless mechanical valve/mod-severe MS) after renal & bleeding check.";
      orderRec = l === "ar" ? `بدء DOAC بعد فحص الكلى والتخثر (CHA2DS2-VASc = ${score})` : `Initiate DOAC after Renal/Coag check (CHA2DS2-VASc = ${score})`;
    }

    const tierText = l === "ar" ? tierAr : tierEn;
    const recText = l === "ar" ? recAr : recEn;
    const summaryLine = `CHA2DS2-VASc: ${score}/9 — ${nonSexScore >= 2 ? "High Risk (OAC Recommended)" : (nonSexScore === 1 ? "Moderate (Consider OAC)" : "Low Risk")}`;

    box.className = "calc-result-card " + cls;
    box.innerHTML = `
      <div class="calc-score-top">
        <div><div class="calc-tier">${esc(tierText)}</div><div class="calc-rec">${esc(recText)}</div></div>
        <div class="calc-big-num">${score} <span style="font-size:13px;color:var(--text-muted);">/ 9</span></div>
      </div>
      <div class="calc-actions-row">
        <button class="btn btn-sm btn-primary" onclick="ERFlow.copyText('${escA(summaryLine)}', ERFlow.t('calcCopiedToast'))">${t("calcCopyBtn")}</button>
        ${getLinkedPatientId() ? `
          <button class="btn btn-sm btn-success" onclick="ERFlow.appendCalcToPatient('${escA(summaryLine)}')">${t("calcSaveToNoteBtn")}</button>
          <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escA(orderRec)}')">${t("calcAddOrderBtn")}</button>
        ` : ""}
      </div>`;

    cont.innerHTML = CHADS_ITEMS.map((it) => {
      const chk = !!chadsState[it.id];
      return `
        <label class="wells-item ${chk ? "checked" : ""}">
          <span class="wells-item-left"><input type="checkbox" ${chk ? "checked" : ""} onchange="ERFlow.calcs.toggleChads('${it.id}')" /><span>${esc(it[l])}</span></span>
          <span class="wells-pts">+${it.pts}</span>
        </label>`;
    }).join("");
  }

  // --- 10. PARKLAND BURN FORMULA ---
  function resetParkland() {
    ["pkWeight", "pkTbsa", "pkHoursSince"].forEach((id) => { const el = document.getElementById(id); if (el) el.value = id === "pkHoursSince" ? "0" : ""; });
    renderParkland();
  }
  function renderParkland() {
    const l = lang();
    const cont = document.getElementById("parklandOutput");
    if (!cont) return;
    const w = Number(document.getElementById("pkWeight")?.value);
    const tbsa = Number(document.getElementById("pkTbsa")?.value);
    const hrsElapsed = Math.min(7.5, Math.max(0, Number(document.getElementById("pkHoursSince")?.value) || 0));

    if (!w || !tbsa || w <= 0 || tbsa <= 0) {
      lastParklandSummary = "";
      cont.innerHTML = `<div class="empty-state" style="padding:22px;"><b>${l === "ar" ? "أدخل وزن المريض (كجم) ونسبة مساحة الحرق (%TBSA — الدرجة الثانية والثالثة فقط) لحساب سوائل Parkland فوراً." : "Enter patient weight (kg) and %TBSA burned (partial + full thickness) to calculate Parkland fluid resuscitation."}</b></div>`;
      return;
    }

    const total24 = Math.round(4 * w * tbsa);
    const first8 = Math.round(total24 / 2);
    const next16 = total24 - first8;
    const remFirst8Hrs = Math.max(0.5, 8 - hrsElapsed);
    const rateFirst8 = Math.round(first8 / remFirst8Hrs);
    const rateNext16 = Math.round(next16 / 16);
    const uopLow = Math.round(w * 0.5);
    const uopHigh = Math.round(w * 1.0);

    lastParklandSummary = `Parkland Burns (Wt ${w}kg, ${tbsa}% TBSA): Total 24h LR = ${total24} mL | 1st 8h = ${first8} mL (${rateFirst8} mL/hr over rem ${remFirst8Hrs}h) | Next 16h = ${next16} mL (${rateNext16} mL/hr) | Target UOP: ${uopLow}–${uopHigh} mL/hr`;

    cont.innerHTML = `
      <div class="calc-result-card ${tbsa >= 20 ? "res-red" : "res-yellow"}">
        <div class="calc-score-top">
          <div>
            <div class="calc-tier">${l === "ar" ? `إجمالي سوائل رينجر لاكتيت خلال 24 ساعة (4 × ${w} × ${tbsa}%)` : `Total 24-Hr Lactated Ringer's (4 × ${w} × ${tbsa}%)`}</div>
            <div class="calc-rec">${l === "ar" ? `هدف إدرار البول (Titrate to UOP): ${uopLow}–${uopHigh} mL/hr (0.5–1 mL/kg/hr للبالغين)` : `Titrate fluids to Urine Output: ${uopLow}–${uopHigh} mL/hr (0.5–1 mL/kg/hr adult)`}</div>
          </div>
          <div class="calc-big-num">${total24.toLocaleString()} <span style="font-size:13px;">mL</span></div>
        </div>
        <div class="calc-actions-row">
          <button class="btn btn-sm btn-primary" onclick="ERFlow.calcs.copyParkland()">${t("calcCopyBtn")}</button>
          ${getLinkedPatientId() ? `
            <button class="btn btn-sm btn-success" onclick="ERFlow.calcs.saveParkland()">${t("calcSaveToNoteBtn")}</button>
            <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escA(`IV Lactated Ringer's ${rateFirst8} mL/hr (Parkland 1st 8h) + Foley UOP monitor`)}')">${t("calcAddOrderBtn")}</button>
          ` : ""}
        </div>
      </div>
      <div class="peds-grid">
        <div class="peds-card crit">
          <div class="peds-drug-name">⏱️ ${l === "ar" ? "النصف الأول (أول 8 ساعات من وقت الحرق)" : "First 8 Hours (from burn time)"}</div>
          <div><span class="peds-dose-main">${first8.toLocaleString()} mL</span></div>
          <div class="peds-dose-sub">${l === "ar" ? `معدل التسريب للمتبقي (${remFirst8Hrs} ساعة):` : `Rate over remaining ${remFirst8Hrs}h:`} <b>${rateFirst8} mL/hr</b></div>
        </div>
        <div class="peds-card fluid">
          <div class="peds-drug-name">💧 ${l === "ar" ? "النصف الثاني (الـ 16 ساعة التالية)" : "Next 16 Hours"}</div>
          <div><span class="peds-dose-main">${next16.toLocaleString()} mL</span></div>
          <div class="peds-dose-sub">${l === "ar" ? "معدل التسريب:" : "Infusion rate:"} <b>${rateNext16} mL/hr</b></div>
        </div>
        <div class="peds-card med">
          <div class="peds-drug-name">🎯 ${l === "ar" ? "هدف إدرار البول (UOP)" : "Urine Output Target"}</div>
          <div><span class="peds-dose-main">${uopLow} – ${uopHigh} mL/hr</span></div>
          <div class="peds-dose-sub">${l === "ar" ? "في الأطفال <30 كجم: أضف سوائل الصيانة (4-2-1) مع D5" : "Children <30 kg: add D5 maintenance fluids (4-2-1)"}</div>
        </div>
      </div>`;
  }
  function copyParkland() { if (lastParklandSummary) ctx.copyText(lastParklandSummary, t("calcCopiedToast")); }
  function saveParkland() { if (lastParklandSummary) ctx.appendCalcToPatient(lastParklandSummary); }

  // --- 11. PECARN PEDIATRIC HEAD TRAUMA ---
  function setPecarnGroup(g) { pecarnGroup = g; pecarnState = {}; renderPecarn(); }
  function togglePecarn(id) { pecarnState[id] = !pecarnState[id]; renderPecarn(); }
  function resetPecarn() { pecarnState = {}; renderPecarn(); }
  function renderPecarn() {
    const l = lang();
    const box = document.getElementById("pecarnResultBox");
    const cont = document.getElementById("pecarnContainer");
    if (!box || !cont) return;

    const set = pecarnGroup === "under2" ? PECARN_UNDER2 : PECARN_OVER2;
    const highHit = set.high.some((x) => pecarnState[x.id]);
    const interCount = set.inter.filter((x) => pecarnState[x.id]).length;

    let cls = "res-green";
    let tierAr = "خطورة منخفضة جداً (<0.02–0.05%) — لا يُوصى بأشعة مقطعية (CT Not Recommended)";
    let tierEn = "Very Low Risk (<0.02–0.05% ciTBI) — Head CT NOT Recommended";
    let recAr = "تجنب إشعاع الـ CT غير الضروري؛ أعطِ الوالدين تعليمات العودة وعلامات الخطر بوضوح.";
    let recEn = "Avoid unnecessary radiation; discharge with clear head-injury return precautions.";
    let orderRec = l === "ar" ? "PECARN منخفض الخطورة — لا حاجة لـ CT + تعليمات عودة للوالدين" : "PECARN Very Low Risk — No CT; discharge with head-injury precautions";

    if (highHit) {
      cls = "res-red";
      tierAr = "🚨 خطورة عالية (~4.4% ciTBI) — يُوصى بأشعة مقطعية للدماغ (Head CT Recommended)";
      tierEn = "🚨 High Risk (~4.4% ciTBI) — Head CT Recommended";
      recAr = "اطلب CT Brain عاجل مع مراقبة عصبية لصيقة واستعداد جراحة الأعصاب عند اللزوم.";
      recEn = "Obtain urgent Head CT with close neurological monitoring.";
      orderRec = l === "ar" ? "طلب CT Brain عاجل (PECARN High Risk)" : "Urgent Head CT (PECARN High Risk)";
    } else if (interCount > 0) {
      cls = "res-yellow";
      tierAr = `خطورة متوسطة (~0.9% ciTBI) — ملاحظة بالطوارئ (4–6 ساعات) مقابل CT`;
      tierEn = `Intermediate Risk (~0.9% ciTBI) — ED Observation vs Head CT`;
      recAr = interCount > 1
        ? "وجود أكثر من عامل يزيد الميل نحو الـ CT؛ وإلا يمكن الملاحظة اللصيقة بالطوارئ مع القرار المشترك مع الوالدين."
        : "الملاحظة في الطوارئ 4–6 ساعات خيار مفضل غالباً على الـ CT إذا لم تسُؤ الأعراض (قرار مشترك مع الوالدين).";
      recEn = interCount > 1
        ? "Multiple intermediate findings favor Head CT; discuss CT vs ED observation with parents."
        : "ED observation (4–6h) is often preferred over immediate CT if isolated finding & stable.";
      orderRec = l === "ar" ? "ملاحظة عصبية بالطوارئ 4 ساعات أو CT Brain (PECARN Intermediate)" : "ED Neuro Obs 4–6h vs Head CT (PECARN Intermediate)";
    }

    const tierText = l === "ar" ? tierAr : tierEn;
    const recText = l === "ar" ? recAr : recEn;
    const grpLabel = pecarnGroup === "under2" ? "<2y" : "≥2y";
    const summaryLine = `PECARN (${grpLabel}): ${highHit ? "High Risk (CT Recommended)" : (interCount ? `Intermediate (${interCount} findings — Obs vs CT)` : "Very Low Risk (No CT)")}`;

    box.className = "calc-result-card " + cls;
    box.innerHTML = `
      <div class="calc-score-top">
        <div><div class="calc-tier">${esc(tierText)}</div><div class="calc-rec">${esc(recText)}</div></div>
        <div class="calc-big-num">${highHit ? "HIGH" : (interCount ? "MOD" : "LOW")}</div>
      </div>
      <div class="calc-actions-row">
        <button class="btn btn-sm btn-primary" onclick="ERFlow.copyText('${escA(summaryLine)}', ERFlow.t('calcCopiedToast'))">${t("calcCopyBtn")}</button>
        ${getLinkedPatientId() ? `
          <button class="btn btn-sm btn-success" onclick="ERFlow.appendCalcToPatient('${escA(summaryLine)}')">${t("calcSaveToNoteBtn")}</button>
          <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escA(orderRec)}')">${t("calcAddOrderBtn")}</button>
        ` : ""}
      </div>`;

    cont.innerHTML = `
      <div class="seg-bar">
        <button class="seg-btn ${pecarnGroup === "under2" ? "active" : ""}" onclick="ERFlow.calcs.setPecarnGroup('under2')">👶 ${l === "ar" ? "أقل من سنتين (< 2 years)" : "Age < 2 Years"}</button>
        <button class="seg-btn ${pecarnGroup === "over2" ? "active" : ""}" onclick="ERFlow.calcs.setPecarnGroup('over2')">🧒 ${l === "ar" ? "سنتان فأكثر (≥ 2 years)" : "Age ≥ 2 Years"}</button>
      </div>
      <div class="guide-section redflags">
        <h4>🚨 ${l === "ar" ? "معايير الخطورة العالية (أي عنصر = CT)" : "High-Risk Criteria (Any = CT)"}</h4>
        ${set.high.map((it) => `<label class="wells-item ${pecarnState[it.id] ? "checked" : ""}"><span class="wells-item-left"><input type="checkbox" ${pecarnState[it.id] ? "checked" : ""} onchange="ERFlow.calcs.togglePecarn('${it.id}')" /><span>${esc(it[l])}</span></span><span class="wells-pts">HIGH</span></label>`).join("")}
      </div>
      <div class="guide-section">
        <h4>🟡 ${l === "ar" ? "معايير الخطورة المتوسطة (ملاحظة مقابل CT)" : "Intermediate-Risk Criteria (Obs vs CT)"}</h4>
        ${set.inter.map((it) => `<label class="wells-item ${pecarnState[it.id] ? "checked" : ""}"><span class="wells-item-left"><input type="checkbox" ${pecarnState[it.id] ? "checked" : ""} onchange="ERFlow.calcs.togglePecarn('${it.id}')" /><span>${esc(it[l])}</span></span><span class="wells-pts">MOD</span></label>`).join("")}
      </div>`;
  }

  // --- 12. RAPID NIHSS ---
  function setNihssVal(id, val) { nihssState[id] = Number(val) || 0; renderNihss(); }
  function resetNihss() { nihssState = {}; renderNihss(); }
  function renderNihss() {
    const l = lang();
    const box = document.getElementById("nihssResultBox");
    const cont = document.getElementById("nihssContainer");
    if (!box || !cont) return;

    let total = 0;
    NIHSS_ITEMS.forEach((it) => { total += (nihssState[it.id] || 0); });

    let cls = "res-green";
    let tierAr = "لا توجد أعراض سكتة (0)";
    let tierEn = "No Stroke Symptoms (0)";
    if (total >= 1 && total <= 4) { cls = "res-yellow"; tierAr = "سكتة خفيفة (Minor Stroke: 1–4)"; tierEn = "Minor Stroke (1–4)"; }
    else if (total >= 5 && total <= 15) { cls = "res-yellow"; tierAr = "سكتة متوسطة (Moderate Stroke: 5–15 — قيّم tPA / Thrombectomy)"; tierEn = "Moderate Stroke (5–15 — Assess tPA / Thrombectomy)"; }
    else if (total >= 16 && total <= 20) { cls = "res-red"; tierAr = "🚨 سكتة متوسطة-شديدة (16–20 — مسار Stroke Code عاجل!)"; tierEn = "🚨 Moderate-Severe Stroke (16–20 — STAT Stroke Code!)"; }
    else if (total >= 21) { cls = "res-red"; tierAr = "🚨 سكتة شديدة جداً (≥ 21 — CT/CTA عاجل + عناية عصبية)"; tierEn = "🚨 Severe Stroke (≥ 21 — STAT CT/CTA + Neuro ICU)"; }

    const recText = l === "ar"
      ? "تحقق فوراً من وقت آخر مرة شوهد فيها المريض طبيعياً (Last Known Well)، سكر الدم RBS، CT Brain بدون صبغة + CTA للأوعية الكبيرة."
      : "Verify Last Known Well (LKW) time, STAT fingerstick glucose, non-contrast CT Head + CTA Head/Neck for LVO.";
    const orderRec = l === "ar" ? `تفعيل Stroke Code + CT/CTA Brain STAT + RBS (NIHSS = ${total})` : `Activate Stroke Code + STAT CT/CTA Brain + RBS (NIHSS = ${total})`;
    const summaryLine = `NIHSS: ${total}/42 — ${l === "ar" ? tierAr : tierEn}`;

    box.className = "calc-result-card " + cls;
    box.innerHTML = `
      <div class="calc-score-top">
        <div><div class="calc-tier">${esc(l === "ar" ? tierAr : tierEn)}</div><div class="calc-rec">${esc(recText)}</div></div>
        <div class="calc-big-num">${total} <span style="font-size:13px;color:var(--text-muted);">/ 42</span></div>
      </div>
      <div class="calc-actions-row">
        <button class="btn btn-sm btn-primary" onclick="ERFlow.copyText('${escA(summaryLine)}', ERFlow.t('calcCopiedToast'))">${t("calcCopyBtn")}</button>
        ${getLinkedPatientId() ? `
          <button class="btn btn-sm btn-success" onclick="ERFlow.appendCalcToPatient('${escA(summaryLine)}')">${t("calcSaveToNoteBtn")}</button>
          <button class="btn btn-sm" onclick="ERFlow.addCalcOrder('${escA(orderRec)}')">${t("calcAddOrderBtn")}</button>
        ` : ""}
      </div>`;

    cont.innerHTML = `<div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(230px,1fr));">` + NIHSS_ITEMS.map((it) => {
      const cur = nihssState[it.id] || 0;
      return `
        <div class="field" style="background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:8px;">
          <label style="margin-bottom:5px;color:var(--text);">${esc(it.label[l])}</label>
          <select onchange="ERFlow.calcs.setNihssVal('${it.id}', this.value)">
            ${it.opts.map((opt, idx) => `<option value="${idx}" ${cur === idx ? "selected" : ""}>${esc(opt)}</option>`).join("")}
          </select>
        </div>`;
    }).join("") + `</div>`;
  }

  // --- 13. IV DRIP & VASOPRESSOR TITRATION ---
  let selectedDripKey = IV_DRIP_PRESETS[0].key;
  let lastDripSummary = "";
  let lastDripOrder = "";

  function getDripPreset() {
    return IV_DRIP_PRESETS.find((x) => x.key === selectedDripKey) || IV_DRIP_PRESETS[0];
  }

  function selectIvDrip(key) {
    selectedDripKey = key;
    const preset = getDripPreset();
    const amtEl = document.getElementById("dripDrugAmt");
    const volEl = document.getElementById("dripVolMl");
    const doseEl = document.getElementById("dripDose");
    if (amtEl) amtEl.value = preset.defaultMg;
    if (volEl) volEl.value = preset.defaultVolMl;
    if (doseEl) {
      doseEl.min = preset.doseMin;
      doseEl.max = preset.doseMax;
      doseEl.step = preset.doseStep;
      doseEl.value = preset.defaultDose;
    }
    renderIvDrips();
  }

  function resetIvDrips() {
    const wtEl = document.getElementById("dripWeight");
    if (wtEl) wtEl.value = "70";
    selectIvDrip(IV_DRIP_PRESETS[0].key);
  }

  function renderIvDrips() {
    const l = lang();
    const isDe = l === "de";
    const isAr = l === "ar";
    const selEl = document.getElementById("dripDrugSelect");
    const outEl = document.getElementById("ivDripsOutput");
    if (!selEl || !outEl) return;

    if (!selEl.options.length || selEl.dataset.lang !== l) {
      selEl.dataset.lang = l;
      selEl.innerHTML = IV_DRIP_PRESETS.map((pr) =>
        `<option value="${pr.key}" ${pr.key === selectedDripKey ? "selected" : ""}>${esc(pr.name[l] || pr.name.en)}</option>`
      ).join("");
    }
    selEl.value = selectedDripKey;

    const preset = getDripPreset();
    const wtEl = document.getElementById("dripWeight");
    const amtEl = document.getElementById("dripDrugAmt");
    const volEl = document.getElementById("dripVolMl");
    const doseEl = document.getElementById("dripDose");
    const wtWrap = document.getElementById("dripWeightField");
    const amtLbl = document.getElementById("dripAmtLabel");
    const doseLbl = document.getElementById("dripDoseLabel");

    if (amtEl && !amtEl.value) amtEl.value = preset.defaultMg;
    if (volEl && !volEl.value) volEl.value = preset.defaultVolMl;
    if (doseEl && !doseEl.value) {
      doseEl.min = preset.doseMin;
      doseEl.max = preset.doseMax;
      doseEl.step = preset.doseStep;
      doseEl.value = preset.defaultDose;
    }
    if (wtEl && !wtEl.value) wtEl.value = "70";
    if (wtWrap) wtWrap.style.opacity = preset.weightBased ? "1" : "0.5";
    const unitAmt = preset.amountUnit || "mg";
    if (amtLbl) amtLbl.textContent = isDe ? `Wirkstoffmenge (${unitAmt})` : (isAr ? `كمية الدواء (${unitAmt})` : `Drug Amount (${unitAmt})`);
    if (doseLbl) doseLbl.textContent = `${isDe ? "Zieldosis" : (isAr ? "الجرعة المطلوبة" : "Target Dose")} (${preset.unit})`;

    const w = Number(wtEl?.value) || 70;
    const dose = Number(doseEl?.value) || 0;
    const drugAmount = Number(amtEl?.value) || 0;
    const volumeMl = Number(volEl?.value) || 0;
    const calc = calculateDripRate({ preset, weightKg: w, dose, drugAmount, volumeMl });

    if (!calc) {
      lastDripSummary = "";
      lastDripOrder = "";
      outEl.innerHTML = `<div class="empty-state" style="padding:18px;"><b>${isAr ? "أدخل الجرعة والتركيز لحساب معدل المضخة (mL/hr)" : "Enter target dose and dilution to calculate pump rate (mL/hr)."}</b></div>`;
      return;
    }

    const overRange = dose > preset.doseMax;
    const cls = overRange ? "res-red" : "res-green";
    const drugShort = preset.name.en;
    lastDripSummary = `${drugShort}: ${dose} ${preset.unit}${preset.weightBased ? ` (Wt ${w}kg)` : ""} [${drugAmount}${unitAmt}/${volumeMl}mL = ${calc.concLabel}] → Pump: ${calc.mlPerHr} mL/hr (${calc.totalDosePerHrLabel})`;
    lastDripOrder = `IV ${drugShort} (${drugAmount}${unitAmt} in ${volumeMl}mL) @ ${calc.mlPerHr} mL/hr (${dose} ${preset.unit})`;

    outEl.innerHTML = `
      <div class="calc-result-card ${cls}">
        <div class="calc-score-top">
          <div>
            <div class="calc-tier">${esc(preset.name[l] || preset.name.en)}</div>
            <div class="calc-rec">
              ${isDe ? "Konzentration:" : (isAr ? "التركيز:" : "Concentration:")} <b dir="ltr">${esc(calc.concLabel)}</b> •
              ${isDe ? "Gesamtrate:" : (isAr ? "المعدل الكلي:" : "Total Rate:")} <b dir="ltr">${esc(calc.totalDosePerHrLabel)}</b>
            </div>
            <div style="font-size:11.5px;margin-top:3px;color:var(--text-muted);" dir="ltr">
              ${isAr ? "المدى المعتاد:" : "Usual Range:"} <b>${esc(preset.rangeText)}</b>
              ${overRange ? ` • <b style="color:var(--red);">⚠️ ${isAr ? "جرعة مرتفعة — تحقق مرتين!" : "HIGH DOSE — Double check!"}</b>` : ""}
            </div>
          </div>
          <div style="text-align:center;">
            <div class="drip-rate-big" dir="ltr">${calc.mlPerHr}</div>
            <div style="font-size:12px;font-weight:800;color:var(--text-muted);">mL / hr</div>
          </div>
        </div>
        <div class="drip-note-box">💡 ${esc(preset.dilutionNote[l] || preset.dilutionNote.en)}</div>
        <div class="calc-actions-row">
          <button class="btn btn-sm btn-primary" onclick="ERFlow.calcs.copyIvDrip()">${t("calcCopyBtn")}</button>
          ${getLinkedPatientId() ? `
            <button class="btn btn-sm btn-success" onclick="ERFlow.calcs.saveIvDrip()">${t("calcSaveToNoteBtn")}</button>
            <button class="btn btn-sm" onclick="ERFlow.calcs.addIvDripOrder()">${t("calcAddOrderBtn")}</button>
          ` : ""}
        </div>
      </div>`;
  }

  function copyIvDrip() { if (lastDripSummary) ctx.copyText(lastDripSummary, t("calcCopiedToast")); }
  function saveIvDrip() { if (lastDripSummary) ctx.appendCalcToPatient(lastDripSummary); }
  function addIvDripOrder() { if (lastDripOrder) ctx.addCalcOrder(lastDripOrder); }

  return {
    autoFillFromPatient,
    renderExtras() {
      renderChads();
      renderParkland();
      renderPecarn();
      renderNihss();
      renderIvDrips();
    },
    toggleChads,
    resetChads,
    renderParkland,
    resetParkland,
    copyParkland,
    saveParkland,
    setPecarnGroup,
    togglePecarn,
    resetPecarn,
    setNihssVal,
    resetNihss,
    selectIvDrip,
    renderIvDrips,
    resetIvDrips,
    copyIvDrip,
    saveIvDrip,
    addIvDripOrder
  };
}
