// Shared simulation math, cost/value models, table decoder, and TraditionalTheoryBase.
// Based on exponential-developers/sim-3.0 (dt = 1.5, ddt = 1.0001).

export function createCore(CODED_TABLES) {
  const l10 = Math.log10;
  const l2 = Math.log2;

  function add2(v1, v2) {
    const max = v1 > v2 ? v1 : v2;
    const min = v1 > v2 ? v2 : v1;
    return max !== -Infinity ? max + l10(1 + 10 ** (min - max)) : max;
  }

  function add(...vals) {
    if (vals.length === 0) return -Infinity;
    if (vals.length === 1) return vals[0];
    let s = add2(vals[0], vals[1]);
    for (let i = 2; i < vals.length; i++) s = add2(s, vals[i]);
    return s;
  }

  function subtract(v1, v2) {
    const max = v1 > v2 ? v1 : v2;
    const min = v1 > v2 ? v2 : v1;
    return max !== -Infinity ? max + l10(1 - 10 ** (min - max)) : max;
  }

  function parseLog10String(num) {
    const split = num.split("e");
    return Number(split[1]) + l10(Math.max(1, Number(split[0])));
  }

  function parseValue(val) {
    if (val === "Infinity") throw new Error("Infinity");
    if (val === "0") return -Infinity;
    if (/[e]/.test(val)) return parseLog10String(val);
    return l10(Number(val));
  }

  function binaryInsertionSearch(arr, target) {
    if (arr.length === 0 || target < arr[0]) return 0;
    let l = 0, r = arr.length - 1;
    while (l < r) {
      const m = Math.ceil((l + r) / 2);
      if (arr[m] <= target) l = m;
      else r = m - 1;
    }
    return l + 1;
  }

  function round(number, decimals) {
    const factor = 10 ** decimals;
    return Math.round(number * factor) / factor;
  }

  function getR9multiplier(sigma) {
    const s = Math.max(0, Number(sigma) || 0);
    return l10((s / 20) ** (s < 65 ? 0 : s < 75 ? 1 : s < 85 ? 2 : 3));
  }

  function adds(...values) {
    if (values.length === 0) return { isNegative: false, value: -Infinity };
    const result = typeof values[0] === "number" ? { isNegative: false, value: values[0] } : { ...values[0] };
    if (values.length === 1) return result;
    for (let i = 1; i < values.length; i++) {
      const adder = typeof values[i] === "number" ? { isNegative: false, value: values[i] } : values[i];
      if (result.isNegative === adder.isNegative) {
        result.value = add2(result.value, adder.value);
      } else {
        result.isNegative = adder.isNegative ? adder.value > result.value : result.value > adder.value;
        result.value = subtract(result.value, adder.value);
      }
    }
    return result;
  }

  function muls(...values) {
    if (values.length === 0) return { isNegative: false, value: 0 };
    const result = typeof values[0] === "number" ? { isNegative: false, value: values[0] } : { ...values[0] };
    if (values.length === 1) return result;
    for (let i = 1; i < values.length; i++) {
      const adder = typeof values[i] === "number" ? { isNegative: false, value: values[i] } : values[i];
      result.value += adder.value;
      if (adder.isNegative) result.isNegative = !result.isNegative;
    }
    return result;
  }

  function mulm1(value) {
    const result = typeof value === "number" ? { isNegative: false, value } : { ...value };
    result.isNegative = !result.isNegative;
    return result;
  }

  function logToExp(num, dec = 2) {
    if (!Number.isFinite(num)) return String(num);
    if (num <= -1e9) return "0";
    const wholePart = Math.floor(num);
    const fractionalPart = num - wholePart;
    const frac1 = round(10 ** fractionalPart, dec);
    return frac1 >= 10
      ? `${(frac1 / 10).toFixed(dec)}e${wholePart + 1}`
      : `${frac1.toFixed(dec)}e${wholePart}`;
  }

  function formatNumber(value, precision = 5) {
    if (!Number.isFinite(value) || value === 0) return "0";
    return Number(value).toPrecision(precision).replace(/[+]/, "");
  }

  function convertTimeSim30(secs, showSecIfShort = false) {
    if (!Number.isFinite(secs)) return "Infinity";
    const s = Math.max(0, Math.floor(secs));
    if (showSecIfShort && s < 60) return `00h00m${String(s).padStart(2, "0")}s`;
    const mins = Math.floor((s / 60) % 60);
    const hrs = Math.floor((s / 3600) % 24);
    const days = Math.floor((s / 86400) % 365);
    const years = Math.floor(s / 31536000);
    let result = "";
    if (years > 0) result += `${years}y`;
    if (days > 0) result += `${days}d`;
    result += `${String(hrs).padStart(2, "0")}h`;
    if (years === 0) result += `${String(mins).padStart(2, "0")}m`;
    return result;
  }

  function formatTimeJp(secs) {
    if (!Number.isFinite(secs)) return "-";
    const neg = secs < 0;
    const total = Math.floor(Math.abs(secs));
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const parts = [];
    if (d > 0) parts.push(`${d}d`);
    if (d > 0 || h > 0) parts.push(`${String(h).padStart(2, "0")}h`);
    parts.push(`${String(m).padStart(2, "0")}m`);
    if (d === 0 && h === 0) parts.push(`${String(s).padStart(2, "0")}s`);
    return (neg ? "-" : "") + parts.join(" ");
  }

  function getLastLevel(varName, boughtVars) {
    for (let i = boughtVars.length - 1; i >= 0; i--) {
      if (boughtVars[i].type === "buy" && boughtVars[i].variable === varName) {
        return boughtVars[i].level;
      }
    }
    return 0;
  }

  const factorialCache = [0];
  function getFactorial(n) {
    while (factorialCache.length <= n) {
      factorialCache.push(l10(factorialCache.length) + factorialCache[factorialCache.length - 1]);
    }
    return factorialCache[n];
  }

  function mergeSortedLists(a, b) {
    const out = [];
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] <= b[j]) out.push(a[i++]);
      else out.push(b[j++]);
    }
    while (i < a.length) out.push(a[i++]);
    while (j < b.length) out.push(b[j++]);
    return out;
  }

  function getBestResult(res1, res2) {
    if (!res1 || res1.pruned) return res2;
    if (!res2 || res2.pruned) return res1;
    return res1.tauH >= res2.tauH ? res1 : res2;
  }

  // ---- Pub Table Decoders (exact sim-3.0 ptDecode.ts) ----
  async function decompressBase64Deflate(b64str) {
    const binaryString = atob(b64str);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
    const stream = new Response(bytes).body;
    const ds = stream.pipeThrough(new DecompressionStream("deflate"));
    return await new Response(ds).arrayBuffer();
  }

  function decodeAtOffset(buf, offset, numLen) {
    let res = 0;
    for (let i = 0; i < numLen; i++) res = (res << 8) | buf.getUint8(offset + i);
    return res;
  }

  async function ptDecodeFormat1(table) {
    let { t: raw, s: step, sz: numLen, d: deltaFloor, i: initial, b: boundary, s2: step2 } = table;
    const decompressed = await decompressBase64Deflate(raw);
    let numsPerItem = 2;
    if (step >= 0.1 && parseFloat(step.toFixed(1)) === parseFloat(step.toFixed(2))) numsPerItem = 1;
    const revKeys = {};
    const preTable = {};
    let curKey = 0.0;
    const view = new DataView(decompressed);
    const codedPt = [];
    for (let off = 0; off < decompressed.byteLength; off += numLen) {
      codedPt.push(decodeAtOffset(view, off, numLen));
    }
    let prevVal = initial;
    for (let i = 0; i < codedPt.length; i++) {
      const data = codedPt[i] + prevVal + deltaFloor;
      prevVal = data;
      const key = curKey.toFixed(numsPerItem);
      revKeys[i] = key;
      preTable[key] = data;
      if (key === boundary && step2) step = step2;
      if (i === codedPt.length - 1) preTable[key] = 0;
      curKey += step;
    }
    const res = {};
    for (const x in preTable) res[x] = revKeys[preTable[x]];
    return res;
  }

  async function ptDecodeFormat2(table) {
    const { t: raw, s: offset, sz: numLen, i: initial, d: deltaFloor } = table;
    const decompressed = await decompressBase64Deflate(raw);
    const view = new DataView(decompressed);
    let ctr = offset;
    const res = {};
    let prevVal = initial;
    for (let i = 0; i < decompressed.byteLength; i += numLen) {
      res[ctr] = decodeAtOffset(view, i, numLen) + prevVal + deltaFloor;
      prevVal = res[ctr];
      ctr++;
    }
    return res;
  }

  function prepareTable(rawTable, suffix) {
    const t = {};
    for (const k in rawTable) t[k + suffix] = rawTable[k] + suffix;
    return t;
  }

  const DECODED_TABLES = { ready: false, WSP_ACTIVE: null, EF: null, CSR2: null, BaP: null, FI: null, FP: null, FP_EXT: null, MF_PASSIVE: null, MF_ACTIVE: null, T5: null };
  let decodePromise = null;

  async function ensureTablesDecoded() {
    if (DECODED_TABLES.ready) return DECODED_TABLES;
    if (!decodePromise) {
      decodePromise = (async () => {
        const [wspRaw, ef, csr2, bap, fiRaw, fp, fpExt, mfPassRaw, mfActRaw, t5Raw] = await Promise.all([
          ptDecodeFormat1(CODED_TABLES.WSP_ACTIVE),
          ptDecodeFormat2(CODED_TABLES.EF),
          ptDecodeFormat2(CODED_TABLES.CSR2),
          ptDecodeFormat1(CODED_TABLES.BaP),
          ptDecodeFormat1(CODED_TABLES.FI),
          ptDecodeFormat2(CODED_TABLES.FP),
          ptDecodeFormat2(CODED_TABLES.FP_EXT),
          ptDecodeFormat1(CODED_TABLES.MF_PASSIVE),
          ptDecodeFormat1(CODED_TABLES.MF_ACTIVE),
          ptDecodeFormat1(CODED_TABLES.T5),
        ]);
        DECODED_TABLES.WSP_ACTIVE = prepareTable(wspRaw, "000");
        DECODED_TABLES.EF = ef;
        DECODED_TABLES.CSR2 = csr2;
        DECODED_TABLES.BaP = bap;
        DECODED_TABLES.FI = prepareTable(fiRaw, "000");
        DECODED_TABLES.FP = fp;
        DECODED_TABLES.FP_EXT = fpExt;
        DECODED_TABLES.MF_PASSIVE = prepareTable(mfPassRaw, "00");
        DECODED_TABLES.MF_ACTIVE = prepareTable(mfActRaw, "00");
        DECODED_TABLES.T5 = prepareTable(t5Raw, "00");
        DECODED_TABLES.ready = true;
        return DECODED_TABLES;
      })();
    }
    return decodePromise;
  }

  // ---- Core Primitives (sim-3.0 compatible) ----
  class Currency {
    constructor(symbol = "rho") { this.value = -Infinity; this.symbol = symbol; }
    add(toAdd) { this.value = add2(this.value, toAdd); }
    subtract(toSub) { this.value = subtract(this.value, toSub); }
    copy() { const c = new Currency(this.symbol); c.value = this.value; return c; }
  }

  class ExponentialCost {
    constructor(base, costInc, log2 = false) {
      this.cost = parseValue(String(base));
      this.costInc = parseValue(String(costInc));
      if (log2) this.costInc = l10(2) * 10 ** this.costInc;
    }
    getCost(level) { return this.cost + this.costInc * level; }
    copy() {
      const c = Object.create(ExponentialCost.prototype);
      c.cost = this.cost; c.costInc = this.costInc;
      return c;
    }
  }

  class FirstFreeCost {
    constructor(trueCost) { this.trueCost = trueCost; }
    getCost(level) { return level === 0 ? this.trueCost.getCost(0) : this.trueCost.getCost(level - 1); }
    copy() { return new FirstFreeCost(this.trueCost.copy()); }
  }

  class CompositeCost {
    constructor(cutoff, c1, c2) { this.cutoff = cutoff; this.c1 = c1; this.c2 = c2; }
    getCost(level) { return level < this.cutoff ? this.c1.getCost(level) : this.c2.getCost(level - this.cutoff); }
    copy() { return new CompositeCost(this.cutoff, this.c1.copy(), this.c2.copy()); }
  }

  class StepwiseCost {
    constructor(stepLength, cost) { this.stepLength = stepLength; this.cost = cost; }
    getCost(level) { return this.cost.getCost(Math.floor(level / this.stepLength)); }
    copy() { return new StepwiseCost(this.stepLength, this.cost.copy()); }
  }

  class VariableBcost {
    getCost(level) { return [15, 45, 360, 810, 1050, 1200][level]; }
    copy() { return new VariableBcost(); }
  }

  class VariableSValue {
    getS(level) {
      const cutoffs = [32, 39];
      if (level < cutoffs[0]) return 1 + level * 0.15;
      if (level < cutoffs[1]) return this.getS(cutoffs[0] - 1) + 0.15 + (level - cutoffs[0]) * 0.2;
      return this.getS(cutoffs[1] - 1) + 0.2 + (level - cutoffs[1]) * 0.15;
    }
    computeNewValue(_prev, lvl) { return this.getS(lvl + 1); }
    recomputeValue(lvl) { return this.getS(lvl); }
    copy() { return new VariableSValue(); }
  }

  class StepwisePowerSumValue {
    constructor(base = 2, length = 10, offset = 0) {
      this.base = base; this.length = length; this.offset = offset;
    }
    computeNewValue(prevValue, currentLevel) {
      return add2(prevValue, l10(this.base) * Math.floor(currentLevel / this.length));
    }
    recomputeValue(level) {
      if (level === 0) return l10(this.offset);
      const intPart = Math.floor(level / this.length);
      const modPart = level - intPart * this.length;
      const d = this.length / (this.base - 1);
      const subPart = subtract(l10(d + modPart) + l10(this.base) * intPart, l10(d));
      return this.offset !== -Infinity ? add2(l10(this.offset), subPart) : subPart;
    }
    copy() { return new StepwisePowerSumValue(this.base, this.length, this.offset); }
  }

  class ExponentialValue {
    constructor(power = 2) { this.power = power; }
    computeNewValue(_prev, lvl) { return l10(this.power) * (lvl + 1); }
    recomputeValue(lvl) { return l10(this.power) * lvl; }
    copy() { return new ExponentialValue(this.power); }
  }

  class LinearValue {
    constructor(power = 10, offset = 0) { this.power = power; this.offset = offset; }
    computeNewValue(_prev, lvl) { return this.offset + this.power * (lvl + 1); }
    recomputeValue(lvl) { return this.offset + this.power * lvl; }
    copy() { return new LinearValue(this.power, this.offset); }
  }

  class Variable {
    constructor(data) {
      this.data = data;
      this.currency = data.currency;
      this.name = data.name;
      this.valueScaling = data.valueScaling;
      this.originalCap = Infinity;
      this.startCapAt = Infinity;
      this.shouldBuy = true;
      this.shouldFork = false;
      this.init();
    }
    init() {
      this.level = this.data.level ?? 0;
      this.cost = this.data.cost.getCost(this.level);
      this.value = this.valueScaling.recomputeValue(this.level);
      if (this.data.cost instanceof FirstFreeCost && this.level === 0) this.buy();
    }
    setOriginalCap(cap) { this.originalCap = cap; }
    configureCap(delta) { this.startCapAt = Math.max(1, this.originalCap - delta); }
    coastingCapReached() { return this.level >= this.startCapAt; }
    stopBuying() { this.shouldBuy = false; }
    aboveOriginalCap() { return this.level > this.originalCap; }
    prepareExtraForCap(lastLevel) { return lastLevel > 0 ? ` ${this.name}:${lastLevel}` : ""; }
    buy() {
      this.value = this.valueScaling.computeNewValue(this.value, this.level);
      this.level++;
      this.cost = this.data.cost.getCost(this.level);
    }
    reCalculate() { this.value = this.valueScaling.recomputeValue(this.level); }
    reset() { this.init(); }
    getCostForLevel(lvl) { return this.data.cost.getCost(lvl); }
    getCostForLevels(from, to) {
      let total = this.getCostForLevel(from);
      for (let i = from + 1; i < to; i++) total = add2(total, this.getCostForLevel(i));
      return total;
    }
    copy(currency) {
      const c = Object.create(Variable.prototype);
      c.data = { ...this.data, currency: currency ?? this.currency, cost: this.data.cost.copy(), valueScaling: this.valueScaling.copy() };
      c.currency = c.data.currency;
      c.name = this.name;
      c.valueScaling = c.data.valueScaling;
      c.level = this.level;
      c.cost = this.cost;
      c.value = this.value;
      c.originalCap = this.originalCap;
      c.startCapAt = this.startCapAt;
      c.shouldBuy = this.shouldBuy;
      c.shouldFork = this.shouldFork;
      return c;
    }
  }

  // ---- Common TraditionalTheoryBase (sim-3.0 compatible + MS auto-logging) ----
  class TraditionalTheoryBase {
    constructor(cfg) {
      this.theoryId = cfg.theoryId;
      this.strat = cfg.strat;
      this.params = cfg.params;
      this.tauFactor = cfg.tauFactor;
      this.multExponent = cfg.multExponent;
      this.multFactor = cfg.multFactor ?? 0;
      this.r9Affected = Boolean(cfg.r9Affected);
      this.sigma = Math.max(0, Number(cfg.sigma) || 0);
      this.pubUnlockRho = cfg.pubUnlockRho ?? 1;

      this.startTau = cfg.startTau;
      this.lastPubRho = cfg.startTau / this.tauFactor;
      this.rhoCap = cfg.targetTau / this.tauFactor;
      this.totMult = this.getTotMultFromRho(this.lastPubRho);

      this.dt = cfg.dt ?? 1.5;
      this.ddt = cfg.ddt ?? 1.0001;
      this.t = 0;
      this.ticks = 0;
      this.maxPubTimeSec = cfg.maxPubTimeSec ?? Infinity;
      this.maxTicks = cfg.maxTicksPerPub ?? 2000000;
      this.recordBuys = cfg.recordBuys ?? false;
      this.boughtVarsDelta = cfg.boughtVarsDelta ?? 5;
      this.needAllBuys = cfg.needAllBuys ?? false;

      this.rho = new Currency("rho");
      this.maxRho = 0;
      this.pubRho = 0;
      this.pubT = 0;
      this.tauH = 0;
      this.maxTauH = 0;
      this.curMult = 0;

      this.variables = [];
      this.boughtVars = [];
      this.milestones = [];
      this.milestonesMax = [];
      this.milestoneUnlocks = [];
      this.milestoneUnlockSteps = -1;
      this.prevMilestones = null;
      this.prevMilestoneSum = -1;

      this.forcedPubConditions = [() => this.pubRho >= this.pubUnlockRho];
      this.pubConditions = [() => this.maxRho >= this.rhoCap];
      this.simEndConditions = [() => this.t > this.pubT * 2];
      this.doSimEndConditions = () => true;
      this.bestForkRes = null;
      this.cfg = cfg;
    }

    getTotMultFromRho(rho) {
      if (rho < this.pubUnlockRho) return 0;
      const r9 = this.r9Affected ? getR9multiplier(this.sigma) : 0;
      return Math.max(0, rho * this.tauFactor * this.multExponent + this.multFactor + r9);
    }

    copyBaseFrom(other) {
      this.dt = other.dt;
      this.ddt = other.ddt;
      this.t = other.t;
      this.ticks = other.ticks;
      this.rho.value = other.rho.value;
      this.maxRho = other.maxRho;
      this.pubRho = other.pubRho;
      this.pubT = other.pubT;
      this.tauH = other.tauH;
      this.maxTauH = other.maxTauH;
      this.curMult = other.curMult;
      this.variables = other.variables.map((v, i) => v.copy(this.variables[i].currency));
      this.boughtVars = other.boughtVars.slice();
      this.milestones = other.milestones.slice();
      this.milestonesMax = other.milestonesMax.slice();
      this.prevMilestones = other.prevMilestones ? other.prevMilestones.slice() : null;
      this.prevMilestoneSum = other.prevMilestoneSum;
      this.bestForkRes = other.bestForkRes;
    }

    endSimulation() {
      if (this.ticks >= this.maxTicks) return true;
      return (
        this.forcedPubConditions.every((c) => c()) &&
        (this.pubConditions.some((c) => c()) ||
          (this.doSimEndConditions() && this.simEndConditions.some((c) => c())))
      );
    }

    updateT() {
      this.t += this.dt / 1.5;
      this.dt *= this.ddt;
    }

    updateSimStatus() {
      if (this.rho.value > this.maxRho) this.maxRho = this.rho.value;
      this.updateT();

      this.tauH = (this.maxRho * this.tauFactor - this.startTau) / (this.t / 3600);
      if (
        this.maxTauH < this.tauH ||
        !this.forcedPubConditions.every((c) => c()) ||
        this.pubConditions.some((c) => c())
      ) {
        this.maxTauH = this.tauH;
        this.pubT = this.t;
        this.pubRho = this.maxRho;
      }
      this.curMult = 10 ** (this.getTotMultFromRho(this.maxRho) - this.totMult);
      this.ticks++;
    }

    updateMilestones() {
      const rho = Math.max(this.maxRho, this.lastPubRho);
      const priority = this.getMilestonePriority();
      let count =
        this.milestoneUnlockSteps > 0
          ? Math.floor(rho / this.milestoneUnlockSteps)
          : binaryInsertionSearch(this.milestoneUnlocks, rho);
      const next = new Array(this.milestonesMax.length).fill(0);
      let sum = 0;
      for (let i = 0; i < priority.length; i++) {
        const idx = priority[i];
        while (next[idx] < this.milestonesMax[idx] && count > 0) {
          next[idx]++;
          sum++;
          count--;
        }
      }
      // Detect Milestone Swap (same total milestone count, different distribution!)
      if (this.recordBuys && this.t > 0 && this.prevMilestones !== null && sum === this.prevMilestoneSum) {
        let changed = false;
        for (let i = 0; i < next.length; i++) {
          if (next[i] !== this.prevMilestones[i]) { changed = true; break; }
        }
        if (changed) {
          this.boughtVars.push({
            type: "ms",
            variable: `MS [${this.prevMilestones.join(",")}] → [${next.join(",")}]`,
            level: sum,
            cost: this.rho.value > -1e9 ? this.rho.value : this.maxRho,
            timeStamp: this.t,
            symbol: "rho",
          });
        }
      }
      this.milestones = next;
      this.prevMilestones = next.slice();
      this.prevMilestoneSum = sum;
    }

    recordPurchase(variable) {
      if (this.needAllBuys || (this.recordBuys && this.maxRho + this.boughtVarsDelta > this.lastPubRho)) {
        this.boughtVars.push({
          type: "buy",
          variable: variable.name,
          level: variable.level + 1,
          cost: variable.cost,
          timeStamp: this.t,
          symbol: (variable.currency ?? this.rho).symbol,
        });
      }
    }

    extraBuyingCondition(_id) { return true; }
    onVariablePurchased(_id) {}
    onAnyVariablePurchased() {}

    buyVariablesFork() {
      let bought = false;
      for (let i = this.variables.length - 1; i >= 0; i--) {
        const v = this.variables[i];
        const currency = v.currency ?? this.rho;
        while (currency.value > v.cost && this.buyingConditions[i]() && this.variableAvailability[i]() && this.extraBuyingCondition(i)) {
          if (!this.confirmPurchase(i)) break;
          this.recordPurchase(v);
          currency.subtract(v.cost);
          v.buy();
          bought = true;
          this.onVariablePurchased(i);
        }
      }
      if (bought) this.onAnyVariablePurchased();
    }

    buyVariables() {
      let bought = false;
      for (let i = this.variables.length - 1; i >= 0; i--) {
        const cur = this.variables[i].currency;
        while (
          cur.value > this.variables[i].cost &&
          this.buyingConditions[i]() &&
          this.variableAvailability[i]() &&
          this.extraBuyingCondition(i)
        ) {
          this.recordPurchase(this.variables[i]);
          cur.subtract(this.variables[i].cost);
          this.variables[i].buy();
          bought = true;
          this.onVariablePurchased(i);
        }
      }
      if (bought) this.onAnyVariablePurchased();
    }

    buyVariablesWeight() {
      let bought = false;
      while (true) {
        const rawCost = this.variables.map((v) => v.cost);
        const weights = this.getVariableWeights();
        let minCost = Number.MAX_VALUE;
        let minIdx = -1;
        for (let i = this.variables.length - 1; i >= 0; i--) {
          if (rawCost[i] + weights[i] < minCost && this.variableAvailability[i]()) {
            minCost = rawCost[i] + weights[i];
            minIdx = i;
          }
        }
        if (minIdx !== -1 && rawCost[minIdx] < this.variables[minIdx].currency.value) {
          this.variables[minIdx].currency.subtract(this.variables[minIdx].cost);
          this.recordPurchase(this.variables[minIdx]);
          this.variables[minIdx].buy();
          bought = true;
          this.onVariablePurchased(minIdx);
        } else break;
      }
      if (bought) this.onAnyVariablePurchased();
    }

    buyVariablesFork() {
      let bought = false;
      for (let i = this.variables.length - 1; i >= 0; i--) {
        const cur = this.variables[i].currency;
        while (
          cur.value > this.variables[i].cost &&
          this.buyingConditions[i]() &&
          this.variableAvailability[i]() &&
          this.extraBuyingCondition(i)
        ) {
          const ok = this.confirmPurchase(i);
          if (!ok) break;
          this.recordPurchase(this.variables[i]);
          cur.subtract(this.variables[i].cost);
          this.variables[i].buy();
          bought = true;
          this.onVariablePurchased(i);
        }
      }
      if (bought) this.onAnyVariablePurchased();
    }

    doForkVariable(id) {
      this.variables[id].shouldFork = false;
      const fork = this.copy();
      fork.variables[id].stopBuying();
      const res = fork.simulate();
      this.bestForkRes = getBestResult(res, this.bestForkRes);
    }

    trimBoughtVars() {
      while (this.boughtVars.length && this.boughtVars[this.boughtVars.length - 1].timeStamp > this.pubT) {
        this.boughtVars.pop();
      }
    }

    buildResult(stratExtra = "") {
      const endTau = this.pubRho * this.tauFactor;
      const pubMulti = 10 ** (this.getTotMultFromRho(this.pubRho) - this.totMult);
      return {
        pruned: false,
        startTau: this.startTau,
        startRho: this.lastPubRho,
        endTau,
        pubRho: this.pubRho,
        deltaTau: endTau - this.startTau,
        pubMulti,
        pubTime: this.pubT,
        tauH: this.maxTauH,
        ticks: this.ticks,
        stratLabel: `${this.strat}${stratExtra}`,
        boughtVars: this.boughtVars,
      };
    }

    buildPruned() {
      return { pruned: true, pubTime: this.t, startTau: this.startTau, startRho: this.lastPubRho, endTau: this.startTau, pubRho: this.maxRho, deltaTau: 0, pubMulti: 1, tauH: 0, ticks: this.ticks, stratLabel: this.strat, boughtVars: [] };
    }
  }


  return {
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
  };
}
