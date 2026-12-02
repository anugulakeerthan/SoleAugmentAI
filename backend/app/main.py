import os, io, time, sqlite3, base64, uuid
from pathlib import Path
import numpy as np, httpx
from PIL import Image
from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
S = ROOT / "storage"
for d in ("catalogue", "generated", "queries"): (S / d).mkdir(parents=True, exist_ok=True)
DB = ROOT / "soleaugment.db"
EXT = {".jpg", ".jpeg", ".png", ".webp"}; MAX = 10 * 1024 * 1024
CATS = ["sneakers", "sandals", "heels", "boots", "formal"]

def db():
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row; return c
with db() as c:
    c.executescript("""create table if not exists images(id integer primary key,name text,category text,product text,kind text,path text,parent_id integer,prompt text,created text default current_timestamp);
create table if not exists emb(image_id integer primary key,vec blob);
create table if not exists queries(id integer primary key,path text,product text);
create table if not exists log(id integer primary key,kind text,detail text,created text default current_timestamp);""")
def log(k, d):
    with db() as c: c.execute("insert into log(kind,detail) values(?,?)", (k, d))
def rows(sql, a=()):
    with db() as c: return [dict(r) for r in c.execute(sql, a)]

app = FastAPI(title="SoleAugment AI API")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])
app.mount("/files", StaticFiles(directory=S), name="files")

async def check(f: UploadFile):
    ext = Path(f.filename or "").suffix.lower()
    if ext not in EXT: raise HTTPException(400, "Only JPG, JPEG, PNG, WEBP allowed")
    data = await f.read()
    if len(data) > MAX: raise HTTPException(400, "File exceeds 10 MB")
    try: Image.open(io.BytesIO(data)).verify()
    except Exception: raise HTTPException(400, "Not a valid image")
    return data, ext
def put(folder, data, ext):
    n = f"{uuid.uuid4().hex}{ext}"; (S / folder / n).write_bytes(data); return f"{folder}/{n}"
def add(name, cat, prod, kind, path, parent=None, prompt=None):
    with db() as c:
        return c.execute("insert into images(name,category,product,kind,path,parent_id,prompt) values(?,?,?,?,?,?,?)", (name, cat, prod, kind, path, parent, prompt)).lastrowid

# ---------- dataset / gallery ----------
@app.get("/api/images")
def images(kind: str = "", q: str = "", category: str = ""):
    sql, a = "select * from images where 1=1", []
    if kind: sql += " and kind=?"; a.append(kind)
    if category: sql += " and category=?"; a.append(category)
    if q: sql += " and name like ?"; a.append(f"%{q}%")
    return rows(sql + " order by id desc", a)
@app.post("/api/images")
async def upload(file: UploadFile = File(...), category: str = Form("sneakers"), product: str = Form("")):
    if category not in CATS: raise HTTPException(400, f"category must be one of {CATS}")
    data, ext = await check(file)
    i = add(file.filename, category, product or Path(file.filename).stem, "catalogue", put("catalogue", data, ext))
    log("upload", file.filename); return {"id": i}
@app.delete("/api/images/{i}")
def delete(i: int):
    r = rows("select * from images where id=?", (i,))
    if not r: raise HTTPException(404, "Not found")
    (S / r[0]["path"]).unlink(missing_ok=True)
    with db() as c: c.execute("delete from images where id=?", (i,)); c.execute("delete from emb where image_id=?", (i,))
    log("delete", r[0]["name"]); return {"ok": True}

# ---------- generation ----------
def cfg(): return dict(url=os.getenv("IMAGE_API_URL", ""), key=os.getenv("IMAGE_API_KEY", ""), model=os.getenv("IMAGE_MODEL", ""))
@app.post("/api/augment/generate")
async def generate(image_id: int = Form(...), prompt: str = Form(""), environment: str = Form("studio"), lighting: str = Form("soft"),
                   background: str = Form("white"), shadow: str = Form("medium"), n: int = Form(1)):
    c = cfg()
    if not c["key"]: raise HTTPException(503, "No IMAGE_API_KEY set. Copy backend/.env.example to backend/.env and add your key.")
    r = rows("select * from images where id=?", (image_id,))
    if not r: raise HTTPException(404, "Image not found")
    src = S / r[0]["path"]
    if not src.exists(): raise HTTPException(404, "Source file missing on disk")
    full = (f"{prompt}. Environment: {environment}. Lighting: {lighting}. Background: {background}. Shadow: {shadow}. "
            "Keep the shoe EXACTLY identical: same shape, design, colour, material, sole, straps, patterns and brand details. Change only the environment.")
    try:
        async with httpx.AsyncClient(timeout=180) as h:
            resp = await h.post(c["url"], headers={"Authorization": f"Bearer {c['key']}"},
                data={"model": c["model"], "prompt": full, "n": str(min(max(n, 1), 4))},
                files={"image": (src.name, src.read_bytes(), "image/png" if src.suffix == ".png" else "image/jpeg")})
    except Exception as e: raise HTTPException(502, f"Could not reach image API: {e}")
    if resp.status_code != 200: raise HTTPException(502, f"Provider error {resp.status_code}: {resp.text[:500]}")
    out = []
    for d in resp.json().get("data", []):
        if not d.get("b64_json"): continue
        p = put("generated", base64.b64decode(d["b64_json"]), ".png")
        out.append(add(f"gen_{r[0]['name']}", r[0]["category"], r[0]["product"], "generated", p, image_id, full))
    if not out: raise HTTPException(502, "Provider returned no images")
    log("augment", f"{len(out)} from {r[0]['name']}")
    return {"ids": out, "images": rows(f"select * from images where id in ({','.join('?'*len(out))})", out)}
