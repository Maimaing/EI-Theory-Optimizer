// EF theory simulation & strategy search module.
export function createEFModule(core) {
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
  // CT 3: EF (Euler's Formula) — Best Overall: EFd (<10), EFAI (>=10 + PubTable)
  // ===========================================================================
  class EfSim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "EF", tauFactor: 1.6, multExponent: 0.09675, pubUnlockRho: 10 });
      this.R = new Currency("R");
      this.I = new Currency("I");
      this.q = 0; this.t_var = 0; this.nextMilestoneCost = Infinity;
      this.milestoneUnlocks = [10, 20, 30, 40, 50, 70, 90, 110, 130, 150, 250, 275, 300, 325];
      this.milestonesMax = [2, 3, 5, 2, 2];
      this.variables = [
        new Variable({ name: "tdot", currency: this.rho, cost: new ExponentialCost(1e6, 1e6), valueScaling: new ExponentialValue(10) }),
        new Variable({ name: "q1", currency: this.rho, cost: new FirstFreeCost(new ExponentialCost(10, 1.61328)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ name: "q2", currency: this.rho, cost: new ExponentialCost(5, 60), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "b1", currency: this.R, cost: new FirstFreeCost(new ExponentialCost(20, 200)), valueScaling: new StepwisePowerSumValue(2, 10, 1) }),
        new Variable({ name: "b2", currency: this.R, cost: new ExponentialCost(100, 2), valueScaling: new ExponentialValue(1.1) }),
        new Variable({ name: "c1", currency: this.I, cost: new FirstFreeCost(new ExponentialCost(20, 200)), valueScaling: new StepwisePowerSumValue(2, 10, 1) }),
        new Variable({ name: "c2", currency: this.I, cost: new ExponentialCost(100, 2), valueScaling: new ExponentialValue(1.1) }),
        new Variable({ name: "a1", currency: this.rho, cost: new FirstFreeCost(new ExponentialCost(2000, 2.2, true)), valueScaling: new StepwisePowerSumValue(2, 10, 1) }),
        new Variable({ name: "a2", currency: this.R, cost: new ExponentialCost(500, 2.2, true), valueScaling: new StepwisePowerSumValue(40, 10, 1) }),
        new Variable({ name: "a3", currency: this.I, cost: new ExponentialCost(500, 2.2, true), valueScaling: new ExponentialValue(2) }),
      ];

      this.forcedPubRho = Infinity;
      const p = this.params;
      if (this.lastPubRho < 374 && this.strat !== "EF" && DECODED_TABLES.EF) {
        const pubSeek = Math.round(this.lastPubRho * 32);
        const raw = DECODED_TABLES.EF[String(pubSeek)] / 32;
        if (Number.isFinite(raw) && raw > this.lastPubRho) {
          this.forcedPubRho = Math.min(this.rhoCap, Math.max(this.lastPubRho + 0.5, raw + (p.ptOffset ?? 0)));
        }
      }
      this.coasting = new Array(10).fill(false);
      this.bestRes = null;
      this.doContinuityFork = true;
      this.depth = 0;
      this.doSimEndConditions = () => this.forcedPubRho === Infinity;

      const q1R = p.q1RatioBase ?? 10;
      const a1R = p.a1RatioBase ?? 4;
      const bcR = p.bcRatio ?? 5;
      this.buyingConditions = this.strat === "EFd"
        ? [() => true, () => this.variables[1].cost + 1 < this.variables[2].cost, () => true, () => this.curMult < 1, () => this.curMult < 1, () => this.curMult < 1, () => this.curMult < 1, () => this.variables[6].cost + l10(2.5) < this.variables[2].cost, () => true, () => true]
        : [
            () => true,
            () => this.variables[1].cost + l10(q1R + (this.variables[1].level % 10)) < this.variables[2].cost,
            () => true,
            () => this.variables[3].cost + l10(bcR) < this.variables[8].cost || this.milestones[1] < 2 || this.curMult < 1,
            () => this.variables[4].cost + l10(bcR) < this.variables[8].cost || this.milestones[1] < 2 || this.curMult < 1,
            () => this.variables[5].cost + l10(bcR) < this.variables[9].cost || this.milestones[1] < 2 || this.curMult < 1,
            () => this.variables[6].cost + l10(bcR) < this.variables[9].cost || this.milestones[1] < 2 || this.curMult < 1,
            () => this.variables[7].cost + l10(a1R + (this.variables[7].level % 10) / 2) < this.variables[2].cost || this.coasting[2],
            () => true,
            () => true,
          ];
      this.variableAvailability = [
        () => this.variables[0].level < 4, () => true, () => true,
        () => this.milestones[0] > 0, () => this.milestones[0] > 0,
        () => this.milestones[0] > 1, () => this.milestones[0] > 1,
        () => this.milestones[1] > 0, () => this.milestones[1] > 1, () => this.milestones[1] > 2,
      ];
      this.updateMilestones();
    }
    getMilestonePriority() { return [0, 1, 2, 3, 4]; }
    updateMilestones() {
      const rho = Math.max(this.lastPubRho, this.maxRho);
      const stage = binaryInsertionSearch(this.milestoneUnlocks, rho);
      this.nextMilestoneCost = this.milestoneUnlocks[stage] || Infinity;
      super.updateMilestones();
      const b2Pow = 1.1 + 0.01 * this.milestones[3];
      if (this.variables[4].valueScaling.power !== b2Pow) { this.variables[4].valueScaling.power = b2Pow; this.variables[4].reCalculate(); }
      const c2Pow = 1.1 + 0.0125 * this.milestones[4];
      if (this.variables[6].valueScaling.power !== c2Pow) { this.variables[6].valueScaling.power = c2Pow; this.variables[6].reCalculate(); }
    }
    extraBuyingCondition(id) { return !this.coasting[id]; }
    confirmPurchase(id) {
      const nextCoast = Math.min(this.forcedPubRho, this.nextMilestoneCost);
      const lowbounds = [0, 0.6, 0.2, 0, 0, 0, 0, 0.3, 0, 0];
      const highbounds = [0, 1.8, 1.5, 0, 0, 0, 0, 1.5, 0, 0];
      const doDyn = this.forcedPubRho === Infinity && this.strat !== "EF";
      const forcedDyn = id === 1 && (this.coasting[2] || this.coasting[7]);
      const dynCond = (id === 1 && this.curMult > 1.2) || (id === 2 && this.curMult > 1.6) || (id === 7 && this.curMult > 1.4);
      if (this.forcedPubRho - this.variables[id].cost <= lowbounds[id] || (doDyn && forcedDyn)) {
        this.coasting[id] = true;
        return false;
      }
      if (nextCoast - this.variables[id].cost < highbounds[id] || (doDyn && dynCond)) {
        if (this.depth < 60) {
          const fork = this.copy();
          fork.coasting[id] = true;
          const res = fork.simulate();
          this.bestRes = getBestResult(this.bestRes, res);
        }
      }
      return true;
    }
    tick() {
      const logbonus = l10(this.dt) + this.totMult;
      this.q = add2(this.q, this.variables[1].value + this.variables[2].value + logbonus);
      this.t_var += this.dt * (this.variables[0].level / 5 + 0.2);
      const b = this.variables[3].value + this.variables[4].value;
      const c = this.variables[5].value + this.variables[6].value;
      const R = b + l10(Math.abs(Math.cos(this.t_var)));
      const I = c + l10(Math.abs(Math.sin(this.t_var)));
      if (this.milestones[0] > 0) this.R.add(logbonus + R * 2);
      if (this.milestones[0] > 1) this.I.add(logbonus + I * 2);
      const a = this.milestones[1] > 0 ? (this.variables[7].value + this.variables[8].value + this.variables[9].value) * (0.1 * this.milestones[2] + 1) : 0;
      if (this.milestones[0] === 0) this.rho.add(logbonus + (l10(this.t_var) + this.q * 2) / 2);
      else if (this.milestones[0] === 1) this.rho.add(logbonus + add2(l10(this.t_var) + this.q * 2, this.R.value * 2) / 2);
      else this.rho.add(logbonus + a + add(l10(this.t_var) + this.q * 2, this.R.value * 2, this.I.value * 2) / 2);
    }
    copy() {
      const s = new EfSim(this.cfg);
      s.copyBaseFrom(this);
      s.R.value = this.R.value; s.I.value = this.I.value; s.q = this.q; s.t_var = this.t_var;
      s.nextMilestoneCost = this.nextMilestoneCost; s.forcedPubRho = this.forcedPubRho;
      s.coasting = this.coasting.slice(); s.depth = this.depth + 1; s.doContinuityFork = this.doContinuityFork;
      s.updateMilestones();
      return s;
    }
    simulate() {
      if (this.forcedPubRho !== Infinity) this.pubConditions.push(() => this.maxRho >= this.forcedPubRho);
      while (!this.endSimulation()) {
        if (this.t > this.maxPubTimeSec) return this.buildPruned();
        this.tick();
        this.updateSimStatus();
        const prevM = this.nextMilestoneCost;
        if (this.lastPubRho <= 325) this.updateMilestones();
        if (this.nextMilestoneCost > prevM) this.coasting.fill(false);
        this.buyVariablesFork();
        if (this.forcedPubRho === 375 && this.maxRho >= 371 && this.doContinuityFork) {
          this.doContinuityFork = false;
          const fork = this.copy();
          fork.forcedPubRho = Infinity;
          const res = fork.simulate();
          if (res && !res.pruned && res.pubRho > 375) this.bestRes = getBestResult(this.bestRes, res);
        }
      }
      this.trimBoughtVars();
      const q1L = getLastLevel("q1", this.boughtVars) || this.variables[1].level;
      const q2L = getLastLevel("q2", this.boughtVars) || this.variables[2].level;
      const a1L = getLastLevel("a1", this.boughtVars) || this.variables[7].level;
      return getBestResult(this.buildResult(` q1:${q1L} q2:${q2L} a1:${a1L}`), this.bestRes);
    }
  }

  const efModule = {
    id: "EF",
    name: "EF — Euler's Formula",
    benchmarkLabel: "125d08h03m",
    tauFactor: 1.6,
    defaultStartTau: 0,
    defaultTargetTau: 600,
    rhoToTau: (r) => r * 1.6,
    tauToRho: (t) => t / 1.6,
    getDefaultParams() { return { q1RatioBase: 10, a1RatioBase: 4, bcRatio: 5, ptOffset: 0 }; },
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [b, { ...b, ptOffset: -0.1 }, { ...b, ptOffset: 0.1 }, { ...b, q1RatioBase: 8, a1RatioBase: 3.5 }, { ...b, q1RatioBase: 12, bcRatio: 4 }];
    },
    getParamSpace() {
      return [
        { key: "q1RatioBase", type: "number", min: 4, max: 18, step: 0.5 },
        { key: "a1RatioBase", type: "number", min: 1.5, max: 8, step: 0.5 },
        { key: "bcRatio", type: "number", min: 2, max: 10, step: 0.5 },
        { key: "ptOffset", type: "number", min: -0.5, max: 0.5, step: 0.05 },
      ];
    },
    getEffectiveParamsKey(p) { return JSON.stringify(p); },
    formatParamsSummary(p) { return `EFAI(q1=${p.q1RatioBase}, a1=${p.a1RatioBase}, bc=${p.bcRatio}, ptShift=${p.ptOffset})`; },
    createInitialState(startTau = 0) { return { tau: startTau, elapsedSec: 0, pubCount: 0 }; },
    simulateOnePub(state, params, simConfig) {
      const rho = state.tau / 1.6;
      const strat = rho < 10 ? "EFd" : "EFAI";
      const res = new EfSim({ ...simConfig, startTau: state.tau, params, strat }).simulate();
      res.nextState = { tau: res.endTau, elapsedSec: state.elapsedSec + res.pubTime, pubCount: state.pubCount + 1 };
      return res;
    },
  };


  return efModule;
}
