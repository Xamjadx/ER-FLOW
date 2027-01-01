// 1-Tap Clinical Safety Check & Synthesis Engine (100% Offline Instant Rules)
// Cross-checks Vitals + Abnormal Labs + Golden Time KPIs + Complaint Can't-Miss DDx + Missing Core Orders.

import { getLatestVitals } from "./scoring.js";
import { getAbnormalLabsFromPatient } from "./labs.js";
import { getPatientGoldenMilestones, evaluateMilestone } from "./golden-time.js";

const ESSENTIAL_ORDERS_BY_COMPLAINT = {
  chest_pain: [
    { kw: ["ecg", "ekg"], order: "12-Lead ECG STAT (repeat if ongoing pain)" },
    { kw: ["trop"], order: "Serial hs-Troponin (0h & 2h)" },
    { kw: ["aspirin", "asa"], order: "Aspirin 300mg PO (if no contraindication)" }
  ],
  fever_sepsis: [
    { kw: ["culture", "bcx"], order: "2x Blood Cultures prior to antibiotics" },
    { kw: ["lactate", "vbg", "abg"], order: "VBG + Serum Lactate" },
    { kw: ["ceftriaxone", "tazocin", "piperacillin", "meropenem", "abx", "antibiotic"], order: "Broad-spectrum IV Antibiotics STAT (< 1 hr)" }
  ],
  stroke: [
    { kw: ["ct", "cta"], order: "STAT Non-contrast CT Brain + CTA" },
    { kw: ["rbs", "glucose", "sugar"], order: "STAT Fingerstick Glucose (RBS)" },
    { kw: ["lkw", "last known", "neuro"], order: "Document Last Known Well (LKW) & NIHSS" }
  ],
  dka_glycemic: [
    { kw: ["vbg", "abg", "ketone"], order: "VBG + Serum Ketones + Anion Gap" },
    { kw: ["k+", "potassium", "bmp", "electrolyte"], order: "Verify K+ ≥ 3.3 BEFORE starting IV Insulin" },
    { kw: ["ns", "fluid", "bolus"], order: "IV 0.9% NS 1L Bolus over 1st hour" }
  ],
  abd_pain: [
    { kw: ["hcg", "pregnan"], order: "Urine Beta-hCG (mandatory if female of childbearing age)", femaleOnly: true },
    { kw: ["lipase", "amylase", "cbc", "lft"], order: "CBC + Renal + LFT + Lipase" }
  ],
  dyspnea: [
    { kw: ["cxr", "x-ray", "chest"], order: "Portable CXR + 12-Lead ECG" },
    { kw: ["abg", "vbg"], order: "VBG / ABG if hypoxic or severe distress" }
  ],
  gi_bleed: [
    { kw: ["crossmatch", "type", "g&s", "cbc"], order: "2x Large-bore IVs + CBC + Type & Crossmatch + Coag" },
    { kw: ["ppi", "pantoprazole", "omeprazole"], order: "IV PPI (Pantoprazole 80mg bolus)" }
  ],
  anaphylaxis: [
    { kw: ["epi", "adrenaline"], order: "IM Epinephrine 0.5mg (1:1,000) anterolateral thigh STAT" }
  ]
};

