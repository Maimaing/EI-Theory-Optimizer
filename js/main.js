// Main UI controller, sim-3.0 compatible rendering, and form auto-save.
import { ENGINE } from "./engine/index.js";
import { BrowserWorkerPool } from "./worker-pool.js";
import { snapToStep, mutateParams, crossoverParams, insertEliteDistinct } from "./optimizer.js";
import { I18N } from "./i18n.js";

const EYE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const DL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';

const appState = {
  running: false,
  busy: false,
  stopRequested: false,
  pool: null,
  checkpoint: null,
  guideResult: null,
  displayedEliteIdx: 0,
  modalBuys: [],
  modalFilename: "buys.csv",
  communityRecords: [],
};

const $ = (id) => document.getElementById(id);
let currentLang = "ja";

function L() { return I18N[currentLang] || I18N.ja; }
function fmtDur(sec) { return currentLang === "en" ? ENGINE.convertTimeSim30(sec, sec < 86400) : ENGINE.formatTimeJp(sec); }

function applyLanguage(lang) {
  currentLang = lang === "en" ? "en" : "ja";
  const dict = L();
  document.documentElement.lang = currentLang;
  if ($("langSelect")) $("langSelect").value = currentLang;
  if ($("versionBadge")) $("versionBadge").textContent = dict.versionBadge;
  document.title = currentLang === "en" ? "eˣ Theory Auto-Optimizer (sim-3.0 Best Overall)" : "eˣ Theory Auto-Optimizer (sim-3.0 Best Overall 互換)";
  if ($("helpModalTitle")) $("helpModalTitle").textContent = dict.helpModalTitle;
  if ($("shareCommunityDesc")) $("shareCommunityDesc").innerHTML = dict.shareCommunityDesc;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key] !== undefined) el.textContent = dict[key];
  });

  if ($("startInput")) $("startInput").placeholder = dict.phStart;
  if ($("endInput")) $("endInput").placeholder = dict.phEnd;
  if ($("pubFilterInput")) $("pubFilterInput").placeholder = dict.phPubFilter;
  if ($("shareImportInput")) $("shareImportInput").placeholder = dict.phShareImport;

  const rm = $("rangeModeSelect");
  if (rm) Array.from(rm.options).forEach((o) => { if (dict.rangeModes[o.value]) o.textContent = dict.rangeModes[o.value]; });

  const md = $("mfDepthSelect");
  if (md) Array.from(md.options).forEach((o, i) => { if (dict.mfDepths[i]) o.textContent = dict.mfDepths[i]; });

  const el = $("evalLimitSelect");
  if (el) Array.from(el.options).forEach((o) => { if (dict.evalLimits[o.value]) o.textContent = dict.evalLimits[o.value]; });

  const tSel = $("theorySelect");
  if (tSel && tSel.options.length > 0) {
    const ogCt = tSel.querySelector('optgroup[data-group="ct"]');
    const ogMain = tSel.querySelector('optgroup[data-group="main"]');
    if (ogCt && dict.optgroupCT) ogCt.label = dict.optgroupCT;
    if (ogMain && dict.optgroupMain) ogMain.label = dict.optgroupMain;
    Array.from(tSel.options).forEach((o) => {
      const mod = ENGINE.THEORY_REGISTRY[o.value];
      if (mod) o.textContent = mod.short || o.value;
    });
  }

  const wSel = $("workerSelect");
  if (wSel && wSel.options.length > 0) {
    const hw = wSel.options.length;
    const rec = Math.max(1, Math.min(8, hw - 1));
    Array.from(wSel.options).forEach((o, idx) => { o.textContent = dict.cores(idx + 1, rec); });
    if (!appState.running && $("workerModeInfo")) $("workerModeInfo").textContent = dict.workerReady(hw, rec);
  }

  if ($("helpModalTitle")) $("helpModalTitle").textContent = dict.helpTitle;
  if ($("helpModalBody")) $("helpModalBody").innerHTML = dict.helpBody;
  if ($("ghStepsList")) $("ghStepsList").innerHTML = dict.ghSteps;

  if (appState.checkpoint) {
    renderKpis();
    renderElitesTable();
    renderSimTable();
    renderBandsAnalysis();
  }
  if ($("varModalBackdrop") && $("varModalBackdrop").classList.contains("open")) {
    renderVarModalBody();
  }
  try { localStorage.setItem("ei_ct_opt_lang", currentLang); } catch (_e) {}
}


function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function symbolGlyph(sym) {
  if (!sym || sym === "rho") return "ρ";
  if (sym === "rho_1") return "ρ₁";
  if (sym === "rho_2" || sym === "rho2") return "ρ₂";
  if (sym === "rho_3") return "ρ₃";
  return sym;
}

