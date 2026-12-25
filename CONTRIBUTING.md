# Contributing to eˣ Theory Auto-Optimizer

> This project is a **strategy discovery & parameter search tool** meant to help find stronger strategies/parameters that can be verified and ported back into [`exponential-developers/sim-3.0`](https://github.com/exponential-developers/sim-3.0). Contributions (manual or AI-assisted) are welcome!

## Architecture Overview

The codebase uses native **ES Modules** with **zero build step** so it deploys directly on GitHub Pages:

| Path | Responsibility |
| --- | --- |
| `index.html` | Page layout and DOM controls only |
| `css/style.css` | All styling and responsive rules |
| `js/main.js` | UI state, rendering, `localStorage` auto-save, share/import |
| `js/i18n.js` | Japanese (`ja`) and English (`en`) UI text |
| `js/optimizer.js` | Evolutionary search operators (`mutateParams`, `crossoverParams`, `insertEliteDistinct`) |
| `js/worker.js` | ES Module Web Worker entry point |
| `js/worker-pool.js` | Parallel worker pool + `abort()` Force Stop + main-thread fallback |
| `js/data/tables.js` | Compressed `sim-3.0` Pub Tables & T5 lookup table |
| `js/engine/core.js` | Shared math, `Currency`, cost/value classes, table decoder, `TraditionalTheoryBase` |
| `js/engine/index.js` | `THEORY_REGISTRY`, `runContinuousChain`, `runSinglePub` |
| `js/engine/theories/<id>.js` | One self-contained file per theory (`wsp.js`–`mf.js`, `t1.js`–`t8.js`) |

## How to Edit or Improve a Theory

1. Open only the target theory file, e.g. `js/engine/theories/csr2.js` or `js/engine/theories/t4.js`.
2. Each theory exports `create<ID>Module(core)` returning an object with:
   * `id`, `name`, `tauFactor`, `defaultStartTau`, `defaultTargetTau`, `getDefaultParams()`
   * `getParamSpace()` (tunable parameters: `float`, `int`, or `choice`)
   * `simulateOnePub(state, params, simConfig)` (runs a single publication at `dt = 1.5, ddt = 1.0001`)
   * `getEffectiveParamsKey(params)` & `formatParamsSummary(params)`
3. Test your change in Node.js (no browser needed for quick engine checks):

```bash
node --input-type=module -e '
  import { ENGINE } from "./js/engine/index.js";
  await ENGINE.ensureTablesDecoded();
  const mod = ENGINE.THEORY_REGISTRY.CSR2;
  console.log(ENGINE.runSinglePub("CSR2", mod.getDefaultParams(), { startTau: 400, dt: 1.5, ddt: 1.0001 }));
'
```

4. Preview in a browser with a local HTTP server (ES Modules require `http://`, not `file://`):

```bash
python3 -m http.server 8000
```

## Guidelines

* Keep simulation precision fixed at `sim-3.0` standard (`dt = 1.5, ddt = 1.0001`).
* Keep all user-facing strings localized in both `I18N.ja` and `I18N.en` inside `js/i18n.js`.
* Avoid adding heavy build steps or external CDN dependencies so GitHub Pages continues working out of the box.
