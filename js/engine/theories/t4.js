// T4 theory simulation & strategy search module.
export function createT4Module(core) {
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

  // ---------- T4 (Polynomials) ----------
  class T4Sim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "T4", tauFactor: 1, r9Affected: true, multExponent: 0.165, multFactor: -l10(4), pubUnlockRho: 9 });
      this.q = 0;
      this.milestoneUnlockSteps = 25;
      this.milestonesMax = [3, 1, 3];
      this.variables = [
        new Variable({ currency: this.rho, name: "c1", cost: new FirstFreeCost(new ExponentialCost(5, 1.305)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(20, 3.75), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c3", cost: new ExponentialCost(2000, 2.468), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c4", cost: new ExponentialCost(1e4, 4.85), valueScaling: new ExponentialValue(3) }),
        new Variable({ currency: this.rho, name: "c5", cost: new ExponentialCost(1e8, 12.5), valueScaling: new ExponentialValue(5) }),
        new Variable({ currency: this.rho, name: "c6", cost: new ExponentialCost(1e10, 58), valueScaling: new ExponentialValue(10) }),
        new Variable({ currency: this.rho, name: "q1", cost: new ExponentialCost(1e3, 100), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "q2", cost: new ExponentialCost(1e4, 1000), valueScaling: new ExponentialValue(2) }),
      ];
      this.buyingConditions = this.getBuyingConditions();
      this.variableAvailability = [
        () => true, () => true, () => true,
        () => this.milestones[0] > 0, () => this.milestones[0] > 1, () => this.milestones[0] > 2,
        () => true, () => true,
      ];
      this.updateMilestones();
    }

    getMilestonePriority() {
      switch (this.strat) {
        case "T4C3d": case "T4C3Coast": case "T4C3dCoast": case "T4C3": return [2];
        case "T4C3dC12rcv": case "T4C123": case "T4C123d": return [1, 2];
        case "T4C356dC12rcv": case "T4C356dC12rcvCoast": return [1, 2, 0];
        case "T4C456dC12rcvMS": case "T4C456dC12rcvMSCoast": {
          const cyc = Math.max(20, this.params.msCycle ?? 100);
          const sp = Math.max(5, Math.min(cyc - 5, this.params.msSplit ?? 50));
          if (this.maxRho < this.lastPubRho) return [1, 2, 0];
          return (this.t % cyc) < sp ? [2, 0, 1] : [0, 2, 1];
        }
        case "T4C12": case "T4C12d": return [1];
        case "T4C56": case "T4C56Coast": return [0, 2];
        case "T4C4": case "T4C4d": this.milestonesMax = [1, 0, 3]; return [0, 2];
        case "T4C5": this.milestonesMax = [2, 0, 3]; return [0, 2];
        default: return [0, 2, 1];
      }
    }

    getBuyingConditions() {
      const q1Off = this.params.q1Offset ?? 10;
      const q2R = l10(this.params.q2Ratio ?? 1.5);
      const q2RNoCoast = l10((this.params.q2Ratio ?? 1.5) * 2);
      const c1Formula = () => l10(0.5 / (1 - (10 + (this.variables[0].level % 10)) / (11 + (this.variables[0].level % 10))));
      const q1Formula = () => l10(0.5 / (1 - (10 + (this.variables[6].level % 10)) / (11 + (this.variables[6].level % 10))));

      const c3d = [
        () => false, () => false, () => true, () => false, () => false, () => false,
        () => this.variables[6].cost + l10(q1Off + (this.variables[6].level % 10)) <= Math.min(this.variables[7].cost, this.variables[2].cost),
        () => this.curMult < 1 || this.variables[7].cost + q2RNoCoast <= this.variables[2].cost,
      ];
      const c3dCoast = [
        () => false, () => false, () => this.variables[2].shouldBuy, () => false, () => false, () => false,
        () => this.variables[6].shouldBuy && (this.variables[6].cost + l10(q1Off + (this.variables[6].level % 10))) <= Math.min(this.variables[7].cost, this.variables[2].cost),
        () => this.variables[7].shouldBuy && (this.curMult < 1 || this.variables[7].cost + q2R <= this.variables[2].cost),
      ];
      const c356 = [
        () => this.maxRho < this.lastPubRho && this.variables[0].cost + c1Formula() < Math.min(this.variables[1].cost, this.variables[2].cost),
        () => this.maxRho < this.lastPubRho,
        () => true, () => false,
        () => this.maxRho < this.lastPubRho || this.variables[5].cost + l10(0.5 / 0.9) < this.variables[2].cost,
        () => true,
        () => this.variables[6].cost + q1Formula() < this.variables[7].cost,
        () => true,
      ];
      const c356Coast = [
        c356[0], c356[1], () => this.variables[2].shouldBuy, c356[3],
        () => this.variables[4].shouldBuy && c356[4](), () => this.variables[5].shouldBuy,
        () => this.variables[6].shouldBuy && c356[6](), () => this.variables[7].shouldBuy,
      ];
      const c456 = [
        () => this.variables[0].cost + 1 < Math.min(this.variables[1].cost, this.variables[3].cost, this.variables[4].cost) && this.maxRho < this.lastPubRho,
        () => this.maxRho < this.lastPubRho,
        () => false, () => true, () => true, () => true,
        () => this.variables[6].cost + 1 < this.variables[7].cost, () => true,
      ];
      const c456Coast = [
        c456[0], c456[1], c456[2],
        () => this.variables[3].shouldBuy, () => this.variables[4].shouldBuy, () => this.variables[5].shouldBuy,
        () => this.variables[6].shouldBuy && c456[6](), () => this.variables[7].shouldBuy,
      ];
      const map = {
        T4: new Array(8).fill(() => true),
        T4C3d: c3d,
        T4C3dCoast: c3dCoast,
        T4C3: [() => false, () => false, () => true, () => false, () => false, () => false, () => true, () => true],
        T4C3Coast: [() => false, () => false, () => this.variables[2].shouldBuy, () => false, () => false, () => false, () => this.variables[6].shouldBuy, () => this.variables[7].shouldBuy],
        T4C3dC12rcv: [
          () => this.variables[0].cost + c1Formula() < Math.min(this.variables[1].cost, this.variables[2].cost) && this.maxRho < this.lastPubRho,
          () => this.maxRho < this.lastPubRho, () => true, () => false, () => false, () => false,
          () => this.variables[6].cost + 1 < this.variables[7].cost, () => true,
        ],
        T4C356dC12rcv: c356,
        T4C356dC12rcvCoast: c356Coast,
        T4C456dC12rcvMS: c456,
        T4C456dC12rcvMSCoast: c456Coast,
        T4C56: [() => false, () => false, () => false, () => false, () => true, () => true, () => true, () => true],
        T4C56Coast: [() => false, () => false, () => false, () => false, () => this.variables[4].shouldBuy, () => this.variables[5].shouldBuy, () => this.variables[6].shouldBuy, () => this.variables[7].shouldBuy],
        T4C4d: [
          () => false, () => false, () => false, () => true, () => false, () => false,
          () => this.variables[6].cost + q1Formula() <= Math.min(this.variables[7].cost, this.variables[3].cost),
          () => this.curMult < 1 || this.variables[7].cost + q2R <= this.variables[3].cost,
        ],
      };
      return map[this.strat] || c3dCoast;
    }

    tick() {
      const vq1 = this.variables[6].value;
      const vq2 = this.variables[7].value;
      const p = add(this.q, 0) * 2;
      this.q = subtract(add(p, l10(2) * (1 + this.milestones[2]) + vq1 + vq2 + l10(this.dt)) / 2, 0);
      const vc1 = this.variables[0].value * (1 + 0.15 * this.milestones[1]);
      let variableSum = vc1 + this.variables[1].value;
      variableSum = add(variableSum, this.variables[2].value + this.q);
      if (this.milestones[0] >= 1) variableSum = add(variableSum, this.variables[3].value + this.q * 2);
      if (this.milestones[0] >= 2) variableSum = add(variableSum, this.variables[4].value + this.q * 3);
      if (this.milestones[0] >= 3) variableSum = add(variableSum, this.variables[5].value + this.q * 4);
      this.rho.add(this.totMult + variableSum + l10(this.dt));
    }

    onVariablePurchased(id) {
      if ((id === 2 || id === 6 || id === 7) && this.strat.includes("Coast") && this.variables[id].shouldBuy && this.variables[id].coastingCapReached()) {
        this.variables[id].shouldFork = true;
      }
    }

    copy() {
      const s = new T4Sim({ ...this.cfg });
      s.copyBaseFrom(this);
      s.q = this.q;
      return s;
    }

    simulate() {
      while (!this.endSimulation()) {
        this.tick();
        this.updateSimStatus();
        if (this.lastPubRho < 176) this.updateMilestones();
        this.buyVariables();
        if (this.variables[6].shouldFork) this.doForkVariable(6);
        if (this.variables[7].shouldFork) this.doForkVariable(7);
        if (this.variables[2].shouldFork) this.doForkVariable(2);
      }
      this.trimBoughtVars();
      let extra = "";
      if (this.strat === "T4C56Coast") {
        extra = this.variables[6].prepareExtraForCap(getLastLevel("q1", this.boughtVars))
          + this.variables[7].prepareExtraForCap(getLastLevel("q2", this.boughtVars))
          + this.variables[4].prepareExtraForCap(getLastLevel("c5", this.boughtVars))
          + this.variables[5].prepareExtraForCap(getLastLevel("c6", this.boughtVars));
      } else if (this.strat === "T4C356dC12rcvCoast") {
        extra = this.variables[6].prepareExtraForCap(getLastLevel("q1", this.boughtVars))
          + this.variables[7].prepareExtraForCap(getLastLevel("q2", this.boughtVars))
          + this.variables[2].prepareExtraForCap(getLastLevel("c3", this.boughtVars))
          + this.variables[4].prepareExtraForCap(getLastLevel("c5", this.boughtVars))
          + this.variables[5].prepareExtraForCap(getLastLevel("c6", this.boughtVars));
      } else if (this.strat === "T4C456dC12rcvMSCoast") {
        extra = this.variables[6].prepareExtraForCap(getLastLevel("q1", this.boughtVars))
          + this.variables[7].prepareExtraForCap(getLastLevel("q2", this.boughtVars))
          + this.variables[3].prepareExtraForCap(getLastLevel("c4", this.boughtVars))
          + this.variables[4].prepareExtraForCap(getLastLevel("c5", this.boughtVars))
          + this.variables[5].prepareExtraForCap(getLastLevel("c6", this.boughtVars));
      } else if (this.strat.includes("Coast")) {
        extra = this.variables[6].prepareExtraForCap(getLastLevel("q1", this.boughtVars))
          + this.variables[7].prepareExtraForCap(getLastLevel("q2", this.boughtVars))
          + this.variables[2].prepareExtraForCap(getLastLevel("c3", this.boughtVars));
      }
      return getBestResult(this.buildResult(extra), this.bestForkRes);
    }
  }

  function runT4Strat(cfg) {
    const strat = cfg.strat;
    const p = cfg.params || {};
    if (!strat.includes("Coast")) return new T4Sim(cfg).simulate();
    const baseStrat = strat.replace("Coast", "");
    const res1 = new T4Sim({ ...cfg, strat: baseStrat, recordBuys: false, needAllBuys: true }).simulate();
    const sim2 = new T4Sim({ ...cfg });
    if (baseStrat === "T4C56" || baseStrat === "T4C356dC12rcv" || baseStrat === "T4C456dC12rcvMS") {
      sim2.variables[4].setOriginalCap(getLastLevel("c5", res1.boughtVars)); sim2.variables[4].configureCap(1);
      sim2.variables[5].setOriginalCap(getLastLevel("c6", res1.boughtVars)); sim2.variables[5].configureCap(1);
    }
    if (baseStrat === "T4C3d" || baseStrat === "T4C3" || baseStrat === "T4C356dC12rcv") {
      sim2.variables[2].setOriginalCap(Math.max(1, getLastLevel("c3", res1.boughtVars) + (p.c3CapDelta ?? 0))); sim2.variables[2].configureCap(3);
    }
    if (baseStrat === "T4C456dC12rcvMS") {
      sim2.variables[3].setOriginalCap(getLastLevel("c4", res1.boughtVars)); sim2.variables[3].configureCap(1);
    }
    sim2.variables[6].setOriginalCap(Math.max(1, getLastLevel("q1", res1.boughtVars) + (p.q1CapDelta ?? 0)));
    sim2.variables[6].configureCap(baseStrat.includes("T4C3d") ? 3 : 4);
    sim2.variables[7].setOriginalCap(Math.max(1, getLastLevel("q2", res1.boughtVars) + (p.q2CapDelta ?? 0)));
    sim2.variables[7].configureCap(1);
    return getBestResult(sim2.simulate(), res1);
  }

  const t4Module = {
    id: "T4",
    name: "T4 — Polynomials",
    isMainTheory: true,
    tauFactor: 1,
    defaultStartTau: 0,
    defaultTargetTau: 500,
    benchmarkLabel: "Single / Chain",
    rhoToTau: (r) => r,
    tauToRho: (t) => t,
    createInitialState: (startTau = 0) => ({ tau: startTau, elapsedSec: 0, pubCount: 0 }),
    getDefaultParams: () => ({
      stratMode: "auto", q1Offset: 10, q2Ratio: 1.5, msCycle: 100, msSplit: 50, q1CapDelta: 0, q2CapDelta: 0, c3CapDelta: 0,
    }),
    getParamSpace: () => [
      { key: "stratMode", type: "choice", choices: ["auto", "T4C3dCoast", "T4C356dC12rcvCoast", "T4C456dC12rcvMSCoast", "T4C56Coast"] },
      { key: "q1Offset", type: "int", min: 4, max: 18, step: 1 },
      { key: "q2Ratio", type: "float", min: 1.0, max: 3.0, step: 0.1 },
      { key: "msCycle", type: "int", min: 60, max: 160, step: 10 },
      { key: "msSplit", type: "int", min: 20, max: 80, step: 5 },
      { key: "q1CapDelta", type: "int", min: -2, max: 2, step: 1 },
      { key: "q2CapDelta", type: "int", min: -1, max: 1, step: 1 },
      { key: "c3CapDelta", type: "int", min: -2, max: 2, step: 1 },
    ],
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, stratMode: "T4C3dCoast", q1Offset: 8, q2Ratio: 1.3 },
        { ...b, stratMode: "T4C3dCoast", q1Offset: 12, q2Ratio: 1.8 },
        { ...b, stratMode: "T4C356dC12rcvCoast" },
        { ...b, stratMode: "T4C456dC12rcvMSCoast", msCycle: 100, msSplit: 45 },
      ];
    },
    getEffectiveParamsKey: (p) => JSON.stringify([p.stratMode, p.q1Offset, p.q2Ratio, p.msCycle, p.msSplit, p.q1CapDelta, p.q2CapDelta, p.c3CapDelta]),
    formatParamsSummary: (p) => `mode:${p.stratMode} q1Off:${p.q1Offset} q2R:${p.q2Ratio} ms:${p.msCycle}/${p.msSplit}`,
    simulateOnePub(state, params, options) {
      const rho = state.tau;
      const mode = params.stratMode || "auto";
      let candidates;
      if (mode !== "auto") candidates = [mode];
      else if (rho < 25) candidates = ["T4"];
      else if (rho < 75) candidates = ["T4C4d", "T4C56Coast"];
      else if (rho < 175) candidates = ["T4C456dC12rcvMSCoast", "T4C56Coast"];
      else if (rho < 240) candidates = ["T4C356dC12rcvCoast", "T4C3dC12rcv"];
      else if (rho < 300) candidates = ["T4C3dCoast", "T4C356dC12rcvCoast"];
      else candidates = ["T4C3dCoast"];
      let best = null;
      for (const strat of candidates) {
        const res = runT4Strat({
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


  return t4Module;
}
