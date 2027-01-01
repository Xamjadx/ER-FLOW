// Critical Care IV Drip & Vasopressor Titration Calculator
// Supports weight-based (mcg/kg/min, U/kg/hr) & fixed-rate (mcg/min, mg/min, g/hr) infusions
// with editable standard hospital concentrations, instant mL/hr pump rate, and safety caps.

export const IV_DRIP_PRESETS = [
  {
    key: "norepi",
    name: { ar: "نورأدرينالين (Norepinephrine / Levophed)", en: "Norepinephrine (Noradrenaline)", de: "Noradrenalin (Arterenol)" },
    unit: "mcg/kg/min",
    weightBased: true,
    defaultMg: 4,
    defaultVolMl: 50,
    doseMin: 0.02,
    doseMax: 1.5,
    doseStep: 0.02,
    defaultDose: 0.1,
    rangeText: "0.02 – 1.0 mcg/kg/min (Max ~3.0)",
    dilutionNote: {
      ar: "التحضير القياسي: 4 mg في 50 mL D5W أو NS (= 80 mcg/mL). يفضّل خط مركزي (أو خط طرفي واسع مؤقتاً مع مراقبة الموضع).",
      en: "Standard: 4 mg in 50 mL D5W/NS (80 mcg/mL) or double strength 8 mg/50 mL. Central line preferred (proximal large-bore PIV bridge OK).",
      de: "Standard: 4 mg / 50 mL NaCl/G5% (80 µg/mL) über Perfusor. ZVK bevorzugt (proximaler großlumiger PVK als Brücke)."
    }
  },
  {
    key: "epi",
    name: { ar: "أدرينالين وريدي (Epinephrine Infusion)", en: "Epinephrine (Adrenaline) Infusion", de: "Adrenalin (Suprarenin) Perfusor" },
    unit: "mcg/kg/min",
    weightBased: true,
    defaultMg: 4,
    defaultVolMl: 50,
    doseMin: 0.01,
    doseMax: 1.0,
    doseStep: 0.01,
    defaultDose: 0.05,
    rangeText: "0.01 – 0.5 mcg/kg/min",
    dilutionNote: {
      ar: "التحضير القياسي: 4 mg في 50 mL D5W/NS (= 80 mcg/mL). للصدمة التحسسية المعندة أو بطء القلب/الصدمة القلبية.",
      en: "Standard: 4 mg in 50 mL D5W/NS (80 mcg/mL). For refractory anaphylaxis, post-ROSC shock, or bradycardia.",
      de: "Standard: 4 mg / 50 mL NaCl/G5% (80 µg/mL). Bei refraktärer Anaphylaxie, Schock oder Bradykardie."
    }
  },
  {
    key: "dopamine",
    name: { ar: "دوبامين (Dopamine)", en: "Dopamine", de: "Dopamin" },
    unit: "mcg/kg/min",
    weightBased: true,
    defaultMg: 200,
    defaultVolMl: 50,
    doseMin: 2,
    doseMax: 20,
    doseStep: 1,
    defaultDose: 5,
    rangeText: "2 – 20 mcg/kg/min (5–10 β1, >10 α1)",
    dilutionNote: {
      ar: "التحضير: 200 mg في 50 mL (= 4,000 mcg/mL) أو 400 mg في 250 mL (= 1,600 mcg/mL).",
      en: "Prep: 200 mg in 50 mL (4,000 mcg/mL) or 400 mg in 250 mL (1,600 mcg/mL). Watch for tachyarrhythmias.",
      de: "Standard: 200 mg / 50 mL (4.000 µg/mL). Cave Tachyarrhythmien."
    }
  },
  {
    key: "dobutamine",
    name: { ar: "دوبيوتامين (Dobutamine)", en: "Dobutamine", de: "Dobutamin" },
    unit: "mcg/kg/min",
    weightBased: true,
    defaultMg: 250,
    defaultVolMl: 50,
    doseMin: 2,
    doseMax: 20,
    doseStep: 0.5,
    defaultDose: 5,
    rangeText: "2.5 – 20 mcg/kg/min",
    dilutionNote: {
      ar: "التحضير: 250 mg في 50 mL (= 5,000 mcg/mL). مقوّي عضلة قلب (Inotrope) للصدمة القلبية.",
      en: "Prep: 250 mg in 50 mL (5,000 mcg/mL). Inotrope for cardiogenic shock; may drop SVR.",
      de: "Standard: 250 mg / 50 mL (5.000 µg/mL). Inotropikum bei kardiogenem Schock."
    }
  },
  {
    key: "gtn",
    name: { ar: "نيتروغليسرين (GTN / Nitroglycerin)", en: "Nitroglycerin (GTN)", de: "Nitroglycerin (GTN)" },
    unit: "mcg/min",
    weightBased: false,
    defaultMg: 50,
    defaultVolMl: 50,
    doseMin: 5,
    doseMax: 200,
    doseStep: 5,
    defaultDose: 20,
    rangeText: "5 – 200 mcg/min (SCAPE / ACS / HTN)",
    dilutionNote: {
      ar: "التحضير: 50 mg في 50 mL (= 1,000 mcg/mL). يمنع في هبوط الضغط SBP < 90 أو احتشاء البطين الأيمن أو استخدام PDE5i.",
      en: "Prep: 50 mg in 50 mL (1,000 mcg/mL). Contraindicated if SBP < 90, RV infarct, or recent PDE5i.",
      de: "Standard: 50 mg / 50 mL (1.000 µg/mL). KI: RRsys < 90, RV-Infarkt, PDE5-Hemmer."
    }
  },
  {
    key: "insulin_dka",
    name: { ar: "أنسولين وريدي لـ DKA (Regular Insulin)", en: "Regular Insulin (DKA Infusion)", de: "Normalinsulin (DKA-Perfusor)" },
    unit: "U/kg/hr",
    weightBased: true,
    defaultMg: 50, // Units
    amountUnit: "Units",
    defaultVolMl: 50,
    doseMin: 0.05,
    doseMax: 0.2,
    doseStep: 0.01,
    defaultDose: 0.1,
    rangeText: "0.1 U/kg/hr (Confirm K+ ≥ 3.3 first!)",
    dilutionNote: {
      ar: "التحضير: 50 وحدة Regular Insulin في 50 mL NS (= 1 U/mL). تأكد من البوتاسيوم K+ ≥ 3.3 قبل البدء!",
      en: "Prep: 50 Units Regular Insulin in 50 mL 0.9% NS (1 U/mL). HOLD if K+ < 3.3 mmol/L!",
      de: "Standard: 50 IE Normalinsulin / 50 mL NaCl 0,9% (1 IE/mL). K+ ≥ 3,3 mmol/L vorher prüfen!"
    }
  },
  {
    key: "heparin",
    name: { ar: "هيبارين غير مجزّأ (UFH — ACS / PE)", en: "Unfractionated Heparin (UFH)", de: "Unfraktioniertes Heparin (UFH)" },
    unit: "U/kg/hr",
    weightBased: true,
    defaultMg: 25000, // Units
    amountUnit: "Units",
    defaultVolMl: 250,
    doseMin: 10,
    doseMax: 20,
    doseStep: 1,
    defaultDose: 12,
    rangeText: "ACS: 12 U/kg/hr (max 1000 U/hr) | PE/VTE: 18 U/kg/hr",
    dilutionNote: {
      ar: "التحضير: 25,000 وحدة في 250 mL (= 100 U/mL). جرعة التحميل: ACS 60 U/kg (حد أقصى 4000 U) • PE 80 U/kg.",
      en: "Prep: 25,000 U in 250 mL (100 U/mL). Bolus: ACS 60 U/kg (max 4,000 U) | PE/DVT 80 U/kg.",
      de: "Standard: 25.000 IE / 250 mL (100 IE/mL). Bolus: ACS 60 IE/kg (max. 4.000 IE) | LAE 80 IE/kg."
    }
  },
  {
    key: "mgso4",
    name: { ar: "كبريتات المغنيسيوم (MgSO4 — تسمم الحمل)", en: "Magnesium Sulfate (Eclampsia / Maint)", de: "Magnesiumsulfat (Eklampsie)" },
    unit: "g/hr",
    weightBased: false,
    defaultMg: 20, // grams
    amountUnit: "g",
    defaultVolMl: 500,
    doseMin: 1,
    doseMax: 4,
    doseStep: 0.5,
    defaultDose: 2,
    rangeText: "Loading: 4–6 g over 20m | Maint: 1–2 g/hr",
    dilutionNote: {
      ar: "التحضير: 20 g في 500 mL (= 40 mg/mL = 0.04 g/mL). راقب المنعكسات الوترية (DTRs) والتنفس وإدرار البول.",
      en: "Prep: 20 g in 500 mL (0.04 g/mL). Monitor deep tendon reflexes, RR ≥ 12, and urine output ≥ 30 mL/hr.",
      de: "Standard: 20 g / 500 mL (0,04 g/mL). Reflexe (PSR), AF und Urinausscheidung überwachen."
    }
  },
  {
    key: "amiodarone",
    name: { ar: "أميودارون (Amiodarone Maintenance)", en: "Amiodarone Infusion", de: "Amiodaron Perfusor" },
    unit: "mg/min",
    weightBased: false,
    defaultMg: 900,
    defaultVolMl: 500,
    doseMin: 0.5,
    doseMax: 1.5,
    doseStep: 0.1,
    defaultDose: 1.0,
    rangeText: "1 mg/min × 6h, then 0.5 mg/min × 18h (after 150–300 mg load)",
    dilutionNote: {
      ar: "التحضير: 900 mg في 500 mL D5W (= 1.8 mg/mL) بعد جرعة تحميل 150 mg خلال 10 دقائق.",
      en: "Prep: 900 mg in 500 mL D5W (1.8 mg/mL) after 150 mg IV load over 10 min.",
      de: "Standard: 900 mg / 500 mL G5% (1,8 mg/mL) nach 150–300 mg Kurzinfusion."
    }
  }
];

