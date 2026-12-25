"""Gece eklemesi: bültendeki (OddsPapi) dünkü maçları açılış + kapanış oranı ve skorla ana arşive ekler.

Her gece 00:05'te (Türkiye) çalışır; geç biten maçlar için sabah bir kez daha.
- Maçlar ve oranlar: data/live/fixtures.json (ilk görülen = açılış, son görülen = kapanış).
  Arşiv işi maçın gerçek açılış/kapanışını data/live/true_odds.json'a yazdıysa o kullanılır.
- Skor: ESPN'in herkese açık skor tablosu (anahtarsız). İlk yarı skoru varsa o da alınır.
  Uzatma/penaltıyla biten maçlar alınmaz.
- Takım adları ligin arşivdeki adlarına çevrilir (ör. Manchester United -> Man United), böylece
  Football-Data aynı maçı sonra getirdiğinde yeni kayıt açılmaz, aynı kayıt tamamlanır.
  Adı eşleşmeyen maç Football-Data liglerine eklenmez (yanlış çift kayıt olmasın).
Kullanım: python scripts/nightly_add.py [gün sayısı, varsayılan 3]
"""
import datetime as dt, json, os, sys, time, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_data as bd  # noqa: E402

LIVE = os.path.join(bd.DATA, "live")

# OddsPapi turnuva -> (arşiv kodu, ESPN slug, ülke, ad); X- kodları ESPN takım adlarını kullanır
TOUR = {
    "17": ("E0", "eng.1"), "18": ("E1", "eng.2"), "35": ("D1", "ger.1"), "44": ("D2", "ger.2"), "23": ("I1", "ita.1"), 
    "8": ("SP1", "esp.1"), "54": ("SP2", "esp.2"), "34": ("F1", "fra.1"), 
    "37": ("N1", "ned.1"), "238": ("P1", "por.1"), "52": ("T1", "tur.1"),
    "7": ("X-UEFA-CL", "uefa.champions", "UEFA", "UEFA Champions League"),
    "679": ("X-UEFA-EL", "uefa.europa", "UEFA", "UEFA Europa League"),
    "34480": ("X-UEFA-ECL", "uefa.europa.conf", "UEFA", "UEFA Conference League"),
    "19": ("X-ENG-FAC", "eng.fa", "İngiltere", "FA Cup"),
    "21": ("X-ENG-EFL", "eng.league_cup", "İngiltere", "EFL Cup"),
    "329": ("X-ESP-CDR", "esp.copa_del_rey", "İspanya", "Copa del Rey"),
    "217": ("X-GER-DFB", "ger.dfb_pokal", "Almanya", "DFB-Pokal"),
    "328": ("X-ITA-CI", "ita.coppa_italia", "İtalya", "Coppa Italia"),
    "96": ("X-TUR-CUP", "tur.cup", "Türkiye", "Türkiye Kupası"),
    "239": ("X-POR-2", "por.2", "Portekiz", "Liga Portugal 2"),
}
PAIRS = [("oH", "cH"), ("oD", "cD"), ("oA", "cA"), ("oO", "cO"), ("oU", "cU")]


