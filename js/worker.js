// ES Module Web Worker for parallel strategy evaluation & guide generation.
import { ENGINE } from "./engine/index.js";

self.onmessage = async function (e) {
  await ENGINE.ensureTablesDecoded();
  const msg = e.data;
  if (msg.type === "guide") {
    const res = msg.singlePub
      ? ENGINE.runSinglePub(msg.theoryId, msg.params, {
          startTau: msg.startTau,
          dt: 1.5,
          ddt: 1.0001,
          recordGuide: true,
          boughtVarsDelta: msg.boughtVarsDelta,
          sigma: msg.sigma ?? 0,
        })
      : ENGINE.runContinuousChain(msg.theoryId, msg.params, {
          startTau: msg.startTau,
          endTau: msg.endTau,
          dt: 1.5,
          ddt: 1.0001,
          recordGuide: true,
          boughtVarsDelta: msg.boughtVarsDelta,
          sigma: msg.sigma ?? 0,
        });
    self.postMessage({ type: "guide", result: res });
    return;
  }

  const { theoryId, startTau, endTau, dt, ddt, prune, singlePub, sigma, tasks } = msg;
  const results = tasks.map((t) => {
    const res = singlePub
      ? ENGINE.runSinglePub(theoryId, t.params, {
          startTau,
          dt,
          ddt,
          recordGuide: false,
          sigma: sigma ?? 0,
        })
      : ENGINE.runContinuousChain(theoryId, t.params, {
          startTau,
          endTau,
          dt,
          ddt,
          recordGuide: false,
          sigma: sigma ?? 0,
          prune: t.forceNoPrune ? null : prune,
        });
    return {
      id: t.id,
      params: t.params,
      completed: res.completed,
      pruned: res.pruned,
      totalTimeSec: res.totalTimeSec,
      pubCount: res.pubCount,
      checkpoints: res.checkpoints,
      tauH: res.tauH || 0,
      deltaTau: res.deltaTau || 0,
      pubRho: res.pubRho || 0,
      pubMulti: res.pubMulti || 1,
    };
  });
  self.postMessage({ type: "batch", results });
};
