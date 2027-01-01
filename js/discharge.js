// Trilingual (AR / EN / DE) Patient Discharge & Return Precautions Sheet Generator
// Generates condition-specific, patient-friendly instructions for A4 print or WhatsApp copy (Zero-PHI).

const DISCHARGE_TEMPLATES = {
  chest_pain: {
    redFlags: {
      ar: [
        "عودة ألم الصدر أو ازدياد شدته أو امتداده للذراع أو الفك أو الظهر.",
        "ضيق مفاجئ في التنفس أو تعرّق بارد أو غثيان شديد.",
        "دوخة شديدة أو خفقان سريع أو إغماء."
      ],
      en: [
        "Return or worsening of chest pain, pressure, or pain spreading to arm, jaw, or back.",
        "Sudden shortness of breath, cold sweats, or severe nausea.",
        "Severe dizziness, rapid palpitations, or fainting."
      ],
      de: [
        "Erneuter oder stärker werdender Brustschmerz bzw. Ausstrahlung in Arm, Kiefer oder Rücken.",
        "Plötzliche Atemnot, Kaltschweißigkeit oder starke Übelkeit.",
        "Starker Schwindel, Herzrasen oder Ohnmacht."
      ]
    },
    homeCare: {
      ar: "التزم بالراحة وتجنّب المجهود الشاق حتى مراجعة عيادة القلب أو الطبيب خلال 24–72 ساعة. تناول أدويتك الموصوفة بانتظام وتجنب التدخين.",
      en: "Rest and avoid strenuous exertion until follow-up with your doctor/cardiology within 24–72 hours. Take prescribed medications regularly and avoid smoking.",
      de: "Körperliche Schonung bis zur ärztlichen/kardiologischen Kontrolle innerhalb von 24–72 Stunden. Verordnete Medikamente regelmäßig einnehmen und nicht rauchen."
    }
  },
  abd_pain: {
    redFlags: {
      ar: [
        "اشتداد ألم البطن أو تمركزه في أسفل البطن الأيمن أو تصلّب البطن.",
        "استمرار القيء وعدم القدرة على شرب السوائل، أو قيء دموي/براز أسود.",
        "ارتفاع درجة الحرارة (≥ 38.5°C) أو دوخة شديدة عند الوقوف."
      ],
      en: [
        "Worsening abdominal pain, localization to lower right abdomen, or abdominal rigidity.",
        "Persistent vomiting preventing fluids, vomiting blood, or black/bloody stools.",
        "High fever (≥ 38.5°C) or severe dizziness/fainting on standing."
      ],
      de: [
        "Zunehmende Bauchschmerzen, Verlagerung in den rechten Unterbauch oder harter Bauch.",
        "Anhaltendes Erbrechen, Bluterbrechen oder schwarzer/blutiger Stuhl.",
        "Hohes Fieber (≥ 38,5°C) oder starker Schwindel beim Aufstehen."
      ]
    },
    homeCare: {
      ar: "ابدأ بسوائل صافية ووجبات خفيفة تدريجياً، وتجنب الأطعمة الدهنية والحارة ومسكنات NSAIDs على معدة فارغة. راجع الطبيب إذا لم يتحسن الألم خلال 24 ساعة.",
      en: "Start with clear fluids and bland small meals. Avoid fatty/spicy foods and NSAIDs on an empty stomach. Follow up with your doctor if pain does not improve within 24 hours.",
      de: "Zunächst klare Flüssigkeiten und leichte Kost. Fettige/scharfe Speisen sowie NSAR auf nüchternen Magen meiden. Ärztliche Kontrolle bei fehlender Besserung binnen 24 Std."
    }
  },
  headache: {
    redFlags: {
      ar: [
        "صداع مفاجئ وعنيف جداً (أسوأ صداع في حياتك).",
        "حمى مع تيبّس الرقبة أو طفح جلدي أو تشوّش في الوعي.",
        "ضعف في أحد الأطراف، صعوبة في الكلام، ازدواجية الرؤية، أو نوبة تشنج."
      ],
      en: [
        "Sudden severe 'thunderclap' headache (worst headache of your life).",
        "Fever with neck stiffness, skin rash, or confusion/drowsiness.",
        "Weakness/numbness, slurred speech, double vision, or seizure."
      ],
      de: [
        "Plötzlicher vernichtender Kopfschmerz (stärkster Kopfschmerz Ihres Lebens).",
        "Fieber mit Nackensteifigkeit, Hautausschlag oder Verwirrtheit.",
        "Lähmungen, Sprachstörungen, Doppelbilder oder Krampfanfall."
      ]
    },
    homeCare: {
      ar: "ارتَح في غرفة هادئة ومظلمة واشرب كمية كافية من الماء. استخدم المسكنات الموصوفة فقط وتجنب الإفراط في المسكنات اليومية.",
      en: "Rest in a quiet, dark room and stay well hydrated. Take only prescribed medications and avoid overusing daily painkillers.",
      de: "Ruhe in einem dunklen, ruhigen Raum und ausreichend trinken. Nur verordnete Medikamente einnehmen."
    }
  },
  renal_colic: {
    redFlags: {
      ar: [
        "ارتفاع الحرارة (≥ 38°C) أو قشعريرة (حالة طارئة تتطلب علاجاً فورياً).",
        "ألم شديد لا يستجيب للمسكنات الموصوفة أو قيء متكرر.",
        "انقطاع البول أو صعوبة شديدة في التبول."
      ],
      en: [
        "Fever (≥ 38°C) or chills/rigors (emergency — return immediately).",
        "Severe flank pain uncontrolled by prescribed painkillers or persistent vomiting.",
        "Inability to pass urine."
      ],
      de: [
        "Fieber (≥ 38°C) oder Schüttelfrost (Notfall — sofort wiederkommen!).",
        "Starke Schmerzen trotz Schmerzmittel oder anhaltendes Erbrechen.",
        "Harnverhalt / fehlende Urinausscheidung."
      ]
    },
    homeCare: {
      ar: "أكثر من شرب الماء (2.5–3 لتر يومياً ما لم يمنعك طبيبك)، والتزم بالمسكنات وموسع الحالب إن وُصف، وراجع عيادة المسالك البولية خلال أسبوع.",
      en: "Drink plenty of fluids (2.5–3 L/day unless fluid-restricted), take prescribed analgesia/tamsulosin if given, and follow up with Urology within 1 week.",
      de: "Reichlich trinken (2,5–3 L/Tag sofern keine Trinkmengenbeschränkung), verordnete Schmerzmittel/Tamsulosin einnehmen, urologische Kontrolle binnen 1 Woche."
    }
  },
  peds_fever_dehyd: {
    redFlags: {
      ar: [
        "صعوبة في التنفس أو تنفس سريع جداً أو ازرقاق الشفتين.",
        "خمول شديد، صعوبة إيقاظ الطفل، أو بكاء مستمر غير طبيعي.",
        "علامات الجفاف: جفاف الفم، بكاء بلا دموع، أو أقل من 3 حفاضات مبللة خلال 24 ساعة.",
        "طفح جلدي لا يختفي عند الضغط عليه أو تشنجات حرارية."
      ],
      en: [
        "Fast or labored breathing, chest indrawing, or bluish lips.",
        "Extreme drowsiness, difficult to wake, or inconsolable crying.",
        "Dehydration signs: dry mouth, no tears, or fewer than 3 wet diapers in 24 hours.",
        "Non-blanching skin rash or seizure."
      ],
      de: [
        "Schnelle oder erschwerte Atmung, Einziehungen oder bläuliche Lippen.",
        "Starke Schläfrigkeit, schwer erweckbar oder unstillbares Schreien.",
        "Austrocknungszeichen: trockener Mund, keine Tränen, kaum nasse Windeln.",
        "Nicht wegdrückbarer Hautausschlag oder Krampfanfall."
      ]
    },
    homeCare: {
      ar: "أعطِ الطفل سوائل ومحلول الإماهة الفموي (ORS) بجرعات صغيرة متكررة. استخدم خافض الحرارة بالجرعة المحسوبة حسب الوزن فقط وراقب نشاط الطفل.",
      en: "Offer frequent small sips of fluids / Oral Rehydration Solution (ORS). Give weight-based fever medication only as prescribed and monitor alertness.",
      de: "Häufig kleine Schlucke Flüssigkeit / orale Rehydratationslösung (ORS) geben. Fiebersenker streng gewichtsadaptiert verabreichen."
    }
  },
  dyspnea: {
    redFlags: {
      ar: [
        "زيادة ضيق التنفس أو صعوبة إكمال الجمل أو ازرقاق الشفتين.",
        "عدم تحسن الأعراض بعد استخدام البخاخ الإسعافي أو الحاجة له كل أقل من 4 ساعات.",
        "ألم في الصدر أو حمى مرتفعة أو تورم مفاجئ في الساقين."
      ],
      en: [
        "Worsening shortness of breath, difficulty speaking full sentences, or bluish lips.",
        "No relief from rescue inhaler or needing it more often than every 4 hours.",
        "Chest pain, high fever, or sudden leg swelling."
      ],
      de: [
        "Zunehmende Atemnot, Sprechdyspnoe oder bläuliche Lippen.",
        "Keine Besserung durch Notfallspray oder Bedarf häufiger als alle 4 Stunden.",
        "Brustschmerz, hohes Fieber oder plötzliche Beinschwellung."
      ]
    },
    homeCare: {
      ar: "التزم بالبخاخات والأدوية الموصوفة، وتجنّب الدخان والغبار والمهيجات، وراجع طبيبك خلال 48 ساعة للتأكد من استقرار التنفس.",
      en: "Use prescribed inhalers/medications regularly, avoid smoke/dust triggers, and see your doctor within 48 hours for recheck.",
      de: "Verordnete Sprays/Medikamente regelmäßig nutzen, Rauch/Auslöser meiden, hausärztliche Kontrolle binnen 48 Std."
    }
  },
  trauma: {
    redFlags: {
      ar: [
        "تزايد التورم أو الألم الشديد، أو خدر/تنميل أو تغيّر لون الأصابع (برودة/شحوب).",
        "لإصابات الرأس: قيء متكرر، صداع متزايد، نعاس غير طبيعي، أو تشوّش.",
        "علامات التهاب الجرح: احمرار متزايد، صديد، أو ارتفاع الحرارة."
      ],
      en: [
        "Increasing severe pain/swelling, numbness/tingling, or cold/pale fingers or toes.",
        "For head injury: repeated vomiting, worsening headache, unusual drowsiness, or confusion.",
        "Wound infection signs: spreading redness, pus, or fever."
      ],
      de: [
        "Zunehmende Schmerzen/Schwellung, Taubheitsgefühl oder kalte/blasse Finger bzw. Zehen.",
        "Bei Kopfverletzung: wiederholtes Erbrechen, zunehmender Kopfschmerz, Schläfrigkeit.",
        "Wundinfektionszeichen: zunehmende Rötung, Eiter oder Fieber."
      ]
    },
    homeCare: {
      ar: "اتبع قاعدة الراحة والثلج والرفع (RICE) خلال أول 48 ساعة، وحافظ على نظافة وجفاف الجرح/الجبيرة، وراجع العيادة المختصة حسب الموعد.",
      en: "Rest, ice, and elevate the injured area for the first 48 hours. Keep dressings/splints clean and dry, and attend your scheduled follow-up.",
      de: "Schonung, Kühlung und Hochlagern in den ersten 48 Std. Verband/Schiene sauber und trocken halten, Kontrolltermin wahrnehmen."
    }
  },
  default: {
    redFlags: {
      ar: [
        "تفاقم الأعراض الحالية أو ظهور أعراض جديدة مقلقة.",
        "ارتفاع درجة الحرارة (≥ 38.5°C) أو قشعريرة شديدة.",
        "ضيق في التنفس، ألم في الصدر، دوخة شديدة، أو تغيّر في الوعي.",
        "عدم القدرة على شرب السوائل أو تناول الأدوية بسبب القيء المستمر."
      ],
      en: [
        "Worsening of your current symptoms or onset of new concerning symptoms.",
        "High fever (≥ 38.5°C) or severe chills.",
        "Shortness of breath, chest pain, severe dizziness, or confusion.",
        "Inability to keep fluids or medications down due to persistent vomiting."
      ],
      de: [
        "Verschlechterung der Beschwerden oder Auftreten neuer Warnzeichen.",
        "Hohes Fieber (≥ 38,5°C) oder starker Schüttelfrost.",
        "Atemnot, Brustschmerz, starker Schwindel oder Verwirrtheit.",
        "Anhaltendes Erbrechen ohne Möglichkeit Flüssigkeit einzunehmen."
      ]
    },
    homeCare: {
      ar: "التزم بالراحة وشرب السوائل وتناول الأدوية الموصوفة تماماً حسب الإرشادات، وراجع طبيب الأسرة أو العيادة المختصة خلال 48–72 ساعة للمتابعة.",
      en: "Rest, stay hydrated, and take all prescribed medications exactly as directed. Follow up with your primary doctor or clinic within 48–72 hours.",
      de: "Ausruhen, ausreichend trinken und verordnete Medikamente wie besprochen einnehmen. Hausärztliche/fachärztliche Verlaufskontrolle in 48–72 Std."
    }
  }
};

