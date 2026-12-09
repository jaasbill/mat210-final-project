"""Copy the notebook's dashboard exports from outputs/ into the website's data folder (docs/data/).

Usage (from the repository root, after running the notebook):
    python scripts/update_site.py
"""
import shutil
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
OUT, SITE = ROOT / "outputs", ROOT / "docs" / "data"

COPIES = {
    "dashboard_matches.csv": "matches.csv",
    "dashboard_players.csv": "players.csv",
    "clutch_rankings.csv": "clutch.csv",
    "dashboard_model.json": "model.json",
}


def main():
    (SITE / "points").mkdir(parents=True, exist_ok=True)
    for src, dest in COPIES.items():
        shutil.copy(OUT / src, SITE / dest)
        print(f"copied {src} -> docs/data/{dest}")

    points = pd.read_csv(OUT / "dashboard_points.csv")
    tourney = points["match_id"].str.split("-").str[:2].str.join("_")
    for t, part in points.groupby(tourney):
        part.to_csv(SITE / "points" / f"points_{t}.csv", index=False)
        print(f"wrote docs/data/points/points_{t}.csv ({len(part):,} points)")


if __name__ == "__main__":
    main()
