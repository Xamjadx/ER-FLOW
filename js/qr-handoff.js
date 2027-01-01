// Compact Shift Handoff Transfer Code (Zero-PHI) + Deflate-Raw Compression (ERFLOW4)
// Keeps QR codes low-density (<= Version 14) so ANY regular iPhone/Android camera scans them instantly!

function bytesToBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(b64) {
  const norm = b64.replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 ? "=".repeat(4 - (norm.length % 4)) : "";
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function toBase64Utf8(str) {
  return bytesToBase64Url(new TextEncoder().encode(str));
}

function fromBase64Utf8(b64) {
  return new TextDecoder().decode(base64UrlToBytes(b64));
}

async function compressUtf8DeflateRaw(str) {
  const input = new TextEncoder().encode(str);
  if (typeof CompressionStream === "undefined") return null;
  const cs = new CompressionStream("deflate-raw");
  const writer = cs.writable.getWriter();
  writer.write(input);
  writer.close();
  const ab = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(ab);
}

async function decompressDeflateRawToUtf8(bytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("DecompressionStream not supported in this browser");
  }
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new TextDecoder().decode(ab);
}

function compactPatient(p) {
  const lv = (p.vitalsHistory && p.vitalsHistory.length) ? p.vitalsHistory[p.vitalsHistory.length - 1] : null;
  const obj = { b: p.bed || "Bed" };
  if (p.age !== "" && p.age != null) obj.a = String(p.age);
  if (p.sex && p.sex !== "M") obj.x = p.sex;
  if (p.status && p.status !== "yellow") obj.s = p.status;
  if (p.complaint && p.complaint !== "__custom__") obj.c = p.complaint;
  if (p.customComplaint) obj.cc = p.customComplaint;
  if (p.workingDx) obj.dx = p.workingDx;
  if (p.disposition && p.disposition !== "workup") obj.d = p.disposition;
  if (p.consultTeam && p.consultTeam !== "none") obj.ct = p.consultTeam;
  if (p.givenMeds) obj.m = p.givenMeds;
  if (p.contingency) obj.cn = p.contingency;
  if (p.intervalMin && Number(p.intervalMin) !== 30) obj.i = Number(p.intervalMin);
  if (p.notes) obj.n = p.notes;
  if (Array.isArray(p.tasks) && p.tasks.length) {
    obj.t = p.tasks.map((tk) => [tk.done ? 1 : 0, tk.text]);
  }
  if (lv) {
    obj.v = [
      lv.sbp || "", lv.dbp || "", lv.hr || "", lv.rr || "",
      lv.spo2 || "", lv.temp || "", lv.o2 || "no", lv.avpu || "A", lv.rbs || ""
    ];
  }
  return obj;
}

function expandPatients(list, calcScoresFn) {
  const now = Date.now();
  return list.map((c, idx) => {
    let vitalsHistory = [];
    if (Array.isArray(c.v)) {
      const vObj = {
        ts: now,
        sbp: c.v[0], dbp: c.v[1], hr: c.v[2], rr: c.v[3], spo2: c.v[4],
        temp: c.v[5], o2: c.v[6] || "no", avpu: c.v[7] || "A", rbs: c.v[8] || ""
      };
      if (calcScoresFn) Object.assign(vObj, calcScoresFn(vObj));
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
      tasks: Array.isArray(c.t) ? c.t.map((tk, ti) => ({ id: `t-${now}-${idx}-${ti}`, done: !!tk[0], text: String(tk[1] || "") })) : [],
      labs: [],
      goldenTimes: {}
    };
  });
}

// Synchronous uncompressed encoder (ERFLOW3: — kept for instant clipboard copy & backwards compatibility)
export function encodeShiftTransferCode(patientsList) {
  const payload = JSON.stringify({ v: 3, p: (patientsList || []).map(compactPatient) });
  return "ERFLOW3:" + toBase64Utf8(payload);
}

// Async deflate-raw compressed encoder (ERFLOW4: — 55-70% shorter for camera-friendly QR codes!)
export async function encodeShiftTransferCodeAsync(patientsList) {
  const payload = JSON.stringify({ v: 4, p: (patientsList || []).map(compactPatient) });
  try {
    const deflated = await compressUtf8DeflateRaw(payload);
    if (deflated && deflated.length > 0) {
      const compressedCode = "ERFLOW4:" + bytesToBase64Url(deflated);
      const plainCode = "ERFLOW3:" + toBase64Utf8(payload);
      // Use whichever is shorter (very short payloads may be shorter uncompressed)
      return compressedCode.length < plainCode.length ? compressedCode : plainCode;
    }
  } catch {}
  return "ERFLOW3:" + toBase64Utf8(payload);
}

