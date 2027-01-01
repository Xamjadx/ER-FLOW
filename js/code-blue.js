// Code Blue / CPR Command Timer & Audio Alert Engine (Web Audio API — zero external assets)

let audioCtx = null;

export function playClinicalBeep(type = "chime") {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();

    const now = audioCtx.currentTime;
    const playTone = (freq, start, dur, vol = 0.14) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };

    if (type === "cycle") {
      // Double urgent beep for 2-minute CPR rhythm check
      playTone(880, now, 0.18, 0.2);
      playTone(1046, now + 0.22, 0.26, 0.22);
    } else if (type === "epi") {
      // Triple pulse for Epinephrine due (3 min)
      playTone(740, now, 0.14, 0.18);
      playTone(740, now + 0.18, 0.14, 0.18);
      playTone(988, now + 0.36, 0.22, 0.2);
    } else {
      // Gentle chime for overdue patient reassessment
      playTone(660, now, 0.16, 0.12);
      playTone(880, now + 0.18, 0.2, 0.12);
    }
  } catch {
    // Ignore autoplay restrictions safely
  }
}

const HS_AND_TS = [
  { id: "h_hypovolemia", label: "Hypovolemia (نقص حجم الدم)" },
  { id: "h_hypoxia", label: "Hypoxia (نقص الأكسجة)" },
  { id: "h_hydrogen", label: "Hydrogen ion / Acidosis (الحماض)" },
  { id: "h_potassium", label: "Hypo/Hyperkalemia (البوتاسيوم)" },
  { id: "h_hypothermia", label: "Hypothermia (انخفاض الحرارة)" },
  { id: "h_hypoglycemia", label: "Hypoglycemia (هبوط السكر)" },
  { id: "t_tension", label: "Tension Pneumothorax (استرواح ضاغط)" },
  { id: "t_tamponade", label: "Tamponade, Cardiac (اندحاس قلبي)" },
  { id: "t_toxins", label: "Toxins / Overdose (سموم)" },
  { id: "t_pe", label: "Thrombosis — Pulmonary (PE)" },
  { id: "t_mi", label: "Thrombosis — Coronary (STEMI)" }
];

