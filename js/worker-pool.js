// Parallel Web Worker pool (ES Module workers) with Force Stop (abort) and main-thread fallback.
import { ENGINE } from "./engine/index.js";

export class BrowserWorkerPool {
  constructor(numWorkers) {
    this.numWorkers = numWorkers;
    this.workers = [];
    this.usingWorkers = false;
    this._pendingRejects = new Set();
    this.init(numWorkers);
  }

  abort() {
    const err = new Error("ABORTED");
    err.isAbort = true;
    for (const rej of this._pendingRejects) {
      try { rej(err); } catch (_e) {}
    }
    this._pendingRejects.clear();
    this.terminate();
  }

  init(numWorkers) {
    this.terminate();
    this.numWorkers = Math.max(1, numWorkers);
    if (typeof Worker === "undefined") return;
    try {
      const workerUrl = new URL("./worker.js", import.meta.url);
      for (let i = 0; i < this.numWorkers; i++) {
        this.workers.push(new Worker(workerUrl, { type: "module" }));
      }
      this.usingWorkers = true;
    } catch (_err) {
      this.terminate();
      this.usingWorkers = false;
    }
  }

  async runGuide(theoryId, params, startTau, endTau, boughtVarsDelta, singlePub = false, sigma = 0) {
    if (this.usingWorkers && this.workers.length > 0) {
      try {
        return await new Promise((resolve, reject) => {
          const w = this.workers[0];
          this._pendingRejects.add(reject);
          const cleanup = () => { this._pendingRejects.delete(reject); };
          const onMsg = (e) => { cleanup(); w.removeEventListener("error", onErr); resolve(e.data.result); };
          const onErr = (err) => { cleanup(); w.removeEventListener("message", onMsg); reject(err); };
          w.addEventListener("message", onMsg, { once: true });
          w.addEventListener("error", onErr, { once: true });
          w.postMessage({ type: "guide", theoryId, params, startTau, endTau, boughtVarsDelta, singlePub, sigma });
        });
      } catch (err) {
        if (err && err.isAbort) throw err;
        this.terminate();
        this.usingWorkers = false;
      }
    }
    await ENGINE.ensureTablesDecoded();
    await new Promise((r) => setTimeout(r, 15));
    return singlePub
      ? ENGINE.runSinglePub(theoryId, params, {
          startTau, dt: 1.5, ddt: 1.0001, recordGuide: true, boughtVarsDelta, sigma,
        })
      : ENGINE.runContinuousChain(theoryId, params, {
          startTau, endTau, dt: 1.5, ddt: 1.0001, recordGuide: true, boughtVarsDelta, sigma,
        });
  }

  async runBatch(payload, tasks) {
    if (tasks.length === 0) return [];
    if (this.usingWorkers && this.workers.length > 0) {
      try {
        const n = Math.min(this.workers.length, tasks.length);
        const chunks = Array.from({ length: n }, () => []);
        for (let i = 0; i < tasks.length; i++) chunks[i % n].push(tasks[i]);
        const promises = chunks.map((chunk, idx) => new Promise((resolve, reject) => {
          const w = this.workers[idx];
          this._pendingRejects.add(reject);
          const cleanup = () => { this._pendingRejects.delete(reject); };
          const onMsg = (e) => { cleanup(); w.removeEventListener("error", onErr); resolve(e.data.results); };
          const onErr = (err) => { cleanup(); w.removeEventListener("message", onMsg); reject(err); };
          w.addEventListener("message", onMsg, { once: true });
          w.addEventListener("error", onErr, { once: true });
          w.postMessage({ type: "batch", ...payload, tasks: chunk });
        }));
        const all = await Promise.all(promises);
        return all.flat();
      } catch (err) {
        if (err && err.isAbort) throw err;
        this.terminate();
        this.usingWorkers = false;
      }
    }
    await ENGINE.ensureTablesDecoded();
    const results = [];
    for (const t of tasks) {
      await new Promise((r) => setTimeout(r, 0));
      const res = payload.singlePub
        ? ENGINE.runSinglePub(payload.theoryId, t.params, {
            startTau: payload.startTau, dt: payload.dt, ddt: payload.ddt, recordGuide: false, sigma: payload.sigma ?? 0,
          })
        : ENGINE.runContinuousChain(payload.theoryId, t.params, {
            startTau: payload.startTau, endTau: payload.endTau, dt: payload.dt, ddt: payload.ddt,
            recordGuide: false, sigma: payload.sigma ?? 0, prune: t.forceNoPrune ? null : payload.prune,
          });
      results.push({
        id: t.id, params: t.params, completed: res.completed, pruned: res.pruned,
        totalTimeSec: res.totalTimeSec, pubCount: res.pubCount, checkpoints: res.checkpoints,
        tauH: res.tauH || 0, deltaTau: res.deltaTau || 0, pubRho: res.pubRho || 0, pubMulti: res.pubMulti || 1,
      });
    }
    return results;
  }

  terminate() {
    for (const w of this.workers) {
      try { w.terminate(); } catch (_e) {}
    }
    this.workers = [];
  }
}