def http(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 bet-kong", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def toks(name):
    import re, unicodedata
    s = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    s = s.replace("oe", "o").replace("ue", "u")
    drop = {"fc", "cf", "afc", "sc", "ac", "as", "ss", "sv", "fk", "sk", "cd", "ud", "rc", "club", "de", "the", "calcio", "1"}
    return [t for t in re.split(r"[^a-z0-9]+", s) if t and t not in drop]


ALIAS = {"manchester united": "man united", "manchester city": "man city", "nottingham forest": "nott'm forest",
         "wolverhampton": "wolves", "newcastle united": "newcastle", "sheffield wednesday": "sheffield weds",
         "paris saint germain": "paris sg", "athletic bilbao": "ath bilbao", "atletico madrid": "ath madrid",
         "real sociedad": "sociedad", "rayo vallecano": "vallecano", "inter milan": "inter", "ac milan": "milan",
         "bayern munich": "bayern munich", "borussia dortmund": "dortmund", "bayer leverkusen": "leverkusen",
         "borussia monchengladbach": "m'gladbach", "eintracht frankfurt": "ein frankfurt", "sporting cp": "sp lisbon",
         "fc porto": "porto", "psv eindhoven": "psv eindhoven", "galatasaray": "galatasaray", "fenerbahce": "fenerbahce"}


def same(a, b):
    if not a or not b:
        return False
    la, lb = a.lower(), b.lower()
    if la == lb or ALIAS.get(la) == lb or ALIAS.get(lb) == la:
        return True
    X, Y = toks(a), toks(b)
    if not X or not Y:
        return False
    short, long_ = (X, Y) if len(X) <= len(Y) else (Y, X)
    hit = sum(1 for t in short if any(u.startswith(t[:5]) or t.startswith(u[:5]) for u in long_ if min(len(t), len(u)) >= 3))
    return hit >= max(1, len(short) - (1 if len(short) >= 3 else 0))


def espn_day(slug, day):
    try:
        j = http(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/scoreboard?dates={day.replace('-', '')}")
    except Exception as e:
        print("ESPN", slug, day, str(e)[:80])
        return []
    out = []
    for ev in j.get("events", []):
        comp = (ev.get("competitions") or [{}])[0]
        st = ((comp.get("status") or ev.get("status") or {}).get("type") or {})
        name = st.get("name") or ""
        if not st.get("completed") or "AET" in name or "PEN" in name or "ET" in name.replace("STATUS_", "").split("_"):
            continue
        side = {c.get("homeAway"): c for c in comp.get("competitors", [])}
        if "home" not in side or "away" not in side:
            continue
        try:
            fh, fa = int(side["home"]["score"]), int(side["away"]["score"])
        except (TypeError, ValueError, KeyError):
            continue
        th, ta = side["home"].get("team") or {}, side["away"].get("team") or {}
        out.append({"id": ev.get("id"), "d": (ev.get("date") or "")[:10], "h": th.get("displayName"), "a": ta.get("displayName"),
                    "h2": th.get("shortDisplayName") or "", "a2": ta.get("shortDisplayName") or "", "fh": fh, "fa": fa})
    time.sleep(0.2)
    return out


def half_time(slug, eid, fh, fa):
    """ESPN maç özetinden ilk yarı skoru (yoksa None)."""
    try:
        j = http(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/summary?event={eid}")
        comp = j["header"]["competitions"][0]
        side = {c.get("homeAway"): c for c in comp["competitors"]}
        hh = int(float(side["home"]["linescores"][0]["displayValue"]))
        ha = int(float(side["away"]["linescores"][0]["displayValue"]))
        return (hh, ha) if hh <= fh and ha <= fa else (None, None)
    except Exception:
        return None, None


def main():
    days_back = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    now = dt.datetime.now(dt.timezone.utc)
    today_tr = (now + dt.timedelta(hours=3)).date()
    want = {(today_tr - dt.timedelta(days=i)).isoformat() for i in range(1, days_back + 1)}
    fx = json.load(open(os.path.join(LIVE, "fixtures.json"), encoding="utf-8")).get("rows", [])
    tp = os.path.join(LIVE, "true_odds.json")
    true = json.load(open(tp, encoding="utf-8")).get("rows", {}) if os.path.exists(tp) else {}
    mp = os.path.join(bd.DATA, "manifest.json")
    man = json.load(open(mp, encoding="utf-8"))
    L = man["leagues"]
    by_code = {}
    for r in fx:
        t = TOUR.get(str(r.get("tid")))
        if not t or not r.get("start"):
            continue
        st = dt.datetime.fromisoformat(r["start"].replace("Z", "+00:00"))
        if (st + dt.timedelta(hours=3)).date().isoformat() not in want or st > now - dt.timedelta(hours=2, minutes=15):
            continue
        by_code.setdefault(t[0], []).append(r)
    added, unmatched, noname = 0, 0, 0
    for code, rows in sorted(by_code.items()):
        t = next(v for v in TOUR.values() if v[0] == code)
        slug = t[1]
        old = bd.load_existing(code) if code in L else {}
        names = sorted({x for r in old.values() if (r["d"] or "") >= "2024-07-01" for x in (r["h"], r["a"])})
        espn = {}
        for r in rows:
            utc_day = r["start"][:10]
            for d0 in (utc_day, (dt.date.fromisoformat(utc_day) - dt.timedelta(days=1)).isoformat()):
                if d0 not in espn:
                    espn[d0] = espn_day(slug, d0)
        recs = dict(old)
        n0 = len(recs)
        for r in rows:
            pool = espn.get(r["start"][:10], []) + espn.get((dt.date.fromisoformat(r["start"][:10]) - dt.timedelta(days=1)).isoformat(), [])
            ev = next((e for e in pool if (same(r["h"], e["h"]) or same(r["h"], e["h2"]))
                       and (same(r["a"], e["a"]) or same(r["a"], e["a2"]))), None)
            if not ev:
                unmatched += 1
                continue
            if code.startswith("X-"):
                h, a = ev["h"], ev["a"]
            else:                                     # Football-Data ligleri: arşivdeki adlar
                h = next((n for n in names if same(r["h"], n) or same(ev["h"], n)), None)
                a = next((n for n in names if same(r["a"], n) or same(ev["a"], n)), None)
                if not h or not a or h == a:
                    noname += 1
                    continue
            odds = dict(true.get(r["id"]) or {})
            for o, c in PAIRS:
                odds[o] = odds.get(o) or r.get(o)
                odds[c] = odds.get(c) or r.get(c)
            if not all((odds.get(k) or 0) > 1 for k in ("oH", "oD", "oA")):
                continue
            # tarih/saat: Football-Data liglerinde İngiltere saati (onların kaydıyla aynı gün), ek gruplarda UTC (ESPN gibi)
            from zoneinfo import ZoneInfo
            st = dt.datetime.fromisoformat(r["start"].replace("Z", "+00:00"))
            st = st if code.startswith("X-") else st.astimezone(ZoneInfo("Europe/London"))
            d = st.date().isoformat()
            rec = dict.fromkeys(bd.COLS)
            rec.update(d=d, t=st.strftime("%H:%M"), s=bd.season_of(d) if hasattr(bd, "season_of") else None, h=h, a=a,
                       fh=ev["fh"], fa=ev["fa"])
            if rec["s"] is None:
                y = st.year if st.month >= 7 else st.year - 1
                rec["s"] = f"{y}/{str(y + 1)[2:]}"
            for k in ("oH", "oD", "oA", "cH", "cD", "cA", "oO", "oU", "cO", "cU"):
                if k in rec:
                    rec[k] = odds.get(k)
            k = bd.key(rec)
            if k in recs:
                continue
            rec["hh"], rec["ha"] = half_time(slug, ev["id"], ev["fh"], ev["fa"])
            recs[k] = rec
        if len(recs) == n0:
            continue
        info = bd.write_league(code, recs)
        entry = L.get(code, {})
        if code not in L:
            entry.update(country=t[2], name=t[3], source="oddspapi", type="supplement",
                         source_url="https://oddspapi.io/en/docs/get-historical-odds")
        entry.update(info)
        L[code] = entry
        added += len(recs) - n0
        print(f"{code}: +{len(recs) - n0}")
    man["total_matches"] = sum(v["matches"] for v in L.values())
    json.dump(man, open(mp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"gece eklemesi: +{added} maç (skor bulunamayan {unmatched}, takım adı eşleşmeyen {noname}), toplam {man['total_matches']}")


if __name__ == "__main__":
    main()
