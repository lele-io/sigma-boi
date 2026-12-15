"""Models and skies for the two Event Horizon convenes (src/horizoncine.js "Singularity", src/horizonmosaic.js "Mosaic").
Run headless, it never opens anybody's scene:
    blender -b --factory-startup -P blender/horizon_cine.py -- models sky      (either word alone works too)
Writes public/models/hz_cine.glb, public/models/hz_mosaic.glb and public/ui/hz_sky.webp (equirectangular nebula).
1 unit = 1 m. Every mesh has ambient occlusion baked into its vertex colours (Cycles).

hz_cine.glb    Shuttle (cork at the origin, feathers up), Arch / ArchB (whole and broken gothic arch), Ring1-3 (orrery rings, lying flat),
               Court (a floating court already cut into Voronoi chunks: UV0 = chunk centre / 24 + 0.5, UV1 = (random, 1 on the top face)), Rock1-3
               materials Stone / Gold / Light / Feather / Cork / Band, colour = AO
hz_mosaic.glb  Tile0-15 (Klimt-like relief tiles, 1 x 1) and Moon0-6 (the ring of moons): colour = (paint B, paint C, AO), so the game picks
               three paints per copy"""
import bpy, bmesh, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAU = math.tau
COL = {"Stone": (.5, .48, .6), "Gold": (.95, .66, .25), "Light": (1, .8, .5), "Feather": (.95, .94, .98), "Cork": (.93, .82, .62), "Band": (.35, .1, .7), "Paint": (1, 1, 1)}


