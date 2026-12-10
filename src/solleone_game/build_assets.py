"""Bake game assets (base map, heat map, masks) from the 5 m Torino rasters.
Run with the webgis env:  ~/miniconda3/envs/webgis/bin/python build_assets.py
"""
import json, base64, heapq, os
import numpy as np, rasterio
from rasterio.windows import from_bounds
from rasterio.warp import reproject, Resampling
from scipy import ndimage as ndi
from pyproj import Transformer
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.dirname(HERE)
X0, X1, Y0, Y1 = 396400, 397700, 4990150, 4991550       # EPSG:32632 crop, 5 m pixels
SMOOTH, THR, MIN_ISLAND = 7, 44.6, 40                  # 35 m smoothing, UTCI threshold, min island px
SCALE = 4                                              # base map: 4 canvas px per 5 m pixel

def crop(f, b=1):
    r = rasterio.open(os.path.join(SRC, f)); w = from_bounds(X0, Y0, X1, Y1, transform=r.transform)
    return r.read(b, window=w, boundless=True).astype(float)
def warp(f, res=Resampling.average):
    r = rasterio.open(os.path.join(SRC, f)); dst = np.full((H, W), np.nan, np.float32)
    reproject(r.read(1).astype(np.float32), dst, src_transform=r.transform, src_crs=r.crs, src_nodata=r.nodata,
              dst_transform=rasterio.transform.from_origin(X0, Y1, 5, 5), dst_crs="EPSG:32632", dst_nodata=np.nan, resampling=res)
    return dst

U = crop("UTCI_20260708_1500.tif"); H, W = U.shape
L = crop("landcover_area_5m.tif"); ROAD = crop("roads_5m.tif", 2) == 1
CAN = crop("trees_canopy_5m.tif", 1); CAN = np.nan_to_num(CAN)
DTM = warp("hackdtm.tif"); DSM = warp("hackdsm.tif", Resampling.max)
inarea = ~np.isnan(L) & (L != 255)
openm = ~np.isnan(U); water = (L == 6) & inarea
walk = (openm & ~water) | (openm & ROAD)
bldg = inarea & ~openm & ~water

to_utm = Transformer.from_crs(4326, 32632, always_xy=True); to_ll = Transformer.from_crs(32632, 4326, always_xy=True)
def px(lon, lat):
    x, y = to_utm.transform(lon, lat); return [int((Y1 - y) // 5), int((x - X0) // 5)]
_, ind = ndi.distance_transform_edt(~walk, return_indices=True)
snap = lambda p: [int(ind[0][p[0], p[1]]), int(ind[1][p[0], p[1]])]
start = snap(px(7.6974243, 45.0600276)); end = snap(px(7.6870348, 45.0651587))

# heat islands: smoothed UTCI over walkable pixels >= THR, connected, >= MIN_ISLAND px
Uz = np.where(walk, U, 0)
Us = np.where(walk, ndi.uniform_filter(Uz, SMOOTH) / np.maximum(ndi.uniform_filter(walk.astype(float), SMOOTH), 1e-6), np.nan)
yy, xx = np.mgrid[:H, :W]
safe0 = ((yy - start[0])**2 + (xx - start[1])**2 <= 12) | ((yy - end[0])**2 + (xx - end[1])**2 <= 12)
isl = walk & (Us >= THR) & ~safe0
lab, n = ndi.label(isl); sizes = ndi.sum(isl, lab, range(1, n + 1))
keepids = 1 + np.where(sizes >= MIN_ISLAND)[0]
island = np.isin(lab, keepids)

# suns: farthest-point samples inside each island (~1 per 45 px)
rng = np.random.default_rng(7); suns = []
for i in keepids:
    ys, xs = np.where(lab == i); pts = np.c_[ys, xs]; k = max(1, int(round(len(pts) / 80)))
    c = pts[np.argmin(((pts - pts.mean(0))**2).sum(1))]; chosen = [c]
    d = ((pts - c)**2).sum(1)
    for _ in range(k - 1):
        c = pts[np.argmax(d)]; chosen.append(c); d = np.minimum(d, ((pts - c)**2).sum(1))
    for c in chosen: suns.append([int(c[0]), int(c[1]), int(rng.integers(0, 4))])

# paths for the autopilot (demo recording): 8-connected Dijkstra + line-of-sight smoothing
def dijkstra(ok, alpha=0.0):
    INF = 1e9; dist = np.full(ok.shape, INF); prev = {}; s = tuple(start); e = tuple(end); dist[s] = 0; q = [(0, s)]
    while q:
        d, c = heapq.heappop(q)
        if c == e: break
        if d > dist[c]: continue
        for dy, dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
            m = (c[0] + dy, c[1] + dx)
            if not (0 <= m[0] < H and 0 <= m[1] < W and ok[m]): continue
            if dy and dx and not (ok[c[0] + dy, c[1]] and ok[c[0], c[1] + dx]): continue
            nd = d + (1.4142 if dy and dx else 1) * (1 + alpha * max(0.0, Unan[m] - 40))
            if nd < dist[m]: dist[m] = nd; prev[m] = c; heapq.heappush(q, (nd, m))
    p = [e]
    while p[-1] != s: p.append(prev[p[-1]])
    return p[::-1]
def los(ok, a, b):
    n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) * 3) + 1
    for t in np.linspace(0, 1, n):
        y = a[0] + (b[0] - a[0]) * t; x = a[1] + (b[1] - a[1]) * t
        for oy in (-0.3, 0.3):
            for ox in (-0.3, 0.3):
                if not ok[int(y + 0.5 + oy), int(x + 0.5 + ox)]: return False
    return True
