// Compact Shift Handoff Transfer Code (Zero-PHI) + Shareable Link / Paste Import
// Enables 2-second shift handover between outgoing and incoming ER physicians without typing.

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Utf8(b64) {
  const norm = b64.replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 ? "=".repeat(4 - (norm.length % 4)) : "";
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// Compact patient representation for short transfer strings
export function encodeShiftTransferCode(patientsList) {
  const compact = (patientsList || []).map((p) => {
    const lv = (p.vitalsHistory && p.vitalsHistory.length) ? p.vitalsHistory[p.vitalsHistory.length - 1] : null;
    return {
      b: p.bed,
      a: String(p.age ?? ""),
      x: p.sex || "M",
      s: p.status || "yellow",
      c: p.complaint || "__custom__",
      cc: p.customComplaint || "",
      dx: p.workingDx || "",
      d: p.disposition || "workup",
      ct: p.consultTeam || "none",
      m: p.givenMeds || "",
      cn: p.contingency || "",
      i: p.intervalMin || 30,
      n: p.notes || "",
      t: (p.tasks || []).map((tk) => [tk.done ? 1 : 0, tk.text]),
      v: lv ? [lv.sbp || "", lv.dbp || "", lv.hr || "", lv.rr || "", lv.spo2 || "", lv.temp || "", lv.o2 || "no", lv.avpu || "A", lv.rbs || ""] : null
    };
  });
  const payload = JSON.stringify({ v: 3, ts: Date.now(), p: compact });
  return "ERFLOW3:" + toBase64Utf8(payload);
}

export function decodeShiftTransferCode(codeStr, calcScoresFn) {
  const raw = String(codeStr || "").trim();
  let b64 = raw;
  // Support pasting either a full handoff URL (?handoff=ERFLOW3:...) or the raw code
  if (raw.includes("handoff=")) {
    try {
      const u = new URL(raw);
      b64 = u.searchParams.get("handoff") || raw;
    } catch {}
  }
  if (!b64.startsWith("ERFLOW3:")) throw new Error("Invalid ER-Flow transfer code");
  const json = JSON.parse(fromBase64Utf8(b64.slice("ERFLOW3:".length)));
  if (!json || !Array.isArray(json.p)) throw new Error("Invalid payload");
  const now = Date.now();
  return json.p.map((c, idx) => {
    let vitalsHistory = [];
    if (Array.isArray(c.v)) {
      const vObj = {
        ts: now,
        sbp: c.v[0], dbp: c.v[1], hr: c.v[2], rr: c.v[3], spo2: c.v[4],
        temp: c.v[5], o2: c.v[6] || "no", avpu: c.v[7] || "A", rbs: c.v[8] || ""
      };
      Object.assign(vObj, calcScoresFn(vObj));
      vitalsHistory = [vObj];
    }
    return {
      id: `ho-${now}-${idx}-${Math.floor(Math.random() * 1000)}`,
      bed: c.b || `Bed ${idx + 1}`,
      age: String(c.a ?? ""),
      sex: c.x === "F" ? "F" : "M",
      status: ["red", "yellow", "green", "gray"].includes(c.s) ? c.s : "yellow",
      complaint: c.c || "__custom__",
      customComplaint: c.cc || "",
      workingDx: c.dx || "",
      disposition: c.d || "workup",
      consultTeam: c.ct || "none",
      givenMeds: c.m || "",
      contingency: c.cn || "",
      intervalMin: Number(c.i) || 30,
      createdAt: now,
      updatedAt: now,
      notes: c.n || "",
      vitalsHistory,
      checkedItems: [],
      tasks: Array.isArray(c.t) ? c.t.map((tk, ti) => ({ id: `t-${now}-${idx}-${ti}`, done: !!tk[0], text: String(tk[1] || "") })) : []
    };
  });
}

export function buildShiftTransferUrl(patientsList) {
  const code = encodeShiftTransferCode(patientsList);
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("handoff", code);
  return { code, url: url.toString(), tooLongForQr: url.toString().length > 1800 };
}
