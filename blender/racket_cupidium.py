# "One in a Cupidium" racket (public/models/racket_cupidium.glb), traced from the owner's reference image.
# Same mount convention as blender/rackets.py: butt at the origin, handle up +Z, head in the XZ plane.
# Standalone: run it in its OWN namespace (it reuses short names), not exec'd together with build_models.py:
#   ns = {}; exec(open(r"C:/games/racket-game/blender/racket_cupidium.py").read(), ns); ns["build"](); ns["export_game"](<models folder>)
# The arrow (shaft, bands, heart head, fletching) exports as its own object "Arrow"; anchors go to the root's userData in game axes
# (Y up): bowTop / bowBottom = where the bowstring ties on, nock = the drawn string's point, arrowTip / arrowTail, grip.
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector, noise
import tempfile
OUT = tempfile.gettempdir().replace("\\", "/")
SCN = "cupid_racket"
K = 0.0005                      # metres per reference pixel (reference enlarged to 1500 px)
Y = Vector((0, 1, 0))

# ---------- reference pixels -> racket space ----------
def P(px, py, y=0.0):
    dx, dy = px - 225, py - 1300
    return Vector(((dx * 0.7496 + dy * 0.662) * K, y, (dx * 0.662 - dy * 0.7496 + 70) * K))
def L(zx, zy, y=0.0): return P((zx / 10 + 20) * 6, (zy / 10 + 120) * 6, y)                 # left zoom crop
def R(zx, zy, y=0.0): return P(((zx - 1250) / 8.2143 + 90) * 6, (zy / 8.2143 + 15) * 6, y)  # right zoom crop
def Z(u): return (u + 70) * K

# ---------- palette: one row per gradient, u = position along it ----------
ROWS = {
    "heart":   ["#e0245e", "#f5497f", "#ff6fa6", "#ffa3cb", "#ffe6f2"],
    "red":     ["#a80f35", "#d62a48", "#ee4f62", "#ff8a98", "#ffe0e4"],
    "light":   ["#f58fd0", "#ffa9de", "#ffbce6", "#ffd2f0", "#fff0fb"],
    "rim":     ["#ffd9f0", "#ffeaf7", "#ffffff"],
    "stave":   ["#d4559b", "#e26ea9", "#f08dbe", "#fbbfd9"],
    "handle":  ["#c42a68", "#e23a66", "#f0507a", "#dc3468"],
    "gold":    ["#d9932f", "#f6c04d", "#ffdc7a", "#fff2b8"],
    "wing":    ["#eadfe2", "#faf5f2", "#ffffff"],
    "cloud":   ["#dcd5e6", "#fbeefb", "#ffffff"],
    "vane":    ["#f07fae", "#fbb3cd", "#ffdfe9"],
    "shaft":   ["#b9b6c2", "#f4f2f7", "#ffffff"],
    "string":  ["#f7a6cb", "#ffc4de"],
    "liquid":  ["#ff1f6b", "#ff2c98", "#ff62bd"],
}
RK = list(ROWS)
def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def palette():
    W, H = 128, len(RK) * 8
    a = np.ones((H, W, 4), np.float32)
    for r, k in enumerate(RK):
        c = np.array([hexc(h) for h in ROWS[k]]); x = np.linspace(0, len(c) - 1, W)
        for j in range(3): a[r * 8:(r + 1) * 8, :, j] = np.interp(x, range(len(c)), c[:, j])
    return image("Cupid_Palette", a)
def glitter():
    rnd = np.random.default_rng(4); n = 128; a = np.ones((n, n, 4), np.float32)
    v = np.linspace(0, 1, n)[:, None]
    for j, (lo, hi) in enumerate(zip(hexc("#8a1196"), hexc("#d32fc4"))): a[..., j] = lo + (hi - lo) * v
    a[..., :3] *= 0.85 + 0.3 * rnd.random((n, n, 1))
    s = rnd.random((n, n)); a[s > 0.965, :3] = hexc("#ff9df5"); a[s > 0.99, :3] = 1
    return image("Cupid_Glitter", np.clip(a, 0, 1))
def image(name, a):
    old = bpy.data.images.get(name)
    if old: bpy.data.images.remove(old)
    im = bpy.data.images.new(name, a.shape[1], a.shape[0]); im.pixels.foreach_set(a.ravel()); im.update()
    im.filepath_raw = f"{OUT}/{name}.png"; im.file_format = "PNG"; im.save(); im.pack()
    return im
