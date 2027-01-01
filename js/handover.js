// Realistic Hospital Handover Engine + CSV Export + Print/PDF Report
import { DISPOSITIONS, CONSULT_TEAMS, STATUS_META } from "./i18n.js";
import { getLatestVitals } from "./scoring.js";

export function getVitalsTrendPhrase(p, outLang) {
  const hist = p.vitalsHistory || [];
  if (!hist.length) return outLang === "en" ? "No vitals documented yet" : "لم تُسجل علامات حيوية بعد";
  const lv = getLatestVitals(p);
  const hemo = [
    lv.map ? `MAP ${lv.map}` : "",
    lv.shockIndex ? `SI ${lv.shockIndex.toFixed(2)}` : ""
  ].filter(Boolean).join(", ");

  const latestStr = `BP ${lv.sbp || "-"}/${lv.dbp || "-"}, HR ${lv.hr || "-"}, RR ${lv.rr || "-"}, SpO2 ${lv.spo2 || "-"}%${lv.o2 === "yes" ? " (on O2)" : " (RA)"}, Temp ${lv.temp || "-"}°C, AVPU: ${lv.avpu || "A"}${lv.rbs ? ", RBS " + lv.rbs : ""} [NEWS2: ${lv.news2}, qSOFA: ${lv.qsofa}${hemo ? ", " + hemo : ""}]`;

  if (hist.length === 1) return latestStr;
  const first = hist[0];
  const delta = (lv.news2 || 0) - (first.news2 || 0);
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
  const dispObj = DISPOSITIONS.find((d) => d.key === p.disposition) || DISPOSITIONS[0];
  const teamObj = CONSULT_TEAMS.find((c) => c.key === p.consultTeam) || CONSULT_TEAMS[0];
  const doneTasks = (p.tasks || []).filter((tk) => tk.done).map((tk) => tk.text);
  const pendingTasks = (p.tasks || []).filter((tk) => !tk.done).map((tk) => tk.text);
  const findings = p.checkedItems || [];
  const trend = getVitalsTrendPhrase(p, outLang);
  const sevEn = { red: "WATCHER / CRITICAL (Red)", yellow: "URGENT (Yellow)", green: "IMPROVING (Green)", gray: "STABLE (Gray)" }[p.status] || p.status;
  const sevAr = { red: "حالة حرجة / Watcher (أحمر)", yellow: "أولوية متوسطة (أصفر)", green: "متحسنة (أخضر)", gray: "مستقرة/منتظرة (رمادي)" }[p.status] || p.status;

  if (mode === "verbal") {
    if (outLang === "en") {
      const lines = [];
      lines.push(`"${p.bed} — ${p.age || "?"}yo ${p.sex}, ${sevEn}. Presented with ${compEn}${p.workingDx ? " (working Dx: " + p.workingDx + ")" : ""}."`);
      if (p.notes) lines.push(`• Context/PMH: ${p.notes}`);
      lines.push(`• Vitals & Course: ${trend}.`);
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
    const specAr = p.consultTeam && p.consultTeam !== "none" ? teamObj.ar : "الطبيب المناوب";
    if (outLang === "en") {
      return `=== SPECIALIST REFERRAL / CONSULT CALL (${specEn}) ===
"Hi Dr., this is ER calling to refer a patient in ${p.bed} for ${dispObj.en}."
• Patient: ${p.age || "?"}yo ${p.sex} | Acuity: ${sevEn}
• Chief Complaint / Working Dx: ${compEn}${p.workingDx ? " → " + p.workingDx : ""}
• Background: ${p.notes || "No major PMH documented."}
• Vitals & Trend: ${trend}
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
• العلامات الحيوية: ${trend}
• أبرز ما وجدناه بالفحص: ${findings.length ? findings.join(" | ") : "لا توجد علامات محددة مؤشّر عليها."}
• ما أُعطي بالطوارئ: ${[p.givenMeds, ...doneTasks].filter(Boolean).join(" | ") || "قيد التقييم الأولي."}
• الفحوصات المعلقة: ${pendingTasks.length ? pendingTasks.join(" | ") : "لا يوجد."}
• المطلوب منكم: تقييم ${specAr} للخطة القادمة (${dispObj.ar}).${p.contingency ? "\n• تنبيه متابعة: " + p.contingency : ""}`;
  }

  // Structured I-PASS / SBAR
  if (outLang === "en") {
    return `=== I-PASS / SBAR CLINICAL HANDOVER ===
[I] Illness Severity: ${sevEn} | Bed: ${p.bed} (${p.sex}/${p.age || "?"})
[P] Patient Summary:
    • Complaint / Working Dx: ${compEn}${p.workingDx ? " — " + p.workingDx : ""}
    • PMH / Context: ${p.notes || "None documented"}
    • Vitals & Trend: ${trend}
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
    • العلامات الحيوية وتطورها: ${trend}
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
  const nowStr = new Date().toLocaleString(outLang === "en" ? "en-US" : "ar-SA");
  const titleSuffix = customTitle ? ` — ${customTitle}` : "";

  let header = "";
  if (outLang === "en") {
    header = `🏥 ER SHIFT ENDORSEMENT${titleSuffix} — ${nowStr}\n` +
      `Department Snapshot: ${sorted.length} Patients (🔴 ${counts.red} Critical | 🟡 ${counts.yellow} Urgent | 🟢 ${counts.green} Improving | ⚪ ${counts.gray} Stable)\n` +
      `Note: Ordered from sickest/watchers first.\n${"═".repeat(48)}\n\n`;
  } else {
    header = `🏥 تسليم مناوبة قسم الطوارئ${titleSuffix} — ${nowStr}\n` +
      `نظرة سريعة على القسم: إجمالي ${sorted.length} مرضى (🔴 ${counts.red} حرج | 🟡 ${counts.yellow} متوسط | 🟢 ${counts.green} متحسن | ⚪ ${counts.gray} مستقر)\n` +
      `«نبدأ بالحالات الحرجة والـ Watchers أولاً...»\n${"═".repeat(48)}\n\n`;
  }

  const body = sorted.length
    ? sorted.map((p, idx) => `#${idx + 1}\n${buildPatientHandover(p, mode, outLang, getGuideLabelByLang)}`).join("\n\n" + "─".repeat(42) + "\n\n")
    : (outLang === "en" ? "No active patients to hand over." : "لا توجد حالات نشطة للتسليم حالياً.");

  return header + body;
}

export function exportPatientsCsv(patientsList, getGuideLabelByLang, filenamePrefix = "er-flow-shift") {
  const headers = ["Bed", "Sex", "Age", "Status", "Complaint", "WorkingDx", "Disposition", "ConsultTeam", "BP", "MAP", "HR", "ShockIndex", "RR", "SpO2", "Temp", "AVPU", "NEWS2", "qSOFA", "GivenMeds", "PendingTasks", "Notes"];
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
      lv.news2 ?? "", lv.qsofa ?? "", p.givenMeds || "", pending, p.notes || ""
    ].map(esc).join(",");
  });

  // UTF-8 BOM ensures Excel opens Arabic properly
  const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

export function printClinicalReport(title, bodyText, dir = "rtl") {
  const win = window.open("", "_blank", "width=900,height=720");
  if (!win) {
    window.print();
    return;
  }
  const safe = String(bodyText || "").replace(/[&<>]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[m]));
  win.document.write(`<!DOCTYPE html>
<html dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Arial, sans-serif; padding: 28px; color: #0f172a; line-height: 1.7; }
    h1 { font-size: 18px; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 16px; }
    pre { white-space: pre-wrap; font-family: inherit; font-size: 13.5px; }
    .meta { font-size: 11px; color: #64748b; margin-top: 24px; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <h1>⚡ ${title}</h1>
  <pre>${safe}</pre>
  <div class="meta">ER-Flow Command • De-identified Clinical Handover Report (No PHI)</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
