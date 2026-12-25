"""Merge the public bulletin and optionally sample Bet365 before kickoff."""
from pathlib import Path
import json, os
import live_odds as api

folder = Path("data/live")
fields = dict(cH="oH", cD="oD", cA="oA", cO="oO", cU="oU", ckY="kY", ckN="kN")

def read(path):
    return json.loads(path.read_text(encoding="utf8"))

def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")),encoding="utf8")

def merge(local, source):
    if local["generated_at"] > source["generated_at"]:
        local, source = source, local
    prior = {r["id"]: r for r in local["rows"]}
    for row in source["rows"]:
        old = prior.get(row["id"])
        if old and old["start"] == row["start"] and (old.get("lastAt") or "") > (row.get("lastAt") or ""):
            for k in [*fields, "lastAt", "hist"]:
                if k in old:
                    row[k] = old[k]
    return source

def sample(data, ids):
    payload, code = api.get("odds-by-tournaments", tournamentIds=",".join(ids), bookmaker="bet365")
    if code != 200:
        print("OddsPapi HTTP",code)
        return
    matches = {r["id"]: r for r in data["rows"]}
    for fixture in api.as_list(payload):
        if not isinstance(fixture,dict):
            continue
        row = matches.get(fixture.get("fixtureId"))
        book = (fixture.get("bookmakerOdds") or {}).get("bet365")
        if not row or not book or book.get("suspended") or fixture.get("live") or fixture.get("isLive"):
            continue
        now = api.now()
        if not fixture.get("startTime") or min(parse(row["start"]),parse(fixture["startTime"])) <= now:
            continue
        odds = api.extract(book)
        if not all((odds.get(k) or 0)>1 for k in ("oH","oD","oA")):
            continue
        stamp = now.strftime("%Y-%m-%dT%H:%M:%SZ")
        row.update({target:odds.get(key) for target,key in fields.items()})
        row["lastAt"] = data["generated_at"] = stamp
        history = row.setdefault("hist",[])
        point = [stamp[5:16],row["cH"],row["cD"],row["cA"]]
        if not history or history[-1][1:] != point[1:]:
            history.append(point)
            row["hist"] = history[-96:]

def parse(value):
    return api.datetime.datetime.fromisoformat(value.replace("Z","+00:00"))

def main():
    path = folder/"fixtures.json"
    up = Path("upstream")/path
    data = merge(read(path),read(up)) if up.exists() else read(path)
    cap = int(os.getenv("PREMATCH_MONTHLY_LIMIT") or 0)
    if api.KEY and cap > 0:
        api.MK.update(read(folder/"markets.json"))
        now = api.now()
        meter = folder/"prematch-budget.json"
        usage = read(meter) if meter.exists() else {}
        month = now.strftime("%Y-%m")
        remaining = cap-usage.get(month,0)
        due = sorted((r for r in data["rows"] if r.get("tid") and
                      0 < (parse(r["start"])-now).total_seconds() <= 6*3600 and
                      (not r.get("lastAt") or (now-parse(r["lastAt"])).total_seconds()>=240)),
                     key=lambda r:(int((parse(r["start"])-now).total_seconds()/1800),r.get("lastAt") or ""))
        ids = list(dict.fromkeys(str(r["tid"]) for r in due))
        for i in range(0,len(ids),5):
            if remaining < 3:
                break
            before = api.calls
            sample(data,ids[i:i+5])
            remaining -= api.calls-before
            write(meter,{month:cap-remaining})
    if data != read(path):
        write(path,data)

if __name__ == "__main__":
    main()