class M:
    """a mesh under construction: verts, faces, a material and a smooth flag per face, a colour per vertex"""
    def __init__(s):
        s.v, s.f, s.m, s.s, s.c = [], [], [], [], []

    def add(s, verts, faces, mat="Stone", smooth=False, col=(0, 0, 0)):
        o = len(s.v)
        s.v += [tuple(p) for p in verts]; s.c += [col] * len(verts)
        for f in faces:
            s.f.append([i + o for i in f]); s.m.append(mat); s.s.append(smooth)

    def box(s, c, size, mat="Stone", rot=0, col=(0, 0, 0), bevel=0.0, axis="Z"):
        x, y, z = (q / 2 for q in size); b = min(bevel, x * .9, y * .9, z * .9)
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * x * 2, v.co.y * y * 2, v.co.z * z * 2))
        if b > 0:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=1, affect="EDGES")
        R = Matrix.Rotation(rot, 4, axis); bm.verts.index_update()
        s.add([R @ v.co + Vector(c) for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], mat, False, col); bm.free()

    def prism(s, pts, z0, z1, mat="Paint", col=(0, 0, 0), bev=.012):
        """a flat shape standing z0..z1 with a small chamfer on top"""
        n = len(pts); cx = sum(p[0] for p in pts) / n; cy = sum(p[1] for p in pts) / n
        def ins(p):
            d = math.hypot(p[0] - cx, p[1] - cy) or 1; k = max(0, 1 - bev * 1.3 / d); return (cx + (p[0] - cx) * k, cy + (p[1] - cy) * k)
        v = [(*p, z0) for p in pts] + [(*p, z1 - bev) for p in pts] + [(*ins(p), z1) for p in pts]
        f = [[i + k * n, (i + 1) % n + k * n, (i + 1) % n + (k + 1) * n, i + (k + 1) * n] for k in (0, 1) for i in range(n)] + [[i + 2 * n for i in range(n)]]
        s.add(v, f, mat, False, col)

    def annulus(s, cx, cy, r0, r1, z0, z1, n=32, a0=0, a1=TAU, col=(0, 0, 0), mat="Paint"):
        full = a1 - a0 > TAU - .01; k = n if full else n + 1; v = []
        for i in range(k):
            a = a0 + (a1 - a0) * i / n
            for r, z in ((r1, z0), (r1, z1), (r0, z1), (r0, z0)):
                v.append((cx + math.cos(a) * r, cy + math.sin(a) * r, z))
        f = [[i * 4 + j, (i + 1) % k * 4 + j, (i + 1) % k * 4 + j + 1, i * 4 + j + 1] for i in range(n) for j in range(3)]
        s.add(v, f, mat, False, col)

    def ribbon(s, pts, w, z0, z1, col=(0, 0, 0), mat="Paint"):
        """a raised band along a 2D line (spirals, waves)"""
        v = []
        for i, p in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]; d = math.hypot(b[0] - a[0], b[1] - a[1]) or 1; nx, ny = -(b[1] - a[1]) / d, (b[0] - a[0]) / d
            q = w * (.35 + .65 * min(1, 6 * min(i, len(pts) - 1 - i) / len(pts))) / 2
            v += [(p[0] + nx * q, p[1] + ny * q, z0), (p[0] + nx * q * .7, p[1] + ny * q * .7, z1), (p[0] - nx * q * .7, p[1] - ny * q * .7, z1), (p[0] - nx * q, p[1] - ny * q, z0)]
        f = [[i * 4 + j + 1, i * 4 + j, i * 4 + j + 4, i * 4 + j + 5] for i in range(len(pts) - 1) for j in range(3)]
        s.add(v, [q[::-1] for q in f], mat, False, col)

    def sweep(s, path, section, mat="Stone", smooth=False, closed=False, side=Vector((0, 1, 0)), caps=True, taper=None):
        """section (a, b): a along the in-plane normal, b along `side`"""
        n, k, v = len(path), len(section), []
        for i, p in enumerate(path):
            a = path[(i - 1) % n] if closed or i else path[0]; b = path[(i + 1) % n] if closed or i < n - 1 else path[-1]
            t = (Vector(b) - Vector(a)).normalized(); nn = side.cross(t).normalized(); q = taper(i / max(1, n - 1)) if taper else 1
            v += [Vector(p) + nn * (x * q) + side * (y * q) for x, y in section]
        f = [[i * k + j, i * k + (j + 1) % k, (i + 1) % n * k + (j + 1) % k, (i + 1) % n * k + j] for i in range(n if closed else n - 1) for j in range(k)]
        if caps and not closed:
            f += [list(range(k))[::-1], [(n - 1) * k + j for j in range(k)]]
        s.add(v, f, mat, smooth)

    def lathe(s, prof, n=24, mat="Stone", smooth=True, c=(0, 0, 0)):
        k = len(prof); v = [(c[0] + r * math.cos(TAU * i / n), c[1] + r * math.sin(TAU * i / n), c[2] + z) for i in range(n) for r, z in prof]
        s.add(v, [[i * k + j, (i + 1) % n * k + j, (i + 1) % n * k + j + 1, i * k + j + 1] for i in range(n) for j in range(k - 1)], mat, smooth)

    def out(s, name, uv0=None, uv1=None, recalc=True):
        me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f); mats = sorted(set(s.m))
        for x in mats:
            m = bpy.data.materials.get(x) or bpy.data.materials.new(x); bs = next(q for q in m.node_tree.nodes if q.type == "BSDF_PRINCIPLED")
            bs.inputs["Base Color"].default_value = (*COL[x], 1); me.materials.append(m)
        me.polygons.foreach_set("material_index", [mats.index(x) for x in s.m]); me.polygons.foreach_set("use_smooth", s.s)
        if uv0:
            for nm, u in (("UVMap", uv0), ("UV1", uv1)):
                l = me.uv_layers.new(name=nm)
                for lp in me.loops:
                    l.data[lp.index].uv = u[lp.vertex_index]
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
        if recalc:
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        c = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER"); me.color_attributes.active_color = c
        ob["paint"] = any(any(q) for q in s.c) or "Paint" in mats; ob["_c"] = 0; PAINT[name] = [s.c[lp.vertex_index] for lp in me.loops]
        return ob


PAINT = {}
circ = lambda r, n=12, q=1: [(r * math.cos(TAU * i / n), r * q * math.sin(TAU * i / n)) for i in range(n)]


def bake(objs, dist=1.5, samples=48):
    """AO into the vertex colours, each object on its own so neighbours don't darken it"""
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.device = "CPU"
    if not sc.world:
        sc.world = bpy.data.worlds.new("w")
    sc.world.light_settings.distance = dist; sc.render.bake.target = "VERTEX_COLORS"
    for o in bpy.data.objects:
        o.hide_render = True
    for o in objs:
        o.hide_render = False; bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type="AO"); o.hide_render = True
        a = o.data.color_attributes["Col"]; n = len(a.data); c = np.empty(n * 4, np.float32); a.data.foreach_get("color", c); c = c.reshape(-1, 4)
        if o["paint"]:
            p = np.array(PAINT[o.name], np.float32); c[:, 2] = c[:, 0]; c[:, 0] = p[:, 0]; c[:, 1] = p[:, 1]; a.data.foreach_set("color", c.ravel())