def material(name, img=None, color=None, metal=0.0, rough=0.4, alpha=1.0, emit=0.0, coat=0.0):
    old = bpy.data.materials.get(name)
    if old: bpy.data.materials.remove(old)
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    b.inputs["Alpha"].default_value = alpha; b.inputs["Coat Weight"].default_value = coat
    if color: b.inputs["Base Color"].default_value = (*[c ** 2.2 for c in hexc(color)], 1)
    if color and emit: b.inputs["Emission Color"].default_value = b.inputs["Base Color"].default_value; b.inputs["Emission Strength"].default_value = emit
    if img:
        t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = img
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
        if emit:
            m.node_tree.links.new(t.outputs["Color"], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = emit
    if alpha < 1: m.surface_render_method = "BLENDED"; m.use_transparency_overlap = False
    return m

# ---------- mesh helpers ----------
PARTS = []; ANCHOR = {}
def mesh(name, V, F, T, row, mat, uv=None):
    """T = gradient position per vertex (palette), or uv = explicit uv per vertex"""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); paint(me, T, row, uv)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    me.shade_smooth(); me.materials.append(bpy.data.materials[mat])
    ob = bpy.data.objects.new(name, me); bpy.data.scenes[SCN].collection.objects.link(ob); PARTS.append(ob)
    return ob
def paint(me, T, row, uv=None):
    lay = me.uv_layers.new(name="UVMap")
    vr = (RK.index(row) + 0.5) / len(RK) if row else 0
    idx = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", idx)
    q = np.array(uv, np.float32) if uv is not None else np.stack([np.clip(np.array(T, np.float32), 0.01, 0.99), np.full(len(T), vr, np.float32)], 1)
    lay.data.foreach_set("uv", q[idx].ravel())

def spline(pts, n):
    """Catmull-Rom, resampled evenly by arc length"""
    p = [Vector(q) for q in pts]; p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]; d = []
    for i in range(1, len(p) - 2):
        a, b, c, e = p[i - 1:i + 3]
        for k in range(24):
            t = k / 24
            d.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t ** 3))
    d.append(p[-2].copy()); s = [0.0]
    for i in range(1, len(d)): s.append(s[-1] + (d[i] - d[i - 1]).length)
    out = []; j = 0
    for i in range(n + 1):
        x = s[-1] * i / n
        while j < len(s) - 2 and s[j + 1] < x: j += 1
        out.append(d[j].lerp(d[j + 1], min(1, max(0, (x - s[j]) / max(1e-9, s[j + 1] - s[j])))))
    return out
def lerpk(keys, t):
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if t <= b: q = (t - a) / (b - a); q = q * q * (3 - 2 * q); return x + (y - x) * q
    return keys[-1][1]
def tube(name, path, rad, row, mat, segs=10, flat=1.0, closed=False, ups=None, tf=None, sq=2.0):
    """sweep an ellipse: rad(t) across, rad*flat along the up vector (default world Y); sq > 2 = boxier section"""
    n = len(path); V, T, F = [], [], []
    for i, c in enumerate(path):
        a = path[(i - 1) % n] if closed or i else path[0]; b = path[(i + 1) % n] if closed or i < n - 1 else path[-1]
        tan = (b - a).normalized(); up = ups[i] if ups else Y
        N = tan.cross(up).normalized(); U = N.cross(tan).normalized()
        t = i / (n if closed else n - 1); r = rad(t) if callable(rad) else rad; fl = flat(t) if callable(flat) else flat
        for j in range(segs):
            h = j / segs * math.tau; co, si = math.cos(h), math.sin(h)
            co = math.copysign(abs(co) ** (2 / sq), co); si = math.copysign(abs(si) ** (2 / sq), si)
            V.append(c + N * (co * r) + U * (si * r * fl)); T.append(tf(t, co, si) if tf else 0.45 + 0.35 * abs(si))
    for i in range(n if closed else n - 1):
        for j in range(segs):
            a, b = i * segs, ((i + 1) % n) * segs; k = (j + 1) % segs
            F.append((a + j, a + k, b + k, b + j))
    if not closed:
        for ring, c in ((0, path[0]), (n - 1, path[-1])):
            V.append(c.copy()); T.append(tf(ring / (n - 1), 0, 1) if tf else 0.6); e = len(V) - 1
            F += [(e, ring * segs + j, ring * segs + (j + 1) % segs) for j in range(segs)]
    return mesh(name, V, F, T, row, mat)
def roundcap(r, a=0.12, b=0.12):
    """radius profile with rounded ends"""
    f = r if callable(r) else (lambda t: r)
    def g(t):
        k = 1.0
        if t < a: k = math.sqrt(max(0.0, 1 - (1 - t / a) ** 2))
        if t > 1 - b: k = min(k, math.sqrt(max(0.0, 1 - (1 - (1 - t) / b) ** 2)))
        return max(1e-5, f(t) * k)
    return g
def lathe(name, prof, row, mat, segs=28, tf=None, glit=False):
    V, T, F, UV = [], [], [], []; n = len(prof); w = segs + 1 if glit else segs
    for i, (z, r) in enumerate(prof):
        for j in range(w):
            h = j / segs * math.tau; V.append(Vector((math.cos(h) * r, math.sin(h) * r, z)))
            T.append(tf(i / (n - 1)) if tf else 0.5); UV.append((j / segs * 2, i / (n - 1)))
    for i in range(n - 1):
        for j in range(segs):
            k = j + 1 if glit else (j + 1) % segs
            F.append((i * w + j, i * w + k, (i + 1) * w + k, (i + 1) * w + j))
    return mesh(name, V, F, T, row, mat, uv=UV if glit else None)

