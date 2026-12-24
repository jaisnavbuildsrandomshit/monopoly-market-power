"""Fetches CC0 models and materials from Poly Haven (glTF and JPEG). usage: fetch.py models|tex res id…"""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
UA={'User-Agent':'asset-fetch/1.0'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=90).read()
def save(u,p):
    if os.path.exists(p) and os.path.getsize(p): return
    os.makedirs(os.path.dirname(p),exist_ok=True); d=get(u); open(p,'wb').write(d)
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'.cache'))
kind,res,*ids=sys.argv[1:]
jobs=[]
def plan(i):
    out=[]
    try: f=json.loads(get('https://api.polyhaven.com/files/'+i))
    except Exception as e: print('no files for',i,e); return out
    if kind=='models':
        g=f['gltf']; r=res if res in g else sorted(g)[0]; e=g[r]['gltf']; out.append((e['url'],f'models/{i}/{i}.gltf'))
        for k,v in e['include'].items(): out.append((v['url'],f'models/{i}/{k}'))
    else:
        for name,key in (('Diffuse','color'),('nor_gl','normal'),('Rough','rough'),('Displacement','height'),('Metal','metal')):
            for cand in (name,name.lower(),{'Diffuse':'diff','Displacement':'disp','Rough':'rough','Metal':'metal'}.get(name,name)):
                if cand in f and res in f[cand] and 'jpg' in f[cand][res]: out.append((f[cand][res]['jpg']['url'],f'tex/{i}/{key}.jpg')); break
    return out
with ThreadPoolExecutor(8) as ex:
    for l in ex.map(plan,ids): jobs+=l
    list(ex.map(lambda j: save(*j),jobs))
print(kind,len(ids),'assets',len(jobs),'files')