# ------------------------------------------------------------------ Singularity: shuttle, ruins, rings, court, rocks
def shuttle():
    m = M(); N = 16                                                       # 1 unit = 10 cm of a real one, so about 0.85 tall
    m.lathe([(0, -.14), (.05, -.135), (.095, -.11), (.122, -.07), (.13, -.02), (.13, .07), (.125, .085), (0, .085)], 32, "Cork")
    m.lathe([(.131, .02), (.135, .025), (.135, .068), (.131, .073)], 32, "Band", False)
    H, r0, r1 = .78, .105, .335
    for k in range(N):
        a = TAU * k / N; ux, uy = math.cos(a), math.sin(a); tw = .2                # each vane overlaps the next one
        R = Vector((ux, uy, 0)); T = Vector((-uy * math.cos(tw) + ux * math.sin(tw), ux * math.cos(tw) + uy * math.sin(tw), 0))
        mid = lambda h: R * (r0 + (r1 - r0) * h ** 1.06) + Vector((0, 0, .07 + H * h))
        m.sweep([mid(i / 14) for i in range(15)], circ(.0085, 6), "Feather", True, side=T, taper=lambda q: 1.25 - .85 * q)
        v, f, W = [], [], 9; G = 22
        for i in range(G + 1):
            h = .34 + .66 * i / G; u = i / G; w = .078 * min(1, (u * 5) ** .7) * (1 - .12 * u)
            for j in range(W):
                s = j / (W - 1) * 2 - 1; tip = -.05 * max(0, u - .8) / .2 * abs(s) ** 2.2
                barb = .006 * math.sin(i * 9.1 + j * 2 + k * 5) * abs(s) if i and i < G else 0
                v.append(mid(h + tip + barb) + T * (s * w) + R * (.016 * (1 - s * s) + .012 * s * u))
        for i in range(G):
            for j in range(W - 1):
                f.append([i * W + j, i * W + j + 1, (i + 1) * W + j + 1, (i + 1) * W + j])
        m.add(v, f, "Feather", True)
    for h in (.12, .27):                                                  # stitched threads
        r = r0 + (r1 - r0) * h ** 1.06
        path = [(math.cos(TAU * i / 128) * (r + .010 * math.cos(i * math.pi / 4)), math.sin(TAU * i / 128) * (r + .010 * math.cos(i * math.pi / 4)), .07 + H * h) for i in range(128)]
        m.sweep(path, circ(.006, 6), "Band", True, closed=True, side=Vector((0, 0, 1)))
    return m.out("Shuttle", recalc=False)


def gothic(w, h, n=18):
    """pointed arch line: up one column, two arcs, down the other one (x, z)"""
    r = w * 1.12; cx = r - w / 2; top = math.acos(cx / r); L = [(-w / 2, 0), (-w / 2, h * .33), (-w / 2, h * .66), (-w / 2, h)]
    L += [(cx - r * math.cos(top * i / n), h + r * math.sin(top * i / n)) for i in range(1, n + 1)]
    return [(x, 0, z) for x, z in L] + [(-x, 0, z) for x, z in L[-2::-1]]