def puff(name, pts, c, T_, row, mat, rings=7, pw=2.2, y=0.0, tf=None, soft=0):
    """dome a closed star-shaped outline (Vectors in XZ) to both sides of plane y"""
    n = len(pts); c = Vector((c.x, 0, c.z)); V, T, F = [], [], []
    rs = [math.sin((k + 1) / rings * math.pi / 2) for k in range(rings)]
    def add(p, r, s): V.append(Vector((p.x, y + s * T_ * max(0.0, 1 - r ** pw) ** 0.5, p.z))); T.append(tf(p, r) if tf else 0.5)
    side = {}
    for s in (-1, 1):
        add(c, 0, s); side[s] = [len(V) - 1]
        for r in rs[:-1]:
            side[s].append(len(V))
            for p in pts: add(c.lerp(Vector((p.x, 0, p.z)), r), r, s)
    edge = len(V)
    for p in pts: add(Vector((p.x, 0, p.z)), 1, 1)
    for s in (-1, 1):
        st = side[s][1:] + [edge]
        for j in range(n):
            k = (j + 1) % n; F.append((side[s][0], st[0] + j, st[0] + k))
            for a, b in zip(st, st[1:]): F.append((a + j, a + k, b + k, b + j))
    if soft:                                                            # relax the dome height so the notch/tip ridges read as soft folds
        nb = [set() for _ in V]
        for f in F:
            for a, b in zip(f, f[1:] + f[:1]): nb[a].add(b); nb[b].add(a)
        for _ in range(soft):
            ny = [v.y if i >= edge else 0.45 * v.y + 0.55 * sum(V[k].y for k in nb[i]) / len(nb[i]) for i, v in enumerate(V)]
            for v, q in zip(V, ny): v.y = q
        top = max(v.y for v in V) - y
        for v in V: v.y = y + (v.y - y) * T_ / top
    return mesh(name, V, F, T, row, mat)
def heart_pts(c, tip, n=44, wide=1.0, bend=0.0):
    """heart outline around c pointing at tip"""
    c = Vector((c.x, 0, c.z)); d = Vector((tip.x, 0, tip.z)) - c; ln = d.length; d.normalize(); s = Vector((-d.z, 0, d.x)); out = []
    for i in range(n):
        a = i / n * math.tau
        x = 16 * math.sin(a) ** 3 / 17 * wide; q = (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) / 17
        x += bend * max(0.0, -q) ** 2 * (1 if q < 0 else 0)
        out.append(c + s * (x * ln) - d * (q * ln))
    return out, d, s, ln
def heart(name, c, tip, thick=0.42, row="heart", rim=0.0, y=0.0, wide=1.0, bend=0.0, mat="Cupid_Gloss", shine=True, n=40, rings=6, flat=False):
    pts, d, s, ln = heart_pts(c, tip, n, wide, bend); c0 = Vector((c.x, 0, c.z))
    h1 = c0 - d * (0.42 * ln) - s * (0.5 * ln * wide); h2 = c0 - d * (0.42 * ln) + s * (0.5 * ln * wide)
    def tf(p, r):
        along = (p - c0).dot(d) / ln                                   # -0.7 lobes .. 1 tip
        t = 0.42 - 0.28 * along - 0.10 * r ** 4
        if shine: t += 0.55 * math.exp(-((p - h1).length / (0.24 * ln)) ** 2) + 0.35 * math.exp(-((p - h2).length / (0.2 * ln)) ** 2)
        return t
    o = puff(name, pts, c, thick * ln, row, mat, rings=rings, y=y, tf=tf, soft=5)
    if rim:
        tube(name + "_Rim", [Vector((p.x, y, p.z)) for p in pts], rim, "rim", "Cupid_Soft", segs=6, closed=True, flat=1.3)
    return o

def blob(name, balls, feathers, row, voxel=0.0026, tris=1400, smooth=4, lo=None, hi=None):
    """sculpted lump: spheres + tapered feathers fused by voxel remesh"""
    bm = bmesh.new()
    for c, r, sc in balls:
        g = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r)
        for v in g["verts"]: v.co = Vector((v.co.x * sc[0], v.co.y * sc[1], v.co.z * sc[2])) + c
    tmp = bpy.data.meshes.new("tmp"); start = len(PARTS)
    for path, rad, fl in feathers: tube("f", spline(path, 16), rad, "wing", "Cupid_Soft", segs=12, flat=fl)
    for o in PARTS[start:]:
        bm.from_mesh(o.data); bpy.data.meshes.remove(o.data)
    del PARTS[start:]
    bm.to_mesh(tmp); bm.free(); ob = bpy.data.objects.new("tmp", tmp); bpy.data.scenes[SCN].collection.objects.link(ob)
    m = ob.modifiers.new("r", "REMESH"); m.mode = "VOXEL"; m.voxel_size = voxel
    m = ob.modifiers.new("s", "SMOOTH"); m.factor = 0.5; m.iterations = smooth
    with_dg = lambda: ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    cnt = sum(len(p.vertices) - 2 for p in with_dg().data.polygons)
    m = ob.modifiers.new("d", "DECIMATE"); m.ratio = min(1, tris / max(1, cnt))
    me = bpy.data.meshes.new_from_object(with_dg()); bpy.data.objects.remove(ob); bpy.data.meshes.remove(tmp)
    V = [v.co.copy() for v in me.vertices]; F = [tuple(p.vertices) for p in me.polygons]; bpy.data.meshes.remove(me)
    zs = [v.z for v in V]; a, b = min(zs), max(zs)
    return mesh(name, V, F, [0.25 + 0.75 * (v.z - a) / (b - a) for v in V], row, "Cupid_Soft")

