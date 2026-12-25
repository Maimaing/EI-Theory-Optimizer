// BaP theory simulation & strategy search module.
export function createBaPModule(core) {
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
  // CT 5: BaP (Basel Problem) — Best Overall: BaPAIMS (<250) / BaPAI (>=250 + PubTable)
  // ===========================================================================
  class BapSim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "BaP", tauFactor: 0.4, multExponent: 0.132075, multFactor: l10(5), pubUnlockRho: 7 });
      this.q = new Array(9).fill(-1e60);
      this.r = -1e60;
      this.t_var = 0;
      this.milestoneUnlocks = [10, 15, 20, 25, 30, 40, 50, 70, 90, 120, 150, 200, 250, 300, 400, 500, 600, 700, 800, 1000];
      this.variables = [
        new Variable({ currency: this.rho, name: "tdot", cost: new ExponentialCost(1e6, 1e6), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "c1", cost: new FirstFreeCost(new ExponentialCost(0.0625, 0.25, true)), valueScaling: new StepwisePowerSumValue(65536, 64) }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(16, 4, true), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c3", cost: new ExponentialCost(19683, 19683), valueScaling: new ExponentialValue(3) }),
        new Variable({ currency: this.rho, name: "c4", cost: new ExponentialCost(4 ** 16, 32, true), valueScaling: new ExponentialValue(4) }),
        new Variable({ currency: this.rho, name: "c5", cost: new ExponentialCost(5 ** 25, 25 * l2(5), true), valueScaling: new ExponentialValue(5) }),
        new Variable({ currency: this.rho, name: "c6", cost: new ExponentialCost(6 ** 36, 36 * l2(6), true), valueScaling: new ExponentialValue(6) }),
        new Variable({ currency: this.rho, name: "c7", cost: new ExponentialCost(7 ** 49, 49 * l2(7), true), valueScaling: new ExponentialValue(7) }),
        new Variable({ currency: this.rho, name: "c8", cost: new ExponentialCost(8 ** 64, 64 * l2(8), true), valueScaling: new ExponentialValue(8) }),
        new Variable({ currency: this.rho, name: "c9", cost: new ExponentialCost(9 ** 81, 81 * l2(9), true), valueScaling: new ExponentialValue(9) }),
        new Variable({ currency: this.rho, name: "c10", cost: new ExponentialCost(10 ** 100, 100 * l2(10), true), valueScaling: new ExponentialValue(10) }),
        new Variable({ currency: this.rho, name: "n", cost: new ExponentialCost(10 ** 40, 60 * l2(10), true), valueScaling: new StepwisePowerSumValue(6, 16, 1) }),
      ];
      this.forcedPubRho = Infinity;
      this.doContinuityFork = true;
      this.bestRes = null;
      const p = this.params;
      if (this.lastPubRho < 1480 && DECODED_TABLES.BaP) {
        const pubSeek = this.lastPubRho < 100 ? Math.round(this.lastPubRho * 4) / 4 : Math.round(this.lastPubRho);
        const raw = parseFloat(DECODED_TABLES.BaP[pubSeek.toFixed(2)]);
        if (Number.isFinite(raw) && raw > this.lastPubRho) {
          this.forcedPubRho = Math.min(this.rhoCap, Math.max(this.lastPubRho + 0.5, raw + (p.ptOffset ?? 0)));
        }
      }
      this.doSimEndConditions = () => this.forcedPubRho === Infinity;
      this.buyingConditions = [];
      this.variableAvailability = [
        () => this.variables[0].level < 4, () => true, () => true,
        () => this.milestones[3] > 0, () => this.milestones[3] > 1, () => this.milestones[3] > 2,
        () => this.milestones[3] > 3, () => this.milestones[3] > 4, () => this.milestones[3] > 5,
        () => this.milestones[3] > 6, () => this.milestones[3] > 7, () => this.milestones[4] > 0,
      ];
      this.updateMilestones();
    }
    getMilestonePriority() {
      const rho = Math.max(this.lastPubRho, this.maxRho);
      const aPoints = [20, 30, 50, 80, 140, 240, 400, 600, 800];
      const qPoints = [25, 40, 60, 100, 180, 300, 500, 700];
      const aMax = binaryInsertionSearch(aPoints, rho);
      const qMax = binaryInsertionSearch(qPoints, rho);
      const useN = rho >= 1000 && this.maxRho >= 940 ? 1 : 0;
      this.milestonesMax = [1, 1, aMax, qMax, useN];
      if (this.strat === "BaPAIMS") {
        const period = this.params.msPeriod ?? 300;
        const qDur = period * (this.params.msQFrac ?? (1 / 3));
        return (this.t % period) < qDur ? [0, 1, 3, 2, 4] : [0, 1, 2, 3, 4];
      }
      return [0, 1, 2, 3, 4];
    }
    getRdot(c1, rMs) {
      if (c1 <= 2) {
        const v = 10 ** c1;
        let sum = 0;
        for (let i = 1; i < v + 0.001; i++) sum += 1 / (i * i);
        if (rMs) return l10(1 / ((Math.PI * Math.PI) / 6 - sum));
        return l10(sum + 1 / (v * v));
      }
      const approxSum = add2(-c1, -l10(2) - 2 * c1);
      if (rMs) return c1 <= 10 ? -approxSum : c1;
      return add2(subtract(l10((Math.PI * Math.PI) / 6), approxSum), -2 * c1);
    }
    getA(level, nUnlocked, nVal) {
      if (nUnlocked) {
        let ps = 0;
        if (nVal <= 100) { for (let i = 1; i <= nVal + 0.01; i++) ps += 1 / (i * i); }
        else ps = (Math.PI * Math.PI) / 6 - (1 / (nVal + 1) + 1 / (2 * (nVal + 1) * (nVal + 1)));
        return 12 / (Math.PI * Math.PI) - 1.0 / ps;
      }
      let a = 0.3;
      for (let i = 9; i > 9 - level; i--) a += (i * i) / 1000;
      return a;
    }
    getNextCoast() {
      let nextCoast = this.forcedPubRho;
      const rho = Math.max(this.maxRho, this.lastPubRho);
      const pts = [10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 100, 140, 150, 180, 200, 240, 300, 400, 500, 600, 700, 1000];
      for (const pt of pts) if (nextCoast > pt && rho < pt) nextCoast = pt;
      return nextCoast;
    }
    getVariableWeights() {
      const rawCost = this.variables.map((v) => v.cost);
      const nextCoast = this.getNextCoast();
      const minLayerCost = Math.min(...rawCost.slice(2, this.milestones[4] + 3));
      const nextm64 = 64 - ((this.variables[1].level - 1) % 64);
      const p2 = 2 ** 0.25;
      const nextm64Cost = rawCost[1] + l10((p2 ** nextm64 - 1) / (p2 - 1));
      const coast64 = nextm64Cost < minLayerCost + l10(this.params.c1Coast64Mult ?? 2) && this.milestones[0] > 0;
      const coastMargin = l10(this.params.coastMargin ?? 25);
      if (this.maxRho > nextCoast - coastMargin) return new Array(12).fill(Infinity);
      if (coast64) return [0, 0, ...new Array(9).fill(l10(4)), 0];
      return [0, this.milestones[0] > 0 ? l10(Math.max(1e-6, this.variables[1].level % 64)) : this.variables[1].level < 65 ? l10(2) : Infinity, ...new Array(9).fill(0), 0];
    }
    tick() {
      this.t_var += (1 + this.variables[0].level) * this.dt;
      if (this.milestones[3] > 7) this.q[8] = add2(this.q[8], this.variables[10].value + l10(this.dt));
      for (let i = 9; i >= 2; i--) {
        if (this.milestones[3] > i - 3) {
          this.q[i - 2] = add2(this.q[i - 2], this.variables[i].value + (this.milestones[3] > i - 2 ? this.q[i - 1] : 0) + l10(this.dt));
        }
      }
      this.r = add2(this.r, this.getRdot(this.variables[1].value, this.milestones[0] > 0) + l10(this.dt));
      const vn = this.milestones[4] > 0 ? 10 ** this.variables[11].value : 0;
      const A = this.getA(this.milestones[2], this.milestones[4] > 0, vn);
      const rhodot = this.milestones[1] === 0
        ? this.totMult + (l10(this.t_var) + this.q[0] + this.r) * A
        : this.totMult + l10(this.t_var) + (this.q[0] + this.r) * A;
      this.rho.add(rhodot + l10(this.dt));
    }
    copy() {
      const s = new BapSim(this.cfg);
      s.copyBaseFrom(this);
      s.q = this.q.slice(); s.r = this.r; s.t_var = this.t_var;
      s.forcedPubRho = this.forcedPubRho; s.doContinuityFork = this.doContinuityFork;
      return s;
    }
    simulate() {
      if (this.forcedPubRho !== Infinity) this.pubConditions.push(() => this.maxRho >= this.forcedPubRho);
      while (!this.endSimulation()) {
        if (this.t > this.maxPubTimeSec) return this.buildPruned();
        this.tick();
        this.updateSimStatus();
        this.updateMilestones();
        this.buyVariablesWeight();
        if (this.forcedPubRho === 1500 && this.maxRho >= 1495 && this.doContinuityFork) {
          this.doContinuityFork = false;
          const fork = this.copy();
          fork.forcedPubRho = Infinity;
          const res = fork.simulate();
          if (res && !res.pruned && res.pubRho >= 1500) this.bestRes = getBestResult(this.bestRes, res);
        }
      }
      this.trimBoughtVars();
      return getBestResult(this.buildResult(""), this.bestRes);
    }
  }

  const bapModule = {
    id: "BaP",
    name: "BaP — Basel Problem",
    benchmarkLabel: "151d13h48m",
    tauFactor: 0.4,
    defaultStartTau: 0,
    defaultTargetTau: 600,
    rhoToTau: (r) => r * 0.4,
    tauToRho: (t) => t / 0.4,
    getDefaultParams() { return { msPeriod: 300, msQFrac: 0.3333, coastMargin: 25, c1Coast64Mult: 2.0, ptOffset: 0 }; },
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [b, { ...b, ptOffset: -0.2 }, { ...b, ptOffset: 0.2 }, { ...b, coastMargin: 15, c1Coast64Mult: 2.5 }, { ...b, msPeriod: 240, msQFrac: 0.4 }];
    },
    getParamSpace() {
      return [
        { key: "msPeriod", type: "int", min: 120, max: 480, step: 30 },
        { key: "msQFrac", type: "number", min: 0.15, max: 0.65, step: 0.05 },
        { key: "coastMargin", type: "number", min: 5, max: 60, step: 5 },
        { key: "c1Coast64Mult", type: "number", min: 1.0, max: 5.0, step: 0.25 },
        { key: "ptOffset", type: "number", min: -1.0, max: 1.0, step: 0.1 },
      ];
    },
    getEffectiveParamsKey(p) { return JSON.stringify(p); },
    formatParamsSummary(p) { return `BaPAI(MS=${p.msPeriod}s, Coast=${p.coastMargin}, c1-64=${p.c1Coast64Mult}, ptShift=${p.ptOffset})`; },
    createInitialState(startTau = 0) { return { tau: startTau, elapsedSec: 0, pubCount: 0 }; },
    simulateOnePub(state, params, simConfig) {
      const rho = state.tau / 0.4;
      let res;
      if (rho < 250) {
        const rAI = new BapSim({ ...simConfig, startTau: state.tau, params, strat: "BaPAI" }).simulate();
        const rMS = new BapSim({ ...simConfig, startTau: state.tau, params, strat: "BaPAIMS" }).simulate();
        res = getBestResult(rAI, rMS);
      } else {
        res = new BapSim({ ...simConfig, startTau: state.tau, params, strat: "BaPAI" }).simulate();
      }
      res.nextState = { tau: res.endTau, elapsedSec: state.elapsedSec + res.pubTime, pubCount: state.pubCount + 1 };
      return res;
    },
  };



  return bapModule;
}
