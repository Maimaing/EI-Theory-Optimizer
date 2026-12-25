// T2 theory simulation & strategy search module.
export function createT2Module(core) {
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

  // ---------- T2 (Differential Calculus) ----------
  class T2Sim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "T2", tauFactor: 1, r9Affected: true, multExponent: 0.198, multFactor: -l10(100), pubUnlockRho: 15 });
      this.q1 = -Infinity; this.q2 = 0; this.q3 = 0; this.q4 = 0;
      this.r1 = 0; this.r2 = 0; this.r3 = 0; this.r4 = 0;
      this.targetRho = -1;
      this.stop1 = this.params.stop1 ?? 3700;
      this.stop2 = this.params.stop2 ?? 2650;
      this.stop3 = this.params.stop3 ?? 1700;
      this.stop4 = this.params.stop4 ?? 750;
      this.timeToPub = Infinity;
      this.milestoneUnlockSteps = 25;
      this.milestonesMax = [2, 2, 3, 3];
      this.variables = [
        new Variable({ currency: this.rho, name: "q1", cost: new FirstFreeCost(new ExponentialCost(10, 2)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "q2", cost: new ExponentialCost(5000, 2), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "q3", cost: new ExponentialCost(3e25, 3), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "q4", cost: new ExponentialCost(8e50, 4), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "r1", cost: new ExponentialCost(2e6, 2), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "r2", cost: new ExponentialCost(3e9, 2), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "r3", cost: new ExponentialCost(4e25, 3), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "r4", cost: new ExponentialCost(5e50, 4), valueScaling: new StepwisePowerSumValue() }),
      ];
      this.doSimEndConditions = () => this.targetRho === -1;
      this.buyingConditions = this.getBuyingConditions();
      this.variableAvailability = [
        () => true, () => true, () => this.milestones[0] > 0, () => this.milestones[0] > 1,
        () => true, () => true, () => this.milestones[1] > 0, () => this.milestones[1] > 1,
      ];
      this.updateMilestones();
    }

    getMilestonePriority() {
      if (this.strat === "T2MS" || this.strat === "T2ROIMS") {
        const cyc = Math.max(20, this.params.msCycle ?? 100);
        const sp = Math.max(2, Math.min(cyc * 0.45, this.params.msSplit ?? 10));
        const half = cyc / 2;
        const tm = this.t % cyc;
        if (tm < sp) return [2, 3, 0, 1];
        if (tm < half) return [0, 1, 2, 3];
        if (tm < half + sp) return [2, 3, 0, 1];
        return [1, 0, 2, 3];
      }
      if (this.strat === "T2QS") {
        let coastMulti = Infinity;
        if (this.lastPubRho > 0) coastMulti = 10;
        if (this.lastPubRho > 75) coastMulti = 200;
        if (this.lastPubRho > 150) coastMulti = 600;
        if (this.lastPubRho > 200) coastMulti = 100;
        if (this.lastPubRho > 225) coastMulti = 25;
        return this.curMult < coastMulti ? [0, 1, 2, 3] : [2, 3, 0, 1];
      }
      return [0, 1, 2, 3];
    }

    getBuyingConditions() {
      const allTrue = new Array(8).fill(() => true);
      if (this.strat === "T2MC") {
        return [
          () => this.curMult < 4650, () => this.curMult < 2900, () => this.curMult < 2250, () => this.curMult < 1150,
          () => this.curMult < 4650, () => this.curMult < 2900, () => this.curMult < 2250, () => this.curMult < 1150,
        ];
      }
      if (this.strat === "T2MCAlt2") {
        return [
          () => this.curMult < 3500, () => this.curMult < 2700, () => this.curMult < 2050, () => this.curMult < 550,
          () => this.curMult < 3500, () => this.curMult < 2700, () => this.curMult < 2050, () => this.curMult < 550,
        ];
      }
      if (this.strat === "T2MCAlt3") {
        return [
          () => this.curMult < this.stop1, () => this.curMult < this.stop2, () => this.curMult < this.stop3, () => this.curMult < this.stop4,
          () => this.curMult < this.stop1, () => this.curMult < this.stop2, () => this.curMult < this.stop3, () => this.curMult < this.stop4,
        ];
      }
      return allTrue;
    }

    tick() {
      const logdt = l10(this.dt);
      this.q1 = add(this.q1, this.variables[0].value + this.q2 + logdt);
      this.q2 = add(this.q2, this.variables[1].value + this.q3 + logdt);
      this.q3 = this.milestones[0] > 0 ? add(this.q3, this.variables[2].value + this.q4 + logdt) : this.q3;
      this.q4 = this.milestones[0] > 1 ? add(this.q4, this.variables[3].value + logdt) : this.q4;
      this.r1 = add(this.r1, this.variables[4].value + this.r2 + logdt);
      this.r2 = add(this.r2, this.variables[5].value + this.r3 + logdt);
      this.r3 = this.milestones[1] > 0 ? add(this.r3, this.variables[6].value + this.r4 + logdt) : this.r3;
      this.r4 = this.milestones[1] > 1 ? add(this.r4, this.variables[7].value + logdt) : this.r4;
      const rhodot = this.q1 * (1 + 0.05 * this.milestones[2]) + this.r1 * (1 + 0.05 * this.milestones[3]) + this.totMult + logdt;
      this.rho.add(rhodot);
    }

    buyVariables() {
      if ((this.strat === "T2ROI" || this.strat === "T2ROIMS") && this.timeToPub !== Infinity) {
        if (this.t < this.timeToPub) this.buyVariablesROI();
      } else {
        super.buyVariables();
      }
    }

    buyVariablesROI() {
      let anyAvailable = false;
      for (let i = 0; i < 8; i++) {
        if (this.variableAvailability[i]() && this.variables[i].cost <= this.rho.value) { anyAvailable = true; break; }
      }
      if (!anyAvailable) return;

      const buyVariable = (index) => {
        const variable = this.variables[index];
        const currency = variable.currency ?? this.rho;
        if (currency.value > variable.cost) {
          this.recordPurchase(variable);
          currency.subtract(variable.cost);
          variable.buy();
          this.onVariablePurchased(index);
          return true;
        }
        return false;
      };

      const t0 = l10(this.t), t1 = l10(this.timeToPub);
      const integrate = (f, a, b, precision = 1e-1, maxDepth = 1) => {
        const swapSigns = a > b;
        if (swapSigns) { const tmp = a; a = b; b = tmp; }
        const simp = (x0, x1, f0, fm, f1) => muls(add(f0, l10(4) + fm, f1) - l10(6), adds(x1, mulm1(x0)));
        const recurse = (ra, rb, fa, fm, fb, whole, prec, depth) => {
          const m = add2(ra, rb) - l10(2);
          const lm = add2(ra, m) - l10(2);
          const rm = add2(m, rb) - l10(2);
          const flm = f(lm), frm = f(rm);
          const left = simp(ra, m, fa, flm, fm);
          const right = simp(m, rb, fm, frm, fb);
          const delta = adds(adds(left, right), mulm1(whole));
          if (depth <= 0 || delta.value <= l10(15 * prec)) return adds(adds(left, right, delta.value - l10(15)));
          return adds(recurse(ra, m, fa, flm, fm, left, prec / 2, depth - 1), recurse(m, rb, fm, frm, fb, right, prec / 2, depth - 1));
        };
        const m = add2(a, b) - l10(2);
        const fa = f(a), fb = f(b), fm = f(m);
        let result = recurse(a, b, fa, fm, fb, simp(a, b, fa, fm, fb), precision, maxDepth);
        if (swapSigns) result = mulm1(result);
        return result;
      };

      const ft2 = (tt, dq1, dq2, q1, q2) => add2(dq1 + add2(dq2 + tt * 2 - l10(2), q2 + tt), q1);
      const ft3 = (tt, dq1, dq2, dq3, q1, q2, q3) => add2(dq1 + add2(dq2 + add2(dq3 + tt * 3 - l10(6), q3 + tt * 2 - l10(2)), q2 + tt), q1 + tt);
      const ft4 = (tt, dq1, dq2, dq3, dq4, q1, q2, q3, q4) => add2(dq1 + add2(dq2 + add2(dq3 + add2(dq4 + tt * 4 - l10(24), q4 + tt * 3 - l10(6)), q3 + tt * 2 - l10(2)), q2 + tt), q1 + tt);

      for (let i = 0; i < 8; i++) {
        if (this.variableAvailability[i]() && this.variables[i].level === 0) buyVariable(i);
      }

      let bought;
      do {
        bought = false;
        const varInc = new Array(8);
        for (let i = 0; i < 8; i++) {
          varInc[i] = this.variableAvailability[i]()
            ? subtract(this.variables[i].valueScaling.recomputeValue(this.variables[i].level + 1), this.variables[i].value)
            : -Infinity;
        }
        const q1exp = 1 + 0.05 * this.milestones[2];
        const r1exp = 1 + 0.05 * this.milestones[3];
        const rhoDotTF = (tt, exp, mc, d1, d2, d3, d4, v1, v2, v3, v4) => {
          let val = -Infinity;
          if (mc === 0) val = ft2(tt, d1, d2, v1, v2);
          else if (mc === 1) val = ft3(tt, d1, d2, d3, v1, v2, v3);
          else if (mc === 2) val = ft4(tt, d1, d2, d3, d4, v1, v2, v3, v4);
          return val * exp;
        };
        const calcRoi = (incIdx) => {
          const d = this.variables.map((v, idx) => idx === incIdx ? add2(varInc[idx], v.value) : v.value);
          const fn = (tt) => {
            const nQ = rhoDotTF(tt, q1exp, this.milestones[0], d[0], d[1], d[2], d[3], this.q1, this.q2, this.q3, this.q4);
            const nR = rhoDotTF(tt, r1exp, this.milestones[1], d[4], d[5], d[6], d[7], this.r1, this.r2, this.r3, this.r4);
            const oQ = rhoDotTF(tt, q1exp, this.milestones[0], this.variables[0].value, this.variables[1].value, this.variables[2].value, this.variables[3].value, this.q1, this.q2, this.q3, this.q4);
            const oR = rhoDotTF(tt, r1exp, this.milestones[1], this.variables[4].value, this.variables[5].value, this.variables[6].value, this.variables[7].value, this.r1, this.r2, this.r3, this.r4);
            return this.totMult + subtract(nQ + nR, oQ + oR);
          };
          const val = integrate(fn, t0, t1, 1e-1, 1);
          return val.isNegative ? -Infinity : val.value;
        };
        const roi = new Array(8);
        for (let i = 0; i < 8; i++) {
          if (!this.variableAvailability[i]() || !this.variables[i].shouldBuy) { roi[i] = -Infinity; continue; }
          const raw = calcRoi(i);
          const scaled = adds(muls(raw, -this.variables[i].cost), mulm1(0));
          roi[i] = scaled.isNegative ? -Infinity : scaled.value;
        }
        let bestIdx = -1, bestVal = -Infinity;
        for (let i = 7; i >= 0; i--) {
          if (roi[i] > bestVal) { bestVal = roi[i]; bestIdx = i; }
        }
        if (bestIdx !== -1 && bestVal !== -Infinity) bought = buyVariable(bestIdx);
      } while (bought);
    }

    simulate() {
      if (this.targetRho !== -1) this.pubConditions.push(() => this.maxRho >= this.targetRho);
      while (!this.endSimulation()) {
        this.tick();
        this.updateSimStatus();
        if (this.lastPubRho < 250) this.updateMilestones();
        this.buyVariables();
      }
      this.trimBoughtVars();
      const extra = this.strat === "T2MCAlt3" ? ` 4:${this.stop4} 3:${this.stop3} 2:${this.stop2} 1:${this.stop1}` : "";
      return this.buildResult(extra);
    }
  }

  function runT2Strat(cfg) {
    const strat = cfg.strat;
    const p = cfg.params || {};
    if (strat === "T2MCAlt2" || strat === "T2MCAlt3") {
      const mcRes = new T2Sim({ ...cfg, strat: "T2MC", recordBuys: false }).simulate();
      const sim = new T2Sim({ ...cfg });
      sim.targetRho = mcRes.pubRho ?? 0;
      return sim.simulate();
    }
    if (strat === "T2ROI" || strat === "T2ROIMS") {
      const res1 = new T2Sim({ ...cfg, recordBuys: false }).simulate();
      const sim = new T2Sim({ ...cfg });
      sim.timeToPub = res1.pubTime * (p.roiScale ?? 1.0);
      return sim.simulate();
    }
    return new T2Sim(cfg).simulate();
  }

  const t2Module = {
    id: "T2",
    name: "T2 — Differential Calculus",
    isMainTheory: true,
    tauFactor: 1,
    defaultStartTau: 0,
    defaultTargetTau: 500,
    benchmarkLabel: "Single / Chain",
    rhoToTau: (r) => r,
    tauToRho: (t) => t,
    createInitialState: (startTau = 0) => ({ tau: startTau, elapsedSec: 0, pubCount: 0 }),
    getDefaultParams: () => ({
      stratMode: "auto", roiScale: 1.0, stop1: 3700, stop2: 2650, stop3: 1700, stop4: 750, msCycle: 100, msSplit: 10,
    }),
    getParamSpace: () => [
      { key: "stratMode", type: "choice", choices: ["auto", "T2ROI", "T2ROIMS", "T2MCAlt3", "T2MC", "T2MS"] },
      { key: "roiScale", type: "float", min: 0.75, max: 1.25, step: 0.05 },
      { key: "stop1", type: "int", min: 2500, max: 5500, step: 150 },
      { key: "stop2", type: "int", min: 1800, max: 3500, step: 150 },
      { key: "stop3", type: "int", min: 1000, max: 2600, step: 150 },
      { key: "stop4", type: "int", min: 400, max: 1400, step: 100 },
      { key: "msCycle", type: "int", min: 60, max: 160, step: 10 },
      { key: "msSplit", type: "int", min: 5, max: 25, step: 2 },
    ],
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, stratMode: "T2ROI", roiScale: 0.95 },
        { ...b, stratMode: "T2ROI", roiScale: 1.05 },
        { ...b, stratMode: "T2MCAlt3", stop1: 4650, stop2: 2900, stop3: 2250, stop4: 1150 },
        { ...b, stratMode: "T2MCAlt3", stop1: 3500, stop2: 2700, stop3: 2050, stop4: 550 },
        { ...b, stratMode: "T2ROIMS", msCycle: 100, msSplit: 12 },
      ];
    },
    getEffectiveParamsKey: (p) => JSON.stringify([p.stratMode, p.roiScale, p.stop1, p.stop2, p.stop3, p.stop4, p.msCycle, p.msSplit]),
    formatParamsSummary: (p) => `mode:${p.stratMode} roi×:${p.roiScale} stop:${p.stop1}/${p.stop2}/${p.stop3}/${p.stop4} ms:${p.msCycle}/${p.msSplit}`,
    simulateOnePub(state, params, options) {
      const rho = state.tau;
      const mode = params.stratMode || "auto";
      let candidates;
      if (mode !== "auto") {
        candidates = [mode];
      } else if (rho < 25) {
        candidates = ["T2", "T2MS"];
      } else if (rho < 250) {
        candidates = ["T2ROIMS", "T2MS"];
      } else {
        candidates = ["T2ROI", "T2MCAlt3"];
      }
      let best = null;
      for (const strat of candidates) {
        const res = runT2Strat({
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


  return t2Module;
}