def smooth(p, ok):
    out = [p[0]]; i = 0
    while i < len(p) - 1:
        j = len(p) - 1
        while j > i + 1 and not los(ok, p[i], p[j]): j -= 1
        out.append(p[j]); i = j
    return [[int(a), int(b)] for a, b in out]
Unan = np.nan_to_num(U, nan=40.0)
ok_safe = walk & ~ndi.binary_dilation(island, iterations=1); ok_safe[tuple(start)] = ok_safe[tuple(end)] = True
safe_full = dijkstra(ok_safe, 0.25); safe_path = smooth(safe_full, ok_safe)
fail_full = dijkstra(walk); fail_path = smooth(fail_full, walk)
hit = next(i for i, c in enumerate(fail_full) if island[c])

# mask codes: 0 blocked, 1 water, 2..127 walkable (UTCI = 35.5 + (code-2)*0.09), +128 if heat island
code = np.zeros((H, W), np.uint8); code[water] = 1
q = np.clip(np.round((np.nan_to_num(U, nan=35.5) - 35.5) / 0.09) + 2, 2, 127).astype(np.uint8)
code[walk] = q[walk]; code[island] += 128

def lm(id_, lon, lat, r=4):
    p = px(lon, lat); m = walk & ((yy - p[0])**2 + (xx - p[1])**2 <= r * r)
    return {"id": id_, "r": p[0], "c": p[1], "utci": round(float(np.nanmean(U[m])), 1) if m.any() else None}
landmarks = [lm("cappuccini", 7.69805, 45.05962, 6), lm("granmadre", 7.69905, 45.06232, 6), lm("vittorio", 7.69505, 45.06478, 8),
             lm("mole", 7.69319, 45.06905, 6), lm("murazzi", 7.69345, 45.06215, 5), lm("umberto", 7.69197, 45.05808, 3),
             lm("ponte_ve", 7.69753, 45.06345, 3), lm("jazz", 7.6870348, 45.0651587, 5), lm("po", 7.6955, 45.0600, 8)]
_, wind = ndi.distance_transform_edt(~water, return_indices=True)
wsnap = lambda p: [int(wind[0][p[0], p[1]]), int(wind[1][p[0], p[1]])]
ducks = [wsnap(px(7.6942, 45.0615)), wsnap(px(7.6962, 45.0630)), wsnap(px(7.6925, 45.0592)), wsnap(px(7.6985, 45.0648))]
toret = [snap(px(7.6927, 45.0611)), snap(px(7.6885, 45.0631)), snap(px(7.6962, 45.0589))]

hot = U[walk]; stats = {"utci_min": round(float(np.nanmin(hot)), 1), "utci_max": round(float(np.nanmax(hot)), 1),
    "utci_mean": round(float(np.nanmean(hot)), 1), "islands": int(len(keepids)), "suns": len(suns),
    "island_share": round(float(island.sum() / walk.sum()), 3), "pct_above_thr": round(float((U[walk] >= THR).mean()), 3),
    "safe_len_m": int(sum(np.hypot(*(np.subtract(b, a))) for a, b in zip(safe_path, safe_path[1:])) * 5),
    "fail_len_m": int(sum(np.hypot(*(np.subtract(b, a))) for a, b in zip(fail_path, fail_path[1:])) * 5),
    "fail_hit": [int(fail_full[hit][0]), int(fail_full[hit][1])],
    "safe_mean_utci": round(float(np.mean([Unan[c] for c in safe_full])), 1), "fail_mean_utci": round(float(np.mean([Unan[c] for c in fail_full[:hit + 1]])), 1)}
json.dump({"w": W, "h": H, "cell": 5, "crs": "EPSG:32632", "origin": [X0, Y1], "time": "2026-07-08T15:00", "thr": THR,
           "smooth_m": SMOOTH * 5, "start": start, "end": end, "landmarks": landmarks, "toret": toret, "ducks": ducks, "suns": suns,
           "safePath": safe_path, "failPath": fail_path, "stats": stats,
           "mask": base64.b64encode(code.tobytes()).decode()}, open(os.path.join(HERE, "data.json"), "w"), separators=(",", ":"))

