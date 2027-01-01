// Realistic Hospital Handover Engine + CSV Export + Hospital-Grade A4 Print/PDF Shift Sheet
import { DISPOSITIONS, CONSULT_TEAMS, STATUS_META } from "./i18n.js";
import { getLatestVitals, computeShiftAnalytics } from "./scoring.js";
import { getAbnormalLabsFromPatient, formatLabFlagArrow } from "./labs.js";
import { formatGoldenSummaryForHandover } from "./golden-time.js";

function formatAbnormalLabsLine(p) {
  const abn = getAbnormalLabsFromPatient(p);
  if (!abn.length) return "";
  return abn.slice(0, 8).map((it) => `${it.name} ${it.value}${it.unit ? " " + it.unit : ""} (${formatLabFlagArrow(it.status)})`).join(", ");
}

export function getVitalsTrendPhrase(p, outLang) {
  const hist = p.vitalsHistory || [];
  if (!hist.length) {
    if (outLang === "de") return "Noch keine Vitalparameter dokumentiert";
    return outLang === "en" ? "No vitals documented yet" : "لم تُسجل علامات حيوية بعد";
  }
  const lv = getLatestVitals(p);
  const hemo = [
    lv.map ? `MAP ${lv.map}` : "",
    lv.shockIndex ? `SI ${lv.shockIndex.toFixed(2)}` : ""
  ].filter(Boolean).join(", ");

  const latestStr = `BP ${lv.sbp || "-"}/${lv.dbp || "-"}, HR ${lv.hr || "-"}, RR ${lv.rr || "-"}, SpO2 ${lv.spo2 || "-"}%${lv.o2 === "yes" ? " (O2)" : " (RL/RA)"}, Temp ${lv.temp || "-"}°C, AVPU: ${lv.avpu || "A"}${lv.rbs ? ", BZ/RBS " + lv.rbs : ""} [NEWS2: ${lv.news2}, qSOFA: ${lv.qsofa}${hemo ? ", " + hemo : ""}]`;

  if (hist.length === 1) return latestStr;
  const first = hist[0];
  const delta = (lv.news2 || 0) - (first.news2 || 0);
  if (outLang === "de") {
    const trendWord = delta < 0 ? `gebessert (NEWS2 ${first.news2} → ${lv.news2})` : (delta > 0 ? `verschlechtert (NEWS2 ${first.news2} → ${lv.news2})` : `unverändert (NEWS2 ${lv.news2})`);
    return `Initial RR ${first.sbp || "-"}/${first.dbp || "-"}, HF ${first.hr || "-"}, SpO2 ${first.spo2 || "-"}% → Aktuell ${latestStr} — Verlauf: ${trendWord}`;
  }
  if (outLang === "en") {
    const trendWord = delta < 0 ? `improved (NEWS2 ${first.news2} → ${lv.news2})` : (delta > 0 ? `deteriorated (NEWS2 ${first.news2} → ${lv.news2})` : `unchanged (NEWS2 ${lv.news2})`);
    return `Initially BP ${first.sbp || "-"}/${first.dbp || "-"} HR ${first.hr || "-"} SpO2 ${first.spo2 || "-"}% → Now ${latestStr} — Trend: ${trendWord}`;
  }
  const trendWord = delta < 0 ? `متحسن (NEWS2 نزل من ${first.news2} إلى ${lv.news2})` : (delta > 0 ? `متدهور (NEWS2 ارتفع من ${first.news2} إلى ${lv.news2})` : `مستقر على نفس الـ NEWS2 (${lv.news2})`);
  return `جاءنا أولاً بـ BP ${first.sbp || "-"}/${first.dbp || "-"} وHR ${first.hr || "-"} وSpO2 ${first.spo2 || "-"}%، وآخر قراءة الآن: ${latestStr} — الاتجاه: ${trendWord}`;
}

