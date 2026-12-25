// Engine entry point: wires shared core + all 17 theory modules (9 CTs + T1-T8).
import { CODED_TABLES } from "../data/tables.js";
import { createCore } from "./core.js";
import { createWSPModule } from "./theories/wsp.js";
import { createSLModule } from "./theories/sl.js";
import { createEFModule } from "./theories/ef.js";
import { createCSR2Module } from "./theories/csr2.js";
import { createBaPModule } from "./theories/bap.js";
import { createFIModule } from "./theories/fi.js";
import { createFPModule } from "./theories/fp.js";
import { createRZModule } from "./theories/rz.js";
import { createMFModule } from "./theories/mf.js";
import { createT1Module } from "./theories/t1.js";
import { createT2Module } from "./theories/t2.js";
import { createT4Module } from "./theories/t4.js";
import { createT5Module } from "./theories/t5.js";
import { createT7Module } from "./theories/t7.js";
import { createT3Module } from "./theories/t3.js";
import { createT6Module } from "./theories/t6.js";
import { createT8Module } from "./theories/t8.js";

export function createEngine(tables = CODED_TABLES) {
  const core = createCore(tables);
  const {
    CODED_TABLES,
    l10,
    l2,
    add2,
    add,
    subtract,
    parseLog10String,
    parseValue,
    binaryInsertionSearch,
    round,
    getR9multiplier,
    adds,
    muls,
    mulm1,
    logToExp,
    formatNumber,
    convertTimeSim30,
    formatTimeJp,
    getLastLevel,
    factorialCache,
    getFactorial,
    mergeSortedLists,
    getBestResult,
    decompressBase64Deflate,
    decodeAtOffset,
    ptDecodeFormat1,
    ptDecodeFormat2,
    prepareTable,
    DECODED_TABLES,
    decodePromise,
    ensureTablesDecoded,
    Currency,
    ExponentialCost,
    FirstFreeCost,
    CompositeCost,
    StepwiseCost,
    VariableBcost,
    VariableSValue,
    StepwisePowerSumValue,
    ExponentialValue,
    LinearValue,
    Variable,
    TraditionalTheoryBase,
  } = core;

  const THEORY_REGISTRY = {
    WSP: createWSPModule(core),
    SL: createSLModule(core),
    EF: createEFModule(core),
    CSR2: createCSR2Module(core),
    BaP: createBaPModule(core),
    FI: createFIModule(core),
    FP: createFPModule(core),
    RZ: createRZModule(core),
    MF: createMFModule(core),
    T1: createT1Module(core),
    T2: createT2Module(core),
    T3: createT3Module(core),
    T4: createT4Module(core),
    T5: createT5Module(core),
    T6: createT6Module(core),
    T7: createT7Module(core),
    T8: createT8Module(core),
  };

  function runContinuousChain(theoryId, params, options = {}) {
    const mod = THEORY_REGISTRY[theoryId];
    const startTau = options.startTau ?? mod.defaultStartTau ?? 0;
    const endTau = options.endTau ?? mod.defaultTargetTau ?? 600;
    const dt = options.dt ?? 1.5;
    const ddt = options.ddt ?? 1.0001;
    const maxPubs = options.maxPubs ?? 5000;
    const recordGuide = options.recordGuide ?? false;
    const boughtVarsDelta = options.boughtVarsDelta ?? 5;
    const sigma = options.sigma ?? 0;
    const prune = options.prune ?? null;

    let state = mod.createInitialState(startTau);
    const span = Math.max(1e-6, endTau - startTau);
    const cpTaus = [0.15, 0.35, 0.6, 0.8].map((f) => startTau + span * f);
    const checkpoints = [null, null, null, null];
    let nextCpIdx = 0;

    const tolerance = prune?.tolerance ?? 1.025;
    const hardTotalCap = prune && Number.isFinite(prune.bestTotal) ? prune.bestTotal * tolerance : Infinity;
    const pubs = [];
    let totalTicks = 0;

    for (let p = 0; p < maxPubs; p++) {
      if (state.tau >= endTau - 1e-9) break;
      const remainingBudgetSec = Number.isFinite(hardTotalCap) ? Math.max(1, hardTotalCap - state.elapsedSec) : Infinity;
      const res = mod.simulateOnePub(state, params, {
        dt, ddt, targetTau: endTau, maxPubTimeSec: remainingBudgetSec, recordBuys: recordGuide, boughtVarsDelta, sigma,
      });
      totalTicks += res.ticks;
      if (res.pruned || res.endTau <= state.tau + 1e-9) {
        return { completed: false, pruned: true, totalTimeSec: Infinity, pubCount: state.pubCount, totalTicks, checkpoints, pubs };
      }
      state = res.nextState;
      if (recordGuide) {
        pubs.push({
          pubNo: state.pubCount,
          startTau: res.startTau,
          startRho: res.startRho,
          endTau: res.endTau,
          pubRho: res.pubRho,
          deltaTau: res.deltaTau,
          pubMulti: res.pubMulti,
          pubTime: res.pubTime,
          cumTime: state.elapsedSec,
          tauH: res.tauH,
          stratLabel: res.stratLabel || theoryId,
          boughtVars: res.boughtVars ?? [],
        });
      }
      while (nextCpIdx < cpTaus.length && state.tau >= cpTaus[nextCpIdx]) {
        checkpoints[nextCpIdx] = state.elapsedSec;
        if (prune?.bestCheckpoints && Number.isFinite(prune.bestCheckpoints[nextCpIdx])) {
          if (state.elapsedSec > prune.bestCheckpoints[nextCpIdx] * tolerance) {
            return { completed: false, pruned: true, totalTimeSec: Infinity, pubCount: state.pubCount, totalTicks, checkpoints, pubs };
          }
        }
        nextCpIdx++;
      }
      if (state.elapsedSec > hardTotalCap) {
        return { completed: false, pruned: true, totalTimeSec: Infinity, pubCount: state.pubCount, totalTicks, checkpoints, pubs };
      }
    }
    for (let i = 0; i < checkpoints.length; i++) if (checkpoints[i] === null) checkpoints[i] = state.elapsedSec;
    return { completed: state.tau >= endTau - 1e-9, pruned: false, totalTimeSec: state.elapsedSec, pubCount: state.pubCount, totalTicks, checkpoints, pubs };
  }

  function runSinglePub(theoryId, params, options = {}) {
    const mod = THEORY_REGISTRY[theoryId];
    const startTau = options.startTau ?? 0;
    const dt = options.dt ?? 1.5;
    const ddt = options.ddt ?? 1.0001;
    const recordGuide = options.recordGuide ?? false;
    const boughtVarsDelta = options.boughtVarsDelta ?? 5;
    const sigma = options.sigma ?? 0;

    const state = mod.createInitialState(startTau);
    const res = mod.simulateOnePub(state, params, {
      dt,
      ddt,
      targetTau: Infinity,
      maxPubTimeSec: 365 * 86400 * 5,
      recordBuys: recordGuide,
      boughtVarsDelta,
      sigma,
    });
    const completed = !res.pruned && res.pubTime > 0 && res.deltaTau > 0;
    const pubEntry = {
      pubNo: 1,
      startTau: res.startTau,
      startRho: res.startRho,
      endTau: res.endTau,
      pubRho: res.pubRho,
      deltaTau: res.deltaTau,
      pubMulti: res.pubMulti,
      pubTime: res.pubTime,
      cumTime: res.pubTime,
      tauH: res.tauH || 0,
      stratLabel: res.stratLabel || theoryId,
      boughtVars: res.boughtVars ?? [],
    };
    return {
      singlePub: true,
      completed,
      pruned: !completed,
      totalTimeSec: res.pubTime,
      pubCount: 1,
      tauH: res.tauH || 0,
      deltaTau: res.deltaTau || 0,
      pubRho: res.pubRho || res.startRho,
      pubMulti: res.pubMulti || 1,
      totalTicks: res.ticks || 0,
      checkpoints: [res.pubTime, res.pubTime, res.pubTime, res.pubTime],
      pubs: recordGuide ? [pubEntry] : [],
    };
  }

  return { THEORY_REGISTRY, ensureTablesDecoded, runContinuousChain, runSinglePub, getR9multiplier, logToExp, formatNumber, convertTimeSim30, formatTimeJp };
}

export const ENGINE = createEngine(CODED_TABLES);
