"""Models for the Cupidium racket's powers (src/cupidfx.js). Run in its OWN namespace inside Blender:
    ns = {}; exec(open(path).read(), ns); ns["build"](); ns["export_game"](r"C:/games/rally-riot-cupidium/public/models")
Scene "cupid_fx" (made by this script, the user's scenes are never touched). Objects, all 1 unit = 1 m, origin at the base:
  Rose    the flower, modelled fully open. The game's shader closes / droops it: every vertex turns about its hinge ring in the
          (radius, height) plane, so one mesh plays bud -> bloom -> wither. UV0 = (across, along the petal), UV1 = (random, layer / 8).
  Vines   six thorny runners + the stem + leaves. UV0.x = growth 0..1 along the runner (the shader cuts there), UV1.x = kind
          (0 vine, 0.5 thorn, 1 leaf), UV1.y = tube radius (so the growing tip can taper).
  Thorn   one big curved thorn (Full Bloom throws a crown of them out of the floor)
  Petal   one loose petal (instanced for bursts and drifting petals)
  Heart   puffy heart;  HeartL / HeartR = the same heart cracked in two
  Wing    the holder's left golden wing (mirrored in the game); UV0.x = distance from the shoulder 0..1 (flap bend)
References: rose photos and painted rose from the owner, Phrolova's Scarlet Coda, Camellya's bloom, Silver Palace's Red Rose."""
import bpy, math, os, random

SC = "cupid_fx"


def scene():
    s = bpy.data.scenes.get(SC) or bpy.data.scenes.new(SC)
    for o in list(s.collection.objects):
        me = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if me and me.users == 0:
            bpy.data.meshes.remove(me)
    return s


