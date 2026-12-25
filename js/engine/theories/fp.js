// FP theory simulation & strategy search module.
export function createFPModule(core) {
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
  // CT 7: FP (Fractal Patterns) — sim-3.0 Best Overall (97d04h22m)
  // =========================================================================
  const fpStepwiseSum = (level, base, length) => {
    if (level <= length) return level;
    level -= length;
    const cycles = Math.floor(level / length);
    const mod = level - cycles * length;
    return base * (cycles + 1) * ((length * cycles) / 2 + mod) + length + level;
  };

  class FpSim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "FP", tauFactor: 0.3, multExponent: 0.331, multFactor: l10(5), pubUnlockRho: 12 });
      this.q = 0; this.r = 0; this.t_var = 0;
      this.T_n = 1; this.U_n = 1; this.S_n = 0; this.n = 1;
      this.updateN_flag = true;
      this.milestoneUnlocks = [l10(5e22), 95, 175, 300, 385, 420, 550, 600, 700, 1500];
      this.milestonesMax = [2, 2, 3, 1, 1, 1];
      this.variables = [
        new Variable({ currency: this.rho, name: "tdot", cost: new ExponentialCost(1e4, 1e4), valueScaling: new ExponentialValue(10) }),
        new Variable({ currency: this.rho, name: "c1", cost: new FirstFreeCost(new ExponentialCost(10, 1.4)), valueScaling: new StepwisePowerSumValue(150, 100) }),
        new Variable({ currency: this.rho, name: "c2", cost: new CompositeCost(15, new ExponentialCost(1e15, 40), new ExponentialCost(1e37, 16.42)), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "q1", cost: new FirstFreeCost(new ExponentialCost(1e35, 12)), valueScaling: new StepwisePowerSumValue(10, 10) }),
        new Variable({ currency: this.rho, name: "q2", cost: new ExponentialCost(1e76, 1e3), valueScaling: new ExponentialValue(10) }),
        new Variable({ currency: this.rho, name: "r1", cost: new FirstFreeCost(new CompositeCost(285, new ExponentialCost(1e80, 25), new ExponentialCost("1e480", 150))), valueScaling: new StepwisePowerSumValue(2, 5) }),
        new Variable({ currency: this.rho, name: "n", cost: new ExponentialCost(1e4, 3e6), valueScaling: new ExponentialValue(10) }),
        new Variable({ currency: this.rho, name: "s", cost: new ExponentialCost("1e730", 1e30), valueScaling: new VariableSValue() }),
      ];

      const burstStart = this.params.c1BurstStart ?? 85;
      const c2M = this.params.c2Margin ?? 0.1;
      const q1M = this.params.q1ModMult ?? 2.0;
      const q2M = this.params.q2Margin ?? 0.1;
      if (this.strat === "FP" || this.strat === "FPcoast") {
        this.buyingConditions = Array.from({ length: 8 }, () => () => true);
      } else if (this.strat === "FPd" || this.strat === "FPdMS") {
        this.buyingConditions = [
          () => true,
          () => this.variables[1].cost + l10((this.variables[1].level % 100) + 1) < this.variables[2].cost,
          () => true, () => true, () => true, () => true, () => true, () => true,
        ];
      } else {
        this.buyingConditions = [
          () => true,
          () => {
            const mod100 = this.variables[1].level % 100;
            if (mod100 > burstStart) {
              const base = this.variables[1].level - mod100;
              const totalCost = this.variables[1].getCostForLevels(base + mod100, base + 101);
              if (totalCost < this.variables[2].cost && (this.milestones[4] === 0 || totalCost < this.variables[7].cost)) return true;
            }
            const c1Adj = this.variables[1].cost + l10(mod100 + 1);
            return c1Adj < this.variables[2].cost && (this.milestones[4] === 0 || c1Adj < this.variables[7].cost);
          },
          () => this.milestones[4] === 0 || this.variables[2].cost + c2M < this.variables[7].cost,
          () => this.variables[3].cost + l10(((this.variables[3].level % 10) + 1) * q1M) < this.variables[4].cost,
          () => this.milestones[4] === 0 || this.variables[4].cost + q2M < this.variables[7].cost,
          () => true, () => true, () => true,
        ];
      }
      this.variableAvailability = [
        () => this.variables[0].level < 4,
        () => true,
        () => true,
        () => this.milestones[0] > 0,
        () => this.milestones[0] > 0,
        () => this.milestones[0] > 1,
        () => true,
        () => this.milestones[4] > 0,
      ];

      this.forcedPubRho = Infinity;
      this.coasting = new Array(8).fill(false);
      this.bestRes = null;
      this.doContinuityFork = true;
      this.lastMs4Logged = -1;
      if (this.lastPubRho >= 1200 && this.lastPubRho < 3490 && this.strat !== "FP") {
        const tbl = this.lastPubRho < 1990 ? DECODED_TABLES.FP : DECODED_TABLES.FP_EXT;
        if (tbl) {
          const pubseek = Math.round(this.lastPubRho * 8);
          const raw = tbl[pubseek.toString()];
          if (raw !== undefined) this.forcedPubRho = Math.max(this.lastPubRho + 0.5, raw / 8 + (this.params.ptOffset || 0));
        }
      }
      this.doSimEndConditions = () => this.forcedPubRho === Infinity;
      this.updateMilestones();
    }
    getMilestonePriority() { return [0, 1, 2, 3, 4, 5]; }
    approx(n) { n++; return l10(1 / 6) + add2(l10(2) * (2 * n), l10(2)); }
    T(n) {
      if (n === 0) return 0;
      const lg = Math.log2(n);
      if (lg % 1 === 0) return (2 ** (2 * lg + 1) + 1) / 3;
      const i = n - (2 ** Math.floor(lg));
      return this.T(2 ** Math.floor(lg)) + 2 * this.T(i) + this.T(i + 1) - 1;
    }
    V(n) {
      if (n === 0) return 0;
      const lg = Math.log2(n);
      if (lg % 1 === 0) return 2 ** (2 * lg);
      const i = n - (2 ** Math.floor(lg));
      return 2 ** (2 * Math.floor(lg)) + 3 * this.V(i);
    }
    U(n) { return (4 / 3) * this.V(n) - (1 / 3); }
    S(n) {
      if (n === 0) return 0;
      if (this.milestones[3] === 0) return l10(3) * (n - 1);
      return l10(1 / 3) + subtract(l10(2) + l10(3) * n, l10(3));
    }
    updateN() {
      this.T_n = this.T(this.n);
      this.U_n = this.U(this.n);
      this.S_n = this.S(Math.floor(Math.sqrt(this.n)));
    }
    extraBuyingCondition(id) { return !this.coasting[id]; }
    confirmPurchase(id) {
      if (this.forcedPubRho !== Infinity) {
        const lowbounds = [0, 0.3, 0.15, 0.3, 0.3, 0.1, 0, 0];
        const highbounds = [0, 3.5, 0.5, 3.5, 1, 3.5, 1.5, 0];
        if (this.forcedPubRho - this.variables[id].cost <= lowbounds[id]) {
          this.coasting[id] = true;
          if (this.recordBuys) {
            this.boughtVars.push({ type: "coast", variable: `Coast (${this.variables[id].name} stop)`, level: this.variables[id].level, cost: this.maxRho, timeStamp: this.t, symbol: "rho" });
          }
          return false;
        }
        if (this.forcedPubRho - this.variables[id].cost < highbounds[id]) {
          const fork = this.copy();
          fork.coasting[id] = true;
          if (fork.recordBuys) {
            fork.boughtVars.push({ type: "coast", variable: `Coast (${fork.variables[id].name} stop)`, level: fork.variables[id].level, cost: fork.maxRho, timeStamp: fork.t, symbol: "rho" });
          }
          const forkres = fork.simulate();
          this.bestRes = getBestResult(this.bestRes, forkres);
        }
      }
      return true;
    }
    onVariablePurchased(id) { if (id === 6) this.updateN_flag = true; }
    copy() {
      const s = new FpSim(this.cfg);
      s.copyBaseFrom(this);
      s.q = this.q; s.r = this.r; s.t_var = this.t_var;
      s.T_n = this.T_n; s.U_n = this.U_n; s.S_n = this.S_n; s.n = this.n;
      s.updateN_flag = this.updateN_flag; s.forcedPubRho = this.forcedPubRho;
      s.coasting = this.coasting.slice(); s.doContinuityFork = this.doContinuityFork;
      s.lastMs4Logged = this.lastMs4Logged;
      return s;
    }
    tick() {
      if (this.updateN_flag) {
        const t1 = fpStepwiseSum(this.variables[6].level, 1, 40);
        const t2 = this.milestones[1] > 0 ? Math.floor(fpStepwiseSum(Math.max(0, this.variables[6].level - 30), 1, 35) * 2) : 0;
        const t3 = this.milestones[1] > 1 ? Math.floor(fpStepwiseSum(Math.max(0, this.variables[6].level - 69), 1, 30) * 2.4) : 0;
        this.n = Math.min(20000, 1 + t1 + t2 + t3);
        this.updateN();
        this.updateN_flag = false;
      }
      if (this.strat.includes("MS") && this.lastPubRho > 700 && this.variables[7].value < 2) {
        const nextMs4 = (this.ticks % 20 < 10 / this.variables[7].value) ? 0 : 1;
        if (this.recordBuys && this.t > 0 && this.lastMs4Logged !== -1 && nextMs4 !== this.lastMs4Logged && this.maxRho + this.boughtVarsDelta > this.lastPubRho) {
          this.boughtVars.push({ type: "ms", variable: `MS (s ${this.lastMs4Logged}→${nextMs4})`, level: nextMs4, cost: this.maxRho, timeStamp: this.t, symbol: "rho" });
        }
        this.milestones[4] = nextMs4;
        this.lastMs4Logged = nextMs4;
      }
      const vq1 = this.variables[3].value - l10(1 + 1000 / (this.variables[3].level ** 1.5));
      const vr1 = this.variables[5].value - l10(1 + 1e9 / (this.variables[5].level ** 4));
      const A = this.approx(this.variables[4].level);
      this.t_var += (this.variables[0].level / 5 + 0.2) * this.dt;
      const qdot = vq1 + A + l10(this.U_n) * (7 + (this.milestones[4] > 0 ? this.variables[7].value : 0)) - 3;
      if (this.milestones[0] > 0) this.q = add2(this.q, qdot + l10(this.dt));
      const vSn = this.S_n * (1 + 0.6 * this.milestones[2]);
      const rdot = this.milestones[5] < 1
        ? vr1 + (l10(this.T_n) + l10(this.U_n)) * l10(this.n) + vSn
        : vr1 + (l10(this.T_n) + l10(this.U_n)) * (l10(this.U_n * 2) / 2) + vSn;
      if (this.milestones[0] > 1) this.r = add2(this.r, rdot + l10(this.dt));
      let rhodot = this.totMult + this.variables[1].value + this.variables[2].value + l10(this.T_n) * (7 + (this.milestones[4] > 0 ? this.variables[7].value - 2 : 0)) + l10(this.t_var);
      if (this.milestones[0] > 0) rhodot += this.q;
      if (this.milestones[0] > 1) rhodot += this.r;
      this.rho.add(rhodot + l10(this.dt));
    }
    simulate() {
      if (this.forcedPubRho !== Infinity) this.pubConditions.push(() => this.maxRho >= this.forcedPubRho);
      else this.simEndConditions.push(() => this.curMult > 10000);
      while (!this.endSimulation()) {
        if (this.t > this.maxPubTimeSec) return this.buildPruned();
        this.tick();
        this.updateSimStatus();
        this.updateMilestones();
        this.buyVariablesFork();
        if (this.forcedPubRho === 2000 && this.maxRho >= 1996 && this.doContinuityFork && DECODED_TABLES.FP_EXT) {
          this.doContinuityFork = false;
          const fork = this.copy();
          const pubseek = Math.round(this.lastPubRho * 8);
          const raw = DECODED_TABLES.FP_EXT[pubseek.toString()];
          fork.forcedPubRho = raw !== undefined ? raw / 8 + (this.params.ptOffset || 0) : Infinity;
          if (fork.forcedPubRho > 2000) {
            const res = fork.simulate();
            this.bestRes = getBestResult(this.bestRes, res);
          }
        }
      }
      this.trimBoughtVars();
      return getBestResult(this.buildResult(), this.bestRes);
    }
  }

  const fpModule = {
    id: "FP",
    name: "FP — Fractal Patterns",
    tauFactor: 0.3,
    defaultStartTau: 0,
    defaultTargetTau: 600,
    benchmarkLabel: "97d04h22m",
    rhoToTau(rho) { return rho * 0.3; },
    tauToRho(tau) { return tau / 0.3; },
    getDefaultParams() { return { c1BurstStart: 85, c2Margin: 0.1, q1ModMult: 2.0, q2Margin: 0.1, ptOffset: 0.0 }; },
    getSeedParamsList() {
      return [
        { c1BurstStart: 85, c2Margin: 0.1, q1ModMult: 2.0, q2Margin: 0.1, ptOffset: 0.0 },
        { c1BurstStart: 80, c2Margin: 0.05, q1ModMult: 1.5, q2Margin: 0.05, ptOffset: 0.0 },
        { c1BurstStart: 90, c2Margin: 0.15, q1ModMult: 2.5, q2Margin: 0.15, ptOffset: -0.2 },
        { c1BurstStart: 85, c2Margin: 0.1, q1ModMult: 2.0, q2Margin: 0.1, ptOffset: 0.2 },
      ];
    },
    getParamSpace() {
      return [
        { key: "c1BurstStart", type: "int", min: 75, max: 95, step: 1 },
        { key: "c2Margin", type: "number", min: 0.0, max: 0.4, step: 0.05 },
        { key: "q1ModMult", type: "number", min: 1.0, max: 4.0, step: 0.25 },
        { key: "q2Margin", type: "number", min: 0.0, max: 0.4, step: 0.05 },
        { key: "ptOffset", type: "number", min: -1.0, max: 1.0, step: 0.1 },
      ];
    },
    getEffectiveParamsKey(p) { return JSON.stringify(p); },
    formatParamsSummary(p) { return `FPBurst(c1Start=${p.c1BurstStart}, c2Margin=${p.c2Margin}, q1=${p.q1ModMult}, q2Margin=${p.q2Margin}, ptShift=${p.ptOffset})`; },
    createInitialState(startTau = 0) { return { tau: startTau, elapsedSec: 0, pubCount: 0 }; },
    simulateOnePub(state, params, simConfig) {
      const rho = state.tau / 0.3;
      const strats = ["FPmodBurstC1"];
      if (rho <= 20) strats.push("FP");
      if (rho > 700 && rho < 1050) strats.push("FPmodBurstC1MS");
      let best = null;
      for (const st of strats) {
        const r = new FpSim({ ...simConfig, startTau: state.tau, params, strat: st }).simulate();
        best = getBestResult(best, r);
      }
      best.nextState = { tau: best.endTau, elapsedSec: state.elapsedSec + best.pubTime, pubCount: state.pubCount + 1 };
      return best;
    },
  };


  return fpModule;
}