export function buildPatientHandover(p, mode, outLang, getGuideLabelByLang) {
  const compEn = getGuideLabelByLang(p, "en");
  const compAr = getGuideLabelByLang(p, "ar");
  const compDe = getGuideLabelByLang(p, "de");
  const dispObj = DISPOSITIONS.find((d) => d.key === p.disposition) || DISPOSITIONS[0];
  const teamObj = CONSULT_TEAMS.find((c) => c.key === p.consultTeam) || CONSULT_TEAMS[0];
  const doneTasks = (p.tasks || []).filter((tk) => tk.done).map((tk) => tk.text);
  const pendingTasks = (p.tasks || []).filter((tk) => !tk.done).map((tk) => tk.text);
  const findings = p.checkedItems || [];
  const abnLabsStr = formatAbnormalLabsLine(p);
  const goldenStr = formatGoldenSummaryForHandover(p, outLang);
  const trend = getVitalsTrendPhrase(p, outLang);
  const sevEn = { red: "WATCHER / CRITICAL (Red)", yellow: "URGENT (Yellow)", green: "IMPROVING (Green)", gray: "STABLE (Gray)" }[p.status] || p.status;
  const sevDe = { red: "KRITISCH / WATCHER (Rot)", yellow: "DRINGEND (Gelb)", green: "GEBESSERT (Grün)", gray: "STABIL / WARTEND (Grau)" }[p.status] || p.status;
  const sevAr = { red: "حالة حرجة / Watcher (أحمر)", yellow: "أولوية متوسطة (أصفر)", green: "متحسنة (أخضر)", gray: "مستقرة/منتظرة (رمادي)" }[p.status] || p.status;

  if (mode === "verbal") {
    if (outLang === "de") {
      const lines = [];
      lines.push(`„${p.bed} — ${p.age || "?"}J. ${p.sex}, ${sevDe}. Vorstellung wegen ${compDe}${p.workingDx ? " (Verdachtsdiagnose: " + p.workingDx + ")" : ""}.“`);
      if (p.notes) lines.push(`• Anamnese / Kontext: ${p.notes}`);
      lines.push(`• Vitalparameter & Verlauf: ${trend}.`);
      if (goldenStr) lines.push(`• Qualitätszeiten (KPIs): ${goldenStr}.`);
      if (abnLabsStr) lines.push(`• Pathologische Laborwerte: ${abnLabsStr}.`);
      if (findings.length) lines.push(`• Wichtige Befunde / Red Flags: ${findings.slice(0, 4).join("; ")}.`);
      if (p.givenMeds || doneTasks.length) {
        lines.push(`• Bisherige Therapie / Erledigt: ${[p.givenMeds, ...doneTasks].filter(Boolean).join(" | ")}.`);
      }
      lines.push(`• Noch offen für die nächste Schicht: ${pendingTasks.length ? pendingTasks.join(" | ") : "Keine offenen Aufgaben — Verlauf & Disposition prüfen"}.`);
      lines.push(`• Plan / Disposition: ${dispObj.de}${p.consultTeam && p.consultTeam !== "none" ? " (Fachabteilung: " + teamObj.de + ")" : ""}.`);
      if (p.contingency) lines.push(`• Notfallplan (Wenn-Dann): ${p.contingency}.`);
      return lines.join("\n");
    }
    if (outLang === "en") {
      const lines = [];
      lines.push(`"${p.bed} — ${p.age || "?"}yo ${p.sex}, ${sevEn}. Presented with ${compEn}${p.workingDx ? " (working Dx: " + p.workingDx + ")" : ""}."`);
      if (p.notes) lines.push(`• Context/PMH: ${p.notes}`);
      lines.push(`• Vitals & Course: ${trend}.`);
      if (goldenStr) lines.push(`• Golden Time KPIs: ${goldenStr}.`);
      if (abnLabsStr) lines.push(`• Key Abnormal Labs: ${abnLabsStr}.`);
      if (findings.length) lines.push(`• Key Positives / Flags: ${findings.slice(0, 4).join("; ")}.`);
      if (p.givenMeds || doneTasks.length) {
        lines.push(`• Already done / Given: ${[p.givenMeds, ...doneTasks].filter(Boolean).join(" | ")}.`);
      }
      lines.push(`• Still pending for you: ${pendingTasks.length ? pendingTasks.join(" | ") : "Nothing pending — review for disposition"}.`);
      lines.push(`• Plan / Dispo: ${dispObj.en}${p.consultTeam && p.consultTeam !== "none" ? " (Team: " + teamObj.en + ")" : ""}.`);
      if (p.contingency) lines.push(`• Watch out / If-Then: ${p.contingency}.`);
      return lines.join("\n");
    }
    const lines = [];
    lines.push(`«يعطيك العافية دكتور، في ${p.bed} عندنا مريض ${p.sex === "F" ? "أنثى" : "ذكر"} عمره ${p.age || "?"} سنة، تصنيفه ${sevAr}، جاي بـ ${compAr}${p.workingDx ? " — والتشخيص المبدئي (" + p.workingDx + ")" : ""}.»`);
    if (p.notes) lines.push(`• الخلفية والملاحظات: ${p.notes}`);
    lines.push(`• تطور العلامات الحيوية: ${trend}.`);
    if (goldenStr) lines.push(`• مؤقتات الجودة (Golden Time): ${goldenStr}.`);
    if (abnLabsStr) lines.push(`• أبرز التحاليل غير الطبيعية: ${abnLabsStr}.`);
    if (findings.length) lines.push(`• أبرز العلامات الإيجابية / Red Flags: ${findings.slice(0, 4).join("، ")}.`);
    if (p.givenMeds || doneTasks.length) {
      lines.push(`• اللي أخذَه وسويناه له: ${[p.givenMeds, ...doneTasks].filter(Boolean).join(" • ")}.`);
    }
    lines.push(`• المطلوب تتابعه بالشفت: ${pendingTasks.length ? pendingTasks.join(" • ") : "ما فيه طلبات معلقة — راجع العلامات والـ Disposition"}.`);
    lines.push(`• خطة التصرف (Disposition): ${dispObj.ar}${p.consultTeam && p.consultTeam !== "none" ? " — التخصص: " + teamObj.ar : ""}.`);
    if (p.contingency) lines.push(`• انتبه لو صار طارئ (Contingency): ${p.contingency}.`);
    return lines.join("\n");
  }

  if (mode === "consult") {
    const specEn = p.consultTeam && p.consultTeam !== "none" ? teamObj.en : "On-Call Specialist";
    const specDe = p.consultTeam && p.consultTeam !== "none" ? teamObj.de : "Diensthabender Facharzt";
    const specAr = p.consultTeam && p.consultTeam !== "none" ? teamObj.ar : "الطبيب المناوب";
    if (outLang === "de") {
      return `=== KONSILANFRAGE / FACHARZTÜBERGABE (${specDe}) ===
„Hallo Kollege/Kollegin, hier ist die ZNA bezüglich eines Patienten in ${p.bed} (${dispObj.de}).“
• Patient: ${p.age || "?"}J. ${p.sex} | Dringlichkeit: ${sevDe}
• Leitsymptom / Verdachtsdiagnose: ${compDe}${p.workingDx ? " → " + p.workingDx : ""}
• Vorerkrankungen / Kontext: ${p.notes || "Keine relevanten Vorerkrankungen dokumentiert."}
• Vitalparameter & Verlauf: ${trend}${goldenStr ? "\n• Qualitätszeiten: " + goldenStr : ""}${abnLabsStr ? "\n• Pathologisches Labor: " + abnLabsStr : ""}
• Wichtige Befunde: ${findings.length ? findings.join("; ") : "Keine spezifischen Red Flags markiert."}
• Bisherige ZNA-Therapie: ${[p.givenMeds, ...doneTasks].filter(Boolean).join("; ") || "Initiale Stabilisierung läuft."}
• Ausstehende Befunde: ${pendingTasks.length ? pendingTasks.join("; ") : "Keine."}
• Fragestellung / Bitte: Bitte um fachärztliche Beurteilung (${specDe}) für ${dispObj.de}.${p.contingency ? "\n• Notfallplan: " + p.contingency : ""}`;
    }
    if (outLang === "en") {
      return `=== SPECIALIST REFERRAL / CONSULT CALL (${specEn}) ===
"Hi Dr., this is ER calling to refer a patient in ${p.bed} for ${dispObj.en}."
• Patient: ${p.age || "?"}yo ${p.sex} | Acuity: ${sevEn}
• Chief Complaint / Working Dx: ${compEn}${p.workingDx ? " → " + p.workingDx : ""}
• Background: ${p.notes || "No major PMH documented."}
• Vitals & Trend: ${trend}${goldenStr ? "\n• Golden Time KPIs: " + goldenStr : ""}${abnLabsStr ? "\n• Abnormal Labs: " + abnLabsStr : ""}
• Key Findings: ${findings.length ? findings.join("; ") : "No specific red flags ticked."}
• ER Management Given: ${[p.givenMeds, ...doneTasks].filter(Boolean).join("; ") || "Initial stabilization underway."}
• Pending Results: ${pendingTasks.length ? pendingTasks.join("; ") : "None."}
• Specific Question / Ask: Requesting ${specEn} evaluation for ${dispObj.en}.${p.contingency ? "\n• Contingency: " + p.contingency : ""}`;
    }
    return `=== نص اتصال طلب استشارة تخصصية (${specAr}) ===
«السلام عليكم دكتور، معك طبيب الطوارئ، عندي حالة في ${p.bed} أحتاج تقييم ${specAr} لها (${dispObj.ar}).»
• المريض: ${p.sex}/${p.age || "?"} | الخطورة: ${sevAr}
• الشكوى والتشخيص المبدئي: ${compAr}${p.workingDx ? " — Working Dx: " + p.workingDx : ""}
• الخلفية المرضية: ${p.notes || "لا توجد أمراض مزمنة مسجلة."}
• العلامات الحيوية: ${trend}${goldenStr ? "\n• مؤقتات الجودة: " + goldenStr : ""}${abnLabsStr ? "\n• التحاليل غير الطبيعية: " + abnLabsStr : ""}
• أبرز ما وجدناه بالفحص: ${findings.length ? findings.join(" | ") : "لا توجد علامات محددة مؤشّر عليها."}
• ما أُعطي بالطوارئ: ${[p.givenMeds, ...doneTasks].filter(Boolean).join(" | ") || "قيد التقييم الأولي."}
• الفحوصات المعلقة: ${pendingTasks.length ? pendingTasks.join(" | ") : "لا يوجد."}
• المطلوب منكم: تقييم ${specAr} للخطة القادمة (${dispObj.ar}).${p.contingency ? "\n• تنبيه متابعة: " + p.contingency : ""}`;
  }

  // Structured I-PASS / SBAR
  if (outLang === "de") {
    return `=== I-PASS / SBAR KLINISCHE ÜBERGABE ===
[I] Schweregrad (Severity): ${sevDe} | Bett: ${p.bed} (${p.sex}/${p.age || "?"})
[P] Patientenzusammenfassung:
    • Leitsymptom / Verdachtsdiagnose: ${compDe}${p.workingDx ? " — " + p.workingDx : ""}
    • Anamnese / Kontext: ${p.notes || "Keine Angaben"}
    • Vitalparameter & Verlauf: ${trend}${goldenStr ? "\n    • Qualitätszeiten: " + goldenStr : ""}${abnLabsStr ? "\n    • Pathologisches Labor: " + abnLabsStr : ""}
    • Relevante Befunde: ${findings.length ? findings.join("; ") : "Keine markiert"}
    • Durchgeführte Maßnahmen: ${[p.givenMeds, ...doneTasks].filter(Boolean).join("; ") || "Noch keine"}
[A] Offene Aufgaben (Action List):
${pendingTasks.length ? pendingTasks.map((x) => "    - [ ] " + x).join("\n") : "    - Keine offenen Aufgaben"}
[S] Situationsbewusstsein & Notfallplan:
    • Wenn-Dann-Plan: ${p.contingency || "Vitalparameter überwachen & fristgerecht re-evaluieren."}
[S] Disposition & Zusammenfassung:
    • Plan: ${dispObj.de}${p.consultTeam && p.consultTeam !== "none" ? " | Konsil: " + teamObj.de : ""}`;
  }
  if (outLang === "en") {
    return `=== I-PASS / SBAR CLINICAL HANDOVER ===
[I] Illness Severity: ${sevEn} | Bed: ${p.bed} (${p.sex}/${p.age || "?"})
[P] Patient Summary:
    • Complaint / Working Dx: ${compEn}${p.workingDx ? " — " + p.workingDx : ""}
    • PMH / Context: ${p.notes || "None documented"}
    • Vitals & Trend: ${trend}${goldenStr ? "\n    • Golden Time KPIs: " + goldenStr : ""}${abnLabsStr ? "\n    • Abnormal Labs: " + abnLabsStr : ""}
    • Positive Findings: ${findings.length ? findings.join("; ") : "None checked"}
    • Interventions Done: ${[p.givenMeds, ...doneTasks].filter(Boolean).join("; ") || "None yet"}
[A] Action List (Pending):
${pendingTasks.length ? pendingTasks.map((x) => "    - [ ] " + x).join("\n") : "    - No pending tasks"}
[S] Situation Awareness & Contingency:
    • Watch out / If-Then: ${p.contingency || "Monitor vitals & reassess per triage interval."}
[S] Disposition & Synthesis:
    • Plan: ${dispObj.en}${p.consultTeam && p.consultTeam !== "none" ? " | Consult: " + teamObj.en : ""}`;
  }
  return `=== تسليم إكلينيكي منظم (I-PASS / SBAR) ===
[I] شدة الحالة (Severity): ${sevAr} | السرير: ${p.bed} (${p.sex}/${p.age || "?"})
[P] ملخص المريض (Summary):
    • الشكوى / التشخيص المبدئي: ${compAr}${p.workingDx ? " — " + p.workingDx : ""}
    • التاريخ المرضي والملاحظات: ${p.notes || "لا توجد ملاحظات إضافية"}
    • العلامات الحيوية وتطورها: ${trend}${goldenStr ? "\n    • مؤقتات الجودة: " + goldenStr : ""}${abnLabsStr ? "\n    • التحاليل غير الطبيعية: " + abnLabsStr : ""}
    • العلامات الإيجابية المؤشّر عليها: ${findings.length ? findings.join(" | ") : "لم يُؤشّر على علامات محددة"}
    • التدخلات والأدوية المُعطاة: ${[p.givenMeds, ...doneTasks].filter(Boolean).join(" | ") || "لا يوجد"}
[A] قائمة المهام المعلقة (Action List):
${pendingTasks.length ? pendingTasks.map((x) => "    - [ ] " + x).join("\n") : "    - لا توجد مهام معلقة"}
[S] الوعي بالموقف وخطة الطوارئ (Contingency):
    • إذا حدث طارئ: ${p.contingency || "متابعة العلامات الحيوية وإعادة التقييم بالموعد."}
[S] مسار الحالة والقرار (Disposition):
    • الخطة: ${dispObj.ar}${p.consultTeam && p.consultTeam !== "none" ? " | التخصص: " + teamObj.ar : ""}`;
}

