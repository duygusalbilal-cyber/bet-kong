#!/usr/bin/env python3
"""
BET KONG - Ana arşivde 2026 kaydı olmayan liglere/kupalara Bet365 ilk + son fiyat ekler.

- Oranlar: OddsPapi oran geçmişi (/historical-odds kota harcamaz).
  /fixtures turnuva başına 1 istek (ilk kez), sonra her turnuva 30 günde bir yenilenir.
  Ayrı anahtar kullanır (EXPAND_ODDSPAPI_KEY, iş içinde ODDSPAPI_KEY olarak verilir);
  canlı maç listesinin kotasına dokunmaz.
- Skorlar: ESPN'in herkese açık skor tablosu (anahtarsız), tarih + takım adı eşleşmesiyle.
  Uzatma / penaltı ile biten maçlar alınmaz (90 dakika skoru belirsiz).
- Çıktı: data/live/expand.json (durum), data/live/expand_rows.json (merge_expand.py ana arşive ekler)
"""
import json, os, sys, time, datetime, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.argv = [sys.argv[0]]
import live_odds as L  # noqa: E402
import archive_odds as A  # noqa: E402

LIVE = os.path.join(L.ROOT, "data", "live")
SP = os.path.join(LIVE, "expand.json")
OUTP = os.path.join(LIVE, "expand_rows.json")
CACHE = os.path.join(LIVE, "espn_cache.json")
FROM = "2026-01-01T00:00:00Z"
CAP = 240
REFRESH_DAYS = 30
TIME_BUDGET = int(os.environ.get("EXPAND_MINUTES") or 52) * 60