def arch(name, broken=0):
    m = M(); P = gothic(5, 5); rnd = random.Random(3 + broken)
    big = [(-.34, -.42), (-.34, .42), (-.2, .56), (.2, .56), (.34, .42), (.34, -.42), (.2, -.56), (-.2, -.56)]
    m.sweep(P, big)
    for off, y, r, mat in ((.46, 0, .13, "Stone"), (.40, .34, .075, "Gold"), (.40, -.34, .075, "Gold")):   # roll mouldings on the inside
        m.sweep(gothic(5 - off * 2, 5), circ(r, 10), mat, True)
    Q = gothic(5.9, 5)[4:-4]                                              # drip moulding + crockets over the arc
    m.sweep(Q, [(-.1, -.66), (-.1, .66), (.1, .5), (.1, -.5)])
    for i in range(2, len(Q) - 2, 3):
        x, _, z = Q[i]; m.box((x * 1.05, 0, z + .14), (.26, .26, .34), "Stone", .785, bevel=.06)
    for sx in (-1, 1):
        X = sx * 2.5
        for z, s, hh in ((.18, 1.5, .36), (.46, 1.28, .2), (.64, 1.12, .16), (4.72, 1.1, .14), (4.9, 1.3, .2), (5.1, 1.5, .18)):
            m.box((X, 0, z), (s, s * 1.06, hh), "Stone", bevel=.05)
        m.box((X, 0, 4.58), (1.02, 1.2, .07), "Gold", bevel=.02); m.box((X, 0, .77), (.98, 1.18, .07), "Gold", bevel=.02)
        for y in (-.62, .62):                                             # tall slots of light in the columns
            m.box((X, y * .92, 2.7), (.12, .04, 2.9), "Light")
            for k in (-1, 1):
                m.box((X + k * .12, y * .93, 2.7), (.05, .06, 3.05), "Gold")
        tp = 5 + 5 * 1.12 * math.sin(math.acos((5 * 1.12 - 2.5) / (5 * 1.12)))
    m.box((0, 0, tp + .42), (.62, 1.3, 1.0), "Stone", bevel=.1)           # keystone with an eye of light, finial
    for y in (-.66, .66):
        m.box((0, y, tp + .42), (.26, .06, .26), "Light", .785, axis="Y"); m.box((0, y * .97, tp + .42), (.4, .06, .4), "Gold", .785, axis="Y")
    v = M(); v.lathe([(0, 0), (.2, .1), (.1, .22), (.16, .32), (.05, .5), (.28, .72), (.05, 1.5), (0, 1.75)], 8, "Gold", False)
    m.add([(x, y, z + tp + .9) for x, y, z in v.v], v.f, "Gold")
    ob = m.out(name)
    if broken:                                                            # sheared off by two rough cuts
        bm = bmesh.new(); bm.from_mesh(ob.data)
        for co, no in (((1.1, 0, 7.6), (.75, .18, .62)), ((2.5, 0, 4.0), (.25, -.3, 1))):
            side = [v for v in bm.verts if v.co.x > .2]
            geo = [e for e in bm.edges if all(v.co.x > .2 for v in e.verts)] + [f for f in bm.faces if all(v.co.x > .2 for v in f.verts)] + side
            r = bmesh.ops.bisect_plane(bm, geom=geo, plane_co=co, plane_no=no, clear_outer=True)
            cut = [e for e in r["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
            try:
                bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
            except Exception:
                pass
            for e in cut:
                for v in e.verts:
                    v.co += Vector(no) * rnd.uniform(-.22, .05)
        bm.to_mesh(ob.data); bm.free(); PAINT[name] = [(0, 0, 0)] * len(ob.data.loops)
    return ob


def ring(name, r, w, hh, teeth, marks, seed):
    m = M(); n = 180; c = [(r * math.cos(TAU * i / n), r * math.sin(TAU * i / n), 0) for i in range(n)]; Z = Vector((0, 0, 1))
    m.sweep(c, [(-w / 2, -hh), (-w / 2, hh), (-w * .34, hh), (-w * .34, hh * .55), (w * .34, hh * .55), (w * .34, hh), (w / 2, hh), (w / 2, -hh), (w * .34, -hh), (w * .34, -hh * .55), (-w * .34, -hh * .55), (-w * .34, -hh)], "Gold", closed=True, side=Z)
    rnd = random.Random(seed)
    for i in range(teeth):
        a = TAU * i / teeth; m.box(((r + w * .62) * math.cos(a), (r + w * .62) * math.sin(a), 0), (w * .3, TAU * r / teeth * .5, hh * 1.5), "Gold", a, bevel=hh * .2)
    for i in range(marks):                                                # engraved scale: long and short strokes of light
        a = TAU * i / marks; big = i % 5 == 0
        for z in (1, -1):
            m.box((r * math.cos(a), r * math.sin(a), z * hh * .57), (w * (.56 if big else .26), .035 if big else .02, hh * .12), "Light", a)
    for i in range(6):                                                    # medallions: a stone disc, a gold rim, a gem
        a = TAU * (i + rnd.random() * .3) / 6; x, y = r * math.cos(a), r * math.sin(a); s = w * (.95 if i % 2 else 1.25)
        for q in (1, -1):
            v = M(); v.lathe([(s * .5, 0), (s * .62, .02), (s * .64, hh * 1.5), (s * .52, hh * 1.7), (s * .48, hh * 1.35), (0, hh * 1.35)], 28, "Gold", False)
            v.lathe([(s * .24, hh * 1.3), (s * .2, hh * 1.75), (0, hh * 2)], 8, "Light", False)
            for f, mt in zip(v.f, v.m):
                pass
            o = len(m.v); m.v += [(x + p[0], y + p[1], p[2] * q) for p in v.v]; m.c += v.c; m.f += [[j + o for j in f] for f in v.f]; m.m += v.m; m.s += v.s
    return m.out(name)


def court():
    """14.6 x 7.6 m slab cut into Voronoi chunks, small ones toward the middle where the hole opens"""
    rnd = random.Random(11); L, W, D = 14.6, 7.6, .55; S = []
    for _ in range(9000):
        p = (rnd.uniform(-L / 2, L / 2), rnd.uniform(-W / 2, W / 2)); need = .62 + .1 * math.hypot(*p)
        if all(math.hypot(p[0] - q[0], p[1] - q[1]) > need * .8 for q in S):
            S.append(p)
    V, F, U0, U1 = [], [], [], []
    for i, s in enumerate(S):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * L, v.co.y * W, (v.co.z - .5) * D))
        for q in sorted((q for q in S if q != s), key=lambda q: math.hypot(q[0] - s[0], q[1] - s[1]))[:18]:
            no = Vector((q[0] - s[0], q[1] - s[1], rnd.uniform(-.25, .25))).normalized(); co = Vector(((q[0] + s[0]) / 2, (q[1] + s[1]) / 2, 0)) - no * .004
            r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=Vector((no.x, no.y, 0)).normalized(), clear_outer=True)
            e = [x for x in r["geom_cut"] if isinstance(x, bmesh.types.BMEdge)]
            if e:
                bmesh.ops.contextual_create(bm, geom=e)
        low = [v for v in bm.verts if v.co.z < -D * .5]; cen = Vector((s[0], s[1], 0)); dep = rnd.uniform(.5, 1.7) * (1 - .55 * abs(s[0]) / (L / 2))
        for v in low:                                                     # rock underside: narrower and ragged
            v.co = Vector((cen.x + (v.co.x - cen.x) * .62, cen.y + (v.co.y - cen.y) * .62, -D - dep * rnd.uniform(.6, 1)))
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if all(v.co.z > -.01 for v in e.verts)], offset=.018, segments=1, affect="EDGES")
        bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if min(v.co.z for v in e.verts) < -.2], cuts=1)
        for v in bm.verts:
            if v.co.z < -.1:
                v.co += noise.noise_vector(v.co * 2.3) * .13
        bm.verts.index_update(); o = len(V); V += [tuple(v.co) for v in bm.verts]; F += [[v.index + o for v in f.verts] for f in bm.faces]; rr = rnd.random()
        U0 += [(s[0] / 24 + .5, s[1] / 24 + .5)] * len(bm.verts); U1 += [(rr, 1.0 if v.co.z > -.03 else 0.0) for v in bm.verts]; bm.free()
    m = M(); m.add(V, F, "Stone"); print("court chunks", len(S)); return m.out("Court", U0, U1)