def mesh(s, name, verts, faces, uv0, uv1, color, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    a, b = me.uv_layers.new(name="UVMap"), me.uv_layers.new(name="UV1")
    for lp in me.loops:
        a.data[lp.index].uv = uv0[lp.vertex_index]
        b.data[lp.index].uv = uv1[lp.vertex_index]
    for p in me.polygons:
        p.use_smooth = smooth
    me.update()
    m = bpy.data.materials.get("CFX_" + name) or bpy.data.materials.new("CFX_" + name)
    bs = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Roughness"].default_value = 0.6
    m.use_backface_culling = False
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    s.collection.objects.link(o)
    return o


def ss(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Buf:
    def __init__(self):
        self.v, self.f, self.a, self.b = [], [], [], []

    def add(self, p, uv0, uv1):
        self.v.append(p); self.a.append(uv0); self.b.append(uv1)
        return len(self.v) - 1

    def grid(self, rows, close=False):
        for i in range(len(rows) - 1):
            r, q, n = rows[i], rows[i + 1], len(rows[i])
            for j in range(n if close else n - 1):
                k = (j + 1) % n
                self.f.append((r[j], r[k], q[k], q[j]))


# ---------------------------------------------------------------- rose
# layer: (petals, hinge radius, hinge height, length, half width, lean from vertical, curl at the tip, point)
LAYERS = [
    (3, 0.016, 0.030, 0.42, 0.115, 0.03, 0.12, 0.1),
    (4, 0.034, 0.022, 0.46, 0.175, 0.12, 0.55, 0.2),
    (5, 0.054, 0.014, 0.49, 0.235, 0.26, 1.05, 0.35),
    (5, 0.074, 0.006, 0.53, 0.295, 0.46, 1.55, 0.5),
    (6, 0.092, -0.004, 0.57, 0.320, 0.74, 1.75, 0.65),
    (6, 0.108, -0.014, 0.60, 0.335, 1.08, 1.55, 0.8),
]
HEAD_Z = 0.30   # the flower sits on a short stem


def rose(s):
    rnd = random.Random(11)
    B = Buf()
    NU, NV = 12, 14
    turn = 0.0
    for L, (n, r0, z0, ln, hw, lean, curl, point) in enumerate(LAYERS):
        turn += 2.399 * 0.5
        for k in range(n):
            az = turn + 2 * math.pi * k / n + rnd.uniform(-0.10, 0.10)
            length, width = ln * rnd.uniform(0.93, 1.07), hw * rnd.uniform(0.94, 1.08)
            le, cu, rr = lean + rnd.uniform(-0.06, 0.06), curl * rnd.uniform(0.8, 1.15), rnd.random()
            wav = rnd.uniform(0, 6.28)
            # centre line in the (radius, height) plane: out, up into a cup, then the lip rolls back
            r, z, line = r0, z0, []
            vs = [1 - (1 - i / NV) ** 1.5 for i in range(NV + 1)]   # rows bunch up at the round tip
            for i, v in enumerate(vs):
                line.append((r, z, v))
                phi = le * (1.55 - 1.0 * ss(0, 0.5, v)) + cu * ss(0.60, 1.0, v) * 1.2
                dv = (vs[i + 1] - v) if i < NV else 0
                r += math.sin(phi) * length * dv
                z += math.cos(phi) * length * dv
            rows = []
            for (r, z, v) in line:
                # outline: narrow claw, wide shoulder, a soft point at the tip
                q = v ** 0.72
                body = max(0.0, 1 - abs(2 * q - 1) ** 2.7) ** 0.52
                if v < 0.35:
                    body = max(body, 0.30)
                w = width * max(0.012, body) * (1 - point * 0.22 * ss(0.6, 0.95, v))
                row = []
                for j in range(NU + 1):
                    u = -1 + 2 * j / NU
                    edge = abs(u) ** 2.4
                    # wrapped round the flower, one edge tucked under its neighbour
                    rad = max(0.012, r * (1 + 0.10 * u * (1 - 0.5 * v)))
                    ang = az + math.atan2(u * w, max(0.05, r + 0.03)) * 1.05
                    # the rim rolls outward and ripples
                    rad += edge * ss(0.45, 1, v) * cu * 0.045
                    hh = z - edge * length * (0.10 + 0.16 * point * ss(0.6, 1, v)) + math.sin(u * 5 + wav) * 0.010 * ss(0.4, 1, v) * (1 + L * 0.3)
                    hh += 0.05 * point * (1 - abs(u)) ** 2 * ss(0.8, 1, v)
                    row.append(B.add((rad * math.cos(ang), rad * math.sin(ang), HEAD_Z + hh), (j / NU, v), (rr, L / 8)))
                rows.append(row)
            B.grid(rows)
    # sepals (layer 6): thin pointed green, curled down; + the hip under the flower
    for k in range(5):
        az = 2 * math.pi * k / 5 + 0.3
        rows = []
        for i in range(8):
            v = i / 7
            w = 0.050 * (1 - v) ** 0.7 * (0.5 + 1.2 * v if v < 0.4 else 1)
            r = 0.05 + 0.26 * v
            z = -0.035 + 0.02 * math.sin(v * 3.1) - 0.10 * v * v
            rows.append([B.add((r * math.cos(az) - u * w * math.sin(az), r * math.sin(az) + u * w * math.cos(az), HEAD_Z + z - 0.012 * abs(u)),
                               ((u + 1) / 2, v), (0.5, 6 / 8)) for u in (-1, 0, 1)])
        B.grid(rows)
    rows = []
    for i, (r, z) in enumerate([(0.020, -0.13), (0.045, -0.11), (0.066, -0.07), (0.074, -0.03), (0.06, 0.004), (0.0, 0.01)]):
        rows.append([B.add((max(r, 1e-4) * math.cos(a), max(r, 1e-4) * math.sin(a), HEAD_Z + z), (j / 10, i / 5), (0.5, 6 / 8)) for j, a in enumerate([2 * math.pi * q / 10 for q in range(10)])])
    B.grid(rows, close=True)
    return mesh(s, "Rose", B.v, B.f, B.a, B.b, (0.55, 0.01, 0.04))


# ---------------------------------------------------------------- vines
def frame(p, q):
    d = [q[i] - p[i] for i in range(3)]
    l = math.sqrt(sum(x * x for x in d)) or 1
    d = [x / l for x in d]
    up = (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0)
    n = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]
    l = math.sqrt(sum(x * x for x in n)) or 1
    n = [x / l for x in n]
    b = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]]
    return d, n, b


