// T7 theory simulation & strategy search module.
export function createT7Module(core) {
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

  // ---------- T7 (Numerical Methods) ----------
  class T7Sim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "T7", tauFactor: 1, r9Affected: true, multExponent: 0.152, multFactor: 0, pubUnlockRho: 10 });
      this.rho2 = new Currency("rho2");
      this.milestoneUnlockSteps = 25;
      this.milestonesMax = [1, 1, 1, 1, 3];
      this.variables = [
        new Variable({ currency: this.rho, name: "q1", cost: new FirstFreeCost(new ExponentialCost(500, 1.51572)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "c1", cost: new ExponentialCost(10, 1.275), valueScaling: new StepwisePowerSumValue(2, 10, 1) }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(40, 8), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c3", cost: new ExponentialCost(1e5, 63), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c4", cost: new ExponentialCost(10, 2.82), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c5", cost: new ExponentialCost(1e8, 60), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c6", cost: new ExponentialCost(1e2, 2.81), valueScaling: new ExponentialValue(2) }),
      ];
      this.drho13 = 0;
      this.drho23 = 0;
      let baseC2 = Infinity;
      if (this.lastPubRho >= 100) baseC2 = 100;
      if (this.lastPubRho >= 175) baseC2 = 10;
      if (this.lastPubRho >= 250) baseC2 = 20;
      if (this.lastPubRho >= 275) baseC2 = 50;
      if (this.lastPubRho >= 300) baseC2 = Infinity;
      this.c2ratio = Number.isFinite(baseC2) ? Math.max(2, baseC2 * (this.params.c2RatioScale ?? 1)) : Infinity;
      this.buyingConditions = this.getBuyingConditions();
      this.variableAvailability = [
        () => true, () => true, () => true,
        () => this.milestones[1] > 0, () => this.milestones[0] > 0,
        () => this.milestones[2] > 0, () => this.milestones[3] > 0,
      ];
      this.updateMilestones();
    }

    getMilestonePriority() {
      switch (this.strat) {
        case "T7C12": case "T7C12Coast": case "T7C12d": case "T7C12dCoast": return [4];
        case "T7C3": case "T7C3Coast": case "T7C3d": case "T7C3dCoast": return [1];
        case "T7noC12": case "T7noC12Coast": return [1, 0, 2, 3];
        case "T7noC123": case "T7noC123Coast": case "T7noC1234": case "T7noC1234Coast": return [0, 2, 3];
        default: return [1, 0, 2, 3, 4];
      }
    }

    getBuyingConditions() {
      const q1C = () => this.variables[0].shouldBuy;
      const q1R = l10(this.params.q1Ratio ?? 4);
      const c1Off = this.params.c1Offset ?? 10;
      const c3R = l10(this.params.c3Ratio ?? 10);
      const c4R = l10(this.params.c4Ratio ?? 10);
      const c5R = l10(this.params.c5Ratio ?? 4);
      const spqBase = [
        () => this.variables[0].cost + q1R < this.variables[6].cost,
        () => this.variables[1].cost + l10(c1Off + this.variables[2].level) < this.variables[2].cost,
        () => this.variables[2].cost + l10(this.c2ratio) < this.variables[6].cost,
        () => this.variables[3].cost + c3R < this.variables[6].cost,
        () => this.variables[4].cost + c4R < this.variables[6].cost,
        () => this.variables[5].cost + c5R < this.variables[6].cost,
        () => true,
      ];
      const map = {
        T7: new Array(7).fill(() => true),
        T7Coast: [q1C, () => true, () => true, () => true, () => true, () => true, () => true],
        T7C12d: [() => this.variables[0].cost + 1 < this.variables[2].cost, () => this.variables[1].cost + l10(8) < this.variables[2].cost, () => true, () => false, () => false, () => false, () => false],
        T7C12dCoast: [() => q1C() && (this.variables[0].cost + 1 < this.variables[2].cost), () => this.variables[1].cost + l10(8) < this.variables[2].cost, () => true, () => false, () => false, () => false, () => false],
        T7C3d: [() => this.variables[0].cost + 1 < this.variables[3].cost, () => false, () => false, () => true, () => false, () => false, () => false],
        T7C3dCoast: [() => q1C() && (this.variables[0].cost + 1 < this.variables[3].cost), () => false, () => false, () => true, () => false, () => false, () => false],
        T7noC12: [() => true, () => false, () => false, () => true, () => true, () => true, () => true],
        T7noC12Coast: [q1C, () => false, () => false, () => true, () => true, () => true, () => true],
        T7noC1234: [() => true, () => false, () => false, () => false, () => false, () => true, () => true],
        T7noC1234Coast: [q1C, () => false, () => false, () => false, () => false, () => true, () => true],
        T7PlaySpqcey: spqBase,
        T7PlaySpqceyCoast: [() => q1C() && spqBase[0](), spqBase[1], spqBase[2], spqBase[3], spqBase[4], spqBase[5], spqBase[6]],
      };
      return map[this.strat] || map.T7PlaySpqceyCoast;
    }

    tick() {
      const vc1 = this.variables[1].value * (1 + 0.05 * this.milestones[4]);
      const rho = Math.max(this.rho.value, 0);
      const rho2 = Math.max(this.rho2.value, 0);
      const drho11 = vc1 + this.variables[2].value;
      const drho12 = this.milestones[1] > 0 ? l10(1.5) + this.variables[3].value + rho / 2 : 0;
      const drho21 = this.milestones[0] > 0 ? this.variables[4].value : 0;
      const drho22 = this.milestones[2] > 0 ? l10(1.5) + this.variables[5].value + rho2 / 2 : 0;
      this.drho13 = this.milestones[3] > 0 ? Math.min(this.drho13 + 2, Math.min(l10(0.5) + this.variables[6].value + rho2 / 2 - rho / 2, rho + 2)) : 0;
      this.drho23 = this.milestones[3] > 0 ? Math.min(this.drho23 + 2, Math.min(l10(0.5) + this.variables[6].value + rho / 2 - rho2 / 2, rho2 + 2)) : 0;
      const dtq1bonus = l10(this.dt) + this.variables[0].value + this.totMult;
      this.rho.add(dtq1bonus + add(add(drho11, drho12), this.drho13));
      this.rho2.add(dtq1bonus + add(add(drho21, drho22), this.drho23));
    }

    onVariablePurchased(id) {
      if (id === 0 && this.strat.includes("Coast") && this.variables[0].shouldBuy && this.variables[0].coastingCapReached()) {
        this.variables[0].shouldFork = true;
      }
    }

    copy() {
      const s = new T7Sim({ ...this.cfg });
      s.copyBaseFrom(this);
      s.rho2 = this.rho2.copy();
      s.drho13 = this.drho13; s.drho23 = this.drho23; s.c2ratio = this.c2ratio;
      return s;
    }

    simulate() {
      while (!this.endSimulation()) {
        this.tick();
        this.updateSimStatus();
        if (this.lastPubRho < 175) this.updateMilestones();
        this.buyVariables();
        if (this.variables[0].shouldFork) this.doForkVariable(0);
      }
      this.trimBoughtVars();
      let extra = this.strat.includes("T7PlaySpqcey") && this.c2ratio !== Infinity ? ` ${Math.round(this.c2ratio)}` : "";
      if (this.strat.includes("Coast")) extra += this.variables[0].prepareExtraForCap(getLastLevel("q1", this.boughtVars));
      return getBestResult(this.buildResult(extra), this.bestForkRes);
    }
  }

  function runT7Strat(cfg) {
    const strat = cfg.strat;
    const p = cfg.params || {};
    if (!strat.includes("Coast")) return new T7Sim(cfg).simulate();
    const baseStrat = strat.replace("Coast", "");
    const res1 = new T7Sim({ ...cfg, strat: baseStrat, recordBuys: false, needAllBuys: true }).simulate();
    const sim2 = new T7Sim({ ...cfg });
    sim2.variables[0].setOriginalCap(Math.max(1, getLastLevel("q1", res1.boughtVars) + (p.q1CapDelta ?? 0)));
    sim2.variables[0].configureCap(13);
    return sim2.simulate();
  }

  const t7Module = {
    id: "T7",
    name: "T7 — Numerical Methods",
    isMainTheory: true,
    tauFactor: 1,
    defaultStartTau: 0,
    defaultTargetTau: 500,
    benchmarkLabel: "Single / Chain",
    rhoToTau: (r) => r,
    tauToRho: (t) => t,
    createInitialState: (startTau = 0) => ({ tau: startTau, elapsedSec: 0, pubCount: 0 }),
    getDefaultParams: () => ({
      stratMode: "auto", q1Ratio: 4, c1Offset: 10, c3Ratio: 10, c4Ratio: 10, c5Ratio: 4, c2RatioScale: 1.0, q1CapDelta: 0,
    }),
    getParamSpace: () => [
      { key: "stratMode", type: "choice", choices: ["auto", "T7PlaySpqceyCoast", "T7C12dCoast", "T7C3dCoast", "T7noC1234Coast"] },
      { key: "q1Ratio", type: "float", min: 1.5, max: 10, step: 0.5 },
      { key: "c1Offset", type: "int", min: 4, max: 20, step: 1 },
      { key: "c3Ratio", type: "float", min: 3, max: 25, step: 1 },
      { key: "c4Ratio", type: "float", min: 3, max: 25, step: 1 },
      { key: "c5Ratio", type: "float", min: 1.5, max: 12, step: 0.5 },
      { key: "c2RatioScale", type: "float", min: 0.5, max: 2.0, step: 0.1 },
      { key: "q1CapDelta", type: "int", min: -3, max: 3, step: 1 },
    ],
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, stratMode: "T7PlaySpqceyCoast", q1Ratio: 3, c5Ratio: 3 },
        { ...b, stratMode: "T7PlaySpqceyCoast", q1Ratio: 6, c5Ratio: 6 },
        { ...b, stratMode: "T7noC1234Coast" },
        { ...b, stratMode: "T7C12dCoast" },
      ];
    },
    getEffectiveParamsKey: (p) => JSON.stringify([p.stratMode, p.q1Ratio, p.c1Offset, p.c3Ratio, p.c4Ratio, p.c5Ratio, p.c2RatioScale, p.q1CapDelta]),
    formatParamsSummary: (p) => `mode:${p.stratMode} q1R:${p.q1Ratio} c3/4/5:${p.c3Ratio}/${p.c4Ratio}/${p.c5Ratio}`,
    simulateOnePub(state, params, options) {
      const rho = state.tau;
      const mode = params.stratMode || "auto";
      let candidates;
      if (mode !== "auto") candidates = [mode];
      else if (rho < 25) candidates = ["T7C12dCoast"];
      else if (rho < 75) candidates = ["T7C3dCoast"];
      else if (rho < 100) candidates = ["T7C12dCoast"];
      else if (rho < 150) candidates = ["T7PlaySpqceyCoast", "T7C12dCoast"];
      else candidates = ["T7PlaySpqceyCoast"];
      let best = null;
      for (const strat of candidates) {
        const res = runT7Strat({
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



  return t7Module;
}