# ---------- heat map (1 px per 5 m) ----------
stops = [(36, (40, 70, 170)), (39, (60, 150, 210)), (41, (150, 210, 200)), (42.5, (250, 225, 120)),
         (43.8, (248, 160, 60)), (44.6, (230, 70, 40)), (45.5, (180, 20, 50)), (46.5, (110, 0, 60))]
def ramp(v):
    v = np.clip(v, stops[0][0], stops[-1][0]); out = np.zeros(v.shape + (3,))
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        m = (v >= a) & (v <= b); t = ((v - a) / (b - a))[m][:, None]; out[m] = np.array(ca) * (1 - t) + np.array(cb) * t
    return out
heat = np.zeros((H, W, 4), np.uint8); hv = ramp(np.nan_to_num(U, nan=36))
heat[..., :3] = hv.astype(np.uint8); heat[..., 3] = np.where(walk | water, 215, 0)
Image.fromarray(heat, "RGBA").save(os.path.join(HERE, "heat.png"), optimize=True)

# ---------- base map (Minecraft-ish top-down blocks, 4 px per 5 m) ----------
r = np.random.default_rng(3); S = SCALE
def jitter(c, amt, shape=(H, W)): return np.clip(np.array(c)[None, None, :] + r.integers(-amt, amt + 1, shape)[..., None], 0, 255)
img = np.zeros((H, W, 3))
img[:] = jitter((205, 197, 180), 8)                                  # stone streets
green = inarea & ((L == 3) | (L == 4) | (L == 5)) & ~bldg
img[(L == 3) & green] = jitter((126, 186, 78), 12)[(L == 3) & green]
img[((L == 4) | (L == 5)) & green] = jitter((62, 128, 52), 14)[((L == 4) | (L == 5)) & green]
img[water] = jitter((58, 120, 205), 6)[water]
blab, bn = ndi.label(bldg); roofs = np.array([(178, 92, 58), (196, 112, 70), (150, 150, 158), (214, 170, 96), (168, 80, 52), (132, 134, 146)])
rc = roofs[r.integers(0, len(roofs), bn + 1)]; img[bldg] = rc[blab[bldg]] + r.integers(-6, 7, (bldg.sum(), 1))
height = np.nan_to_num(DSM - DTM, nan=0); height = np.clip(height, 0, 40)
# hillshade from DTM
dz = np.nan_to_num(DTM, nan=np.nanmean(DTM)); gy, gx = np.gradient(dz, 5)
hs = np.clip(1 + (-gx * 0.7 + gy * 0.7) * 0.9, 0.75, 1.2); img *= hs[..., None]
# building cast shadows to the south-east
shadow = np.zeros((H, W))
for s in range(1, 5): shadow = np.maximum(shadow, np.roll(np.roll(bldg & (height > s * 5), s, 0), s, 1) * 1.0)
img[~bldg & inarea] *= (1 - 0.28 * shadow[~bldg & inarea])[:, None]
# tree canopy over streets (soft dark green)
can = (CAN > 0.25) & walk & ~green
img[can] = img[can] * 0.45 + np.array([40, 110, 45]) * 0.55
big = np.kron(img, np.ones((S, S, 1)))
# voxel bevels for buildings + cobble lines
B = np.kron(bldg, np.ones((S, S))).astype(bool)
up = B & ~np.roll(B, 1, 0); lf = B & ~np.roll(B, 1, 1); dn = B & ~np.roll(B, -1, 0); rt = B & ~np.roll(B, -1, 1)
big[up | lf] = big[up | lf] * 1.25 + 20; big[dn | rt] *= 0.6
gridl = np.zeros((H * S, W * S), bool); gridl[S - 1::S, :] = True; gridl[:, S - 1::S] = True
ground = np.kron(walk & ~can, np.ones((S, S))).astype(bool)
big[gridl & ground] *= 0.93
wv = np.kron(water, np.ones((S, S))).astype(bool); wave = ((np.arange(H * S)[:, None] + np.arange(W * S)[None, :] * 2) % 23 == 0)
big[wv & wave] = big[wv & wave] * 0.6 + 255 * 0.4
# outside the data area: parchment fog with hatching
fog = np.kron(~inarea, np.ones((S, S))).astype(bool)
hatch = ((np.arange(H * S)[:, None] - np.arange(W * S)[None, :]) % 14 < 2)
big[fog] = (236, 228, 210); big[fog & hatch] = (214, 204, 184)
Image.fromarray(np.clip(big, 0, 255).astype(np.uint8)).save(os.path.join(HERE, "base.png"), optimize=True)
print(json.dumps(stats, indent=1)); print("start", start, "end", end); print(landmarks)
