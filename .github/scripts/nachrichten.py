"""Holt offizielle Gesundheitsmeldungen und schreibt sie nach news.json. Schlägt alles fehl, bleibt die alte Datei stehen."""
import json, re, html, sys, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

QUELLEN = [("Bundesgesundheitsministerium", "https://www.bundesgesundheitsministerium.de/meldungen.xml", "bundesgesundheitsministerium.de"),
           ("RKI", "https://www.rki.de/SiteGlobals/Functions/RSSFeed/RSSGenerator.xml", "rki.de")]
name = lambda e: e.tag.rsplit("}", 1)[-1].lower()

def datum(t):
    t = (t or "").strip()
    for f in (parsedate_to_datetime, lambda x: datetime.fromisoformat(x.replace("Z", "+00:00"))):
        try:
            d = f(t)
            return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
        except Exception:
            pass

def lies(quelle, url, host):
    r = urllib.request.Request(url, headers={"User-Agent": "Messtagebuch-Nachrichten (+https://messtagebuch.dropsoft.tech)", "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml"})
    roh = urllib.request.urlopen(r, timeout=30).read(3_000_000)
    if b"<!ENTITY" in roh:
        raise ValueError("unerwartete Entitäten")
    aus = []
    for e in ET.fromstring(roh).iter():
        if name(e) not in ("item", "entry"):
            continue
        f = {}
        for k in e:
            f.setdefault(name(k), (k.text or "").strip() or k.get("href", ""))
        titel = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", html.unescape(f.get("title", ""))))).strip()
        link, d = f.get("link", ""), datum(f.get("pubdate") or f.get("published") or f.get("updated") or f.get("date"))
        u = urlparse(link)
        if titel and d and u.scheme == "https" and (u.hostname == host or (u.hostname or "").endswith("." + host)):
            aus.append({"titel": titel[:180], "link": link, "datum": d.astimezone(timezone.utc).strftime("%Y-%m-%d"), "quelle": quelle, "_t": d})
    print(quelle, len(aus), "Einträge", [(a["datum"], a["titel"][:60]) for a in aus[:3]])
    return aus

alle = []
for q in QUELLEN:
    try:
        alle += lies(*q)
    except Exception as x:
        print("FEHLER", q[0], type(x).__name__, x)
grenze = datetime.now(timezone.utc) - timedelta(days=90)
neu, gesehen = [], set()
for a in sorted(alle, key=lambda a: a["_t"], reverse=True):
    if a["_t"] >= grenze and a["titel"] not in gesehen and len(neu) < 8:
        gesehen.add(a["titel"]); neu.append({k: v for k, v in a.items() if k != "_t"})
if not neu:
    print("Keine aktuellen Meldungen, news.json bleibt unverändert."); sys.exit(0)
try:
    alt = json.load(open("news.json", encoding="utf-8")).get("meldungen")
except Exception:
    alt = None
if alt != neu:
    json.dump({"meldungen": neu}, open("news.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1); print("news.json aktualisiert")