# kod: (ülke, ad, [OddsPapi turnuva id], ESPN slug(lar), ana arşivde çakışan grup)
TARGETS = {
    "X-UEFA-CL": ("UEFA", "UEFA Champions League", ["7"], "uefa.champions uefa.champions_qual", "V-UEFA-CL"),
    "X-UEFA-EL": ("UEFA", "UEFA Europa League", ["679"], "uefa.europa uefa.europa_qual", "V-UEFA-EL"),
    "X-UEFA-ECL": ("UEFA", "UEFA Conference League", ["34480"], "uefa.europa.conf uefa.europa.conf_qual", "V-UEFA-ECL"),
    "X-UEFA-NL": ("UEFA", "UEFA Nations League", ["23755"], "uefa.nations", "V-UEFA-NL"),
    "X-WC": ("FIFA", "FIFA World Cup", ["16", "24660"], "fifa.world", None),
    "X-WCQ-UEFA": ("FIFA", "FIFA World Cup Qualifiers - UEFA", ["11"], "fifa.worldq.uefa", "V-WCQ-UEFA"),
    "X-WCQ-CAF": ("FIFA", "FIFA World Cup Qualifiers - CAF", ["13"], "fifa.worldq.caf", "V-WCQ-CAF"),
    "X-WCQ-CONCACAF": ("FIFA", "FIFA World Cup Qualifiers - CONCACAF", ["14"], "fifa.worldq.concacaf", "V-WCQ-CONCACAF"),
    "X-WCQ-PO": ("FIFA", "FIFA World Cup Qualifiers - Play-offs", ["20434"], "fifa.wcq.ply", "V-WCQ-PO"),
    "X-INT-FRL": ("Uluslararası", "International Friendlies", ["851"], "fifa.friendly", "V-INT-FRL"),
    "X-CON-LIB": ("CONMEBOL", "Copa Libertadores", ["384"], "conmebol.libertadores", "V-CON-LIB"),
    "X-CON-SUD": ("CONMEBOL", "Copa Sudamericana", ["480"], "conmebol.sudamericana", None),
    "X-CONCACAF-CC": ("CONCACAF", "CONCACAF Champions Cup", ["498"], "concacaf.champions concacaf.champions_cup", None),
    "X-AFC-CL": ("AFC", "AFC Champions League Elite", ["463"], "afc.champions afc.champions_qual", None),
    "X-CAF-CL": ("CAF", "CAF Champions League", ["1054"], "caf.champions", None),
    "X-CAF-CC": ("CAF", "CAF Confederation Cup", ["1115"], "caf.confed", None),
    "X-ENG-FAC": ("İngiltere", "FA Cup", ["19"], "eng.fa eng.fa_qual", "V-ENG-FAC"),
    "X-ENG-EFL": ("İngiltere", "EFL Cup", ["21"], "eng.league_cup", "V-ENG-EFL"),
    "X-ESP-CDR": ("İspanya", "Copa del Rey", ["329"], "esp.copa_del_rey", "V-ESP-CDR"),
    "X-GER-DFB": ("Almanya", "DFB-Pokal", ["217"], "ger.dfb_pokal", "V-GER-DFB"),
    "X-ITA-CI": ("İtalya", "Coppa Italia", ["328"], "ita.coppa_italia", "V-ITA-CI"),
    "X-FRA-CDF": ("Fransa", "Coupe de France", ["335"], "fra.coupe_de_france", None),
    "X-NED-CUP": ("Hollanda", "KNVB Beker", ["330"], "ned.cup", None),
    "X-POR-TACA": ("Portekiz", "Taça de Portugal", ["336"], "por.taca.portugal", None),
    "X-SCO-CUP": ("İskoçya", "Scottish Cup", ["347"], "sco.tennents", None),
    "X-BRA-CDB": ("Brezilya", "Copa do Brasil", ["373"], "bra.copa_do_brazil", None),
    "X-ARG-COPA": ("Arjantin", "Copa Argentina", ["1024"], "arg.copa", None),
    "X-USA-OC": ("ABD", "US Open Cup", ["495"], "usa.open", None),
    "X-BRA-B": ("Brezilya", "Serie B", ["390"], "bra.2", None),
    "X-ARG-2": ("Arjantin", "Primera Nacional", ["703"], "arg.2", None),
    "X-ARG-3": ("Arjantin", "Primera B", ["1347"], "arg.3", None),
    "X-CHI-1": ("Şili", "Primera División", ["244", "27665"], "chi.1", None),
    "X-COL-1": ("Kolombiya", "Primera A", ["241", "27072"], "col.1", None),
    "X-ECU-1": ("Ekvador", "LigaPro", ["240"], "ecu.1", None),
    "X-PER-1": ("Peru", "Liga 1", ["406"], "per.1", None),
    "X-URU-1": ("Uruguay", "Primera División", ["278"], "uru.1", None),
    "X-URU-2": ("Uruguay", "Segunda División", ["1908"], "uru.2", None),
    "X-PAR-1": ("Paraguay", "Primera División", ["693"], "par.1", None),
    "X-BOL-1": ("Bolivya", "División Profesional", ["33980"], "bol.1", None),
    "X-VEN-1": ("Venezuela", "Primera División", ["231"], "ven.1", None),
    "X-CRC-1": ("Kosta Rika", "Primera División", ["84", "27092", "27094"], "crc.1", None),
    "X-GUA-1": ("Guatemala", "Liga Nacional", ["27396"], "gua.1", None),
    "X-HON-1": ("Honduras", "Liga Nacional", ["27414"], "hon.1", None),
    "X-SLV-1": ("El Salvador", "Primera División", ["27088"], "slv.1", None),
    "X-MEX-2": ("Meksika", "Liga de Expansión MX", ["27382"], "mex.2", None),
    "X-USA-USL": ("ABD", "USL Championship", ["28163"], "usa.usl.1", None),
    "X-USA-USL1": ("ABD", "USL League One", ["28165"], "usa.usl.l1", None),
    "X-AUS-AL": ("Avustralya", "A-League", ["136"], "aus.1", "V-AUS-AL"),
    "X-KSA-1": ("Suudi Arabistan", "Saudi Pro League", ["955"], "ksa.1", None),
    "X-IND-ISL": ("Hindistan", "Indian Super League", ["1900"], "ind.1", None),
    "X-RSA-1": ("Güney Afrika", "Premiership", ["358"], "rsa.1", None),
    "X-NED-2": ("Hollanda", "Eerste Divisie", ["131"], "ned.2", None),
    "X-RUS-1": ("Rusya", "Premier League", ["203"], "rus.1", None),
}
TID = {tid: code for code, t in TARGETS.items() for tid in t[2]}
SHARED = os.environ.get("EXPAND_SHARED") == "1"   # ayrı anahtar yoksa canlı listenin anahtarı, onun payı korunarak


def shared_budget():
    """Ortak anahtarda maç listesi için kalan istek: aylık sınırdan canlı liste + arşiv harcaması ve
    ay sonuna kadar canlı liste için günde 6 istek pay düşülür."""
    import calendar
    sp = os.path.join(LIVE, "state.json")
    stl = json.load(open(sp, encoding="utf-8")) if os.path.exists(sp) else {}
    month = now().strftime("%Y-%m")
    used = stl.get("calls_month", 0) if stl.get("month") == month else 0
    ap = os.path.join(LIVE, "archive.json")
    arc = json.load(open(ap, encoding="utf-8")) if os.path.exists(ap) else {}
    used += arc.get("calls", {}).get(month, 0)
    today = now().date()
    left_days = calendar.monthrange(today.year, today.month)[1] - today.day + 1
    return L.MONTHLY_CAP - used - 4 * left_days


