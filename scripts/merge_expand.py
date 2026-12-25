"""ORAN-KRALI data/live/expand_rows.json -> ana arşive ek gruplar (X-...).

Satırlar OddsPapi Bet365 oran geçmişinden (ilk ve son fiyat) ve ESPN skorlarından gelir.
Ana arşivde aynı organizasyonu taşıyan grup varsa (overlap) onun son tarihinden sonraki maçlar alınır
ve aynı tarih + takım çifti tekrar edilmez. Kullanım: python scripts/merge_expand.py data/live/expand_rows.json
"""
import json, os, sys, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_data as bd

src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(bd.DATA, "live", "expand_rows.json")
if not os.path.exists(src):
    print("expand_rows.json yok")
    sys.exit(0)
inp = json.load(open(src, encoding="utf-8"))
mp = os.path.join(bd.DATA, "manifest.json")
man = json.load(open(mp, encoding="utf-8"))
L = man["leagues"]
added = 0
for code, g in sorted(inp.get("leagues", {}).items()):
    if not code.startswith("X-"):
        continue
    ov = g.get("overlap")
    since, seen = None, set()
    if ov and ov in L:
        since = (dt.date.fromisoformat(L[ov]["last"]) + dt.timedelta(days=1)).isoformat()
        seen = set(bd.load_existing(ov).keys())
    old = bd.load_existing(code) if code in L else {}
    recs = dict(old)   # önceki çalıştırmalarda eklenenler korunur
    for r in g.get("rows", []):
        if since and r["d"] < since:
            continue
        rec = dict.fromkeys(bd.COLS)
        rec.update({k: r.get(k) for k in bd.COLS if k in r})
        if rec["fh"] is None or rec["fa"] is None or not rec["h"] or not rec["a"]:
            continue
        if not all(rec[k] and rec[k] > 1 for k in ("oH", "oD", "oA")):
            continue
        k = bd.key(rec)
        if k in seen or k in recs:
            continue
        recs[k] = rec
    if len(recs) == len(old):
        continue
    info = bd.write_league(code, recs)
    info.update(country=g["country"], name=g["name"], source="oddspapi", type="supplement",
                source_url="https://oddspapi.io/en/docs/get-historical-odds")
    L[code] = info
    added += len(recs) - len(old)
man["total_matches"] = sum(v["matches"] for v in L.values())
json.dump(man, open(mp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"ek gruplar: {added} maç, toplam {man['total_matches']}")