@app.post("/api/augment/conventional")
def conventional(image_id: int = Form(...)):
    r = rows("select * from images where id=?", (image_id,))
    if not r: raise HTTPException(404, "Not found")
    im = Image.open(S / r[0]["path"]).convert("RGB").transpose(Image.FLIP_LEFT_RIGHT).rotate(8, expand=True, fillcolor=(255, 255, 255))
    b = io.BytesIO(); im.save(b, "PNG")
    i = add(f"aug_{r[0]['name']}", r[0]["category"], r[0]["product"], "augmented", put("generated", b.getvalue(), ".png"), image_id)
    log("augment", "conventional"); return {"id": i}

# ---------- embeddings / search ----------
_m = {}
def model():
    if not _m:
        import torch, open_clip
        m, _, pre = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k"); m.eval()
        _m.update(m=m, pre=pre, torch=torch)
    return _m
def embed(data: bytes):
    try: M = model()
    except Exception as e: raise HTTPException(500, f"OpenCLIP failed to load: {e}")
    t = M["pre"](Image.open(io.BytesIO(data)).convert("RGB")).unsqueeze(0)
    with M["torch"].no_grad(): v = M["m"].encode_image(t)[0].numpy().astype("float32")
    return v / np.linalg.norm(v)
def emb_of(r):
    with db() as c:
        x = c.execute("select vec from emb where image_id=?", (r["id"],)).fetchone()
        if x: return np.frombuffer(x[0], dtype="float32")
        p = S / r["path"]
        if not p.exists(): return None
        v = embed(p.read_bytes()); c.execute("insert into emb values(?,?)", (r["id"], v.tobytes())); return v
def gallery(kinds):
    out = []
    for r in rows(f"select * from images where kind in ({','.join('?'*len(kinds))})", kinds):
        v = emb_of(r)
        if v is not None: out.append((r, v))
    return out
@app.post("/api/search")
async def search(file: UploadFile = File(...), include_generated: bool = Form(False)):
    data, _ = await check(file); t = time.perf_counter()
    G = gallery(["catalogue", "generated", "augmented"] if include_generated else ["catalogue"])
    if not G: raise HTTPException(400, "Catalogue is empty. Upload images first.")
    q = embed(data); sc = np.array([v @ q for _, v in G]); top = np.argsort(-sc)[:5]
    ms = (time.perf_counter() - t) * 1000; log("search", file.filename)
    return {"results": [{**G[i][0], "similarity": float(sc[i])} for i in top], "search_ms": round(ms, 1), "note": "Cosine similarity, not a probability."}

# ---------- evaluation ----------
@app.get("/api/evaluation/queries")
def qlist(): return rows("select * from queries")
@app.post("/api/evaluation/queries")
async def qadd(file: UploadFile = File(...), product: str = Form(...)):
    data, ext = await check(file)
    with db() as c: c.execute("insert into queries(path,product) values(?,?)", (put("queries", data, ext), product))
    return {"ok": True}
@app.delete("/api/evaluation/queries/{i}")
def qdel(i: int):
    with db() as c: c.execute("delete from queries where id=?", (i,))
    return {"ok": True}
def score(Q, G):
    r1 = r5 = ap = 0; lat = []
    for q, prod in Q:
        t = time.perf_counter(); sc = np.array([v @ q for _, v in G]); o = np.argsort(-sc); lat.append((time.perf_counter() - t) * 1000)
        rel = [G[i][0]["product"] == prod for i in o]; n = sum(rel)
        r1 += rel[0]; r5 += any(rel[:5]); hits = 0; s = 0
        for k, x in enumerate(rel, 1):
            if x: hits += 1; s += hits / k
        ap += s / n
    m = len(Q); return dict(recall_at_1=r1 / m, recall_at_5=r5 / m, mAP=ap / m, latency_ms=float(np.mean(lat)), gallery_size=len(G))
@app.get("/api/evaluation/run")
def evaluate():
    qs = rows("select * from queries"); base = gallery(["catalogue"]); prop = gallery(["catalogue", "generated"])
    nb, ng = len(base), len(prop) - len(base)
    if len(qs) < 5 or nb < 2 or ng < 1:
        return {"ready": False, "reason": f"Need >=5 labelled queries (have {len(qs)}), >=2 catalogue images (have {nb}) and >=1 AI-generated image (have {ng}). Metrics not calculated."}
    Q = []
    for q in qs:
        p = S / q["path"]
        if p.exists() and any(r["product"] == q["product"] for r, _ in base): Q.append((embed(p.read_bytes()), q["product"]))
    if not Q: return {"ready": False, "reason": "No query's product label matches any catalogue image 'product' value."}
    return {"ready": True, "queries_used": len(Q), "baseline": score(Q, base), "proposed": score(Q, prop), "catalogue": nb, "generated": ng}

# ---------- dashboard / settings ----------
@app.get("/api/dashboard")
def dash():
    n = lambda k: rows("select count(*) n from images where kind=?", (k,))[0]["n"]
    return {"catalogue": n("catalogue"), "generated": n("generated"), "augmented": n("augmented"),
            "augment_ops": rows("select count(*) n from log where kind='augment'")[0]["n"],
            "searches": rows("select count(*) n from log where kind='search'")[0]["n"],
            "by_category": rows("select category name,count(*) value from images where kind='catalogue' group by category"),
            "recent": rows("select * from log order by id desc limit 8")}
@app.get("/api/settings")
def settings():
    c = cfg(); return {"backend": "ok", "api_configured": bool(c["key"]), "provider_url": c["url"], "image_model": c["model"],
        "embedding_model": "OpenCLIP ViT-B-32 (laion2b_s34b_b79k)", "storage": str(S), "version": "1.0.0"}