export function createCodeBlueController(ctx) {
  let running = false;
  let startTs = null;
  let elapsedSec = 0;
  let cycleSec = 0;
  let lastEpiSec = null;
  let shocksCount = 0;
  let epiCount = 0;
  let cycleCount = 1;
  let timerId = null;
  let soundOn = true;
  let events = [];
  let checkedHT = {};

  const fmtMMSS = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };

  const nowTimeStr = () => new Date().toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });

  function logEvent(label, kind = "info") {
    events.unshift({ time: nowTimeStr(), elapsed: fmtMMSS(elapsedSec), label, kind });
    render();
  }

  function startOrResume() {
    if (running) return;
    running = true;
    if (!startTs) {
      startTs = Date.now();
      logEvent("🚨 Code Blue Started — CPR Initiated (Cycle #1)", "crit");
    } else {
      logEvent("▶️ CPR Resumed", "info");
    }
    timerId = setInterval(() => {
      elapsedSec++;
      cycleSec++;
      if (cycleSec === 105 && soundOn) playClinicalBeep("chime"); // 1:45 prepare for rhythm check
      if (cycleSec >= 120) {
        cycleCount++;
        cycleSec = 0;
        if (soundOn) playClinicalBeep("cycle");
        logEvent(`⏱️ 2:00 Cycle Complete — Rhythm / Pulse Check & Swap Compressor (Cycle #${cycleCount})`, "warn");
      }
      if (lastEpiSec !== null && (elapsedSec - lastEpiSec) === 180) {
        if (soundOn) playClinicalBeep("epi");
        ctx.showToast(ctx.getLang() === "ar" ? "💉 حان موعد جرعة Epinephrine التالية (مرّت 3 دقائق)!" : "💉 Epinephrine DUE (3 min elapsed)!");
      }
      renderClockOnly();
    }, 1000);
    render();
  }

  function pause() {
    if (!running) return;
    running = false;
    clearInterval(timerId);
    timerId = null;
    logEvent("⏸️ Timer Paused", "info");
    render();
  }

  function reset() {
    if (events.length && !confirm(ctx.getLang() === "ar" ? "تصفير سجل ومؤقت Code Blue؟" : "Reset Code Blue timer and log?")) return;
    running = false;
    clearInterval(timerId);
    timerId = null;
    startTs = null;
    elapsedSec = 0;
    cycleSec = 0;
    lastEpiSec = null;
    shocksCount = 0;
    epiCount = 0;
    cycleCount = 1;
    events = [];
    checkedHT = {};
    render();
  }

  function actionShock(joules = "200J") {
    if (!running) startOrResume();
    shocksCount++;
    logEvent(`⚡ Defibrillation Shock #${shocksCount} Delivered (${joules})`, "crit");
  }

  function actionEpi() {
    if (!running) startOrResume();
    epiCount++;
    lastEpiSec = elapsedSec;
    logEvent(`💉 Epinephrine 1 mg IV/IO (#${epiCount})`, "crit");
  }

  function actionMed(name) {
    if (!running) startOrResume();
    logEvent(`💊 ${name}`, "med");
  }

  function actionRhythm(rhythm) {
    if (!running) startOrResume();
    cycleSec = 0;
    logEvent(`📈 Rhythm Check: ${rhythm}`, "warn");
  }

  function actionRosc() {
    running = false;
    clearInterval(timerId);
    timerId = null;
    logEvent("💚 ROSC ACHIEVED — Start Post-Cardiac Arrest Care!", "ok");
    if (soundOn) playClinicalBeep("chime");
    render();
  }

  function toggleHT(id) {
    checkedHT[id] = !checkedHT[id];
    render();
  }

  function toggleSound() {
    soundOn = !soundOn;
    render();
  }

  function buildSummaryText() {
    const l = ctx.getLang();
    const checked = HS_AND_TS.filter((x) => checkedHT[x.id]).map((x) => x.label);
    const lines = [
      `=== CODE BLUE / CPR RESUSCITATION LOG ===`,
      `Total Duration: ${fmtMMSS(elapsedSec)} | Cycles: ${cycleCount} | Shocks: ${shocksCount} | Epinephrine Doses: ${epiCount}`,
      checked.length ? `Hs & Ts Addressed: ${checked.join(", ")}` : "",
      `--- Timeline (Chronological) ---`,
      ...[...events].reverse().map((e) => `[${e.time} | T+${e.elapsed}] ${e.label}`)
    ].filter(Boolean);
    if (!events.length) return l === "ar" ? "لا توجد أحداث مسجلة في Code Blue بعد." : "No Code Blue events logged yet.";
    return lines.join("\n");
  }

  function copyLog() {
    ctx.copyText(buildSummaryText(), ctx.getLang() === "ar" ? "تم نسخ سجل الإنعاش" : "Code Blue log copied");
  }

  function printLog() {
    ctx.printText("Code Blue / CPR Resuscitation Log", buildSummaryText(), "ltr");
  }

  function saveToActivePatient() {
    const p = ctx.getActivePatient();
    if (!p) {
      ctx.showToast(ctx.getLang() === "ar" ? "افتح ملف مريض أولاً لحفظ السجل داخله" : "Open a patient case first to attach the Code log");
      return;
    }
    ctx.appendCalcToPatient(buildSummaryText());
  }

  function renderClockOnly() {
    const elTotal = document.getElementById("cbTotalTime");
    const elCycle = document.getElementById("cbCycleTime");
    const elEpi = document.getElementById("cbEpiTime");
    const elBar = document.getElementById("cbCycleProgress");
    if (elTotal) elTotal.textContent = fmtMMSS(elapsedSec);
    if (elCycle) {
      const rem = Math.max(0, 120 - cycleSec);
      elCycle.textContent = fmtMMSS(rem);
      elCycle.style.color = rem <= 15 ? "var(--red)" : "var(--text)";
    }
    if (elBar) elBar.style.width = `${Math.min(100, (cycleSec / 120) * 100)}%`;
    if (elEpi) {
      if (lastEpiSec === null) {
        elEpi.textContent = "--:--";
      } else {
        const sinceEpi = elapsedSec - lastEpiSec;
        elEpi.textContent = fmtMMSS(sinceEpi);
        elEpi.style.color = sinceEpi >= 180 ? "var(--red)" : "var(--green)";
      }
    }
  }

  function render() {
    const cont = document.getElementById("codeBlueBody");
    if (!cont) return;
    const l = ctx.getLang();
    const rem = Math.max(0, 120 - cycleSec);
    const sinceEpi = lastEpiSec === null ? null : (elapsedSec - lastEpiSec);
    const hasPatient = !!ctx.getActivePatient();

    cont.innerHTML = `
      <div class="cb-dashboard">
        <div class="cb-clock-card">
          <div class="cb-clock-lbl">${l === "ar" ? "الوقت الكلي" : "Total Arrest Time"}</div>
          <div id="cbTotalTime" class="cb-clock-val">${fmtMMSS(elapsedSec)}</div>
          <div class="cb-clock-sub">${l === "ar" ? `دورة #${cycleCount}` : `Cycle #${cycleCount}`}</div>
        </div>
        <div class="cb-clock-card ${rem <= 15 ? "cb-urgent" : ""}">
          <div class="cb-clock-lbl">${l === "ar" ? "فحص النبض / دورة 2:00" : "2:00 Rhythm Check"}</div>
          <div id="cbCycleTime" class="cb-clock-val">${fmtMMSS(rem)}</div>
          <div class="cb-progress-track"><div id="cbCycleProgress" class="cb-progress-fill" style="width:${Math.min(100, (cycleSec / 120) * 100)}%"></div></div>
        </div>
        <div class="cb-clock-card ${sinceEpi !== null && sinceEpi >= 180 ? "cb-urgent" : ""}">
          <div class="cb-clock-lbl">💉 Epinephrine (q3–5m)</div>
          <div id="cbEpiTime" class="cb-clock-val">${sinceEpi === null ? "--:--" : fmtMMSS(sinceEpi)}</div>
          <div class="cb-clock-sub">Epi: <b>${epiCount}</b> • Shocks: <b>${shocksCount}</b></div>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        ${running
          ? `<button class="btn btn-sm" onclick="ERFlow.codeBlue.pause()">⏸️ ${l === "ar" ? "إيقاف مؤقت" : "Pause"}</button>`
          : `<button class="btn btn-danger" onclick="ERFlow.codeBlue.startOrResume()">▶️ ${startTs ? (l === "ar" ? "استئناف CPR" : "Resume CPR") : (l === "ar" ? "بدء Code Blue / CPR" : "Start Code Blue / CPR")}</button>`}
        <button class="btn btn-success" onclick="ERFlow.codeBlue.actionRosc()">💚 ROSC</button>
        <button class="btn btn-sm" onclick="ERFlow.codeBlue.toggleSound()">${soundOn ? "🔔 " + (l === "ar" ? "الصوت مفعل" : "Audio ON") : "🔕 " + (l === "ar" ? "صامت" : "Muted")}</button>
        <button class="btn btn-sm" onclick="ERFlow.codeBlue.reset()">↺ ${l === "ar" ? "تصفير" : "Reset"}</button>
      </div>

      <div class="guide-section">
        <h4>⚡ ${l === "ar" ? "تسجيل فوري للأدوية والصدمات والنظم (ضغطة واحدة)" : "1-Tap Interventions & Rhythm Log"}</h4>
        <div class="orders-wrap" style="margin-bottom:8px;">
          <button class="btn btn-danger btn-sm" onclick="ERFlow.codeBlue.actionShock('200J')">⚡ Shock 200J</button>
          <button class="btn btn-primary btn-sm" onclick="ERFlow.codeBlue.actionEpi()">💉 Epi 1mg IV</button>
          <button class="btn btn-sm" onclick="ERFlow.codeBlue.actionMed('Amiodarone 300mg IV')">💊 Amiodarone 300mg</button>
          <button class="btn btn-sm" onclick="ERFlow.codeBlue.actionMed('Amiodarone 150mg IV')">💊 Amiodarone 150mg</button>
          <button class="btn btn-sm" onclick="ERFlow.codeBlue.actionMed('IV/IO Access Secured')">🩸 IV/IO Access</button>
          <button class="btn btn-sm" onclick="ERFlow.codeBlue.actionMed('Advanced Airway / ETT Secured')">🫁 Intubation / ETT</button>
          <button class="btn btn-sm" onclick="ERFlow.codeBlue.actionMed('Sodium Bicarb 50 mEq IV')">🧪 NaHCO3</button>
          <button class="btn btn-sm" onclick="ERFlow.codeBlue.actionMed('Calcium Gluconate 10% 10mL IV')">🦴 Ca Gluconate</button>
        </div>
        <div class="orders-wrap">
          <button class="order-btn" onclick="ERFlow.codeBlue.actionRhythm('VF / pVT (Shockable)')">📈 VF / pVT</button>
          <button class="order-btn" onclick="ERFlow.codeBlue.actionRhythm('PEA (Non-shockable)')">📈 PEA</button>
          <button class="order-btn" onclick="ERFlow.codeBlue.actionRhythm('Asystole (Non-shockable)')">📈 Asystole</button>
        </div>
      </div>

      <div class="guide-section">
        <h4>🧩 ${l === "ar" ? "الأسباب القابلة للعكس (Hs & Ts Checklist)" : "Reversible Causes (Hs & Ts)"}</h4>
        <div class="check-list">
          ${HS_AND_TS.map((item) => `
            <label class="check-item">
              <input type="checkbox" ${checkedHT[item.id] ? "checked" : ""} onchange="ERFlow.codeBlue.toggleHT('${item.id}')" />
              <span>${ctx.escapeHtml(item.label)}</span>
            </label>`).join("")}
        </div>
      </div>

      <div class="guide-section">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
          <h4 style="margin:0;">📜 ${l === "ar" ? "السجل الزمني للإنعاش" : "Resuscitation Timeline"} (${events.length})</h4>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-primary" onclick="ERFlow.codeBlue.copyLog()">📋 ${l === "ar" ? "نسخ السجل" : "Copy Log"}</button>
            <button class="btn btn-sm" onclick="ERFlow.codeBlue.printLog()">🖨️ ${l === "ar" ? "طباعة" : "Print"}</button>
            ${hasPatient ? `<button class="btn btn-sm btn-success" onclick="ERFlow.codeBlue.saveToActivePatient()">💾 ${l === "ar" ? "حفظ بملف المريض" : "Save to Patient"}</button>` : ""}
          </div>
        </div>
        <div class="cb-log-list">
          ${events.length
            ? events.map((e) => `<div class="cb-log-row cb-${e.kind}"><span class="cb-ts" dir="ltr">${e.time} (T+${e.elapsed})</span><span>${ctx.escapeHtml(e.label)}</span></div>`).join("")
            : `<div style="font-size:12.5px;color:var(--text-muted);text-align:center;padding:12px;">${l === "ar" ? "اضغط «بدء Code Blue» للبدء في التوقيت والتوثيق الفوري." : "Press Start Code Blue to begin timing and logging."}</div>`}
        </div>
      </div>`;
  }

  return {
    open() { render(); ctx.openModal("codeBlueModal"); },
    render,
    startOrResume,
    pause,
    reset,
    actionShock,
    actionEpi,
    actionMed,
    actionRhythm,
    actionRosc,
    toggleHT,
    toggleSound,
    copyLog,
    printLog,
    saveToActivePatient
  };
}