export function calculateDripRate({ preset, weightKg, dose, drugAmount, volumeMl }) {
  const w = Number(weightKg) || 70;
  const d = Number(dose) || 0;
  const amt = Number(drugAmount) || 0;
  const vol = Number(volumeMl) || 0;
  if (d <= 0 || amt <= 0 || vol <= 0) return null;

  let mlPerHr = 0;
  let concLabel = "";
  let totalDosePerHrLabel = "";

  if (preset.unit === "mcg/kg/min") {
    // amt is in mg -> convert to mcg (amt * 1000)
    const concMcgPerMl = (amt * 1000) / vol;
    const mcgPerHr = d * w * 60;
    mlPerHr = mcgPerHr / concMcgPerMl;
    concLabel = `${Math.round(concMcgPerMl)} mcg/mL`;
    totalDosePerHrLabel = `${(d * w).toFixed(1)} mcg/min (${(mcgPerHr / 1000).toFixed(2)} mg/hr)`;
  } else if (preset.unit === "mcg/min") {
    const concMcgPerMl = (amt * 1000) / vol;
    const mcgPerHr = d * 60;
    mlPerHr = mcgPerHr / concMcgPerMl;
    concLabel = `${Math.round(concMcgPerMl)} mcg/mL`;
    totalDosePerHrLabel = `${d} mcg/min (${(mcgPerHr / 1000).toFixed(2)} mg/hr)`;
  } else if (preset.unit === "U/kg/hr") {
    const concUPerMl = amt / vol;
    const uPerHr = d * w;
    mlPerHr = uPerHr / concUPerMl;
    concLabel = `${concUPerMl.toFixed(1)} U/mL`;
    totalDosePerHrLabel = `${uPerHr.toFixed(1)} Units/hr`;
  } else if (preset.unit === "g/hr") {
    const concGPerMl = amt / vol;
    mlPerHr = d / concGPerMl;
    concLabel = `${(concGPerMl * 1000).toFixed(0)} mg/mL`;
    totalDosePerHrLabel = `${d} g/hr`;
  } else if (preset.unit === "mg/min") {
    const concMgPerMl = amt / vol;
    const mgPerHr = d * 60;
    mlPerHr = mgPerHr / concMgPerMl;
    concLabel = `${concMgPerMl.toFixed(2)} mg/mL`;
    totalDosePerHrLabel = `${d} mg/min (${mgPerHr.toFixed(0)} mg/hr)`;
  }

  return {
    mlPerHr: Math.round(mlPerHr * 10) / 10,
    concLabel,
    totalDosePerHrLabel
  };
}