export function runClinicalSafetyCheck(p, guide, lang = "ar") {
  const isAr = lang === "ar";
  const isDe = lang === "de";
  const pick = (ar, en, de) => (isDe ? de : (isAr ? ar : en));

  const criticalAlerts = [];
  const missingOrders = [];
  const cantMissDdx = Array.isArray(guide?.ddx) ? guide.ddx.slice(0, 6) : [];
  const uncheckedRedFlags = [];

  const lv = getLatestVitals(p);
  const abnLabs = getAbnormalLabsFromPatient(p);
  const allTextBlob = [
    p.givenMeds || "",
    p.notes || "",
    ...(p.tasks || []).map((t) => t.text),
    ...(p.checkedItems || []),
    ...(p.labs || []).flatMap((pn) => (pn.items || []).map((i) => i.name))
  ].join(" ").toLowerCase();

  // 1. Hemodynamic & Vitals Safety Checks
  if (!lv) {
    criticalAlerts.push({
      level: "yellow",
      title: pick("لا توجد علامات حيوية مسجلة بعد", "No vitals documented yet", "Noch keine Vitalparameter erfasst"),
      detail: pick("سجّل أول قراءة كاملة لحساب NEWS2 وMAP وShock Index.", "Record full baseline vitals to compute NEWS2, MAP & Shock Index.", "Ausgangs-Vitalwerte für NEWS2, MAP & Schockindex dokumentieren.")
    });
  } else {
    if (lv.map != null && lv.map < 65) {
      criticalAlerts.push({
        level: "red",
        title: `🚨 MAP = ${lv.map} mmHg (< 65)`,
        detail: pick("هبوط تروية حاد — قيّم استجابة السوائل وحضّر Noradrenaline (حاسبة IV Drips) واستدعِ العناية المركزة.", "Severe hypoperfusion — assess fluid responsiveness, prepare Norepinephrine (IV Drips), notify ICU.", "Schwere Hypoperfusion — Volumengabe prüfen, Noradrenalin vorbereiten, ITS informieren."),
        suggestedOrder: "500mL Crystalloid bolus + prepare Norepinephrine if MAP stays < 65"
      });
    }
    if (lv.shockIndex != null && lv.shockIndex >= 1.0) {
      criticalAlerts.push({
        level: "red",
        title: `🚨 Shock Index = ${lv.shockIndex.toFixed(2)} (≥ 1.0)`,
        detail: pick("علامة صدمة مستترة/نزيف/إنتان حتى لو الضغط مقبول ظاهرياً — ابحث عن السبب فوراً واطلب Lactate.", "Overt/occult shock indicator (hemorrhage, sepsis, PE) — investigate cause & check Lactate STAT.", "Schockzeichen (Blutung, Sepsis, LAE) — Ursache klären & Laktat abnehmen."),
        suggestedOrder: "STAT VBG + Lactate + Bedside RUSH/eFAST Ultrasound"
      });
    }
    if (lv.spo2 && Number(lv.spo2) < 92) {
      criticalAlerts.push({
        level: "red",
        title: `🫁 Hypoxia SpO2 ${lv.spo2}%`,
        detail: pick("ارفع الأكسجين فوراً، تحقق من مجرى الهواء والانصباب/الاسترواح الصدري، واطلب ABG/CXR.", "Escalate O2 immediately, rule out pneumothorax/APO/PE, obtain ABG & portable CXR.", "O2 sofort eskalieren, Pneumothorax/Lungenödem/LAE ausschließen, BGA & Röntgen-Thorax."),
        suggestedOrder: "Escalate O2 + ABG + Portable CXR"
      });
    }
    if (lv.avpu && lv.avpu !== "A" && !lv.rbs) {
      criticalAlerts.push({
        level: "red",
        title: pick("تغير وعي بدون قياس سكر عشوائي (RBS)!", "Altered Mental Status without Fingerstick Glucose!", "Vigilanzminderung ohne Blutzucker-Messung!"),
        detail: pick("استبعد هبوط السكر (Hypoglycemia) فوراً قبل أي فحص آخر.", "Always rule out hypoglycemia immediately in any AMS.", "Hypoglykämie bei jeder Vigilanzminderung sofort ausschließen!"),
        suggestedOrder: "STAT Fingerstick Glucose (RBS)"
      });
    }
  }

  // 2. Critical Abnormal Labs Cross-Check
  for (const lab of abnLabs) {
    const nm = String(lab.name || "").toLowerCase();
    const val = Number(String(lab.value).replace(/[<>≤≥,]/g, "").trim());
    if (!Number.isFinite(val)) continue;

    if ((nm === "k+" || nm === "k" || nm === "potassium") && val >= 5.5) {
      criticalAlerts.push({
        level: "red",
        title: `⚡ Hyperkalemia (K+ ${lab.value})`,
        detail: pick("اطلب ECG 12-Lead فوراً! إذا وُجدت تغيرات ECG أو K+ ≥ 6.0: أعطِ IV Calcium Gluconate + Insulin/Dextrose + Neb Salbutamol.", "STAT 12-Lead ECG! If ECG changes or K+ ≥ 6.0: IV Calcium Gluconate + Insulin/Dextrose + Neb Salbutamol.", "Sofort 12-Kanal-EKG! Bei EKG-Veränderungen oder K+ ≥ 6,0: Kalziumglukonat i.v. + Glukose/Insulin + Salbutamol."),
        suggestedOrder: "STAT 12-Lead ECG + IV Calcium Gluconate 10% 10mL + Insulin/Dextrose"
      });
    } else if ((nm === "lactate" || nm === "lac") && val >= 2.0) {
      criticalAlerts.push({
        level: val >= 4.0 ? "red" : "yellow",
        title: `🧪 Elevated Lactate (${lab.value} mmol/L)`,
        detail: pick("علامة نقص تروية أنسجة — فعّل حزمة الإنتان/الصدمة وأعد Lactate خلال ساعتين لمتابعة التصفية.", "Tissue hypoperfusion marker — resuscitate & repeat Lactate in 2h to confirm clearance.", "Gewebehypoperfusion — Volumentherapie & Laktat-Kontrolle in 2 Std."),
        suggestedOrder: "Repeat VBG / Lactate in 2 hours (track clearance)"
      });
    } else if ((nm === "hb" || nm === "hgb") && ((val > 25 && val < 80) || (val <= 25 && val < 8.0))) {
      criticalAlerts.push({
        level: "red",
        title: `🩸 Severe Anemia (Hb ${lab.value} ${lab.unit || ""})`,
        detail: pick("تحقق من وجود نزيف نشط (GI/Trauma/Ectopic) واطلب فصيلة وتوافق دم (Type & Crossmatch).", "Evaluate for active hemorrhage & send Type & Crossmatch.", "Aktive Blutung ausschließen & Kreuzblut/EKs anfordern."),
        suggestedOrder: "Type & Crossmatch (2 units PRBC) + Repeat Hb in 4h"
      });
    } else if (nm.includes("troponin") && (lab.status === "high" || lab.status === "crit_high")) {
      criticalAlerts.push({
        level: "red",
        title: `❤️ Elevated Troponin (${lab.value} ${lab.unit || ""})`,
        detail: pick("أعد تخطيط القلب ECG وتابع التروبونين الثاني (Delta) وتواصل مع استشاري القلب.", "Repeat 12-lead ECG, trend 2h hs-Troponin (delta), and involve Cardiology.", "Verlaufs-EKG, 2-Std.-Troponin-Verlauf und Kardiologie-Konsil."),
        suggestedOrder: "Repeat 12-Lead ECG + Cardiology Consult"
      });
    } else if ((nm === "hco3-" || nm === "hco3") && val < 18) {
      criticalAlerts.push({
        level: "yellow",
        title: `🧪 Metabolic Acidosis (HCO3- ${lab.value})`,
        detail: pick("احسب فجوة الأنيون (Anion Gap) عبر زر Anion Gap في تبويب التحاليل واستبعد DKA/Lactate/Renal.", "Calculate Anion Gap (1-tap in Labs tab) & rule out MUDPILES / DKA / Lactate.", "Anionenlücke berechnen (im Labor-Tab) & DKA/Laktatazidose ausschließen."),
        suggestedOrder: "Check Serum Ketones + Calculate Anion Gap"
      });
    }
  }

  // 3. Breached Golden Time KPIs
  for (const m of getPatientGoldenMilestones(p)) {
    const st = evaluateMilestone(p, m);
    if (!st.done && st.remainingMin < 0) {
      const lbl = m.label[isDe ? "de" : (isAr ? "ar" : "en")] || m.label.en;
      criticalAlerts.push({
        level: "red",
        title: `⏱️ ${pick("تجاوز مؤقت الجودة:", "Golden Time Overdue:", "Qualitätszeit überschritten:")} ${lbl}`,
        detail: pick(`مضى ${st.elapsedMin} دقيقة (المعيار ≤ ${m.targetMin} د). أنجز الإجراء ووثّقه الآن.`, `${st.elapsedMin} min elapsed (target ≤ ${m.targetMin}m). Complete & log timestamp now.`, `${st.elapsedMin} Min. vergangen (Ziel ≤ ${m.targetMin} Min.). Jetzt abschließen.`)
      });
    }
  }

  // 4. Essential Missing Orders Check
  const essentials = ESSENTIAL_ORDERS_BY_COMPLAINT[p.complaint] || [];
  const ageNum = Number(p.age);
  for (const item of essentials) {
    if (item.femaleOnly) {
      if (p.sex !== "F") continue;
      if (Number.isFinite(ageNum) && (ageNum < 12 || ageNum > 55)) continue;
    }
    const alreadyCovered = item.kw.some((k) => allTextBlob.includes(k));
    if (!alreadyCovered) {
      missingOrders.push(item.order);
    }
  }

  // 5. Unchecked Red Flags from Clinical Guide
  const checkedSet = new Set(p.checkedItems || []);
  const rfList = guide?.redFlags?.[isDe ? "en" : (isAr ? "ar" : "en")] || guide?.redFlags?.en || [];
  rfList.forEach((rf) => {
    if (!checkedSet.has(rf)) uncheckedRedFlags.push(rf);
  });

  // Overall Risk Score Summary
  const hasRed = criticalAlerts.some((a) => a.level === "red");
  const riskTier = hasRed ? "high" : (criticalAlerts.length || missingOrders.length ? "moderate" : "clear");

  return {
    riskTier,
    criticalAlerts,
    missingOrders,
    cantMissDdx,
    uncheckedRedFlags: uncheckedRedFlags.slice(0, 4)
  };
}
