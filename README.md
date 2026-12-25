# eˣ Theory Auto-Optimizer v1.0.0 (Exponential Idle)

> [**English**](#english) | [**日本語**](#日本語)

A single-file, zero-backend, browser-based automated strategy optimizer for all **9 official Custom Theories (CTs)** and all **8 Main Theories (`T1`–`T8`)** in *Exponential Idle* — built to reproduce and improve upon [`sim-3.0`](https://github.com/exponential-developers/sim-3.0) **Best Overall** routes at exact standard precision (`dt = 1.5, Δdt = 1.0001`).

## English

### ✨ Features

* **All 9 Official Custom Theories**: `WSP`, `SL`, `EF`, `CSR2`, `BaP`, `FI`, `FP`, `RZ`, and `MF` — starting directly from `sim-3.0` **Best Overall** baselines (Pub Tables, Coasting, Milestone Swaps, Black Hole / Rewind, and MF Resets).

* **All 8 Main Theories (`T1`–`T8`) + `σ` (Students / R9)**:
  * Full support for `T1` (Recurrence Relations), `T2` (Differential Calculus), `T3` (Linear Algebra, 3 currencies `ρ₁`/`ρ₂`/`ρ₃` + `T3pacov1`), `T4` (Polynomials), `T5` (Logistic Function + `T5AI2Coast`), `T6` (Integral Calculus + `T6AICoast`), `T7` (Numerical Methods + `T7PlaySpqceyCoast`), and `T8` (Chaos Theory, 3 attractors + `T8PlaySolarswapCoast`).
  * Configurable **`σ` (Students)** input (default `0`, with live `R9` multiplier readout) for both **Single Pub Optimize (`Single Sim`)** and **Custom `ρ` / `τ` Range (Chain)** runs.

* **`sim-3.0`-Style Form Auto-Save**: Automatically saves your last selected theory, `σ`, range mode, start/end `ρ`/`τ`, recovery slider, CPU threads, exploration limit, and MF reset depth to `localStorage` (both globally and per theory) so you never have to re-enter your current progress.

* **Exact `sim-3.0` Precision**: Fixed at `dt = 1.5, Δdt = 1.0001` with multi-core **Web Worker** parallelization, checkpoint pruning, and parameter deduplication.

* **Chain & Single Sim Modes**:
  * **Full Run (`0 → 1e600τ`, CTs)** or **Custom `ρ` / `τ` Range** to minimize total elapsed time.
  * **Single Pub Optimize (`Single Sim`)** at any `ρ` or `τ` to maximize single-publication `τ/h`.

* **Scientific Notation Input**: Accepts `6.45e388`, `6.45e388τ`, `1.06e972ρ`, `e1500`, or plain log10 numbers (`388.81`).

* **`sim-3.0`-Compatible Result Table & `Var Buys` Modal**:
  * Recovery slider (`e0ρ` – `e50ρ`), one-click copy, and CSV export.
  * Color-coded event logging & filters for **Var Buys**, **Milestone Swaps (MS)**, **Coast**, and **MF Resets** (`Reset at V=v1,v2,v3,v4`, reset count, `ρ`, and timestamp), plus multi-currency labels (`ρ₁`/`ρ₂`/`ρ₃`) for `T3`.

* **MF Reset Depth (0–5) & `v1`–`v4` Coasting**: Supports `depth 0` through `depth 5` plus tunable reset bundles and active reset coasting.

* **Bilingual UI (EN / JP)**: Instant language toggle in the top navbar (saved automatically). Append `?lang=en` or `?lang=ja` to the URL to open directly in that language.

* **Zero-Cost Sharing & Offline Ready**:
  * Share any route via a single `#share=...` URL or Discord-ready summary text.
  * Auto-save in `localStorage` + JSON Save/Load.
  * Optional `records.json` community leaderboard loader on GitHub Pages.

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

### 🚀 Deploy on GitHub Pages (Free, 3 Steps)

1. Create a new **Public** repository on GitHub (e.g. `ei-theory-optimizer`).
2. Upload `index.html`, `README.md`, and `records.json` to the root of the repository.
3. Open **Settings → Pages**, set **Source** to `Deploy from a branch`, select `main` / `/ (root)`, and click **Save**.
4. Within a few minutes, your app will be live at:
   * Japanese default: `https://<your-username>.github.io/<repo-name>/`
   * English direct link: `https://<your-username>.github.io/<repo-name>/?lang=en`

### 🌐 Sharing Best Routes (`records.json`)

1. Run an optimization and click **🔗 Share / Import** in the top bar.
2. Click **Copy Share URL** or **Copy Discord Summary** to share directly with other players.
3. To list a route in the built-in **Community Best Records** panel, click **Copy GitHub Record (JSON)** and append the JSON object to `records.json` in your repository.

## 日本語

### ✨ 主な機能

* **公式CT全9理論に完全対応**: `WSP` / `SL` / `EF` / `CSR2` / `BaP` / `FI` / `FP` / `RZ` / `MF` のすべてを、[`sim-3.0`](https://github.com/exponential-developers/sim-3.0) の **Best Overall**（Pub Table・Coast・MS・Black Hole / Rewind・MF Reset 込み）と一致する基準から自動探索します。

* **メイン理論 T1〜T8 全8理論 & `σ`（Student数 / R9倍率）に完全対応**:
  * `T1`〜`T8`（`T3` の3通貨 `ρ₁`/`ρ₂`/`ρ₃` + `T3pacov1`、`T5` の `T5AI2Coast`、`T6` の `T6AICoast`、`T7` の `T7PlaySpqceyCoast`、`T8` の3アトラクター + `T8PlaySolarswapCoast`）をすべて内蔵。
  * **`σ`（Student数）** 入力欄（デフォルト `0`、`R9` 倍率をリアルタイム表示）を備え、**単一Pub最適化（Single Sim）** と **任意区間（Chain）** の両方に対応しています。

* **`sim-3.0` 風の入力自動保存（Auto-Save）**: 選択中の理論、`σ`、範囲モード、開始・終了 `ρ`/`τ`、recovery スライダー、CPU 並列数、探索上限、MF Reset Depth などをブラウザ（`localStorage`）へ自動保存（全体＋理論別）。次回開いたときに前回の入力をそのまま復元します。

* **`sim-3.0` 標準精度固定**: 常に `dt = 1.5, Δdt = 1.0001` で計算。Web Worker によるマルチコア並列探索、チェックポイント足切り（予選落ち判定）、重複パラメータ除外を備えています。

* **全区間・任意区間・単一Pub最適化（Single Sim）**:
  * **全区間 (`0 → 1e600τ`, CT)** / **任意の `ρ`・`τ` 指定 (Chain)** で所要時間を最小化。
  * **単一Pub最適化 (`Single Sim`)** で指定した `ρ` / `τ` での1回あたりの `τ/h` を最大化。

* **指数表記入力に対応**: `6.45e388` / `6.45e388τ` / `1.06e972ρ` / `e1500` / `388.81` などをそのまま入力できます。

* **`sim-3.0` 互換リザルト表 & `Var Buys` モーダル**:
  * `Bought vars in recovery` スライダー（`e0ρ`〜`e50ρ`）、コピー、CSV出力に対応。
  * **変数購入**・**マイルストーンスワップ（MS）**・**買い止め（Coast）**・MF リセット（`Reset at V=v1,v2,v3,v4`・回数・到達 `ρ`・経過時間）を色分け表示＆フィルタできます（`T3` の `ρ₁`/`ρ₂`/`ρ₃` 表記にも対応）。

* **MF Reset Depth（0〜5）＆ `v1`〜`v4` コースト探索**: `depth 0`〜`5` の切り替えに加え、リセットバンドルやアクティブ戦略でのリセットコースト探索に対応しています。

* **日本語 / English 言語切替**: 上部ナビバーの `Language` からワンクリックで切り替え可能（自動保存）。URL末尾に `?lang=en` を付けると海外プレイヤー向けに英語画面で直接開けます。

* **サーバー代0円で公開＆共有**:
  * 共有URL（`#share=...`）1本や Discord 貼り付け用サマリーで最速ルートを簡単に共有。
  * ブラウザ自動保存（`localStorage`）＋ JSON セーブ保存・読込に対応。
  * GitHub Pages 上に `records.json` を置くと、コミュニティの最新ベスト記録一覧を自動読み込みできます。

### 🚀 GitHub Pages での無料公開手順（3ステップ）

1. GitHub で新しい **Public** リポジトリを作成します（例：`ei-theory-optimizer`）。
2. 同梱の `index.html`、`README.md`、`records.json` をリポジトリのルート（最上位フォルダ）にアップロードします。
3. リポジトリの **Settings → Pages** を開き、**Branch** を `main` / `/ (root)` に設定して **Save** を押します。
4. 数分で無料の公開URLが発行されます：
   * 通常URL：`https://<ユーザー名>.github.io/<リポジトリ名>/`
   * 英語直リンク：`https://<ユーザー名>.github.io/<リポジトリ名>/?lang=en`

### 🌐 ベスト記録の共有方法（`records.json`）

1. 探索して良いルートが見つかったら、上部の **🔗 共有・インポート** を開きます。
2. **共有URLをコピー** または **Discord貼り付け用サマリーをコピー** でそのまま共有できます。
3. ツール内の **コミュニティ公開ベスト記録** に載せたい場合は、**GitHub公開用レコード(JSON)をコピー** を押して、リポジトリの `records.json` の配列に追加してください。

## Credits & References

* Simulation formulas, Pub Tables, and baseline strategy definitions are based on [`exponential-developers/sim-3.0`](https://github.com/exponential-developers/sim-3.0) for *Exponential Idle* by Gilles-Philippe Paillé (Conic Games).