def rock(name, seed):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); o = Vector((seed * 7.3, 2, 5)); st = Vector((1, .72 + .1 * seed, .8))
    cuts = [(noise.random_unit_vector(), .62 + .08 * (i % 4)) for i in range(11)]
    for v in bm.verts:
        n = v.co.normalized(); p = n * (1 + .28 * noise.fractal(n * 1.4 + o, 1, 2, 4))
        for c, d in cuts:
            h = p.dot(c) - d
            if h > 0:
                p -= c * h * .85
        v.co = Vector((p.x * st.x, p.y * st.y, p.z * st.z)) + n * .035 * noise.fractal(n * 6 + o, 1, 2, 3)
    bm.verts.index_update(); m = M(); m.add([v.co for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], "Stone", False); bm.free(); return m.out(name)


# ------------------------------------------------------------------ Mosaic: relief tiles and moons. colour (b, c): 0 = paint A
B, C_ = (1, 0, 0), (0, 1, 0)
sq = lambda x, y, s, r=0: [(x + s / 2 * math.sqrt(2) * math.cos(r + TAU * (i + .5) / 4), y + s / 2 * math.sqrt(2) * math.sin(r + TAU * (i + .5) / 4)) for i in range(4)]
disc = lambda x, y, r, n=24: [(x + r * math.cos(TAU * i / n), y + r * math.sin(TAU * i / n)) for i in range(n)]
spiral = lambda x, y, r, turns, n=70, d=1, r0=.02: [(x + (r0 + (r - r0) * i / n) * math.cos(d * turns * TAU * i / n), y + (r0 + (r - r0) * i / n) * math.sin(d * turns * TAU * i / n)) for i in range(n + 1)]