export function getDischargeTemplate(complaintKey) {
  return DISCHARGE_TEMPLATES[complaintKey] || DISCHARGE_TEMPLATES.default;
}

export function buildDischargePlainText({ diagnosis, redFlags, homeCare, followUp, outLang = "ar" }) {
  const isAr = outLang === "ar";
  const isDe = outLang === "de";
  const title = isDe
    ? "🏥 ENTLASSUNGSINFORMATION & WARNHINWEISE (ZNA)"
    : (isAr ? "🏥 تعليمات الخروج من قسم الطوارئ وعلامات العودة الفورية" : "🏥 EMERGENCY DEPARTMENT DISCHARGE & RETURN PRECAUTIONS");

  const lines = [
    title,
    "═".repeat(42),
    `${isDe ? "Diagnose / Anlass:" : (isAr ? "التشخيص / السبب:" : "Diagnosis / Visit Reason:")} ${diagnosis || "-"}`,
    "",
    isDe ? "🚨 KOMMEN SIE SOFORT IN DIE NOTAUFNAHME BEI:" : (isAr ? "🚨 عُد فوراً إلى قسم الطوارئ إذا ظهر أي من التالي:" : "🚨 RETURN IMMEDIATELY TO THE ER IF YOU EXPERIENCE:"),
    ...redFlags.map((r) => `  • ${r}`),
    "",
    isDe ? "💊 VERHALTEN ZU HAUSE & MEDIKAMENTE:" : (isAr ? "💊 العناية المنزلية والأدوية:" : "💊 HOME CARE & MEDICATIONS:"),
    homeCare,
    "",
    `${isDe ? "📅 KONTROLLE / NACHBEHANDLUNG:" : (isAr ? "📅 المتابعة الموصى بها:" : "📅 RECOMMENDED FOLLOW-UP:")} ${followUp}`,
    "",
    "ER-Flow Triage • Zero-PHI Patient Education Sheet"
  ];
  return lines.join("\n");
}

function escHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

export function printDischargeSheet({ diagnosis, redFlags, homeCare, followUp, outLang = "ar" }) {
  const isAr = outLang === "ar";
  const isDe = outLang === "de";
  const dir = isAr ? "rtl" : "ltr";
  const locale = isDe ? "de-DE" : (isAr ? "ar-SA" : "en-US");
  const dateStr = new Date().toLocaleDateString(locale, { dateStyle: "medium" });
  const heading = isDe
    ? "Entlassungsinformationen & Warnhinweise"
    : (isAr ? "تعليمات الخروج من الطوارئ وعلامات الخطر" : "ER Discharge & Return Precautions");

  const win = window.open("", "_blank", "width=860,height=780");
  if (!win) { window.print(); return; }

  win.document.write(`<!DOCTYPE html>
<html lang="${outLang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(heading)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: "Cairo", -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Arial, sans-serif; color: #0f172a; background: #fff; font-size: 14px; line-height: 1.7; padding: 20px; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #1d4ed8; padding-bottom: 12px; margin-bottom: 16px; gap: 12px; }
    .hdr-brand { display: flex; align-items: center; gap: 12px; }
    .hdr img { width: 46px; height: 46px; object-fit: contain; border-radius: 9px; border: 1px solid #cbd5e1; padding: 3px; }
    .hdr h1 { font-size: 20px; font-weight: 900; color: #0f172a; }
    .hdr small { color: #475569; font-size: 12px; }
    .box { border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 14px 16px; margin-bottom: 14px; }
    .box.danger { background: #fef2f2; border-color: #ef4444; }
    .box h2 { font-size: 15.5px; font-weight: 800; margin-bottom: 8px; }
    .box.danger h2 { color: #b91c1c; }
    ul { padding-inline-start: 22px; }
    li { margin-bottom: 6px; font-weight: 600; }
    .footer { margin-top: 24px; padding-top: 12px; border-top: 1.5px dashed #94a3b8; display: flex; justify-content: space-between; font-size: 12px; color: #475569; }
    .no-print { display: flex; justify-content: flex-end; margin-bottom: 10px; }
    .no-print button { padding: 8px 16px; background: #1d4ed8; color: #fff; border: none; border-radius: 8px; font-weight: 700; cursor: pointer; }
    @media print { .no-print { display: none; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="no-print"><button onclick="window.print()">🖨️ ${isDe ? "Drucken / PDF" : (isAr ? "طباعة / حفظ PDF" : "Print / Save PDF")}</button></div>
  <div class="hdr">
    <div class="hdr-brand">
      <img src="./assets/logo-mark.png" alt="ER-Flow Triage" />
      <div>
        <h1>${escHtml(heading)}</h1>
        <small>ER-Flow Triage • ${dateStr}</small>
      </div>
    </div>
  </div>
  <div class="box">
    <h2>🩺 ${isDe ? "Diagnose / Vorstellungsgrund" : (isAr ? "التشخيص / سبب الزيارة" : "Diagnosis / Visit Reason")}</h2>
    <p style="font-size:15px;font-weight:700;">${escHtml(diagnosis || "-")}</p>
  </div>
  <div class="box danger">
    <h2>🚨 ${isDe ? "Kommen Sie SOFORT in die Notaufnahme zurück bei:" : (isAr ? "توجّه فوراً إلى الطوارئ إذا ظهر أي من العلامات التالية:" : "Return IMMEDIATELY to the Emergency Room if you notice:")}</h2>
    <ul>${redFlags.map((r) => `<li>${escHtml(r)}</li>`).join("")}</ul>
  </div>
  <div class="box">
    <h2>💊 ${isDe ? "Hinweise für zu Hause & Medikamente" : (isAr ? "تعليمات العناية المنزلية والأدوية" : "Home Care & Medication Instructions")}</h2>
    <p style="white-space:pre-wrap;">${escHtml(homeCare)}</p>
  </div>
  <div class="box">
    <h2>📅 ${isDe ? "Empfohlene Nachkontrolle" : (isAr ? "المتابعة الطبية الموصى بها" : "Recommended Follow-Up")}</h2>
    <p style="font-weight:700;">${escHtml(followUp)}</p>
  </div>
  <div class="footer">
    <span>${isDe ? "Bei lebensbedrohlichen Notfällen Notruf wählen." : (isAr ? "في الحالات الطارئة اتصل بالإسعاف فوراً (997)." : "In a life-threatening emergency, call EMS immediately.")}</span>
    <span>ER-Flow Triage • Zero-PHI</span>
  </div>
</body>
</html>`);
  win.document.close();
}
