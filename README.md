# eˣ Theory Auto-Optimizer v1.0.0 (Exponential Idle)

> [**English**](#english) | [**日本語**](#日本語)

A zero-backend, zero-build, modular ES-Modules browser-based strategy search tool for all **9 official Custom Theories (CTs)** and all **8 Main Theories (`T1`–`T8`)** in *Exponential Idle* — built to discover stronger strategies and parameters starting from [`sim-3.0`](https://github.com/exponential-developers/sim-3.0) **Best Overall** baselines at exact standard precision (`dt = 1.5, Δdt = 1.0001`).

## English

### ✨ Features

* **All 9 Official Custom Theories**: `WSP`, `SL`, `EF`, `CSR2`, `BaP`, `FI`, `FP`, `RZ`, and `MF` — starting directly from `sim-3.0` **Best Overall** baselines 
* **All 8 Main Theories (`T1`–`T8`) + `σ` (Students / R9)**:
  * Full support for `T1`, `T2`, `T3`, `T4`, `T5`, `T6`, `T7`, and `T8`.
  * Configurable **`σ` (Students)** input (default `0`, with live `R9` multiplier readout) for both **Single Pub Optimize (`Single Sim`)** and **Custom `ρ` / `τ` Range (Chain)** runs.
* **Modular, Maintainable Codebase (Zero Build Required)**: Split into native ES Modules (`css/`, `js/engine/theories/<theory>.js`, `js/worker.js`, `js/optimizer.js`, `js/i18n.js`, `js/main.js`) so anyone can inspect, tweak, or contribute to a single theory without touching a 500KB monolith.
* **Exact `sim-3.0` Precision & Force Stop**: Fixed at `dt = 1.5, Δdt = 1.0001` with multi-core **ES Module Web Workers**, checkpoint pruning, parameter deduplication, and instant **Force Stop** termination during baseline or search runs.
* **`sim-3.0`-Style Form Auto-Save**: Automatically saves your last selected theory, `σ`, range mode, start/end `ρ`/`τ`, recovery slider, CPU threads, exploration limit, and MF reset depth to `localStorage` (globally and per theory).
* **`sim-3.0`-Compatible Result Table & `Var Buys` Modal**: Recovery slider (`e0ρ`–`e50ρ`), one-click copy, CSV export, green updated-pub highlights in Chain mode, `+X.XX%` speedup display in Single Pub mode, and color-coded event logs (**Var Buys**, **MS**, **Coast**, **MF Resets**).
* **Bilingual UI (EN / JP)**: Instant language toggle in the top navbar (`?lang=en` or `?lang=ja`).

### 🚀 Launch

* **Japanese (Default)**: https://maimaing.github.io/ei-theory-optimizer/
* **English**: https://maimaing.github.io/ei-theory-optimizer/?lang=en

### 📁 Project Structure

```text
ei-theory-optimizer/
├── index.html                    # Clean HTML layout
├── css/
│   └── style.css                 # Theme & responsive styles
├── js/
│   ├── main.js                   # UI state, sim-3.0 rendering, localStorage auto-save
│   ├── i18n.js                   # Japanese & English localization strings
│   ├── optimizer.js              # Evolutionary mutation, crossover, elite deduplication
│   ├── worker.js                 # ES Module Web Worker entry point
│   ├── worker-pool.js            # Parallel Web Worker pool & Force Stop (abort)
│   ├── data/
│   │   └── tables.js             # Compressed sim-3.0 Pub Tables & T5 lookup table
│   └── engine/
│       ├── index.js              # Engine entry point, THEORY_REGISTRY, chain/single runners
│       ├── core.js               # Shared math, cost/value models, table decoder, base class
│       └── theories/             # 17 standalone theory modules (wsp.js .. mf.js, t1.js .. t8.js)
├── records.json                  # Community benchmark records
├── CONTRIBUTING.md               # Guide for maintainers & contributors
└── README.md
```

### 💻 Running Locally

Because this project uses native ES Modules (`<script type="module">` and module Web Workers), serve the folder over a local HTTP server instead of opening `index.html` via `file://`:

```bash
python3 -m http.server 8000
# Open http://localhost:8000/ (or http://localhost:8000/?lang=en)
```

### 📊 Verified `sim-3.0` CT Best Overall Baselines (`0 → 1e600τ`, `dt = 1.5, Δdt = 1.0001`)

| Theory | Full Name | `sim-3.0` Best Overall |
| ----- | ----- | ----- |
| **WSP** | Weierstrass Sine Product | `4y284d22h` |
| **SL** | Sequential Limits | `225d16h24m` |
| **EF** | Euler's Formula | `125d08h03m` |
| **CSR2** | Convergents to Square Root 2 | `1y58d23h` |
| **BaP** | Basel Problem | `151d13h48m` |
| **FI** | Fractional Integration | `238d00h07m` |
| **FP** | Fractal Patterns | `97d04h22m` |
| **RZ** | Riemann Zeta | `53d03h45m` |
| **MF** | Magnetic Fields | `186d18h27m` (d0) / `184d12h59m` (d1) / `183d17h57m` (d2) / `181d19h34m` (d3) / `181d11h22m` (d4) / `181d07h58m` (d5) |

---

## 日本語

### ✨ 主な機能

* **公式CT全9理論 + メイン理論 T1〜T8 に完全対応**: `WSP`〜`MF` および `T1`〜`T8`（`σ` / Student数・R9倍率対応）を、[`sim-3.0`](https://github.com/exponential-developers/sim-3.0) の **Best Overall** 基準から自動探索します。
* **誰でもメンテ・コントリビュートしやすいモジュール構成（ビルド不要）**: HTML / CSS / エンジン本体 / 17理論ごとの個別JSファイル（`js/engine/theories/`） / Web Worker / 最適化ロジック / 多言語辞書に分割済み。ビルドツール不要のまま GitHub Pages で直接動きます。
* **`sim-3.0` 標準精度固定 & 強制終了（Force Stop）**: 常に `dt = 1.5, Δdt = 1.0001` で計算。Web Worker 並列探索・チェックポイント足切りに加え、ベースライン計算中や探索中でもワンクリックで即座に止められる強制終了ボタンを備えています。
* **`sim-3.0` 風の入力自動保存 & 互換リザルト表**: 選択理論・`σ`・区間・スライダー設定を自動保存。Chain モードの記録更新 Pub 緑ハイライト、Single Pub の `%` 改善表示、`Var Buys` モーダル（購入・MS・Coast・MFリセット色分け）に対応しています。

### 🚀 ツールを開く

* **日本語（デフォルト）**: https://maimaing.github.io/ei-theory-optimizer/
* **English**: https://maimaing.github.io/ei-theory-optimizer/?lang=en

### 💻 ローカルでの起動方法

ES Modules を使用しているため、`index.html` を直接ダブルクリック（`file://`）ではなく簡易ローカルサーバーで開いてください：

```bash
python3 -m http.server 8000
# ブラウザで http://localhost:8000/ を開く
```

## Credits & References

* Simulation formulas, Pub Tables, and baseline strategy definitions are based on [`exponential-developers/sim-3.0`](https://github.com/exponential-developers/sim-3.0) (originally created by [XLII](https://github.com/tredec), maintained by `hotab`, `Mathis S.`, and the *Exponential Idle* community).
* *Exponential Idle* is created by Gilles-Philippe Paillé (Conic Games).
