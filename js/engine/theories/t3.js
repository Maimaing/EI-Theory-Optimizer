// T3 theory simulation & strategy search module.
export function createT3Module(core) {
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

  // ---------- T3 (Linear Algebra — 3 Currencies + T3pacov1 MPC) ----------
  const T3_AVG_STEP_GAIN = Math.log10(2) / 10;
  const T3_MOD10_SHIFT = Array.from({ length: 10 }, (_, r) => Math.log10(Math.log10((11 + r) / (10 + r)) / T3_AVG_STEP_GAIN));
  const T3_K_B2_P2 = 0.0754493116, T3_K_C22_P2 = -0.0189039662, T3_K_C32_P2 = 0.1001084254;
  const T3_K_B3_P1 = 0.1244718704, T3_K_B2_P1 = 0.0183946209, T3_K_C22_P1 = 0.0534078857;
  const T3_G_C12_P1 = -0.0437026097, T3_G_B2_P1 = 0.1451854248, T3_G_C22_P1 = 0.0610409377;
  const T3_G_B3_P1 = 0.0481090566, T3_G_C33_P1 = -0.1258175743, T3_K_C12_P1 = -0.0681;
  const T3_S_MOD10_B2_P2 = 0.6, T3_S_MOD10_B2_P2_SLOPE = 0.0447;
  const T3_A_C12_REM = -0.0283, T3_A_C23_REM = -0.0034, T3_Q_B3_P1 = 0.04;
  const T3_MF_MENU = [
    {},
    { dC22P1Off: -0.18 },
    { dB2P1Off: 0.09 },
    { dB2P1Off: 0.09, dB3P1Off: -0.1 },
    { dB2P2Off: -0.1 },
    { dB2P1Off: -0.09 },
    { dC33P1Off: 0.25 },
  ];

  function evalT3HyperRhoParams(lastPubRho, p = {}) {
    const v = (lastPubRho - 700.0) / 300.0;
    const hLo = Math.max(-v - 1.0 / 3.0, 0.0);
    const hHi = Math.max(v - 1.0 / 3.0, 0.0);
    const minGap = Math.max(0.0, Math.min(1.0, (lastPubRho - 500.0) / 100.0));
    const cmSh = p.cmP1Shift ?? 0;
    const b2Sh = p.b2Shift ?? 0;
    const b3Sh = p.b3Shift ?? 0;
    const c22Sh = p.c22Shift ?? 0;
    return {
      gapB1: Math.max(minGap, Math.max(-0.5, Math.min(25, 0.69649008 + 1.05136942 * v + 0.46265834 * hLo + 2.34707146 * hHi))),
      gapC31: Math.max(minGap, Math.max(-0.5, Math.min(35, 0.57091659 + 3.12399476 * v + 0.50773889 * hLo - 0.33234383 * hHi))),
      dB1C31: Math.max(0.1, Math.min(2.4, 1.06422674 - 0.12244886 * v - 0.51661153 * hLo - 0.63184532 * hHi)),
      cmP1: Math.max(0.55, Math.min(2.45, 0.99147129 + 0.07344720 * v + 0.04398119 * hLo - 0.08946034 * hHi + cmSh)),
      dC12P1: Math.max(0.3, Math.min(5.5, 2.74207527 - 0.32325252 * v - 3.02207237 * hLo + 0.68641408 * hHi)),
      dB2P1: Math.max(0.1, Math.min(2, 0.74806214 + 0.08843467 * v - 0.01862533 * hLo - 0.04941233 * hHi + b2Sh)),
      dB2P2: Math.max(0.1, Math.min(2, 0.81506376 - 0.04955535 * v - 0.19676268 * hLo + 0.04891658 * hHi + b2Sh)),
      cmB2Free: Math.max(1.3, Math.min(4.5, 2.55657800 - 0.10255475 * v - 0.39278810 * hLo + 0.02559014 * hHi)),
      dC22P1: Math.max(-0.3, Math.min(1.8, 0.25609264 + 0.11542410 * v - 0.13739478 * hLo + 0.21486985 * hHi + c22Sh)),
      dC22P2: Math.max(0.1, Math.min(2.6, 0.84610679 + 0.04816593 * v - 0.09710267 * hLo - 0.36078633 * hHi + c22Sh)),
      dC32P2: Math.max(0.1, Math.min(2.6, 0.87937938 - 0.30657473 * v + 0.03679789 * hLo + 0.34864769 * hHi)),
      cmC32Stop: Math.max(1.2, Math.min(5, 3.00625517 + 0.17054753 * v - 0.68829841 * hLo + 0.06413096 * hHi)),
      dB3P1: Math.max(0.1, Math.min(2, 0.83737923 - 0.02700592 * v + 0.04639617 * hLo - 0.07338525 * hHi + b3Sh)),
      cmB3Free: Math.max(1.3, Math.min(4.5, 2.45008337 + 0.03580935 * v - 0.04627185 * hLo - 0.10329632 * hHi)),
      dC33P1: Math.max(-0.2, Math.min(2.6, 0.74862534 - 0.42527658 * v + 0.44917472 * hLo - 0.02064971 * hHi)),
      cmC33Stop: Math.max(0.4, Math.min(3, 0.98229894 + 0.02280404 * v - 0.07018288 * hLo + 0.03332178 * hHi)),
      cmC22Stop: Math.max(1.4, Math.min(5, 2.08896168 - 0.10535717 * v + 0.04665489 * hLo - 0.07147693 * hHi)),
      cmC23Stop: Math.max(1.8, Math.min(5.5, 2.79476267 + 0.08261045 * v + 0.89092304 * hLo - 0.11626411 * hHi)),
      cmB2Stop: Math.max(2, Math.min(5.5, 3.52091643 - 0.18457904 * v - 0.05941450 * hLo - 0.32423537 * hHi)),
      cmB3Stop: Math.max(1.8, Math.min(5, 2.70284561 - 0.13714242 * v + 0.02597997 * hLo + 0.27863367 * hHi)),
      cmC12Stop: Math.max(2.4, Math.min(6.5, 4.59807739 + 0.00964142 * v + 0.02596137 * hLo - 0.00230370 * hHi)),
      sMod10B2: Math.max(0, Math.min(1.6, 0.45013701 - 0.33907259 * v - 0.10493883 * hLo + 0.36041231 * hHi)),
      sMod10B3: Math.max(0, Math.min(1.6, 0.69225343 + 0.20950126 * v - 0.02410393 * hLo + 0.19460786 * hHi)),
      sMod10B1: Math.max(0, Math.min(1.6, 0.01338487 - 0.10816898 * v + 0.50038777 * hLo - 0.48621785 * hHi)),
    };
  }

  class T3Sim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "T3", tauFactor: 1, r9Affected: true, multExponent: 0.147, multFactor: l10(3), pubUnlockRho: 9 });
      this.hyperParams = evalT3HyperRhoParams(this.lastPubRho, this.params);
      this.sMod10B2P2Eff = Math.max(0.0, Math.min(1.6, T3_S_MOD10_B2_P2 + T3_S_MOD10_B2_P2_SLOPE * ((this.lastPubRho - 700.0) / 300.0)));
      this.r9Mult = getR9multiplier(this.sigma);
      this.r9PlusL3 = l10(3) + this.r9Mult;
      this.lastPubTau = this.startTau;
      this.mpcCmP1 = this.hyperParams.cmP1;
      this.mpcRecIdx = 0;
      this.mpcDC22P1Off = 0; this.mpcDB2P1Off = 0; this.mpcDB3P1Off = 0; this.mpcDB2P2Off = 0; this.mpcDC33P1Off = 0;
      this.mpcB2DumpC12 = Infinity; this.mpcB3DumpC23 = Infinity;
      this.mpcPendB2DumpC12 = Infinity; this.mpcPendB3DumpC23 = Infinity;
      this.mpcPendDB2P2Off = null;
      this.mpcSkipRecord = false; this.mpcDone = false; this.mpcChosenCm = null;
      this.peakLevels = new Array(12).fill(0);
      this.rho.symbol = "rho_1";
      this.rho2 = new Currency("rho_2");
      this.rho3 = new Currency("rho_3");
      this.milestoneUnlockSteps = 25;
      this.milestonesMax = [1, 2, 2, 2];
      this.variables = [
        new Variable({ name: "b1",  currency: this.rho,  cost: new FirstFreeCost(new ExponentialCost(10, 1.18099)), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ name: "b2",  currency: this.rho2, cost: new ExponentialCost(10, 1.308), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ name: "b3",  currency: this.rho3, cost: new ExponentialCost(3000, 1.675), valueScaling: new StepwisePowerSumValue() }),
        new Variable({ name: "c11", currency: this.rho,  cost: new ExponentialCost(20, 6.3496), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "c12", currency: this.rho2, cost: new ExponentialCost(10, 2.74), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "c13", currency: this.rho3, cost: new ExponentialCost(1000, 1.965), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "c21", currency: this.rho,  cost: new ExponentialCost(500, 18.8343), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "c22", currency: this.rho2, cost: new ExponentialCost(1e5, 3.65), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "c23", currency: this.rho3, cost: new ExponentialCost(1e5, 2.27), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "c31", currency: this.rho,  cost: new ExponentialCost(1e4, 1248.27), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "c32", currency: this.rho2, cost: new ExponentialCost(1e3, 6.81744), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "c33", currency: this.rho3, cost: new ExponentialCost(1e5, 2.98), valueScaling: new ExponentialValue(2) }),
      ];
      this.buyingConditions = this.getBuyingConditions();
      this.variableAvailability = [
        () => true, () => true, () => this.milestones[0] > 0,
        () => true, () => true, () => this.milestones[0] > 0,
        () => true, () => true, () => this.milestones[0] > 0,
        () => this.milestones[0] > 0, () => this.milestones[0] > 0, () => this.milestones[0] > 0,
      ];
      this.updateMilestones();
    }

    getMilestonePriority() { return [1, 2, 0, 3]; }

    recordPurchase(variable) {
      if (this.mpcSkipRecord) return;
      super.recordPurchase(variable);
    }

    applyRecAction(idx, act) {
      this.mpcRecIdx = idx;
      this.mpcDC22P1Off = act.dC22P1Off ?? 0;
      this.mpcDB2P1Off = act.dB2P1Off ?? 0;
      this.mpcDB3P1Off = act.dB3P1Off ?? 0;
      this.mpcDB2P2Off = act.dB2P2Off ?? 0;
      this.mpcDC33P1Off = act.dC33P1Off ?? 0;
    }

    getBuyingConditions() {
      const cmPlay2 = Math.max(0.7, 1.2 + (this.params.cmP1Shift ?? 0));
      const map = {
        T3pacov1: [
          () => {
            const p = this.hyperParams;
            const b1sh = p.sMod10B1 > 0 ? p.sMod10B1 * T3_MOD10_SHIFT[this.variables[0].level % 10] : 0;
            return this.lastPubRho - this.maxRho > p.gapB1 && this.variables[0].cost + p.dB1C31 - b1sh < this.variables[9].cost;
          },
          () => {
            const p = this.hyperParams;
            const b2Dump = this.variables[4].level >= this.mpcB2DumpC12;
            const inP1 = this.curMult < this.mpcCmP1;
            const uGap = inP1 ? Math.min(1, Math.max(0, (this.lastPubRho - this.maxRho - 1.0) / 10.0)) : 0;
            const sh = (inP1 ? p.sMod10B2 : this.sMod10B2P2Eff) * T3_MOD10_SHIFT[this.variables[1].level % 10];
            const remB2 = !inP1 ? T3_A_C12_REM * Math.min(0.5, Math.max(0, this.variables[4].cost - this.rho2.value)) : 0;
            const thr = inP1
              ? p.dB2P1 + this.mpcDB2P1Off + T3_K_B2_P1 * this.curMult + T3_G_B2_P1 * uGap
              : p.dB2P2 + this.mpcDB2P2Off + T3_K_B2_P2 * (this.curMult - this.mpcCmP1) + remB2;
            const c = inP1 ? this.variables[1].cost + thr - sh < this.variables[10].cost : this.variables[1].cost + thr - sh < this.variables[4].cost;
            return (c || this.curMult >= p.cmB2Free || b2Dump) && this.curMult < p.cmB2Stop;
          },
          () => {
            const p = this.hyperParams;
            const b3Dump = this.variables[8].level >= this.mpcB3DumpC23;
            const uP2 = this.curMult > this.mpcCmP1 ? this.curMult - this.mpcCmP1 : 0;
            const uGap = Math.min(1, Math.max(0, (this.lastPubRho - this.maxRho - 1.0) / 10.0));
            const sh = p.sMod10B3 * T3_MOD10_SHIFT[this.variables[2].level % 10];
            const remB3 = T3_A_C23_REM * Math.min(0.4, Math.max(0, this.variables[8].cost - this.rho3.value));
            const c = this.curMult < p.cmB3Free
              ? this.variables[2].cost + (p.dB3P1 + this.mpcDB3P1Off + T3_K_B3_P1 * uP2 + T3_Q_B3_P1 * uP2 * uP2 + T3_G_B3_P1 * uGap + remB3) - sh < this.variables[8].cost
              : true;
            return (c || b3Dump) && this.curMult < p.cmB3Stop;
          },
          () => false,
          () => {
            if (this.curMult >= this.hyperParams.cmC12Stop) return false;
            if (this.curMult >= this.mpcCmP1) return true;
            const uGap = Math.min(1, Math.max(0, (this.lastPubRho - this.maxRho - 1.0) / 10.0));
            return this.variables[4].cost + (this.hyperParams.dC12P1 + T3_G_C12_P1 * uGap + T3_K_C12_P1 * this.curMult) < this.variables[10].cost;
          },
          () => false, () => false,
          () => {
            if (this.variables[4].level >= this.mpcB2DumpC12 || this.curMult >= this.hyperParams.cmC22Stop) return false;
            const inP1 = this.curMult < this.mpcCmP1;
            const uGap = inP1 ? Math.min(1, Math.max(0, (this.lastPubRho - this.maxRho - 1.0) / 10.0)) : 0;
            const thr = inP1
              ? this.hyperParams.dC22P1 + this.mpcDC22P1Off + T3_K_C22_P1 * this.curMult + T3_G_C22_P1 * uGap
              : this.hyperParams.dC22P2 + T3_K_C22_P2 * (this.curMult - this.mpcCmP1);
            return inP1 ? this.variables[7].cost + thr < this.variables[10].cost : this.variables[7].cost + thr < this.variables[4].cost;
          },
          () => this.curMult < this.hyperParams.cmC23Stop,
          () => this.lastPubRho - this.maxRho > this.hyperParams.gapC31,
          () => {
            if (this.variables[4].level >= this.mpcB2DumpC12 || this.curMult >= this.hyperParams.cmC32Stop) return false;
            if (this.curMult < this.mpcCmP1) return true;
            return this.variables[10].cost + (this.hyperParams.dC32P2 + T3_K_C32_P2 * (this.curMult - this.mpcCmP1)) < this.variables[4].cost;
          },
          () => {
            if (this.curMult >= this.hyperParams.cmC33Stop) return false;
            const uGap = Math.min(1, Math.max(0, (this.lastPubRho - this.maxRho - 1.0) / 10.0));
            return this.variables[11].cost + (this.hyperParams.dC33P1 + this.mpcDC33P1Off + T3_G_C33_P1 * uGap) < this.variables[8].cost;
          },
        ],
        T3Play2: [
          () => this.lastPubRho - this.maxRho > 1 ? this.variables[0].cost + l10(8) < this.variables[9].cost : false,
          () => (this.curMult < cmPlay2 ? this.variables[1].cost + l10(5) < this.variables[10].cost : this.variables[1].cost + l10(8) < this.variables[4].cost) || this.curMult > 2.4,
          () => this.curMult < 2.4 ? this.variables[2].cost + l10(8) < this.variables[8].cost : true,
          () => false,
          () => this.curMult < cmPlay2 ? this.variables[4].cost + 2 < this.variables[10].cost : true,
          () => false, () => false,
          () => this.curMult < cmPlay2 ? this.variables[7].cost + l10(2.5) < this.variables[10].cost : this.variables[7].cost + l10(8) < this.variables[4].cost,
          () => true,
          () => this.lastPubRho - this.maxRho > 1,
          () => this.curMult < cmPlay2 ? true : this.curMult < 2.4 ? this.variables[10].cost + l10(8) < this.variables[4].cost : false,
          () => this.curMult < cmPlay2 ? this.variables[11].cost + 1 < this.variables[8].cost : false,
        ],
        T3Play: [
          () => this.curMult < 2 ? this.variables[0].cost + l10(8) < this.variables[9].cost : false,
          () => this.curMult < 2 ? (this.variables[1].cost + l10(4) < Math.min(this.variables[4].cost, this.variables[10].cost) && this.variables[1].cost + l10(2) < this.variables[7].cost) : true,
          () => this.variables[2].cost + l10(8) < this.variables[8].cost && this.variables[2].cost + l10(2) < this.variables[11].cost,
          () => false, () => true, () => false, () => false,
          () => this.curMult < 2 ? this.variables[7].cost + l10(2) < Math.min(this.variables[4].cost, this.variables[10].cost) : true,
          () => true, () => this.curMult < 2, () => true,
          () => this.variables[11].cost + l10(4) < this.variables[8].cost,
        ],
        T3Snax: [() => this.curMult < 1, () => true, () => true, () => false, () => true, () => false, () => false, () => true, () => true, () => this.curMult < 1, () => this.curMult < 1, () => this.curMult < 1],
        T3SnaxCoast: [() => this.curMult < 1, () => this.variables[1].shouldBuy, () => this.variables[2].shouldBuy, () => false, () => true, () => false, () => false, () => true, () => true, () => this.curMult < 1, () => this.curMult < 1, () => this.curMult < 1],
        T3P2C23C33: [() => false, () => true, () => true, () => false, () => true, () => false, () => false, () => true, () => true, () => false, () => true, () => true],
        T3P2C23C33Coast: [() => false, () => this.variables[1].shouldBuy, () => this.variables[2].shouldBuy, () => false, () => true, () => false, () => false, () => true, () => true, () => false, () => true, () => true],
        T3noC11C13C21C33d: [
          () => this.variables[0].cost + l10(8) < this.variables[9].cost,
          () => this.variables[1].cost + l10(5) < Math.min(this.variables[4].cost, this.variables[7].cost, this.variables[10].cost),
          () => this.variables[2].cost + l10(8) < this.variables[8].cost,
          () => false, () => true, () => false, () => false, () => true, () => true, () => true, () => true, () => false,
        ],
        T3noC13C32C33d: [
          () => this.variables[0].cost + l10(8) < Math.min(this.variables[3].cost, this.variables[6].cost, this.variables[9].cost),
          () => this.variables[1].cost + l10(5) < Math.min(this.variables[4].cost, this.variables[7].cost),
          () => this.variables[2].cost + l10(8) < this.variables[8].cost,
          () => true, () => true, () => false, () => true, () => true, () => true, () => true, () => false, () => false,
        ],
        T3C11C12C21d: [
          () => this.variables[0].cost + l10(7) < Math.min(this.variables[3].cost, this.variables[6].cost),
          () => this.variables[1].cost + l10(7) < this.variables[4].cost,
          () => false, () => true, () => true, () => false, () => true, () => false, () => false, () => false, () => false, () => false,
        ],
        T3: new Array(12).fill(() => true),
      };
      return map[this.strat] || map.T3Play2;
    }

    buyFastPacov() {
      const vars = this.variables, p = this.hyperParams, cm = this.curMult, cmP1 = this.mpcCmP1;
      const inP1 = cm < cmP1, uP2 = cm > cmP1 ? cm - cmP1 : 0;
      const gap = this.lastPubRho - this.maxRho, uGap = Math.min(1, Math.max(0, (gap - 1.0) / 10.0));
      const m0 = this.milestones[0] > 0;
      const r0 = this.rho, r1 = this.rho2, r2 = this.rho3;
      const v0 = vars[0], v1 = vars[1], v2 = vars[2], v4 = vars[4], v7 = vars[7], v8 = vars[8], v9 = vars[9], v10 = vars[10], v11 = vars[11];
      if (m0) {
        if (cm < p.cmC33Stop) {
          const thr = p.dC33P1 + this.mpcDC33P1Off + T3_G_C33_P1 * uGap;
          while (r2.value > v11.cost && v11.cost + thr < v8.cost) { r2.subtract(v11.cost); v11.buy(); }
        }
        if (v4.level < this.mpcB2DumpC12 && cm < p.cmC32Stop) {
          if (inP1) { while (r1.value > v10.cost) { r1.subtract(v10.cost); v10.buy(); } }
          else { const thr = p.dC32P2 + T3_K_C32_P2 * uP2; while (r1.value > v10.cost && v10.cost + thr < v4.cost) { r1.subtract(v10.cost); v10.buy(); } }
        }
        if (gap > p.gapC31) { while (r0.value > v9.cost) { r0.subtract(v9.cost); v9.buy(); } }
        if (cm < p.cmC23Stop) { while (r2.value > v8.cost) { r2.subtract(v8.cost); v8.buy(); } }
      }
      if (v4.level < this.mpcB2DumpC12 && cm < p.cmC22Stop) {
        if (inP1) { const thr = p.dC22P1 + this.mpcDC22P1Off + T3_K_C22_P1 * cm + T3_G_C22_P1 * uGap; while (r1.value > v7.cost && v7.cost + thr < v10.cost) { r1.subtract(v7.cost); v7.buy(); } }
        else { const thr = p.dC22P2 + T3_K_C22_P2 * uP2; while (r1.value > v7.cost && v7.cost + thr < v4.cost) { r1.subtract(v7.cost); v7.buy(); } }
      }
      if (cm < p.cmC12Stop) {
        if (inP1) { const thr = p.dC12P1 + T3_G_C12_P1 * uGap + T3_K_C12_P1 * cm; while (r1.value > v4.cost && v4.cost + thr < v10.cost) { r1.subtract(v4.cost); v4.buy(); } }
        else { while (r1.value > v4.cost) { r1.subtract(v4.cost); v4.buy(); } }
      }
      if (m0 && cm < p.cmB3Stop) {
        const b3ThrBase = p.dB3P1 + this.mpcDB3P1Off + T3_K_B3_P1 * uP2 + T3_Q_B3_P1 * uP2 * uP2 + T3_G_B3_P1 * uGap;
        while (r2.value > v2.cost) {
          const b3Dump = v8.level >= this.mpcB3DumpC23;
          if (!b3Dump && cm < p.cmB3Free) {
            const sh = p.sMod10B3 * T3_MOD10_SHIFT[v2.level % 10];
            const remB3 = T3_A_C23_REM * Math.min(0.4, Math.max(0, v8.cost - r2.value));
            if (!(v2.cost + (b3ThrBase + remB3) - sh < v8.cost)) break;
          }
          r2.subtract(v2.cost); v2.buy();
        }
      }
      if (cm < p.cmB2Stop) {
        const b2ThrBase = inP1 ? p.dB2P1 + this.mpcDB2P1Off + T3_K_B2_P1 * cm + T3_G_B2_P1 * uGap : p.dB2P2 + this.mpcDB2P2Off + T3_K_B2_P2 * uP2;
        const b2Free = cm >= p.cmB2Free, sM = inP1 ? p.sMod10B2 : this.sMod10B2P2Eff;
        while (r1.value > v1.cost) {
          const b2Dump = v4.level >= this.mpcB2DumpC12;
          if (!b2Free && !b2Dump) {
            const sh = sM * T3_MOD10_SHIFT[v1.level % 10];
            if (inP1) { if (!(v1.cost + b2ThrBase - sh < v10.cost)) break; }
            else { const remB2 = T3_A_C12_REM * Math.min(0.5, Math.max(0, v4.cost - r1.value)); if (!(v1.cost + b2ThrBase + remB2 - sh < v4.cost)) break; }
          }
          r1.subtract(v1.cost); v1.buy();
        }
      }
      if (gap > p.gapB1) {
        while (r0.value > v0.cost) {
          const b1sh = p.sMod10B1 > 0 ? p.sMod10B1 * T3_MOD10_SHIFT[v0.level % 10] : 0;
          if (!(v0.cost + p.dB1C31 - b1sh < v9.cost)) break;
          r0.subtract(v0.cost); v0.buy();
        }
      }
    }

    tickAndStatusFast() {
      this.tick();
      if (this.rho.value > this.maxRho) this.maxRho = this.rho.value;
      this.t += this.dt / 1.5;
      this.dt *= this.ddt;
      const th = (this.maxRho - this.lastPubTau) / (this.t / 3600);
      this.tauH = th;
      if (this.maxTauH < th || this.pubRho < 9 || this.maxRho >= this.rhoCap) {
        this.maxTauH = th; this.pubT = this.t; this.pubRho = this.maxRho;
      }
      const mr = this.maxRho;
      const tm = mr < 9 ? this.r9Mult : Math.max(0, mr * 0.147 + this.r9PlusL3);
      this.curMult = 10 ** (tm - this.totMult);
      this.ticks++;
    }

    advanceUntilCm(targetCm) {
      while (this.ticks < this.maxTicks && !(this.pubRho >= 9 && (this.maxRho >= this.rhoCap || this.t > this.pubT * 2))) {
        this.tickAndStatusFast();
        if (this.lastPubRho < 175) this.updateMilestones();
        this.buyFastPacov();
        if (this.curMult >= targetCm) break;
      }
    }

    runFastToEnd(trackPeak = false) {
      let lastPubT = this.pubT;
      while (this.ticks < this.maxTicks && !(this.pubRho >= 9 && (this.maxRho >= this.rhoCap || this.t > this.pubT * 2))) {
        this.tickAndStatusFast();
        if (trackPeak && this.pubT !== lastPubT) {
          lastPubT = this.pubT;
          for (let i = 0; i < 12; i++) this.peakLevels[i] = this.variables[i].level;
        }
        if (this.lastPubRho < 175) this.updateMilestones();
        this.buyFastPacov();
      }
      return this.maxTauH;
    }

    tick() {
      const vb1 = this.variables[0].value * (1 + 0.05 * this.milestones[1]);
      const vb2 = this.variables[1].value * (1 + 0.05 * this.milestones[2]);
      const vb3 = this.variables[2].value * (1 + 0.05 * this.milestones[3]);
      const l10dt = l10(this.dt);
      this.rho.add(l10dt + this.totMult + add(this.variables[3].value + vb1, this.variables[4].value + vb2, this.variables[5].value + vb3));
      this.rho2.add(l10dt + this.totMult + add(this.variables[6].value + vb1, this.variables[7].value + vb2, this.variables[8].value + vb3));
      if (this.milestones[0] > 0) this.rho3.add(l10dt + this.totMult + add(this.variables[9].value + vb1, this.variables[10].value + vb2, this.variables[11].value + vb3));
    }

    onVariablePurchased(id) {
      if ((id === 1 || id === 2) && this.strat.includes("Coast") && this.variables[id].shouldBuy && this.variables[id].coastingCapReached() && !this.variables[id].aboveOriginalCap()) {
        this.variables[id].shouldFork = true;
      }
    }

    copy() {
      const s = new T3Sim({ ...this.cfg });
      s.copyBaseFrom(this);
      s.rho2 = this.rho2.copy();
      s.rho3 = this.rho3.copy();
      s.hyperParams = this.hyperParams;
      s.mpcCmP1 = this.mpcCmP1; s.mpcRecIdx = this.mpcRecIdx;
      s.mpcDC22P1Off = this.mpcDC22P1Off; s.mpcDB2P1Off = this.mpcDB2P1Off; s.mpcDB3P1Off = this.mpcDB3P1Off;
      s.mpcDB2P2Off = this.mpcDB2P2Off; s.mpcDC33P1Off = this.mpcDC33P1Off;
      s.mpcB2DumpC12 = this.mpcB2DumpC12; s.mpcB3DumpC23 = this.mpcB3DumpC23;
      s.mpcPendB2DumpC12 = this.mpcPendB2DumpC12; s.mpcPendB3DumpC23 = this.mpcPendB3DumpC23;
      s.mpcPendDB2P2Off = this.mpcPendDB2P2Off;
      s.mpcSkipRecord = this.mpcSkipRecord; s.mpcDone = this.mpcDone; s.mpcChosenCm = this.mpcChosenCm;
      s.peakLevels = this.peakLevels.slice();
      s.sMod10B2P2Eff = this.sMod10B2P2Eff;
      for (const idx of [1, 4, 7, 10]) s.variables[idx].currency = s.rho2;
      for (const idx of [2, 5, 8, 11]) s.variables[idx].currency = s.rho3;
      return s;
    }

    simulate() {
      while (!this.endSimulation()) {
        this.tick();
        this.updateSimStatus();
        if (this.strat === "T3pacov1" && !this.mpcDone && this.curMult >= 0.25) {
          this.mpcDone = true;
          const baseCm = this.hyperParams.cmP1;
          const ddtExact = this.ddt;
          const ddtS0 = Math.max(ddtExact, 1.0025);
          const ddtS12 = Math.max(ddtExact, 1.0009);
          const scored = [];
          for (let m = 1; m < T3_MF_MENU.length; m++) {
            const br = this.copy();
            br.mpcSkipRecord = true; br.boughtVars = []; br.ddt = ddtS0; br.mpcDone = true;
            br.applyRecAction(m, T3_MF_MENU[m]);
            br.mpcCmP1 = Math.max(0.73, Math.min(2.40, baseCm));
            br.mpcB2DumpC12 = Infinity; br.mpcB3DumpC23 = Infinity;
            scored.push({ idx: m, act: T3_MF_MENU[m], tauH: br.runFastToEnd() });
          }
          scored.sort((a, b) => b.tauH - a.tauH);
          const finalists = [{ idx: 0, act: T3_MF_MENU[0] }];
          for (let k = 0; k < Math.min(2, scored.length); k++) finalists.push({ idx: scored[k].idx, act: scored[k].act });

          const tuples = [];
          for (const f of finalists) {
            const sc1 = this.copy();
            sc1.mpcSkipRecord = true; sc1.boughtVars = []; sc1.ddt = ddtS12; sc1.mpcDone = true;
            sc1.applyRecAction(f.idx, f.act); sc1.mpcCmP1 = baseCm;
            sc1.mpcB2DumpC12 = Infinity; sc1.mpcB3DumpC23 = Infinity;
            sc1.advanceUntilCm(0.72);
            if (sc1.endSimulation()) { tuples.push({ idx: f.idx, act: f.act, cm: baseCm, t12: Infinity, t23: Infinity }); continue; }
            const tried = new Set();
            let bestCmC = baseCm, bestTauC = -Infinity;
            const evalCmC = (rawCm) => {
              const cand = Math.round(Math.max(0.73, Math.min(2.40, rawCm)) * 1e4) / 1e4;
              if (tried.has(cand)) return;
              tried.add(cand);
              const b = sc1.copy(); b.mpcCmP1 = cand; b.mpcB2DumpC12 = Infinity; b.mpcB3DumpC23 = Infinity;
              const th = b.runFastToEnd();
              if (th > bestTauC) { bestTauC = th; bestCmC = cand; }
            };
            for (const dm of [-0.30, -0.20, -0.10, 0.0, 0.10, 0.20, 0.30, 0.42]) evalCmC(baseCm + dm);
            for (const step of [0.05, 0.02, 0.01]) { const c = bestCmC; evalCmC(c - step); evalCmC(c + step); }
            const sc2 = sc1.copy(); sc2.mpcCmP1 = bestCmC; sc2.advanceUntilCm(1.50);
            let curT12 = Infinity, curT23 = Infinity;
            if (!sc2.endSimulation()) {
              const bBase = sc2.copy(); bBase.mpcB2DumpC12 = Infinity; bBase.mpcB3DumpC23 = Infinity;
              let bestO = bBase.runFastToEnd(true);
              const endC12 = bBase.peakLevels[4], endC23 = bBase.peakLevels[8];
              for (const off of [-2, -1, 0, 1]) {
                const t12 = endC12 + off; if (t12 < 1) continue;
                const b = sc2.copy(); b.mpcB2DumpC12 = t12; b.mpcB3DumpC23 = Infinity;
                const th = b.runFastToEnd(); if (th > bestO + 1e-14) { bestO = th; curT12 = t12; }
              }
              for (const off of [-2, -1, 0, 1]) {
                const t23 = endC23 + off; if (t23 < 1) continue;
                const b = sc2.copy(); b.mpcB2DumpC12 = curT12; b.mpcB3DumpC23 = t23;
                const th = b.runFastToEnd(); if (th > bestO + 1e-14) { bestO = th; curT23 = t23; }
              }
            }
            tuples.push({ idx: f.idx, act: f.act, cm: bestCmC, t12: curT12, t23: curT23 });
          }

          let winTuple = tuples[0], winTau = -Infinity, winExactC12 = 0, winExactC23 = 0;
          for (const tp of tuples) {
            const b = this.copy();
            b.mpcSkipRecord = true; b.boughtVars = []; b.ddt = ddtExact; b.mpcDone = true;
            b.applyRecAction(tp.idx, tp.act); b.mpcCmP1 = tp.cm; b.mpcB2DumpC12 = tp.t12; b.mpcB3DumpC23 = tp.t23;
            const th = b.runFastToEnd(true);
            if (th > winTau + 1e-14) { winTau = th; winTuple = tp; winExactC12 = b.peakLevels[4]; winExactC23 = b.peakLevels[8]; }
          }

          let bestT12 = winTuple.t12, bestT23 = winTuple.t23;
          const baseDB2P2Off = winTuple.act.dB2P2Off ?? 0;
          let bestDB2P2Off = baseDB2P2Off;
          const se = this.copy();
          se.mpcSkipRecord = true; se.boughtVars = []; se.ddt = ddtExact; se.mpcDone = true;
          se.applyRecAction(winTuple.idx, winTuple.act); se.mpcCmP1 = winTuple.cm;
          se.mpcB2DumpC12 = Infinity; se.mpcB3DumpC23 = Infinity;
          se.advanceUntilCm(1.50);
          if (!se.endSimulation()) {
            const candT12 = new Set();
            if (bestT12 !== Infinity) { candT12.add(bestT12 - 1); candT12.add(bestT12 + 1); }
            for (const off of [-2, -1, 0]) candT12.add(winExactC12 + off);
            candT12.delete(bestT12);
            for (const nt of candT12) {
              if (nt < 1) continue;
              const b = se.copy(); b.mpcB2DumpC12 = nt; b.mpcB3DumpC23 = bestT23;
              const th = b.runFastToEnd(); if (th > winTau + 1e-14) { winTau = th; bestT12 = nt; }
            }
            const candT23 = new Set();
            if (bestT23 !== Infinity) { candT23.add(bestT23 - 1); candT23.add(bestT23 + 1); }
            for (const off of [-2, -1, 0]) candT23.add(winExactC23 + off);
            candT23.delete(bestT23);
            for (const nt of candT23) {
              if (nt < 1) continue;
              const b = se.copy(); b.mpcB2DumpC12 = bestT12; b.mpcB3DumpC23 = nt;
              const th = b.runFastToEnd(); if (th > winTau + 1e-14) { winTau = th; bestT23 = nt; }
            }
            for (const df of [-0.18, -0.08, 0.08, 0.18]) {
              const b = se.copy(); b.mpcB2DumpC12 = bestT12; b.mpcB3DumpC23 = bestT23; b.mpcDB2P2Off = baseDB2P2Off + df;
              const th = b.runFastToEnd(); if (th > winTau + 1e-14) { winTau = th; bestDB2P2Off = baseDB2P2Off + df; }
            }
          }

          const finalBr = this.copy();
          finalBr.ddt = ddtExact; finalBr.mpcDone = true;
          finalBr.applyRecAction(winTuple.idx, winTuple.act);
          finalBr.mpcCmP1 = winTuple.cm;
          finalBr.mpcB2DumpC12 = Infinity; finalBr.mpcB3DumpC23 = Infinity;
          finalBr.mpcPendB2DumpC12 = bestT12; finalBr.mpcPendB3DumpC23 = bestT23;
          finalBr.mpcPendDB2P2Off = bestDB2P2Off !== baseDB2P2Off ? bestDB2P2Off : null;
          finalBr.mpcChosenCm = winTuple.cm;
          return finalBr.simulate();
        }
        if (this.lastPubRho < 175) this.updateMilestones();
        this.buyVariables();
        if (this.curMult >= 1.50 && (this.mpcPendB2DumpC12 !== Infinity || this.mpcPendB3DumpC23 !== Infinity || this.mpcPendDB2P2Off !== null)) {
          this.mpcB2DumpC12 = this.mpcPendB2DumpC12;
          this.mpcB3DumpC23 = this.mpcPendB3DumpC23;
          if (this.mpcPendDB2P2Off !== null) this.mpcDB2P2Off = this.mpcPendDB2P2Off;
          this.mpcPendB2DumpC12 = Infinity; this.mpcPendB3DumpC23 = Infinity; this.mpcPendDB2P2Off = null;
        }
        if (this.variables[1].shouldFork) this.doForkVariable(1);
        if (this.variables[2].shouldFork) this.doForkVariable(2);
      }
      this.trimBoughtVars();
      let extra = "";
      if (this.strat.includes("Coast")) {
        extra += this.variables[1].prepareExtraForCap(getLastLevel("b2", this.boughtVars))
          + this.variables[2].prepareExtraForCap(getLastLevel("b3", this.boughtVars));
      }
      if (this.strat === "T3pacov1" && this.mpcChosenCm !== null) {
        extra += ` (cm=${this.mpcChosenCm.toFixed(2)}`;
        if (this.mpcRecIdx > 0) extra += `, r${this.mpcRecIdx}`;
        if (this.mpcB2DumpC12 !== Infinity) extra += `, d2@${this.mpcB2DumpC12}`;
        if (this.mpcB3DumpC23 !== Infinity) extra += `, d3@${this.mpcB3DumpC23}`;
        extra += `)`;
      }
      return getBestResult(this.buildResult(extra), this.bestForkRes);
    }
  }

  function runT3Strat(cfg) {
    const strat = cfg.strat;
    const p = cfg.params || {};
    if (!strat.includes("Coast")) return new T3Sim(cfg).simulate();
    const baseStrat = strat.replace("Coast", "");
    const res1 = new T3Sim({ ...cfg, strat: baseStrat, recordBuys: false, needAllBuys: true }).simulate();
    const sim2 = new T3Sim({ ...cfg });
    sim2.variables[1].setOriginalCap(Math.max(1, getLastLevel("b2", res1.boughtVars) + (p.b2CapDelta ?? 0)));
    sim2.variables[1].configureCap(9);
    sim2.variables[2].setOriginalCap(Math.max(1, getLastLevel("b3", res1.boughtVars) + (p.b3CapDelta ?? 0)));
    sim2.variables[2].configureCap(9);
    return sim2.simulate();
  }

  const t3Module = {
    id: "T3",
    name: "T3 — Linear Algebra",
    isMainTheory: true,
    tauFactor: 1,
    defaultStartTau: 0,
    defaultTargetTau: 500,
    benchmarkLabel: "Single / Chain",
    rhoToTau: (r) => r,
    tauToRho: (t) => t,
    createInitialState: (startTau = 0) => ({ tau: startTau, elapsedSec: 0, pubCount: 0 }),
    getDefaultParams: () => ({
      stratMode: "auto", cmP1Shift: 0, b2Shift: 0, b3Shift: 0, c22Shift: 0, b2CapDelta: 0, b3CapDelta: 0,
    }),
    getParamSpace: () => [
      { key: "stratMode", type: "choice", choices: ["auto", "T3pacov1", "T3Play2", "T3SnaxCoast", "T3P2C23C33Coast"] },
      { key: "cmP1Shift", type: "float", min: -0.25, max: 0.25, step: 0.05 },
      { key: "b2Shift", type: "float", min: -0.3, max: 0.3, step: 0.05 },
      { key: "b3Shift", type: "float", min: -0.3, max: 0.3, step: 0.05 },
      { key: "c22Shift", type: "float", min: -0.3, max: 0.3, step: 0.05 },
      { key: "b2CapDelta", type: "int", min: -2, max: 2, step: 1 },
      { key: "b3CapDelta", type: "int", min: -2, max: 2, step: 1 },
    ],
    getSeedParamsList() {
      const b = this.getDefaultParams();
      return [
        b,
        { ...b, stratMode: "T3pacov1", b2Shift: -0.1, b3Shift: 0.1 },
        { ...b, stratMode: "T3pacov1", b2Shift: 0.1, c22Shift: -0.1 },
        { ...b, stratMode: "T3Play2" },
        { ...b, stratMode: "T3SnaxCoast" },
      ];
    },
    getEffectiveParamsKey: (p) => JSON.stringify([p.stratMode, p.cmP1Shift, p.b2Shift, p.b3Shift, p.c22Shift, p.b2CapDelta, p.b3CapDelta]),
    formatParamsSummary: (p) => `mode:${p.stratMode} cmΔ:${p.cmP1Shift} b2Δ:${p.b2Shift} b3Δ:${p.b3Shift} c22Δ:${p.c22Shift}`,
    simulateOnePub(state, params, options) {
      const rho = state.tau;
      const mode = params.stratMode || "auto";
      let candidates;
      if (mode !== "auto") candidates = [mode];
      else if (rho < 150) candidates = ["T3C11C12C21d"];
      else if (rho < 175) candidates = ["T3noC13C32C33d", "T3noC11C13C21C33d"];
      else if (rho < 200) candidates = ["T3noC11C13C21C33d"];
      else if (rho < 250) candidates = ["T3Play", "T3noC11C13C21C33d"];
      else if (rho < 300) candidates = ["T3Play2", "T3Play"];
      else candidates = ["T3pacov1"];
      let best = null;
      for (const strat of candidates) {
        const res = runT3Strat({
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


  return t3Module;
}