def tube(B, pts, radius, t0, t1, rnd, sides=7, thorns=0.0, leaves=0):
    n, rows = len(pts), []
    for i, p in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        _, nn, bb = frame(a, b)
        k = i / (n - 1)
        rad = radius * (1 - 0.82 * k ** 1.6) * (1 + 0.10 * math.sin(i * 1.7))
        t = t0 + (t1 - t0) * k
        rows.append([B.add(tuple(p[c] + (nn[c] * math.cos(g) + bb[c] * math.sin(g)) * rad for c in range(3)), (t, j / sides), (0, rad))
                     for j, g in enumerate([2 * math.pi * q / sides for q in range(sides)])])
    B.grid(rows, close=True)
    if thorns:
        x, side = 2.0, 0
        while x < n - 2:
            i = int(x); k = i / (n - 1); p = pts[i]; d, nn, bb = frame(pts[i - 1], pts[i + 1])
            g = side * 2.4 + rnd.uniform(-0.4, 0.4); side += 1
            out = [nn[c] * math.cos(g) + bb[c] * math.sin(g) for c in range(3)]
            if out[2] < -0.3:
                out[2] = -out[2]
            rad, h, t = radius * (1 - 0.8 * k), radius * rnd.uniform(3.4, 5.0) * (1 - 0.45 * k), t0 + (t1 - t0) * k
            sd = [out[1] * d[2] - out[2] * d[1], out[2] * d[0] - out[0] * d[2], out[0] * d[1] - out[1] * d[0]]
            base = [p[c] + out[c] * rad * 0.5 for c in range(3)]
            lw = h * 0.42
            ring = [B.add(tuple(base[c] + d[c] * lw * math.cos(q) + sd[c] * lw * 0.45 * math.sin(q) for c in range(3)), (t, 0), (0.5, 0)) for q in [2 * math.pi * e / 5 for e in range(5)]]
            tip = B.add(tuple(base[c] + out[c] * h - d[c] * h * 0.55 for c in range(3)), (t, 1), (0.5, 0))
            for e in range(5):
                B.f.append((ring[e], ring[(e + 1) % 5], tip))
            x += thorns * rnd.uniform(0.8, 1.3)
    for q in range(leaves):
        i = int(n * (0.3 + 0.5 * (q + rnd.random() * 0.5) / max(1, leaves))); p = pts[i]; d, nn, bb = frame(pts[i - 1], pts[i + 1])
        sgn = 1 if q % 2 else -1
        ax = [d[c] * 0.55 + nn[c] * sgn * 0.8 for c in range(3)]; ax[2] = abs(ax[2]) + 0.35
        l = math.sqrt(sum(c * c for c in ax)); ax = [c / l for c in ax]
        sd = [ax[1], -ax[0], 0.0]; l = math.hypot(sd[0], sd[1]) or 1; sd = [c / l for c in sd]
        size, t, rows = rnd.uniform(0.10, 0.15), t0 + (t1 - t0) * i / (n - 1), []
        for e in range(6):
            v = e / 5
            w = size * 0.42 * math.sin(math.pi * v ** 0.8) * (1 if e % 2 else 0.88)
            c0 = [p[c] + ax[c] * size * v for c in range(3)]; c0[2] -= size * 0.45 * v * v
            rows.append([B.add((c0[0] + sd[0] * w * u, c0[1] + sd[1] * w * u, c0[2] + abs(u) * w * 0.35), (t, v), (1, 0)) for u in (-1, 0, 1)])
        B.grid(rows)