gold_t = lambda t, c, s: 0.38 + 0.42 * abs(s) + 0.12 * c

# ---------- the racket ----------
def handle():
    r0, r1 = 0.0285, 0.0315
    prof = lambda a, b, n: [(Z(a + (b - a) * i / n), r0 + (r1 - r0) * ((a + (b - a) * i / n) - 105) / 580) for i in range(n + 1)]
    lathe("Handle_Glitter", prof(100, 196, 4), None, "Cupid_Glitter", glit=True)
    top = prof(196, 640, 12); rt = top[-1][1]; zt = top[-1][0]
    top += [(zt + math.sin(a) * rt * 0.8, max(1e-4, math.cos(a) * rt)) for a in [math.pi / 2 * k / 5 for k in range(1, 6)]]
    lathe("Handle_Body", top, "handle", "Cupid_Gloss", tf=lambda t: 0.12 + 0.6 * t)
    def ring(name, u, r, w, d, tilt=0.0, n=36, wave=None, row="gold", segs=8):
        path = []; ups = []
        for i in range(n):
            a = i / n * math.tau; z = Z(u) + tilt * math.cos(a) + (wave(a) if wave else 0)
            path.append(Vector((math.cos(a) * r, math.sin(a) * r, z))); ups.append(Vector((math.cos(a), math.sin(a), 0)))
        tube(name, path, w, row, "Cupid_Gold", segs=segs, flat=d / w, closed=True, ups=ups, sq=2.6, tf=lambda t, c, s: 0.35 + 0.4 * abs(c) + 0.2 * s)
    ring("Collar_Base", 100, 0.0315, 0.0075, 0.0058)
    lathe("Collar_Cup", [(Z(48), 0.0001), (Z(48), 0.008), (Z(62), 0.012), (Z(78), 0.022), (Z(95), 0.0315)], "gold", "Cupid_Gold", tf=lambda t: 0.2 + 0.4 * t)
    ring("Collar_Top", 628, 0.0335, 0.0075, 0.0045)
    ring("Chevron", 280, 0.0312, 0.0030, 0.0026, n=48, wave=lambda a: 0.022 * (1 - 2 * abs((a / math.pi) % 1 - 0.5)))
    ring("Ribbon_Band", 362, 0.0322, 0.0100, 0.0030, tilt=-0.002)
    # ribbon tails: two prongs per side
    for nm, root, mid, tips in (("L", L(500, 455), L(525, 415), (L(468, 358), L(452, 418))), ("R", L(655, 610), L(710, 605), (L(782, 668), L(727, 682)))):
        for i, tip in enumerate(tips):
            tip = mid + (tip - mid) * 1.22
            bow = (tip - mid).cross(Y).normalized() * (0.006 if (i == 0) == (nm == "L") else -0.006)
            tube(f"Ribbon_Tail_{nm}{i}", spline([root, mid, mid.lerp(tip, 0.5) + bow, tip], 14), lambda t: lerpk([(0, 0.0090), (0.4, 0.0064), (0.75, 0.0046), (1, 0.0004)], t),
                 "gold", "Cupid_Gold", segs=10, flat=0.52 - 0.12 * i, tf=gold_t)
    # pommel: gold heart with a red heart set in it, point towards the handle
    c, tip = L(165, 960), L(250, 873)
    pts, *_ = heart_pts(c, tip, 36, 1.02)
    puff("Pommel_Gold", pts, c, 0.015, "gold", "Cupid_Gold", rings=4, pw=5, tf=lambda p, r: 0.35 + 0.5 * r ** 3)
    tube("Pommel_Rim", [Vector((p.x, 0, p.z)) for p in pts], 0.0062, "gold", "Cupid_Gold", segs=8, closed=True, flat=1.9, tf=gold_t)
    for s in (-1, 1): heart(f"Pommel_Heart{s}", c, c.lerp(tip, 0.72), 0.3, "red", y=s * 0.0125, n=32, rings=5)
    for nm, pp in (("L", [(225, 815), (165, 815), (125, 785), (122, 738), (158, 722), (180, 748), (160, 768)]), ("R", [(312, 925), (318, 985), (350, 1018), (400, 1010), (412, 970), (382, 952), (362, 975)])):
        tube("Scroll_" + nm, spline([L(*q) for q in pp], 26), roundcap(lambda t: 0.0072 + 0.0034 * t, 0.05, 0.1), "gold", "Cupid_Gold", segs=9, tf=gold_t)
    # heart vial on both faces: liquid heart in a glass heart, gold cradle under the point
    for s in (-1, 1):
        c, tip = L(718, 262, 0), L(612, 372, 0); yy = s * 0.024
        tip = c + Vector((0, 0, -1)) * (tip - c).length
        heart(f"Vial_Glass{s}", c, tip, 0.36, None or "rim", y=yy, mat="Cupid_Glass", shine=False, wide=1.04)
        heart(f"Vial_Liquid{s}", c + Vector((0, 0, -0.0045)), c.lerp(tip, 0.90), 0.355, "liquid", y=yy, shine=False, wide=0.98, rings=5, mat="Cupid_Liquid")
        ra = (tip - c).length * 1.04
        arc = [Vector((c.x + ra * math.sin(a), yy, c.z - ra * math.cos(a))) for a in [math.radians(-58 + 116 * k / 20) for k in range(21)]]
        tube(f"Vial_Cradle{s}", arc, roundcap(lambda t: 0.0032 + 0.0022 * math.sin(t * math.pi), 0.2, 0.2), "gold", "Cupid_Gold", segs=8, flat=1.5, tf=gold_t)

