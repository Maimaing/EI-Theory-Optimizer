// WSP theory simulation & strategy search module.
export function createWSPModule(core) {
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

  // ===========================================================================
  // CT 1: WSP (Weierstrass Sine Product) — Best Overall = WSPdPTStopC1Coast
  // ===========================================================================
  function srKHelper(x) {
    const x2 = x * x;
    return Math.log(x2 + 1 / 6 + 1 / 120 / x2 + 1 / 810 / x2 / x2) / 2 - 1;
  }
  function sineRatioK(n, x, K = 5) {
    if (n < 1 || x >= n + 1) return 0;
    const N = n + 1 + K, x2 = x * x;
    const L1 = srKHelper(N + x), L2 = srKHelper(N - x), L3 = srKHelper(N);
    let res = N * (L1 + L2 - 2 * L3) + x * (L1 - L2) - Math.log(1 - x2 / N / N) / 2;
    for (let k = n + 1; k < N; ++k) res -= Math.log(1 - x2 / k / k);
    return Math.LOG10E * res;
  }

  class WspSim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "WSP", tauFactor: 0.4, multExponent: 0.375, pubUnlockRho: 8 });
      this.q = 0; this.S = 0; this.updateSFlag = false;
      this.milestoneUnlocks = [10, 25, 40, 55, 70, 100, 140, 200];
      this.milestonesMax = [4, 1, 3];
      this.variables = [
        new Variable({ currency: this.rho, name: "q1", cost: new FirstFreeCost(new ExponentialCost(10, 3.38 / 4, true)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "q2", cost: new ExponentialCost(1000, 3.38 * 3, true), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "n", cost: new ExponentialCost(20, 3.38, true), valueScaling: new ExponentialValue(10) }),
        new Variable({ currency: this.rho, name: "c1", cost: new ExponentialCost(50, 3.38 / 1.5, true), valueScaling: new StepwisePowerSumValue(2, 50, 1) }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(1e10, 3.38 * 10, true), valueScaling: new ExponentialValue(2) }),
      ];
      const p = this.params;
      const c1Shift = p.c1WeightShift ?? 0;
      const c1Stop = p.c1StopRho ?? 700;
      let c1w = 0;
      if (this.lastPubRho >= 25) c1w = l10(3);
      if (this.lastPubRho >= 40) c1w = 1;
      if (this.lastPubRho >= 200) c1w = l10(50);
      if (this.lastPubRho >= 400) c1w = 3;
      if (this.lastPubRho >= c1Stop) c1w = 10000;
      else c1w = Math.max(0, c1w + c1Shift);
      const q1Base = p.q1RatioBase ?? 6;
      const q1Slope = p.q1ModSlope ?? 1;
      const c1Early = p.c1EarlySec ?? 15;

      this.buyingConditions = [
        () => this.variables[0].shouldBuy && (this.variables[0].cost + l10(Math.max(1, q1Base + (this.variables[0].level % 10) * q1Slope)) < Math.min(this.variables[1].cost, this.variables[2].cost, this.milestones[1] > 0 ? this.variables[4].cost : Infinity)),
        () => true,
        () => true,
        () => this.variables[3].cost + c1w < Math.min(this.variables[1].cost, this.variables[2].cost, this.milestones[1] > 0 ? this.variables[4].cost : Infinity) || this.t < c1Early,
        () => true,
      ];
      this.variableAvailability = [() => true, () => true, () => true, () => true, () => this.milestones[1] > 0];

      if (this.strat.includes("PT") && this.lastPubRho < 1499 && DECODED_TABLES.WSP_ACTIVE) {
        const pubSeek = (Math.round(this.lastPubRho * 10) / 10).toFixed(4);
        const rawNext = parseFloat(DECODED_TABLES.WSP_ACTIVE[pubSeek]);
        if (Number.isFinite(rawNext) && rawNext > this.lastPubRho) {
          const offset = this.lastPubRho < 800 ? (p.ptEarlyOffset ?? 0) : (p.ptLateOffset ?? 0);
          const nextRho = Math.min(this.rhoCap, Math.max(this.lastPubRho + 0.5, rawNext + offset));
          this.doSimEndConditions = () => false;
          this.pubConditions.push(() => this.maxRho >= nextRho);
        }
      }
      this.simEndConditions.push(() => this.curMult > (p.maxCurMult ?? 15));
      this.updateMilestones();
    }
    getMilestonePriority() { return [2, 1, 0]; }
    updateS() {
      const vn = l10(this.variables[2].value);
      const vc1 = this.variables[3].value;
      const chi = 10 ** (l10(Math.PI) + vc1 + vn - add2(vc1, vn - l10(3) * this.milestones[2])) + 1;
      this.S = sineRatioK(this.variables[2].value, chi / Math.PI);
    }
    tick() {
      if (this.updateSFlag) { this.updateSFlag = false; this.updateS(); }
      const vq1 = this.variables[0].value * (1 + 0.01 * this.milestones[0]);
      const qdot = Math.max(0, l10(this.dt) + this.S + this.variables[4].value);
      this.q = add2(this.q, qdot);
      this.rho.add(this.totMult + vq1 + this.variables[1].value + this.q + l10(this.dt));
    }
    onVariablePurchased(id) {
      if (id === 2 || id === 4) this.updateSFlag = true;
      if (id === 0 && this.strat.includes("Coast") && this.variables[0].shouldBuy && this.variables[0].coastingCapReached() && !this.variables[0].aboveOriginalCap()) {
        this.variables[0].shouldFork = true;
      }
    }
    copy() {
      const s = new WspSim(this.cfg);
      s.copyBaseFrom(this);
      s.q = this.q; s.S = this.S; s.updateSFlag = this.updateSFlag;
      return s;
    }
    simulate() {
      while (!this.endSimulation()) {
        if (this.t > this.maxPubTimeSec) return this.buildPruned();
        this.tick();
        this.updateSimStatus();
        if (this.lastPubRho < 200) this.updateMilestones();
        this.buyVariables();
        if (this.variables[0].shouldFork) this.doForkVariable(0);
      }
      this.trimBoughtVars();
      let extra = "";
      if (this.strat.includes("Coast")) {
        const lastQ1 = getLastLevel("q1", this.boughtVars) || this.variables[0].level;
        extra = ` q1:${lastQ1}`;
        if (this.recordBuys && lastQ1 < this.variables[0].originalCap) {
          this.boughtVars.unshift({ type: "coast", variable: `Coast q1 ≤ Lv.${lastQ1}`, level: lastQ1, cost: this.lastPubRho, timeStamp: 0, symbol: "rho" });
        }
      }
      return getBestResult(this.buildResult(extra), this.bestForkRes);
    }
  }

  const wspModule = {
    id: "WSP",
    name: "WSP — Weierstrass Sine Product",
    benchmarkLabel: "4y284d22h",
    tauFactor: 0.4,
    defaultStartTau: 0,
    defaultTargetTau: 600,
    rhoToTau: (r) => r * 0.4,
    tauToRho: (t) => t / 0.4,
    getDefaultParams() {
      return { q1RatioBase: 6, q1ModSlope: 1, c1WeightShift: 0, c1EarlySec: 15, c1StopRho: 700, coastDepth: 2, ptEarlyOffset: 0, ptLateOffset: 0, maxCurMult: 15 };
    },
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, ptLateOffset: -0.2 },
        { ...b, ptLateOffset: 0.2 },
        { ...b, q1RatioBase: 5, coastDepth: 3 },
        { ...b, q1RatioBase: 7, ptLateOffset: -0.1 },
        { ...b, c1WeightShift: 0.5, ptEarlyOffset: -0.2 },
      ];
    },
    getParamSpace() {
      return [
        { key: "q1RatioBase", type: "number", min: 2, max: 14, step: 0.5 },
        { key: "q1ModSlope", type: "number", min: 0, max: 2.5, step: 0.25 },
        { key: "c1WeightShift", type: "number", min: -1, max: 2, step: 0.25 },
        { key: "c1EarlySec", type: "int", min: 0, max: 45, step: 5 },
        { key: "c1StopRho", type: "int", min: 400, max: 1200, step: 50 },
        { key: "coastDepth", type: "int", min: 1, max: 4, step: 1 },
        { key: "ptEarlyOffset", type: "number", min: -1.0, max: 1.0, step: 0.1 },
        { key: "ptLateOffset", type: "number", min: -1.0, max: 1.0, step: 0.1 },
      ];
    },
    getEffectiveParamsKey(p) { return JSON.stringify(p); },
    formatParamsSummary(p) {
      return `WSPdPTCoast(q1=${p.q1RatioBase}+${p.q1ModSlope}m, Coast=${p.coastDepth}, ptShift=${p.ptEarlyOffset}/${p.ptLateOffset})`;
    },
    createInitialState(startTau = 0) { return { tau: startTau, elapsedSec: 0, pubCount: 0 }; },
    simulateOnePub(state, params, simConfig) {
      const baseCfg = { ...simConfig, startTau: state.tau, params, strat: "WSPdStopC1", needAllBuys: true, recordBuys: false };
      const sim1 = new WspSim(baseCfg);
      const res1 = sim1.simulate();
      if (res1.pruned) return res1;
      const lastQ1 = getLastLevel("q1", res1.boughtVars) || sim1.variables[0].level;
      const sim2 = new WspSim({ ...simConfig, startTau: state.tau, params, strat: "WSPdPTStopC1Coast" });
      sim2.variables[0].setOriginalCap(lastQ1);
      sim2.variables[0].configureCap(params.coastDepth ?? 2);
      const res2 = sim2.simulate();
      res2.nextState = { tau: res2.endTau, elapsedSec: state.elapsedSec + res2.pubTime, pubCount: state.pubCount + 1 };
      return res2;
    },
  };


  return wspModule;
}