def vines(s):
    rnd = random.Random(5)
    B = Buf()
    # the stem, slightly bent
    tube(B, [(0.025 * math.sin(i * 0.5), 0.02 * math.sin(i * 0.7), HEAD_Z * 0.72 * i / 10) for i in range(11)], 0.030, 0.0, 0.35, rnd, 8, 3.2, 2)
    # seven runners: whip out along the floor in loose S curves, arch off it, some end in an upright hook
    for k in range(7):
        az, reach = 2 * math.pi * k / 7 + rnd.uniform(-0.2, 0.2), rnd.uniform(0.95, 1.30)
        sw, n, hook, pts = rnd.choice((-1, 1)) * rnd.uniform(0.5, 1.0), 30, k % 2 == 0, []
        for i in range(n):
            v = i / (n - 1)
            r = 0.03 + reach * v ** 0.9
            g = az + sw * v * v + 0.20 * math.sin(v * 8 + k)
            z = 0.030 + 0.16 * abs(math.sin(v * math.pi * (1.5 if hook else 2.0))) * (1 - 0.55 * v)
            if hook:
                z += 0.24 * ss(0.7, 1, v); r -= 0.14 * ss(0.82, 1, v)
            pts.append((r * math.cos(g), r * math.sin(g), z))
        tube(B, pts, rnd.uniform(0.024, 0.032), 0.05, 1.0, rnd, 7, 2.3, 2 if k % 2 else 1)
    return mesh(s, "Vines", B.v, B.f, B.a, B.b, (0.10, 0.02, 0.03))


# ---------------------------------------------------------------- loose pieces
def thorn(s):
    B, rows, n = Buf(), [], 14
    for i in range(n):
        v = i / (n - 1)
        rad = 0.105 * (1 - v) ** 0.85 + 0.0015
        x, z = 0.42 * v ** 2.1, 1.0 * v
        rows.append([B.add((x + rad * math.cos(g) * (1.25 if math.cos(g) < 0 else 0.9), rad * 0.8 * math.sin(g), z - 0.25 * rad * math.cos(g)), (j / 8, v), (0.5, 0))
                     for j, g in enumerate([2 * math.pi * q / 8 for q in range(8)])])
    B.grid(rows, close=True)
    return mesh(s, "Thorn", B.v, B.f, B.a, B.b, (0.20, 0.01, 0.03))


def petal(s):
    B, rows = Buf(), []
    for i in range(8):
        v = i / 7
        w = 0.40 * max(0.10, math.sin(math.pi * min(1, 0.08 + 0.87 * v ** 0.8)) ** 0.7)
        rows.append([B.add((u * w, v - 0.5, 0.20 * (u * u) * (1 - v * 0.6) + 0.22 * ss(0.5, 1, v) * v - 0.05 + 0.03 * math.sin(u * 4 + v * 5)), ((u + 1) / 2, v), (0.5, 0.4))
                     for u in [-1 + 2 * j / 6 for j in range(7)]])
    B.grid(rows)
    return mesh(s, "Petal", B.v, B.f, B.a, B.b, (0.6, 0.02, 0.06))


def heart_pt(t):
    return (16 * math.sin(t) ** 3) / 17, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17 + 0.12


def heart(s):
    """Puffy: nested outlines blended to the middle, pillow height front and back. HeartL / R = the two sides of a zigzag crack."""
    N, R = 48, 7

    def build(name, keep=None):
        B = Buf()
        for side in (1, -1):
            rows = []
            for i in range(R + 1):
                k = i / R
                m = k ** 1.5
                row = []
                for j in range(N):
                    t = 2 * math.pi * j / N
                    hx, hy = heart_pt(t)
                    ex, ey = 0.34 * math.sin(t), 0.30 * math.cos(t) + 0.06
                    x, y = k * (hx * m + ex * (1 - m)), k * (hy * m + ey * (1 - m)) + (1 - k) * 0.04
                    z = side * 0.40 * math.sqrt(max(0, 1 - k ** 2.3)) * 0.95
                    if keep:
                        crack = 0.09 * (1 if int((y + 2) * 4.2) % 2 else -1) + 0.02
                        x = max(x, crack + 0.02) if keep > 0 else min(x, crack - 0.02)
                    row.append(B.add((x * 0.5, z * 0.5, y * 0.5), (0.5 + hx * k / 2, 0.5 + hy * k / 2), (k, 0)))
                rows.append(row if side > 0 else row[::-1])
            B.grid(rows, close=True)
        o = mesh(s, name, B.v, B.f, B.a, B.b, (1.0, 0.18, 0.42))
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data); bm.free()
        for p in o.data.polygons:
            p.use_smooth = True
        return o
    return [build("Heart"), build("HeartR", 1), build("HeartL", -1)]