def wings():
    def feather(pts, w): return ([p for p in pts], lambda t, w=w: lerpk([(0, w * 0.55), (0.35, w), (0.7, w * 0.62), (1, 0.0006)], t), 0.5)
    one = (1, 1, 1)
    blob("Wing_HandleL", [(L(575, 290), 0.0150, (1, 0.6, 1))], [feather([L(590, 270), L(555, 190), L(538, 72)], 0.0125), feather([L(590, 300), L(510, 250), L(455, 165)], 0.0120),
                         feather([L(600, 330), L(520, 315), L(428, 282)], 0.0115)], "wing", 0.0015, 950, 5)
    blob("Wing_HandleR", [(L(800, 535), 0.0185, (1, 0.6, 1)), (L(865, 545), 0.0160, (1, 0.6, 1))], [feather([L(690, 490), L(790, 515), L(920, 520), L(1062, 598)], 0.0165), feather([L(800, 550), L(900, 590), L(968, 678)], 0.0135),
                         feather([L(770, 540), L(815, 620), L(853, 708)], 0.0140)], "wing", 0.0015, 950, 5)
    blob("Wing_BowU", [(R(1655, 205), 0.0215, (1, 0.6, 1))], [feather([R(1690, 255), R(1640, 170), R(1700, 110), R(1757, 52)], 0.0255), feather([R(1680, 260), R(1790, 205), R(1870, 92)], 0.0215)], "wing", 0.0015, 950, 4)
    blob("Wing_BowL", [(R(1440, 415), 0.0215, (1, 0.6, 1))], [feather([R(1490, 420), R(1415, 385), R(1355, 450), R(1297, 512)], 0.0255), feather([R(1500, 430), R(1450, 540), R(1345, 622)], 0.0215)], "wing", 0.0015, 950, 4)

def clouds():
    b = lambda p, r, s=(1, 1, 1): (p, r, s)
    blob("Cloud_Top", [b(L(870, 55), .0250), b(L(955, 135, -.018), .0250), b(L(955, 135, .018), .0250), b(L(1025, 110), .0255), b(L(1095, 215), .0220), b(L(1010, 280, -.012), .0200), b(L(1010, 280, .012), .0200),
                       b(L(1100, 305), .0165), b(L(1010, 200), .0240), b(L(885, 115, -.022), .0180), b(L(885, 115, .022), .0180)], [], "cloud", 0.0028, 1700, 4)
    blob("Cloud_Side", [b(L(915, 385), .0150), b(L(955, 415), .0135), b(L(985, 390), .0105)], [], "cloud", 0.0026, 450, 3)
    blob("Cloud_Pip", [b(L(1090, 398), .0082), b(L(1112, 396), .0070)], [], "cloud", 0.0020, 180, 2)
    blob("Cloud_Low", [b(L(240, 630), .0165), b(L(310, 655, -.012), .0165), b(L(320, 640, .012), .0160), b(L(255, 690), .0120), b(L(365, 690, -.014), .0130), b(L(360, 680, .016), .0120)], [], "cloud", 0.0026, 900, 3)
    blob("Cloud_Ball", [b(L(340, 540), .0112)], [], "cloud", 0.0022, 220, 2)
    heart("Cloud_Heart", L(778, 45), L(745, 92), 0.45, "red", n=32, rings=5)

