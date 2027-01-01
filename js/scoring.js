// Clinical scoring engine: NEWS2, qSOFA, MAP, Shock Index (SI), and alerts
import { STATUS_META } from "./i18n.js";

export function calcScores(v) {
  const rr = Number(v.rr) || 0;
  const spo2 = Number(v.spo2) || 0;
  const sbp = Number(v.sbp) || 0;
  const dbp = Number(v.dbp) || 0;
  const hr = Number(v.hr) || 0;
  const temp = Number(v.temp) || 0;
  const avpu = v.avpu || "A";
  const onO2 = v.o2 === "yes";

  let news2 = 0;
  let hasRedSingle = false;

  if (rr) {
    const p = (rr <= 8 || rr >= 25) ? 3 : (rr >= 21 ? 2 : (rr <= 11 ? 1 : 0));
    news2 += p;
    if (p === 3) hasRedSingle = true;
  }
  if (spo2) {
    const p = (spo2 <= 91) ? 3 : (spo2 <= 93 ? 2 : (spo2 <= 95 ? 1 : 0));
    news2 += p;
    if (p === 3) hasRedSingle = true;
  }
  if (onO2) news2 += 2;
  if (sbp) {
    const p = (sbp <= 90 || sbp >= 220) ? 3 : (sbp <= 100 ? 2 : (sbp <= 110 ? 1 : 0));
    news2 += p;
    if (p === 3) hasRedSingle = true;
  }
  if (hr) {
    const p = (hr <= 40 || hr >= 131) ? 3 : (hr >= 111 ? 2 : ((hr <= 50 || hr >= 91) ? 1 : 0));
    news2 += p;
    if (p === 3) hasRedSingle = true;
  }
  if (avpu !== "A") {
    news2 += 3;
    hasRedSingle = true;
  }
  if (temp) {
    const p = (temp <= 35.0) ? 3 : (temp >= 39.1 ? 2 : ((temp <= 36.0 || temp >= 38.1) ? 1 : 0));
    news2 += p;
    if (p === 3) hasRedSingle = true;
  }

  let qsofa = 0;
  if (rr >= 22) qsofa++;
  if (sbp && sbp <= 100) qsofa++;
  if (avpu !== "A") qsofa++;

  // Mean Arterial Pressure (MAP = (SBP + 2 * DBP) / 3)
  const map = (sbp > 0 && dbp > 0) ? Math.round((sbp + 2 * dbp) / 3) : null;

  // Shock Index (SI = HR / SBP)
  const shockIndex = (hr > 0 && sbp > 0) ? Math.round((hr / sbp) * 100) / 100 : null;

  const alerts = [];
  if (spo2 && spo2 < 92) alerts.push({ ar: "⚠️ نقص أكسجة (Hypoxia)", en: "⚠️ Hypoxia", level: "red" });
  if (sbp && sbp < 90) alerts.push({ ar: "⚠️ هبوط ضغط (Hypotension)", en: "⚠️ Hypotension", level: "red" });
  if (map !== null && map < 65) alerts.push({ ar: `🚨 MAP منخفض (${map} < 65)`, en: `🚨 Low MAP (${map} < 65)`, level: "red" });
  if (shockIndex !== null && shockIndex >= 1.0) {
    alerts.push({ ar: `🚨 Shock Index حرج (${shockIndex.toFixed(2)})`, en: `🚨 Critical Shock Index (${shockIndex.toFixed(2)})`, level: "red" });
  } else if (shockIndex !== null && shockIndex >= 0.9) {
    alerts.push({ ar: `⚠️ Shock Index مرتفع (${shockIndex.toFixed(2)})`, en: `⚠️ Elevated Shock Index (${shockIndex.toFixed(2)})`, level: "yellow" });
  }
  if (hr && hr >= 130) alerts.push({ ar: "⚠️ تسارع نبض شديد", en: "⚠️ Severe Tachycardia", level: "red" });
  if (qsofa >= 2) alerts.push({ ar: "🚨 اشتباه Sepsis (qSOFA ≥ 2)", en: "🚨 Sepsis Alert (qSOFA ≥ 2)", level: "red" });
  if (avpu !== "A") alerts.push({ ar: "⚠️ تغير مستوى الوعي", en: "⚠️ Altered Mental Status", level: "red" });
  if (v.rbs && Number(v.rbs) < 70) alerts.push({ ar: "🚨 هبوط سكر حاد!", en: "🚨 Severe Hypoglycemia!", level: "red" });
  if (v.rbs && Number(v.rbs) >= 350) alerts.push({ ar: "⚠️ ارتفاع سكر شديد (Ketones!)", en: "⚠️ Hyperglycemia (Check Ketones)", level: "yellow" });

  return { news2, qsofa, map, shockIndex, hasRedSingle, alerts };
}

export function getLatestVitals(p) {
  if (!p || !Array.isArray(p.vitalsHistory) || !p.vitalsHistory.length) return null;
  const lv = p.vitalsHistory[p.vitalsHistory.length - 1];
  // Backfill MAP and Shock Index for older records seamlessly
  if (lv.map === undefined && lv.sbp && lv.dbp) {
    lv.map = Math.round((Number(lv.sbp) + 2 * Number(lv.dbp)) / 3);
  }
  if (lv.shockIndex === undefined && lv.hr && lv.sbp && Number(lv.sbp) > 0) {
    lv.shockIndex = Math.round((Number(lv.hr) / Number(lv.sbp)) * 100) / 100;
  }
  return lv;
}

export function getRemainingMinutes(p) {
  const lv = getLatestVitals(p);
  const lastTime = lv ? lv.ts : p.createdAt;
  const interval = Number(p.intervalMin) || STATUS_META[p.status]?.defaultMin || 30;
  return interval - Math.floor((Date.now() - lastTime) / 60000);
}

export function getLosMinutes(p) {
  if (!p || !p.createdAt) return 0;
  return Math.max(0, Math.floor((Date.now() - p.createdAt) / 60000));
}

export function formatDuration(mins, lang = "ar") {
  const m = Math.max(0, Math.round(mins || 0));
  if (m < 60) return lang === "ar" ? `${m}د` : `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (lang === "ar") return r ? `${h}س ${r}د` : `${h}س`;
  return r ? `${h}h ${r}m` : `${h}h`;
}

export function computeShiftAnalytics(patientsList) {
  const list = Array.isArray(patientsList) ? patientsList : [];
  const counts = { all: list.length, red: 0, yellow: 0, green: 0, gray: 0 };
  let overdue = 0;
  let pendingTasks = 0;
  let newsSum = 0;
  let newsCount = 0;
  let losSum = 0;

  list.forEach((p) => {
    if (counts[p.status] !== undefined) counts[p.status]++;
    if (getRemainingMinutes(p) <= 0) overdue++;
    pendingTasks += (p.tasks || []).filter((t) => !t.done).length;
    const lv = getLatestVitals(p);
    if (lv && typeof lv.news2 === "number") {
      newsSum += lv.news2;
      newsCount++;
    }
    losSum += getLosMinutes(p);
  });

  return {
    counts,
    overdue,
    pendingTasks,
    avgNews2: newsCount ? Math.round((newsSum / newsCount) * 10) / 10 : 0,
    avgLosMin: list.length ? Math.round(losSum / list.length) : 0
  };
}
