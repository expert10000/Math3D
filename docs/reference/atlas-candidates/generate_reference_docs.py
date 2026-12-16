"""Generate human-readable formula and A–Z reference indexes from the saved data."""
import csv,json
from collections import defaultdict, Counter
from pathlib import Path
import argparse
root=Path(__file__).parent
parser=argparse.ArgumentParser()
parser.add_argument("--check",action="store_true")
check=parser.parse_args().check
def write(p,lines):
    content="\n".join(lines).rstrip()+"\n"
    if check:assert p.read_text()==content,f"Stale {p}"
    else:p.write_text(content)
def groups(items,key):
    result=defaultdict(list)
    for it in items:result[key(it)].append(it)
    return sorted(result.items())
def span(d):
    return ("[" if d['includeMin'] else "(")+d['min']+", "+d['max']+("]" if d['includeMax'] else ")")+(" (periodic)" if d.get('periodic') else "")
def alphabet(name):
    ch=name[0].upper()
    return ch if ch.isalpha() else "#"
for mode in ('curve','surface'):
    p=root/(mode+'s')
    data=json.loads((p/(mode+'-catalog.json')).read_text())[mode+'s']
    ordered=sorted(data,key=lambda e:e['name'].casefold())
    lines=[f"# Math3D {mode.title()} Atlas — {len(data)} mathematical definitions","","Independent normalized formulas; linked pages are family references, not source equation image transcriptions. Offline smoke tests are distinct from native editor acceptance and scientific qualification.",""]
    for category,entries in groups(ordered,lambda e:e['category']):
        lines += ["## "+category.title(),""]
        for e in entries:
            lines += [f"### {e['name']} — `{e['id']}`","", "**Parameters:** "+(", ".join(f"`{k}={v['default']}` ({v['constraint']})" for k,v in e['parameters'].items()) or "none")+".",""]
            for i,r in enumerate(e['representations']):
                lines += ["**"+r['kind'].title()+(" (canonical)" if i==e['canonicalRepresentation'] else "")+":**","",f"$${r['latex']}$$","", "`"+(r["expressions"]["F"]+" = 0" if r['kind']=='implicit' else "; ".join(k+" = "+v for k,v in r['expressions'].items()))+"`",""]
                if r.get('plotIntervals'):lines += ["Display intervals: "+", ".join(span(d) for d in r['plotIntervals'])+".",""]
                if r.get('plotDomain'):lines += ["Display chart: "+", ".join(k+": "+span(d) for k,d in r['plotDomain'].items())+".",""]
                if r.get('plotWindow') or r.get('plotBox'):lines += ["Plot bounds: "+str(r.get('plotWindow',r.get('plotBox')))+"; relation: "+r['relationToCanonical']+".",""]
                for key in ('constraints','excludeWhen','dynamicBreakpoints','seams'):
                    if r.get(key):lines += [f"**{key}:** `{json.dumps(r[key],ensure_ascii=False)}`",""]
            lines += ["**Domain:** "+e['domainNotes'],"","**Geometry:** "+e['geometryNotes'],""]
            if e.get('topologyNotes'):lines += ["**Topology:** "+e['topologyNotes'],""]
            if e.get('curvatureReference'):
                cr=e['curvatureReference'];lines += ["**Curvature reference:** "+", ".join(f"`{k}={v}`" for k,v in cr['expressions'].items())+"; "+cr['normalConvention']+"; "+cr['applies']+".",""]
            if e.get('existingNativeAtlasId'):lines += ["**Existing Atlas v1 ID:** `"+e['existingNativeAtlasId']+"`.",""]
            lines += ["**Capabilities:** "+(", ".join(e['requiresCapabilities']) or "standard expressions and plotting")+".","","**Presets:** "+("; ".join(q['name']+" "+json.dumps(q['values']) for q in e['presets']) or "default")+".","",f"**Reference:** [MathCurve — {e['name']}]({e['source']['url']}).","",e["source"]["relationship"],""]
            if e["source"].get("formulaReferences"):
                lines += ["**Additional formula references:** "+", ".join(f"[{i+1}]({url})" for i,url in enumerate(e["source"]["formulaReferences"]))+".",""]
            lines += ["---",""]
    write(p/'FORMULAS.md',lines)
    lines=["# A–Z atlas index","","Candidate names are independently normalized; related examples are not claims of family equivalence. Links are discovery identifiers, not native recipe IDs.","","## Mathematical candidates (offline-tested; native availability checked per representation)",""]
    for letter,entries in groups(ordered,lambda e:alphabet(e['name'])):
        lines += ["### "+letter,""]+[f"- **{e['name']}** — `{e['id']}` · {e['category']} · [reference]({e['source']['url']})" for e in entries]+[""]
    for file,title in [('source-coverage.csv','English'),('source-coverage-fr.csv','French')]:
        if not (p/file).exists():continue
        rows=list(csv.DictReader((p/file).open(encoding='utf-8-sig')))
        mapped=sum(bool(r['atlas_ids']) for r in rows)
        lines += [f"## {title} alphabetical reference inventory","",f"{len(rows)} source links; {mapped} linked to candidates or related examples, {len(rows)-mapped} pending editorial/mathematical review.",""]
        for letter,entries in groups(rows,lambda r:alphabet(r['reference_page'])):
            lines += ["### "+letter,""]
            for r in entries:
                status=r['status'].replace('_',' ')
                suffix=f": {r['atlas_ids']}" if r['atlas_ids'] else ""
                lines.append(f"- [{r['reference_page']}]({r['source_url']}) — {status}{suffix} (link {r['source_link_id']})")
            lines.append("")
    write(p/'ALPHABETICAL_INDEX.md',lines)