def bow():
    half = [(0, -226), (60, -205), (120, -156), (178, -103), (212, -38), (236, 24), (276, 66), (326, 66), (350, 28), (332, -10), (300, -4), (296, 24), (314, 26)]
    U0 = 1080; pin = lambda du, v: Vector((v * K, 0, Z(U0 + du)))
    st = {}
    for s, nm in ((1, "U"), (-1, "L")):
        path = spline([pin(s * d, v) for d, v in half], 60); st[s] = path
        rad = roundcap(lambda t: lerpk([(0, 0.0175), (0.35, 0.0195), (0.62, 0.0165), (0.8, 0.0120), (1, 0.0088)], t), 0.001, 0.03)
        tube("Stave_" + nm, path, rad, "stave", "Cupid_Gloss", segs=11, tf=lambda t, c, q: 0.18 + 0.62 * t + 0.15 * abs(q))
        # gold wrap: a ribbon spiralling round the stave, pointed at both ends
        for k, (a, b, turns, w, ph) in enumerate(((0.27, 0.45, 0.95, 0.0062, 0.0), (0.345, 0.53, 0.95, 0.0145, 0.0))):
            pp, uu = [], []; n = 26
            for i in range(n + 1):
                t = i / n; x = (a + (b - a) * t) * 60; j = min(59, int(x)); c = path[j].lerp(path[j + 1], x - j)
                tan = (path[min(60, j + 2)] - path[max(0, j - 1)]).normalized(); N = tan.cross(Y).normalized()
                h = ph + turns * math.tau * t * s + (0 if s > 0 else 0); d = N * math.cos(h) * s + Y * math.sin(h)
                pp.append(c + d * (rad(x / 60) + 0.0008)); uu.append(d)
            tube(f"Wrap_{nm}{k}", pp, roundcap(w, 0.35, 0.35), "gold", "Cupid_Gold", segs=8, flat=lambda t, w=w: 0.0032 / w, ups=uu, sq=2.6, tf=lambda t, c, q: 0.4 + 0.45 * abs(c))
    # emblem
    out = [(1462, 345), (1482, 300), (1522, 268), (1545, 232), (1595, 226), (1640, 252), (1662, 292), (1672, 345), (1650, 400), (1595, 428), (1535, 412), (1500, 378)]
    cp = spline([R(*q) for q in out + out[:1]], 36)[:-1]; c = R(1567, 328)
    puff("Emblem_Gold", cp, c, 0.0265, "gold", "Cupid_Gold", rings=4, pw=5, tf=lambda p, r: 0.3 + 0.45 * r ** 2)
    for s in (-1, 1):
        rim = [Vector((c.x + (p.x - c.x) * 0.9, s * 0.0185, c.z + (p.z - c.z) * 0.9)) for p in cp]
        tube(f"Emblem_Rim{s}", rim, 0.0050, "gold", "Cupid_Gold", segs=6, closed=True, flat=1.4, tf=gold_t)
        heart(f"Emblem_Heart{s}", R(1568, 326), R(1626, 384), 0.34, "red", y=s * 0.0225, n=36, rings=6, wide=1.12)
        for nm, pp in (("A", [(1630, 385), (1690, 352), (1745, 372), (1795, 355), (1812, 312), (1788, 288), (1768, 306), (1782, 320)]),
                       ("B", [(1630, 385), (1592, 432), (1612, 490), (1602, 548), (1566, 574), (1536, 552), (1546, 526), (1564, 538)])):
            q = spline([R(*k, s * 0.0135) for k in pp], 34)
            tube(f"Filigree_{nm}{s}", q, roundcap(lambda t: lerpk([(0, 0.0085), (0.5, 0.0075), (1, 0.0042)], t), 0.02, 0.08), "gold", "Cupid_Gold", segs=8, tf=gold_t)
    # strings, drawn back to the arrow
    nock = R(2052, 828); ANCHOR["nock"] = nock.copy()
    for s, nm in ((1, "U"), (-1, "L")):
        a = st[s][int(60 * 0.62)]; ANCHOR["bowTop" if s > 0 else "bowBottom"] = a.copy()
        tube("String_" + nm, [a.lerp(nock, i / 4) for i in range(5)], 0.0017, "string", "Cupid_Soft", segs=6)

def arrow():
    A, B = R(1400, 182), R(2168, 938); d = (B - A).normalized(); ln = (B - A).length
    ANCHOR.update(arrowTip=R(1330, 108), arrowTail=B.copy(), grip=Vector((0, 0, 0.235)))
    at = lambda z: A + d * (R(*z) - A).dot(d)
    tube("Arrow_Shaft", [A.lerp(B, i / 12) for i in range(13)], 0.0050, "gold", "Cupid_Gold", segs=10, tf=lambda t, c, s: 0.45 + 0.45 * abs(s))
    for i, z in enumerate(((1850, 650), (1985, 752), (2110, 885))):
        p = at(z); tube(f"Arrow_Band{i}", [p - d * 0.005, p - d * 0.0025, p + d * 0.0025, p + d * 0.005], 0.0072, "gold", "Cupid_Gold", segs=12, tf=gold_t)
    traced("Arrow_Head", [(1328, 106), (1400, 115), (1480, 118), (1540, 150), (1552, 195), (1525, 235), (1476, 248), (1480, 290), (1440, 325), (1390, 320), (1350, 280), (1340, 220), (1338, 160)],
           (1440, 215), (1500, 160), (1432, 240), 0.0270, "red")
    # fletching: puffy barbs traced on both sides of the shaft, each tucked under the next
    up = [[(1985, 750), (2080, 742), (2150, 755), (2193, 786)], [(2020, 788), (2120, 785), (2200, 802), (2252, 840)], [(2055, 828), (2160, 826), (2250, 850), (2308, 890)], [(2095, 872), (2190, 876), (2280, 903), (2360, 942)]]
    dn = [[(1988, 765), (1970, 840), (1980, 910), (2015, 970)], [(2018, 795), (2012, 880), (2030, 960), (2066, 1028)], [(2052, 830), (2056, 930), (2076, 1010), (2118, 1082)], [(2090, 868), (2100, 960), (2130, 1050), (2168, 1134)]]
    for nm, rows in (("a", up), ("b", dn)):
        for i, pp in enumerate(rows):
            tube(f"Vane_{nm}{i}", spline([R(*q) for q in pp], 12), lambda t: lerpk([(0, 0.0085), (0.4, 0.0098), (0.75, 0.0075), (1, 0.0006)], t), "vane", "Cupid_Soft", segs=8, flat=lambda t: 0.40 + 0.45 * min(1, t * 3),
                 tf=lambda t, c, q: 0.25 + 0.6 * t + 0.15 * abs(q))

