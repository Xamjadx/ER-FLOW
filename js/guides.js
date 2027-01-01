// Extracted 25 built-in bilingual ER clinical guides
export const BUILTIN_GUIDES = {
  chest_pain: {
    name: { ar: "ألم الصدر / اشتباه ACS (Chest Pain)", en: "Chest Pain / Suspected ACS" },
    redFlags: {
      ar: ["ألم ضاغط ممتد للذراع/الفك + تعرق بارد (ACS)", "ألم تمزقي حاد للظهر أو فرق ضغط بين الذراعين (Aortic Dissection)", "ضيق نفس مفاجئ + تسارع نبض + عوامل خطورة PE", "غياب أصوات التنفس من جهة + هبوط ضغط (Tension PTX)"],
      en: ["Crushing retrosternal pain radiating to arm/jaw + diaphoresis (ACS)", "Sudden tearing interscapular pain or BP differential (Aortic Dissection)", "Sudden dyspnea + tachycardia + VTE risk factors (PE)", "Unilateral absent breath sounds + hypotension (Tension Pneumothorax)"]
    },
    history: {
      ar: ["SOCRATES للألم (البداية، المكان، الإشعاع، الشدة، المدة)", "علاقته بالمجهود أو التنفس العميق (Pleuritic) أو الاستلقاء", "أعراض مصاحبة: تعرق، غثيان، ضيق نفس، خفقان، إغماء", "عوامل خطورة قلبية (DM, HTN, Smoking, Family Hx) وPE"],
      en: ["SOCRATES pain profile (onset, radiation, severity, duration)", "Exertional vs pleuritic vs positional characteristics", "Associated diaphoresis, nausea, dyspnea, palpitations, syncope", "CAD risk factors (DM, HTN, smoking, FHx) & VTE risks (Wells/PERC)"]
    },
    exam: {
      ar: ["قياس الضغط بالذراعين + فحص JVP والنبض الطرفي", "سماع القلب (S3/S4, Murmurs, Pericardial rub)", "سماع الرئتين (Crackles, Wheeze, Air entry)", "فحص جدار الصدر + فحص الساقين لعلامات DVT"],
      en: ["Bilateral BP, peripheral pulses & JVP", "Cardiac auscultation (S3/S4, new murmur, friction rub)", "Lung fields (basal crackles, wheeze, equal air entry)", "Chest wall tenderness & unilateral calf swelling (DVT)"]
    },
    ddx: ["ACS (STEMI / NSTEMI / UA)", "Pulmonary Embolism", "Aortic Dissection", "Pneumothorax", "Pericarditis / Myocarditis", "GERD / MSK"],
    orders: {
      ar: ["ECG 12-Lead خلال 10 دقائق", "High-sensitivity Troponin (0 & 2h)", "CXR Portable", "CBC + Renal + Coag + D-Dimer", "IV Access + O2 إذا SpO2 < 94%", "Aspirin 300mg (بعد استبعاد الموانع)"],
      en: ["12-Lead ECG within 10 min", "Serial hs-Troponin (0h & 2h)", "Portable CXR", "CBC + BMP + Coag + D-Dimer", "IV Access + O2 if SpO2 < 94%", "Aspirin 300mg PO (if no contraindication)"]
    }
  },
  dyspnea: {
    name: { ar: "ضيق التنفس / ربو / COPD / وذمة رئة (Dyspnea)", en: "Shortness of Breath / Asthma / COPD / APO" },
    redFlags: {
      ar: ["عدم القدرة على إكمال جملة + استخدام العضلات المساعدة", "SpO2 < 90% أو صامت الصدر (Silent Chest)", "صرير شهيقي (Stridor) أو تورم شفاه/لسان", "إرهاق تنفسي أو تغير الوعي (CO2 narcosis)"],
      en: ["Inability to speak full sentences + accessory muscle use", "SpO2 < 90% or silent chest", "Inspiratory stridor or tongue/lip swelling", "Exhaustion or altered mental status (hypercapnia)"]
    },
    history: {
      ar: ["البداية: مفاجئة (PE/PTX) أم تدريجية (HF/Pneumonia)؟", "أزيز (Wheeze)، كحة ببلغم أو دم، حمى؟", "Orthopnea / PND وتورم القدمين؟", "تاريخ Asthma/COPD/HF والالتزام بالبخاخات والمدرات"],
      en: ["Acute onset (PE/PTX) vs progressive (HF/Pneumonia)", "Wheeze, productive cough, hemoptysis, fever", "Orthopnea, PND, bilateral leg edema", "Baseline Asthma/COPD/HF, inhaler/diuretic compliance, prior intubations"]
    },
    exam: {
      ar: ["معدل التنفس والجهد والزرقة (Cyanosis)", "انحراف القصبة الهوائية وارتفاع JVP", "سماع الصدر بالكامل والقرع (Hyperresonance vs Dullness)", "تورم الساقين وحرارة الأطراف"],
      en: ["Work of breathing, RR, central cyanosis", "Tracheal position & JVP", "Full chest auscultation & percussion", "Peripheral edema & perfusion"]
    },
    ddx: ["Acute Pulmonary Edema", "Asthma / COPD Exacerbation", "Pneumonia", "Pulmonary Embolism", "Pneumothorax", "Anaphylaxis / Metabolic Acidosis"],
    orders: {
      ar: ["ABG / VBG + Lactate", "CXR Portable + ECG", "CBC + CRP + BNP + Renal", "Nebulizer (Salbutamol / Ipratropium)", "O2 Titration (88-92% COPD / >94% Others)", "IV Steroids / Furosemide / NIV حسب السبب"],
      en: ["ABG / VBG + Lactate", "Portable CXR + ECG", "CBC + CRP + BNP + BMP", "Salbutamol / Ipratropium Nebs", "Target SpO2 (88-92% COPD / >94% others)", "IV Steroids / Diuretics / NIV as indicated"]
    }
  },
  abd_pain: {
    name: { ar: "ألم البطن الحاد (Acute Abdominal Pain)", en: "Acute Abdominal Pain" },
    redFlags: {
      ar: ["بطن صلب كاللوح (Rigidity) أو ألم ارتدادي (Rebound)", "هبوط ضغط + ألم بطني/ظهري فوق 50 سنة (Ruptured AAA)", "أنثى بسن الإنجاب + ألم أسفل البطن/دوخة (Ectopic)", "ألم شديد غير متناسب مع الفحص (Mesenteric Ischemia)"],
      en: ["Board-like rigidity or generalized rebound (Peritonitis)", "Hypotension + abdominal/back pain in age > 50 (Ruptured AAA)", "Female of childbearing age + lower abd pain/syncope (Ectopic)", "Severe pain out of proportion to exam (Mesenteric Ischemia)"]
    },
    history: {
      ar: ["موقع الألم الدقيق وانتقاله (RUQ/Epigastric/RLQ/LLQ)", "علاقته بالأكل، القيء (دموي/صفراوي)، الإسهال/الإمساك وتوقف الغازات", "أعراض بولية أو نسائية + آخر دورة شهرية (LMP)", "عمليات بطن سابقة واستخدام NSAIDs"],
      en: ["Exact quadrant location & migration", "Relation to meals, bilious/bloody vomiting, obstipation", "Urinary/GYN symptoms + LMP", "Prior abdominal surgeries & NSAID use"]
    },
    exam: {
      ar: ["انتفاخ البطن والندبات الجراحية", "الجس: Guarding, Rigidity, Rebound", "علامات: Murphy's / McBurney's / Rovsing's / CVA tenderness", "أصوات الأمعاء + فحص الفتوق + نبض الأبهر البطني"],
      en: ["Distension & surgical scars", "Palpation: guarding, rigidity, rebound tenderness", "Special signs: Murphy's, McBurney's, Rovsing's, flank tenderness", "Bowel sounds, hernia orifices, pulsatile mass, PR/testicular exam PRN"]
    },
    ddx: ["Appendicitis", "Cholecystitis / Pancreatitis", "Perforated Viscus", "Bowel Obstruction", "Ectopic Pregnancy", "Ruptured AAA / Mesenteric Ischemia"],
    orders: {
      ar: ["Urine Pregnancy Test (كل أنثى بسن الإنجاب)", "CBC + LFT + Lipase + Renal + Lactate", "IV Fluids + Analgesia + Antiemetic", "ECG (لألم أعلى البطن)", "U/S Abdomen أو CT Abdomen/Pelvis", "NPO + Surgical Consult عند اللزوم"],
      en: ["Urine Beta-hCG (all females of childbearing age)", "CBC + LFT + Lipase + BMP + Lactate", "IV Fluids + IV Analgesia + Antiemetic", "ECG (for epigastric/upper abd pain)", "Abdominal U/S or CT Abdomen/Pelvis", "Keep NPO + Surgery Consult PRN"]
    }
  },
  fever_sepsis: {
    name: { ar: "الحمى واشتباه الإنتان (Fever / Sepsis)", en: "Fever / Suspected Sepsis" },
    redFlags: {
      ar: ["qSOFA ≥ 2 أو هبوط ضغط (SBP < 90 / MAP < 65)", "طفح نزفي لا يزول بالضغط (Petechiae) + تيبس رقبة", "نقص مناعة / كيماوي حديث (Febrile Neutropenia)", "ارتفاع Lactate > 2 أو قلة إدرار البول"],
      en: ["qSOFA ≥ 2 or hypotension (SBP < 90 / MAP < 65)", "Non-blanching petechial rash + meningism", "Recent chemotherapy / immunosuppression (Febrile Neutropenia)", "Lactate > 2 mmol/L or oliguria"]
    },
    history: {
      ar: ["مدة الحمى والرعشة (Rigors) وأعلى قراءة", "البحث عن البؤرة: تنفسي، بولي، هضمي، جلدي، عصبي، قساطر", "هل أخذ مضادات مؤخراً؟ وحساسية الأدوية", "الأمراض المزمنة: سكري، فشل كلوي، أورام، سفر حديث"],
      en: ["Duration of fever, rigors, max recorded temp", "Source screen: respiratory, urinary, GI, skin/foot, CNS, indwelling lines", "Recent antibiotics & drug allergies", "Comorbidities: DM, CKD, malignancy, recent travel/hospitalization"]
    },
    exam: {
      ar: ["الوعي (GCS) وتيبس الرقبة (Meningism)", "فحص الصدر والبطن والخاصرتين (CVA)", "فحص الجلد بالكامل والقدم السكرية ومواقع القساطر", "Capillary refill وبرودة الأطراف"],
      en: ["GCS & meningism signs", "Chest, abdomen, CVA tenderness", "Full skin survey (cellulitis, abscess, diabetic foot, IV/Foley sites)", "Capillary refill, mottling, extremity warmth"]
    },
    ddx: ["Sepsis / Septic Shock", "Pneumonia", "Urosepsis / Pyelonephritis", "Meningitis", "Cellulitis / Necrotizing Fasciitis", "Intra-abdominal Sepsis"],
    orders: {
      ar: ["Sepsis 6: سحب 2x Blood Cultures قبل المضاد", "VBG + Lactate", "CBC + CRP + Procalcitonin + Renal + LFT", "Urinalysis & Culture + CXR", "IV Broad-Spectrum Antibiotics خلال ساعة", "IV Crystalloid Bolus (30mL/kg عند الهبوط) + مراقبة البول"],
      en: ["Sepsis 6: 2x Blood Cultures prior to antibiotics", "VBG + Serum Lactate", "CBC + CRP + Procalcitonin + BMP + LFT", "Urinalysis/Culture + CXR", "IV Broad-Spectrum Antibiotics within 1 hr", "IV Crystalloid Bolus + Urine Output tracking"]
    }
  },
  headache: {
    name: { ar: "الصداع الحاد (Acute Headache)", en: "Acute Headache" },
    redFlags: {
      ar: ["صداع رعدي يصل للذروة بثوانٍ (Thunderclap — SAH)", "حمى + تيبس رقبة + تغير وعي أو طفح (Meningitis)", "ضعف عصبي بؤري، ازدواج رؤية، أو وذمة حليمة", "بداية جديدة فوق 50 + ألم صدغي/فك (GCA) أو حامل/أورام"],
      en: ["Thunderclap onset peaking in seconds (SAH)", "Fever + neck stiffness + AMS/rash (Meningitis)", "Focal neuro deficit, diplopia, or papilledema", "New onset > 50yo with jaw claudication (GCA) or pregnant/cancer"]
    },
    history: {
      ar: ["سرعة البداية وهل هو أسوأ صداع بحياته؟", "هل يتشابه مع صداع سابق (شقيقة) أم مختلف؟", "رهاب ضوء، قيء، حمى، تشوش رؤية، ألم عين", "إصابة رأس حديثة، مميعات دم، أو حمل/نفاس"],
      en: ["Onset speed & 'worst headache of life'?", "Similar to prior migraines or distinctly new?", "Photophobia, vomiting, fever, visual loss, red eye", "Recent trauma, anticoagulants, pregnancy/postpartum (CVST/Preeclampsia)"]
    },
    exam: {
      ar: ["GCS + الأعصاب القحفية وحدقتي العين (Pupils)", "علامات السحايا (Neck stiffness, Kernig's, Brudzinski's)", "القوة العضلية والإحساس والتوازن", "الشريان الصدغي وضغط الدم وفحص العين"],
      en: ["GCS, cranial nerves, pupils, visual fields", "Meningism (nuchal rigidity, Kernig's, Brudzinski's)", "Motor, sensory, cerebellar exam", "Temporal artery tenderness, BP, eye exam"]
    },
    ddx: ["Subarachnoid Hemorrhage", "Meningitis / Encephalitis", "ICH / Space-Occupying Lesion", "CVST", "Acute Angle-Closure Glaucoma", "Migraine / Tension"],
    orders: {
      ar: ["Non-contrast CT Brain عاجل", "CBC + Coag + Electrolytes + ESR/CRP", "IV Analgesia + Antiemetic", "Blood Cultures + Empiric Abx إذا اشتبهت Meningitis", "استشارة أعصاب / LP بعد الـ CT عند اللزوم"],
      en: ["Urgent Non-contrast CT Brain", "CBC + Coag + BMP + ESR/CRP", "IV Analgesia + Antiemetic", "Blood Cultures + Empiric IV Abx if Meningitis suspected", "Neurology consult / LP post-CT if indicated"]
    }
  },
  syncope: {
    name: { ar: "الدوخة أو الإغماء (Dizziness / Syncope)", en: "Dizziness / Syncope" },
    redFlags: {
      ar: ["إغماء أثناء المجهود أو الاستلقاء أو بلا مقدمات (Cardiac)", "ألم صدر أو خفقان قبله أو تاريخ عائلي لموت مفاجئ", "هبوط ضغط مستمر أو فقر دم شديد (GI bleed / Ectopic)", "أعراض جذع الدماغ (Diplopia, Dysarthria, Ataxia — Central)"],
      en: ["Exertional or supine syncope without prodrome (Cardiac)", "Preceding chest pain/palpitations or FHx sudden cardiac death", "Persistent hypotension or severe anemia (GI bleed / Ectopic)", "Brainstem signs: Diplopia, Dysarthria, Ataxia (Central Vertigo)"]
    },
    history: {
      ar: ["قبل الحدث: دوار غرف (Vertigo) أم زغللة وتعرق أم فجأة؟", "أثناء الحدث (شاهد عيان): تشنجات؟ عض لسان؟ سلس بول؟", "بعد الحدث: استعادة وعي فورية أم تشوش (Post-ictal)؟", "الأدوية (ضغط، مدرات، QT-prolonging) ونزيف أو حمل"],
      en: ["Prodrome: vertigo vs vasovagal lightheadedness vs sudden drop", "Witness account: tonic-clonic activity, tongue biting, incontinence", "Recovery: immediate vs post-ictal confusion", "Medications (antihypertensives, QT-prolonging), bleeding, pregnancy"]
    },
    exam: {
      ar: ["Orthostatic BP (الاستلقاء والوقوف)", "سماع القلب (خاصة نفخة Aortic Stenosis)", "فحص عصبي + HINTS Exam للدوار المستمر", "فحص الشحوب والترطيب وإصابات السقوط"],
      en: ["Orthostatic BP & HR", "Cardiac murmurs (Aortic Stenosis)", "Full neuro exam + HINTS exam if continuous vertigo", "Pallor, hydration, secondary trauma from fall"]
    },
    ddx: ["Arrhythmia / Heart Block", "Vasovagal / Orthostatic", "Aortic Stenosis / PE", "Occult Bleeding / Ectopic", "Posterior Circulation Stroke", "BPPV / Vestibular Neuritis"],
    orders: {
      ar: ["ECG 12-Lead (افحص QT, Brugada, Blocks, Ischemia)", "RBS فوري", "CBC + Electrolytes + Renal + Cardiac Monitor", "Urine Pregnancy Test للإناث", "Troponin / Echo حسب التقييم"],
      en: ["12-Lead ECG (QTc, Brugada, AV block, ischemia)", "Bedside RBS", "CBC + BMP + Continuous Telemetry", "Urine Beta-hCG (females)", "Troponin / Echo as indicated"]
    }
  },
  stroke: {
    name: { ar: "ضعف عصبي / اشتباه جلطة دماغية (Stroke / TIA)", en: "Acute Stroke / TIA" },
    redFlags: {
      ar: ["آخر وقت كان طبيعياً (LKW) أقل من 4.5 ساعة (نافذة إذابة الجلطة!)", "تدهور سريع في الوعي أو GCS ≤ 8", "هبوط السكر المقلّد للجلطة — قِس RBS فوراً!", "صداع مفاجئ شديد أو استخدام مميعات (ICH)"],
      en: ["Last Known Well (LKW) < 4.5 hours (Thrombolysis window!)", "Rapidly declining GCS or airway compromise", "Hypoglycemia stroke mimic — check bedside RBS immediately!", "Sudden severe headache or anticoagulant use (ICH)"]
    },
    history: {
      ar: ["تحديد دقيق بالساعة والدقيقة لـ Last Known Well (LKW)", "الأعراض: ضعف وجه/ذراع/ساق، ثقل لسان، بصر، اتزان", "موانع الـ tPA: نزيف سابق، جراحة حديثة، Warfarin/DOAC", "عوامل خطورة: رجفان أذيني AF، ضغط، سكري، جلطات سابقة"],
      en: ["Exact timestamp of Last Known Well (LKW)", "Deficits: facial droop, arm/leg weakness, dysarthria/aphasia, vision", "Thrombolysis contraindications: prior bleed, recent surgery, anticoagulants", "Risk factors: AFib, HTN, DM, prior stroke/TIA"]
    },
    exam: {
      ar: ["تقييم NIHSS سريع", "حماية مجرى الهواء وإبقاء المريض NPO حتى تقييم البلع", "انتظام النبض (AF؟) وضغط الدم", "فحص حدقتي العين واستجابتهما"],
      en: ["Rapid NIHSS assessment", "Airway protection & strict NPO pending swallow screen", "Pulse regularity (AFib) & accurate BP", "Pupils & visual fields"]
    },
    ddx: ["Acute Ischemic Stroke", "Intracerebral Hemorrhage", "Hypoglycemia (Mimic)", "Todd's Paralysis", "Hemiplegic Migraine", "Brain Mass / Abscess"],
    orders: {
      ar: ["RBS فوري بجانب السرير", "تفعيل كود الجلطة (Stroke Code)", "CT Brain + CT Angiography عاجل", "ECG + Monitor", "CBC + Coag (INR/PTT) + Renal + Troponin", "NPO + عدم خفض الضغط بعنف قبل الـ CT"],
      en: ["Immediate Bedside RBS", "Activate Stroke Code", "STAT Non-contrast CT Brain + CTA", "12-Lead ECG + Monitor", "CBC + Coag (INR/aPTT) + BMP + Troponin", "NPO + Avoid aggressive BP lowering prior to CT"]
    }
  },
  seizure: {
    name: { ar: "تشنجات / صرع مستمر (Seizure / Status)", en: "Seizure / Status Epilepticus" },
    redFlags: {
      ar: ["تشنج مستمر > 5 دقائق أو متكرر دون وعي (Status Epilepticus)", "نقص أكسجة أو انسداد مجرى الهواء", "حامل (Eclampsia — أعطِ Magnesium Sulfate!)", "حمى + تيبس رقبة، أو إصابة رأس، أو هبوط سكر/صوديوم"],
      en: ["Active seizure > 5 min or recurrent without recovery (Status Epilepticus)", "Hypoxia or airway obstruction", "Pregnant / Postpartum (Eclampsia — give IV MgSO4!)", "Fever + meningism, head trauma, severe hypoglycemia/hyponatremia"]
    },
    history: {
      ar: ["وصف النوبة (بؤرية أم معممة؟)، المدة، وفترة الـ Post-ictal", "أول نوبة أم مريض صرع (التزامه بالدواء ومستواه)؟", "محفزات: حمى، قلة نوم، انسحاب، إصابة، أدوية جديدة", "احتمال الحمل لدى الإناث"],
      en: ["Focal vs generalized, duration, post-ictal period", "First-ever seizure vs known epilepsy (med compliance)", "Triggers: fever, sleep deprivation, withdrawal, head trauma", "Pregnancy status in females"]
    },
    exam: {
      ar: ["ABCDE وحماية مجرى الهواء ووضعية الإفاقة", "GCS والحدقتين وعلامات بؤرية (Todd's paresis)", "عض اللسان وإصابات السقوط (الكتف/الرأس)", "علامات السحايا أو الحمى أو التسمم"],
      en: ["ABCDE, airway positioning & O2", "GCS, pupils, focal deficits (Todd's paresis)", "Tongue laceration, shoulder dislocation/head injury", "Fever, meningism, toxidrome signs"]
    },
    ddx: ["Epilepsy / Breakthrough", "Status Epilepticus", "Hypoglycemia / Hyponatremia", "CNS Infection / Stroke / ICH", "Eclampsia", "Withdrawal / Toxins"],
    orders: {
      ar: ["RBS فوري + O2 + IV Access", "IV/IM Benzodiazepine (Lorazepam/Midazolam) إذا مستمر", "VBG + Electrolytes (Na, Ca, Mg) + Renal + CBC", "ECG + Urine Pregnancy Test", "CT Brain (لأول نوبة أو إصابة أو علامة بؤرية)", "Anti-epileptic Load (Levetiracetam) إذا تكرر"],
      en: ["STAT Bedside RBS + O2 + IV Access", "IV/IM Benzodiazepine (Lorazepam/Midazolam) if active", "VBG + Electrolytes (Na, Ca, Mg) + BMP + CBC", "ECG + Urine Beta-hCG", "CT Brain (first seizure, trauma, focal deficit)", "Second-line AED load (Levetiracetam) if refractory"]
    }
  },
  gi_bleed: {
    name: { ar: "نزيف هضمي علوي/سفلي (GI Bleeding)", en: "GI Bleeding (Upper / Lower)" },
    redFlags: {
      ar: ["عدم استقرار ديناميكي (SBP < 90, HR > 110, Orthostasis)", "قيء دموي غزير أو Melena مستمرة", "تليف كبد معروف (اشتباه دوالي — Variceal Bleed)", "تغير وعي أو هبوط حاد بالهيموغلوبين"],
      en: ["Hemodynamic instability (SBP < 90, HR > 110, orthostasis)", "Massive hematemesis or ongoing brisk melena", "Known cirrhosis (Suspected Variceal Bleed)", "Altered mental status or severe anemia"]
    },
    history: {
      ar: ["نوع النزيف: Hematemesis / Coffee-ground / Melena / Hematochezia", "الكمية وعدد المرات وهل يوجد دوخة/إغماء؟", "الأدوية: NSAIDs، أسبرين، Warfarin/DOAC، ستيرويد", "تاريخ قرحة، تليف كبد، دوالي، أو جراحة أبهر سابقة"],
      en: ["Hematemesis, coffee-ground emesis, melena, or hematochezia", "Volume, frequency, presyncope/syncope", "NSAIDs, aspirin, anticoagulants (Warfarin/DOAC), steroids", "History of PUD, cirrhosis, varices, or AAA repair"]
    },
    exam: {
      ar: ["علامات الصدمة والشحوب وبرودة الأطراف", "فحص البطن (ألم، استسقاء، تضخم كبد/طحال)", "علامات تليف الكبد (Jaundice, Spider nevi, Asterixis)", "فحص الشرج (PR Exam) للتأكد من Melena/دم"],
      en: ["Shock signs, pallor, cool extremities", "Abdominal tenderness, ascites, hepatosplenomegaly", "Stigmata of chronic liver disease", "Digital rectal exam (PR) to confirm melena/blood"]
    },
    ddx: ["Peptic Ulcer Disease", "Esophageal Varices", "Mallory-Weiss Tear", "Diverticular Bleed", "GI Malignancy", "Hemorrhoids / Aortoenteric Fistula"],
    orders: {
      ar: ["2 Large-Bore IV (16-18G) + IV Fluids", "CBC + Type & Crossmatch (PRBCs) + Coag + LFT + Renal + VBG", "IV PPI (Omeprazole/Pantoprazole)", "Octreotide + IV Ceftriaxone إذا اشتبهت دوالي/تليف", "NPO + GI Consult للمنظار + عكس المميعات إذا لزم"],
      en: ["2x Large-Bore IV (16-18G) + Crystalloid Resuscitation", "CBC + Type & Crossmatch + Coag + LFT + BMP + VBG", "IV PPI Bolus & Infusion", "IV Octreotide + Ceftriaxone if cirrhosis/varices", "NPO + GI Consult + Reversal agents if anticoagulated"]
    }
  },
  trauma: {
    name: { ar: "إصابات وحوادث وكسور (Trauma / Fracture)", en: "Trauma / Polytrauma / Fracture" },
    redFlags: {
      ar: ["تهديد مجرى الهواء أو إصابة عنق (C-spine)", "نزيف خارجي غزير أو اشتباه نزيف داخلي/صدمة", "إصابة صدرية مهددة للحياة (Tension PTX / Hemothorax)", "تدهور GCS أو كسر مفتوح أو نقص تروية طرف"],
      en: ["Airway compromise or C-spine injury", "Massive external hemorrhage or hemorrhagic shock", "Life-threatening chest injury (Tension PTX / Hemothorax / Flail)", "Declining GCS, open fracture, or pulseless limb"]
    },
    history: {
      ar: ["آلية الإصابة (Mechanism): سرعة الحادث، سقوط، طعن", "فقدان وعي أو قيء أو فقدان ذاكرة بعد الحادث؟", "أماكن الألم (الرقبة، الصدر، البطن، الحوض، الأطراف)", "AMPLE: حساسية، أدوية (مميعات!)، أمراض، آخر وجبة، تفاصيل الحدث"],
      en: ["Mechanism of injury (speed, fall height, penetrating)", "Loss of consciousness, vomiting, amnesia", "Pain areas (neck, chest, abdomen, pelvis, limbs)", "AMPLE history (especially anticoagulants!)"]
    },
    exam: {
      ar: ["Primary Survey (ATLS): Airway+C-spine, Breathing, Circulation", "Disability (GCS + Pupils + تحريك الأطراف)", "Exposure (منع انخفاض الحرارة) + Log-roll للظهر", "Neurovascular status للأطراف المصابة"],
      en: ["ATLS Primary Survey (A+C-spine, B, C)", "Disability (GCS, pupils, motor movement)", "Exposure (prevent hypothermia) + Log-roll", "Distal neurovascular status of injured limbs"]
    },
    ddx: ["Hemorrhagic Shock / Solid Organ Injury", "TBI / ICH", "Pneumo/Hemothorax", "Pelvic / Long Bone Fracture", "Spinal Cord Injury"],
    orders: {
      ar: ["2 Large-Bore IV + Fluids/Blood Resuscitation", "Bedside eFAST Ultrasound", "CBC + Group & Save + Coag + Lactate", "Trauma X-rays / Pan-CT حسب الحالة", "IV Analgesia + Tetanus + TXA (خلال 3 ساعات للنزف)", "تثبيت العنق/الحوض/الكسور + Surgery/Ortho Consult"],
      en: ["2x Large-Bore IV + Fluid/Blood Resuscitation", "Bedside eFAST Ultrasound", "CBC + Type & Screen + Coag + Lactate", "Trauma Series X-rays / Pan-CT as indicated", "IV Analgesia + Tetanus + TXA (within 3h if bleeding)", "Immobilize C-spine/pelvis/fracture + Surgery/Ortho Consult"]
    }
  },
  anaphylaxis: {
    name: { ar: "رد فعل تحسسي / صدمة تحسسية (Anaphylaxis)", en: "Anaphylaxis / Angioedema" },
    redFlags: {
      ar: ["تورم اللسان/الشفاه، بحة صوت، صرير (Stridor)", "صفير صدري شديد أو نقص أكسجة", "هبوط ضغط (SBP < 90) أو دوخة/إغماء", "إصابة جهازين أو أكثر بعد مثير (جلد + تنفس/دورة/هضمي)"],
      en: ["Tongue/lip swelling, hoarse voice, inspiratory stridor", "Severe bronchospasm or hypoxia", "Hypotension (SBP < 90) or syncope", "Multi-system involvement (skin + resp/CV/GI) post-exposure"]
    },
    history: {
      ar: ["المثير المحتمل ووقت التعرض (دواء، طعام، لدغة، صبغة)", "هل استخدم EpiPen قبل الوصول؟", "تاريخ حساسية أو ربو أو حاصرات بيتا (Beta-blockers)"],
      en: ["Suspected trigger & time since exposure", "Pre-hospital EpiPen administered?", "History of allergies, asthma, ACEi, or Beta-blockers"]
    },
    exam: {
      ar: ["تقييم فوري لمجرى الهواء (اللسان، اللهاة، Stridor)", "سماع الصدر للأزيز وتقييم SpO2", "الضغط والنبض والتروية", "الجلد (Urticaria, Angioedema, Flushing)"],
      en: ["Immediate airway check (tongue, uvula, stridor)", "Chest wheeze & SpO2", "BP, HR, capillary refill", "Skin (urticaria, angioedema, flushing)"]
    },
    ddx: ["Anaphylaxis / Anaphylactic Shock", "Severe Asthma", "ACEi / Hereditary Angioedema", "Simple Urticaria", "Vasovagal Syncope"],
    orders: {
      ar: ["IM Epinephrine 0.5mg (1:1000) في الفخذ فوراً (يُكرر كل 5-15 د)", "إيقاف المثير + رفع الساقين + O2 عالي التدفق", "IV Crystalloid Bolus سريع", "Nebulized Salbutamol للأزيز", "Antihistamine + IV Hydrocortisone (مساعد بعد الأدرينالين)", "مراقبة 4-6 ساعات (خطر Biphasic reaction)"],
      en: ["IM Epinephrine 0.5mg (1:1000) anterolateral thigh STAT (q5-15m PRN)", "Remove trigger + supine/elevate legs + high-flow O2", "Rapid IV Crystalloid Bolus", "Salbutamol Nebulizer for wheeze", "H1/H2 blocker + IV Hydrocortisone (adjuncts ONLY)", "Observe minimum 4-6 hours (biphasic risk)"]
    }
  },
  glucose: {
    name: { ar: "اضطراب السكر (DKA / HHS / Hypoglycemia)", en: "Glycemic Emergency (DKA / HHS / Hypoglycemia)" },
    redFlags: {
      ar: ["هبوط سكر < 70 مع تشوش أو إغماء (أعطِ Dextrose IV فوراً!)", "تنفس كوسماول، جفاف شديد، ورائحة أسيتون (DKA)", "pH < 7.1 أو بوتاسيوم < 3.3 (لا تبدأ الإنسولين قبل تصحيح K+!)", "تغير شديد بالوعي مع سكر > 600 (HHS)"],
      en: ["RBS < 70 with AMS/seizure (Give IV Dextrose STAT!)", "Kussmaul breathing, severe dehydration, ketosis (DKA)", "pH < 7.1 or K+ < 3.3 (HOLD insulin until K+ repleted!)", "Markedly altered sensorium with RBS > 600 (HHS)"]
    },
    history: {
      ar: ["نوع السكري والجرعات وهل نسي الإنسولين؟", "المحفز (5 I's): التهاب، جلطة، نقص جرعة، كحول، حمل", "غثيان، قيء، ألم بطن، عطش وتبول شديد", "في الهبوط: نوع الدواء (Sulfonylurea؟) وآخر وجبة"],
      en: ["DM type, regimen, missed insulin doses", "Precipitants (5 I's): Infection, Infarction, Insulin omission, Intoxication, Infant/pregnancy", "Nausea, vomiting, abd pain, polyuria/polydipsia", "If hypo: Sulfonylurea use? Last meal?"]
    },
    exam: {
      ar: ["الوعي (GCS) وعلامات الجفاف", "نمط التنفس ورائحة الأسيتون", "فحص شامل لبؤرة التهاب (صدر، بطن، قدم سكري، بول)"],
      en: ["GCS & hydration status", "Respiratory pattern (Kussmaul) & acetone odor", "Thorough infection screen (lungs, abdomen, feet, urine)"]
    },
    ddx: ["DKA", "HHS", "Severe Hypoglycemia", "Sepsis", "Lactic Acidosis", "Toxic Alcohols"],
    orders: {
      ar: ["RBS + Ketones + VBG (pH, HCO3, K+, Lactate)", "للهبوط: IV D50W/D10W + إعادة RBS بعد 15 د", "لـ DKA: IV Normal Saline 1L أول ساعة + تصحيح K+", "IV Regular Insulin Infusion (فقط إذا K+ > 3.3)", "CBC + Renal + Electrolytes + ECG + Urinalysis", "خريطة سكر وبوتاسيوم كل ساعة-ساعتين"],
      en: ["RBS + Blood/Urine Ketones + VBG (pH, HCO3, K+, Lactate)", "Hypo: IV D50W/D10W + recheck RBS in 15 min", "DKA: IV NS 1L first hour + K+ replacement", "IV Regular Insulin Infusion (ONLY if K+ > 3.3)", "CBC + BMP + ECG + Urinalysis", "Hourly RBS & q2h VBG/K+ monitoring"]
    }
  },
  renal_colic: {
    name: { ar: "مغص كلوي / التهاب مسالك (Renal Colic / UTI)", en: "Renal Colic / UTI / Pyelonephritis" },
    redFlags: {
      ar: ["حمى + ألم خاصرة مع حصوة سادة (Obstructed Infected Kidney — طارئ!)", "ألم خاصرة في مريض > 50 سنة (استبعد Ruptured AAA!)", "كلية وحيدة أو ارتفاع حاد بالكرياتينين أو انقطاع بول", "ألم حاد في الخصية (Testicular Torsion)"],
      en: ["Fever + flank pain + obstructing stone (Infected Obstructed Kidney — urologic emergency!)", "First-time flank pain in age > 50 (Rule out Ruptured AAA!)", "Solitary kidney, AKI, or anuria", "Acute scrotal/testicular pain (Testicular Torsion)"]
    },
    history: {
      ar: ["ألم مغصي بالخاصرة يمتد للمغبن (Loin to groin) مع تململ", "حرقة بول، تكرار، دم بالبول، قلة إدرار", "حمى أو قشعريرة أو قيء يمنع الشرب", "تاريخ حصوات، كلية وحيدة، أو حمل"],
      en: ["Colicky loin-to-groin pain with restlessness", "Dysuria, frequency, hematuria, oliguria", "Fever, rigors, intractable vomiting", "Prior stones, solitary kidney, pregnancy"]
    },
    exam: {
      ar: ["الحرارة والضغط والنبض", "ألم بالطرق على الخاصرة (CVA tenderness)", "فحص البطن لاستبعاد AAA أو بطن جراحي", "فحص الخصيتين للذكور عند اللزوم"],
      en: ["Temp, BP, HR", "CVA tenderness", "Abdominal exam (rule out AAA / peritonitis)", "Testicular exam in males PRN"]
    },
    ddx: ["Ureteric Stone", "Pyelonephritis / Obstructed Infected Stone", "Ruptured AAA", "Ectopic / Ovarian Torsion", "Testicular Torsion", "MSK Back Pain"],
    orders: {
      ar: ["Urinalysis + Urine Pregnancy Test (للإناث)", "CBC + Renal (Cr/BUN) + CRP", "IV/IM NSAID (Ketorolac/Diclofenac) + Paracetamol + Antiemetic", "IV Fluids عند القيء/الجفاف", "Bedside Renal U/S أو Low-dose CT KUB", "استشارة مسالك عاجلة عند الحمى/الانسداد/AKI"],
      en: ["Urinalysis + Urine Beta-hCG (females)", "CBC + BMP (Cr/BUN) + CRP", "IV/IM NSAID (Ketorolac) + Paracetamol + Antiemetic", "IV Fluids if vomiting/dehydrated", "Renal U/S or Low-dose CT KUB", "Urgent Urology consult if fever/obstruction/AKI"]
    }
  },
  // ========== 12 NEW EXPANDED ER CONDITIONS ==========
  htn_emergency: {
    name: { ar: "أزمة ارتفاع ضغط الدم (Hypertensive Emergency)", en: "Hypertensive Emergency / Urgency" },
    redFlags: {
      ar: ["ضغط ≥ 180/120 مع أذية عضو هدف (End-Organ Damage)!", "ألم صدر (ACS/Dissection) أو ضيق نفس (Pulmonary Edema)", "أعراض عصبية/صداع شديد/تشنجات (Encephalopathy / Stroke / Eclampsia)", "حامل مع ضغط ≥ 160/110 + صداع/زغللة/ألم RUQ (Severe Preeclampsia)"],
      en: ["BP ≥ 180/120 with acute End-Organ Damage!", "Chest pain (ACS / Dissection) or dyspnea (Flash APO)", "Neuro deficits, severe headache, seizures (Encephalopathy / ICH)", "Pregnant with BP ≥ 160/110 + headache/visual changes/RUQ pain (Preeclampsia)"]
    },
    history: {
      ar: ["أعراض الأعضاء المستهدفة: صدر، نفس، صداع، رؤية، ضعف، بول", "الالتزام بأدوية الضغط أو التوقف المفاجئ عنها", "استخدام منبهات/كوكايين/NSAIDs أو حمل"],
      en: ["End-organ symptom screen (chest, neuro, vision, dyspnea, urine)", "Antihypertensive adherence or sudden cessation (e.g. clonidine)", "Sympathomimetics, NSAIDs, pregnancy status"]
    },
    exam: {
      ar: ["قياس الضغط بالذراعين بدقة", "فحص عصبي شامل وقاع العين (Papilledema/Hemorrhages)", "سماع القلب والرئتين (Crackles / S3)"],
      en: ["Repeat bilateral BP with proper cuff size", "Full neuro exam + fundoscopy if feasible", "Heart & lung auscultation (crackles, S3, murmur)"]
    },
    ddx: ["Hypertensive Emergency (End-Organ)", "Aortic Dissection", "Acute Pulmonary Edema / ACS", "Hypertensive Encephalopathy / ICH", "Severe Preeclampsia", "Asymptomatic Severe HTN (Urgency)"],
    orders: {
      ar: ["ECG + CXR", "CBC + Renal (Cr/K+) + Troponin + Urinalysis (Protein/RBC)", "CT Brain إذا وجدت أعراض عصبية", "للـ Emergency: IV Titratable Agent (Labetalol / Nicardipine / GTN) — خفض لا يتجاوز 20-25% أول ساعة (عدا Dissection)", "للـ Urgency بدون أذية أعضاء: راحة + إعادة دوائه الفموي بدون خفض حاد"],
      en: ["12-Lead ECG + CXR", "CBC + BMP (Cr/K+) + Troponin + Urinalysis", "CT Brain if neuro symptoms", "Emergency: IV titratable agent (Labetalol/Nicardipine/GTN) — max 20-25% drop in 1st hr (except Dissection)", "Urgency (no EOD): rest, resume/adjust PO meds, avoid rapid IV drop"]
    }
  },
  arrhythmia: {
    name: { ar: "خفقان واضطراب نبض القلب (Palpitations / Arrhythmia)", en: "Palpitations / Arrhythmia (AF / SVT / VT)" },
    redFlags: {
      ar: ["عدم استقرار (هبوط ضغط، تغير وعي، ألم صدر، وذمة رئة) → صدمة كهربائية (Cardioversion)!", "تسارع بمركب عريض (Wide-Complex Tachycardia — عاملها كـ VT حتى يثبت العكس)", "تباطؤ شديد (Symptomatic Bradycardia / Complete Heart Block)", "رجفان أذيني غير منتظم سريع مع WPW (تجنب AV blockers!)"],
      en: ["Unstable (hypotension, AMS, ischemic chest pain, APO) → Synchronized Cardioversion!", "Wide-complex tachycardia (Treat as VT until proven otherwise)", "Symptomatic bradycardia / High-grade AV block", "Irregularly irregular wide-complex AFib with WPW (AVOID AV blockers!)"]
    },
    history: {
      ar: ["وقت البدء الدقيق (مهم جداً للـ AF < 48 ساعة!)", "مفاجئ أم تدريجي؟ منتظم أم غير منتظم؟", "محفزات: كافيين، حمى، جفاف، غدة درقية، كحول، أدوية", "تاريخ قلبي ومميعات دم (Anticoagulation / CHA2DS2-VASc)"],
      en: ["Exact onset time (crucial for AFib < 48h!)", "Abrupt vs gradual, regular vs irregular", "Triggers: fever, dehydration, thyroid, caffeine, alcohol, meds", "Structural heart disease & anticoagulation status"]
    },
    exam: {
      ar: ["الضغط والتروية والوعي (تحديد الاستقرار فوراً)", "انتظام النبض وسماع القلب والرئتين", "علامات فرط الدرقية أو فقر الدم أو الجفاف"],
      en: ["Immediate hemodynamic stability check", "Pulse regularity, cardiac & lung auscultation", "Signs of hyperthyroidism, anemia, volume depletion"]
    },
    ddx: ["Atrial Fibrillation / Flutter", "SVT (AVNRT / AVRT)", "Ventricular Tachycardia", "Sinus Tachycardia (Sepsis/PE/Dehydration)", "Complete Heart Block / Sick Sinus", "Electrolyte Disturbance"],
    orders: {
      ar: ["ECG 12-Lead + Continuous Cardiac Monitor + Pads جاهزة", "Electrolytes (K+, Mg2+, Ca2+) + CBC + TSH + Troponin", "لـ SVT المستقر: Vagal (Modified Valsalva) ثم Adenosine 6mg → 12mg IV", "لـ AF المستقر: Rate control (Beta-blocker / Diltiazem) + تقييم التخثر", "للتباطؤ العرضي: Atropine 1mg IV / Transcutaneous Pacing"],
      en: ["12-Lead ECG + Defib Pads on chest if rapid/unstable", "BMP + Mg2+ + Ca2+ + CBC + TSH + Troponin", "Stable SVT: Modified Valsalva → Adenosine 6mg then 12mg IV", "Stable AFib RVR: Rate control (Metoprolol/Diltiazem) + stroke risk", "Symptomatic Bradycardia: Atropine 1mg IV / Pacing"]
    }
  },
  dvt_ali: {
    name: { ar: "تورم أو ألم حاد في الساق (DVT / Acute Limb Ischemia)", en: "Acute Leg Pain / Swelling (DVT / Acute Limb Ischemia)" },
    redFlags: {
      ar: ["علامات نقص التروية الحاد (6 Ps): ألم شديد، شحوب، غياب النبض، برودة، خدر، شلل (ALI — طارئ وعائي!)", "أعراض مصاحبة بالصدر/ضيق نفس (اشتباه PE مرافق للـ DVT)", "تورم شديد مزرق/مؤلم لكامل الطرف (Phlegmasia cerulea dolens)", "تورم وصلابة عضلية شديدة بعد إصابة (Compartment Syndrome)"],
      en: ["6 Ps of Acute Limb Ischemia: Pain, Pallor, Pulselessness, Poikilothermia, Paresthesia, Paralysis!", "Concurrent dyspnea/chest pain (Concomitant PE)", "Tense cyanotic swollen limb (Phlegmasia cerulea dolens)", "Tense compartment + pain on passive stretch (Compartment Syndrome)"]
    },
    history: {
      ar: ["بداية مفاجئة (ساعات) أم تدريجية (أيام)؟", "عوامل Wells للـ DVT: جراحة، سفر، سرطان، جبيرة، DVT سابق", "تاريخ رجفان أذيني AF أو أمراض شرايين طرفية (PAD)", "حمى أو جرح جلدي (Cellulitis)"],
      en: ["Abrupt onset (hours) vs subacute (days)", "Wells DVT criteria: surgery, immobilization, cancer, prior DVT", "History of AFib, PAD, smoking, DM", "Fever or skin break (Cellulitis)"]
    },
    exam: {
      ar: ["مقارنة النبض الطرفي بالطرفين (Femoral, Popliteal, DP, PT) + Doppler", "حرارة ولون الطرف وزمن امتلاء الشعيرات", "قياس محيط الساقين (فرق ≥ 3 سم) + الإحساس والحركة", "فحص الجلد للاحمرار والحدود (Cellulitis)"],
      en: ["Compare bilateral pulses (Fem, Pop, DP, PT) + Handheld Doppler", "Limb temperature, color, capillary refill", "Calf circumference differential (≥ 3cm) + sensory/motor check", "Erythema / warmth / demarcation (Cellulitis)"]
    },
    ddx: ["Deep Vein Thrombosis (DVT)", "Acute Limb Ischemia (ALI)", "Cellulitis", "Ruptured Baker's Cyst", "Compartment Syndrome", "Chronic Venous Insufficiency"],
    orders: {
      ar: ["لـ ALI: IV Heparin Bolus + استشارة جراحة الأوعية فوراً + CT Angiography", "لـ DVT: حساب Wells Score + D-Dimer أو Venous Duplex U/S", "CBC + Coag + Renal قبل بدء المميعات", "ECG (للبحث عن AF في حالات ALI)", "Analgesia + رفع الساق للـ DVT (وعدم رفعها في ALI!)"],
      en: ["ALI: IV Heparin Bolus + STAT Vascular Surgery + CTA", "DVT: Wells Score + D-Dimer or Venous Duplex U/S", "CBC + Coag + BMP prior to anticoagulation", "ECG (check for AFib in ALI)", "IV Analgesia (Do NOT elevate limb in ALI!)"]
    }
  },
  back_pain: {
    name: { ar: "ألم الظهر الحاد / متلازمة ذيل الفرس (Back Pain / Cauda Equina)", en: "Acute Back Pain / Cauda Equina" },
    redFlags: {
      ar: ["خدر منطقة السرج (Saddle anesthesia) + احتباس/سلس بول أو براز (Cauda Equina — طارئ!)", "ضعف حركي مترقي بالطرفين السفليين", "حمى + تعاطي حقن/التهاب (Spinal Epidural Abscess)", "عمر > 50 مع هبوط ضغط (AAA) أو تاريخ سرطان (Cord Compression)"],
      en: ["Saddle anesthesia + urinary retention/incontinence (Cauda Equina — emergency!)", "Progressive bilateral lower limb weakness", "Fever + IVDU / recent spinal procedure (Epidural Abscess)", "Age > 50 with hypotension (AAA) or cancer history (Cord Compression)"]
    },
    history: {
      ar: ["التحكم بالبول والبراز والخدر حول الشرج/الفخذ الداخلي", "امتداد الألم للساقين (Sciatica) أو ضعف المشي", "حمى، فقدان وزن، سرطان سابق، كورتيزون، أو رضوض"],
      en: ["Bowel/bladder control & perineal numbness", "Radiculopathy (sciatica) or foot drop", "Fever, weight loss, malignancy, steroid use, trauma"]
    },
    exam: {
      ar: ["فحص عصبي كامل للطرفين السفليين (القوة، الإحساس، المنعكسات، SLR)", "فحص الإحساس بمنطقة السرج وتوتر الشرج (PR tone) عند الاشتباه", "فحص البطن (AAA) + Post-void Residual Bladder Scan!"],
      en: ["Full lower limb neuro exam (power, dermatomes, reflexes, SLR)", "Perianal sensation & rectal tone if Cauda Equina suspected", "Abdominal exam (AAA) + Post-Void Residual (PVR) Bladder Scan!"]
    },
    ddx: ["Cauda Equina Syndrome", "Spinal Epidural Abscess / Discitis", "Malignant Cord Compression", "Ruptured AAA / Aortic Dissection", "Vertebral Fracture", "Lumbar Disc Herniation / MSK Strain"],
    orders: {
      ar: ["Bladder Scan لحساب البول المتبقي (PVR > 200mL علامة خطيرة!)", "Urgent MRI Whole/Lumbar Spine عند وجود أي Red Flag", "CBC + ESR + CRP + Blood Cultures إذا وجدت حمى", "استشارة جراحة مخ وأعصاب/عظام عاجلة عند الاشتباه", "مسكنات مناسبة + نصائح وعلامات رجوع للـ MSK البسيط"],
      en: ["Bedside Bladder Scan (PVR > 200mL is a major red flag!)", "STAT MRI Lumbar Spine if any Red Flag", "CBC + ESR + CRP + Blood Cultures if febrile", "Urgent Neurosurgery/Spine consult if compression suspected", "Multimodal analgesia + clear return precautions if simple MSK"]
    }
  },
  toxicology: {
    name: { ar: "التسمم والجرعات الزائدة (Toxicology / Overdose)", en: "Toxicology / Overdose / Poisoning" },
    redFlags: {
      ar: ["تثبيط تنفس أو مجرى هواء مهدد (Opioids / Sedatives)", "اتساع QRS > 100ms أو إطالة QTc على الـ ECG (TCA / Antiarrhythmics)", "تشنجات، ارتفاع حرارة شديد، أو هبوط ضغط معند", "ابتلاع مواد كاوية أو باراسيتامول بكمية سامة أو كحول سام"],
      en: ["Respiratory depression or unprotected airway (Opioids / Sedatives)", "QRS > 100ms or prolonged QTc on ECG (TCA / Na-channel blockers)", "Seizures, severe hyperthermia, or refractory shock", "Caustics, toxic Acetaminophen, or toxic alcohols"]
    },
    history: {
      ar: ["المادة بالضبط، الكمية التقريبية، ووقت الابتلاع بالساعة!", "هل كان عرضياً أم محاولة إيذاء نفس؟ وهل خلط أدوية أخرى؟", "البحث عن علب الأدوية الفارغة مع الأهل/الإسعاف"],
      en: ["Exact agent(s), estimated dose, exact time of ingestion", "Accidental vs intentional self-harm + co-ingestants", "Check pill bottles / EMS scene report"]
    },
    exam: {
      ar: ["تحديد الـ Toxidrome: الحدقتين، الحرارة، التعرق/الجفاف، أصوات الأمعاء، الوعي", "الـ ABCDE ومعدل التنفس والنبض", "فحص الفم والبلعوم (حروق كاوية) وعلامات الحقن"],
      en: ["Toxidrome screen: pupils, skin moisture, temp, bowel sounds, mental status", "ABCDE & respiratory drive", "Oropharynx (caustic burns) & track marks"]
    },
    ddx: ["Acetaminophen / Salicylate Toxicity", "Opioid / Benzodiazepine Overdose", "TCA / Antidepressant Toxicity", "Organophosphate / Cholinergic", "Sympathomimetic / Serotonin Syndrome", "Toxic Alcohols / CO Poisoning"],
    orders: {
      ar: ["ECG 12-Lead فوري (راقب QRS و QTc!) + RBS فوري", "VBG + Anion Gap + Osmolar Gap + Lactate", "Acetaminophen (4h level) + Salicylate + CBC + Renal + LFT", "الترياق النوعي: Naloxone للأفيونات / NAC للباراسيتامول / NaHCO3 لاتساع QRS / Atropine للفوسفور العضوي", "Activated Charcoal (خلال ساعة واحدة فقط مع حماية مجرى الهواء)", "التواصل مع مركز السموم + تقييم نفسي بعد الاستقرار الطبي"],
      en: ["STAT 12-Lead ECG (QRS & QTc!) + Bedside RBS", "VBG + Anion Gap + Osmolar Gap + Lactate", "Acetaminophen (4h) + Salicylate + CBC + BMP + LFT", "Specific Antidote: Naloxone / NAC / Sodium Bicarb (QRS>100) / Atropine", "Activated Charcoal (ONLY if <1h & airway protected)", "Call Poison Control + Psychiatry once medically cleared"]
    }
  },
  obgyn_emerg: {
    name: { ar: "طوارئ النساء والولادة (OB/GYN Emergency)", en: "OB/GYN Emergency (Bleeding / Ectopic / Preeclampsia)" },
    redFlags: {
      ar: ["حامل/إيجابية الحمل + ألم بطن حاد أو هبوط ضغط (Ruptured Ectopic!)", "نزيف مهبلي غزير مع دوخة/تسارع نبض (Placenta Previa / Abruption / PPH)", "حامل > 20 أسبوع مع ضغط ≥ 160/110 + صداع/زغللة/ألم RUQ/تشنج (Eclampsia)", "ألم حوضي مفاجئ حاد مع قيء (Ovarian Torsion)"],
      en: ["Positive pregnancy + acute abd pain/shock (Ruptured Ectopic!)", "Heavy vaginal bleeding + tachycardia/hypotension (Previa / Abruption / PPH)", "GA > 20w with BP ≥ 160/110 + headache/vision/RUQ pain/seizure (Eclampsia)", "Sudden severe unilateral pelvic pain + vomiting (Ovarian Torsion)"]
    },
    history: {
      ar: ["تاريخ آخر دورة (LMP)، عمر الحمل (GA)، عدد الحمول والولادات (G/P)", "كمية النزيف (عدد الفوط) والقطع الدموية، حركة الجنين", "فصيلة الدم (Rh Negative يحتاج Anti-D!)", "تاريخ حمل خارج الرحم أو عمليات قيصرية أو ضغط حمل"],
      en: ["LMP, gestational age (GA), Gravida/Para", "Bleeding volume (pads/hr), clots, fetal movements", "Blood group / Rh status (Anti-D need!)", "Prior ectopic, C-sections, preeclampsia history"]
    },
    exam: {
      ar: ["العلامات الحيوية والاستقرار الديناميكي أولاً", "فحص البطن (تصلب الرحم، ارتفاع القاع، Guarding)", "تجنب الفحص المهبلي اليدوي في نزيف النصف الثاني قبل استبعاد Placenta Previa بالسونار!", "فحص الوذمة والمنعكسات (Hyperreflexia / Clonus في تسمم الحمل)"],
      en: ["Hemodynamic stability first", "Abdominal exam (uterine tone/tenderness, fundal height, guarding)", "NO digital vaginal exam in >20w bleeding until Placenta Previa ruled out by U/S!", "Edema & deep tendon reflexes / clonus (Preeclampsia)"]
    },
    ddx: ["Ectopic Pregnancy", "Threatened / Incomplete Miscarriage", "Placenta Previa / Abruption", "Severe Preeclampsia / HELLP / Eclampsia", "Ovarian Torsion / Ruptured Cyst", "Postpartum Hemorrhage"],
    orders: {
      ar: ["Urine + Quantitative Serum Beta-hCG", "CBC + Blood Group & Rh + Type & Crossmatch + Coag", "لتسمم الحمل: LFT + Platelets + Renal + Urine Protein + IV MgSO4 + IV Labetalol", "Bedside Pelvic / Obstetric Ultrasound (تأكيد IUP وسلامة الجنين)", "2 Large-Bore IV + Fluids عند النزيف + استشارة OB/GYN عاجلة"],
      en: ["Urine & Quantitative Serum Beta-hCG", "CBC + Blood Group/Rh + Crossmatch + Coag", "Preeclampsia: LFT + Plt + Cr + Urine Protein + IV MgSO4 + IV Labetalol", "Bedside Pelvic / OB Ultrasound (confirm IUP / free fluid)", "2x Large-Bore IV + Urgent OB/GYN Consult"]
    }
  },
  peds_fever_dehyd: {
    name: { ar: "طوارئ الأطفال: حمى / تشنج حراري / جفاف (Peds Fever & Dehydration)", en: "Pediatric Fever / Febrile Seizure / Dehydration" },
    redFlags: {
      ar: ["رضيع < 3 أشهر مع حرارة ≥ 38°C (يتطلب تقييم Sepsis كامل وتنويم!)", "طفح نزفي (Petechiae)، خمول شديد، انتفاخ اليافوخ، أو بكاء ضعيف", "جفاف شديد: عيون غائرة، غياب الدموع، Cap refill > 3s، انقطاع بول", "تشنج حراري معقد (> 15 د، بؤري، أو متكرر خلال 24 ساعة)"],
      en: ["Infant < 3 months with Temp ≥ 38.0°C (Full sepsis workup!)", "Non-blanching rash, lethargy, bulging fontanelle, inconsolable/weak cry", "Severe dehydration: sunken eyes, Cap refill > 3s, anuria, tachycardia", "Complex febrile seizure (> 15 min, focal, or recurrent within 24h)"]
    },
    history: {
      ar: ["الوزن الدقيق بالكيلو (لحساب جميع الجرعات والسوائل!)", "التغذية، عدد الحفاضات المبللة، القيء (صفراوي؟)، والإسهال", "حالة التطعيمات، النشاط واللعب، ومخالطة مرضى"],
      en: ["Exact weight in kg (for all weight-based dosing!)", "Oral intake, wet diapers count, bilious vomiting, diarrhea", "Immunization status, activity level, sick contacts"]
    },
    exam: {
      ar: ["مثلث تقييم الطفل (PAT): المظهر، جهد التنفس، الدورة الدموية", "اليافوخ (للرضع)، الأذنين والحلق، الصدر، البطن، الجلد", "علامات الجفاف (الأغشية، الدموع، التورغور، Cap refill)"],
      en: ["Pediatric Assessment Triangle (Appearance, Work of Breathing, Circulation)", "Fontanelle, ENT (ears/throat), chest, abdomen, full skin check", "Dehydration signs (mucosa, tears, skin turgor, Cap refill)"]
    },
    ddx: ["Viral URTI / Gastroenteritis", "Bacterial Sepsis / Meningitis", "Pediatric UTI / Pneumonia", "Simple vs Complex Febrile Seizure", "Intussusception / Appendicitis", "DKA"],
    orders: {
      ar: ["وزن الطفل + RBS فوري عند الخمول/الجفاف", "خافض حرارة بالوزن: Paracetamol 15mg/kg أو Ibuprofen 10mg/kg (>6 أشهر)", "للجفاف الخفيف/المتوسط: ORS + Ondansetron عند القيء", "للجفاف الشديد/الصدمة: IV NS Bolus 20mL/kg وإعادة التقييم", "تحاليل (CBC, CRP, Urinalysis, Blood Culture) حسب العمر والعلامات + استشارة الأطفال"],
      en: ["Record Weight (kg) + Bedside RBS if lethargic", "Weight-based antipyretic: Paracetamol 15mg/kg or Ibuprofen 10mg/kg (>6m)", "Mild/Mod dehydration: Oral Rehydration Trial + Ondansetron PRN", "Severe dehydration/shock: IV NS 20mL/kg bolus & reassess", "Sepsis labs / Urinalysis per age protocol + Peds consult PRN"]
    }
  },
  peds_resp: {
    name: { ar: "ضيق تنفس الأطفال: خناق / التهاب قصيبات (Peds Croup / Bronchiolitis)", en: "Pediatric Respiratory Distress (Croup / Bronchiolitis)" },
    redFlags: {
      ar: ["صرير أثناء الراحة (Stridor at rest) أو سيلان لعاب مع وضعية الانحناء (Epiglottitis!)", "سحب شديد بين الأضلاع/فوق القص، نخر (Grunting)، توقف نفس (Apnea)", "SpO2 < 92%، زرقة، أو خمول/إرهاق", "رضيع صغير < 6 أسابيع أو خديج مع Bronchiolitis"],
      en: ["Stridor at rest, drooling, tripod posture (Epiglottitis — DO NOT agitate!)", "Severe retractions, grunting, head bobbing, apnea", "SpO2 < 92%, cyanosis, lethargy/exhaustion", "Young infant < 6 weeks or premature with Bronchiolitis"]
    },
    history: {
      ar: ["كحة نباحية (Barking cough — Croup) أم أزيز ورشح (Bronchiolitis/Asthma)؟", "اشتباه ابتلاع/استنشاق جسم غريب (اختناق مفاجئ)؟", "القدرة على الرضاعة/الشرب والتطعيمات"],
      en: ["Barking cough (Croup) vs wheeze/coryza (Bronchiolitis/Asthma)", "Sudden choking episode (Foreign Body Aspiration)?", "Feeding tolerance & vaccination status"]
    },
    exam: {
      ar: ["تقييم الطفل بهدوء دون تهييجه إذا اشتبهت Epiglottitis/Croup شديد!", "معدل التنفس، السحب الصدري، Stridor vs Wheeze، دخول الهواء", "الترطيب ومستوى الوعي"],
      en: ["Keep child calm (avoid throat exam if Epiglottitis suspected!)", "RR, retractions, stridor vs wheeze, bilateral air entry", "Hydration & mental status"]
    },
    ddx: ["Croup (Laryngotracheobronchitis)", "Bronchiolitis (RSV)", "Pediatric Asthma", "Foreign Body Aspiration", "Bacterial Pneumonia", "Epiglottitis / Retropharyngeal Abscess"],
    orders: {
      ar: ["O2 مرطب إذا SpO2 < 92% + شفط أنفي لطيف للـ Bronchiolitis", "للـ Croup: Dexamethasone 0.6mg/kg PO/IM + Nebulized Epinephrine إذا Stridor بالراحة (مراقبة 3-4 ساعات!)", "للـ Asthma: Salbutamol + Ipratropium Nebs + Steroids", "تجنب الفحوصات المؤلمة غير الضرورية للطفل المتوتر + استشارة الأطفال"],
      en: ["Humidified O2 if SpO2 < 92% + gentle nasal suction (Bronchiolitis)", "Croup: Dexamethasone 0.6mg/kg + Nebulized Epinephrine if stridor at rest (obs 3-4h!)", "Asthma: Salbutamol/Ipratropium Nebs + Steroids", "Minimize agitation + Pediatrics consult if moderate-severe"]
    }
  },
  ophth_emerg: {
    name: { ar: "طوارئ العيون: عين حمراء حادة / فقدان بصر (Eye Emergency)", en: "Ophthalmology Emergency (Red Eye / Vision Loss)" },
    redFlags: {
      ar: ["فقدان بصر مفاجئ غير مؤلم (CRAO / Retinal Detachment — طارئ!)", "ألم عين شديد + صداع/قيء + حدقة متوسطة ثابتة + قرنية ضبابية (Acute Glaucoma!)", "حرق كيميائي بالعين (اغسل فوراً بـ 1-2L محلول قبل أي فحص!)", "إصابة نافذة بالعين (Open Globe — لا تضغط على العين وغطّها بدرع صلب!)"],
      en: ["Sudden painless vision loss (CRAO / Retinal Detachment!)", "Severe eye pain + vomiting + mid-dilated fixed pupil + hazy cornea (Acute Glaucoma!)", "Chemical eye burn (Irrigate IMMEDIATELY with 1-2L NS before visual acuity!)", "Suspected Open Globe (DO NOT apply pressure — place rigid eye shield!)"]
    },
    history: {
      ar: ["هل تأثرت حدة الإبصار؟ وهل هناك ألم شديد أو رهاب ضوء؟", "استخدام عدسات لاصقة (خطر Pseudomonas Keratitis!)", "رضوض، لحام، مواد كيميائية، أو جراحة عين حديثة"],
      en: ["Visual acuity change, deep pain, photophobia, halos around lights", "Contact lens wear (Pseudomonas keratitis risk!)", "Trauma, metal grinding, chemical splash, recent eye surgery"]
    },
    exam: {
      ar: ["قياس حدة الإبصار (Visual Acuity — العلامة الحيوية للعين!) بعد الغسيل الكيميائي", "الحدقتين (RAPD / شكل غير منتظم)، حركة العين، الحقل البصري", "فحص صبغة Fluorescein (لخدش/قرحة القرنية) وتجنب الضغط في Open Globe"],
      en: ["Visual Acuity (Vital sign of the eye! — after irrigation in chemical burns)", "Pupils (RAPD / peaked pupil), extraocular movements, visual fields", "Fluorescein staining for abrasion/ulcer (NO tonometry if open globe!)"]
    },
    ddx: ["Acute Angle-Closure Glaucoma", "Chemical Burn", "Open Globe Injury", "Central Retinal Artery Occlusion", "Microbial Keratitis / Corneal Ulcer", "Orbital Cellulitis / Uveitis"],
    orders: {
      ar: ["للحرق الكيميائي: غسيل فوري مستمر حتى يصبح pH = 7.0-7.4", "لـ Open Globe: درع صلب + NPO + IV Antibiotics + Antiemetic + Tetanus", "لـ Acute Glaucoma: استشارة عيون عاجلة + خافضات ضغط العين (Acetazolamide + Timolol)", "استشارة عيون عاجلة لأي فقدان بصر أو إصابة قرنية مركزية"],
      en: ["Chemical Burn: Immediate copious irrigation until pH 7.0-7.4", "Open Globe: Rigid shield + NPO + IV Abx + Antiemetic + Tetanus", "Acute Glaucoma: STAT Ophth + IOP-lowering meds (Acetazolamide/Timolol)", "Urgent Ophthalmology consult for vision loss / central ulcer"]
    }
  },
  ams_delirium: {
    name: { ar: "تغير الوعي والهذيان الحاد (Altered Mental Status / Delirium)", en: "Altered Mental Status (AMS) / Delirium" },
    redFlags: {
      ar: ["GCS ≤ 8 أو عدم حماية مجرى الهواء", "هبوط السكر الحاد أو نقص الأكسجة (صححهما خلال ثوانٍ!)", "حمى + تيبس رقبة أو علامات عصبية بؤرية (Meningitis / Stroke / ICH)", "ارتفاع حرارة شديد، تسمم، أو هبوط صوديوم حاد"],
      en: ["GCS ≤ 8 or inability to protect airway", "Hypoglycemia or hypoxia (Check & fix within seconds!)", "Fever + meningism or focal neuro signs (CNS Infection / ICH)", "Severe hyperthermia, toxidrome, or severe hyponatremia"]
    },
    history: {
      ar: ["ما هو الوعي الطبيعي للمريض (Baseline) ومتى بدأ التغير؟", "AEIOU TIPS: كحول/سموم، سكري/صوديوم، التهاب، جرعة زائدة، يوريا/كبد، إصابة، صرع، جلطة", "الأدوية الجديدة (مهدئات، مضادات كولين، أفيونات) وأمراض الكبد/الكلى"],
      en: ["Patient's baseline cognition & time course of change", "AEIOU TIPS mnemonic (Alcohol/Toxins, Electrolytes/Endocrine, Infection, Overdose, Uremia/Hepatic, Trauma, Seizure, Stroke)", "New medications (sedatives, anticholinergics, opioids) & CKD/cirrhosis"]
    },
    exam: {
      ar: ["ABCDE + GCS + الحدقتين + علامات السحايا", "فحص عصبي بؤري + Asterixis (اعتلال كبدي/يوريمي)", "البحث عن إصابات رأس خفية أو بؤرة التهاب أو احتباس بول"],
      en: ["ABCDE, GCS, pupils, meningism", "Focal neuro check + Asterixis", "Check for occult head trauma, infection source, urinary retention"]
    },
    ddx: ["Hypoglycemia / Hypoxia", "Sepsis / UTI / Pneumonia (Elderly)", "Stroke / ICH / Subdural Hematoma", "Toxic / Medication-Induced", "Hyponatremia / Hepatic or Uremic Encephalopathy", "Non-convulsive Status Epilepticus"],
    orders: {
      ar: ["RBS فوري + O2 + Monitor + Thiamine IV (قبل الجلوكوز لمدمني الكحول/سوء التغذية)", "VBG + Electrolytes (Na, Ca) + Renal + LFT + Ammonia (عند تليف الكبد) + CBC + CRP", "Urinalysis + CXR + ECG", "Non-contrast CT Brain", "Naloxone تجريبي إذا اشتبهت أفيونات"],
      en: ["STAT RBS + O2 + Monitor + IV Thiamine (if malnourished/EtOH)", "VBG + BMP (Na, Ca) + LFT + Ammonia (if cirrhotic) + CBC + CRP", "Urinalysis + CXR + ECG", "Non-contrast CT Brain", "Trial IV Naloxone if opioid toxidrome suspected"]
    }
  },
  psych_emerg: {
    name: { ar: "طوارئ نفسية / هياج / خطر إيذاء النفس (Psychiatric Emergency)", en: "Psychiatric Emergency / Agitation / Self-Harm" },
    redFlags: {
      ar: ["خطة أو محاولة انتحار/إيذاء نفس أو الآخرين (تأمين الغرفة ومراقبة لصيقة!)", "تظاهر نفسي يخفي سبباً عضوياً خطيراً (Delirium / Hypoglycemia / Overdose / Head Injury)!", "هياج عنيف يهدد سلامة المريض أو الطاقم", "ارتفاع حرارة وتيبس عضلات (NMS / Serotonin Syndrome)"],
      en: ["Active suicidal/homicidal plan or attempt (Safe room + 1:1 sitter!)", "Organic mimic masquerading as psych (Delirium / Hypoglycemia / Overdose / ICH)!", "Severe agitation threatening patient/staff safety", "Fever + rigidity (NMS / Serotonin Syndrome)"]
    },
    history: {
      ar: ["تقييم السلامة (أفكار إيذاء النفس، الوسيلة، النية، محاولات سابقة)", "هل هناك تاريخ نفسي معروف والتزام بالأدوية؟", "استبعاد الأسباب العضوية وتعاطي المواد أو الانسحاب"],
      en: ["Safety assessment: SI/HI, plan, intent, access to means, prior attempts", "Known psychiatric history & medication adherence", "Screen for organic causes, substance use, or withdrawal"]
    },
    exam: {
      ar: ["العلامات الحيوية كاملة + RBS (الـ Medical Clearance أولاً!)", "فحص الحالة العقلية (MSE): المظهر، الكلام، المزاج، الهلاوس، الاستبصار", "فحص علامات إيذاء النفس أو التسمم"],
      en: ["Full vitals + Bedside RBS (Medical clearance first!)", "Mental Status Exam (MSE): appearance, speech, mood, psychosis, insight", "Check for self-harm injuries or toxidrome"]
    },
    ddx: ["Acute Psychosis / Mania", "Major Depression with Suicidality", "Delirium / Organic Psychosis", "Intoxication / Withdrawal", "Panic Attack", "NMS / Serotonin Syndrome"],
    orders: {
      ar: ["تأمين البيئة (إزالة الأدوات الحادة) + مراقب دائم (1:1 Observer)", "Medical Clearance: العلامات الحيوية + RBS + ECG (QTc قبل المهدئات!)", "تحاليل موجهة حسب الاشتباه (CBC, Electrolytes, Tox screen)", "التهدئة الكلامية أولاً، ثم تهدئة دوائية آمنة عند الضرورة (Olanzapine / Haloperidol + Lorazepam)", "استشارة الطب النفسي بعد الاستقرار الطبي"],
      en: ["Safe room (remove ligatures/sharps) + 1:1 observation", "Medical clearance: full vitals + RBS + ECG (check QTc before antipsychotics!)", "Targeted labs (CBC, BMP, Tox screen) if clinically indicated", "Verbal de-escalation first; chemical sedation only if imminent danger", "Psychiatry consult once medically cleared"]
    }
  },
  soft_tissue: {
    name: { ar: "التهاب جلدي / خراج / قدم سكري (Cellulitis / Abscess / Diabetic Foot)", en: "Soft Tissue Infection / Cellulitis / Abscess / Diabetic Foot" },
    redFlags: {
      ar: ["ألم شديد غير متناسب مع الجلد، فقاعات نزفية، فرقعة هوائية (Crepitus)، أو صدمة (Necrotizing Fasciitis — جراحة فورية!)", "قدم سكري مع نقص تروية، غرغرينا، رائحة كريهة، أو وصول القرحة للعظم (Probe-to-bone)", "التهاب حول العين مع ألم بحركة العين (Orbital Cellulitis)", "علامات إنتان جهازي (حمى شديدة، هبوط ضغط، تسارع نبض)"],
      en: ["Pain out of proportion, hemorrhagic bullae, crepitus, or shock (Necrotizing Fasciitis — STAT OR!)", "Diabetic foot with ischemia, gangrene, deep abscess, or probe-to-bone", "Periorbital swelling with painful EOM / proptosis (Orbital Cellulitis)", "Systemic sepsis signs (high fever, hypotension, tachycardia)"]
    },
    history: {
      ar: ["مدة الاحمرار وسرعة انتشاره، وهل يوجد صديد أو جرح سابق؟", "السكري، ضعف المناعة، أمراض الأوعية الطرفية، عضة حيوان/إنسان", "هل أخذ مضاداً فموياً وفشل؟ وحساسية الأدوية"],
      en: ["Duration & rate of spread, purulence, preceding wound/bite", "DM, immunosuppression, PAD, neuropathy", "Failed outpatient antibiotics & drug allergies"]
    },
    exam: {
      ar: ["رسم حدود الاحمرار بقلم (تحديد التوسع بمرور الوقت!)", "جس التموج (Fluctuance — خراج) والفرقعة الهوائية (Crepitus)", "فحص النبض الطرفي والإحساس بالقدم السكرية وحركة المفاصل المجاورة"],
      en: ["Mark erythema borders with pen to track progression!", "Palpate for fluctuance (abscess) & crepitus", "Distal pulses, sensation (diabetic foot), & adjacent joint ROM (septic arthritis)"]
    },
    ddx: ["Cellulitis", "Cutaneous Abscess", "Necrotizing Fasciitis", "Diabetic Foot Infection / Osteomyelitis", "Septic Arthritis / Gout", "DVT / Stasis Dermatitis"],
    orders: {
      ar: ["تحديد حدود الاحمرار بقلم + Bedside U/S للتمييز بين Cellulitis و Abscess", "CBC + CRP + Renal + RBS + Lactate (وBlood Cultures للحالات المتوسطة/الشديدة)", "X-ray للقدم/الطرف (للبحث عن غاز بالأنسجة أو جسم غريب أو Osteomyelitis)", "IV Broad-Spectrum Antibiotics للحالات الشديدة/القدم السكري", "I&D للخراج أو استشارة جراحة عاجلة عند الاشتباه بـ Necrotizing Fasciitis"],
      en: ["Mark skin borders + Bedside U/S (rule out drainable abscess)", "CBC + CRP + BMP + RBS + Lactate (+ Blood Cultures if systemic)", "Limb/Foot X-ray (subcutaneous gas, foreign body, osteomyelitis)", "IV Antibiotics for severe/systemic/diabetic foot infection", "I&D for abscess or STAT Surgery consult if Necrotizing Fasciitis suspected"]
    }
  }
};