def tile(i):
    m = M(); Z, H = .1, .05
    m.prism(sq(0, 0, .96), -.3, Z, col=(0, 0, 0), bev=.025); z0, p, r = Z - .01, (lambda pts, h=1, c=B: m.prism(pts, Z - .01, Z + H * h, col=c)), random.Random(i)
    if i == 0: p(sq(0, 0, .7)); p(sq(0, 0, .42), 1.8, C_); p(disc(0, 0, .1), 2.6, B)                                    # square in square
    elif i == 1:                                                                                                          # the eye
        e = [(.44 * math.cos(a) , .24 * math.sin(a) * (1 - .35 * abs(math.cos(a)))) for a in (TAU * k / 32 for k in range(32))]; p(e); p(disc(0, 0, .17), 1.8, C_); p(disc(0, 0, .08), 2.7, (0, 0, 0))
    elif i == 2: m.ribbon(spiral(0, 0, .42, 3), .075, z0, Z + H * 1.4, B)                                                 # spiral
    elif i == 3:                                                                                                          # triangles
        for x in (-.24, .24):
            for y in (-.24, .24): p([(x - .2, y - .18), (x + .2, y - .18), (x, y + .2)], 1.2, B if x * y > 0 else C_)
    elif i == 4:                                                                                                          # checkerboard
        for x in range(4):
            for y in range(4):
                if (x + y) % 2 == 0: p(sq(-.345 + x * .23, -.345 + y * .23, .2), 1, B if (x + y * 2) % 3 else C_)
    elif i == 5:                                                                                                          # rising triangles
        for k in range(3): p([(-.42 + k * .05, -.4 + k * .28), (.42 - k * .05, -.4 + k * .28), (0, -.14 + k * .28)], 1 + k * .5, (B, C_, B)[k])
    elif i == 6:                                                                                                          # sun
        m.annulus(0, 0, .30, .40, z0, Z + H, 32, col=B); p(disc(0, 0, .2), 2, C_)
        for k in range(12): a = TAU * k / 12; p([(math.cos(a + s) * q, math.sin(a + s) * q) for q, s in ((.22, -.08), (.29, 0), (.22, .08))], 1, B)
    elif i == 7:                                                                                                          # waves
        for k in range(4): m.ribbon([(-.43 + .86 * j / 40, -.31 + k * .2 + .05 * math.sin(j / 40 * TAU * 2)) for j in range(41)], .08, z0, Z + H, B if k % 2 else C_)
    elif i == 8:                                                                                                          # ladder of bars
        for k in range(5): p([(-.4, -.4 + k * .17), (.4, -.4 + k * .17), (.4, -.3 + k * .17), (-.4, -.3 + k * .17)], 1 + (k % 2) * .6, B if k % 2 else C_)
    elif i == 9: p(sq(0, 0, .62, .785)); p(sq(0, 0, .36, .785), 1.8, C_); [p(disc(x, y, .065, 14), 1.2, C_) for x in (-.36, .36) for y in (-.36, .36)]
    elif i == 10:                                                                                                         # half moons
        for x, a in ((-.04, math.pi / 2), (.04, -math.pi / 2)): p([(x + .36 * math.cos(a + math.pi * j / 18), .36 * math.sin(a + math.pi * j / 18)) for j in range(19)], 1.3, B if x < 0 else C_)
    elif i == 11:                                                                                                         # double spiral
        m.ribbon(spiral(-.2, .2, .2, 2.2), .05, z0, Z + H * 1.3, B); m.ribbon(spiral(.2, -.2, .2, 2.2, d=-1), .05, z0, Z + H * 1.3, C_); p(sq(.22, .22, .26), 1, C_); p(sq(-.22, -.22, .26), 1, B)
    elif i == 12: [m.annulus(0, 0, q, q + .055, z0, Z + H * (1 + k * .3), 36, col=(B, C_)[k % 2]) for k, q in enumerate((.36, .26, .16, .06))]
    elif i == 13:                                                                                                         # dots
        for x in range(3):
            for y in range(3): p(disc(-.28 + x * .28, -.28 + y * .28, .1 if (x + y) % 2 else .065, 16), 1.3, B if (x + y) % 2 else C_)
    elif i == 14: p([(-.42, -.42), (.42, -.42), (-.42, .42)], 1); p([(.42, .42), (.12, .42), (.42, .12)], 1.6, C_); p(disc(-.18, -.18, .11), 2, C_)
    else: p(sq(0, 0, .8), .8); p(sq(-.14, .12, .3), 1.7, C_); p(sq(.2, -.2, .2), 1.7, (0, 0, 0)); m.ribbon(spiral(.2, .2, .12, 1.8), .035, z0, Z + H * 1.6, C_)
    return m.out(f"Tile{i}")


