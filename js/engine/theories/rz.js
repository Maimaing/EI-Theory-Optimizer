// RZ theory simulation & strategy search module.
export function createRZModule(core) {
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
  // CT 8: RZ (Riemann Zeta Function) — sim-3.0 Best Overall (53d03h45m)
  // =========================================================================
  const zeta01Table = [
    [-1.4603545088095868, 0], [-1.4553643660270397, -0.09781676830384783], [-1.4405420816461549, -0.19415203999960912],
    [-1.4163212212231056, -0.28759676077859003], [-1.3833896356482762, -0.37687944704548237], [-1.342642133546631, -0.4609179256197904],
    [-1.2951228211781993, -0.5388537754075558], [-1.241963631033884, -0.6100681370867955], [-1.1843251208316332, -0.6741799895320815],
    [-1.1233443487784422, -0.7310298502579008], [-1.0600929156957051, -0.7806529218726466], [-0.9955465074244718, -0.8232459763245688],
    [-0.9305657733297464, -0.8591319035291818], [-0.8658873025937653, -0.8887250871113064], [-0.8021228436348753, -0.9124998432235688],
    [-0.7397646956777745, -0.9309632543046919], [-0.679195280748696, -0.9446329646494664], [-0.6206991658717179, -0.954019930248939],
    [-0.5644761510419182, -0.9596157344894039], [-0.5106543967354793, -0.9618838678042443], [-0.4593028903460182, -0.9612542845058791],
    [-0.41044282155026063, -0.9581205539253138], [-0.36405764581325084, -0.9528389811158258], [-0.32010176657189976, -0.9457291580892904],
    [-0.27850786866599236, -0.9370755012055574], [-0.23919299859739693, -0.9271294221274624], [-0.20206352115099815, -0.9161118621249669],
    [-0.167019095423191, -0.9042159895669558], [-0.13395581328989362, -0.8916099176381238], [-0.10276863503870383, -0.8784393444855285],
    [-0.07335324405394422, -0.8648300526354262], [-0.04560742765796049, -0.850890230359152], [-0.019432076150895955, -0.836712596410336],
    [0.0052681222316752355, -0.8223763227399408], [0.028584225755178324, -0.8079487587301435], [0.050602769823360656, -0.7934869662472297],
    [0.07140564053351184, -0.7790390782526131], [0.09107005626117316, -0.7646454954943122], [0.10966862939766708, -0.750339936434268],
    [0.1272694861536691, -0.7361503554272701], [0.14393642707718907, -0.722099743531673],
  ];
  const rzC0 = [0.38268343236508977, 0.43724046807752045, 0.13237657548034352, -0.013605026047674189, -0.01356762197010358, -0.0016237253231444653, 0.0002970535373337969, 0.0000794330087952147, 0.00000046556124614505, -0.00000143272516309551, -0.00000010354847112313, 0.00000001235792708386, 0.0000000017881083858, -0.0000000000339141439, -0.0000000000163266339, -0.00000000000037851093, 0.00000000000009327423, 0.00000000000000522184, -0.00000000000000033507, -0.00000000000000003412, 0.00000000000000000058, 0.00000000000000000015];
  const rzC1 = [-0.026825102628375347, 0.013784773426351853, 0.03849125048223508, 0.009871066299062076, -0.0033107597608584043, -0.001464780857795415, -0.00001320794062487696, 0.00005922748701847141, 0.00000598024258537345, -0.00000096413224561698, -0.00000018334733722714, 0.00000000446708756272, 0.00000000270963508218, 0.00000000007785288654, -0.00000000002343762601, -0.00000000000158301728, 0.00000000000012119942, 0.00000000000001458378, -0.00000000000000028786, -0.00000000000000008663, -0.00000000000000000084, 0.00000000000000000036, 0.00000000000000000001];
  const rzC2 = [0.0051885428302931685, 0.00030946583880634746, -0.011335941078229373, 0.0022330457419581448, 0.00519663740886233, 0.00034399144076208337, -0.0005910648427470583, -0.00010229972547935857, 0.00002088839221699276, 0.00000592766549309654, -0.00000016423838362436, -0.00000015161199700941, -0.00000000590780369821, 0.00000000209115148595, 0.00000000017815649583, -0.00000000001616407246, -0.00000000000238069625, 0.00000000000005398265, 0.00000000000001975014, 0.00000000000000023333, -0.00000000000000011188, -0.00000000000000000416, 0.00000000000000000044, 0.00000000000000000003];
  function rzEvalC(n, z) {
    const z2 = z * z;
    const arr = n === 0 ? rzC0 : n === 1 ? rzC1 : rzC2;
    let acc = 0;
    for (let i = arr.length - 1; i >= 0; i--) acc = acc * z2 + arr[i];
    return n === 1 ? acc * z : acc;
  }
  const rzLogLookup = [];
  const rzSqrtLookup = [];
  let rzTerms = 0;
  function rzZetaSmall(t) {
    const full = t * (zeta01Table.length - 1);
    const idx = Math.floor(full);
    const off = full - idx;
    const re = zeta01Table[idx][0] * (1 - off) + zeta01Table[idx + 1][0] * off;
    const im = zeta01Table[idx][1] * (1 - off) + zeta01Table[idx + 1][1] * off;
    return [re, im, -Math.sqrt(re * re + im * im)];
  }
  function rzRiemannSiegel(t, n) {
    const fullN = Math.sqrt(t / (2 * Math.PI));
    const N = Math.floor(fullN);
    const p = fullN - N;
    const th = (t / 2) * Math.log(t / (2 * Math.PI)) - t / 2 - Math.PI / 8 + 1 / (48 * t) + 7 / (5760 * t * t * t);
    for (let j = rzTerms + 1; j <= N; j++) { rzLogLookup[j] = Math.log(j); rzSqrtLookup[j] = Math.sqrt(j); }
    if (N > rzTerms) rzTerms = N;
    let Z = 0;
    for (let j = 1; j <= N; j++) Z += Math.cos(th - t * rzLogLookup[j]) / rzSqrtLookup[j];
    Z *= 2;
    const tpot = (2 * Math.PI) / t;
    const z2p = 2 * p - 1;
    let R = 0, pow = 1;
    const sqrtTpot = Math.sqrt(tpot);
    for (let k = 0; k <= n; k++) { R += rzEvalC(k, z2p) * pow; pow *= sqrtTpot; }
    R *= ((N - 1) % 2 === 0 ? 1 : -1) * Math.pow(tpot, 0.25);
    Z += R;
    return [Z * Math.cos(th), -Z * Math.sin(th), Z];
  }
  const rzLookups = { zetaLookup: [], zetaDerivLookup: [], prevDt: 1.5, prevDdt: 1.0001 };
  function rzZeta(T, ticks, offGrid, cache) {
    if (!offGrid && cache[ticks]) return cache[ticks];
    const t = Math.abs(T);
    let z;
    if (t >= 1) z = rzRiemannSiegel(t, 2);
    else if (t < 0.1) z = rzZetaSmall(t);
    else {
      const u = (t - 0.1) * (10 / 9);
      const off = (u * u) * (1 - u) + (1 - (1 - u) * (1 - u)) * u;
      const a = rzZetaSmall(t);
      const b = rzRiemannSiegel(t, 1);
      const re = a[0] * (1 - off) + b[0] * off;
      const im = a[1] * (1 - off) + b[1] * off;
      z = [re, im, -Math.sqrt(re * re + im * im)];
    }
    if (T < 0) z = [z[0], -z[1], z[2]];
    if (!offGrid) cache[ticks] = z;
    return z;
  }
  const rzC1Exp = [1, 1.14, 1.21, 1.25];
  const RZ_GOODZEROS = CODED_TABLES.RZ_ZEROS;
  const RZ_ZEROS = mergeSortedLists(RZ_GOODZEROS.genericZeros, RZ_GOODZEROS.rzSpecificZeros);
  const RZD_ZEROS = mergeSortedLists(RZ_GOODZEROS.genericZeros, RZ_GOODZEROS.rzdSpecificZeros);

  class RzSim extends TraditionalTheoryBase {
    constructor(cfg) {
      super({ ...cfg, theoryId: "RZ", tauFactor: 0.4, multExponent: 21.02 / 40, multFactor: l10(2), pubUnlockRho: 9 });
      this.delta = new Currency("delta");
      this.t_var = 0; this.zTerm = 0; this.rCoord = -1.4603545088095868; this.iCoord = 0;
      this.targetZero = 999999999; this.offGrid = false; this.blackhole = false;
      this.bhSearchingRewind = true; this.bhFoundZero = false; this.bhAtRecovery = false;
      this.bhzTerm = 0; this.bhdTerm = 0; this.bhProcessCounter = 0;
      this.normalPubRho = -1; this.maxC1Level = -1; this.maxC1LevelActual = -1;
      this.forkOnW1 = false; this.lastW1 = Infinity; this.bestRes = null;
      this.maxW1 = Infinity; this.bhRewindStatus = 0; this.bhRewindT = 0; this.bhRewindNorm = 0; this.bhRewindDeriv = 0;
      this.milestoneUnlocks = [25, 50, 125, 250, 400, 600];
      this.milestonesMax = [3, 1, 1, 1];
      this.variables = [
        new Variable({ name: "c1", currency: this.rho, cost: new FirstFreeCost(new ExponentialCost(225, Math.pow(2, 0.699))), valueScaling: new StepwisePowerSumValue(2, 8) }),
        new Variable({ name: "c2", currency: this.rho, cost: new ExponentialCost(1500, Math.pow(2, 0.699 * 4)), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "b", currency: this.rho, cost: new VariableBcost(), valueScaling: new LinearValue(0.5) }),
        new Variable({ name: "w1", currency: this.delta, cost: new StepwiseCost(6, new ExponentialCost(12000, Math.pow(100, 1 / 3))), valueScaling: new StepwisePowerSumValue(2, 8, 1) }),
        new Variable({ name: "w2", currency: this.delta, cost: new ExponentialCost(1e5, 10), valueScaling: new ExponentialValue(2) }),
        new Variable({ name: "w3", currency: this.delta, cost: new ExponentialCost("3.16227766017e600", "1e30"), valueScaling: new ExponentialValue(2) }),
      ];

      const isActive = this.strat.startsWith("RZd") || this.strat === "RZSpiralswap";
      const c1Base = this.params.c1StopBase ?? 10;
      const c2Div = this.params.c2StopDiv ?? 2;
      const w1Base = this.params.w1RatioBase ?? 4;
      const bMinT = this.params.bMinT ?? 16;
      if (isActive) {
        this.buyingConditions = [
          () => {
            if (this.normalPubRho !== -1 && this.variables[1].cost > this.normalPubRho - l10(c2Div)) {
              return this.variables[0].cost <= this.normalPubRho - l10(c1Base + (this.variables[0].level % 8));
            }
            const precond = this.normalPubRho === -1 || this.variables[0].cost <= this.normalPubRho - l10(c1Base + (this.variables[0].level % 8));
            const levelCond = this.variables[0].level < this.variables[1].level * 4 + (this.milestones[0] ? 2 : 1);
            return precond && levelCond;
          },
          () => this.normalPubRho === -1 || this.variables[1].cost <= this.normalPubRho - l10(c2Div),
          () => this.t_var >= bMinT,
          () => !this.milestones[2] || (this.variables[3].cost + l10(w1Base + 0.5 * (this.variables[3].level % 8) + 0.0001) < Math.min(this.variables[4].cost, this.variables[5].cost)),
          () => true,
          () => true,
        ];
      } else {
        this.buyingConditions = [
          () => {
            if (this.normalPubRho === -1) return true;
            if (this.maxC1Level === -1) return this.variables[0].cost <= this.normalPubRho - l10(7.3 + 0.8 * (this.variables[0].level % 8));
            return this.variables[0].level < this.maxC1Level;
          },
          () => this.normalPubRho === -1 || this.variables[1].cost <= this.normalPubRho - l10(c2Div),
          () => this.t_var >= bMinT,
          () => true, () => true, () => true,
        ];
      }
      this.variableAvailability = [
        () => true, () => true, () => this.variables[2].level < 6,
        () => this.milestones[1] === 1, () => this.milestones[2] === 1, () => this.milestones[2] === 1,
      ];
      this.pubConditions.push(() => this.curMult > 1000);
      this.updateMilestones();
    }
    getMilestonePriority() {
      const stage = binaryInsertionSearch(this.milestoneUnlocks, Math.max(this.lastPubRho, this.maxRho));
      const originP = [1, 0, 2, 3];
      const periphP = [1, 2, 0, 3];
      if (this.strat === "RZSpiralswap" && stage >= 2 && stage <= 4) return this.zTerm > 1 ? periphP : originP;
      if ((this.strat === "RZMS" || this.strat === "RZdMS") && stage >= 2 && stage <= 4) return this.lastW1 !== Infinity ? originP : periphP;
      return periphP;
    }
    updateBHstatus() {
      if (this.maxW1 === Infinity) {
        if (!this.blackhole) {
          if ((!this.bhAtRecovery && this.t_var > this.targetZero) || (this.bhAtRecovery && this.maxRho >= this.lastPubRho)) {
            if (!this.bhAtRecovery) this.t_var = this.targetZero + 0.01;
            this.blackhole = true;
            this.offGrid = true;
            if (this.recordBuys) {
              this.boughtVars.push({ type: "coast", variable: `Black Hole active (t=${this.t_var.toFixed(2)})`, level: 1, cost: this.maxRho, timeStamp: this.t, symbol: "rho" });
            }
          }
        }
      } else {
        if (this.variables[3].level < this.maxW1) {
          if (this.bhFoundZero) {
            if (this.bhRewindStatus === 0) {
              this.blackhole = false; this.bhSearchingRewind = true; this.bhFoundZero = false;
              this.bhRewindStatus = 1; this.offGrid = true; this.dt = 0.15;
            } else {
              this.bhRewindStatus = 2; this.dt = this.bhRewindT;
            }
          } else if (this.t_var > this.targetZero && !this.blackhole) {
            this.t_var = this.targetZero; this.blackhole = true; this.offGrid = true;
            this.bhSearchingRewind = true; this.bhFoundZero = false;
            if (this.recordBuys) {
              this.boughtVars.push({ type: "coast", variable: `BH Rewind start (t=${this.targetZero.toFixed(2)})`, level: this.maxW1, cost: this.maxRho, timeStamp: this.t, symbol: "rho" });
            }
          }
        } else {
          this.blackhole = true;
          this.bhRewindStatus = 3;
        }
      }
    }
    bhProcess(zResult = null, tmpZ = null) {
      this.offGrid = true;
      this.bhProcessCounter++;
      if (this.bhProcessCounter > 500) throw new Error("BH_NON_CONVERGE");
      const coeff = this.bhProcessCounter < 100 ? 1 : Math.exp(-0.001 * (this.bhProcessCounter - 100));
      if (!zResult) zResult = rzZeta(this.t_var, this.ticks, this.offGrid, rzLookups.zetaLookup);
      if (!tmpZ) tmpZ = rzZeta(this.t_var + 1e-5, this.ticks, this.offGrid, rzLookups.zetaDerivLookup);
      const dNewt = (tmpZ[2] - zResult[2]) * 1e5;
      const bhdt = Math.min(Math.max(-0.5, -zResult[2] / dNewt), 0.375);
      if (this.bhSearchingRewind && this.t_var > 14.5 && bhdt > 0) {
        this.t_var += -Math.min(0.125 / bhdt, 0.125) * coeff;
      } else {
        this.t_var += bhdt * coeff;
        this.bhSearchingRewind = false;
        if (Math.abs(bhdt) < 1e-9) {
          this.bhFoundZero = true;
          const z = rzZeta(this.t_var, this.ticks, this.offGrid, rzLookups.zetaLookup);
          const tz = rzZeta(this.t_var + 1e-5, this.ticks, this.offGrid, rzLookups.zetaDerivLookup);
          const dr = tz[0] - z[0], di = tz[1] - z[1];
          this.bhdTerm = l10(Math.sqrt(dr * dr + di * di) * 1e5);
          this.rCoord = z[0]; this.iCoord = z[1]; this.bhzTerm = Math.abs(z[2]);
        }
      }
    }
    snapZero() { while (!this.bhFoundZero) this.bhProcess(); }
    updateT() {
      if (this.maxW1 !== Infinity && this.variables[3].level < this.maxW1 && this.t_var > this.targetZero - 5 && this.bhRewindStatus < 2) {
        this.offGrid = true; this.dt = 0.15; this.t += this.dt / 1.5;
        if (this.bhRewindStatus === 1) this.bhRewindT += this.dt;
      } else if (this.bhRewindStatus === 2) {
        this.t += this.dt / 1.5;
      } else {
        this.t += this.dt / 1.5;
        this.dt *= this.ddt;
      }
    }
    copy() {
      const s = new RzSim(this.cfg);
      s.copyBaseFrom(this);
      s.delta.value = this.delta.value;
      s.t_var = this.t_var; s.zTerm = this.zTerm; s.rCoord = this.rCoord; s.iCoord = this.iCoord;
      s.targetZero = this.targetZero; s.offGrid = this.offGrid; s.blackhole = this.blackhole;
      s.bhSearchingRewind = this.bhSearchingRewind; s.bhFoundZero = this.bhFoundZero;
      s.forkOnW1 = this.forkOnW1; s.lastW1 = this.lastW1; s.bestRes = this.bestRes;
      s.bhAtRecovery = this.bhAtRecovery; s.bhzTerm = this.bhzTerm; s.bhdTerm = this.bhdTerm;
      s.normalPubRho = this.normalPubRho; s.maxC1Level = this.maxC1Level; s.maxC1LevelActual = this.maxC1LevelActual;
      s.maxW1 = this.maxW1; s.bhRewindStatus = this.bhRewindStatus; s.bhRewindT = this.bhRewindT;
      s.bhRewindNorm = this.bhRewindNorm; s.bhRewindDeriv = this.bhRewindDeriv;
      return s;
    }
    doForkW1() {
      const fork = this.copy();
      fork.lastW1 = this.variables[3].level;
      fork.forkOnW1 = false;
      const res = fork.simulate();
      this.bestRes = getBestResult(this.bestRes, res);
      this.lastW1 = Infinity;
      this.forkOnW1 = false;
    }
    tick() {
      if (!this.blackhole) this.t_var += (this.dt * 0.25) / 1.5;
      const tTerm = l10(this.t_var);
      const bonus = l10(this.dt) + this.totMult;
      const w1Term = this.milestones[1] ? this.variables[3].value : 0;
      const w2Term = this.milestones[2] ? this.variables[4].value : 0;
      const w3Term = this.milestones[2] ? this.variables[5].value : 0;
      const c1Term = this.variables[0].value * rzC1Exp[this.milestones[0]];
      const c2Term = this.variables[1].value;
      const bTerm = this.variables[2].value;
      if (this.bhRewindStatus === 2) {
        this.delta.add(l10(this.bhRewindDeriv) + w1Term + w2Term + w3Term + this.totMult);
        this.rho.add(tTerm + c1Term + c2Term + w1Term + this.totMult + l10(this.bhRewindNorm));
      } else if (!this.bhFoundZero) {
        const z = rzZeta(this.t_var, this.ticks, this.offGrid, rzLookups.zetaLookup);
        if (this.milestones[1]) {
          const tz = rzZeta(this.t_var + 1e-5, this.ticks, this.offGrid, rzLookups.zetaDerivLookup);
          const dr = tz[0] - z[0], di = tz[1] - z[1];
          const derivTerm = l10(Math.sqrt(dr * dr + di * di) * 1e5);
          this.delta.add(derivTerm * bTerm + w1Term + w2Term + w3Term + bonus);
          if (this.bhRewindStatus === 1) this.bhRewindDeriv += this.dt * (Math.sqrt(dr * dr + di * di) * 1e5) ** bTerm;
          if (this.blackhole) {
            if (this.maxW1 === Infinity || this.variables[3].level >= this.maxW1) this.snapZero();
            else this.bhProcess(z, tz);
          }
        }
        this.rCoord = z[0]; this.iCoord = z[1]; this.zTerm = Math.abs(z[2]);
        this.rho.add(tTerm + c1Term + c2Term + w1Term + bonus - l10(this.zTerm / (2 ** bTerm) + 0.01));
        if (this.bhRewindStatus === 1) this.bhRewindNorm += this.dt / (this.zTerm / (2 ** bTerm) + 0.01);
      } else {
        this.delta.add(this.bhdTerm * bTerm + w1Term + w2Term + w3Term + bonus);
        this.rho.add(tTerm + c1Term + c2Term + w1Term + bonus - l10(this.bhzTerm / (2 ** bTerm) + 0.01));
      }
    }
    onVariablePurchased(id) {
      if (id === 2 && this.bhRewindStatus === 2) {
        this.bhRewindT = 0; this.bhRewindNorm = 0; this.bhRewindDeriv = 0;
        this.blackhole = false; this.bhSearchingRewind = true; this.bhFoundZero = false; this.bhRewindStatus = 1;
      } else if (id === 3 && this.strat.includes("MS") && Math.max(this.maxRho, this.lastPubRho) >= 50 && Math.max(this.maxRho, this.lastPubRho) < 400 && this.maxRho >= this.lastPubRho - 7 && this.lastW1 === Infinity && (this.lastPubRho <= 50 || this.maxRho < this.lastPubRho)) {
        this.forkOnW1 = true;
      }
    }
    simulate() {
      const bhSet = new Set(["RZBH", "RZdBH", "RZdBHRewind"]);
      try {
        while (!this.endSimulation()) {
          if (this.t > this.maxPubTimeSec) return this.buildPruned();
          if (!this.ticks && (this.dt !== rzLookups.prevDt || this.ddt !== rzLookups.prevDdt)) {
            rzLookups.prevDt = this.dt; rzLookups.prevDdt = this.ddt;
            rzLookups.zetaLookup = []; rzLookups.zetaDerivLookup = [];
          }
          this.tick();
          this.updateSimStatus();
          if (this.lastPubRho < 600) this.updateMilestones();
          if (this.milestones[3] > 0 && bhSet.has(this.strat)) this.updateBHstatus();
          this.buyVariables();
          if (this.forkOnW1) this.doForkW1();
        }
      } catch (e) {
        if (e.message === "BH_NON_CONVERGE") return this.buildPruned();
        throw e;
      }
      let extra = "";
      if (this.strat.includes("BH")) extra += ` t=${(this.bhAtRecovery ? this.t_var : this.targetZero).toFixed(2)}`;
      if (this.lastW1 !== Infinity) extra += ` w1:${this.lastW1}`;
      if (this.maxW1 !== Infinity) extra += ` w1:${this.maxW1}`;
      this.trimBoughtVars();
      return getBestResult(this.buildResult(extra), this.bestRes);
    }
  }

  function runRzStrat(cfg) {
    const rho = cfg.startTau / 0.4;
    if (cfg.strat.includes("BH") && !cfg.strat.includes("Rewind") && rho >= 600) {
      const isD = cfg.strat.startsWith("RZd");
      const zeroList = isD ? RZD_ZEROS : RZ_ZEROS;
      const s0 = new RzSim(cfg); s0.bhAtRecovery = true;
      let best = s0.simulate();
      const bounds = isD ? RZ_GOODZEROS.rzdIdleBoundaries : RZ_GOODZEROS.rzIdleBHBoundaries;
      let bc = null;
      for (const x of bounds) if (rho <= x.toRho) { bc = x; break; }
      for (const zero of zeroList) {
        if (bc && (zero < bc.from || zero > bc.to)) continue;
        const s1 = new RzSim(cfg); s1.targetZero = zero;
        const r1 = s1.simulate();
        best = getBestResult(best, r1);
        if (isD) {
          const s2 = new RzSim(cfg); s2.targetZero = zero; s2.normalPubRho = s1.pubRho; s2.maxC1LevelActual = s1.variables[0].level;
          best = getBestResult(best, s2.simulate());
        }
      }
      return best;
    } else if (cfg.strat === "RZdBHRewind" && rho >= 600) {
      const s0 = new RzSim(cfg); s0.bhAtRecovery = true;
      let bestNorm = s0.simulate();
      let bc = null;
      for (const x of RZ_GOODZEROS.rzIdleBHBoundaries) if (rho <= x.toRho) { bc = x; break; }
      for (const zero of RZD_ZEROS) {
        if (bc && (zero < bc.from || zero > bc.to)) continue;
        const s1 = new RzSim({ ...cfg, recordBuys: true, needAllBuys: true }); s1.targetZero = zero;
        const r1 = s1.simulate();
        bestNorm = getBestResult(bestNorm, r1);
        const s2 = new RzSim({ ...cfg, recordBuys: true, needAllBuys: true }); s2.targetZero = zero; s2.normalPubRho = s1.pubRho; s2.maxC1LevelActual = s1.variables[0].level;
        bestNorm = getBestResult(bestNorm, s2.simulate());
      }
      let maxW1 = Infinity;
      for (let i = (bestNorm.boughtVars?.length || 0) - 1; i >= 0; i--) {
        if (bestNorm.boughtVars[i].variable === "w1") { maxW1 = bestNorm.boughtVars[i].level; break; }
      }
      if (maxW1 !== Infinity && maxW1 % 6 !== 0) maxW1 += 6 - (maxW1 % 6);
      let rbc = null;
      for (const x of RZ_GOODZEROS.rzRewindBoundaries) if (rho <= x.toRho) { rbc = x; break; }
      let best2 = null;
      for (const extraW1 of [6, 12]) {
        for (const rp of RZ_GOODZEROS.rzRewind) {
          if (rbc && (rp < rbc.from || rp > rbc.to)) continue;
          const s1 = new RzSim(cfg); s1.targetZero = rp; s1.maxW1 = maxW1 + extraW1;
          best2 = getBestResult(best2, s1.simulate());
          const s2 = new RzSim(cfg); s2.targetZero = rp; s2.maxW1 = maxW1 + extraW1; s2.normalPubRho = s1.pubRho; s2.maxC1LevelActual = s1.variables[0].level;
          best2 = getBestResult(best2, s2.simulate());
        }
      }
      return best2 || bestNorm;
    } else {
      const s1 = new RzSim(cfg);
      let best = s1.simulate();
      const s2 = new RzSim(cfg); s2.normalPubRho = s1.pubRho; s2.maxC1Level = s1.variables[0].level - 14; s2.maxC1LevelActual = s1.variables[0].level;
      best = getBestResult(best, s2.simulate());
      const s3 = new RzSim(cfg); s3.normalPubRho = s1.pubRho; s3.maxC1Level = s1.variables[0].level - 15;
      best = getBestResult(best, s3.simulate());
      return best;
    }
  }

  const rzModule = {
    id: "RZ",
    name: "RZ — Riemann Zeta Function",
    tauFactor: 0.4,
    defaultStartTau: 0,
    defaultTargetTau: 600,
    benchmarkLabel: "53d03h45m",
    rhoToTau(rho) { return rho * 0.4; },
    tauToRho(tau) { return tau / 0.4; },
    getDefaultParams() { return { c1StopBase: 10, c2StopDiv: 2.0, w1RatioBase: 4.0, bMinT: 16, bhMode: "full" }; },
    getSeedParamsList() {
      return [
        { c1StopBase: 10, c2StopDiv: 2.0, w1RatioBase: 4.0, bMinT: 16, bhMode: "full" },
        { c1StopBase: 8, c2StopDiv: 1.8, w1RatioBase: 3.5, bMinT: 14, bhMode: "full" },
        { c1StopBase: 12, c2StopDiv: 2.5, w1RatioBase: 4.5, bMinT: 18, bhMode: "full" },
        { c1StopBase: 10, c2StopDiv: 2.0, w1RatioBase: 4.0, bMinT: 16, bhMode: "fast" },
      ];
    },
    getParamSpace() {
      return [
        { key: "c1StopBase", type: "number", min: 6, max: 16, step: 1 },
        { key: "c2StopDiv", type: "number", min: 1.2, max: 3.5, step: 0.2 },
        { key: "w1RatioBase", type: "number", min: 2.5, max: 6.5, step: 0.5 },
        { key: "bMinT", type: "int", min: 10, max: 22, step: 2 },
        { key: "bhMode", type: "choice", choices: ["full", "fast"] },
      ];
    },
    getEffectiveParamsKey(p) { return JSON.stringify(p); },
    formatParamsSummary(p) { return `RZ BH(c1Stop=${p.c1StopBase}, c2Div=${p.c2StopDiv}, w1Ratio=${p.w1RatioBase}, bMinT=${p.bMinT}, BH=${p.bhMode === "full" ? "Rewind" : "Fast"})`; },
    createInitialState(startTau = 0) { return { tau: startTau, elapsedSec: 0, pubCount: 0 }; },
    simulateOnePub(state, params, simConfig) {
      const rho = state.tau / 0.4;
      const strats = [];
      if (rho >= 600) {
        strats.push("RZdBH");
        if (params.bhMode !== "fast" && rho >= 860 && rho <= 3000) strats.push("RZdBHRewind");
      } else {
        strats.push("RZd");
        if (rho >= 45 && rho < 400) strats.push("RZdMS", "RZSpiralswap");
      }
      let best = null;
      for (const st of strats) {
        const r = runRzStrat({ ...simConfig, startTau: state.tau, params, strat: st });
        best = getBestResult(best, r);
      }
      best.nextState = { tau: best.endTau, elapsedSec: state.elapsedSec + best.pubTime, pubCount: state.pubCount + 1 };
      return best;
    },
  };



  return rzModule;
}