export function buildShiftReport(patientsList, mode, outLang, getGuideLabelByLang, customTitle = "") {
  const sorted = [...(patientsList || [])].sort((a, b) => (STATUS_META[a.status]?.order || 9) - (STATUS_META[b.status]?.order || 9));
  const counts = { red: 0, yellow: 0, green: 0, gray: 0 };
  sorted.forEach((p) => { if (counts[p.status] !== undefined) counts[p.status]++; });
  const locale = outLang === "de" ? "de-DE" : (outLang === "en" ? "en-US" : "ar-SA");
  const nowStr = new Date().toLocaleString(locale);
  const titleSuffix = customTitle ? ` — ${customTitle}` : "";

  let header = "";
  if (outLang === "de") {
    header = `🏥 ZNA SCHICHTÜBERGABE${titleSuffix} — ${nowStr}\n` +
      `Abteilungsübersicht: ${sorted.length} Patienten (🔴 ${counts.red} Kritisch | 🟡 ${counts.yellow} Dringend | 🟢 ${counts.green} Gebessert | ⚪ ${counts.gray} Stabil)\n` +
      `Hinweis: Sortiert nach höchster Dringlichkeit zuerst.\n${"═".repeat(48)}\n\n`;
  } else if (outLang === "en") {
    header = `🏥 ER SHIFT ENDORSEMENT${titleSuffix} — ${nowStr}\n` +
      `Department Snapshot: ${sorted.length} Patients (🔴 ${counts.red} Critical | 🟡 ${counts.yellow} Urgent | 🟢 ${counts.green} Improving | ⚪ ${counts.gray} Stable)\n` +
      `Note: Ordered from sickest/watchers first.\n${"═".repeat(48)}\n\n`;
  } else {
    header = `🏥 تسليم مناوبة قسم الطوارئ${titleSuffix} — ${nowStr}\n` +
      `نظرة سريعة على القسم: إجمالي ${sorted.length} مرضى (🔴 ${counts.red} حرج | 🟡 ${counts.yellow} متوسط | 🟢 ${counts.green} متحسن | ⚪ ${counts.gray} مستقر)\n` +
      `«نبدأ بالحالات الحرجة والـ Watchers أولاً...»\n${"═".repeat(48)}\n\n`;
  }

  const emptyMsg = outLang === "de" ? "Aktuell keine aktiven Patienten zur Übergabe." : (outLang === "en" ? "No active patients to hand over." : "لا توجد حالات نشطة للتسليم حالياً.");
  const body = sorted.length
    ? sorted.map((p, idx) => `#${idx + 1}\n${buildPatientHandover(p, mode, outLang, getGuideLabelByLang)}`).join("\n\n" + "─".repeat(42) + "\n\n")
    : emptyMsg;

  return header + body;
}