def wing(s):
    """Left wing in the XZ plane (shoulder at the origin, opens toward +X, feathers hang down), front = -Y."""
    rnd = random.Random(3)
    B = Buf()

    def bone(v):
        # leading edge: up from the shoulder, over the wrist, out to the tip
        x = 1.18 * v ** 0.9
        z = 0.66 * math.sin(min(1, v * 1.15) * math.pi * 0.62) - 0.16 * ss(0.7, 1, v)
        return x, z

    def feather(x, z, ang, ln, w, y, bend):
        rows, n = [], 9
        for i in range(n):
            v = i / (n - 1)
            a = ang + bend * v
            if i:
                x += math.cos(a) * ln / (n - 1); z += math.sin(a) * ln / (n - 1)
            ww = w * (0.42 + 0.58 * math.sin(math.pi * min(1, 0.15 + 0.6 * v))) * (1 if v < 0.72 else math.sqrt(max(0, 1 - ((v - 0.72) / 0.28) ** 2)) * 0.98 + 0.02)
            nx, nz = -math.sin(a), math.cos(a)
            rows.append([B.add((x + nx * ww * u, y - 0.020 * (1 - abs(u)) + 0.05 * v * v, z + nz * ww * u), (min(1, max(0, x / 1.6)), v), (0.5 + 0.5 * u, 0)) for u in (-1, -0.45, 0, 0.45, 1)])
        B.grid(rows)

    def row(n, v0, v1, l0, l1, w, y, a0, a1, bend):
        for k in range(n):
            q = k / (n - 1)
            x, z = bone(v0 + (v1 - v0) * q)
            feather(x, z, a0 + (a1 - a0) * q ** 1.2, (l0 + (l1 - l0) * math.sin(q * math.pi * 0.6)) * rnd.uniform(0.96, 1.04), w, y - 0.004 * k, bend)
    down = -math.pi / 2
    row(13, 0.10, 1.0, 0.52, 1.10, 0.085, 0.060, down - 0.35, -0.30, 0.22)    # flight feathers
    row(12, 0.08, 0.97, 0.36, 0.62, 0.078, 0.020, down - 0.30, -0.38, 0.18)   # middle
    row(11, 0.06, 0.95, 0.22, 0.34, 0.070, -0.020, down - 0.25, -0.45, 0.15)  # coverts
    row(10, 0.05, 0.93, 0.12, 0.18, 0.060, -0.052, down - 0.2, -0.5, 0.1)
    # the arm the feathers hang from
    pts = [(bone(i / 18)[0], -0.03, bone(i / 18)[1]) for i in range(19)]
    rows = []
    for i, p in enumerate(pts):
        _, nn, bb = frame(pts[max(0, i - 1)], pts[min(18, i + 1)]); rad = 0.055 * (1 - 0.75 * i / 18)
        rows.append([B.add(tuple(p[c] + (nn[c] * math.cos(g) + bb[c] * math.sin(g)) * rad for c in range(3)), (min(1, p[0] / 1.6), 0.1), (0.5, 0)) for g in [2 * math.pi * q / 8 for q in range(8)]])
    B.grid(rows, close=True)
    return mesh(s, "Wing", B.v, B.f, B.a, B.b, (1.0, 0.72, 0.22))


def build():
    s = scene()
    rose(s); vines(s); thorn(s); petal(s); heart(s); wing(s)
    x = 0
    out = []
    for o in s.collection.objects:
        o.data.calc_loop_triangles()
        out.append((o.name, len(o.data.loop_triangles), tuple(round(d, 2) for d in o.dimensions)))
    print(out)
    return out


def export_game(folder):
    win = bpy.context.window
    old = win.scene
    s = bpy.data.scenes[SC]
    win.scene = s
    path = os.path.join(folder, "cupid_fx.glb")
    try:
        for o in s.collection.objects:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_active_scene=True, export_yup=True, export_apply=True,
                                  export_animations=False, export_texcoords=True, export_normals=True, export_meshopt_compression_enable=True)
    finally:
        win.scene = old
    print(path, os.path.getsize(path))
