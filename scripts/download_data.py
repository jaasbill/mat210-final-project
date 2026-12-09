"""Download the data the notebook needs from Jeff Sackmann's GitHub repositories into data/.

Usage (from the repository root):
    python scripts/download_data.py

Files downloaded:
    data/atp_matches_YYYY.csv           ATP tour-level matches, 2018-2026 (tennis_atp)
    data/YYYY-<slam>-matches.csv        Grand Slam match lists (tennis_slam_pointbypoint)
    data/YYYY-<slam>-points.csv         Grand Slam point-by-point data (tennis_slam_pointbypoint)

The data is Jeff Sackmann's work, shared under CC BY-NC-SA 4.0. It is not stored in this repository.
"""
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlretrieve

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
ATP_URL = "https://raw.githubusercontent.com/JeffSackmann/tennis_atp/master/atp_matches_{year}.csv"
SLAM_URL = "https://raw.githubusercontent.com/JeffSackmann/tennis_slam_pointbypoint/master/{name}"

ATP_YEARS = range(2018, 2027)
SLAMS = [(year, slam) for year in range(2019, 2025) for slam in ("usopen", "wimbledon")
         if (year, slam) != (2020, "wimbledon")]          # Wimbledon 2020 was cancelled


def fetch(url, dest):
    if dest.exists():
        print(f"  have  {dest.name}")
        return
    try:
        urlretrieve(url, dest)
        print(f"  got   {dest.name}")
    except HTTPError as err:
        print(f"  MISSING {dest.name} ({err.code}): {url}")


def main():
    DATA_DIR.mkdir(exist_ok=True)
    print("ATP matches:")
    for year in ATP_YEARS:
        fetch(ATP_URL.format(year=year), DATA_DIR / f"atp_matches_{year}.csv")
    print("Grand Slam point-by-point:")
    for year, slam in SLAMS:
        for kind in ("matches", "points"):
            name = f"{year}-{slam}-{kind}.csv"
            fetch(SLAM_URL.format(name=name), DATA_DIR / name)


if __name__ == "__main__":
    main()
