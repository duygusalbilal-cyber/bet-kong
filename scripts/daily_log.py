"""Arşiv günlüğü: her gün ana arşive kaç maç eklendi, hangi liglere (Türkiye saatiyle).

data/manifest.json'daki lig maç sayılarını önceki günün sonundaki sayılarla karşılaştırır.
Her veri güncellemesinden sonra çalışır; sonucu data/daily.json'a yazar (son 90 gün).
Kullanım: python scripts/daily_log.py            (güncel durumu bugüne yazar)
          python scripts/daily_log.py --backfill  (git geçmişinden önceki günleri doldurur)
"""
import datetime as dt, json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DP = os.path.join(ROOT, "data", "daily.json")
MP = os.path.join(ROOT, "data", "manifest.json")
KEEP = 90


def tr_day(t=None):
    t = t or dt.datetime.now(dt.timezone.utc)
    return (t + dt.timedelta(hours=3)).strftime("%Y-%m-%d")


def counts(man):
    return {k: v.get("matches", 0) for k, v in man.get("leagues", {}).items()}


def names(man):
    out = {}
    for k, v in man.get("leagues", {}).items():
        c, n = v.get("country", ""), v.get("name", k)
        out[k] = n if not c or n.startswith(c) else f"{c} {n}"
    return out


def record(log, day, man):
    """day gününün sonucunu, bir önceki günün son durumuna göre yaz."""
    cur = counts(man)
    if log.get("cur_day") != day:
        if log.get("cur_day") and log["cur_day"] < day:
            log["prev"] = log.get("cur", cur)
        log.setdefault("prev", cur)
        log["cur_day"] = day
    prev = log["prev"]
    by = {k: n - prev.get(k, 0) for k, n in cur.items() if n - prev.get(k, 0) > 0}
    nm = names(man)
    log.setdefault("days", {})[day] = {
        "total": man.get("total_matches", sum(cur.values())),
        "added": sum(by.values()),
        "by": dict(sorted(((nm.get(k, k), n) for k, n in by.items()), key=lambda x: -x[1])),
    }
    log["cur"] = cur
    log["days"] = dict(sorted(log["days"].items())[-KEEP:])
    log["updated_at"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def backfill(log):
    out = subprocess.run(["git", "log", "--format=%H %cI", "--", "data/manifest.json"], cwd=ROOT,
                         capture_output=True, text=True).stdout.split("\n")
    last = {}
    for line in out:
        if not line.strip():
            continue
        h, t = line.split()
        d = tr_day(dt.datetime.fromisoformat(t))
        last.setdefault(d, h)          # git log yeniden eskiye: her günün son kaydı
    days = sorted(last)[-30:]
    fresh = {}
    for d in days:
        try:
            man = json.loads(subprocess.run(["git", "show", f"{last[d]}:data/manifest.json"], cwd=ROOT,
                                            capture_output=True, text=True, check=True).stdout)
        except Exception:
            continue
        record(fresh, d, man)
    for d, v in log.get("days", {}).items():
        fresh.setdefault("days", {}).setdefault(d, v)
    return fresh


def main():
    log = json.load(open(DP, encoding="utf-8")) if os.path.exists(DP) else {}
    if "--backfill" in sys.argv:
        log = backfill(log)
    man = json.load(open(MP, encoding="utf-8"))
    record(log, tr_day(), man)
    json.dump(log, open(DP, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    d = log["days"][log["cur_day"]]
    print(f"arşiv günlüğü: bugün +{d['added']} maç, toplam {d['total']}")


if __name__ == "__main__":
    main()