def moon(i):
    m = M(); ball = lambda r, c=(0, 0, 0), x=0, y=0, q=.45: m.prism(disc(x, y, r, 40), -.06, .1 * q * 2, col=c, bev=.05)
    if i == 0: ball(1); [m.prism(disc(x, y, r, 20), .05, .13, col=B, bev=.02) for x, y, r in ((.3, .35, .22), (-.35, .1, .3), (.15, -.45, .18), (-.25, -.6, .12), (.62, -.1, .13))]
    elif i == 1: m.annulus(0, 0, .72, 1, -.05, .1, 48); ball(.42, B)
    elif i == 2: m.annulus(0, 0, .86, 1, -.05, .1, 48); m.annulus(0, 0, .5, .68, -.05, .14, 40, col=B); ball(.3, C_)
    elif i == 3: e = [(math.cos(a), .36 * math.sin(a) * abs(math.sin(a)) ** .35) for a in (TAU * k / 48 for k in range(48))]; m.prism(e, -.05, .1, bev=.04); m.ribbon([(-.7 + 1.4 * j / 20, .06 * math.sin(j * .7)) for j in range(21)], .06, .05, .14, B)
    elif i == 4: ball(1); m.prism([(math.cos(a) * .98 , math.sin(a) * .98) for a in (math.pi / 2 + math.pi * k / 24 for k in range(25))], .05, .14, col=B, bev=.03)
    elif i == 5: m.annulus(0, 0, .88, 1, -.05, .08, 48); ball(.3, B, .62, 0)
    else: ball(1); m.ribbon(spiral(0, 0, .85, 3.2), .13, .05, .15, B)
    return m.out(f"Moon{i}")


def export(objs, path):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.hide_render = False; o.select_set(True)
        for k in ("paint", "_c"):
            del o[k]
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_texcoords=True, export_normals=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_meshopt_compression_enable=True)
    print(path, os.path.getsize(path), {o.name: len(o.data.polygons) for o in objs})


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)


def models():
    clear(); out = os.path.join(ROOT, "public", "models")
    a = [shuttle(), arch("Arch"), arch("ArchB", 1), ring("Ring1", 9, 1.0, .16, 72, 120, 1), ring("Ring2", 11.5, .7, .12, 120, 180, 2), ring("Ring3", 14.2, 1.3, .2, 60, 160, 3), court(), *(rock(f"Rock{i + 1}", i) for i in range(3))]
    bake(a[:1], .25); bake(a[1:], 1.6); export(a, os.path.join(out, "hz_cine.glb"))
    b = [tile(i) for i in range(16)] + [moon(i) for i in range(7)]; bake(b, .25); export(b, os.path.join(out, "hz_mosaic.glb"))