export function exportPatientsCsv(patientsList, getGuideLabelByLang, filenamePrefix = "er-flow-shift") {
  const headers = ["Bed", "Sex", "Age", "Status", "Complaint", "WorkingDx", "Disposition", "ConsultTeam", "BP", "MAP", "HR", "ShockIndex", "RR", "SpO2", "Temp", "AVPU", "NEWS2", "qSOFA", "GoldenTimeKPIs", "AbnormalLabs", "GivenMeds", "PendingTasks", "Notes"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

  const rows = (patientsList || []).map((p) => {
    const lv = getLatestVitals(p) || {};
    const pending = (p.tasks || []).filter((tk) => !tk.done).map((tk) => tk.text).join("; ");
    return [
      p.bed, p.sex, p.age || "", p.status, getGuideLabelByLang(p, "en"), p.workingDx || "",
      p.disposition || "", p.consultTeam || "",
      lv.sbp ? `${lv.sbp}/${lv.dbp || ""}` : "", lv.map ?? "", lv.hr || "",
      lv.shockIndex !== null && lv.shockIndex !== undefined ? lv.shockIndex.toFixed(2) : "",
      lv.rr || "", lv.spo2 ? `${lv.spo2}%` : "", lv.temp || "", lv.avpu || "",
      lv.news2 ?? "", lv.qsofa ?? "", formatGoldenSummaryForHandover(p, "en"), formatAbnormalLabsLine(p), p.givenMeds || "", pending, p.notes || ""
    ].map(esc).join(",");
  });

  const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

function escHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

// Hospital-Grade Formatted A4 Shift Print Sheet (Patients table + action checklists + sign-off)
export function printFormattedShiftSheet(patientsList, getGuideLabelByLang, lang = "ar", customTitle = "") {
  const sorted = [...(patientsList || [])].sort((a, b) => (STATUS_META[a.status]?.order || 9) - (STATUS_META[b.status]?.order || 9));
  const stats = computeShiftAnalytics(sorted);
  const isAr = lang === "ar";
  const isDe = lang === "de";
  const dir = isAr ? "rtl" : "ltr";
  const locale = isDe ? "de-DE" : (isAr ? "ar-SA" : "en-US");
  const nowStr = new Date().toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const title = customTitle || (isDe ? "ZNA Schichtübergabeblatt" : (isAr ? "ورقة تسليم مناوبة قسم الطوارئ" : "Emergency Department Shift Handover Sheet"));
  const pick = (ar, en, de) => (isDe ? de : (isAr ? ar : en));
  const objLang = isDe ? "de" : (isAr ? "ar" : "en");

  const statusColor = { red: "#dc2626", yellow: "#d97706", green: "#059669", gray: "#64748b" };
  const statusLabel = isDe
    ? { red: "KRITISCH", yellow: "DRINGEND", green: "GEBESSERT", gray: "STABIL" }
    : (isAr
      ? { red: "حرج (أحمر)", yellow: "متوسط (أصفر)", green: "متحسن (أخضر)", gray: "مستقر (رمادي)" }
      : { red: "CRITICAL", yellow: "URGENT", green: "IMPROVING", gray: "STABLE" });

  const cardsHtml = sorted.map((p, idx) => {
    const lv = getLatestVitals(p);
    const dispObj = DISPOSITIONS.find((d) => d.key === p.disposition) || DISPOSITIONS[0];
    const teamObj = CONSULT_TEAMS.find((c) => c.key === p.consultTeam) || CONSULT_TEAMS[0];
    const pending = (p.tasks || []).filter((tk) => !tk.done);
    const done = (p.tasks || []).filter((tk) => tk.done);
    const abnLabsStr = formatAbnormalLabsLine(p);
    const goldenStr = formatGoldenSummaryForHandover(p, objLang);
    const comp = getGuideLabelByLang(p, objLang);
    const col = statusColor[p.status] || "#64748b";

    return `
      <div class="pt-card" style="border-${isAr ? "right" : "left"}: 6px solid ${col};">
        <div class="pt-head">
          <div>
            <span class="pt-num">#${idx + 1}</span>
            <strong class="pt-bed">${escHtml(p.bed)}</strong>
            <span class="pt-demo">(${escHtml(p.sex)}/${escHtml(String(p.age || "?"))})</span>
            <span class="pt-badge" style="background:${col};">${statusLabel[p.status] || p.status}</span>
          </div>
          <div class="pt-dispo">
            ${escHtml(dispObj[objLang] || dispObj.en)}${p.consultTeam && p.consultTeam !== "none" ? ` • <b>${escHtml(teamObj[objLang] || teamObj.en)}</b>` : ""}
          </div>
        </div>

        <div class="pt-complaint">
          <b>${pick("الشكوى:", "Complaint:", "Leitsymptom:")}</b> ${escHtml(comp)}
          ${p.workingDx ? ` &nbsp;|&nbsp; <b>${pick("Working Dx:", "Working Dx:", "Verdachtsdiagnose:")}</b> <span style="color:#5b21b6;">${escHtml(p.workingDx)}</span>` : ""}
        </div>

        ${lv ? `
        <div class="pt-vitals" dir="ltr">
          <span><b>BP:</b> ${lv.sbp || "-"}/${lv.dbp || "-"}${lv.map != null ? ` (MAP ${lv.map})` : ""}</span>
          <span><b>HR:</b> ${lv.hr || "-"}${lv.shockIndex != null ? ` (SI ${lv.shockIndex.toFixed(2)})` : ""}</span>
          <span><b>RR:</b> ${lv.rr || "-"}</span>
          <span><b>SpO2:</b> ${lv.spo2 || "-"}%${lv.o2 === "yes" ? " O2" : " RA"}</span>
          <span><b>Temp:</b> ${lv.temp || "-"}°C</span>
          <span><b>AVPU:</b> ${lv.avpu || "A"}</span>
          <span><b>NEWS2:</b> ${lv.news2}</span>
          <span><b>qSOFA:</b> ${lv.qsofa}</span>
        </div>` : `<div class="pt-muted">${pick("لا توجد علامات حيوية مسجلة", "No vitals documented", "Keine Vitalwerte dokumentiert")}</div>`}

        ${goldenStr ? `<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:4px 8px;margin-bottom:6px;font-size:11px;color:#1e40af;"><b>⏱️ ${pick("مؤقتات الجودة (Golden Time):", "Golden Time KPIs:", "Qualitätszeiten:")}</b> ${escHtml(goldenStr)}</div>` : ""}
        ${abnLabsStr ? `<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:4px 8px;margin-bottom:6px;font-size:11px;color:#991b1b;"><b>🧪 ${pick("التحاليل غير الطبيعية:", "Abnormal Labs:", "Pathologische Laborwerte:")}</b> <span dir="ltr">${escHtml(abnLabsStr)}</span></div>` : ""}

        <div class="pt-grid">
          <div>
            ${p.notes ? `<div><b>${pick("الخلفية والملاحظات:", "PMH / Notes:", "Anamnese / Notizen:")}</b> ${escHtml(p.notes)}</div>` : ""}
            ${p.givenMeds ? `<div><b>${pick("الأدوية والتدخلات:", "Meds / Interventions:", "Medikation / Therapie:")}</b> ${escHtml(p.givenMeds)}</div>` : ""}
            ${p.contingency ? `<div class="pt-cont"><b>⚠️ ${pick("خطة الطوارئ (If-Then):", "Contingency:", "Notfallplan (Wenn-Dann):")}</b> ${escHtml(p.contingency)}</div>` : ""}
          </div>
          <div>
            <b>${pick("المهام المعلقة (Action List):", "Pending Action List:", "Offene Aufgaben:")}</b>
            ${pending.length
              ? `<ul class="pt-tasks">${pending.map((tk) => `<li>☐ ${escHtml(tk.text)}</li>`).join("")}</ul>`
              : `<div class="pt-muted">${pick("لا توجد مهام معلقة", "None pending", "Keine offenen Aufgaben")}</div>`}
            ${done.length ? `<div class="pt-muted" style="margin-top:4px;">✔ ${pick("مكتمل:", "Done:", "Erledigt:")} ${done.map((tk) => escHtml(tk.text)).join(" • ")}</div>` : ""}
          </div>
        </div>
      </div>`;
  }).join("");

  const win = window.open("", "_blank", "width=980,height=780");
  if (!win) { window.print(); return; }

  win.document.write(`<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(title)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Arial, sans-serif; color: #0f172a; background: #fff; font-size: 12px; line-height: 1.5; padding: 14px; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; gap: 12px; }
    .hdr h1 { font-size: 18px; font-weight: 900; }
    .hdr small { color: #475569; font-size: 11px; display: block; margin-top: 2px; }
    .kpis { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-bottom: 14px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px 8px; text-align: center; background: #f8fafc; }
    .kpi b { font-size: 16px; display: block; }
    .kpi span { font-size: 10px; color: #475569; }
    .pt-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 11px; margin-bottom: 10px; page-break-inside: avoid; }
    .pt-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 5px; }
    .pt-num { color: #64748b; font-weight: 800; margin-inline-end: 4px; }
    .pt-bed { font-size: 14px; }
    .pt-demo { color: #475569; font-weight: 700; margin-inline: 4px; }
    .pt-badge { color: #fff; padding: 1px 7px; border-radius: 999px; font-size: 10px; font-weight: 800; }
    .pt-dispo { font-size: 11px; color: #334155; }
    .pt-complaint { margin-bottom: 6px; font-size: 12px; }
    .pt-vitals { display: flex; flex-wrap: wrap; gap: 10px; background: #f1f5f9; border-radius: 6px; padding: 5px 8px; margin-bottom: 7px; font-size: 11px; }
    .pt-grid { display: grid; grid-template-columns: 1.3fr 1fr; gap: 10px; font-size: 11.5px; }
    .pt-tasks { list-style: none; margin-top: 3px; }
    .pt-tasks li { margin-bottom: 2px; }
    .pt-cont { margin-top: 4px; padding: 4px 7px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 5px; color: #991b1b; }
    .pt-muted { color: #64748b; font-size: 11px; }
    .sign-row { margin-top: 18px; padding-top: 12px; border-top: 1.5px dashed #94a3b8; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; font-size: 11px; color: #334155; page-break-inside: avoid; }
    .sign-line { border-bottom: 1px solid #475569; height: 22px; margin-top: 4px; }
    .no-print { display: flex; gap: 8px; justify-content: flex-end; margin-bottom: 10px; }
    .no-print button { padding: 7px 14px; border-radius: 8px; border: 1px solid #cbd5e1; background: #2563eb; color: #fff; font-weight: 700; cursor: pointer; }
    @media print { .no-print { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()">🖨️ ${isAr ? "طباعة / حفظ PDF" : "Print / Save PDF"}</button>
  </div>
  <div class="hdr">
    <div style="display:flex;align-items:center;gap:10px;">
      <img src="./assets/logo-mark.png" alt="ER-Flow Triage" style="width:42px;height:42px;object-fit:contain;border-radius:8px;border:1px solid #cbd5e1;padding:2px;background:#fff;" />
      <div>
        <h1>${escHtml(title)}</h1>
        <small>ER-Flow Triage • ${pick("وثيقة تسليم إكلينيكي بدون بيانات تعريفية شخصية (Zero-PHI)", "De-identified Clinical Handover Sheet (Zero-PHI)", "Anonymisiertes klinisches Übergabeblatt (Zero-PHI)")}</small>
      </div>
    </div>
    <div style="text-align:${isAr ? "left" : "right"};font-size:11.5px;">
      <b>${nowStr}</b><br/>
      <span>${pick("إجمالي الحالات:", "Total Cases:", "Gesamtzahl:")} ${sorted.length}</span>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><b>${stats.counts.all}</b><span>${pick("الإجمالي", "Total", "Gesamt")}</span></div>
    <div class="kpi"><b style="color:#dc2626;">${stats.counts.red}</b><span>${pick("حرج", "Critical", "Kritisch")}</span></div>
    <div class="kpi"><b style="color:#d97706;">${stats.counts.yellow}</b><span>${pick("متوسط", "Urgent", "Dringend")}</span></div>
    <div class="kpi"><b style="color:#059669;">${stats.counts.green}</b><span>${pick("متحسن", "Improving", "Gebessert")}</span></div>
    <div class="kpi"><b>${stats.avgNews2}</b><span>Mean NEWS2</span></div>
    <div class="kpi"><b>${stats.pendingTasks}</b><span>${pick("مهام معلقة", "Pending Tasks", "Offene Aufg.")}</span></div>
  </div>

  ${cardsHtml || `<div style="text-align:center;padding:30px;color:#64748b;">${pick("لا توجد حالات للطباعة", "No patients to print", "Keine Patienten zum Drucken")}</div>`}

  <div class="sign-row">
    <div>${pick("الطبيب المُسلِّم (Outgoing MD):", "Outgoing Clinician:", "Übergebender Arzt:")}<div class="sign-line"></div></div>
    <div>${pick("الطبيب المُستلِم (Incoming MD):", "Incoming Clinician:", "Übernehmender Arzt:")}<div class="sign-line"></div></div>
    <div>${pick("وقت التسليم (Handover Time):", "Handover Time:", "Übergabezeit:")}<div class="sign-line"></div></div>
  </div>
</body>
</html>`);
  win.document.close();
}

export function printClinicalReport(title, bodyText, dir = "rtl") {
  const win = window.open("", "_blank", "width=900,height=720");
  if (!win) { window.print(); return; }
  const safe = escHtml(bodyText);
  win.document.write(`<!DOCTYPE html>
<html dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(title)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Arial, sans-serif; padding: 24px; color: #0f172a; line-height: 1.7; }
    h1 { font-size: 18px; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 16px; display: flex; align-items: center; gap: 10px; }
    pre { white-space: pre-wrap; font-family: inherit; font-size: 13px; }
    .meta { font-size: 11px; color: #64748b; margin-top: 24px; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <h1><img src="./assets/logo-mark.png" alt="ER-Flow Triage" style="width:28px;height:28px;object-fit:contain;" /> ${escHtml(title)}</h1>
  <pre>${safe}</pre>
  <div class="meta">ER-Flow Triage • De-identified Clinical Handover Report (Zero-PHI)</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
