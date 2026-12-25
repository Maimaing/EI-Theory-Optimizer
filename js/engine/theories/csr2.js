// CSR2 theory simulation & strategy search module.
export function createCSR2Module(core) {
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
  // CT 4: CSR2 (Convergents to √2) — Best Overall: CSR2 (<10), CSR2XL (10..500), CSR2XLPT (500..1499), CSR2XL (>=1499)
  // ===========================================================================
  function csr2CoastLen(r) {
    if (r < 45) return r ** 2.1 / 10;
    if (r < 80) return r ** 2.22 / 40;
    if (r < 220) return r ** 2.7 / 3.3e4 + 40;
    if (r < 500) return r ** 2.8 / 9.2e4 + 40;
    return 1.5 ** (r ** 0.8475 / 20) * 5;
  }

  class Csr2Sim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "CSR2", tauFactor: 0.4, multExponent: 0.55075, multFactor: -l10(200), pubUnlockRho: 10 });
      this.q = 0; this.updateErrorFlag = true; this.error = 0;
      this.milestoneUnlocks = [10, 45, 80, 115, 220, 500];
      this.milestonesMax = [3, 1, 2];
      this.variables = [
        new Variable({ currency: this.rho, name: "q1", cost: new FirstFreeCost(new ExponentialCost(10, 5)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "q2", cost: new ExponentialCost(15, 128), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c1", cost: new ExponentialCost(1e6, 16), valueScaling: new StepwisePowerSumValue(2, 10, 1) }),
        new Variable({ currency: this.rho, name: "n", cost: new ExponentialCost(50, 2 ** (l2(256) * 3.346)), valueScaling: new LinearValue(1, 1) }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(1e3, 10 ** 5.65), valueScaling: new ExponentialValue(2) }),
      ];
      this.recursionValue = cfg.recursionValue ? cfg.recursionValue.slice() : [Infinity, 0];
      this.bestCoast = [0, 0];
      this.forcedPubRho = Infinity;
      this.coasting = [false, false, false, false, false];
      this.bestRes = null;
      this.doContinuityFork = true;
      this.lowbounds = [0.65, 0.15, 0.85, 0, 0];
      this.highbounds = [1.45, 0.5, 1.8, 1.2, 1.2];

      const p = this.params;
      if (this.strat.includes("PT") && this.lastPubRho >= 500 && this.lastPubRho < 1499.5 && DECODED_TABLES.CSR2) {
        const pubSeek = Math.round(this.lastPubRho * 16);
        const raw = DECODED_TABLES.CSR2[String(pubSeek)] / 16;
        if (Number.isFinite(raw) && raw > this.lastPubRho) {
          this.forcedPubRho = Math.min(this.rhoCap, Math.max(this.lastPubRho + 0.5, raw + (p.ptOffset ?? 0)));
        }
      }
      this.doSimEndConditions = () => this.forcedPubRho === Infinity;

      const q1R = p.q1RatioBase ?? 7;
      const c1R = p.c1RatioBase ?? 15;
      const q2W = p.q2Weight ?? 1.8;
      const nW = p.nWeight ?? 1.3;
      this.buyingConditions = this.strat === "CSR2"
        ? [() => true, () => true, () => true, () => true, () => true]
        : [
            () => this.variables[0].cost + l10(q1R + (this.variables[0].level % 10)) < Math.min(this.variables[1].cost, this.variables[3].cost, this.variables[4].cost),
            () => this.variables[1].cost + l10(q2W) < this.variables[4].cost,
            () => this.variables[2].cost + l10(c1R + (this.variables[2].level % 10)) < Math.min(this.variables[1].cost, this.variables[3].cost, this.variables[4].cost),
            () => this.variables[3].cost + l10(nW) < this.variables[4].cost,
            () => true,
          ];
      this.variableAvailability = [() => true, () => true, () => true, () => true, () => this.milestones[1] > 0];
      this.updateMilestones();
    }
    getMilestonePriority() {
      if (this.lastPubRho < 500 && this.strat === "CSR2XL") {
        let msCond = 0;
        if (this.lastPubRho > 45) msCond = 4;
        if (this.lastPubRho > 80) msCond = 8;
        if (this.lastPubRho > 115) msCond = 20;
        if (this.lastPubRho > 220) msCond = 40;
        msCond *= (this.params.msScale ?? 1.0);
        if (
          ((this.rho.value + l10(Math.max(1e-6, msCond * 0.5)) > this.variables[3].cost ||
            (this.rho.value + l10(Math.max(1e-6, msCond)) > this.variables[4].cost && this.milestones[1] > 0) ||
            (this.curMult > 1 && this.rho.value + l10(2) > this.variables[1].cost)) &&
            this.rho.value < Math.min(this.variables[3].cost, this.variables[4].cost)) ||
          this.t > this.recursionValue[0]
        ) {
          return [0, 1, 2];
        }
        return [1, 2, 0];
      }
      return [1, 2, 0];
    }
    updateError(n) {
      const root8 = Math.sqrt(8);
      const root8p3 = root8 + 3;
      this.error = (n % 2 === 0 ? subtract(n * l10(root8p3), 0) : add2(n * l10(root8p3), 0)) - l10(root8);
    }
    searchCoast(rhodot) {
      if (this.curMult > 0.7) {
        let i = csr2CoastLen(this.lastPubRho);
        const maxMulti = ((this.totMult + l10(4) + l10(200)) / 2.203) * 10;
        const s = () => {
          const endRho = add2(this.rho.value, rhodot + this.variables[0].value * (this.maxRho >= 10 ? (this.maxRho >= 45 ? (this.maxRho >= 80 ? 1.15 : 1.1) : 1.05) : 1) + l10(i * 1.5));
          const endTauH = (Math.min(maxMulti, endRho) - this.lastPubRho) / ((this.t + i) / 3600);
          if (this.bestCoast[0] < endTauH) { this.bestCoast[0] = endTauH; this.bestCoast[1] = this.t; }
        };
        if (this.lastPubRho < 500) {
          s(); i *= 0.8; s(); i /= 0.64; s();
        } else {
          const rd = this.totMult + this.variables[0].value * (1 + 0.05 * this.milestones[0]) + this.variables[1].value + this.q;
          const qdot = this.totMult + this.variables[2].value + this.variables[4].value * 1.15 + this.error;
          const avgQ = add2(this.q + l10(2), qdot + l10(i * 1.5)) - l10(2);
          const endRho = add2(this.rho.value, rd - this.q + avgQ + l10(i * 1.5));
          const endTauH = (endRho - this.lastPubRho) / ((this.t + i) / 3600);
          if (this.bestCoast[0] < endTauH && endRho < maxMulti) { this.bestCoast[0] = endTauH; this.bestCoast[1] = this.t; }
        }
      }
    }
    extraBuyingCondition(id) { return !this.coasting[id]; }
    confirmPurchase(id) {
      if (this.forcedPubRho !== Infinity) {
        if (this.forcedPubRho - this.variables[id].cost <= this.lowbounds[id]) { this.coasting[id] = true; return false; }
        if (this.forcedPubRho - this.variables[id].cost < this.highbounds[id]) {
          const fork = this.copy();
          fork.coasting[id] = true;
          const res = fork.simulate();
          this.bestRes = getBestResult(this.bestRes, res);
        }
      }
      return true;
    }
    onVariablePurchased(id) { if (id > 2) this.updateErrorFlag = true; }
    onAnyVariablePurchased() { if (this.strat === "CSR2XL") this.searchCoast(this.totMult + this.variables[1].value + this.q); }
    tick() {
      const vq1 = this.variables[0].value * (1 + 0.05 * this.milestones[0]);
      const vc2 = this.milestones[1] > 0 ? this.variables[4].value * (1 + 0.5 * this.milestones[2]) : 0;
      if (this.updateErrorFlag) {
        const c2lvl = this.milestones[1] > 0 ? this.variables[4].level : 0;
        this.updateError(this.variables[3].value + c2lvl);
        this.updateErrorFlag = false;
      }
      if (this.lastPubRho < 500) this.searchCoast(this.totMult + this.variables[1].value + this.q);
      const qdot = this.variables[2].value + vc2 + this.error;
      this.q = add2(this.q, this.totMult + l10(this.dt) + qdot);
      this.rho.add(this.totMult + vq1 + this.variables[1].value + this.q + l10(this.dt));
    }
    copy() {
      const s = new Csr2Sim({ ...this.cfg, recursionValue: this.recursionValue });
      s.copyBaseFrom(this);
      s.q = this.q; s.updateErrorFlag = this.updateErrorFlag; s.error = this.error;
      s.forcedPubRho = this.forcedPubRho; s.coasting = this.coasting.slice();
      s.bestCoast = this.bestCoast.slice(); s.doContinuityFork = this.doContinuityFork;
      return s;
    }
    simulate() {
      if (this.forcedPubRho !== Infinity) this.pubConditions.push(() => this.maxRho >= this.forcedPubRho);
      if (this.lastPubRho >= 10 && !this.cfg.recursionValue && this.strat === "CSR2XL") {
        const probe = new Csr2Sim({ ...this.cfg, recursionValue: [Infinity, 0], recordBuys: false });
        probe.simulate();
        this.recursionValue = [probe.bestCoast[1], 1];
      }
      while (!this.endSimulation()) {
        if (this.t > this.maxPubTimeSec) return this.buildPruned();
        this.tick();
        this.updateSimStatus();
        if (this.t < this.recursionValue[0] || this.curMult < 0.7 || this.recursionValue[1] === 0) {
          this.buyVariablesFork();
        }
        if (this.lastPubRho < 500) this.updateMilestones();
        if (this.forcedPubRho === 1500 && this.maxRho >= 1497 && this.doContinuityFork) {
          this.doContinuityFork = false;
          const fork = this.copy();
          fork.forcedPubRho = Infinity;
          const res = fork.simulate();
          if (res && !res.pruned && res.pubRho > 1500) this.bestRes = getBestResult(this.bestRes, res);
        }
      }
      if (this.recursionValue[1] === 1 || this.strat !== "CSR2XL") this.trimBoughtVars();
      let extra = "";
      if (this.strat.includes("PT")) {
        extra = ` q1:${getLastLevel("q1", this.boughtVars) || this.variables[0].level} q2:${getLastLevel("q2", this.boughtVars) || this.variables[1].level} c1:${getLastLevel("c1", this.boughtVars) || this.variables[2].level}`;
      }
      return getBestResult(this.buildResult(extra), this.bestRes);
    }
  }

  const csr2Module = {
    id: "CSR2",
    name: "CSR2 — Convergents to √2",
    benchmarkLabel: "1y58d23h",
    tauFactor: 0.4,
    defaultStartTau: 0,
    defaultTargetTau: 600,
    rhoToTau: (r) => r * 0.4,
    tauToRho: (t) => t / 0.4,
    getDefaultParams() { return { q1RatioBase: 7, c1RatioBase: 15, q2Weight: 1.8, nWeight: 1.3, msScale: 1.0, ptOffset: 0 }; },
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [b, { ...b, ptOffset: -0.15 }, { ...b, ptOffset: 0.15 }, { ...b, q1RatioBase: 6, c1RatioBase: 12 }, { ...b, q2Weight: 1.5, nWeight: 1.2 }];
    },
    getParamSpace() {
      return [
        { key: "q1RatioBase", type: "number", min: 3, max: 14, step: 0.5 },
        { key: "c1RatioBase", type: "number", min: 6, max: 24, step: 1 },
        { key: "q2Weight", type: "number", min: 1.0, max: 3.0, step: 0.1 },
        { key: "nWeight", type: "number", min: 1.0, max: 2.5, step: 0.1 },
        { key: "msScale", type: "number", min: 0.5, max: 2.0, step: 0.1 },
        { key: "ptOffset", type: "number", min: -0.8, max: 0.8, step: 0.05 },
      ];
    },
    getEffectiveParamsKey(p) { return JSON.stringify(p); },
    formatParamsSummary(p) { return `CSR2XLPT(q1=${p.q1RatioBase}, c1=${p.c1RatioBase}, q2=${p.q2Weight}, n=${p.nWeight}, ptShift=${p.ptOffset})`; },
    createInitialState(startTau = 0) { return { tau: startTau, elapsedSec: 0, pubCount: 0 }; },
    simulateOnePub(state, params, simConfig) {
      const rho = state.tau / 0.4;
      const strat = rho < 10 ? "CSR2" : (rho >= 500 && rho < 1499 ? "CSR2XLPT" : "CSR2XL");
      const res = new Csr2Sim({ ...simConfig, startTau: state.tau, params, strat }).simulate();
      res.nextState = { tau: res.endTau, elapsedSec: state.elapsedSec + res.pubTime, pubCount: state.pubCount + 1 };
      return res;
    },
  };


  return csr2Module;
}
