// FI theory simulation & strategy search module.
export function createFIModule(core) {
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

  // =========================================================================
  // CT 6: FI (Fractional Integration) — sim-3.0 Best Overall (238d00h07m)
  // =========================================================================
  class FiSim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "FI", tauFactor: 0.4, multExponent: 0.1625, multFactor: 0, pubUnlockRho: 8 });
      this.q = 0; this.r = 0; this.tval = 0;
      this.milestoneUnlocks = [10, 20, 30, 70, 210, 300, 425, 530, 700, 800, 950, 1150];
      this.variables = [
        new Variable({ currency: this.rho, name: "tdot", cost: new ExponentialCost(1e25, 1e50), valueScaling: new ExponentialValue(10) }),
        new Variable({ currency: this.rho, name: "q1", cost: new FirstFreeCost(new ExponentialCost(5, 14.6)), valueScaling: new StepwisePowerSumValue(50, 23) }),
        new Variable({ currency: this.rho, name: "q2", cost: new ExponentialCost(1e7, 5e3), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "K", cost: new ExponentialCost(1e2, 10), valueScaling: new ExponentialValue(10) }),
        new Variable({ currency: this.rho, name: "m", cost: new ExponentialCost(1e4, 4.44), valueScaling: new ExponentialValue(1.5) }),
        new Variable({ currency: this.rho, name: "n", cost: new ExponentialCost(1e69, 11), valueScaling: new StepwisePowerSumValue(3, 11) }),
      ];
      this.variables[5].buy();
      this.maxFx = 0; this.maxLambda = 0; this.msstate = 0; this.msq = 0;

      const q1M = this.params.q1ModMult ?? 1.0;
      const nM = this.params.nModMult ?? 1.0;
      const isActive = this.strat.includes("d");
      const isCoast = this.strat.includes("Coast");
      this.buyingConditions = [
        () => true,
        () => (!isCoast || this.variables[1].shouldBuy) && (!isActive || (this.variables[1].cost + l10(((this.variables[1].level % 23) + 1) * q1M) < Math.min(this.variables[2].cost, this.variables[3].cost))),
        () => true,
        () => true,
        () => true,
        () => !isActive || (this.variables[5].cost + l10(((this.variables[5].level % 11) + 1) * nM) < Math.min(this.variables[2].cost, this.variables[3].cost, this.variables[4].cost)),
      ];
      this.variableAvailability = [
        () => this.variables[0].level < 4,
        () => true,
        () => true,
        () => this.milestones[1] > 0,
        () => this.milestones[3] > 0,
        () => this.milestones[4] > 0,
      ];

      if (this.strat.includes("PT") && this.lastPubRho < 1499 && DECODED_TABLES.FI) {
        const pubSeek = (Math.round(this.lastPubRho * 10) / 10).toFixed(4);
        const rawNext = parseFloat(DECODED_TABLES.FI[pubSeek]);
        if (Number.isFinite(rawNext)) {
          const nextRho = Math.max(this.lastPubRho + 0.5, rawNext + (this.params.ptOffset || 0));
          this.doSimEndConditions = () => false;
          this.pubConditions.push(() => this.maxRho >= nextRho);
        }
      }
      this.updateMilestones();
    }
    getMilestonePriority() {
      const rho = Math.max(this.maxRho, this.lastPubRho);
      const totalPoints = binaryInsertionSearch(this.milestoneUnlocks, rho);
      let availFx = binaryInsertionSearch([100, 450, 1050], rho);
      const availLambda = binaryInsertionSearch([350, 750], rho);
      const useFx3 = this.strat.includes("PermaSwap") ? this.maxRho >= 1076 : rho >= 1150;
      if (!useFx3) availFx = Math.min(availFx, 2);
      this.milestonesMax = [1, 1, 3, 1, 1, availFx, availLambda];
      const q1mnPoints = totalPoints - (2 + availFx + availLambda);
      const q1m23 = this.variables[1].level % 23;
      const qf = q1m23 < 5 ? 4 : q1m23 < 10 ? 3 : q1m23 < 20 ? 2.5 : 2;
      const qpriority = [0, 1, 5, 6, 2, 3, 4];
      const rhopriority = [0, 1, 5, 6, 3, 4, 2];
      if (this.strat.includes("MS") && q1mnPoints > 0 && q1mnPoints < 5 && this.msstate > 0) {
        if (this.msstate === 1) { this.msstate = 2; this.msq = this.q; return qpriority; }
        if (this.msstate === 2 && this.msq + l10(qf) < this.q) { this.msstate = 0; return rhopriority; }
        return qpriority;
      }
      return rhopriority;
    }
    updateMilestones() {
      super.updateMilestones();
      const fx = this.milestones[5];
      const lam = this.milestones[6];
      if (fx > this.maxFx) {
        if (fx === 1) { this.variables[2].data.cost = new ExponentialCost(1e7, 3e3); this.variables[2].reset(); this.q = 0; }
        else if (fx === 2) { this.variables[2].data.cost = new ExponentialCost(1e-10, 2.27e3); this.variables[2].reset(); this.q = 0; }
        else if (fx === 3) { this.variables[2].data.cost = new ExponentialCost(1e95, 1.08e3); this.variables[2].reset(); this.q = 0; this.msq = 0; }
        this.maxFx = fx;
      }
      if (lam > this.maxLambda) {
        if (lam === 1) { this.variables[3].data.cost = new ExponentialCost(1e-5, 37); this.variables[3].reset(); }
        else if (lam === 2) { this.variables[3].data.cost = new ExponentialCost(1e-10, 95); this.variables[3].reset(); }
        this.maxLambda = lam;
      }
    }
    approxEX(lim) { return add(lim * 6 - getFactorial(6), lim * 5 - getFactorial(5), lim * 4 - getFactorial(4), lim * 3 - getFactorial(3), lim * 2 - getFactorial(2), lim); }
    approxSin(lim) { return subtract(add2(lim * 2 - getFactorial(2), lim * 6 - getFactorial(6)), lim * 4 - getFactorial(4)); }
    approxCos(lim) { return subtract(add2(lim, lim * 5 - getFactorial(5)), lim * 3 - getFactorial(3)); }
    approxL10(lim) {
      const pos = add(lim * 2 - l10(2), lim * 4 - l10(12), lim * 6 - l10(30));
      const neg = add2(lim * 3 - l10(6), lim * 5 - l10(20));
      return subtract(pos, neg) - l10(Math.log(10));
    }
    normInt(lim) {
      const fx = this.milestones[5];
      if (fx === 0) return this.approxCos(lim);
      if (fx === 1) return this.approxSin(lim);
      if (fx === 2) return this.approxL10(lim);
      return this.approxEX(lim);
    }
    approx(kv, base) { return -this.normInt(l10(Math.PI)) - 1 / (Math.E + 1.519) + kv * l10(base); }
    tick() {
      const vq1 = this.variables[1].value * (1 + 0.01 * this.milestones[2]);
      const vden = this.approx(this.variables[3].value, 2 + this.milestones[6]);
      this.tval += ((this.variables[0].value + 1) / 5) * this.dt;
      this.q = add2(this.q, vq1 + this.variables[2].value + l10(this.dt));
      this.r = add2(this.r, vden + l10(this.dt));
      const integral = (this.milestones[0] ? this.normInt(this.q - (this.milestones[5] < 3 ? l10(Math.PI) : 0)) : this.q - l10(Math.PI)) * (1 / Math.PI);
      const vm = this.milestones[3] ? this.variables[4].value : 0;
      const vn = this.milestones[4] ? this.variables[5].value : 0;
      const rhodot = l10(this.tval) + integral + this.r + vm + vn;
      this.rho.add(this.totMult + rhodot + l10(this.dt));
    }
    onVariablePurchased(id) {
      if (id === 2 && this.msstate === 0) this.msstate = 1;
      if (id === 1 && this.strat.includes("Coast") && this.variables[1].shouldBuy && this.variables[1].coastingCapReached()) {
        this.variables[1].shouldFork = true;
      }
    }
    copy() {
      const s = new FiSim(this.cfg);
      s.copyBaseFrom(this);
      s.q = this.q; s.r = this.r; s.tval = this.tval;
      s.maxFx = this.maxFx; s.maxLambda = this.maxLambda; s.msstate = this.msstate; s.msq = this.msq;
      return s;
    }
    simulate() {
      while (!this.endSimulation()) {
        if (this.t > this.maxPubTimeSec) return this.buildPruned();
        this.tick();
        this.updateSimStatus();
        this.updateMilestones();
        this.buyVariables();
        if (this.variables[1].shouldFork) this.doForkVariable(1);
      }
      this.trimBoughtVars();
      return getBestResult(this.buildResult(), this.bestForkRes);
    }
  }

  function runFiStrat(cfg) {
    let ptCont = null;
    const rho = cfg.startTau / 0.4;
    if (cfg.strat.includes("PT") && rho < 1499 && DECODED_TABLES.FI) {
      const pubSeek = (Math.round(rho * 10) / 10).toFixed(4);
      if (parseFloat(DECODED_TABLES.FI[pubSeek]) === 1500) {
        ptCont = runFiStrat({ ...cfg, strat: cfg.strat.replace("PT", "") });
        if ((ptCont?.pubRho ?? 0) < 1500) ptCont = null;
      }
    }
    let res;
    if (cfg.strat.includes("Coast")) {
      const s1 = new FiSim({ ...cfg, strat: cfg.strat.replace("Coast", "").replace("PT", ""), recordBuys: true, needAllBuys: true });
      const r1 = s1.simulate();
      const lastQ1 = getLastLevel("q1", r1.boughtVars);
      const s2 = new FiSim(cfg);
      s2.variables[1].setOriginalCap(lastQ1);
      s2.variables[1].configureCap(cfg.params?.coastDelta ?? 6);
      res = s2.simulate();
    } else {
      res = new FiSim(cfg).simulate();
    }
    return getBestResult(res, ptCont);
  }

  const fiModule = {
    id: "FI",
    name: "FI — Fractional Integration",
    tauFactor: 0.4,
    defaultStartTau: 0,
    defaultTargetTau: 600,
    benchmarkLabel: "238d00h07m",
    rhoToTau(rho) { return rho * 0.4; },
    tauToRho(tau) { return tau / 0.4; },
    getDefaultParams() { return { q1ModMult: 1.0, nModMult: 1.0, coastDelta: 6, ptOffset: 0.0, msMode: "best" }; },
    getSeedParamsList() {
      return [
        { q1ModMult: 1.0, nModMult: 1.0, coastDelta: 6, ptOffset: 0.0, msMode: "best" },
        { q1ModMult: 0.8, nModMult: 1.0, coastDelta: 6, ptOffset: 0.0, msMode: "best" },
        { q1ModMult: 1.2, nModMult: 0.8, coastDelta: 6, ptOffset: -0.2, msMode: "best" },
        { q1ModMult: 1.0, nModMult: 1.2, coastDelta: 5, ptOffset: 0.2, msMode: "best" },
      ];
    },
    getParamSpace() {
      return [
        { key: "q1ModMult", type: "number", min: 0.5, max: 2.0, step: 0.1 },
        { key: "nModMult", type: "number", min: 0.5, max: 2.0, step: 0.1 },
        { key: "coastDelta", type: "int", min: 3, max: 7, step: 1 },
        { key: "ptOffset", type: "number", min: -1.0, max: 1.0, step: 0.1 },
        { key: "msMode", type: "choice", choices: ["best", "ms_only"] },
      ];
    },
    getEffectiveParamsKey(p) { return JSON.stringify(p); },
    formatParamsSummary(p) { return `FI Best(q1=${p.q1ModMult}, n=${p.nModMult}, Coast=${p.coastDelta}, ptShift=${p.ptOffset})`; },
    createInitialState(startTau = 0) { return { tau: startTau, elapsedSec: 0, pubCount: 0 }; },
    simulateOnePub(state, params, simConfig) {
      const rho = state.tau / 0.4;
      const strats = [];
      if (rho <= 30) strats.push("FI", "FIPTCoast", "FIPTMSCoast");
      if (rho < 950) {
        strats.push("FIMSdCoast");
        if (params.msMode !== "ms_only") strats.push("FIMSCoast", "FIdCoast");
      } else if (rho >= 1000 && rho <= 1300) {
        strats.push("FIdPermaSwapCoast", "FIdCoast");
        if (rho >= 1025 && rho < 1150) strats.push("FIMSdPermaSwapCoast");
      } else {
        strats.push("FIdCoast");
        if (rho < 1499) strats.push("FIPTCoast");
      }
      let best = null;
      for (const st of strats) {
        const r = runFiStrat({ ...simConfig, startTau: state.tau, params, strat: st });
        best = getBestResult(best, r);
      }
      best.nextState = { tau: best.endTau, elapsedSec: state.elapsedSec + best.pubTime, pubCount: state.pubCount + 1 };
      return best;
    },
  };


  return fiModule;
}