def charge_shared(n):
    """Ortak anahtarla yapılan istekleri arşiv sayacına yaz: canlı liste kendi hesabında görsün."""
    ap = os.path.join(LIVE, "archive.json")
    arc = json.load(open(ap, encoding="utf-8")) if os.path.exists(ap) else {}
    m = now().strftime("%Y-%m")
    arc.setdefault("calls", {})[m] = arc["calls"].get(m, 0) + n
    json.dump(arc, open(ap, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))


def now():
    return datetime.datetime.now(datetime.timezone.utc)


def http(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 bet-kong", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def same(a, b):
    """Takım adı eşleşmesi (football-data ad tablosu olmadan)."""
    if not a or not b:
        return False
    if a == b:
        return True
    X, Y = A.toks(a.replace("oe", "o").replace("ue", "u")), A.toks(b.replace("oe", "o").replace("ue", "u"))
    short, long_ = (X, Y) if len(X) <= len(Y) else (Y, X)
    hit = sum(1 for t in short if any(u.startswith(t[:5]) or t.startswith(u[:5]) for u in long_ if min(len(t), len(u)) >= 3))
    return hit >= max(1, len(short) - (1 if len(short) >= 3 else 0))


def find(rec, by):
    t0 = A.ts(rec.get("start"))
    if not t0:
        return None
    for dd in (0, -1, 1):
        d = (t0 + datetime.timedelta(days=dd)).strftime("%Y-%m-%d")
        for r in by.get(d, []):
            if r["d"] != d:
                continue
            if (same(rec["h"], r["h"]) or same(rec["h"], r["h2"])) and (same(rec["a"], r["a"]) or same(rec["a"], r["a2"])):
                return r
    return None


def espn_day(slug, day):
    """Bir günün normal sürede biten maçları (ESPN tarih aralığı kabul etmiyor, gün gün sorulur)."""
    try:
        j = http(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{slug}/scoreboard?dates={day.replace('-', '')}")
    except Exception as e:
        print("ESPN", slug, day, str(e)[:80])
        return None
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

        def half(c):
            ls = c.get("linescores") or []
            try:
                return int(float(ls[0].get("value"))) if ls else None
            except (TypeError, ValueError, AttributeError):
                return None
        hh, ha = half(side["home"]), half(side["away"])
        if hh is None or ha is None or hh > fh or ha > fa:
            hh = ha = None
        th, ta = side["home"].get("team") or {}, side["away"].get("team") or {}
        out.append({"d": (ev.get("date") or day)[:10], "h": th.get("displayName") or th.get("name"), "a": ta.get("displayName") or ta.get("name"),
                    "h2": th.get("shortDisplayName") or th.get("name") or "", "a2": ta.get("shortDisplayName") or ta.get("name") or "",
                    "fh": fh, "fa": fa, "hh": hh, "ha": ha})
    time.sleep(0.15)
    return out


def espn_results(slug, days, cache):
    c = cache.setdefault(slug, {})
    old = (now() - datetime.timedelta(days=3)).strftime("%Y-%m-%d")
    by = {}
    for day in sorted(days):
        got = c.get(day)
        if got is None:
            got = espn_day(slug, day)
            if got is None:
                continue
            if day < old:
                c[day] = got
        for r in got:
            by.setdefault(r["d"], []).append(r)
    return by


def main():
    st = json.load(open(SP, encoding="utf-8")) if os.path.exists(SP) else {}
    for k in ("calls", "listed", "queue", "done"):
        st.setdefault(k, {})
    month = now().strftime("%Y-%m")
    msgs = []
    mk = os.path.join(LIVE, "markets.json")
    if os.path.exists(mk):
        L.MK.update(json.load(open(mk, encoding="utf-8")))
    got = fail = 0
    t_end = time.time() + TIME_BUDGET
    if not L.KEY:
        msgs.append("OddsPapi anahtarı yok: yeni maç listesi ve oran geçmişi alınamadı")
    elif not L.MK:
        msgs.append("markets.json yok")
    else:
        for tid, code in TID.items():
            last = st["listed"].get(tid)
            if last and (now() - A.ts(last)).days < REFRESH_DAYS:
                continue
            if st["calls"].get(month, 0) + 1 > CAP:
                msgs.append("aylık kota sınırı")
                break
            if SHARED and shared_budget() < 1:
                msgs.append("ortak anahtarda canlı liste payı korunuyor, kalan turnuvalar sonraki aya")
                break
            L.calls = 0
            j, sc = L.get("fixtures", tournamentId=tid, statusId=2, **{"from": FROM})
            st["calls"][month] = st["calls"].get(month, 0) + L.calls
            if SHARED:
                charge_shared(L.calls)
            n = 0
            for fx in L.as_list(j):
                if not isinstance(fx, dict) or fx.get("statusId", 2) != 2:
                    continue
                fid = fx.get("fixtureId")
                if fid and fid not in st["done"] and fid not in st["queue"]:
                    st["queue"][fid] = {"start": fx.get("startTime"), "h": fx.get("participant1Name"), "a": fx.get("participant2Name"), "tid": tid}
                    n += 1
            if sc == 200:
                st["listed"][tid] = now().strftime("%Y-%m-%dT%H:%M:%SZ")
            elif sc in (401, 403):
                msgs.append(f"{code} {sc}: {str(j)[:120]}")
                break
            msgs.append(f"{code}/{tid}: {sc} +{n}")
        json.dump(st, open(SP, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        for fid in sorted(st["queue"], key=lambda k: st["queue"][k].get("start") or ""):
            if time.time() > t_end:
                break
            q = st["queue"][fid]
            t0 = A.ts(q.get("start"))
            if not t0 or t0 > now() - datetime.timedelta(hours=3):
                continue
            j, sc = A.hist_get(fid)
            if sc != 200:
                q["err"] = q.get("err", 0) + 1
                fail += 1
                if sc in (401, 403) and fail >= 3:
                    break
                if q["err"] >= 3:
                    st["done"][fid] = {**q, "skip": str(sc)}
                    del st["queue"][fid]
                continue
            op, cl = A.open_close(j, q["start"])
            rec = {**q}
            if op and op.get("oH") and op.get("oD") and op.get("oA"):
                rec.update({k: op.get(k) for k in ("oH", "oD", "oA", "oO", "oU")})
                rec.update({"c" + k[1:]: cl.get(k) for k in ("oH", "oD", "oA", "oO", "oU")})
                rec.update({"kY": op.get("kY"), "kN": op.get("kN"), "ckY": cl.get("kY"), "ckN": cl.get("kN"), "kg": 1})
                got += 1
            else:
                rec["skip"] = "bet365 yok"
            st["done"][fid] = rec
            del st["queue"][fid]
            if got and got % 100 == 0:
                json.dump(st, open(SP, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        msgs.append(f"oran geçmişi: {got} yeni, {fail} hata, kuyruk {len(st['queue'])}")

    need = {TID.get(str(r.get("tid"))) for r in st["done"].values() if r.get("oH") and not r.get("skip")}
    rows, matched, unmatched = {}, 0, 0
    cache = json.load(open(CACHE, encoding="utf-8")) if os.path.exists(CACHE) else {}
    for code in sorted(c for c in need if c):
        days = set()
        for r in st["done"].values():
            t0 = A.ts(r.get("start")) if TID.get(str(r.get("tid"))) == code and r.get("oH") else None
            if t0:
                days.update((t0 + datetime.timedelta(days=dd)).strftime("%Y-%m-%d") for dd in (-1, 0, 1))
        res = {}
        for slug in TARGETS[code][3].split():
            for d, v in espn_results(slug, days, cache).items():
                res.setdefault(d, []).extend(v)
        for fid, r in st["done"].items():
            if TID.get(str(r.get("tid"))) != code or r.get("skip") or not all(r.get(k) for k in ("oH", "oD", "oA")):
                continue
            fr = find(r, res)
            if not fr:
                unmatched += 1
                continue
            matched += 1
            d = fr["d"]
            row = {"d": d, "t": (r.get("start") or "")[11:16], "s": A.season_of(d), "h": fr["h"], "a": fr["a"],
                   "fh": fr["fh"], "fa": fr["fa"], "hh": fr.get("hh"), "ha": fr.get("ha"), "id": fid}
            row.update({k: r.get(k) for k in ("oH", "oD", "oA", "cH", "cD", "cA", "oO", "oU", "cO", "cU")})
            rows.setdefault(code, []).append(row)
    out = {"generated_at": now().strftime("%Y-%m-%dT%H:%M:%SZ"),
           "source": "OddsPapi Bet365 oran geçmişi + ESPN skorları",
           "leagues": {c: {"country": TARGETS[c][0], "name": TARGETS[c][1], "overlap": TARGETS[c][4],
                           "rows": sorted(v, key=lambda x: (x["d"], x["h"]))} for c, v in rows.items()}}
    json.dump(out, open(OUTP, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    msgs.append(f"skor eşleşen {matched}, eşleşmeyen {unmatched}")
    st["status"] = {"at": out["generated_at"], "msg": " | ".join(msgs), "queue": len(st["queue"]), "done": len(st["done"]),
                    "rows": matched, "calls_month": st["calls"].get(month, 0)}
    json.dump(st, open(SP, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(" | ".join(msgs))


if __name__ == "__main__":
    main()
