// SL theory simulation & strategy search module.
export function createSLModule(core) {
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
  // CT 2: SL (Sequential Limits) — Best Overall: SL (<25), SLMSd (25..300), SLdCoast (>=300)
  // ===========================================================================
  class SlSim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "SL", tauFactor: 0.4, multExponent: 0.375, pubUnlockRho: 10 });
      this.rho2 = 0; this.rho3 = 0; this.inverseE_Gamma = 0;
      this.milestoneUnlockSteps = 25;
      this.milestonesMax = [3, 5, 2, 2];
      this.variables = [
        new Variable({ currency: this.rho, name: "a1", cost: new FirstFreeCost(new ExponentialCost(1, 0.369 * l2(10), true)), valueScaling: new StepwisePowerSumValue(3.5, 3) }),
        new Variable({ currency: this.rho, name: "a2", cost: new ExponentialCost(175, 10), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "b1", cost: new ExponentialCost(500, 0.649 * l2(10), true), valueScaling: new StepwisePowerSumValue(6.5, 4) }),
        new Variable({ currency: this.rho, name: "b2", cost: new ExponentialCost(1000, 0.926 * l2(10), true), valueScaling: new ExponentialValue(2) }),
      ];
      const p = this.params;
      const a1M = p.a1ModMult ?? 2;
      const b1M = p.b1ModMult ?? 1;
      const sA = p.stopAMult ?? 4.5;
      const sB = p.stopBMult ?? 6;
      const msA = p.msStopAMult ?? 4;
      const msB = p.msStopBMult ?? 7.5;

      const conds = {
        SL: [() => true, () => true, () => true, () => true],
        SLStopAd: [
          () => this.curMult < sA && this.variables[0].cost + l10(a1M * (this.variables[0].level % 3) + 1) < this.variables[1].cost,
          () => this.curMult < sA,
          () => this.curMult < sB && this.variables[2].cost + l10(1 + b1M * (this.variables[2].level % 4)) < this.variables[3].cost,
          () => this.curMult < sB,
        ],
        SLdCoast: [
          () => this.variables[0].shouldBuy && this.variables[0].cost + l10(a1M * (this.variables[0].level % 3) + 1) < this.variables[1].cost,
          () => this.variables[1].shouldBuy,
          () => this.variables[2].shouldBuy && this.variables[2].cost + l10(1 + b1M * (this.variables[2].level % 4)) < this.variables[3].cost,
          () => this.variables[3].shouldBuy,
        ],
        SLMSd: [
          () => this.curMult < msA && this.variables[0].cost + l10(a1M * (this.variables[0].level % 3) + 1) < this.variables[1].cost,
          () => this.curMult < msA,
          () => this.curMult < msB && this.variables[2].cost + l10(1 + b1M * (this.variables[2].level % 4)) < this.variables[3].cost,
          () => this.curMult < msB,
        ],
      };
      this.buyingConditions = conds[this.strat] ?? conds.SL;
      this.variableAvailability = [() => true, () => true, () => true, () => true];
      this.simEndConditions.push(() => this.curMult > 15);
      this.updateMilestones();
    }
    getMilestonePriority() {
      const maxVal = Math.max(this.lastPubRho, this.maxRho);
      if (this.strat.includes("MS") && maxVal >= 25 && maxVal <= 300) {
        const msScale = this.params.msScale ?? 1.0;
        let emg = 5, r2e = 4;
        if (maxVal < 50) { emg = 5; r2e = 4; }
        else if (maxVal < 75) { emg = 7; r2e = 6; }
        else if (maxVal < 100) { emg = 12; r2e = 10; }
        else if (maxVal < 150) { emg = 20; r2e = 15; }
        else if (maxVal < 175) { emg = 8; r2e = 6; }
        else if (maxVal < 200) { emg = 1.5; r2e = 1; }
        else if (maxVal < 275) { emg = 3; r2e = 3; }
        else if (maxVal < 300) { emg = 2; r2e = 2; }
        emg = Math.max(0.5, emg * msScale);
        r2e = Math.max(0.5, r2e * msScale);
        const minCost = Math.min(this.variables[2].cost, this.variables[3].cost);
        if (this.rho.value + l10(emg) < minCost) return [3, 2, 0, 1];
        if (this.curMult > 4.5 || this.rho.value + l10(r2e) > minCost) return [0, 1, 3, 2];
        if (this.rho.value + l10(emg) > minCost && this.rho.value + l10(r2e) < minCost) return [1, 0, 3, 2];
      }
      return [3, 2, 0, 1];
    }
    updateInverseE_Gamma(x) {
      const y = l10(l10(2) / Math.LOG10E + x / Math.LOG10E + l10(Math.PI) / Math.LOG10E) - (l10(2) + x);
      this.inverseE_Gamma = 0 - Math.LOG10E - add2(subtract(y, y + y - l10(2)), y + y + y + l10(6));
    }
    tick() {
      const rho3dot = this.variables[2].value * (1 + 0.02 * this.milestones[2]) + this.variables[3].value * (1 + 0.02 * this.milestones[3]);
      this.rho3 = add2(this.rho3, rho3dot + l10(this.dt));
      this.updateInverseE_Gamma(Math.max(1, this.rho3));
      const rho2dot = Math.LOG10E * (this.variables[0].value / Math.LOG10E + this.variables[1].value / Math.LOG10E - Math.log(2 - 0.008 * this.milestones[1]) * (Math.max(1, this.rho3) / Math.LOG10E));
      this.rho2 = add2(this.rho2, Math.max(0, rho2dot) + l10(this.dt));
      const rhodot = this.rho2 * (1 + this.milestones[0] * 0.02) * 0.5 + this.inverseE_Gamma;
      this.rho.add(rhodot + this.totMult + l10(this.dt));
    }
    onVariablePurchased(id) {
      if (this.strat.includes("Coast") && this.variables[id].shouldBuy && this.variables[id].coastingCapReached()) {
        if (this.variables[id].level < this.variables[id].originalCap + (id === 0 ? 3 : 2)) {
          this.variables[id].shouldFork = true;
        } else {
          this.variables[id].stopBuying();
        }
      }
    }
    copy() {
      const s = new SlSim(this.cfg);
      s.copyBaseFrom(this);
      s.rho2 = this.rho2; s.rho3 = this.rho3; s.inverseE_Gamma = this.inverseE_Gamma;
      return s;
    }
    simulate() {
      while (!this.endSimulation()) {
        if (this.t > this.maxPubTimeSec) return this.buildPruned();
        this.tick();
        this.updateSimStatus();
        if (this.lastPubRho < 300) this.updateMilestones();
        this.buyVariables();
        for (let i = 0; i < this.variables.length; i++) {
          if (this.variables[i].shouldFork) this.doForkVariable(i);
        }
      }
      this.trimBoughtVars();
      let extra = "";
      if (this.strat.includes("Coast")) {
        const lvls = this.variables.map((v) => getLastLevel(v.name, this.boughtVars) || v.level);
        extra = ` a1:${lvls[0]} a2:${lvls[1]} b1:${lvls[2]} b2:${lvls[3]}`;
      }
      return getBestResult(this.buildResult(extra), this.bestForkRes);
    }
  }

  const slModule = {
    id: "SL",
    name: "SL — Sequential Limits",
    benchmarkLabel: "225d16h24m",
    tauFactor: 0.4,
    defaultStartTau: 0,
    defaultTargetTau: 600,
    rhoToTau: (r) => r * 0.4,
    tauToRho: (t) => t / 0.4,
    getDefaultParams() {
      return { a1ModMult: 2, b1ModMult: 1, stopAMult: 4.5, stopBMult: 6.0, msStopAMult: 4.0, msStopBMult: 7.5, msScale: 1.0 };
    },
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, a1ModMult: 1.5, b1ModMult: 0.75 },
        { ...b, a1ModMult: 2.5, b1ModMult: 1.25 },
        { ...b, msScale: 0.8, msStopAMult: 4.5 },
        { ...b, msScale: 1.25, msStopBMult: 8.5 },
      ];
    },
    getParamSpace() {
      return [
        { key: "a1ModMult", type: "number", min: 0.5, max: 4.0, step: 0.25 },
        { key: "b1ModMult", type: "number", min: 0.25, max: 3.0, step: 0.25 },
        { key: "stopAMult", type: "number", min: 3.0, max: 6.5, step: 0.25 },
        { key: "stopBMult", type: "number", min: 4.5, max: 9.0, step: 0.25 },
        { key: "msStopAMult", type: "number", min: 2.5, max: 6.0, step: 0.25 },
        { key: "msStopBMult", type: "number", min: 5.5, max: 10.0, step: 0.25 },
        { key: "msScale", type: "number", min: 0.5, max: 2.0, step: 0.1 },
      ];
    },
    getEffectiveParamsKey(p) { return JSON.stringify(p); },
    formatParamsSummary(p) {
      return `SL(a1=${p.a1ModMult}, b1=${p.b1ModMult}, MS=${p.msScale}, StopA=${p.stopAMult}/B=${p.stopBMult})`;
    },
    createInitialState(startTau = 0) { return { tau: startTau, elapsedSec: 0, pubCount: 0 }; },
    simulateOnePub(state, params, simConfig) {
      const rho = state.tau / 0.4;
      let res;
      if (rho < 25) {
        res = new SlSim({ ...simConfig, startTau: state.tau, params, strat: "SL" }).simulate();
      } else if (rho < 300) {
        res = new SlSim({ ...simConfig, startTau: state.tau, params, strat: "SLMSd" }).simulate();
      } else {
        const sim1 = new SlSim({ ...simConfig, startTau: state.tau, params, strat: "SLStopAd", needAllBuys: true, recordBuys: false });
        const r1 = sim1.simulate();
        if (r1.pruned) return r1;
        const sim2 = new SlSim({ ...simConfig, startTau: state.tau, params, strat: "SLdCoast" });
        sim2.variables[0].setOriginalCap(getLastLevel("a1", r1.boughtVars) || sim1.variables[0].level);
        sim2.variables[1].setOriginalCap(getLastLevel("a2", r1.boughtVars) || sim1.variables[1].level);
        sim2.variables[2].setOriginalCap(getLastLevel("b1", r1.boughtVars) || sim1.variables[2].level);
        sim2.variables[3].setOriginalCap(getLastLevel("b2", r1.boughtVars) || sim1.variables[3].level);
        sim2.variables[0].configureCap(rho <= 110 ? 4 : rho <= 220 ? 3 : 2);
        sim2.variables[1].configureCap(1);
        sim2.variables[2].configureCap(rho <= 50 ? 3 : rho <= 120 ? 2 : 1);
        sim2.variables[3].configureCap(rho <= 120 || rho >= 1450 ? 1 : 0);
        res = sim2.simulate();
      }
      res.nextState = { tau: res.endTau, elapsedSec: state.elapsedSec + res.pubTime, pubCount: state.pubCount + 1 };
      return res;
    },
  };


  return slModule;
}
