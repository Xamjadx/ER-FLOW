// 1-Tap Clinical ER Order Bundles + Timestamped Quick Meds Logger

export const ORDER_BUNDLES = [
  {
    key: "sepsis_1h",
    label: { ar: "🚨 حزمة الإنتان (Sepsis 1-Hr)", en: "🚨 Sepsis 1-Hr Bundle", de: "🚨 Sepsis 1-Std.-Bündel" },
    orders: [
      "VBG / Serum Lactate (repeat if > 2)",
      "2x Peripheral Blood Cultures prior to antibiotics",
      "Broad-spectrum IV Antibiotics STAT",
      "IV Crystalloid 30 mL/kg bolus (if hypotensive or Lactate ≥ 4)",
      "Strict Urine Output + MAP ≥ 65 monitoring (Vasopressors if refractory)"
    ]
  },
  {
    key: "acs_bundle",
    label: { ar: "❤️ حزمة ألم الصدر / ACS", en: "❤️ ACS / Chest Pain Bundle", de: "❤️ ACS / Brustschmerz-Bündel" },
    orders: [
      "12-Lead ECG STAT (repeat q15–30m if ongoing pain)",
      "Serial hs-Troponin (0h & 2h) + CBC/Renal/Lipids/Coag",
      "Aspirin 300mg PO chewed (if no contraindication)",
      "IV Access + Continuous Cardiac Monitor + CXR",
      "SL GTN / IV Analgesia PRN (hold GTN if RV infarct / SBP < 90)"
    ]
  },
  {
    key: "dka_bundle",
    label: { ar: "🧪 حزمة DKA (الحماض السكري)", en: "🧪 DKA Protocol Bundle", de: "🧪 DKA-Protokoll-Bündel" },
    orders: [
      "VBG + Serum Ketones + Electrolytes (K+) + Renal + Osmolality",
      "IV 0.9% NS 1L over 1st hour (then adjust by Corrected Na+)",
      "Check K+ BEFORE insulin: hold insulin if K+ < 3.3, replace K+ if < 5.2",
      "IV Regular Insulin infusion 0.1 U/kg/hr (after K+ confirmed)",
      "Hourly RBS + q2h VBG/K+ & Anion Gap closure monitoring"
    ]
  },
  {
    key: "stroke_code",
    label: { ar: "🧠 كود السكتة (Stroke Code)", en: "🧠 Stroke Code Bundle", de: "🧠 Stroke-Code-Bündel" },
    orders: [
      "STAT Fingerstick Glucose (RBS) + confirm Last Known Well (LKW)",
      "STAT Non-contrast CT Brain + CTA Head/Neck",
      "CBC + Coag (INR/PT/PTT) + Renal + ECG + 2x IV lines",
      "NPO + Swallow screen + Neurology Stroke Team activation"
    ]
  },
  {
    key: "anaphylaxis",
    label: { ar: "💉 حزمة الصدمة التحسسية", en: "💉 Anaphylaxis Bundle", de: "💉 Anaphylaxie-Bündel" },
    orders: [
      "IM Epinephrine 0.5mg (1:1,000) anterolateral thigh STAT (q5m PRN)",
      "High-flow O2 + Airway assessment + Supine/legs elevated",
      "IV Crystalloid Bolus 500–1000 mL",
      "Adjuncts: IV Hydrocortisone 200mg + Antihistamine + Neb Salbutamol if wheezing",
      "Observe 4–6h for biphasic reaction"
    ]
  },
  {
    key: "trauma_atls",
    label: { ar: "🚑 حزمة الإصابات (ATLS)", en: "🚑 Trauma ATLS Bundle", de: "🚑 Schockraum / ATLS-Bündel" },
    orders: [
      "Primary Survey ABCDE + C-Spine stabilization + 2x Large-bore IVs",
      "eFAST Bedside Ultrasound + Portable CXR / Pelvic X-ray",
      "Trauma Labs: CBC, Crossmatch/Type & Screen, Coag, VBG/Lactate",
      "IV Analgesia + Tetanus status check + Tranexamic Acid 1g IV if <3h hemorrhage"
    ]
  }
];

export const QUICK_MED_CHIPS = [
  "1L NS IV",
  "500mL LR IV",
  "IV Paracetamol 1g",
  "Ondansetron 4mg IV",
  "Aspirin 300mg PO",
  "SL GTN",
  "Ceftriaxone 2g IV",
  "Morphine 4mg IV",
  "Neb Salbutamol 5mg",
  "Hydrocortisone 200mg IV",
  "IM Diclofenac 75mg",
  "IV Pantoprazole 40mg"
];
