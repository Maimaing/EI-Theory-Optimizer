// T1 theory simulation & strategy search module.
export function createT1Module(core) {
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

  // ---------- T1 (Recurrence Relations) ----------
  class T1Sim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "T1", tauFactor: 1, r9Affected: true, multExponent: 0.164, multFactor: -l10(3), pubUnlockRho: 10 });
      this.milestoneUnlockSteps = 25;
      this.milestonesMax = [1, 3, 1, 1];
      this.variables = [
        new Variable({ currency: this.rho, name: "q1", cost: new FirstFreeCost(new ExponentialCost(5, 2)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "q2", cost: new ExponentialCost(100, 10), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c1", cost: new ExponentialCost(15, 2), valueScaling: new StepwisePowerSumValue(2, 10, 1) }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(3000, 10), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c3", cost: new ExponentialCost(1e4, 4.5 * Math.log2(10), true), valueScaling: new ExponentialValue(10) }),
        new Variable({ currency: this.rho, name: "c4", cost: new ExponentialCost(1e10, 8 * Math.log2(10), true), valueScaling: new ExponentialValue(10) }),
      ];
      this.coast = Infinity;
      this.doCoasting = this.strat.includes("Coast") || this.strat === "T1SolarXLII";
      this.term1 = 0;
      this.term2 = 0;
      this.term3 = 0;
      this.termRatio = 0;
      const baseC3Ratio = this.lastPubRho < 300 ? 1 : this.lastPubRho < 450 ? 1.1 : this.lastPubRho < 550 ? 2 : this.lastPubRho < 655 ? 5 : 10;
      this.c3Ratio = Math.max(1, baseC3Ratio * (this.params.c3RatioScale ?? 1));
      this.buyingConditions = this.getBuyingConditions();
      this.variableAvailability = [
        () => true, () => true, () => true, () => true,
        () => this.milestones[2] > 0, () => this.milestones[3] > 0,
      ];
      this.updateMilestones();
    }

    getMilestonePriority() { return [2, 3, 0, 1]; }

    getBuyingConditions() {
      const q1Coast = () => this.variables[0].shouldBuy;
      const q2Coast = () => this.variables[1].shouldBuy;
      const c3Coast = () => this.variables[4].shouldBuy;
      const q1R = l10(this.params.q1Ratio ?? 5);
      const q1q2Off = this.params.q1q2Offset ?? 6;
      const q1c4Off = this.params.q1c4Offset ?? 15;
      const q2R = l10(this.params.q2Ratio ?? 1.11);
      const c3R = l10(this.c3Ratio);

      const solarBase = [
        () => this.variables[0].cost + q1R <= this.rho.value &&
          this.variables[0].cost + l10(q1q2Off + (this.variables[0].level % 10)) <= this.variables[1].cost &&
          this.variables[0].cost + l10(q1c4Off + (this.variables[0].level % 10)) < (this.milestones[3] > 0 ? this.variables[5].cost : 1000),
        () => this.variables[1].cost + q2R < this.rho.value,
        () => this.variables[2].cost + this.termRatio + 1 <= this.rho.value,
        () => this.variables[3].cost + this.termRatio <= this.rho.value,
        () => this.variables[4].cost + c3R < this.rho.value,
        () => true,
      ];
      const solarCoast = [
        () => q1Coast() && solarBase[0](),
        () => q2Coast() && solarBase[1](),
        solarBase[2],
        solarBase[3],
        () => c3Coast() && solarBase[4](),
        () => true,
      ];
      const map = {
        T1: [() => true, () => true, () => true, () => true, () => true, () => true],
        T1Coast: [q1Coast, () => true, () => true, () => true, c3Coast, () => true],
        T1C34: [() => true, () => true, () => false, () => false, () => true, () => true],
        T1C34Coast: [q1Coast, q2Coast, () => false, () => false, c3Coast, () => true],
        T1C4: [() => true, () => true, () => false, () => false, () => false, () => true],
        T1C4Coast: [q1Coast, q2Coast, () => false, () => false, () => false, () => true],
        T1Ratio: [
          () => this.variables[0].cost + 1 < this.rho.value,
          () => this.variables[1].cost + q2R < this.rho.value,
          () => this.variables[2].cost + this.termRatio + 1 <= this.rho.value,
          () => this.variables[3].cost + this.termRatio <= this.rho.value,
          () => this.variables[4].cost + c3R < this.rho.value,
          () => true,
        ],
        T1RatioCoast: [
          () => q1Coast() && (this.variables[0].cost + 1 < this.rho.value),
          () => this.variables[1].cost + q2R < this.rho.value,
          () => this.variables[2].cost + this.termRatio + 1 <= this.rho.value,
          () => this.variables[3].cost + this.termRatio <= this.rho.value,
          () => c3Coast() && (this.variables[4].cost + c3R < this.rho.value),
          () => true,
        ],
        T1SolarXLII: solarCoast,
      };
      return map[this.strat] || solarCoast;
    }

    tick() {
      this.term1 = this.variables[2].value * (1 + 0.05 * this.milestones[1])
        + this.variables[3].value
        + (this.milestones[0] > 0 ? l10(1 + Math.max(this.rho.value, 0) / Math.LOG10E / 100) : 0);
      this.term2 = add(this.variables[4].value + this.rho.value * 0.2, this.variables[5].value + this.rho.value * 0.3);
      this.term3 = this.variables[0].value + this.variables[1].value;
      const rhodot = add(this.term1, this.term2) + this.term3 + this.totMult + l10(this.dt);
      this.rho.add(rhodot);
    }

    onAnyVariablePurchased() {
      this.termRatio = this.lastPubRho < 350 ? Math.max(l10(5), (this.term2 - this.term1) * Number(this.milestones[3] > 0)) : Infinity;
    }

    onVariablePurchased(id) {
      if ((id === 0 || id === 1 || id === 4) && this.doCoasting && this.variables[id].shouldBuy && this.variables[id].coastingCapReached() && !this.variables[id].aboveOriginalCap()) {
        this.variables[id].shouldFork = true;
      }
    }

    copy() {
      const s = new T1Sim({ ...this.cfg });
      s.copyBaseFrom(this);
      s.term1 = this.term1; s.term2 = this.term2; s.term3 = this.term3;
      s.termRatio = this.termRatio; s.c3Ratio = this.c3Ratio;
      s.doCoasting = this.doCoasting; s.coast = this.coast;
      s.pubTarget = this.pubTarget;
      return s;
    }

    simulate() {
      if (this.pubTarget === undefined && (this.strat === "T1SolarXLII" || this.strat === "T1C34Coast" || this.strat === "T1C4Coast")) {
        const nextc4 = Math.ceil((this.lastPubRho - 10) / 8) * 8 + 10;
        const c4dist = nextc4 - this.lastPubRho;
        let prevPoint = 0, nextPoint = 0;
        if (this.strat === "T1SolarXLII") {
          if (c4dist > 7.5) { prevPoint = nextc4 - 10 + l10(5.5); nextPoint = nextc4 - 6 + l10(1.5); }
          else if (c4dist > 4.5) { prevPoint = nextc4 - 6 + l10(1.5); nextPoint = nextc4 - 4 + l10(5.5); }
          else if (c4dist > 2.25) { prevPoint = nextc4 - 4 + l10(5.5); nextPoint = nextc4 - 2 + l10(5.5); }
          else { prevPoint = nextc4 - 2 + l10(5.5); nextPoint = nextc4 + 2 + l10(1.5); }
        } else {
          if (c4dist > 7.5) { prevPoint = nextc4 - 10 + l10(6.5); nextPoint = nextc4 - 6; }
          else if (c4dist > 4.5) { prevPoint = nextc4 - 6; nextPoint = nextc4 - 4 + l10(6.5); }
          else if (c4dist > 2.25) { prevPoint = nextc4 - 4 + l10(6.5); nextPoint = nextc4 - 2 + l10(6.5); }
          else { prevPoint = nextc4 - 2 + l10(6.5); nextPoint = nextc4 + 2; }
        }
        let misalignment = this.lastPubRho - prevPoint;
        if (Math.abs(misalignment) < l10(2)) misalignment = 0;
        this.pubTarget = nextPoint + misalignment * 0.5 + (this.params.pubShift ?? 0);
      }
      if (this.pubTarget !== undefined) {
        this.doSimEndConditions = () => false;
        this.pubConditions.push(() => this.maxRho >= this.pubTarget);
      }
      while (!this.endSimulation()) {
        this.tick();
        this.updateSimStatus();
        if (this.lastPubRho < 176) this.updateMilestones();
        this.buyVariables();
        if (this.variables[0].shouldFork) this.doForkVariable(0);
        if (this.variables[1].shouldFork) this.doForkVariable(1);
        if (this.variables[4].shouldFork) this.doForkVariable(4);
      }
      this.trimBoughtVars();
      let extra = "";
      if (this.doCoasting) {
        extra += this.variables[0].prepareExtraForCap(getLastLevel("q1", this.boughtVars));
        extra += this.variables[1].prepareExtraForCap(getLastLevel("q2", this.boughtVars));
        if (this.variables[4].level !== 0) extra += this.variables[4].prepareExtraForCap(getLastLevel("c3", this.boughtVars));
      }
      return getBestResult(this.buildResult(extra), this.bestForkRes);
    }
  }

  function runT1Strat(cfg) {
    const strat = cfg.strat;
    const p = cfg.params || {};
    if (strat === "T1SolarXLII" || strat === "T1C34Coast" || strat === "T1C4Coast") {
      const initSim = new T1Sim({ ...cfg, recordBuys: false, needAllBuys: true });
      initSim.doCoasting = false;
      const initRes = initSim.simulate();
      const sim = new T1Sim({ ...cfg });
      sim.doCoasting = true;
      sim.variables[0].setOriginalCap(Math.max(1, getLastLevel("q1", initRes.boughtVars) + (p.q1CapDelta ?? 0)));
      sim.variables[1].setOriginalCap(Math.max(1, getLastLevel("q2", initRes.boughtVars) + (p.q2CapDelta ?? 0)));
      sim.variables[4].setOriginalCap(Math.max(0, getLastLevel("c3", initRes.boughtVars) + (p.c3CapDelta ?? 0)));
      sim.variables[0].configureCap(strat === "T1SolarXLII" ? 5 : 18);
      sim.variables[1].configureCap(1);
      sim.variables[4].configureCap(3);
      return sim.simulate();
    }
    if (strat.includes("Coast")) {
      const baseStrat = strat.replace("Coast", "");
      const sim1 = new T1Sim({ ...cfg, strat: baseStrat, recordBuys: false, needAllBuys: true });
      const res1 = sim1.simulate();
      const lastQ1 = getLastLevel("q1", res1.boughtVars);
      const lastC3 = getLastLevel("c3", res1.boughtVars);
      const sim = new T1Sim({ ...cfg });
      sim.variables[0].setOriginalCap(Math.max(1, (strat === "T1Coast" ? lastQ1 - 2 : lastQ1) + (p.q1CapDelta ?? 0)));
      sim.variables[0].configureCap(18);
      sim.variables[4].setOriginalCap(Math.max(0, lastC3 + (p.c3CapDelta ?? 0)));
      sim.variables[4].configureCap(3);
      return sim.simulate();
    }
    return new T1Sim(cfg).simulate();
  }

  const t1Module = {
    id: "T1",
    name: "T1 — Recurrence Relations",
    isMainTheory: true,
    tauFactor: 1,
    defaultStartTau: 0,
    defaultTargetTau: 500,
    benchmarkLabel: "Single / Chain",
    rhoToTau: (r) => r,
    tauToRho: (t) => t,
    createInitialState: (startTau = 0) => ({ tau: startTau, elapsedSec: 0, pubCount: 0 }),
    getDefaultParams: () => ({
      stratMode: "auto", q1Ratio: 5, q1q2Offset: 6, q1c4Offset: 15, q2Ratio: 1.11,
      c3RatioScale: 1.0, pubShift: 0, q1CapDelta: 0, q2CapDelta: 0, c3CapDelta: 0,
    }),
    getParamSpace: () => [
      { key: "stratMode", type: "choice", choices: ["auto", "T1SolarXLII", "T1RatioCoast", "T1C34Coast"] },
      { key: "q1Ratio", type: "float", min: 2, max: 12, step: 0.5 },
      { key: "q1q2Offset", type: "int", min: 2, max: 14, step: 1 },
      { key: "q1c4Offset", type: "int", min: 8, max: 24, step: 1 },
      { key: "q2Ratio", type: "float", min: 1.0, max: 2.0, step: 0.05 },
      { key: "c3RatioScale", type: "float", min: 0.5, max: 2.0, step: 0.1 },
      { key: "pubShift", type: "float", min: -1.5, max: 1.5, step: 0.1 },
      { key: "q1CapDelta", type: "int", min: -3, max: 3, step: 1 },
      { key: "q2CapDelta", type: "int", min: -1, max: 1, step: 1 },
      { key: "c3CapDelta", type: "int", min: -1, max: 1, step: 1 },
    ],
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, stratMode: "T1SolarXLII", pubShift: -0.3 },
        { ...b, stratMode: "T1SolarXLII", pubShift: 0.3 },
        { ...b, stratMode: "T1RatioCoast" },
        { ...b, stratMode: "T1C34Coast" },
        { ...b, q1Ratio: 3.5, q1q2Offset: 5, q2Ratio: 1.05 },
      ];
    },
    getEffectiveParamsKey: (p) => JSON.stringify([p.stratMode, p.q1Ratio, p.q1q2Offset, p.q1c4Offset, p.q2Ratio, p.c3RatioScale, p.pubShift, p.q1CapDelta, p.q2CapDelta, p.c3CapDelta]),
    formatParamsSummary: (p) => `mode:${p.stratMode} q1R:${p.q1Ratio} off:${p.q1q2Offset}/${p.q1c4Offset} q2R:${p.q2Ratio} pubΔ:${p.pubShift}`,
    simulateOnePub(state, params, options) {
      const rho = state.tau;
      const mode = params.stratMode || "auto";
      let candidates;
      if (mode !== "auto") {
        candidates = [mode];
      } else if (rho < 25) {
        candidates = ["T1Coast", "T1RatioCoast"];
      } else if (rho < 250) {
        candidates = ["T1RatioCoast", "T1SolarXLII"];
      } else {
        candidates = ["T1SolarXLII", "T1RatioCoast"];
      }
      let best = null;
      for (const strat of candidates) {
        const res = runT1Strat({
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


  return t1Module;
}
