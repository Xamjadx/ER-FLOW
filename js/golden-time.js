// Golden Time Quality KPIs (CBAHI / MOH / International ER Benchmarks)
// Tracks Door-to-ECG (<=10m), Door-to-CT (<=20m), Door-to-Antibiotic (<=60m), etc.

export const GOLDEN_MILESTONES = {
  ecg_10: {
    key: "ecg_10",
    targetMin: 10,
    icon: "⚡",
    label: { ar: "Door-to-ECG (≤ 10 د)", en: "Door-to-ECG (≤ 10m)", de: "Door-to-EKG (≤ 10 Min)" },
    complaints: ["chest_pain", "arrhythmia", "syncope", "htn_emergency"]
  },
  ct_20: {
    key: "ct_20",
    targetMin: 20,
    icon: "🧠",
    label: { ar: "Door-to-CT Brain (≤ 20 د)", en: "Door-to-CT Brain (≤ 20m)", de: "Door-to-CT (≤ 20 Min)" },
    complaints: ["stroke", "headache", "ams_delirium", "seizure"]
  },
  tpa_45: {
    key: "tpa_45",
    targetMin: 45,
    icon: "💉",
    label: { ar: "قرار إذابة الجلطة (≤ 45 د)", en: "Thrombolysis Decision (≤ 45m)", de: "Lyse-Entscheidung (≤ 45 Min)" },
    complaints: ["stroke"]
  },
  abx_60: {
    key: "abx_60",
    targetMin: 60,
    icon: "🦠",
    label: { ar: "Door-to-Antibiotic (≤ 60 د)", en: "Door-to-Antibiotic (≤ 60m)", de: "Door-to-Antibiotikum (≤ 60 Min)" },
    complaints: ["fever_sepsis", "soft_tissue"]
  },
  lactate_30: {
    key: "lactate_30",
    targetMin: 30,
    icon: "🧪",
    label: { ar: "Lactate + مزارع الدم (≤ 30 د)", en: "Lactate & Blood Cultures (≤ 30m)", de: "Laktat & Blutkulturen (≤ 30 Min)" },
    complaints: ["fever_sepsis"]
  },
  epi_5: {
    key: "epi_5",
    targetMin: 5,
    icon: "🚨",
    label: { ar: "IM Epinephrine (≤ 5 د)", en: "IM Epinephrine (≤ 5m)", de: "i.m. Adrenalin (≤ 5 Min)" },
    complaints: ["anaphylaxis"]
  },
  dka_fluids_30: {
    key: "dka_fluids_30",
    targetMin: 30,
    icon: "💧",
    label: { ar: "VBG + أول لتر سوائل (≤ 30 د)", en: "VBG + 1st L Fluids (≤ 30m)", de: "BGA + 1. L NaCl (≤ 30 Min)" },
    complaints: ["dka_glycemic"]
  },
  efast_15: {
    key: "efast_15",
    targetMin: 15,
    icon: "🚑",
    label: { ar: "Primary Survey + eFAST (≤ 15 د)", en: "ABCDE + eFAST (≤ 15m)", de: "ABCDE + eFAST (≤ 15 Min)" },
    complaints: ["trauma"]
  },
  analgesia_30: {
    key: "analgesia_30",
    targetMin: 30,
    icon: "💊",
    label: { ar: "تسكين الألم الأولي (≤ 30 د)", en: "Initial Analgesia (≤ 30m)", de: "Erste Analgesie (≤ 30 Min)" },
    complaints: ["abd_pain", "renal_colic", "back_pain", "trauma"]
  }
};

export function getPatientGoldenMilestones(p) {
  const existingKeys = Object.keys(p?.goldenTimes || {});
  const matched = Object.values(GOLDEN_MILESTONES).filter(
    (m) => m.complaints.includes(p?.complaint) || existingKeys.includes(m.key)
  );
  // Always provide a universal quick fallback for critical red patients
  if (!matched.length && p?.status === "red") {
    return [GOLDEN_MILESTONES.ecg_10, GOLDEN_MILESTONES.lactate_30];
  }
  return matched;
}

export function evaluateMilestone(p, milestone) {
  const start = Number(p?.createdAt) || Date.now();
  const doneTs = p?.goldenTimes?.[milestone.key] || null;
  if (doneTs) {
    const achievedMin = Math.max(0, Math.round((doneTs - start) / 60000));
    const met = achievedMin <= milestone.targetMin;
    return { done: true, achievedMin, met, remainingMin: 0, elapsedMin: achievedMin };
  }
  const elapsedMin = Math.max(0, Math.round((Date.now() - start) / 60000));
  const remainingMin = milestone.targetMin - elapsedMin;
  return { done: false, achievedMin: null, met: remainingMin >= 0, remainingMin, elapsedMin };
}

export function formatGoldenSummaryForHandover(p, outLang = "en") {
  const list = getPatientGoldenMilestones(p);
  const doneEntries = [];
  for (const m of list) {
    const st = evaluateMilestone(p, m);
    if (st.done) {
      const lbl = m.label[outLang === "de" ? "de" : (outLang === "en" ? "en" : "ar")] || m.label.en;
      doneEntries.push(`${lbl.split("(")[0].trim()}: ${st.achievedMin}m (${st.met ? "✓" : "Delayed"})`);
    }
  }
  return doneEntries.join(", ");
}

export function renderGoldenCardChips(p, lang = "ar") {
  const list = getPatientGoldenMilestones(p);
  if (!list.length) return "";
  const active = list
    .map((m) => ({ m, st: evaluateMilestone(p, m) }))
    .filter(({ st }) => !st.done)
    .slice(0, 1);
  if (!active.length) return "";
  const { m, st } = active[0];
  const shortName = m.key === "ecg_10" ? "ECG"
    : m.key === "ct_20" ? "CT"
    : m.key === "abx_60" ? "Abx"
    : m.key === "epi_5" ? "Epi"
    : m.key === "efast_15" ? "eFAST"
    : m.key === "tpa_45" ? "tPA"
    : m.key === "lactate_30" ? "Lac"
    : m.key === "dka_fluids_30" ? "DKA IV"
    : "Pain";
  const cls = st.remainingMin < 0 ? "red" : (st.remainingMin <= 5 ? "yellow" : "blue");
  const minU = lang === "de" ? "m" : (lang === "ar" ? "د" : "m");
  const txt = st.remainingMin < 0
    ? `${m.icon} ${shortName} +${Math.abs(st.remainingMin)}${minU}`
    : `${m.icon} ${shortName} ${st.remainingMin}${minU}`;
  return `<span class="chip ${cls}" title="Golden Time KPI">${txt}</span>`;
}
