// T8 theory simulation & strategy search module.
export function createT8Module(core) {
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

  // ---------- T8 (Chaos Theory — 3 Attractors + Solarswap) ----------
  const T8_BOUNDS = [
    [[0, -20, 20], [0, -27, 27], [24.5, 1, 48]],
    [[0.5, -23, 24], [1, -25, 27], [20.5, 1, 40]],
    [[1, -20, 22], [-1.5, -21, 18], [8, 0, 37]],
  ];
  const T8_DEFAULTS = [[-6, -8, 26], [-10.6, -4.4, 28.6], [-6, 15, 0]];
  const T8_DTS = [0.02, 0.002, 0.00014];

  class T8Sim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "T8", tauFactor: 1, r9Affected: true, multExponent: 0.15, multFactor: 0, pubUnlockRho: 8 });
      this.x = T8_DEFAULTS[0][0]; this.y = T8_DEFAULTS[0][1]; this.z = T8_DEFAULTS[0][2];
      this.dx = 0; this.dy = 0; this.dz = 0;
      this.msTimer = 0;
      this.milestoneUnlockSteps = 20;
      this.milestonesMax = [2, 3, 3, 3];
      this.variables = [
        new Variable({ currency: this.rho, name: "c1", cost: new FirstFreeCost(new ExponentialCost(10, 1.5172)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(20, 64), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "c3", cost: new ExponentialCost(1e2, 1.15 * Math.log2(3), true), valueScaling: new ExponentialValue(3) }),
        new Variable({ currency: this.rho, name: "c4", cost: new ExponentialCost(1e2, 1.15 * Math.log2(5), true), valueScaling: new ExponentialValue(5) }),
        new Variable({ currency: this.rho, name: "c5", cost: new ExponentialCost(1e2, 1.15 * Math.log2(7), true), valueScaling: new ExponentialValue(7) }),
      ];
      this.buyingConditions = this.getBuyingConditions();
      this.variableAvailability = [() => true, () => true, () => true, () => true, () => true];
      this.updateMilestones();
    }

    getMilestonePriority() {
      const mc = Math.min(11, Math.floor(Math.max(this.lastPubRho, this.maxRho) / 20));
      switch (this.strat) {
        case "T8noC3": case "T8noC3Coast": case "T8noC3d": case "T8noC3dCoast": return Math.max(this.maxRho, this.lastPubRho) < 50 ? [0] : [3, 0, 2];
        case "T8noC5": case "T8noC5Coast": case "T8noC5d": case "T8noC5dCoast": return [0, 2, 1];
        case "T8noC35": case "T8noC35Coast": case "T8noC35d": case "T8noC35dCoast": return [2, 0];
        case "T8PlayCoast": return mc < 4 ? [0, 3] : [2, 0, 3, 1];
        case "T8PlaySolarswap": case "T8PlaySolarswapCoast": return mc < 4 ? [0, 3] : [0, 2, 3, 1];
        default: return mc < 3 ? [0] : mc === 3 ? [3] : [2, 0, 3, 1];
      }
    }

    updateMilestones() {
      const prevA = this.milestones[0] ?? 0;
      super.updateMilestones();
      if (this.milestones[0] !== prevA) {
        const d = T8_DEFAULTS[this.milestones[0]];
        this.x = d[0]; this.y = d[1]; this.z = d[2];
      }
    }

    getBuyingConditions() {
      const c1Base = this.params.c1Base ?? 5.0;
      const c3R = l10(this.params.c3Ratio ?? 2.5);
      const c5R = l10(this.params.c5Ratio ?? 2.5);
      const c1Play = () => this.variables[0].cost + l10(c1Base + 0.5 * (this.variables[0].level % 10)) < Math.min(this.variables[1].cost, this.variables[3].cost);
      const c1d = () => this.variables[0].cost + 1 < Math.min(this.variables[1].cost, this.variables[3].cost);
      const map = {
        T8: [() => true, () => true, () => true, () => true, () => true],
        T8Coast: [() => this.variables[0].shouldBuy, () => true, () => this.variables[2].shouldBuy, () => true, () => this.variables[4].shouldBuy],
        T8noC3d: [c1d, () => true, () => false, () => true, () => true],
        T8noC3dCoast: [() => this.variables[0].shouldBuy && c1d(), () => true, () => false, () => true, () => this.variables[4].shouldBuy],
        T8noC5d: [c1d, () => true, () => true, () => true, () => false],
        T8noC5dCoast: [() => this.variables[0].shouldBuy && c1d(), () => true, () => this.variables[2].shouldBuy, () => true, () => false],
        T8noC35d: [c1d, () => true, () => false, () => true, () => false],
        T8noC35dCoast: [() => this.variables[0].shouldBuy && c1d(), () => true, () => false, () => true, () => false],
        T8PlayCoast: [
          () => this.variables[0].shouldBuy && c1Play(), () => true,
          () => this.variables[2].shouldBuy && (this.variables[2].cost + c3R < Math.min(this.variables[1].cost, this.variables[3].cost)), () => true,
          () => this.variables[4].shouldBuy && (this.variables[4].cost + l10(4) < Math.min(this.variables[1].cost, this.variables[3].cost)),
        ],
        T8PlaySolarswap: [
          c1Play, () => true,
          () => this.variables[2].cost + c3R < Math.min(this.variables[1].cost, this.variables[3].cost), () => true,
          () => this.variables[4].cost + c5R < Math.min(this.variables[1].cost, this.variables[3].cost),
        ],
        T8PlaySolarswapCoast: [
          () => this.variables[0].shouldBuy && c1Play(), () => true,
          () => this.variables[2].shouldBuy && (this.variables[2].cost + c3R < Math.min(this.variables[1].cost, this.variables[3].cost)), () => true,
          () => this.variables[4].shouldBuy && (this.variables[4].cost + c5R < Math.min(this.variables[1].cost, this.variables[3].cost)),
        ],
      };
      return map[this.strat] || map.T8PlaySolarswapCoast;
    }

    dn(ix = this.x, iy = this.y, iz = this.z) {
      const m0 = this.milestones[0];
      if (m0 === 0) {
        this.dx = 10 * (iy - ix); this.dy = ix * (28 - iz) - iy; this.dz = ix * iy - (8 * iz) / 3;
      } else if (m0 === 1) {
        this.dx = 400 * (iy - ix); this.dy = 10 * (-12 * ix - ix * iz + 28 * iy); this.dz = 10 * (ix * iy - 3 * iz);
      } else {
        this.dx = 500 * (-iy - iz); this.dy = 500 * (ix + 0.1 * iy); this.dz = 500 * (0.1 + iz * (ix - 14));
      }
    }

    tick() {
      const m0 = this.milestones[0];
      const h = T8_DTS[m0];
      this.dn();
      const mx = this.x + this.dx * 0.5 * h, my = this.y + this.dy * 0.5 * h, mz = this.z + this.dz * 0.5 * h;
      this.dn(mx, my, mz);
      this.x += this.dx * h; this.y += this.dy * h; this.z += this.dz * h;
      this.dn();
      const b = T8_BOUNDS[m0];
      const xl = (b[0][1] - b[0][0]) * 5 + b[0][0], xu = (b[0][2] - b[0][0]) * 5 + b[0][0];
      const yl = (b[1][1] - b[1][0]) * 5 + b[1][0], yu = (b[1][2] - b[1][0]) * 5 + b[1][0];
      const zl = (b[2][1] - b[2][0]) * 5 + b[2][0], zu = (b[2][2] - b[2][0]) * 5 + b[2][0];
      if (this.x < xl || this.x > xu || this.y < yl || this.y > yu || this.z < zl || this.z > zu) {
        const d = T8_DEFAULTS[m0]; this.x = d[0]; this.y = d[1]; this.z = d[2];
      }
      this.dn();
      this.msTimer++;
      const period = Math.max(50, Math.round(this.params.solarPeriod ?? 335));
      if (this.msTimer === period && this.strat.includes("Solarswap")) {
        const d = T8_DEFAULTS[m0]; this.x = d[0]; this.y = d[1]; this.z = d[2];
        this.msTimer = 0;
      }
      const vc3 = this.variables[2].value * (1 + 0.05 * this.milestones[1]);
      const vc4 = this.variables[3].value * (1 + 0.05 * this.milestones[2]);
      const vc5 = this.variables[4].value * (1 + 0.05 * this.milestones[3]);
      const dx2 = vc3 + l10(this.dx * this.dx), dy2 = vc4 + l10(this.dy * this.dy), dz2 = vc5 + l10(this.dz * this.dz);
      this.rho.add(l10(this.dt) + this.totMult + this.variables[0].value + this.variables[1].value + add(dx2, dy2, dz2) / 2 - 2);
    }

    onVariablePurchased(id) {
      if ((id === 0 || id === 2 || id === 4) && this.strat.includes("Coast") && this.variables[id].shouldBuy && this.variables[id].coastingCapReached()) {
        if (this.variables[id].level === this.variables[id].originalCap) this.variables[id].stopBuying();
        else this.variables[id].shouldFork = true;
      }
    }

    copy() {
      const s = new T8Sim({ ...this.cfg });
      s.copyBaseFrom(this);
      s.x = this.x; s.y = this.y; s.z = this.z;
      s.dx = this.dx; s.dy = this.dy; s.dz = this.dz;
      s.msTimer = this.msTimer;
      return s;
    }

    simulate() {
      while (!this.endSimulation()) {
        this.tick();
        this.updateSimStatus();
        if (this.lastPubRho < 220) this.updateMilestones();
        this.buyVariables();
        if (this.variables[0].shouldFork) this.doForkVariable(0);
        if (this.variables[2].shouldFork) this.doForkVariable(2);
        if (this.variables[4].shouldFork) this.doForkVariable(4);
      }
      this.trimBoughtVars();
      let extra = "";
      if (this.strat.includes("Coast")) {
        extra += this.variables[0].prepareExtraForCap(getLastLevel("c1", this.boughtVars));
        if (!this.strat.includes("noC3") && !this.strat.includes("noC35")) extra += this.variables[2].prepareExtraForCap(getLastLevel("c3", this.boughtVars));
        if (!this.strat.includes("noC5") && !this.strat.includes("noC35")) extra += this.variables[4].prepareExtraForCap(getLastLevel("c5", this.boughtVars));
      }
      return getBestResult(this.buildResult(extra), this.bestForkRes);
    }
  }

  function runT8Strat(cfg) {
    const strat = cfg.strat;
    const p = cfg.params || {};
    if (!strat.includes("Coast")) return new T8Sim(cfg).simulate();
    const baseStrat = strat === "T8PlayCoast" ? "T8PlayCoast" : strat.replace("Coast", "");
    const res1 = new T8Sim({ ...cfg, strat: baseStrat, recordBuys: false, needAllBuys: true }).simulate();
    const sim2 = new T8Sim({ ...cfg });
    sim2.variables[0].setOriginalCap(Math.max(1, getLastLevel("c1", res1.boughtVars) + (p.c1CapDelta ?? 0)));
    sim2.variables[0].configureCap(13);
    sim2.variables[2].setOriginalCap(Math.max(0, getLastLevel("c3", res1.boughtVars) + (p.c3CapDelta ?? 0)));
    sim2.variables[2].configureCap(4);
    sim2.variables[4].setOriginalCap(Math.max(0, getLastLevel("c5", res1.boughtVars) + (p.c5CapDelta ?? 0)));
    sim2.variables[4].configureCap(1);
    return sim2.simulate();
  }

  const t8Module = {
    id: "T8",
    name: "T8 — Chaos Theory",
    isMainTheory: true,
    tauFactor: 1,
    defaultStartTau: 0,
    defaultTargetTau: 500,
    benchmarkLabel: "Single / Chain",
    rhoToTau: (r) => r,
    tauToRho: (t) => t,
    createInitialState: (startTau = 0) => ({ tau: startTau, elapsedSec: 0, pubCount: 0 }),
    getDefaultParams: () => ({
      stratMode: "auto", solarPeriod: 335, c1Base: 5.0, c3Ratio: 2.5, c5Ratio: 2.5, c1CapDelta: 0, c3CapDelta: 0, c5CapDelta: 0,
    }),
    getParamSpace: () => [
      { key: "stratMode", type: "choice", choices: ["auto", "T8PlaySolarswapCoast", "T8PlayCoast", "T8noC3dCoast", "T8noC35dCoast", "T8noC5dCoast"] },
      { key: "solarPeriod", type: "int", min: 245, max: 440, step: 15 },
      { key: "c1Base", type: "float", min: 2.5, max: 9.0, step: 0.5 },
      { key: "c3Ratio", type: "float", min: 1.25, max: 5.0, step: 0.25 },
      { key: "c5Ratio", type: "float", min: 1.25, max: 5.5, step: 0.25 },
      { key: "c1CapDelta", type: "int", min: -3, max: 3, step: 1 },
      { key: "c3CapDelta", type: "int", min: -2, max: 2, step: 1 },
      { key: "c5CapDelta", type: "int", min: -1, max: 1, step: 1 },
    ],
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, stratMode: "T8PlaySolarswapCoast", solarPeriod: 305 },
        { ...b, stratMode: "T8PlaySolarswapCoast", solarPeriod: 365 },
        { ...b, stratMode: "T8PlaySolarswapCoast", c1Base: 4.0, c3Ratio: 2.0, c5Ratio: 2.0 },
        { ...b, stratMode: "T8PlayCoast" },
      ];
    },
    getEffectiveParamsKey: (p) => JSON.stringify([p.stratMode, p.solarPeriod, p.c1Base, p.c3Ratio, p.c5Ratio, p.c1CapDelta, p.c3CapDelta, p.c5CapDelta]),
    formatParamsSummary: (p) => `mode:${p.stratMode} solar:${p.solarPeriod} c1:${p.c1Base} c3/5:${p.c3Ratio}/${p.c5Ratio}`,
    simulateOnePub(state, params, options) {
      const rho = state.tau;
      const mode = params.stratMode || "auto";
      let candidates;
      if (mode !== "auto") candidates = [mode];
      else if (rho < 40) candidates = ["T8noC3dCoast"];
      else if (rho < 52) candidates = ["T8PlaySolarswapCoast", "T8PlayCoast"];
      else if (rho < 72) candidates = ["T8noC3dCoast"];
      else if (rho < 155) candidates = ["T8noC35dCoast"];
      else candidates = ["T8PlaySolarswapCoast"];
      let best = null;
      for (const strat of candidates) {
        const res = runT8Strat({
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


  return t8Module;
}