def traced(name, zs, c, h1, h2, thick, row="heart", rim=0.0030, n=42, rings=6):
    """puffy heart from a traced outline; zs[0] is the sharp tip; h1/h2 = highlight centres on the lobes"""
    q = [R(*z) for z in zs]; pts = spline(q + [q[0]], n)[:-1]; c = R(*c); h1, h2 = R(*h1), R(*h2)
    size = max((p - c).length for p in pts)
    tf = lambda p, r: 0.34 - 0.10 * (p - c).dot((pts[0] - c).normalized()) / size + 0.10 * r ** 4 + 0.52 * math.exp(-((p - h1).length / (0.27 * size)) ** 2) + 0.36 * math.exp(-((p - h2).length / (0.24 * size)) ** 2)
    puff(name, pts, c, thick, row, "Cupid_Gloss", rings=rings, tf=tf, soft=5)
    tube(name + "_Rim", pts, rim, "rim", "Cupid_Soft", segs=6, closed=True, flat=1.3)

def hearts():
    traced("Heart_Arrow", [(1692, 655), (1697, 600), (1722, 530), (1760, 450), (1815, 412), (1870, 418), (1904, 460), (1908, 505), (1940, 545), (1942, 600), (1908, 640), (1850, 642), (1790, 627), (1740, 635)],
           (1835, 550), (1822, 462), (1888, 590), 0.0300)
    traced("Heart_Big", [(1966, 598), (2030, 570), (2085, 520), (2120, 455), (2180, 430), (2245, 442), (2278, 490), (2276, 545), (2318, 595), (2326, 650), (2280, 700), (2200, 714), (2110, 692), (2030, 650)],
           (2185, 590), (2190, 490), (2265, 635), 0.0340)
    traced("Heart_String", [(1708, 988), (1732, 930), (1716, 860), (1716, 790), (1750, 752), (1810, 752), (1850, 790), (1864, 835), (1908, 865), (1918, 920), (1892, 980), (1840, 1010), (1770, 1016)],
           (1815, 890), (1776, 806), (1868, 900), 0.0300)
    traced("Heart_Small", [(1950, 508), (1976, 470), (1982, 420), (2010, 394), (2045, 406), (2054, 446), (2080, 470), (2080, 510), (2050, 528), (2000, 520)],
           (2025, 470), (2018, 425), (2060, 490), 0.0170, "light", 0.0024, 30, 5)

def swoosh():
    pts = [(1545, 1005), (1650, 1030), (1735, 990), (1758, 895), (1722, 790), (1682, 680), (1698, 585), (1775, 520), (1880, 515), (1980, 545), (2080, 572), (2200, 560), (2285, 508)]
    tube("Swoosh", spline([R(*p) for p in pts], 72), roundcap(lambda t: lerpk([(0, 0.0150), (0.15, 0.0225), (0.5, 0.0200), (1, 0.0150)], t), 0.06, 0.045), "rim", "Cupid_Swoosh", segs=8, flat=0.045)

def build():
    old = bpy.data.scenes.get(SCN)
    if old:
        for o in list(old.collection.all_objects): bpy.data.objects.remove(o)
        if len(bpy.data.scenes) > 1: bpy.data.scenes.remove(old)
        bpy.data.orphans_purge(do_recursive=True) if False else None
    s = bpy.data.scenes.new(SCN); bpy.context.window.scene = s
    PARTS.clear(); pal = palette(); gl = glitter()
    material("Cupid_Gloss", pal, rough=0.22, coat=0.4, emit=0.28); material("Cupid_Gold", pal, metal=0.15, rough=0.25, emit=0.32, coat=0.3)
    material("Cupid_Liquid", pal, rough=0.3, emit=0.7); material("Cupid_Soft", pal, rough=0.6, emit=0.22); material("Cupid_Glitter", gl, rough=0.35, emit=0.25)
    material("Cupid_Glass", color="#c98fe6", rough=0.08, alpha=0.42, emit=0.25, coat=1.0); material("Cupid_Swoosh", color="#a866b4", rough=0.6, alpha=0.85, emit=0.35)
    for f in (handle, wings, clouds, bow, arrow, hearts, swoosh): f()
    root = bpy.data.objects.new("racket_cupid", None); root.empty_display_size = 0.05; s.collection.objects.link(root)
    for o in PARTS: o.parent = root
    stage(s)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in PARTS)
    co = np.array([v.co[:] for o in PARTS for v in o.data.vertices])
    print("parts", len(PARTS), "tris", tris, "min", co.min(0).round(3), "max", co.max(0).round(3))

