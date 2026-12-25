// T6 theory simulation & strategy search module.
export function createT6Module(core) {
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

  // ---------- T6 (Integral Calculus) ----------
  class T6Sim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "T6", tauFactor: 1, r9Affected: true, multExponent: 0.196, multFactor: -l10(50), pubUnlockRho: 12 });
      this.q = -Infinity;
      this.r = 0;
      this.k = 0;
      this.stopC12 = [0, 0, true];
      this.milestoneUnlockSteps = 25;
      this.milestonesMax = [1, 1, 1, 3];
      this.variables = [
        new Variable({ currency: this.rho, name: "q1", cost: new FirstFreeCost(new ExponentialCost(15, 3)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "q2", cost: new ExponentialCost(500, 100), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "r1", cost: new ExponentialCost(1e25, 1e5), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "r2", cost: new ExponentialCost(1e30, 1e10), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c1", cost: new ExponentialCost(10, 2), valueScaling: new StepwisePowerSumValue(2, 10, 1) }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(100, 5), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c3", cost: new ExponentialCost(1e7, 1.255), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "c4", cost: new ExponentialCost(1e25, 5e5), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c5", cost: new ExponentialCost(15, 3.9), valueScaling: new ExponentialValue(2) }),
      ];
      this.buyingConditions = this.getBuyingConditions();
      this.variableAvailability = [
        () => true, () => true, () => this.milestones[0] > 0, () => this.milestones[0] > 0,
        () => true, () => true, () => true, () => true, () => this.milestones[2] > 0,
      ];
      this.updateMilestones();
    }

    getMilestonePriority() {
      const mc = Math.min(6, Math.floor(Math.max(this.lastPubRho, this.maxRho) / 25));
      switch (this.strat) {
        case "T6": return mc >= 4 ? [0, 3, 1, 2] : [1, 0, 3, 2];
        case "T6C3": case "T6C3d": return [0];
        case "T6C4": case "T6C4d": return [1, 0];
        case "T6C5": case "T6C5Coast": case "T6C5d": case "T6C5dCoast": return [0, 2];
        default: return [0, 3, 2];
      }
    }

    getBuyingConditions() {
      const q1Off = this.params.q1Off ?? 7;
      const r1Off = this.params.r1Off ?? 5;
      const minRef = () => Math.min(this.variables[1].cost, this.variables[3].cost, this.milestones[2] > 0 ? this.variables[8].cost : Infinity);
      const map = {
        T6: new Array(9).fill(() => true),
        T6C3d: [
          () => this.variables[0].cost + l10(3) < Math.min(this.variables[1].cost, this.milestones[0] > 0 ? this.variables[3].cost : Infinity, this.variables[6].cost),
          () => true,
          () => this.variables[2].cost + l10(3) < Math.min(this.variables[1].cost, this.variables[3].cost, this.variables[6].cost),
          () => true,
          () => this.variables[6].level === 0 && this.variables[4].cost + l10(3) < Math.min(this.variables[1].cost, this.variables[3].cost, this.variables[6].cost),
          () => this.variables[6].level === 0, () => true, () => false, () => false,
        ],
        T6C4d: [
          () => this.variables[0].cost + l10(this.milestones[0] > 0 ? 5 : 10) < Math.min(this.variables[1].cost, this.milestones[0] > 0 ? this.variables[3].cost : Infinity, this.variables[7].cost),
          () => true,
          () => this.variables[2].cost + l10(5) < Math.min(this.variables[1].cost, this.variables[3].cost, this.variables[7].cost),
          () => true, () => false, () => false, () => false, () => true, () => false,
        ],
        T6Snax: [() => true, () => true, () => true, () => true, () => this.stopC12[2], () => this.stopC12[2], () => false, () => false, () => true],
        T6SnaxCoast: [() => this.variables[0].shouldBuy, () => true, () => this.variables[2].shouldBuy, () => true, () => this.stopC12[2], () => this.stopC12[2], () => false, () => false, () => true],
        T6C125dStopC12: [
          () => this.variables[0].cost + l10(q1Off + (this.variables[0].level % 10)) < minRef(), () => true,
          () => this.variables[2].cost + l10(r1Off) < minRef(), () => true,
          () => this.stopC12[2] && (this.variables[4].cost + l10(5) < minRef()), () => this.stopC12[2],
          () => false, () => false, () => true,
        ],
        T6C125dStopC12Coast: [
          () => this.variables[0].shouldBuy && (this.variables[0].cost + l10(q1Off + (this.variables[0].level % 10)) < minRef()), () => true,
          () => this.variables[2].shouldBuy && (this.variables[2].cost + l10(r1Off) < minRef()), () => true,
          () => this.stopC12[2] && (this.variables[4].cost + l10(5) < minRef()), () => this.stopC12[2],
          () => false, () => false, () => true,
        ],
        T6C5d: [
          () => this.variables[0].cost + l10(q1Off + (this.variables[0].level % 10)) < minRef(), () => true,
          () => this.variables[2].cost + l10(r1Off) < minRef(), () => true,
          () => false, () => false, () => false, () => false, () => true,
        ],
        T6C5dCoast: [
          () => this.variables[0].shouldBuy && (this.variables[0].cost + l10(q1Off + (this.variables[0].level % 10)) < minRef()), () => true,
          () => this.variables[2].shouldBuy && (this.variables[2].cost + l10(r1Off) < minRef()), () => true,
          () => false, () => false, () => false, () => false, () => true,
        ],
        T6AI: [],
        T6AICoast: [],
      };
      return map[this.strat] || [];
    }

    getVariableWeights() {
      const q1Off = this.params.q1Off ?? 7;
      const r1Off = this.params.r1Off ?? 5;
      const c1Off = this.params.c1Off ?? 8;
      const w = [
        l10(q1Off + (this.variables[0].level % 10)),
        0,
        l10(r1Off + (this.variables[2].level % 10)),
        0,
        Math.max(0, this.k) + l10(c1Off + (this.variables[4].level % 10)),
        Math.max(0, this.k),
        Infinity,
        Infinity,
        -Math.min(0, this.k),
      ];
      if (!this.variables[0].shouldBuy) w[0] = Infinity;
      if (!this.variables[2].shouldBuy) w[2] = Infinity;
      return w;
    }

    buyVariables() {
      if (this.strat === "T6AI" || this.strat === "T6AICoast") super.buyVariablesWeight();
      else super.buyVariables();
    }

    calculateIntegral(vc1, vc2, vc3, vc4, vc5) {
      const term1 = vc1 + vc2 + this.q + this.r;
      const term2 = vc3 + this.q * 2 + this.r - l10(2);
      const term3 = this.milestones[1] > 0 ? vc4 + this.q * 3 + this.r - l10(3) : -Infinity;
      const term4 = this.milestones[2] > 0 ? vc5 + this.q + this.r * 2 - l10(2) : -Infinity;
      this.k = term4 - term1;
      return this.totMult + add(term1, term2, term3, term4);
    }

    tick() {
      const vc1 = this.variables[4].value * (1 + 0.05 * this.milestones[3]);
      let C = subtract(this.calculateIntegral(vc1, this.variables[5].value, this.variables[6].value, this.variables[7].value, this.variables[8].value), this.rho.value);
      this.q = add(this.q, this.variables[0].value + this.variables[1].value + l10(this.dt));
      this.r = this.milestones[0] > 0 ? add(this.r, this.variables[2].value + this.variables[3].value + l10(this.dt) - 3) : 0;
      const newCur = this.calculateIntegral(vc1, this.variables[5].value, this.variables[6].value, this.variables[7].value, this.variables[8].value);
      C = C > newCur ? newCur : C;
      this.rho.value = Math.max(0, subtract(newCur, C));
      if (this.k > (this.params.kStop ?? 0.3)) this.stopC12[1]++;
      else this.stopC12[1] = 0;
      if (this.stopC12[1] > 30 && this.stopC12[2]) { this.stopC12[0] = this.maxRho; this.stopC12[2] = false; }
    }

    onVariablePurchased(id) {
      if ((id === 0 || id === 2) && this.strat.includes("Coast") && this.variables[id].shouldBuy && this.variables[id].coastingCapReached() && !this.variables[id].aboveOriginalCap()) {
        this.variables[id].shouldFork = true;
      }
    }

    copy() {
      const s = new T6Sim({ ...this.cfg });
      s.copyBaseFrom(this);
      s.q = this.q; s.r = this.r; s.k = this.k; s.stopC12 = this.stopC12.slice();
      return s;
    }

    simulate() {
      while (!this.endSimulation()) {
        this.tick();
        this.updateSimStatus();
        if (this.lastPubRho < 150) this.updateMilestones();
        this.buyVariables();
        if (this.variables[0].shouldFork) this.doForkVariable(0);
        if (this.variables[2].shouldFork) this.doForkVariable(2);
      }
      this.trimBoughtVars();
      let extra = "";
      if (this.strat.includes("Snax") || this.strat.includes("StopC12")) extra += " " + logToExp(this.stopC12[0], 1);
      if (this.strat.includes("Coast")) {
        extra += this.variables[0].prepareExtraForCap(getLastLevel("q1", this.boughtVars))
          + this.variables[2].prepareExtraForCap(getLastLevel("r1", this.boughtVars));
      }
      return getBestResult(this.buildResult(extra), this.bestForkRes);
    }
  }

  function runT6Strat(cfg) {
    const strat = cfg.strat;
    const p = cfg.params || {};
    if (!strat.includes("Coast")) return new T6Sim(cfg).simulate();
    const baseStrat = strat.replace("Coast", "");
    const res1 = new T6Sim({ ...cfg, strat: baseStrat, recordBuys: false, needAllBuys: true }).simulate();
    const sim2 = new T6Sim({ ...cfg });
    sim2.variables[0].setOriginalCap(Math.max(1, getLastLevel("q1", res1.boughtVars) + (p.q1CapDelta ?? 0)));
    sim2.variables[0].configureCap(strat.includes("T6C5d") || baseStrat.includes("T6AI") ? 4 : 10);
    sim2.variables[2].setOriginalCap(Math.max(0, getLastLevel("r1", res1.boughtVars) + (p.r1CapDelta ?? 0)));
    sim2.variables[2].configureCap(1);
    return sim2.simulate();
  }

  const t6Module = {
    id: "T6",
    name: "T6 — Integral Calculus",
    isMainTheory: true,
    tauFactor: 1,
    defaultStartTau: 0,
    defaultTargetTau: 500,
    benchmarkLabel: "Single / Chain",
    rhoToTau: (r) => r,
    tauToRho: (t) => t,
    createInitialState: (startTau = 0) => ({ tau: startTau, elapsedSec: 0, pubCount: 0 }),
    getDefaultParams: () => ({
      stratMode: "auto", q1Off: 7, r1Off: 5, c1Off: 8, kStop: 0.3, q1CapDelta: 0, r1CapDelta: 0,
    }),
    getParamSpace: () => [
      { key: "stratMode", type: "choice", choices: ["auto", "T6AICoast", "T6C125dStopC12Coast", "T6C5dCoast", "T6SnaxCoast"] },
      { key: "q1Off", type: "int", min: 3, max: 12, step: 1 },
      { key: "r1Off", type: "int", min: 2, max: 10, step: 1 },
      { key: "c1Off", type: "int", min: 4, max: 14, step: 1 },
      { key: "kStop", type: "float", min: 0.1, max: 0.8, step: 0.05 },
      { key: "q1CapDelta", type: "int", min: -2, max: 2, step: 1 },
      { key: "r1CapDelta", type: "int", min: -1, max: 1, step: 1 },
    ],
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, stratMode: "T6AICoast", q1Off: 5, r1Off: 4, c1Off: 6 },
        { ...b, stratMode: "T6AICoast", q1Off: 9, r1Off: 6, c1Off: 10 },
        { ...b, stratMode: "T6C125dStopC12Coast" },
        { ...b, stratMode: "T6C5dCoast" },
      ];
    },
    getEffectiveParamsKey: (p) => JSON.stringify([p.stratMode, p.q1Off, p.r1Off, p.c1Off, p.kStop, p.q1CapDelta, p.r1CapDelta]),
    formatParamsSummary: (p) => `mode:${p.stratMode} q1/r1/c1:${p.q1Off}/${p.r1Off}/${p.c1Off} k:${p.kStop}`,
    simulateOnePub(state, params, options) {
      const rho = state.tau;
      const mode = params.stratMode || "auto";
      let candidates;
      if (mode !== "auto") candidates = [mode];
      else if (rho < 25) candidates = ["T6C3d", "T6"];
      else if (rho < 100) candidates = ["T6C4d"];
      else candidates = ["T6AICoast"];
      let best = null;
      for (const strat of candidates) {
        const res = runT6Strat({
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


  return t6Module;
}