# ------------------------------------------------------------------ the nebula behind everything (equirectangular, stars come from the shader)
def sky(w=4096):
    clear(); sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = 4; sc.cycles.use_denoising = False
    sc.view_settings.view_transform = "Standard"; W = bpy.data.worlds.new("sky"); sc.world = W; nt = W.node_tree or (setattr(W, "use_nodes", True) or W.node_tree); N, L = nt.nodes, nt.links; N.clear()
    def nd(t, **k):
        n = N.new("ShaderNode" + t)
        for a, b in k.items():
            if a.startswith("i_"): n.inputs[a[2:].replace("_", " ")].default_value = b
            else: setattr(n, a, b)
        return n
    def lk(a, b, sock, out=0): L.new(a.outputs[out], b.inputs[sock]); return b
    co = nd("TexCoord"); warp = nd("TexNoise", i_Scale=1.3, i_Detail=6, i_Roughness=.55); lk(co, warp, "Vector", "Generated")
    sub = nd("VectorMath", operation="SUBTRACT"); lk(warp, sub, 0, "Color"); sub.inputs[1].default_value = (.5, .5, .5)
    sca = nd("VectorMath", operation="SCALE"); lk(sub, sca, 0); sca.inputs["Scale"].default_value = 1.5
    ad = nd("VectorMath", operation="ADD"); lk(co, ad, 0, "Generated"); lk(sca, ad, 1)
    def cloud(scale, detail, lo, hi, off, rough=.62):
        o = nd("VectorMath", operation="ADD"); lk(ad, o, 0); o.inputs[1].default_value = off
        n = nd("TexNoise", i_Scale=scale, i_Detail=detail, i_Roughness=rough); lk(o, n, "Vector"); r = nd("MapRange", interpolation_type="SMOOTHSTEP"); lk(n, r, "Value"); r.inputs["From Min"].default_value = lo; r.inputs["From Max"].default_value = hi; return r
    def mul(a, b): n = nd("Math", operation="MULTIPLY"); lk(a, n, 0); (L.new(b.outputs[0], n.inputs[1]) if hasattr(b, "outputs") else setattr(n.inputs[1], "default_value", b)); return n
    # a tilted band (our own galaxy) that the clouds gather around
    sep = nd("VectorMath", operation="DOT_PRODUCT"); lk(co, sep, 0, "Generated"); sep.inputs[1].default_value = Vector((.28, -.2, .94)).normalized()
    ab = nd("Math", operation="ABSOLUTE"); L.new(sep.outputs["Value"], ab.inputs[0]); band = nd("MapRange", interpolation_type="SMOOTHERSTEP"); lk(ab, band, "Value"); band.inputs["From Min"].default_value = .62; band.inputs["From Max"].default_value = 0.0
    layers = [(cloud(1.5, 12, .42, .78, (0, 0, 0)), (.16, .045, .46), .55, True), (cloud(2.3, 12, .5, .8, (4, 1, 2)), (.5, .07, .42), .55, True), (cloud(1.9, 12, .53, .8, (8, 3, 1)), (.03, .24, .40), .5, False),
              (cloud(3.4, 14, .56, .82, (2, 7, 5)), (1.0, .42, .18), .75, True), (cloud(6, 14, .6, .85, (1, 2, 9)), (1.0, .72, .62), .8, True)]
    acc = None
    for m, c, k, b in layers:
        f = mul(mul(m, band) if b else m, k); col = nd("VectorMath", operation="SCALE"); col.inputs[0].default_value = c; L.new(f.outputs[0], col.inputs["Scale"])
        if acc: s = nd("VectorMath", operation="ADD"); lk(acc, s, 0); lk(col, s, 1); acc = s
        else: acc = col
    dust = cloud(3.0, 15, .62, .42, (5, 5, 5), .68)                        # dark dust lanes
    fin = nd("VectorMath", operation="SCALE"); lk(acc, fin, 0); L.new(dust.outputs[0], fin.inputs["Scale"]); base = nd("VectorMath", operation="ADD"); lk(fin, base, 0); base.inputs[1].default_value = (.0035, .002, .011)
    bg = nd("Background"); L.new(base.outputs[0], bg.inputs["Color"]); o = nd("OutputWorld"); lk(bg, o, "Surface")
    cam = bpy.data.cameras.new("pano"); cam.type = "PANO"
    try: cam.panorama_type = "EQUIRECTANGULAR"
    except AttributeError: cam.cycles.panorama_type = "EQUIRECTANGULAR"
    ob = bpy.data.objects.new("pano", cam); sc.collection.objects.link(ob); sc.camera = ob; ob.rotation_euler = (math.pi / 2, 0, 0)
    r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage = w, w // 2, 100; r.image_settings.file_format = "WEBP"; r.image_settings.quality = 88; r.filepath = os.path.join(ROOT, "public", "ui", "hz_sky.webp"); bpy.ops.render.render(write_still=True)
    print(r.filepath, os.path.getsize(r.filepath))


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "models" in args: models()
    if "sky" in args: sky()
