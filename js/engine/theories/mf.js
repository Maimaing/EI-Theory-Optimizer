// MF theory simulation & strategy search module.
export function createMFModule(core) {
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
  // CT #9: MF (Magnetic Fields) — Reset + v1-v4 Coasting + Depth 0-5
  // =========================================================================
  const MF_MU0 = 4e-7 * Math.PI;
  const MF_Q0 = 1.602e-19;
  const MF_I0 = 1e-15;
  const MF_M0 = 1e-3;
  const MF_L10_Q0_M0_MU0 = l10((MF_Q0 / MF_M0) * MF_MU0);
  const MF_DEPTH_CONVERT = [-99999, 8, 15, 25, 35, 45];
  const MF_D_POWER = [3.09152, 3.00238, 2.91940];

  class MFSim extends TraditionalTheoryBase {
    constructor(cfg, resetBundle) {
      super({ ...cfg, theoryId: "MF", tauFactor: 1, multExponent: 0.17, multFactor: 0, pubUnlockRho: 8 });
      this.mfResetDepth = cfg.params?.resetDepth ?? 0;
      this.c = 0;
      this.x = 0;
      this.i = 0;
      this.vx = 0;
      this.vz = 0;
      this.vtot = 0;
      this.isCoast = this.strat.includes("Coast");
      this.lastC1 = Infinity;
      this.forkOnC1 = false;
      this.milestoneUnlocks = [20, 50, 175, 225, 275, 325, 425, 475, 525];
      this.milestonesMax = [1, 1, 2, 2, 2, 1];
      this.milestones = [0, 0, 0, 0, 0, 0];
      this.variables = [
        new Variable({ currency: this.rho, name: "c1", cost: new FirstFreeCost(new ExponentialCost(10, 2)), valueScaling: new StepwisePowerSumValue(2, 7) }),
        new Variable({ currency: this.rho, name: "c2", cost: new ExponentialCost(1e3, 50), valueScaling: new ExponentialValue(2) }),
        new Variable({ currency: this.rho, name: "a1", cost: new ExponentialCost(1e3, 25), valueScaling: new StepwisePowerSumValue(2, 5, 3) }),
        new Variable({ currency: this.rho, name: "a2", cost: new ExponentialCost(1e4, 100), valueScaling: new ExponentialValue(1.25) }),
        new Variable({ currency: this.rho, name: "δ", cost: new ExponentialCost(1e50, 300), valueScaling: new ExponentialValue(1.1) }),
        new Variable({ currency: this.rho, name: "v1", cost: new ExponentialCost(80, 80), valueScaling: new StepwisePowerSumValue(2, 10, 1) }),
        new Variable({ currency: this.rho, name: "v2", cost: new ExponentialCost(1e4, 10 ** 4.5), valueScaling: new ExponentialValue(1.3) }),
        new Variable({ currency: this.rho, name: "v3", cost: new ExponentialCost(1e50, 70), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ currency: this.rho, name: "v4", cost: new ExponentialCost(1e52, 1e6), valueScaling: new ExponentialValue(1.5) }),
      ];
      this.normalVariables = [this.variables[0], this.variables[1], this.variables[2], this.variables[3], this.variables[4]];
      this.resets = 0;
      this.resetBundle = resetBundle;
      this.stopReset = false;
      this.goalBundle = [0, 0, 0, 0];
      this.goalBundleCost = 0;
      this.ts = 0;
      this.bestRes = null;
      this.precomp_vexp = -1;
      this.precomp_xexp = -1;
      this.precomp_omegaexp = -1;
      this.precomp_a1exp = -1;
      this.precomp_vterm = -1;
      this.precomp_va1 = -1;
      this.precomp_va2 = 10 ** this.variables[3].value;

      if (this.strat.includes("PT")) {
        const pubSeek = (Math.round(this.lastPubRho * 20) / 20).toFixed(4);
        const table = this.strat.includes("MFRCPT") ? DECODED_TABLES.MF_PASSIVE : DECODED_TABLES.MF_ACTIVE;
        if (table && pubSeek in table) {
          const nextRho = parseFloat(table[pubSeek]) + (this.params.ptOffset || 0);
          if (nextRho > this.lastPubRho + 0.1) {
            this.doSimEndConditions = () => false;
            this.pubConditions.push(() => this.maxRho >= nextRho);
          }
        }
      }

      this.buyingConditions = this.getBuyingConditions();
      this.variableAvailability = [
        () => true, () => true, () => true, () => true,
        () => this.milestones[1] > 0,
        () => true, () => true,
        () => this.milestones[0] > 0,
        () => this.milestones[0] > 0,
      ];
      this.updateMilestonesNoMS();
      this.precomputeExps();
      this.updateC();
      this.resetParticle();
    }

    getMilestonePriority() { return [0, 1, 2, 3, 4, 5]; }
    omegaexp() { return 4.1 + 0.15 * this.milestones[2]; }
    xexp() { return 3.2 + 0.1 * this.milestones[3]; }
    vexp() { return 1.3 + 0.31 * this.milestones[4]; }
    a1exp() { return 1 + 0.01 * this.milestones[5]; }
    compute_vterm() { this.precomp_vterm = this.milestones[0] ? l10(this.vtot) * this.precomp_vexp : 0; }
    compute_va1() { this.precomp_va1 = 10 ** (this.variables[2].value * this.precomp_a1exp); }

    precomputeExps() {
      this.precomp_a1exp = this.a1exp();
      this.precomp_vexp = this.vexp();
      this.precomp_xexp = this.xexp();
      this.precomp_omegaexp = this.omegaexp();
      this.compute_vterm();
      this.compute_va1();
    }

    updateC() {
      const xterm = l10(4e13) * this.precomp_xexp;
      const omegaterm = (l10(MF_M0 / (MF_Q0 * MF_MU0 * MF_I0)) - l10(900)) * this.precomp_omegaexp;
      const vterm = this.milestones[0] ? l10(3e19) * 1.3 + l10(1e5) * (this.precomp_vexp - 1.3) : 0;
      this.c = xterm + omegaterm + vterm + l10(8.67e23);
    }

    updateMilestonesNoMS() {
      const prevSum = this.prevMilestoneSum;
      this.updateMilestones();
      if (this.prevMilestoneSum !== prevSum) {
        this.precomputeExps();
        this.updateC();
        return true;
      }
      return false;
    }

    getBuyingConditions() {
      const v = this.variables;
      const c1Ratio = this.params.c1Ratio ?? 9.9;
      const rcC1Div = this.params.rcC1Div ?? 2.0;
      const rcA1Div = this.params.rcA1Div ?? 10.0;
      const T = () => true;

      const idleC1 = () => v[0].level < this.lastC1;
      const rcC1 = () => v[0].level < this.lastC1 && (v[0].cost < (this.goalBundleCost - l10(rcC1Div)) || this.stopReset);
      const rcA1 = () => (v[2].cost < (this.goalBundleCost - l10(rcA1Div)) || this.stopReset);

      const act1C1 = () => (v[0].level < this.lastC1) && (v[0].cost + l10(c1Ratio) <= Math.min(v[1].cost, v[3].cost, v[4].cost));
      const act1A1 = () => this.i / (MF_I0 * 10 ** v[3].value) < 0.5 || v[2].cost + 1 < this.maxRho;
      const act1D = () => v[4].cost < Math.min(v[1].cost, v[3].cost);

      const act2C1 = () => (v[0].level < this.lastC1) && (v[0].cost + l10(8 + (v[0].level % 7)) <= Math.min(v[1].cost + l10(2), v[3].cost, this.milestones[1] > 0 ? (v[4].cost + l10(MF_D_POWER[this.milestones[2]])) : Infinity));
      const act2A1 = () => l10(this.i) + l10(1.2) < v[3].value - 15 || (v[2].cost + l10(20) < this.maxRho && l10(this.i) + l10(1.012) < v[3].value - 15);
      const act2D = () => v[4].cost + l10(MF_D_POWER[this.milestones[2]]) < Math.min(v[1].cost + l10(2), v[3].cost);
      const act3D = () => v[4].cost < Math.min(v[3].cost + l10(0.6), v[1].cost + l10(0.75));

      const act1RCC1 = () => (v[0].cost < (this.goalBundleCost - l10(rcC1Div)) || this.stopReset) && act1C1();
      const act2RCC1 = () => (v[0].cost < (this.goalBundleCost - l10(4 / 3)) || this.stopReset) && act2C1();
      const act3RCC1 = () => (v[0].cost < (this.goalBundleCost - l10(5)) || this.stopReset) && act1C1();
      const act1RCA1 = () => (v[2].cost < (this.goalBundleCost - l10(rcA1Div)) || this.stopReset) && act1A1();
      const act2RCA1 = () => (v[2].cost < (this.goalBundleCost - l10(rcA1Div)) || this.stopReset) && act2A1();

      const s = this.strat;
      if (s === "MF" || s === "MFCoast") return [idleC1, T, T, T, T, T, T, T, T];
      if (s === "MFRC" || s === "MFRCCoast" || s === "MFRCPTCoast") return [rcC1, T, rcA1, T, T, T, T, T, T];
      if (s === "MFd" || s === "MFdCoast" || s === "MFdPTCoast") return [act1C1, T, act1A1, T, act1D, T, T, T, T];
      if (s === "MFd2" || s === "MFd2Coast" || s === "MFd2PTCoast") return [act2C1, T, act2A1, T, act2D, T, T, T, T];
      if (s === "MFd3" || s === "MFd3Coast" || s === "MFd3PTCoast") return [act1C1, T, act2A1, T, act3D, T, T, T, T];
      if (s === "MFdRCCoast" || s === "MFdRCPTCoast") return [act1RCC1, T, act1RCA1, T, act1D, T, T, T, T];
      if (s === "MFd2RCCoast" || s === "MFd2RCPTCoast") return [act2RCC1, T, act2RCA1, T, act2D, T, T, T, T];
      if (s === "MFd3RCCoast" || s === "MFd3RCPTCoast") return [act3RCC1, T, act2RCA1, T, act3D, T, T, T, T];
      if (s === "MFVariantd1d1d2Coast" || s === "MFVariantd1d1d2PTCoast") return [act1C1, T, act1A1, T, act2D, T, T, T, T];
      if (s === "MFVariantd1d2d1Coast" || s === "MFVariantd1d2d1PTCoast") return [act1C1, T, act2A1, T, act1D, T, T, T, T];
      if (s === "MFVariantd1d2d2Coast" || s === "MFVariantd1d2d2PTCoast") return [act1C1, T, act2A1, T, act2D, T, T, T, T];
      if (s === "MFVariantd2d2d3Coast" || s === "MFVariantd2d2d3PTCoast") return [act2C1, T, act2A1, T, act3D, T, T, T, T];
      return [T, T, T, T, T, T, T, T, T];
    }

    resetParticle() {
      this.x = 0;
      this.vx = 10 ** (this.variables[5].value + this.variables[6].value - 20);
      this.vz = 10 ** (this.variables[7].value + this.variables[8].value - 18);
      this.vtot = Math.sqrt(this.vx * this.vx + this.vz * this.vz);
      this.compute_vterm();
      this.resets++;
      if (this.resets > 1 && this.recordBuys) {
        this.boughtVars.push({
          type: "reset",
          variable: `Reset at V=${this.variables[5].level},${this.variables[6].level},${this.variables[7].level},${this.variables[8].level}`,
          level: this.resets - 1,
          cost: this.maxRho,
          timeStamp: this.t,
          symbol: "rho",
        });
      }
      this.goalBundle = this.getGoalBundle();
      this.goalBundleCost = this.calcBundleCost(this.goalBundle);
      this.ts = 0;
    }

    calcBundleCost(bundle) {
      let cost = 0;
      for (let i = 0; i < 4; i++) {
        if (bundle[i] === 0) continue;
        cost = add2(cost, this.variables[5 + i].getCostForLevels(this.variables[5 + i].level, this.variables[5 + i].level + bundle[i]));
      }
      return cost;
    }

    getGoalBundle(bundle = this.resetBundle) {
      const gb = [bundle[0], bundle[1], bundle[2], bundle[3]];
      if (this.maxRho <= 65) { gb[2] = 0; gb[3] = 0; }
      let bc = this.calcBundleCost(gb);
      while (this.variables[6].getCostForLevel(this.variables[6].level + gb[1]) < bc + 0.01) gb[1]++;
      bc = this.calcBundleCost(gb);
      while (this.variables[8].getCostForLevel(this.variables[8].level + gb[3]) < bc + 0.01) gb[3]++;
      bc = this.calcBundleCost(gb);
      while (this.variables[5].getCostForLevel(this.variables[5].level + gb[0]) < bc + 0.01) gb[0]++;
      bc = this.calcBundleCost(gb);
      while (this.variables[7].getCostForLevel(this.variables[7].level + gb[2]) < bc + 0.01) gb[2]++;
      return gb;
    }

    copy() {
      const c = new MFSim({
        strat: this.strat,
        params: this.params,
        startTau: this.startTau,
        targetTau: this.rhoCap * this.tauFactor,
        dt: this.dt,
        ddt: this.ddt,
        maxPubTimeSec: this.maxPubTimeSec,
        recordBuys: this.recordBuys,
        boughtVarsDelta: this.boughtVarsDelta,
      }, this.resetBundle);
      c.copyBaseFrom(this);
      c.normalVariables = [c.variables[0], c.variables[1], c.variables[2], c.variables[3], c.variables[4]];
      c.mfResetDepth = this.mfResetDepth;
      c.c = this.c;
      c.x = this.x;
      c.i = this.i;
      c.vx = this.vx;
      c.vz = this.vz;
      c.vtot = this.vtot;
      c.resets = this.resets;
      c.lastC1 = this.lastC1;
      c.forkOnC1 = false;
      c.stopReset = this.stopReset;
      c.goalBundle = this.goalBundle.slice();
      c.goalBundleCost = this.goalBundleCost;
      c.ts = this.ts;
      c.precomp_va2 = this.precomp_va2;
      c.precomputeExps();
      c.bestRes = null;
      return c;
    }

    onVariablePurchased(id) {
      if (id === 2) this.compute_va1();
      if (id === 3) this.precomp_va2 = 10 ** this.variables[3].value;
      if (this.mfResetDepth === 0 && this.isCoast && id === 0 && this.lastC1 === Infinity && (this.maxRho > this.lastPubRho + 6)) {
        this.forkOnC1 = true;
      }
    }

    tick() {
      const icap = this.precomp_va2 * MF_I0;
      if (this.i < icap) {
        let scale = 1 - Math.E ** (-this.dt * this.precomp_va1 / (400 * this.precomp_va2));
        if (scale < 1e-13) scale = this.dt * this.precomp_va1 / (400 * this.precomp_va2);
        this.i = Math.min(this.i + scale * (icap - this.i), icap);
      }
      this.ts += this.dt;
      this.x += this.dt * this.vx;
      const xterm = l10(this.x) * this.precomp_xexp;
      const omegaterm = (MF_L10_Q0_M0_MU0 + l10(this.i) + this.variables[4].value) * this.precomp_omegaexp;
      const rhodot = this.totMult + this.c + this.variables[0].value + this.variables[1].value + xterm + omegaterm + this.precomp_vterm;
      this.rho.add(rhodot + l10(this.dt));
    }

    buyNormalVariables() {
      for (let i = 4; i >= 0; i--) {
        const v = this.normalVariables[i];
        while (this.rho.value > v.cost && this.buyingConditions[i]() && this.variableAvailability[i]()) {
          this.recordPurchase(v);
          this.rho.subtract(v.cost);
          v.buy();
          this.onVariablePurchased(i);
        }
      }
    }

    buyVVariables() {
      for (let i = 8; i >= 5; i--) {
        const v = this.variables[i];
        while (this.rho.value > v.cost && this.variableAvailability[i]()) {
          this.recordPurchase(v);
          this.rho.subtract(v.cost);
          v.buy();
        }
      }
    }

    getVariableWeights() {
      const v = this.variables;
      const c1New = v[0].valueScaling.computeNewValue(v[0].value, v[0].level + 1);
      const c1Instant = 10 ** (c1New - v[0].value);
      const c2Instant = 2;
      const a2Instant = 1.25 * this.precomp_omegaexp;
      const deltaInstant = 1.1 ** this.precomp_omegaexp;
      const weightC1 = l10(Math.max(1 - 1 / c2Instant, 1 - 1 / a2Instant, 1 - 1 / deltaInstant) / (1 - 1 / c1Instant));
      const weightDelta = l10(Math.max(1 - 1 / c2Instant, 1 - 1 / a2Instant) / (1 - 1 / deltaInstant));
      return [
        v[0].level < this.lastC1 ? weightC1 : Infinity,
        0,
        (l10(this.i) + l10(1.2) < v[3].value - 15 || (v[2].cost + l10(20) < this.maxRho && l10(this.i) + l10(1.012) < v[3].value - 15)) ? 0 : Infinity,
        0,
        weightDelta,
        Infinity, Infinity, Infinity, Infinity,
      ];
    }

    buyVariablesWeight() {
      while (true) {
        const weights = this.getVariableWeights();
        let minCost = Number.MAX_VALUE;
        let minIdx = -1;
        for (let i = 8; i >= 0; i--) {
          const w = this.variables[i].cost + weights[i];
          if (w < minCost && this.variableAvailability[i]()) {
            minCost = w;
            minIdx = i;
          }
        }
        if (minIdx !== -1 && this.variables[minIdx].cost < this.rho.value) {
          this.recordPurchase(this.variables[minIdx]);
          this.rho.subtract(this.variables[minIdx].cost);
          this.variables[minIdx].buy();
          this.onVariablePurchased(minIdx);
        } else break;
      }
    }

    buyVariables() {
      if (!this.strat.includes("Perfect")) this.buyNormalVariables();
      else this.buyVariablesWeight();
    }

    doForkC1() {
      const fork = this.copy();
      fork.lastC1 = this.variables[0].level;
      fork.forkOnC1 = false;
      const res = fork.simulate();
      this.bestRes = getBestResult(this.bestRes, res);
      this.forkOnC1 = false;
    }

    testFinalReset() {
      const fork = this.copy();
      fork.stopReset = true;
      const res = fork.simulate();
      this.bestRes = getBestResult(this.bestRes, res);
    }

    checkForReset() {
      const depth = MF_DEPTH_CONVERT[this.mfResetDepth] ?? -99999;
      const finalMargin = this.params.finalResetMargin ?? 10;
      this.buyVVariables();
      this.resetParticle();
      if (this.maxRho >= this.lastPubRho - finalMargin) {
        this.testFinalReset();
      }
      if (depth > 0 && this.lastPubRho - this.maxRho <= depth) {
        let fork = this.copy();
        fork.goalBundle = fork.getGoalBundle([fork.goalBundle[0] + 1, fork.goalBundle[1], fork.goalBundle[2], fork.goalBundle[3]]);
        fork.goalBundleCost = fork.calcBundleCost(fork.goalBundle);
        this.bestRes = getBestResult(this.bestRes, fork.simulate());

        fork = this.copy();
        fork.goalBundle = fork.getGoalBundle([fork.goalBundle[0], fork.goalBundle[1] + 1, fork.goalBundle[2], fork.goalBundle[3]]);
        fork.goalBundleCost = fork.calcBundleCost(fork.goalBundle);
        this.bestRes = getBestResult(this.bestRes, fork.simulate());
      }
    }

    simulate() {
      while (!this.endSimulation()) {
        if (this.t > this.maxPubTimeSec) return this.buildPruned();
        this.tick();
        this.updateSimStatus();
        this.updateMilestonesNoMS();
        this.buyVariables();
        if (!this.stopReset && this.rho.value >= this.goalBundleCost + 0.0001) {
          this.checkForReset();
        }
        if (this.forkOnC1) {
          this.doForkC1();
        }
      }
      this.trimBoughtVars();
      let extra = ` Depth:${this.mfResetDepth}`;
      if (this.lastC1 !== Infinity) extra += ` c1:${this.lastC1}`;
      const res = this.buildResult(extra);
      return getBestResult(res, this.bestRes);
    }
  }

  function runMfStrat(simConfig) {
    const rho = simConfig.startTau;
    const depth = simConfig.params?.resetDepth ?? 0;
    const isExt = simConfig.params?.resetBundleMode === "ext";
    const bundles = isExt
      ? [[0, 1, 0, 0], [0, 1, 0, 1], [0, 2, 0, 0], [1, 1, 0, 0], [0, 1, 1, 0]]
      : [[0, 1, 0, 0], [0, 1, 0, 1], [0, 2, 0, 0]];
    const isCoast = simConfig.strat.includes("Coast");
    let best = null;
    for (const rb of bundles) {
      if (rho <= 100 && rb[3] > 0) continue;
      const sim = new MFSim(simConfig, rb);
      if (isCoast && depth > 0) {
        const tempCfg = { ...simConfig, params: { ...simConfig.params, resetDepth: 0 }, recordBuys: false };
        const tempSim = new MFSim(tempCfg, rb);
        const tempRes = tempSim.simulate();
        if (tempRes && tempRes.stratLabel && tempRes.stratLabel.includes("c1:")) {
          const parsed = parseInt(tempRes.stratLabel.split("c1:")[1].split(" ")[0], 10);
          if (Number.isFinite(parsed)) sim.lastC1 = parsed;
        }
      }
      const r = sim.simulate();
      best = getBestResult(best, r);
    }
    return best;
  }

  const mfModule = {
    id: "MF",
    name: "MF — Magnetic Fields",
    tauFactor: 1,
    defaultStartTau: 0,
    defaultTargetTau: 600,
    benchmarkLabel: "186d18h27m (d0) / 181d07h58m (d5)",
    rhoToTau: (r) => r,
    tauToRho: (t) => t,
    getDefaultParams() {
      return { resetDepth: 0, resetBundleMode: "std", rcActive: false, rcC1Div: 2.0, rcA1Div: 10.0, finalResetMargin: 10, c1Ratio: 9.9, ptOffset: 0.0 };
    },
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, rcActive: true },
        { ...b, resetBundleMode: "ext" },
        { ...b, rcActive: true, rcC1Div: 3.0, rcA1Div: 10.0 },
        { ...b, rcActive: true, finalResetMargin: 15 },
        { ...b, c1Ratio: 8.5, ptOffset: -0.08 },
        { ...b, c1Ratio: 11.5, ptOffset: 0.08 },
        { ...b, rcActive: true, resetBundleMode: "ext", finalResetMargin: 15 },
      ];
    },
    getParamSpace() {
      return [
        { key: "resetBundleMode", type: "choice", choices: ["std", "ext"] },
        { key: "rcActive", type: "choice", choices: [false, true] },
        { key: "rcC1Div", type: "choice", choices: [1.5, 2.0, 3.0, 5.0] },
        { key: "rcA1Div", type: "choice", choices: [5.0, 10.0, 20.0] },
        { key: "finalResetMargin", type: "choice", choices: [10, 15, 20] },
        { key: "c1Ratio", type: "choice", choices: [8.5, 9.9, 11.5] },
        { key: "ptOffset", type: "choice", choices: [-0.15, -0.08, 0.0, 0.08, 0.15] },
      ];
    },
    getEffectiveParamsKey(p) {
      return `d${p.resetDepth}|${p.resetBundleMode}|rc${p.rcActive ? 1 : 0}|c1d${p.rcC1Div}|a1d${p.rcA1Div}|fm${p.finalResetMargin}|c1r${p.c1Ratio}|pt${p.ptOffset}`;
    },
    formatParamsSummary(p) {
      return `depth=${p.resetDepth}, bundle=${p.resetBundleMode}, activeRC=${p.rcActive ? "ON" : "OFF"}, c1Div=${p.rcC1Div}, margin=${p.finalResetMargin}, c1R=${p.c1Ratio}, PTΔ=${p.ptOffset}`;
    },
    createInitialState(startTau) { return { tau: startTau, elapsedSec: 0, pubCount: 0 }; },
    simulateOnePub(state, params, simConfig) {
      const rho = state.tau;
      const strats = rho <= 599
        ? ["MF", "MFRCPTCoast", "MFdPTCoast", "MFd2PTCoast", "MFd3PTCoast", "MFVariantd1d1d2PTCoast", "MFVariantd1d2d1PTCoast", "MFVariantd1d2d2PTCoast", "MFVariantd2d2d3PTCoast", "MFPerfectCoast"]
        : ["MF", "MFRCCoast", "MFdCoast", "MFd2Coast", "MFd3Coast", "MFVariantd1d1d2Coast", "MFVariantd1d2d1Coast", "MFVariantd1d2d2Coast", "MFVariantd2d2d3Coast", "MFPerfectCoast"];
      if (params.rcActive) {
        if (rho <= 599) strats.push("MFdRCPTCoast", "MFd2RCPTCoast", "MFd3RCPTCoast");
        else strats.push("MFdRCCoast", "MFd2RCCoast", "MFd3RCCoast");
      }
      let best = null;
      for (const st of strats) {
        const r = runMfStrat({ ...simConfig, startTau: state.tau, params, strat: st });
        best = getBestResult(best, r);
      }
      best.nextState = { tau: best.endTau, elapsedSec: state.elapsedSec + best.pubTime, pubCount: state.pubCount + 1 };
      return best;
    },
  };


  // =========================================================================
  // Main Theories T1, T2, T4, T5, T7 (sim-3.0 exact port + auto-optimization)
  // =========================================================================


  return mfModule;
}
