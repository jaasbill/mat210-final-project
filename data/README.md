# Data

The CSV files go in this folder. They are not stored in the repository: run

```bash
python scripts/download_data.py
```

from the repository root to download them.

| Files | Source | Used for |
|---|---|---|
| `atp_matches_2018.csv` … `atp_matches_2026.csv` | [tennis_atp](https://github.com/JeffSackmann/tennis_atp) | Serve and return statistics and rankings (pre-match model) |
| `YYYY-usopen-matches.csv`, `YYYY-usopen-points.csv`, `YYYY-wimbledon-…` (2019–2024) | [tennis_slam_pointbypoint](https://github.com/JeffSackmann/tennis_slam_pointbypoint) | Point-by-point replays, point importance, clutch |

Wimbledon 2020 was cancelled, so it has no files.

All data is by Jeff Sackmann / Tennis Abstract and is licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
