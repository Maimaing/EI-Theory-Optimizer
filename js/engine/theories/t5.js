// T5 theory simulation & strategy search module.
export function createT5Module(core) {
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

  // ---------- T5 (Logistic Function) ----------
  const T5_L10_2 = l10(2);
  const T5_L10_E = l10(Math.E);

  class T5Sim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "T5", tauFactor: 1, r9Affected: true, multExponent: 0.159, multFactor: 0, pubUnlockRho: 7 });
      this.q = 0;
      this.milestoneUnlockSteps = 25;
      this.milestonesMax = [3, 1, 2];
      this.variables = [
        new Variable({ currency: this.rho, name: "q1", cost: new FirstFreeCost(new ExponentialCost(10, 1.61328)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "q2", cost: new ExponentialCost(15, 64), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c1", cost: new ExponentialCost(1e6, 1.18099), valueScaling: new StepwisePowerSumValue(2, 10, 1) }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(75, 4.53725), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c3", cost: new ExponentialCost(1e3, 8.85507e7), valueScaling: new ExponentialValue(2) }),
      ];
      this.c2worth = true;
      this.c2Counter = 0;
      this.nc3 = 0;
      this.buyingConditions = this.getBuyingConditions();
      this.variableAvailability = [() => true, () => true, () => true, () => true, () => this.milestones[1] > 0];
      this.updateMilestones();
      if (this.strat.includes("PT") && this.lastPubRho <= 1999 && DECODED_TABLES.T5) {
        const pubSeek = (Math.round(this.lastPubRho * 100) / 100).toFixed(4);
        const nextRho = parseFloat(DECODED_TABLES.T5[pubSeek]);
        if (Number.isFinite(nextRho) && nextRho > this.lastPubRho) {
          this.doSimEndConditions = () => false;
          this.pubConditions.push(() => this.maxRho >= nextRho);
        }
      }
    }

    getMilestonePriority() { return [1, 0, 2]; }

    getBuyingConditions() {
      const q1Off = this.params.q1Offset ?? 3;
      const c1GapL10 = l10(this.params.c1Gap ?? 1.5);
      const aiQ1 = () => this.variables[0].cost + l10(q1Off + (this.variables[0].level % 10))
        <= Math.min(this.variables[1].cost, this.variables[3].cost, this.milestones[2] > 0 ? this.variables[4].cost : 1000);
      const aiC1 = () => this.q + c1GapL10 < this.variables[3].value + this.variables[4].value * (1 + 0.05 * this.milestones[2]) || !this.c2worth;
      const map = {
        T5: [() => true, () => true, () => true, () => true, () => true],
        T5Idle: [() => true, () => true, () => this.maxRho + (this.lastPubRho - 200) / 165 < this.lastPubRho, () => this.c2worth, () => true],
        T5IdleCoast: [() => this.variables[0].shouldBuy, () => true, () => this.maxRho + (this.lastPubRho - 200) / 165 < this.lastPubRho, () => this.variables[3].shouldBuy && this.c2worth, () => true],
        T5AI2: [aiQ1, () => true, aiC1, () => this.c2worth, () => true],
        T5AI2Coast: [() => this.variables[0].shouldBuy && aiQ1(), () => true, aiC1, () => this.variables[3].shouldBuy && this.c2worth, () => true],
        T5AI2PT: [aiQ1, () => true, aiC1, () => this.c2worth, () => true],
        T5AI2PTCoast: [() => this.variables[0].shouldBuy && aiQ1(), () => true, aiC1, () => this.variables[3].shouldBuy && this.c2worth, () => true],
      };
      return map[this.strat] || map.T5AI2Coast;
    }

    calculateQ(ic1, ic2, ic3) {
      const qcap = ic2 + ic3;
      const gamma = 10 ** (ic1 + ic3 - ic2);
      const adjust = this.q - subtract(qcap, this.q);
      const sig = 10 ** (adjust + gamma * this.dt * T5_L10_E);
      const newq = sig < 1e-30 ? qcap + adjust + gamma * this.dt * T5_L10_E : qcap - l10(1 + 1 / sig);
      return Math.min(newq, qcap);
    }

    tick() {
      const vq1 = this.variables[0].value * (1 + 0.05 * this.milestones[0]);
      const vc3 = this.milestones[1] > 0 ? this.variables[4].value * (1 + 0.05 * this.milestones[2]) : 0;
      this.q = this.calculateQ(this.variables[2].value, this.variables[3].value, vc3);
      this.rho.add(vq1 + this.variables[1].value + this.q + this.totMult + l10(this.dt));
      this.nc3 = vc3;
      const iq = this.calculateQ(this.variables[2].value, this.variables[3].value, vc3);
      this.c2worth = iq >= this.variables[3].value + this.nc3 + l10(this.params.c2WorthRatio ?? (2 / 3));
    }

    onVariablePurchased(id) {
      if (id === 3) {
        this.c2Counter++;
        const iq = this.calculateQ(this.variables[2].value, this.variables[3].value + T5_L10_2 * this.c2Counter, this.nc3);
        this.c2worth = iq >= this.variables[3].value + T5_L10_2 * this.c2Counter + this.variables[4].value * (1 + 0.05 * this.milestones[2]) + l10(this.params.c2WorthRatio ?? (2 / 3));
      }
      if ((id === 0 || id === 2 || id === 3) && this.strat.includes("Coast") && this.variables[id].shouldBuy && this.variables[id].coastingCapReached()) {
        this.variables[id].shouldFork = true;
      }
    }

    copy() {
      const s = new T5Sim({ ...this.cfg });
      s.copyBaseFrom(this);
      s.q = this.q; s.nc3 = this.nc3; s.c2worth = this.c2worth; s.c2Counter = this.c2Counter;
      return s;
    }

    simulate() {
      while (!this.endSimulation()) {
        this.tick();
        this.updateSimStatus();
        if (this.lastPubRho < 150) this.updateMilestones();
        this.c2Counter = 0;
        this.buyVariables();
        if (this.variables[0].shouldFork) this.doForkVariable(0);
        if (this.variables[2].shouldFork) this.doForkVariable(2);
        if (this.variables[3].shouldFork) this.doForkVariable(3);
      }
      this.trimBoughtVars();
      let extra = this.strat.includes("T5Idle") ? " " + logToExp(this.variables[2].cost, 1) : "";
      if (this.strat.includes("Coast")) {
        extra += this.variables[0].prepareExtraForCap(getLastLevel("q1", this.boughtVars));
        extra += this.variables[3].prepareExtraForCap(getLastLevel("c2", this.boughtVars));
      }
      return getBestResult(this.buildResult(extra), this.bestForkRes);
    }
  }

  function runT5Strat(cfg) {
    const strat = cfg.strat;
    const p = cfg.params || {};
    if (!strat.includes("Coast")) return new T5Sim(cfg).simulate();
    const baseStrat = strat.replace("Coast", "");
    const res1 = new T5Sim({ ...cfg, strat: baseStrat, recordBuys: false, needAllBuys: true }).simulate();
    const sim2 = new T5Sim({ ...cfg });
    sim2.variables[0].setOriginalCap(Math.max(1, getLastLevel("q1", res1.boughtVars) + (p.q1CapDelta ?? 0)));
    sim2.variables[0].configureCap(13);
    sim2.variables[3].setOriginalCap(Math.max(1, getLastLevel("c2", res1.boughtVars) + (p.c2CapDelta ?? 0)));
    sim2.variables[3].configureCap(1);
    return sim2.simulate();
  }

  const t5Module = {
    id: "T5",
    name: "T5 — Logistic Function",
    isMainTheory: true,
    tauFactor: 1,
    defaultStartTau: 0,
    defaultTargetTau: 500,
    benchmarkLabel: "Single / Chain",
    rhoToTau: (r) => r,
    tauToRho: (t) => t,
    createInitialState: (startTau = 0) => ({ tau: startTau, elapsedSec: 0, pubCount: 0 }),
    getDefaultParams: () => ({
      stratMode: "auto", q1Offset: 3, c1Gap: 1.5, c2WorthRatio: 0.6667, q1CapDelta: 0, c2CapDelta: 0,
    }),
    getParamSpace: () => [
      { key: "stratMode", type: "choice", choices: ["auto", "T5AI2Coast", "T5AI2PTCoast", "T5IdleCoast"] },
      { key: "q1Offset", type: "int", min: 1, max: 10, step: 1 },
      { key: "c1Gap", type: "float", min: 1.05, max: 3.0, step: 0.1 },
      { key: "c2WorthRatio", type: "float", min: 0.5, max: 0.9, step: 0.02 },
      { key: "q1CapDelta", type: "int", min: -3, max: 3, step: 1 },
      { key: "c2CapDelta", type: "int", min: -1, max: 1, step: 1 },
    ],
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, stratMode: "T5AI2PTCoast" },
        { ...b, stratMode: "T5AI2Coast", q1Offset: 2, c1Gap: 1.3 },
        { ...b, stratMode: "T5AI2Coast", q1Offset: 5, c1Gap: 1.8 },
        { ...b, stratMode: "T5AI2Coast", c2WorthRatio: 0.72 },
        { ...b, stratMode: "T5IdleCoast" },
      ];
    },
    getEffectiveParamsKey: (p) => JSON.stringify([p.stratMode, p.q1Offset, p.c1Gap, p.c2WorthRatio, p.q1CapDelta, p.c2CapDelta]),
    formatParamsSummary: (p) => `mode:${p.stratMode} q1Off:${p.q1Offset} c1Gap:${p.c1Gap} c2W:${p.c2WorthRatio}`,
    simulateOnePub(state, params, options) {
      const rho = state.tau;
      const mode = params.stratMode || "auto";
      let candidates;
      if (mode !== "auto") candidates = [mode];
      else if (rho < 25) candidates = ["T5", "T5AI2Coast"];
      else candidates = ["T5AI2Coast"];
      let best = null;
      for (const strat of candidates) {
        const res = runT5Strat({
          strat, params, startTau: state.tau, targetTau: options.targetTau,
          dt: options.dt, ddt: options.ddt, sigma: options.sigma ?? 0,
          maxPubTimeSec: options.maxPubTimeSec, recordBuys: options.recordBuys,
          boughtVarsDelta: options.boughtVarsDelta,
        });
        best = getBestResult(res, best);
      }
      if (!best || best.pubRho <= rho + 1e-9 || best.pubTime <= 0) return { pruned: true, ticks: best?.ticks || 0 };
      const endTau = best.pubRho;
      return {
        pruned: false, ticks: best.ticks, startTau: state.tau, startRho: rho,
        endTau, pubRho: best.pubRho, deltaTau: endTau - state.tau,
        pubMulti: best.pubMulti, pubTime: best.pubTime, tauH: best.tauH,
        stratLabel: best.stratLabel, boughtVars: best.boughtVars,
        nextState: { tau: endTau, elapsedSec: state.elapsedSec + best.pubTime, pubCount: state.pubCount + 1 },
      };
    },
  };


  return t5Module;
}