function parseNumInput(str, fallback) {
  const raw = String(str ?? "").trim().replace(/[,\s]/g, "").replace(/[rtρτ]+$/i, "");
  if (!raw) return fallback;
  // e388, e388.5
  let m = raw.match(/^e([+-]?\d+(?:\.\d+)?)$/i);
  if (m) {
    const exp = Number(m[1]);
    return Number.isFinite(exp) ? exp : fallback;
  }
  // 6.45e388, 1e600, 2.5E1200
  m = raw.match(/^(\d+(?:\.\d+)?)e([+-]?\d+(?:\.\d+)?)$/i);
  if (m) {
    const mant = Number(m[1]);
    const exp = Number(m[2]);
    if (!Number.isFinite(mant) || !Number.isFinite(exp) || mant <= 0) return fallback;
    return exp + Math.log10(mant);
  }
  // 388, 388.81, 0
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function getCurrentConfig() {
  const theoryId = $("theorySelect").value || "WSP";
  const mod = ENGINE.THEORY_REGISTRY[theoryId];
  const mode = $("rangeModeSelect").value;
  $("mfDepthField").style.display = theoryId === "MF" ? "" : "none";
  const isSingle = mode === "single_rho" || mode === "single_tau";
  let startTau = 0, endTau = mod.defaultTargetTau;
  if (mode === "rho") {
    const sRho = Math.max(0, parseNumInput($("startInput").value, 0));
    const eRho = Math.max(sRho + 5, parseNumInput($("endInput").value, mod.tauToRho(mod.defaultTargetTau)));
    startTau = mod.rhoToTau(sRho);
    endTau = mod.rhoToTau(eRho);
  } else if (mode === "tau") {
    startTau = Math.max(0, parseNumInput($("startInput").value, 0));
    endTau = Math.max(startTau + 5, parseNumInput($("endInput").value, mod.defaultTargetTau));
  } else if (mode === "single_rho") {
    const sRho = Math.max(0, parseNumInput($("startInput").value, 0));
    startTau = mod.rhoToTau(sRho);
    endTau = Infinity;
  } else if (mode === "single_tau") {
    startTau = Math.max(0, parseNumInput($("startInput").value, 0));
    endTau = Infinity;
  }
  const mfDepth = theoryId === "MF" ? (parseInt($("mfDepthSelect").value, 10) || 0) : 0;
  const sigma = mod.isMainTheory ? Math.max(0, Math.round(Number($("sigmaInput").value) || 0)) : 0;
  return {
    theoryId, mod, mode, isSingle, startTau, endTau, mfDepth, sigma,
    boughtVarsDelta: Number($("recoverySlider").value) || 0,
    numWorkers: Number($("workerSelect").value) || 2,
    evalLimit: Number($("evalLimitSelect").value) || 0,
  };
}

function ensurePool(numWorkers) {
  if (!appState.pool || appState.pool.numWorkers !== numWorkers) {
    if (appState.pool) appState.pool.terminate();
    appState.pool = new BrowserWorkerPool(numWorkers);
  }
  return appState.pool;
}

const FORM_STATE_KEY = "ei_ct_opt_form_state_v1";

function loadFormState() {
  try {
    const raw = localStorage.getItem(FORM_STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_e) { return null; }
}

function saveFormState() {
  try {
    const prev = loadFormState() || {};
    const perTheory = (prev.perTheory && typeof prev.perTheory === "object") ? { ...prev.perTheory } : {};
    const tid = $("theorySelect")?.value || "WSP";
    const mode = $("rangeModeSelect")?.value || "full";
    const sVal = $("startInput")?.value ?? "0";
    const eVal = $("endInput")?.value ?? "600";
    perTheory[tid] = { rangeMode: mode, startInput: sVal, endInput: eVal };
    const state = {
      theoryId: tid,
      sigma: Math.max(0, Math.round(Number($("sigmaInput")?.value) || 0)),
      mfDepth: parseInt($("mfDepthSelect")?.value, 10) || 0,
      rangeMode: mode,
      startInput: sVal,
      endInput: eVal,
      recovery: Number($("recoverySlider")?.value) || 5,
      workers: Number($("workerSelect")?.value) || 2,
      evalLimit: Number($("evalLimitSelect")?.value) || 100,
      perTheory,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(FORM_STATE_KEY, JSON.stringify(state));
  } catch (_e) {}
}

function storageKeyFor(theoryId, startTau, endTau, isSingle = false, mfDepth = 0, sigma = 0) {
  const mod = ENGINE.THEORY_REGISTRY[theoryId];
  const dSuffix = theoryId === "MF" ? `_d${mfDepth}` : (mod?.isMainTheory ? `_s${Math.max(0, Math.round(Number(sigma) || 0))}` : "");
  if (isSingle) return `ei_ct_opt_v3_single_${theoryId}${dSuffix}_${Math.round(startTau * 100)}`;
  return `ei_ct_opt_v3_${theoryId}${dSuffix}_${Math.round(startTau * 100)}_${Math.round(endTau * 100)}`;
}

function saveLocalCheckpoint() {
  if (!appState.checkpoint) return;
  try {
    const cp = appState.checkpoint;
    localStorage.setItem(storageKeyFor(cp.theoryId, cp.startTau, cp.endTau, Boolean(cp.singlePub), cp.mfDepth || 0, cp.sigma || 0), JSON.stringify({ ...cp, savedAt: new Date().toISOString() }));
  } catch (_e) {}
}

function loadLocalCheckpoint(theoryId, startTau, endTau, isSingle = false, mfDepth = 0, sigma = 0) {
  try {
    const raw = localStorage.getItem(storageKeyFor(theoryId, startTau, endTau, isSingle, mfDepth, sigma));
    return raw ? JSON.parse(raw) : null;
  } catch (_e) { return null; }
}

function clearLocalCheckpoint(theoryId, startTau, endTau, isSingle = false, mfDepth = 0, sigma = 0) {
  try { localStorage.removeItem(storageKeyFor(theoryId, startTau, endTau, isSingle, mfDepth, sigma)); } catch (_e) {}
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === "tab-" + tabName));
}

function updateRangeHints() {
  const theoryId = $("theorySelect").value || "WSP";
  const mod = ENGINE.THEORY_REGISTRY[theoryId];
  if ($("mfDepthField")) $("mfDepthField").style.display = theoryId === "MF" ? "" : "none";
  if ($("sigmaField")) $("sigmaField").style.display = mod.isMainTheory ? "" : "none";
  if (mod.isMainTheory && $("sigmaR9Hint")) {
    const sg = Math.max(0, Math.round(Number($("sigmaInput").value) || 0));
    const r9Lin = 10 ** ENGINE.getR9multiplier(sg);
    $("sigmaR9Hint").textContent = `R9: ${r9Lin >= 1000 ? ENGINE.logToExp(ENGINE.getR9multiplier(sg), 2) : r9Lin.toFixed(2)}x`;
  }
  const fullOpt = $("rangeModeSelect").querySelector('option[value="full"]');
  if (fullOpt) fullOpt.disabled = Boolean(mod.isMainTheory);
  if (mod.isMainTheory && $("rangeModeSelect").value === "full") {
    $("rangeModeSelect").value = "single_rho";
    if (!parseNumInput($("startInput").value, 0)) $("startInput").value = "300";
  }
  const mode = $("rangeModeSelect").value;
  const isSingle = mode === "single_rho" || mode === "single_tau";
  $("startInput").disabled = mode === "full";
  $("endInput").disabled = mode === "full" || isSingle;
  if (mode === "full") {
    $("startUnitLabel").textContent = "τ";
    $("endUnitLabel").textContent = "τ";
    $("startInput").value = "0";
    $("endInput").value = String(mod.defaultTargetTau);
    $("startConvHint").textContent = "e0ρ";
    $("endConvHint").textContent = `e${Math.round(mod.tauToRho(mod.defaultTargetTau))}ρ`;
  } else if (mode === "single_rho") {
    $("startUnitLabel").textContent = L().unitStartRho;
    $("endUnitLabel").textContent = L().unitMode;
    const s = Math.max(0, parseNumInput($("startInput").value, 0));
    $("endInput").value = L().singlePubOnly;
    $("startConvHint").textContent = `${ENGINE.logToExp(mod.rhoToTau(s), 2)}τ`;
    $("endConvHint").textContent = L().maximizeTauH;
  } else if (mode === "single_tau") {
    $("startUnitLabel").textContent = L().unitStartTau;
    $("endUnitLabel").textContent = L().unitMode;
    const s = Math.max(0, parseNumInput($("startInput").value, 0));
    $("endInput").value = L().singlePubOnly;
    $("startConvHint").textContent = `${ENGINE.logToExp(mod.tauToRho(s), 2)}ρ`;
    $("endConvHint").textContent = L().maximizeTauH;
  } else if (mode === "rho") {
    $("startUnitLabel").textContent = "ρ";
    $("endUnitLabel").textContent = "ρ";
    const s = Math.max(0, parseNumInput($("startInput").value, 0));
    const e = Math.max(s + 5, parseNumInput($("endInput").value, mod.tauToRho(mod.defaultTargetTau)));
    $("startConvHint").textContent = `${ENGINE.logToExp(mod.rhoToTau(s), 2)}τ`;
    $("endConvHint").textContent = `${ENGINE.logToExp(mod.rhoToTau(e), 2)}τ`;
  } else {
    $("startUnitLabel").textContent = "τ";
    $("endUnitLabel").textContent = "τ";
    const s = Math.max(0, parseNumInput($("startInput").value, 0));
    const e = Math.max(s + 5, parseNumInput($("endInput").value, mod.defaultTargetTau));
    $("startConvHint").textContent = `${ENGINE.logToExp(mod.tauToRho(s), 2)}ρ`;
    $("endConvHint").textContent = `${ENGINE.logToExp(mod.tauToRho(e), 2)}ρ`;
  }
}

function setStatus(state, text) {
  $("statusDot").className = "dot" + (state === "running" ? " running" : state === "paused" ? " paused" : "");
  $("statusText").textContent = text;
}

function setControlsLocked(locked, isOptimizing = false) {
  $("btnStart").disabled = locked;
  $("btnPause").disabled = !locked;
  $("btnPause").textContent = (locked && !isOptimizing) ? L().btnForceStop : L().btnPause;
  $("btnBaselineOnly").disabled = locked;
  $("btnReset").disabled = locked;
  $("theorySelect").disabled = locked;
  $("mfDepthSelect").disabled = locked;
  if ($("sigmaInput")) $("sigmaInput").disabled = locked;
}

function downloadTextFile(content, filename, mime = "text/csv;charset=utf-8") {
  const bom = filename.endsWith(".csv") ? "\uFEFF" : "";
  const blob = new Blob([bom + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeVarBuyCsv(buys) {
  const lines = ["type,variable,level,cost,timeStamp"];
  for (const b of buys) {
    if (b.type === "sep" || b.variable === "---") lines.push(`"sep","---",0,0,0`);
    else lines.push(`"${b.type || "buy"}","${b.variable}",${b.level},${ENGINE.logToExp(b.cost, 2)}${symbolGlyph(b.symbol)},${ENGINE.convertTimeSim30(b.timeStamp, true)}`);
  }
  return lines.join("\n");
}

function renderVarModalBody() {
  const showBuy = $("fltBuy").checked;
  const showMs = $("fltMs").checked;
  const showCoast = $("fltCoast").checked;
  const showReset = $("fltReset").checked;

  const filtered = appState.modalBuys.filter((b) => {
    const t = b.type || "buy";
    if (t === "sep") return true;
    if (t === "ms") return showMs;
    if (t === "coast") return showCoast;
    if (t === "reset") return showReset;
    return showBuy;
  });

  const tbody = $("varModalTableBody");
  tbody.innerHTML = "";
  $("modalRowCount").textContent = L().modalRows(filtered.filter((b) => b.type !== "sep").length);

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="padding:1.2rem; opacity:0.8;">${L().modalEmpty}</td></tr>`;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const b of filtered) {
    const tr = document.createElement("tr");
    const t = b.type || "buy";
    if (t === "ms") tr.className = "row-ms";
    else if (t === "coast") tr.className = "row-coast";
    else if (t === "reset") tr.className = "row-reset";
    else if (t === "sep") tr.className = "row-sep";

    if (t === "sep") {
      tr.innerHTML = `<td colspan="4">--- ${b.pubLabel || "Next Pub"} ---</td>`;
    } else {
      tr.innerHTML = `<td>${b.variable}</td><td>${b.level}</td><td>${ENGINE.logToExp(b.cost, 2)}<span style="margin-left:0.15em">${symbolGlyph(b.symbol)}</span></td><td>${ENGINE.convertTimeSim30(b.timeStamp, true)}</td>`;
    }
    frag.appendChild(tr);
  }
  tbody.appendChild(frag);
}

function openVarModal(buys, title, sub, filename) {
  appState.modalBuys = buys || [];
  appState.modalFilename = filename;
  $("varModalTitle").textContent = title;
  $("varModalSub").textContent = sub;
  renderVarModalBody();
  $("varModalBackdrop").classList.add("open");
}

function renderKpis() {
  const cp = appState.checkpoint;
  if (!cp) return;
  const mod = ENGINE.THEORY_REGISTRY[cp.theoryId];
  const best = cp.elites[0];
  if (cp.singlePub) {
    const baseRate = cp.baselineTauH || 0;
    const bestRate = best ? (best.tauH || 0) : baseRate;
    const gain = bestRate - baseRate;
    const gainPct = baseRate > 0 ? (gain / baseRate) * 100 : 0;
    $("kpiLabel1").textContent = L().kpiBaseRate;
    $("kpiLabel2").textContent = L().kpiBestRate;
    $("kpiLabel3").textContent = L().kpiGainRate;
    $("kpiBaseline").textContent = `${ENGINE.formatNumber(baseRate, 5)} τ/h`;
    $("kpiBaselinePub").textContent = `Time: ${ENGINE.convertTimeSim30(cp.baselineTotalSec, true)} / Δτ: ${ENGINE.logToExp(cp.baselineDeltaTau || 0, 2)}`;
    $("kpiBest").textContent = `${ENGINE.formatNumber(bestRate, 5)} τ/h`;
    $("kpiBestPub").textContent = `Time: ${ENGINE.convertTimeSim30(best ? best.totalTimeSec : cp.baselineTotalSec, true)} / Multi: ${ENGINE.formatNumber(best ? (best.pubMulti || 1) : 1, 4)}`;
    $("kpiSaved").textContent = gain > 1e-6 ? `+${gainPct.toFixed(2)}%` : `+0.00% (${L().waitingUpdate})`;
    $("kpiSavedPct").textContent = `${ENGINE.formatNumber(baseRate, 4)} → ${ENGINE.formatNumber(bestRate, 4)} τ/h`;
  } else {
    const baseSec = cp.baselineTotalSec;
    const bestSec = best ? best.totalTimeSec : baseSec;
    const savedSec = baseSec - bestSec;
    const savedPct = baseSec > 0 ? (savedSec / baseSec) * 100 : 0;
    $("kpiLabel1").textContent = L().kpiBaseTime;
    $("kpiLabel2").textContent = L().kpiBestTime;
    $("kpiLabel3").textContent = L().kpiSavedTime;
    $("kpiBaseline").textContent = ENGINE.convertTimeSim30(baseSec);
    $("kpiBaselinePub").textContent = `Pub: ${cp.baselinePubCount}${L().pubsUnit}${cp.startTau === 0 && cp.endTau === 600 ? ` / sim-3.0 ${L().targetLbl}: ${mod.benchmarkLabel}` : ""}`;
    $("kpiBest").textContent = ENGINE.convertTimeSim30(bestSec);
    $("kpiBestPub").textContent = `Pub: ${best ? best.pubCount : cp.baselinePubCount}${L().pubsUnit} (${fmtDur(bestSec)})`;
    $("kpiSaved").textContent = savedSec > 0.5 ? `-${fmtDur(savedSec)}` : `0s (${L().waitingUpdate})`;
    $("kpiSavedPct").textContent = `${L().improvePct}: ${savedPct > 0 ? "-" : ""}${Math.abs(savedPct).toFixed(3)}%`;
  }
  $("kpiEvals").textContent = `${cp.stats.fastEvals} ${L().patterns}`;
  $("kpiStatsSub").textContent = L().statsSub(cp.stats.prunedCount, cp.stats.preciseChecks, cp.stats.skippedDuplicates);
  $("eliteCountBadge").textContent = String(cp.elites.length);
}

function renderElitesTable() {
  const cp = appState.checkpoint;
  const tbody = $("elitesTableBody");
  tbody.innerHTML = "";
  if (!cp || !cp.elites.length) return;
  const mod = ENGINE.THEORY_REGISTRY[cp.theoryId];
  $("eliteColMetric").textContent = cp.singlePub ? L().colMetricSingle : L().colMetricChain;
  $("eliteColSub").textContent = cp.singlePub ? L().colSubSingle : L().colSubChain;
  cp.elites.forEach((e, idx) => {
    const tr = document.createElement("tr");
    if (cp.singlePub) {
      const baseRate = cp.baselineTauH || 0;
      const rate = e.tauH || 0;
      const diff = rate - baseRate;
      const diffPct = baseRate > 0 ? (diff / baseRate) * 100 : 0;
      const diffText = diff > 1e-6 ? `+${diffPct.toFixed(2)}%` : diff < -1e-6 ? `${diffPct.toFixed(2)}%` : L().sameAsBase;
      tr.innerHTML = `
        <td>#${idx + 1}</td>
        <td>${ENGINE.formatNumber(rate, 5)} τ/h</td>
        <td style="color:${diff > 1e-6 ? "var(--green)" : "inherit"}; font-weight:700;">${diffText}</td>
        <td>${ENGINE.convertTimeSim30(e.totalTimeSec, true)} / ${ENGINE.formatNumber(e.pubMulti || 1, 4)}</td>
        <td style="white-space:normal; min-width:260px;">${mod.formatParamsSummary(e.params)}</td>
        <td><button class="btn btn-sm ${idx === appState.displayedEliteIdx ? "btn-accent" : ""}" data-select-elite="${idx}">${idx === appState.displayedEliteIdx ? L().showing : L().showInGuide}</button></td>
      `;
    } else {
      const diff = cp.baselineTotalSec - e.totalTimeSec;
      const diffText = diff > 0.5 ? `-${fmtDur(diff)}` : diff < -0.5 ? `+${fmtDur(-diff)}` : L().sameAsBase;
      tr.innerHTML = `
        <td>#${idx + 1}</td>
        <td>${ENGINE.convertTimeSim30(e.totalTimeSec)}</td>
        <td style="color:${diff > 0.5 ? "var(--green)" : "inherit"}; font-weight:700;">${diffText}</td>
        <td>${e.pubCount}${L().pubsUnit}</td>
        <td style="white-space:normal; min-width:260px;">${mod.formatParamsSummary(e.params)}</td>
        <td><button class="btn btn-sm ${idx === appState.displayedEliteIdx ? "btn-accent" : ""}" data-select-elite="${idx}">${idx === appState.displayedEliteIdx ? L().showing : L().showInGuide}</button></td>
      `;
    }
    tbody.appendChild(tr);
  });
}

function renderSimTable() {
  const guide = appState.guideResult;
  const cp = appState.checkpoint;
  const tbody = $("simTableBody");
  tbody.innerHTML = "";
  if (!guide || !cp) return;

  const filterText = $("pubFilterInput").value.trim().toLowerCase();
  const onlyUpdated = Boolean($("pubUpdatedOnlyChk")?.checked);
  const pubs = guide.pubs || [];
  const basePubs = (!cp.singlePub && Array.isArray(cp.baselinePubs)) ? cp.baselinePubs : null;

  const isPubUpdated = (p) => {
    if (!basePubs) return false;
    const bp = basePubs[p.pubNo - 1];
    if (!bp) return true;
    if ((p.stratLabel || cp.theoryId) !== (bp.stratLabel || cp.theoryId)) return true;
    if (Math.abs((p.pubRho || 0) - (bp.pubRho || 0)) > 0.02) return true;
    if (Math.abs((p.startRho || 0) - (bp.startRho || 0)) > 0.02) return true;
    if (Math.abs((p.pubTime || 0) - (bp.pubTime || 0)) > 1.0) return true;
    if (Math.abs((p.tauH || 0) - (bp.tauH || 0)) > 1e-4) return true;
    return false;
  };

  const updatedFlags = pubs.map(isPubUpdated);
  const updatedTotal = updatedFlags.filter(Boolean).length;
  if ($("pubUpdatedOnlyWrap")) {
    $("pubUpdatedOnlyWrap").style.display = (!cp.singlePub && updatedTotal > 0) ? "" : "none";
    if (updatedTotal === 0 && $("pubUpdatedOnlyChk")) $("pubUpdatedOnlyChk").checked = false;
  }

  const filtered = pubs.filter((p, idx) => {
    if (onlyUpdated && updatedTotal > 0 && !updatedFlags[idx]) return false;
    if (!filterText) return true;
    return `#${p.pubNo} ${p.pubNo} ${ENGINE.logToExp(p.startRho, 2)} ${ENGINE.logToExp(p.pubRho, 2)} ${p.stratLabel}`.toLowerCase().includes(filterText);
  });

  const updSuffix = updatedTotal > 0 ? L().updatedCountSuffix(updatedTotal) : "";
  $("guideRowCount").textContent = L().showingPubs(filtered.length, pubs.length) + updSuffix;

  const frag = document.createDocumentFragment();
  for (const p of filtered) {
    const isUpd = isPubUpdated(p);
    const bp = basePubs ? basePubs[p.pubNo - 1] : null;
    const msCount = (p.boughtVars || []).filter((b) => b.type === "ms").length;
    const msTag = msCount > 0 ? `<span class="ms-pill">MS×${msCount}</span>` : "";
    const updTag = isUpd ? `<span class="pub-upd-pill">${escapeHtml(L().pubUpdatedPill)}</span>` : "";
    const tr = document.createElement("tr");
    if (isUpd) {
      tr.className = "pub-updated";
      if (bp) {
        tr.title = `Baseline: ${bp.stratLabel} | ${ENGINE.logToExp(bp.pubRho, 2)}ρ | ${ENGINE.formatNumber(bp.tauH, 5)} τ/h | ${ENGINE.convertTimeSim30(bp.pubTime, true)}`;
      }
    }
    tr.innerHTML = `
      <td>${p.pubNo}</td>
      <td>${cp.theoryId}</td>
      <td>${ENGINE.logToExp(p.startRho, 2)}</td>
      <td>${ENGINE.logToExp(p.pubRho, 2)}</td>
      <td>${ENGINE.logToExp(p.deltaTau, 2)}</td>
      <td>${ENGINE.formatNumber(p.pubMulti, 5)}</td>
      <td>${p.stratLabel || cp.theoryId}${msTag}${updTag}</td>
      <td>${p.tauH === 0 ? "0" : ENGINE.formatNumber(p.tauH, 5)}</td>
      <td>${ENGINE.convertTimeSim30(p.pubTime, true)}</td>
      <td class="varBuyCell">
        <div class="varBuyActions">
          <button class="icon-btn" title="${L().tipViewPubBuys}" data-view-pub="${p.pubNo}">${EYE_SVG}</button>
          <button class="icon-btn" title="${L().tipDlPubCsv}" data-dl-pub="${p.pubNo}">${DL_SVG}</button>
        </div>
      </td>
    `;
    frag.appendChild(tr);
  }

  const singleP = pubs[0];
  const totalDeltaTau = cp.singlePub ? (singleP ? singleP.deltaTau : 0) : Math.max(0, cp.endTau - cp.startTau);
  const avgRate = cp.singlePub ? (singleP ? singleP.tauH : 0) : (guide.totalTimeSec > 0 ? totalDeltaTau / (guide.totalTimeSec / 3600) : 0);

  const labelRow = document.createElement("tr");
  labelRow.className = "summary-label-row";
  labelRow.innerHTML = cp.singlePub
    ? `<td colspan="4">Single Sim Summary (1 Pub)</td><td>ΔTau</td><td colspan="2"></td><td>τ/h</td><td>Pub Time</td><td style="text-align:center;">Var Buys</td>`
    : `<td colspan="4">Chain Summary (${pubs.length} Pubs)</td><td>ΔTau Total</td><td colspan="2"></td><td>Average τ/h</td><td>Total Time</td><td style="text-align:center;">Total Buys</td>`;

  const valRow = document.createElement("tr");
  valRow.className = "summary-val-row";
  const rangeDesc = cp.singlePub && singleP
    ? `${ENGINE.logToExp(singleP.startRho, 2)}ρ → ${ENGINE.logToExp(singleP.pubRho, 2)}ρ`
    : `${ENGINE.logToExp(cp.startTau, 2)}τ → ${ENGINE.logToExp(cp.endTau, 2)}τ`;
  valRow.innerHTML = `
    <td colspan="4">${rangeDesc}</td>
    <td>${ENGINE.logToExp(totalDeltaTau, 2)}</td>
    <td colspan="2"></td>
    <td>${ENGINE.formatNumber(avgRate, 5)}</td>
    <td>${ENGINE.convertTimeSim30(guide.totalTimeSec, Boolean(cp.singlePub))}</td>
    <td class="varBuyCell"><div class="varBuyActions">
      <button class="icon-btn" title="${L().tipViewAllBuys}" data-view-all="1">${EYE_SVG}</button>
      <button class="icon-btn" title="${L().tipDlAllCsv}" data-dl-all="1">${DL_SVG}</button>
    </div></td>`;

  frag.appendChild(labelRow);
  frag.appendChild(valRow);
  tbody.appendChild(frag);
}

function renderBandsAnalysis() {
  const container = $("bandsContainer");
  container.innerHTML = "";
  const guide = appState.guideResult;
  const cp = appState.checkpoint;
  if (!guide || !cp || !guide.pubs?.length) return;
  if (cp.singlePub) {
    const p = guide.pubs[0];
    container.innerHTML = `<p style="font-size:0.84rem; color:var(--text-muted); margin:0.5rem 0;">${L().bandSingleNote(ENGINE.logToExp(p.startRho, 2), ENGINE.logToExp(p.pubRho, 2), ENGINE.formatNumber(p.tauH, 5))}</p>`;
    return;
  }

  const mod = ENGINE.THEORY_REGISTRY[cp.theoryId];
  const span = cp.endTau - cp.startTau;
  const bandSize = span >= 200 ? 50 : Math.max(10, Math.round(span / 5));
  const bands = [];
  for (let t = cp.startTau; t < cp.endTau - 1e-6; t += bandSize) {
    bands.push({ startTau: t, endTau: Math.min(cp.endTau, t + bandSize), sec: 0, pubs: 0 });
  }
  for (const p of guide.pubs) {
    const idx = Math.min(bands.length - 1, Math.max(0, Math.floor((p.endTau - cp.startTau - 1e-6) / bandSize)));
    bands[idx].sec += p.pubTime;
    bands[idx].pubs++;
  }
  const total = Math.max(1, guide.totalTimeSec);
  const maxSec = Math.max(1, ...bands.map((b) => b.sec));

  for (const b of bands) {
    const pct = (b.sec / total) * 100;
    const barW = (b.sec / maxSec) * 100;
    const sRho = Math.round(mod.tauToRho(b.startTau));
    const eRho = Math.round(mod.tauToRho(b.endTau));
    const row = document.createElement("div");
    row.className = "band-row";
    row.innerHTML = `
      <div><strong>1e${Math.round(b.startTau)} → 1e${Math.round(b.endTau)}τ</strong><br /><span style="font-size:0.72rem; color:var(--text-muted);">(e${sRho}ρ → e${eRho}ρ / ${b.pubs}Pub)</span></div>
      <div class="band-bar-wrap"><div class="band-bar-fill" style="width:${barW.toFixed(1)}%"></div></div>
      <div style="font-family:monospace; font-weight:700;">${ENGINE.convertTimeSim30(b.sec)} <span style="color:var(--text-muted);">(${pct.toFixed(1)}%)</span></div>
      <div><button class="btn btn-sm btn-accent" data-focus-rho="${sRho}:${eRho}">${L().bandFocusBtn}</button></div>
    `;
    container.appendChild(row);
  }
}

async function buildGuideForElite(eliteIdx = 0) {
  const cp = appState.checkpoint;
  if (!cp || !cp.elites[eliteIdx]) return;
  appState.displayedEliteIdx = eliteIdx;
  const cfg = getCurrentConfig();
  const target = cp.elites[eliteIdx];
  const pool = ensurePool(cfg.numWorkers);
  const res = await pool.runGuide(cp.theoryId, target.params, cp.startTau, cp.endTau, cfg.boughtVarsDelta, Boolean(cp.singlePub), cp.sigma || 0);
  appState.guideResult = res;
  const mod = ENGINE.THEORY_REGISTRY[cp.theoryId];
  const scoreText = cp.singlePub
    ? `${ENGINE.formatNumber(res.tauH || 0, 5)} τ/h / ${ENGINE.convertTimeSim30(res.totalTimeSec, true)}`
    : ENGINE.convertTimeSim30(res.totalTimeSec);
  $("activeStratLabel").textContent = `#${eliteIdx + 1} (${scoreText}) — ${mod.formatParamsSummary(target.params)}`;
  renderSimTable();
  renderElitesTable();
  renderBandsAnalysis();
}

async function ensureBaselineCheckpoint(forceFresh = false) {
  const cfg = getCurrentConfig();
  if (!forceFresh) {
    const saved = loadLocalCheckpoint(cfg.theoryId, cfg.startTau, cfg.endTau, cfg.isSingle, cfg.mfDepth, cfg.sigma);
    if (saved && saved.elites && saved.elites.length > 0) {
      if (!saved.singlePub && !saved.baselinePubs) {
        const pool0 = ensurePool(cfg.numWorkers);
        const bp0 = cfg.theoryId === "MF" ? { ...cfg.mod.getDefaultParams(), resetDepth: cfg.mfDepth } : cfg.mod.getDefaultParams();
        const br0 = await pool0.runGuide(cfg.theoryId, bp0, cfg.startTau, cfg.endTau, 0, false, cfg.sigma);
        saved.baselinePubs = (br0.pubs || []).map((p) => ({
          pubNo: p.pubNo, startRho: p.startRho, pubRho: p.pubRho, deltaTau: p.deltaTau,
          stratLabel: p.stratLabel || cfg.theoryId, tauH: p.tauH || 0, pubTime: p.pubTime || 0,
        }));
      }
      appState.checkpoint = saved;
      renderKpis();
      await buildGuideForElite(0);
      return saved;
    }
  }

  const pool = ensurePool(cfg.numWorkers);
  const baseParams = cfg.theoryId === "MF" ? { ...cfg.mod.getDefaultParams(), resetDepth: cfg.mfDepth } : cfg.mod.getDefaultParams();
  const basePrecise = await pool.runGuide(cfg.theoryId, baseParams, cfg.startTau, cfg.endTau, cfg.boughtVarsDelta, cfg.isSingle, cfg.sigma);

  const cp = {
    theoryId: cfg.theoryId,
    mfDepth: cfg.mfDepth,
    sigma: cfg.sigma,
    singlePub: cfg.isSingle,
    startTau: cfg.startTau,
    endTau: cfg.isSingle ? null : cfg.endTau,
    baselineTotalSec: basePrecise.totalTimeSec,
    baselinePubCount: basePrecise.pubCount,
    baselineTauH: basePrecise.tauH || 0,
    baselineDeltaTau: basePrecise.deltaTau || 0,
    baselinePubs: cfg.isSingle ? null : (basePrecise.pubs || []).map((p) => ({
      pubNo: p.pubNo,
      startRho: p.startRho,
      pubRho: p.pubRho,
      deltaTau: p.deltaTau,
      stratLabel: p.stratLabel || cfg.theoryId,
      tauH: p.tauH || 0,
      pubTime: p.pubTime || 0,
    })),
    fastBestTotal: basePrecise.totalTimeSec,
    fastBestCheckpoints: basePrecise.checkpoints,
    elites: [{
      params: baseParams,
      totalTimeSec: basePrecise.totalTimeSec,
      pubCount: basePrecise.pubCount,
      tauH: basePrecise.tauH || 0,
      deltaTau: basePrecise.deltaTau || 0,
      pubRho: basePrecise.pubRho || 0,
      pubMulti: basePrecise.pubMulti || 1,
    }],
    testedKeys: [cfg.mod.getEffectiveParamsKey(baseParams)],
    stats: { fastEvals: 1, prunedCount: 0, preciseChecks: 1, skippedDuplicates: 0 },
  };

  appState.checkpoint = cp;
  appState.guideResult = basePrecise;
  appState.displayedEliteIdx = 0;
  saveLocalCheckpoint();
  renderKpis();
  const scoreText = cfg.isSingle
    ? `${ENGINE.formatNumber(basePrecise.tauH || 0, 5)} τ/h / ${ENGINE.convertTimeSim30(basePrecise.totalTimeSec, true)}`
    : ENGINE.convertTimeSim30(basePrecise.totalTimeSec);
  $("activeStratLabel").textContent = `#1 (${scoreText}) — ${cfg.mod.formatParamsSummary(baseParams)}`;
  renderSimTable();
  renderElitesTable();
  renderBandsAnalysis();
  return cp;
}

async function runBaselineAction(forceFresh = false) {
  if (appState.running || appState.busy) return;
  appState.busy = true;
  setControlsLocked(true, false);
  const cfg = getCurrentConfig();
  setStatus("running", L().calcBaseStatus(cfg.theoryId));
  try {
    await ensureBaselineCheckpoint(forceFresh);
    setStatus("idle", L().readyStatus(cfg.theoryId));
  } catch (err) {
    if (err && err.isAbort) {
      setStatus("idle", L().stAborted);
      showToast(L().toastAborted);
    } else {
      throw err;
    }
  } finally {
    appState.busy = false;
    setControlsLocked(false, false);
  }
}

async function startOptimization() {
  if (appState.running || appState.busy) return;
  appState.running = true;
  appState.stopRequested = false;
  setControlsLocked(true, true);

  const cfg = getCurrentConfig();
  setStatus("running", L().stCheckBase(cfg.theoryId));
  let cp;
  try {
    cp = await ensureBaselineCheckpoint(false);
  } catch (err) {
    appState.running = false;
    setControlsLocked(false, false);
    if (err && err.isAbort) {
      setStatus("idle", L().stAborted);
      showToast(L().toastAborted);
      return;
    }
    throw err;
  }
  const pool = ensurePool(cfg.numWorkers);

  $("workerModeInfo").textContent = pool.usingWorkers
    ? L().workerRunning(cfg.numWorkers)
    : L().workerCompat;

  const testedSet = new Set(cp.testedKeys || []);
  const paramSpace = cfg.mod.getParamSpace();
  const seedList = cfg.theoryId === "MF" ? cfg.mod.getSeedParamsList().map((p) => ({ ...p, resetDepth: cfg.mfDepth })) : cfg.mod.getSeedParamsList();
  const batchSize = Math.max(cfg.numWorkers * 2, 6);
  const sessionLimit = cfg.evalLimit > 0 ? cfg.evalLimit : Infinity;
  let sessionDone = 0;
  let batchNo = 0;

  const processBatch = async (tasks) => {
    if (tasks.length === 0) return;
    const isSingle = Boolean(cp.singlePub);
    const prevBest = isSingle ? (cp.elites[0].tauH || 0) : cp.elites[0].totalTimeSec;
    const batchResults = await pool.runBatch({
      theoryId: cp.theoryId,
      singlePub: isSingle,
      sigma: cp.sigma || 0,
      startTau: cp.startTau,
      endTau: cp.endTau,
      dt: 1.5,
      ddt: 1.0001,
      prune: isSingle ? null : { bestTotal: cp.fastBestTotal, bestCheckpoints: cp.fastBestCheckpoints, tolerance: 1.025 },
    }, tasks);

    let improvedBest = false;
    for (const r of batchResults) {
      cp.stats.fastEvals++;
      sessionDone++;
      if (r.pruned || !r.completed) { cp.stats.prunedCount++; continue; }
      cp.stats.preciseChecks++;
      if (isSingle) {
        if ((r.tauH || 0) > prevBest + 1e-6) improvedBest = true;
      } else {
        if (r.totalTimeSec < cp.fastBestTotal) {
          cp.fastBestTotal = r.totalTimeSec;
          cp.fastBestCheckpoints = r.checkpoints;
        }
        if (r.totalTimeSec < prevBest) improvedBest = true;
      }
      insertEliteDistinct(cp.elites, {
        params: r.params, totalTimeSec: r.totalTimeSec, pubCount: r.pubCount,
        tauH: r.tauH || 0, deltaTau: r.deltaTau || 0, pubRho: r.pubRho || 0, pubMulti: r.pubMulti || 1,
      }, cfg.mod, 8, isSingle);
    }

    cp.testedKeys = Array.from(testedSet);
    saveLocalCheckpoint();
    renderKpis();
    renderElitesTable();

    if (improvedBest) {
      await buildGuideForElite(0);
      showToast(isSingle
        ? L().toastNewRecordSingle(ENGINE.formatNumber(cp.elites[0].tauH || 0, 5))
        : L().toastNewRecordChain(ENGINE.convertTimeSim30(cp.elites[0].totalTimeSec)));
    }

    $("progressFill").style.width = Number.isFinite(sessionLimit)
      ? `${Math.min(100, (sessionDone / sessionLimit) * 100)}%`
      : `${((sessionDone % 40) / 40) * 100}%`;
  };

  try {
    const pendingSeeds = [];
    for (const s of seedList) {
      const k = cfg.mod.getEffectiveParamsKey(s);
      if (!testedSet.has(k)) {
        testedSet.add(k);
        pendingSeeds.push({ id: `seed_${pendingSeeds.length}`, params: s, forceNoPrune: true });
      }
    }
    if (pendingSeeds.length > 0 && !appState.stopRequested) {
      setStatus("running", L().stTestSeeds(pendingSeeds.length));
      await processBatch(pendingSeeds);
    }

    while (!appState.stopRequested && sessionDone < sessionLimit) {
      batchNo++;
      const remaining = Number.isFinite(sessionLimit) ? Math.max(1, sessionLimit - sessionDone) : batchSize;
      const count = Math.min(batchSize, remaining);
      const tasks = [];
      let attempts = 0;

      while (tasks.length < count && attempts < count * 10) {
        attempts++;
        const parent = cp.elites[Math.floor(Math.random() * cp.elites.length)];
        let cand;
        if (cp.elites.length >= 2 && Math.random() < 0.35) {
          const p2 = cp.elites[Math.floor(Math.random() * cp.elites.length)];
          cand = mutateParams(crossoverParams(parent.params, p2.params, paramSpace), paramSpace, 0.75);
        } else {
          cand = mutateParams(parent.params, paramSpace, Math.random() < 0.35 ? 1.5 : 0.7);
        }
        const k = cfg.mod.getEffectiveParamsKey(cand);
        if (testedSet.has(k)) { cp.stats.skippedDuplicates++; continue; }
        testedSet.add(k);
        tasks.push({ id: `b${batchNo}_${tasks.length}`, params: cand });
      }

      if (tasks.length === 0) break;
      setStatus("running", L().stSearching(sessionDone, Number.isFinite(sessionLimit) ? sessionLimit : 0));
      await processBatch(tasks);
    }
  } catch (err) {
    if (!(err && err.isAbort)) throw err;
    appState.aborted = true;
  } finally {
    const wasAborted = Boolean(appState.aborted);
    appState.aborted = false;
    appState.running = false;
    setControlsLocked(false, false);
    if (wasAborted) {
      setStatus("idle", L().stAborted);
      showToast(L().toastAborted);
    } else if (appState.stopRequested) {
      setStatus("paused", L().stPaused);
      showToast(L().toastPaused);
    } else {
      $("progressFill").style.width = "100%";
      setStatus("done", L().stDone(cp.stats.fastEvals));
      showToast(L().toastDone);
    }
  }
}


function escapeHtml(str) {
  return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
// =========================================================================
// 5. 初期化とイベント接続
// =========================================================================
function initApp() {
  const tSel = $("theorySelect");
  const ogCt = document.createElement("optgroup");
  ogCt.dataset.group = "ct";
  ogCt.label = "Custom Theories (CT)";
  const ogMain = document.createElement("optgroup");
  ogMain.dataset.group = "main";
  ogMain.label = "Main Theories (T1–T8)";
  for (const id of Object.keys(ENGINE.THEORY_REGISTRY)) {
    const mod = ENGINE.THEORY_REGISTRY[id];
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = mod.short || id;
    if (mod.isMainTheory) ogMain.appendChild(opt);
    else ogCt.appendChild(opt);
  }
  tSel.appendChild(ogCt);
  tSel.appendChild(ogMain);

  const hw = Math.max(1, Math.min(16, navigator.hardwareConcurrency || 4));
  const rec = Math.max(1, Math.min(8, hw - 1));
  const wSel = $("workerSelect");
  for (let i = 1; i <= hw; i++) {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = i === rec ? `${i} コア (おすすめ)` : `${i} コア`;
    if (i === rec) opt.selected = true;
    wSel.appendChild(opt);
  }

  try {
    const savedTheme = localStorage.getItem("ei_ct_opt_theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    $("themeSelect").value = savedTheme;
  } catch (_e) {}

  $("themeSelect").addEventListener("change", (e) => {
    document.documentElement.setAttribute("data-theme", e.target.value);
    try { localStorage.setItem("ei_ct_opt_theme", e.target.value); } catch (_e) {}
  });

  let initLang = "ja";
  try {
    const urlLang = new URLSearchParams(location.search).get("lang");
    if (urlLang === "en" || urlLang === "ja") initLang = urlLang;
    else {
      const savedLang = localStorage.getItem("ei_ct_opt_lang");
      if (savedLang === "en" || savedLang === "ja") initLang = savedLang;
    }
  } catch (_e) {}
  $("langSelect").addEventListener("change", (e) => {
    applyLanguage(e.target.value);
    showToast(e.target.value === "en" ? "Language switched to English" : "表示言語を日本語に切り替えました");
  });
  applyLanguage(initLang);

  // Restore sim-3.0-style auto-saved form state
  const savedForm = loadFormState();
  if (savedForm) {
    if (savedForm.theoryId && ENGINE.THEORY_REGISTRY[savedForm.theoryId]) $("theorySelect").value = savedForm.theoryId;
    if (Number.isFinite(savedForm.sigma)) $("sigmaInput").value = String(Math.max(0, Math.round(savedForm.sigma)));
    if (Number.isFinite(savedForm.mfDepth)) $("mfDepthSelect").value = String(savedForm.mfDepth);
    if (Number.isFinite(savedForm.recovery)) {
      $("recoverySlider").value = String(Math.max(0, Math.min(50, Math.round(savedForm.recovery))));
      $("recoveryVal").textContent = `e${$("recoverySlider").value}ρ`;
    }
    if (Number.isFinite(savedForm.workers) && $("workerSelect").querySelector(`option[value="${savedForm.workers}"]`)) {
      $("workerSelect").value = String(savedForm.workers);
    }
    if (Number.isFinite(savedForm.evalLimit) && $("evalLimitSelect").querySelector(`option[value="${savedForm.evalLimit}"]`)) {
      $("evalLimitSelect").value = String(savedForm.evalLimit);
    }
    const curTid = $("theorySelect").value;
    const perT = savedForm.perTheory?.[curTid];
    const restoreMode = perT?.rangeMode || savedForm.rangeMode;
    if (restoreMode && $("rangeModeSelect").querySelector(`option[value="${restoreMode}"]`)) {
      $("rangeModeSelect").value = restoreMode;
    }
    if (perT?.startInput !== undefined) $("startInput").value = String(perT.startInput);
    else if (savedForm.startInput !== undefined) $("startInput").value = String(savedForm.startInput);
    if (perT?.endInput !== undefined) $("endInput").value = String(perT.endInput);
    else if (savedForm.endInput !== undefined) $("endInput").value = String(savedForm.endInput);
  }

  $("rangeModeSelect").addEventListener("change", () => {
    const mode = $("rangeModeSelect").value;
    const mod = ENGINE.THEORY_REGISTRY[$("theorySelect").value || "WSP"];
    if (mode === "rho") {
      const maxR = Math.round(mod.tauToRho(mod.defaultTargetTau));
      $("startInput").value = String(Math.round(maxR * 0.75));
      $("endInput").value = String(maxR);
    } else if (mode === "tau") {
      $("startInput").value = mod.isMainTheory ? "300" : "450";
      $("endInput").value = String(mod.defaultTargetTau);
    } else if (mode === "single_rho") {
      const maxR = Math.round(mod.tauToRho(mod.defaultTargetTau));
      $("startInput").value = mod.isMainTheory ? "300" : String(Math.round(maxR * 0.5));
    } else if (mode === "single_tau") {
      $("startInput").value = "300";
    }
    updateRangeHints();
    saveFormState();
  });
  $("startInput").addEventListener("input", () => { updateRangeHints(); saveFormState(); });
  $("endInput").addEventListener("input", () => { updateRangeHints(); saveFormState(); });
  $("sigmaInput").addEventListener("input", () => { updateRangeHints(); saveFormState(); });
  $("workerSelect").addEventListener("change", saveFormState);
  $("evalLimitSelect").addEventListener("change", saveFormState);
  $("theorySelect").addEventListener("change", () => {
    const tid = $("theorySelect").value;
    const mod = ENGINE.THEORY_REGISTRY[tid];
    const sf = loadFormState();
    const perT = sf?.perTheory?.[tid];
    if (perT) {
      if (perT.rangeMode && $("rangeModeSelect").querySelector(`option[value="${perT.rangeMode}"]`)) {
        $("rangeModeSelect").value = perT.rangeMode;
      }
      if (perT.startInput !== undefined) $("startInput").value = String(perT.startInput);
      if (perT.endInput !== undefined) $("endInput").value = String(perT.endInput);
    } else if (mod?.isMainTheory) {
      $("rangeModeSelect").value = "single_rho";
      $("startInput").value = "300";
    }
    updateRangeHints();
    saveFormState();
    if (tid === "SL" || tid === "RZ" || tid === "MF") {
      showToast(L().toastSelectTheory(tid, tid === "MF"));
    } else {
      runBaselineAction(false);
    }
  });
  $("mfDepthSelect").addEventListener("change", () => {
    saveFormState();
    showToast(L().toastMfDepth($("mfDepthSelect").value));
  });
  updateRangeHints();
  saveFormState();

  $("recoverySlider").addEventListener("input", (e) => { $("recoveryVal").textContent = `e${e.target.value}ρ`; saveFormState(); });
  $("btnRefreshGuide").addEventListener("click", async () => {
    if (!appState.checkpoint || appState.busy || appState.running) return;
    appState.busy = true; setControlsLocked(true, false);
    setStatus("running", L().stRegenBuys($("recoverySlider").value));
    try {
      await buildGuideForElite(appState.displayedEliteIdx);
      setStatus("idle", L().stRegenDone);
      showToast(L().toastRegenDone($("recoverySlider").value));
    } finally { appState.busy = false; setControlsLocked(false, false); }
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  $("btnStart").addEventListener("click", startOptimization);
  $("btnPause").addEventListener("click", () => {
    if (appState.busy) {
      if (appState.pool) { appState.pool.abort(); appState.pool = null; }
      setStatus("idle", L().stAborted);
      return;
    }
    if (appState.running) {
      if (appState.stopRequested) {
        if (appState.pool) { appState.pool.abort(); appState.pool = null; }
        setStatus("idle", L().stAborted);
      } else {
        appState.stopRequested = true;
        $("btnPause").textContent = L().btnForceStop;
        setStatus("paused", L().stPausing);
      }
    }
  });
  $("btnBaselineOnly").addEventListener("click", () => runBaselineAction(false));

  $("btnReset").addEventListener("click", () => $("resetModalBackdrop").classList.add("open"));
  $("btnCloseReset").addEventListener("click", () => $("resetModalBackdrop").classList.remove("open"));
  $("btnCancelReset").addEventListener("click", () => $("resetModalBackdrop").classList.remove("open"));
  $("btnConfirmReset").addEventListener("click", async () => {
    $("resetModalBackdrop").classList.remove("open");
    const cfg = getCurrentConfig();
    clearLocalCheckpoint(cfg.theoryId, cfg.startTau, cfg.endTau, cfg.isSingle, cfg.mfDepth, cfg.sigma);
    $("progressFill").style.width = "0%";
    await runBaselineAction(true);
    showToast(L().toastResetDone);
  });

  $("pubFilterInput").addEventListener("input", renderSimTable);
  $("pubUpdatedOnlyChk")?.addEventListener("change", renderSimTable);

  ["fltBuy", "fltMs", "fltCoast", "fltReset"].forEach((id) => {
    $(id).addEventListener("change", renderVarModalBody);
  });

  const collectAllBuys = () => {
    const all = [];
    for (const p of (appState.guideResult?.pubs || [])) {
      for (const b of (p.boughtVars || [])) all.push(b);
      all.push({ type: "sep", variable: "---", pubLabel: L().pubSepLabel(p.pubNo, ENGINE.logToExp(p.pubRho, 2)), level: 0, cost: 0, timeStamp: 0 });
    }
    return all;
  };

  $("simTableBody").addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn || !appState.guideResult) return;
    if (btn.dataset.viewPub) {
      const pubNo = Number(btn.dataset.viewPub);
      const p = appState.guideResult.pubs.find((x) => x.pubNo === pubNo);
      if (!p) return;
      openVarModal(
        p.boughtVars || [],
        `Var Buys — ${appState.checkpoint.theoryId} Pub #${p.pubNo}`,
        `Last Pub: ${ENGINE.logToExp(p.startRho, 2)}ρ → Pub: ${ENGINE.logToExp(p.pubRho, 2)}ρ / Multi: ${ENGINE.formatNumber(p.pubMulti, 4)} / Time: ${ENGINE.convertTimeSim30(p.pubTime, true)}`,
        `${appState.checkpoint.theoryId}_pub${p.pubNo}_buys.csv`
      );
    } else if (btn.dataset.dlPub) {
      const pubNo = Number(btn.dataset.dlPub);
      const p = appState.guideResult.pubs.find((x) => x.pubNo === pubNo);
      if (p) downloadTextFile(makeVarBuyCsv(p.boughtVars || []), `${appState.checkpoint.theoryId}_pub${p.pubNo}_buys.csv`);
    } else if (btn.dataset.viewAll) {
      openVarModal(collectAllBuys(), L().totalBuyTitle, L().totalBuySub(appState.guideResult.pubs.length), `${appState.checkpoint.theoryId}_all_buys.csv`);
    } else if (btn.dataset.dlAll) {
      downloadTextFile(makeVarBuyCsv(collectAllBuys()), `${appState.checkpoint.theoryId}_all_buys.csv`);
    }
  });

  $("btnViewAllBuys").addEventListener("click", () => {
    if (!appState.guideResult) return;
    openVarModal(collectAllBuys(), L().totalBuyTitle, L().totalBuySub(appState.guideResult.pubs.length), `${appState.checkpoint.theoryId}_all_buys.csv`);
  });
  $("btnDownloadAllBuys").addEventListener("click", () => {
    if (!appState.guideResult) return;
    downloadTextFile(makeVarBuyCsv(collectAllBuys()), `${appState.checkpoint.theoryId}_all_buys.csv`);
  });
  $("btnDownloadGuideCsv").addEventListener("click", () => {
    if (!appState.guideResult || !appState.checkpoint) return;
    const lines = ["PubNo,Theory,LastPubRho,PubRho,DeltaTau,PubMulti,Strat,TauPerHr,Time,MSCount"];
    for (const p of appState.guideResult.pubs) {
      const msCount = (p.boughtVars || []).filter((b) => b.type === "ms").length;
      lines.push([p.pubNo, appState.checkpoint.theoryId, ENGINE.logToExp(p.startRho, 2), ENGINE.logToExp(p.pubRho, 2), ENGINE.logToExp(p.deltaTau, 2), ENGINE.formatNumber(p.pubMulti, 5), `"${p.stratLabel}"`, ENGINE.formatNumber(p.tauH, 5), ENGINE.convertTimeSim30(p.pubTime, true), msCount].join(","));
    }
    downloadTextFile(lines.join("\n"), `${appState.checkpoint.theoryId}_guide.csv`);
  });

  $("elitesTableBody").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-select-elite]");
    if (!btn || appState.busy || appState.running) return;
    appState.busy = true; setControlsLocked(true, false);
    try {
      await buildGuideForElite(Number(btn.dataset.selectElite));
      document.querySelector('.tab-btn[data-tab="guide"]').click();
      showToast(L().toastSelectElite(Number(btn.dataset.selectElite) + 1));
    } finally { appState.busy = false; setControlsLocked(false, false); }
  });

  $("bandsContainer").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-focus-rho]");
    if (!btn || appState.busy || appState.running) return;
    const [sRho, eRho] = btn.dataset.focusRho.split(":");
    $("rangeModeSelect").value = "rho";
    $("startInput").value = sRho;
    $("endInput").value = eRho;
    updateRangeHints();
    await runBaselineAction(false);
    document.querySelector('.tab-btn[data-tab="guide"]').click();
    showToast(L().toastFocusBand(sRho, eRho));
  });

  $("btnCloseVarModal").addEventListener("click", () => $("varModalBackdrop").classList.remove("open"));
  $("varModalBackdrop").addEventListener("click", (e) => { if (e.target === $("varModalBackdrop")) $("varModalBackdrop").classList.remove("open"); });
  $("btnDownloadModalCsv").addEventListener("click", () => downloadTextFile(makeVarBuyCsv(appState.modalBuys), appState.modalFilename));
  $("btnCopyVarBuys").addEventListener("click", async () => {
    const txt = appState.modalBuys.map((b) =>
      b.type === "sep" ? `--- ${b.pubLabel || ""} ---` : `${b.variable}\t${b.level}\t${ENGINE.logToExp(b.cost, 2)}${symbolGlyph(b.symbol)}\t${ENGINE.convertTimeSim30(b.timeStamp, true)}`
    ).join("\n");
    try { await navigator.clipboard.writeText(txt); } catch (_e) {
      const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    showToast(L().toastCopiedList);
  });

  function encodeSharePayload(payload) {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeSharePayload(input) {
    let code = String(input || "").trim();
    const idx = code.indexOf("#share=");
    if (idx !== -1) code = code.slice(idx + 7).split(/[\s&]/)[0];
    code = code.replace(/^share=/i, "").trim();
    if (!code) throw new Error("empty");
    const b64 = code.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((code.length + 3) % 4);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    if (!obj || !obj.t || !ENGINE.THEORY_REGISTRY[obj.t] || !obj.p) throw new Error("invalid");
    return obj;
  }

  function buildCurrentShareBundle() {
    const cp = appState.checkpoint;
    const elite = cp?.elites?.[appState.displayedEliteIdx] || cp?.elites?.[0];
    if (!cp || !elite) return null;
    const payload = {
      v: 1,
      t: cp.theoryId,
      s: Boolean(cp.singlePub) ? 1 : 0,
      a: Number(cp.startTau.toFixed(6)),
      b: cp.singlePub ? null : Number((cp.endTau ?? 600).toFixed(6)),
      r: Number($("recoverySlider").value) || 5,
      sg: cp.sigma || 0,
      p: elite.params,
    };
    const code = encodeSharePayload(payload);
    const hasHttp = /^https?:\/\//i.test(location.href);
    const baseUrl = hasHttp ? location.href.split("#")[0] : "";
    const shareUrl = hasHttp ? `${baseUrl}#share=${code}` : `#share=${code}`;
    const mod = ENGINE.THEORY_REGISTRY[cp.theoryId];
    let summaryLine = "";
    if (cp.singlePub) {
      const gain = (elite.tauH || 0) - (cp.baselineTauH || 0);
      const gainPct = cp.baselineTauH > 0 ? (gain / cp.baselineTauH) * 100 : 0;
      summaryLine = L().discordSingle(cp.theoryId, ENGINE.logToExp(mod.tauToRho(cp.startTau), 2), ENGINE.formatNumber(elite.tauH || 0, 5), `${gainPct >= 0 ? "+" : ""}${gainPct.toFixed(2)}%`, ENGINE.convertTimeSim30(elite.totalTimeSec, true));
    } else {
      const diff = cp.baselineTotalSec - elite.totalTimeSec;
      const diffStr = diff > 0.5 ? L().discordDiffSaved(currentLang === "en" ? ENGINE.convertTimeSim30(diff, true) : ENGINE.formatTimeJp(diff)) : L().discordDiffBase;
      summaryLine = L().discordChain(cp.theoryId, ENGINE.logToExp(cp.startTau, 2), ENGINE.logToExp(cp.endTau, 2), ENGINE.convertTimeSim30(elite.totalTimeSec), diffStr);
    }
    const discordText = L().discordBody(summaryLine, mod.formatParamsSummary(elite.params), shareUrl);
    const recordEntry = {
      theory: cp.theoryId,
      mode: cp.singlePub ? "single" : "chain",
      range: cp.singlePub ? `${ENGINE.logToExp(mod.tauToRho(cp.startTau), 2)}ρ` : `${ENGINE.logToExp(cp.startTau, 2)}τ→${ENGINE.logToExp(cp.endTau, 2)}τ`,
      score: cp.singlePub ? `${ENGINE.formatNumber(elite.tauH || 0, 5)} τ/h` : ENGINE.convertTimeSim30(elite.totalTimeSec),
      updatedAt: new Date().toISOString().slice(0, 10),
      shareCode: code,
    };
    return { code, shareUrl, discordText, recordEntry };
  }

  async function copyTextWithFallback(txt, okMsg) {
    try { await navigator.clipboard.writeText(txt); } catch (_e) {
      const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    showToast(okMsg);
  }

  async function applySharedPayload(obj) {
    if (appState.running || appState.busy) return;
    const mod = ENGINE.THEORY_REGISTRY[obj.t];
    if (!mod) { showToast(L().toastUnknownTheory); return; }
    $("theorySelect").value = obj.t;
      if (obj.t === "MF" && obj.p && Number.isFinite(obj.p.resetDepth)) $("mfDepthSelect").value = String(obj.p.resetDepth);
      if (mod.isMainTheory && Number.isFinite(obj.sg)) $("sigmaInput").value = String(Math.max(0, Math.round(obj.sg)));
    if (obj.s) {
      $("rangeModeSelect").value = "single_rho";
      $("startInput").value = ENGINE.logToExp(mod.tauToRho(obj.a || 0), 3);
    } else if ((obj.a || 0) === 0 && Math.abs((obj.b ?? mod.defaultTargetTau) - mod.defaultTargetTau) < 1e-6) {
      $("rangeModeSelect").value = "full";
    } else {
      $("rangeModeSelect").value = "tau";
      $("startInput").value = ENGINE.logToExp(obj.a || 0, 3);
      $("endInput").value = ENGINE.logToExp(obj.b ?? mod.defaultTargetTau, 3);
    }
    if (Number.isFinite(obj.r)) {
      $("recoverySlider").value = String(Math.max(0, Math.min(50, Math.round(obj.r))));
      $("recoveryVal").textContent = `e${$("recoverySlider").value}ρ`;
    }
    updateRangeHints();

    appState.busy = true;
    setControlsLocked(true, false);
    setStatus("running", L().stReplayShare(obj.t));
    try {
      const cp = await ensureBaselineCheckpoint(false);
      const cfg = getCurrentConfig();
      const pool = ensurePool(cfg.numWorkers);
      const sharedParams = { ...mod.getDefaultParams(), ...obj.p };
      const res = await pool.runGuide(cp.theoryId, sharedParams, cp.startTau, cp.endTau, cfg.boughtVarsDelta, Boolean(cp.singlePub), cp.sigma || 0);
      if (res.completed) {
        insertEliteDistinct(cp.elites, {
          params: sharedParams, totalTimeSec: res.totalTimeSec, pubCount: res.pubCount,
          tauH: res.tauH || 0, deltaTau: res.deltaTau || 0, pubRho: res.pubRho || 0, pubMulti: res.pubMulti || 1,
        }, mod, 8, Boolean(cp.singlePub));
        const key = mod.getEffectiveParamsKey(sharedParams);
        if (!cp.testedKeys.includes(key)) cp.testedKeys.push(key);
        saveLocalCheckpoint();
        renderKpis();
        const idx = cp.elites.findIndex((e) => mod.getEffectiveParamsKey(e.params) === key);
        appState.displayedEliteIdx = idx >= 0 ? idx : 0;
        appState.guideResult = res;
        const scoreText = cp.singlePub
          ? `${ENGINE.formatNumber(res.tauH || 0, 5)} τ/h / ${ENGINE.convertTimeSim30(res.totalTimeSec, true)}`
          : ENGINE.convertTimeSim30(res.totalTimeSec);
        $("activeStratLabel").textContent = `#${appState.displayedEliteIdx + 1} (${scoreText}) — ${mod.formatParamsSummary(sharedParams)}`;
        renderSimTable();
        renderElitesTable();
        renderBandsAnalysis();
        setStatus("idle", L().stReplayDone(obj.t));
        showToast(L().toastReplayDone);
      } else {
        setStatus("idle", L().stReplayFail);
        showToast(L().toastReplayFail);
      }
    } finally {
      appState.busy = false;
      setControlsLocked(false, false);
    }
  }

  function renderCommunityRecords() {
    const box = $("communityRecordsBox");
    if (!appState.communityRecords.length) return;
    box.innerHTML = "";
    appState.communityRecords.forEach((rec, i) => {
      const row = document.createElement("div");
      row.className = "community-item";
      row.innerHTML = `
        <div><strong>${rec.theory}</strong> (${rec.range}) — <span style="color:var(--green); font-weight:700;">${rec.score}</span> <span style="color:var(--text-muted);">${rec.updatedAt || ""}</span></div>
        <button class="btn btn-sm btn-accent" data-load-community="${i}">${L().btnReplayCommunity}</button>
      `;
      box.appendChild(row);
    });
  }

  async function tryFetchCommunityRecords() {
    if (location.protocol !== "https:") return;
    try {
      const recordsUrl = new URL("records.json", location.href).href;
      const resp = await fetch(recordsUrl, { cache: "no-store" });
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data) && data.length > 0) {
        appState.communityRecords = data;
        renderCommunityRecords();
      }
    } catch (_e) {}
  }

  $("btnShareModal").addEventListener("click", () => {
    const bundle = buildCurrentShareBundle();
    $("shareUrlBox").value = bundle ? bundle.shareUrl : L().phShareNeedBase;
    $("shareModalBackdrop").classList.add("open");
  });
  $("btnCloseShare").addEventListener("click", () => $("shareModalBackdrop").classList.remove("open"));
  $("shareModalBackdrop").addEventListener("click", (e) => { if (e.target === $("shareModalBackdrop")) $("shareModalBackdrop").classList.remove("open"); });
  $("btnCopyShareUrl").addEventListener("click", () => {
    const b = buildCurrentShareBundle();
    if (b) copyTextWithFallback(b.shareUrl, L().toastCopyUrl);
  });
  $("btnCopyDiscordText").addEventListener("click", () => {
    const b = buildCurrentShareBundle();
    if (b) copyTextWithFallback(b.discordText, L().toastCopyDiscord);
  });
  $("btnCopyRecordJson").addEventListener("click", () => {
    const b = buildCurrentShareBundle();
    if (b) copyTextWithFallback(JSON.stringify(b.recordEntry, null, 2), L().toastCopyRecord);
  });
  $("btnApplyShareImport").addEventListener("click", async () => {
    try {
      const obj = decodeSharePayload($("shareImportInput").value);
      $("shareModalBackdrop").classList.remove("open");
      $("shareImportInput").value = "";
      await applySharedPayload(obj);
    } catch (_e) {
      showToast(L().toastBadShare);
    }
  });
  $("communityRecordsBox").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-load-community]");
    if (!btn) return;
    const rec = appState.communityRecords[Number(btn.dataset.loadCommunity)];
    if (!rec?.shareCode) return;
    try {
      const obj = decodeSharePayload(rec.shareCode);
      $("shareModalBackdrop").classList.remove("open");
      await applySharedPayload(obj);
    } catch (_err) { showToast(L().toastCommunityFail); }
  });

  $("btnHelp").addEventListener("click", () => $("helpModalBackdrop").classList.add("open"));
  $("btnCloseHelp").addEventListener("click", () => $("helpModalBackdrop").classList.remove("open"));
  $("helpModalBackdrop").addEventListener("click", (e) => { if (e.target === $("helpModalBackdrop")) $("helpModalBackdrop").classList.remove("open"); });

  $("btnSaveJson").addEventListener("click", () => {
    if (!appState.checkpoint) return;
    downloadTextFile(JSON.stringify(appState.checkpoint, null, 2), `${appState.checkpoint.theoryId}_save.json`, "application/json");
    showToast(L().toastSaveJson);
  });
  $("btnLoadJson").addEventListener("click", () => $("fileLoadJson").click());
  $("fileLoadJson").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const loaded = JSON.parse(String(reader.result));
        if (!loaded.theoryId || !ENGINE.THEORY_REGISTRY[loaded.theoryId] || !Array.isArray(loaded.elites)) throw new Error("invalid");
        appState.checkpoint = loaded;
        $("theorySelect").value = loaded.theoryId;
        if (loaded.theoryId === "MF" && Number.isFinite(loaded.mfDepth)) $("mfDepthSelect").value = String(loaded.mfDepth);
        if (Number.isFinite(loaded.sigma)) $("sigmaInput").value = String(Math.max(0, Math.round(loaded.sigma)));
        if (loaded.singlePub) {
          const modLoaded = ENGINE.THEORY_REGISTRY[loaded.theoryId];
          $("rangeModeSelect").value = "single_rho";
          $("startInput").value = String(Number(modLoaded.tauToRho(loaded.startTau).toFixed(4)));
        } else if (loaded.startTau === 0 && loaded.endTau === ENGINE.THEORY_REGISTRY[loaded.theoryId].defaultTargetTau) {
          $("rangeModeSelect").value = "full";
        } else {
          $("rangeModeSelect").value = "tau";
          $("startInput").value = String(loaded.startTau);
          $("endInput").value = String(loaded.endTau);
        }
        updateRangeHints();
        saveLocalCheckpoint();
        renderKpis();
        await buildGuideForElite(0);
        showToast(L().toastLoadJsonOk);
      } catch (_err) { showToast(L().toastLoadJsonFail); }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  $("workerModeInfo").textContent = L().workerReadyInfo(hw, rec);
  tryFetchCommunityRecords();
  if (location.hash && location.hash.startsWith("#share=")) {
    try {
      const sharedObj = decodeSharePayload(location.hash);
      applySharedPayload(sharedObj);
      return;
    } catch (_e) {}
  }
  runBaselineAction(false);
}

window.addEventListener("DOMContentLoaded", initApp);