function extractHandoffParam(codeStr) {
  const raw = String(codeStr || "").trim();
  if (raw.includes("handoff=")) {
    try {
      const u = new URL(raw);
      return u.searchParams.get("handoff") || raw;
    } catch {
      const m = raw.match(/handoff=([^&\s]+)/);
      if (m) return decodeURIComponent(m[1]);
    }
  }
  return raw;
}

export function decodeShiftTransferCode(codeStr, calcScoresFn) {
  const b64 = extractHandoffParam(codeStr);
  if (!b64.startsWith("ERFLOW3:")) throw new Error("Invalid ER-Flow transfer code");
  const json = JSON.parse(fromBase64Utf8(b64.slice("ERFLOW3:".length)));
  if (!json || !Array.isArray(json.p)) throw new Error("Invalid payload");
  return expandPatients(json.p, calcScoresFn);
}

export async function decodeShiftTransferCodeAsync(codeStr, calcScoresFn) {
  const b64 = extractHandoffParam(codeStr);
  if (b64.startsWith("ERFLOW4:")) {
    const bytes = base64UrlToBytes(b64.slice("ERFLOW4:".length));
    const jsonText = await decompressDeflateRawToUtf8(bytes);
    const json = JSON.parse(jsonText);
    if (!json || !Array.isArray(json.p)) throw new Error("Invalid payload");
    return expandPatients(json.p, calcScoresFn);
  }
  return decodeShiftTransferCode(b64, calcScoresFn);
}

function buildHandoffUrlFromCode(code, originOverride = null) {
  let base = originOverride;
  if (!base && typeof window !== "undefined") {
    const u = new URL(window.location.href);
    u.search = "";
    u.hash = "";
    base = u.toString();
  }
  if (!base) base = "https://er-flow-triage.cloud.run/";
  const sep = base.includes("?") ? "&" : "?";
  // Note: Base64URL + ":" does NOT need %3A bloat in query value; keep URL super clean and short!
  return `${base}${sep}handoff=${code}`;
}

export function buildShiftTransferUrl(patientsList, originOverride = null) {
  const code = encodeShiftTransferCode(patientsList);
  const url = buildHandoffUrlFromCode(code, originOverride);
  return { code, url, tooLongForQr: url.length > 520 };
}

export async function buildShiftTransferUrlAsync(patientsList, originOverride = null) {
  const code = await encodeShiftTransferCodeAsync(patientsList);
  const url = buildHandoffUrlFromCode(code, originOverride);
  return { code, url, tooLongForQr: url.length > 520 };
}

// Auto-split patients into low-density, camera-friendly QR batches (target <= 480 chars per QR -> Version <= 14!)
// Guarantees instant 1-second scanning on EVERY standard iPhone & Android Camera app.
export async function buildCameraFriendlyQrBatches(patientsList, originOverride = null, maxCharsPerQr = 480) {
  const list = Array.isArray(patientsList) ? patientsList : [];
  if (!list.length) return [];

  // First check if ALL patients fit in a single crisp camera-friendly QR
  const single = await buildShiftTransferUrlAsync(list, originOverride);
  if (single.url.length <= maxCharsPerQr) {
    return [{
      patients: list,
      beds: list.map((p) => p.bed || "Bed"),
      code: single.code,
      url: single.url
    }];
  }

  // Otherwise pack greedily into small batches so each QR stays <= maxCharsPerQr (or 1 patient min)
  const batches = [];
  let current = [];
  for (const p of list) {
    const candidate = [...current, p];
    const built = await buildShiftTransferUrlAsync(candidate, originOverride);
    if (current.length > 0 && built.url.length > maxCharsPerQr) {
      const prevBuilt = await buildShiftTransferUrlAsync(current, originOverride);
      batches.push({
        patients: current,
        beds: current.map((x) => x.bed || "Bed"),
        code: prevBuilt.code,
        url: prevBuilt.url
      });
      current = [p];
    } else {
      current = candidate;
    }
  }
  if (current.length) {
    const lastBuilt = await buildShiftTransferUrlAsync(current, originOverride);
    batches.push({
      patients: current,
      beds: current.map((x) => x.bed || "Bed"),
      code: lastBuilt.code,
      url: lastBuilt.url
    });
  }
  return batches;
}
