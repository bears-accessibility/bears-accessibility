# Runtime benchmark of the BEARS 1.0.2 rule check

This folder contains the automated runtime measurement reported in the paper on BEARS (Section 5.5). It measures the following, for posts of 10, 50, 100, 250 and 500 blocks:

- how long one complete rule check takes in the block editor,
- how long it takes from an edit to the updated issue list,
- how long it takes from an automatic repair to the updated issue list.

The measured version is BEARS 1.0.2 (commit `6d32b12`). The only change to it is a timer around the rule engine, given in `instrumentation.diff`. The diff also renames the plugin to "BEARS 1.0.2 – BENCHMARK BUILD" so that it cannot be confused with the released plugin.

## Contents

| File | Purpose |
|---|---|
| `instrumentation.diff` | Timer around `SearchForProblems` and the changed plugin header, relative to commit `6d32b12` |
| `run-benchmark.js` | Benchmark script (Playwright) |
| `config.json` | WordPress address, credentials and benchmark parameters |
| `results/` | Results reported in the paper |

## How the measurement works

1. The script logs in to WordPress and opens a new post in the block editor. Test posts are assembled from a ten-block unit in which each of the ten rules is triggered once, so the number of issues equals the number of blocks.
2. The script opens the BEARS panel and modifies a paragraph 35 times through the editor's data API (`updateBlockAttributes`). Each modification triggers a complete check. The first five checks are discarded as warm-up.
3. Issues that can be repaired without user input (heading level, heading length, table header) are repaired through the Apply button, up to 30 per post.
4. Nothing is saved. Autosaving is disabled, and the test posts are discarded. WordPress itself creates an empty auto-draft record whenever a new post is opened, and deletes these records automatically after seven days.

## Requirements

- Node.js 20 or later
- A WordPress installation where you have an administrator account. A test site with the default theme and no other active plugins is recommended.

## 1. Build the instrumented plugin

From the root of this repository:

```
git worktree add ../bears-1.0.2-benchmark 6d32b12
cd ../bears-1.0.2-benchmark
git apply ../bears-accessibility/tools/benchmark/instrumentation.diff
npm ci
npm run build
```

Copy `bears-accessibility.php`, `readme.txt`, `LICENSE` and the `build` folder into `wp-content/plugins/bears-benchmark/` of the WordPress installation. Then activate "BEARS 1.0.2 – BENCHMARK BUILD" and deactivate the regular BEARS plugin.

## 2. Run the benchmark

Set `url`, `user` and `password` in `config.json`. The `url` is the address of the site, the part before `/wp-admin`. Then run:

```
npm install
npx playwright install chromium
npm run bench
```

On Windows PowerShell, use `npm.cmd` and `npx.cmd` if script execution is disabled.

To use an installed Chrome instead of downloading Chromium, set `chromePath` in `config.json`. Set `"headless": false` to watch the run.

The run takes a few minutes. Afterwards, deactivate and delete the benchmark build, and reactivate the regular plugin.

## Output

| File | Content |
|---|---|
| `results/summary.csv` | One row per post size: number of issues, check time (median, 95th percentile, maximum), edit-to-result time and repair-to-result time (median, 95th percentile) |
| `results/checks.csv` | Every check, including warm-up |
| `results/repairs.csv` | Every automatic repair |
| `results/environment.txt` | Operating system, CPU, memory, browser, WordPress version and active plugins |

## Results reported in the paper

Measured on Intel Core 5 210H, 32 GB RAM, Windows 11, Chromium 160 (headless), WordPress 7.2, with no other active plugins. Values are medians, with the 95th percentile in parentheses, over 30 measurements, in milliseconds.

| Blocks (= issues) | Check | Edit → updated issue list | Repair → updated issue list |
|---|---|---|---|
| 10 | 0.20 (0.22) | 2.08 (2.66) | 2.66 (3.70) |
| 50 | 0.70 (0.80) | 2.55 (2.86) | 2.66 (3.67) |
| 100 | 1.47 (1.71) | 3.28 (3.60) | 3.25 (4.40) |
| 250 | 4.91 (5.22) | 6.80 (7.28) | 6.95 (8.43) |
| 500 | 14.34 (15.05) | 16.27 (17.44) | 16.52 (17.97) |

The 10-block post contains 4 issues that can be repaired automatically and the 50-block post 20, so these rows are based on 4 and 20 repairs respectively.
