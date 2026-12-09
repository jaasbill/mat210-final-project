# Tennis win probability and clutch performance

A Markov chain model of men's professional tennis that predicts match outcomes before and during a match, measures how important every point is, and tests whether some players are genuinely "clutch."

Final project for [course name], Davidson College, Fall 2026. Authors: [names].

## What it does

1. **Pre-match win probability.** Each player's serve and return strength comes from recency-weighted ATP match statistics (Barnett & Clarke, 2005). Players with little recent data are shrunk toward what a player of their ranking typically achieves. The two serve probabilities run through an exact Markov chain of tennis scoring (point → game → set → match) to give each player's chance of winning.
2. **Live win probability and point importance.** Grand Slam matches are replayed point by point. At every score the model gives the match win probability, the importance of the next point (win probability if won minus if lost) and the win probability added by its result.
3. **Clutch performance.** For each player, how much better (or worse) he does against the model's expectation on high-importance points than on his points overall, with bootstrap errors, empirical Bayes shrinkage and a split-half repeatability test.

## Main results

Tuned on 2025, tested on 2019–2024 and 2026 (16,449 ATP matches):

| Model | Log loss | Calibration error | Accuracy |
|---|---|---|---|
| Coin flip | 0.693 | 0 (trivial) | 50.0% |
| Higher-ranked player wins | — | — | 63.1%* |
| Original Barnett & Clarke | 0.6752 | 4.94 pp | 62.95% |
| + Uncertainty (Gauss–Hermite) | 0.6489 | 2.70 pp | 62.95% |
| **Final: shrinkage toward a ranking prior** | **0.6219** | **0.92 pp** | **64.00%** |

\*On the 16,377 matches where both players are ranked.

- The original model's overconfidence came from players with very short histories; shrinkage (K = 4,000 serve points) fixed it, after which added uncertainty was no longer needed.
- Updating serve strength during a match (Bayesian updating) did not beat fixed pre-match probabilities on the 2022–24 test slams (log loss 0.4326 vs 0.4310), so the final model uses fixed probabilities.
- Clutch is real but small: across 113 players, the leverage-weighted measure has an estimated true spread of about 0.7 percentage points, and its split-half repeatability is r = 0.28 (serve points won: r = 0.52).

## Repository layout

```
tennis_win_probability_and_clutch.ipynb   the full analysis, Sections 1–9
scripts/download_data.py                  downloads the data into data/
data/                                     the CSV files go here (not committed)
outputs/                                  created by the notebook: caches, tables, dashboard files
dashboard/engine.js                       JavaScript port of the engine used by the dashboard
docs/                                     the website (GitHub Pages): index.html, app.js, engine.js, data/
```

## Website

The `docs/` folder is a standalone website with three tabs: point-by-point win probability for any replayed Grand Slam match, a prediction for any two players, and the clutch leaderboard. It needs no server code, so GitHub Pages can host it: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/docs` → Save**. After a minute it is live at `https://<your-username>.github.io/<repo-name>/`.

To preview it on your computer, run `python -m http.server --directory docs` and open http://localhost:8000. Opening `index.html` directly won't load the data, because browsers block that for local files.

To update it after rerunning the notebook, run `python scripts/update_site.py`. It copies the notebook's exports from `outputs/` into `docs/data/` and splits the point-by-point file by tournament.

## Running it

Python 3.10 or later.

```bash
git clone https://github.com/<your-username>/<repo-name>.git
cd <repo-name>
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python scripts/download_data.py
jupyter notebook tennis_win_probability_and_clutch.ipynb
```

Run all cells from the top. The first full run takes a while, mostly for the parameter search (Sections 4–5) and replaying every Grand Slam match (Section 6); the replays are cached in `outputs/` and reused on later runs unless a setting changes. All settings are in the **Settings** cell at the top.

## How the code is checked

The notebook stops if any of these fail:

- **Engine symmetry:** two equal players get exactly 50% in every format.
- **Engine consistency:** at every score of a random match, win probability equals the point-probability-weighted average of the two scores that can follow.
- **Monte Carlo agreement:** 20,000 simulated matches per format agree with the exact Markov chain within 4 standard errors.
- **Date parsing:** every match date falls inside the loaded years.
- **Score reconstruction:** each Grand Slam match is replayed through our scorer and checked against the file's own server, set and score; mismatching matches are excluded.
- **Bookkeeping:** win probability before each point equals that after the previous one, win probability added equals (result − expected) × importance, and every replay ends at 1 or 0 for the actual winner.

## Data

Jeff Sackmann, [tennis_atp](https://github.com/JeffSackmann/tennis_atp) and [tennis_slam_pointbypoint](https://github.com/JeffSackmann/tennis_slam_pointbypoint), licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The data is downloaded, not redistributed here.

## References

- Barnett, T., & Clarke, S. R. (2005). Combining player statistics to predict outcomes of tennis matches. *IMA Journal of Management Mathematics*, 16(2), 113–120.
- Efron, B. (1979). Bootstrap methods: Another look at the jackknife. *The Annals of Statistics*, 7(1), 1–26.
- Efron, B., & Morris, C. (1975). Data analysis using Stein's estimator and its generalizations. *Journal of the American Statistical Association*, 70(350), 311–319.
- Gollub, J. (2021). Forecasting serve performance in professional tennis matches. *Journal of Sports Analytics*.
- Kovalchik, S. A. (2016). Searching for the GOAT of tennis win prediction. *Journal of Quantitative Analysis in Sports*, 12(3), 127–138.

## Use of AI

Parts of the code (including the scoring engine, the cleaned notebook and the dashboard) were written with the help of Claude (Anthropic), which also suggested several methods (shrinkage, the bootstrap, split-half testing, leverage weighting). See the paper's "Use of AI" section for details and for how the code was verified.