def stage(s):
    """preview camera rotated like the reference + three lights"""
    cam = bpy.data.cameras.new("Cupid_Cam"); cam.type = "ORTHO"; cam.ortho_scale = 1500 * K
    o = bpy.data.objects.new("Cupid_Cam", cam); s.collection.objects.link(o); s.camera = o
    c = P(750, 750); o.location = c + Vector((0, -2, 0))
    ang = math.atan2(0.7496, 0.662); roll = math.pi / 2 - ang
    o.rotation_euler = (math.pi / 2, -roll, 0)
    for nm, loc, e, sz in (("Key", (-0.5, -1.1, 1.5), 14, 0.7), ("Fill", (1.1, -0.9, 0.2), 5, 1.0), ("Back", (0.3, 1.3, 1.1), 12, 0.8)):
        l = bpy.data.lights.new("Cupid_" + nm, "AREA"); l.energy = e; l.size = sz
        q = bpy.data.objects.new(l.name, l); q.location = loc; q.rotation_euler = (Vector((0, 0, 0.45)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); s.collection.objects.link(q)
    w = bpy.data.worlds.get("Cupid_World") or bpy.data.worlds.new("Cupid_World")
    if not w.node_tree: w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (0.6, 0.59, 0.62, 1); bg.inputs[1].default_value = 0.55
    s.world = w; s.render.resolution_x = s.render.resolution_y = 1000; s.render.film_transparent = True
    s.view_settings.view_transform = "Standard"



# triangle budget per part family (share of triangles kept); hearts, emblem and the arrowhead stay smooth for the convene close-ups
KEEP = {"Wing": 0.62, "Cloud": 0.5, "Vial": 0.5, "Pommel": 0.42, "Stave": 0.7, "Filigree": 0.45, "Arrow": 0.8, "Ribbon": 0.4, "Wrap": 0.55, "Collar": 0.4,
        "Swoosh": 0.35, "Scroll": 0.5, "Chevron": 0.4, "Emblem": 0.5, "Heart": 0.75, "Handle": 0.6, "Vane": 0.75}
def export_game(folder):
    s = bpy.data.scenes[SCN]; root = bpy.data.objects["racket_cupid"]; groups = {}
    for o in [o for o in s.objects if o.type == "MESH" and o.parent == root]:
        g = "Arrow" if o.name.startswith(("Arrow_", "Vane_")) else "Strings" if o.name.startswith("String_") else o.data.materials[0].name[6:]
        groups.setdefault(g, []).append(o)
    top = bpy.data.objects.new("racket_cupidium", None); s.collection.objects.link(top); tmp = []; tris = {}
    for k, v in ANCHOR.items(): top[k] = [round(v.x, 5), round(v.z, 5), round(-v.y, 5)]     # Blender Z-up -> game Y-up
    for g, obs in groups.items():
        bm = bmesh.new(); mats = []
        for o in obs:
            m = o.data.materials[0]
            if m not in mats: mats.append(m)
            mod = o.modifiers.new("lod", "DECIMATE"); mod.ratio = KEEP.get(o.name.split("_")[0], 1)
            me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.remove(mod)
            me.polygons.foreach_set("material_index", [mats.index(m)] * len(me.polygons)); bm.from_mesh(me); bpy.data.meshes.remove(me)
        me = bpy.data.meshes.new("Cupidium_" + g); bm.to_mesh(me); bm.free()
        for m in mats: me.materials.append(m)
        me.shade_smooth()
        ob = bpy.data.objects.new({"Glass": "CupidGlow_Glass", "Swoosh": "CupidGlow_Swoosh", "Arrow": "Arrow"}.get(g, "Cupid" + g), me)
        ob.parent = top; s.collection.objects.link(ob); tmp.append(ob); tris[ob.name] = sum(len(p.vertices) - 2 for p in me.polygons)
    for o in s.objects: o.select_set(o in tmp or o is top)
    bpy.context.view_layer.objects.active = top
    bpy.ops.export_scene.gltf(filepath=folder + "/racket_cupidium.glb", export_format="GLB", use_selection=True, export_apply=True, use_active_scene=True, export_animations=False,
                              export_extras=True, export_meshopt_compression_enable=True)
    for o in tmp: me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    bpy.data.objects.remove(top)
    print("exported", tris, "total", sum(tris.values()), {k: tuple(round(c, 3) for c in v) for k, v in ANCHOR.items()})
