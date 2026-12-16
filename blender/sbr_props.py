# Hero props for the Steel Ball Run races (original designs, low-poly, vertex colours, no textures). Run inside Blender:
#   exec(open(r"C:/games/racket-game/blender/sbr_props.py").read()); sbr_props(out_glb, blend)
# One object per prop, named like src/sbr/props.js asks for it; metres, front towards -Y (three.js +Z). Builds in its own scene "sbr_props".
import bpy, bmesh, math, random
from mathutils import Matrix, Vector, Euler

def sp_lin(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
class SP:   # collects coloured parts into one mesh
    def __init__(s): s.bm = bmesh.new(); s.col = s.bm.loops.layers.float_color.new("Color")
    def add(s, make, color, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), top=None, bevel=0.0, noise=0.0, seed=1):
        b = bmesh.new(); make(b)
        if bevel: bmesh.ops.bevel(b, geom=[e for e in b.edges if e.calc_face_angle(0) > 0.6], offset=bevel, segments=1, affect="EDGES")
        if noise:
            r = random.Random(seed)
            for v in b.verts: v.co += Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * noise
        zs = [v.co.z for v in b.verts]; z0, z1 = min(zs), max(zs); a, t = sp_lin(color), sp_lin(top or color); m = Matrix.LocRotScale(Vector(at), Euler(rot), Vector(scale)); vm = {}
        for v in b.verts: vm[v] = s.bm.verts.new(m @ v.co)
        for f in b.faces:
            try: n = s.bm.faces.new([vm[v] for v in f.verts])
            except ValueError: continue
            for l, o in zip(n.loops, f.loops):
                k = (o.vert.co.z - z0) / ((z1 - z0) or 1); l[s.col] = [a[i] + (t[i] - a[i]) * k for i in range(3)] + [1]
        b.free()
    def done(s, name, parent=None, at=(0, 0, 0)):
        bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces); me = bpy.data.meshes.new(name); s.bm.to_mesh(me); s.bm.free(); me.color_attributes.active_color_index = 0; me.materials.append(sp_mat())
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = at
        if parent: o.parent = parent
        return o
def sp_mat():
    m = bpy.data.materials.get("sbr_vc")
    if not m:
        m = bpy.data.materials.new("sbr_vc"); m.use_nodes = True; nt = m.node_tree; a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    return m
box = lambda x, y, z: (lambda b: (bmesh.ops.create_cube(b, size=1), bmesh.ops.scale(b, vec=(x, y, z), verts=b.verts)))
cyl = lambda r0, r1, h, n=10: (lambda b: bmesh.ops.create_cone(b, cap_ends=True, segments=n, radius1=r0, radius2=r1, depth=h))
ball = lambda r, u=12, v=8: (lambda b: bmesh.ops.create_uvsphere(b, u_segments=u, v_segments=v, radius=r))
def prism(pts, d):   # outline in x-z, depth along y
    def f(b):
        a = [b.verts.new((x, -d / 2, z)) for x, z in pts]; c = [b.verts.new((x, d / 2, z)) for x, z in pts]; b.faces.new(a); b.faces.new(c[::-1]); n = len(pts)
        for i in range(n): b.faces.new((a[i], c[i], c[(i + 1) % n], a[(i + 1) % n]))
    return f
def torus(R, r, n=24, m=8, arc=2 * math.pi):
    def f(b):
        full = arc > 6.28; N = n if full else n + 1; v = [[b.verts.new(((R + r * math.cos(j / m * 2 * math.pi)) * math.cos(i / n * arc), r * math.sin(j / m * 2 * math.pi), (R + r * math.cos(j / m * 2 * math.pi)) * math.sin(i / n * arc))) for j in range(m)] for i in range(N)]
        for i in range(n if full else n):
            for j in range(m): b.faces.new((v[i][j], v[(i + 1) % N][j], v[(i + 1) % N][(j + 1) % m], v[i][(j + 1) % m]))
    return f

def sp_arch(name, red, gold, crown):
    s = SP(); wood, dk = "#8a5a34", "#5e3a20"
    for e in (-1, 1):
        x = 10 * e
        s.add(box(1.9, 1.9, 1.1), "#b9a58a", (x, 0, 0.5), bevel=0.14, top="#d9c9ad")
        for dx in (-0.48, 0.48):
            for dy in (-0.48, 0.48): s.add(cyl(0.2, 0.17, 9.6, 8), wood, (x + dx, dy, 5.6), top="#b07a4a")
        for k in range(4):
            s.add(box(1.5, 0.16, 0.26), dk, (x, -0.6, 2 + k * 2)); s.add(box(1.5, 0.16, 0.26), dk, (x, 0.6, 2 + k * 2))
            s.add(box(0.14, 0.12, 2.2), red, (x, -0.62, 3 + k * 2), (0, 0.6 * (1 if k % 2 else -1), 0))
        s.add(cyl(0.75, 0.75, 0.28, 12), gold, (x, 0, 10.5)); s.add(cyl(0.55, 0.0, 1.7, 8), red, (x, 0, 11.5), top="#ffb08a"); s.add(ball(0.26, 8, 6), gold, (x, 0, 12.5))
        s.add(torus(0.62, 0.13, 14, 6), "#cfd6dd", (x, -0.72, 7.4)); s.add(ball(0.42, 10, 7), "#e8eef4", (x, -0.72, 7.4), top="#ffffff")
    s.add(box(19.4, 0.9, 0.42), wood, (0, 0, 8.25), bevel=0.06); s.add(box(19.4, 0.9, 0.42), wood, (0, 0, 10.75), bevel=0.06); s.add(box(18.6, 0.5, 2.2), dk, (0, 0, 9.5))
    n = 14   # the crest: a fan of rays (start) or a horseshoe with a star (goal)
    if crown == "sun":
        for i in range(n): a = math.pi * (i + 0.5) / n; s.add(prism([(-0.2, 0), (0.2, 0), (0, 1.9 if i % 2 else 1.3)], 0.3), gold if i % 2 else red, (math.cos(a) * 1.5, 0, 10.9 + math.sin(a) * 1.5), (0, math.pi / 2 - a, 0))
        s.add(cyl(1.6, 1.6, 0.5, 20), gold, (0, 0, 11), (math.pi / 2, 0, 0)); s.add(ball(1.05, 14, 10), "#dfe6ee", (0, 0, 11.1), top="#ffffff"); s.add(torus(1.12, 0.1, 20, 6), "#9aa6b4", (0, 0, 11.1), (0, 0, 0.5))
    else:
        s.add(torus(1.5, 0.34, 18, 6, math.pi * 1.5), gold, (0, 0, 12.3), (0, math.pi * 0.25 + math.pi, 0))
        pts = [(math.cos(math.pi / 2 + i * math.pi / 5) * (0.95 if i % 2 == 0 else 0.4), math.sin(math.pi / 2 + i * math.pi / 5) * (0.95 if i % 2 == 0 else 0.4)) for i in range(10)]; s.add(prism(pts, 0.5), red, (0, 0, 12.3))
    cols = [red, "#f6efdc", gold, "#f6efdc"]
    for i in range(24): x = -9.2 + i * 0.8; s.add(prism([(-0.38, 0), (0.38, 0), (0, -0.9 - 0.25 * (i % 2))], 0.08), cols[i % 4], (x, 0, 8.05))
    return s.done(name)

def sp_church():   # an old mission church: white walls, tile roof, bell tower, round window; ~26 m to the cross
    s = SP(); w, sh, tile, dk = "#efe6d2", "#d2c3a4", "#b8583a", "#4a3028"
    s.add(box(12, 22, 9), sh, (0, 6, 4.5), top=w); s.add(prism([(-6.8, 0), (6.8, 0), (0, 4.6)], 23), tile, (0, 6, 9), top="#d9805a")
    s.add(prism([(-6.6, 0), (6.6, 0), (6.6, 9.6), (4.6, 10.4), (3.4, 12.6), (1.6, 13.4), (0, 15.2), (-1.6, 13.4), (-3.4, 12.6), (-4.6, 10.4), (-6.6, 9.6)], 1.6), sh, (0, -5.4, 0), top="#fffaf0")
    s.add(cyl(1.5, 1.5, 0.5, 16), "#c9b48c", (0, -6.3, 10.2), (math.pi / 2, 0, 0)); s.add(cyl(1.15, 1.15, 0.6, 16), "#2f4a78", (0, -6.4, 10.2), (math.pi / 2, 0, 0))
    for i in range(4): s.add(box(0.16, 0.2, 2.3), "#e8d9b0", (0, -6.75, 10.2), (0, i * math.pi / 4, 0))
    door = [(-1.7, 0), (1.7, 0), (1.7, 3.2)] + [(math.cos(a) * 1.7, 3.2 + math.sin(a) * 1.7) for a in [math.pi * k / 8 for k in range(1, 8)]] + [(-1.7, 3.2)]
    s.add(prism([(x * 1.28, z * 1.08) for x, z in door], 0.5), "#c9b48c", (0, -6.3, 0)); s.add(prism(door, 0.7), dk, (0, -6.35, 0), top="#6b4434")
    for e in (-1, 1): s.add(cyl(0.36, 0.42, 6.4, 10), "#fffaf0", (e * 3.4, -6.6, 3.2)); s.add(box(1.1, 1.1, 0.4), "#c9b48c", (e * 3.4, -6.6, 6.5)); s.add(box(1.0, 0.4, 2.2), "#2f3c5c", (e * 4.6, -6.35, 5.2))
    for x, h in ((9, 17),):   # the bell tower
        s.add(box(5.4, 5.4, h), sh, (x, -3, h / 2), top=w); s.add(box(6.2, 6.2, 0.7), "#c9b48c", (x, -3, h))
        for dx in (-1, 1):
            for dy in (-1, 1): s.add(box(1.2, 1.2, 4.4), w, (x + dx * 2, -3 + dy * 2, h + 2.4))
        s.add(box(6, 6, 0.7), "#c9b48c", (x, -3, h + 4.8)); s.add(cyl(3.6, 0.5, 3, 8), tile, (x, -3, h + 6.6), top="#e08c62"); s.add(box(0.28, 0.28, 2.6), "#e8c25a", (x, -3, h + 9)); s.add(box(1.5, 0.28, 0.28), "#e8c25a", (x, -3, h + 9.4))
        s.add(cyl(1.25, 0.55, 1.5, 12), "#c9962e", (x, -3, h + 2.6), top="#ffe08a"); s.add(ball(0.28, 8, 6), dk, (x, -3, h + 1.8))
        for k in range(3): s.add(box(0.9, 0.4, 1.8), "#2f3c5c", (x, -5.6, 4 + k * 4.4))
    for k in range(4):
        for e in (-1, 1): s.add(box(0.5, 1.3, 2.6), "#2f3c5c", (e * 5.95, 0 + k * 4.6, 5.4)); s.add(box(1.2, 0.9, 7), sh, (e * 6.3, 2.3 + k * 4.6, 3.5), top=w)
    s.add(box(9, 3, 0.4), "#b5a88c", (0, -8, 0.2)); s.add(box(7, 2, 0.4), "#c9bda0", (0, -7.6, 0.6)); return s.done("Church")

def sp_windmill():   # the farm wind pump: lattice tower, turning fan, tail vane
    s = SP(); wd, st = "#7d5638", "#b9c2c8"
    for x in (-1, 1):
        for y in (-1, 1):
            s.add(cyl(0.16, 0.12, 14.4, 6), wd, (x * 1.45, y * 1.45, 7.1), (y * 0.13, -x * 0.13, 0), top="#a87a50")
    for k, (z, r) in enumerate(((2, 2.2), (5, 1.8), (8, 1.4), (11, 1.0))):
        for e in (-1, 1): s.add(box(r * 2, 0.12, 0.16), wd, (0, e * r, z)); s.add(box(0.12, r * 2, 0.16), wd, (e * r, 0, z))
        if k < 3:
            for e in (-1, 1): s.add(box(0.09, 0.09, 4.4), "#94683f", (0, e * (r - 0.2), z + 1.5), (0, 0.85 * e, 0)); s.add(box(0.09, 0.09, 4.4), "#94683f", (e * (r - 0.2), 0, z + 1.5), (0.85 * e, 0, 0))
    s.add(box(2.2, 2.2, 0.22), wd, (0, 0, 13.6)); s.add(box(0.5, 2.2, 0.5), "#8d979e", (0, 0.3, 14.4)); s.add(box(0.1, 2.4, 0.1), st, (0, 2.2, 14.5)); s.add(prism([(-0.9, -0.5), (0.9, -0.95), (0.9, 0.95), (-0.9, 0.5)], 0.08), "#c8332b", (0, 4, 14.5), (0, 0, math.pi / 2), top="#e8685a")
    s.add(cyl(1.7, 1.7, 1.1, 14), "#8a9aa4", (4, 0.5, 0.55), top="#c9d4da"); s.add(cyl(1.5, 1.5, 0.12, 14), "#5fb4e6", (4, 0.5, 1.08)); o = s.done("Windmill")
    r = SP()
    for i in range(14): a = i / 14 * 2 * math.pi; r.add(prism([(-0.16, 0.7), (0.16, 0.7), (0.44, 2.75), (-0.44, 2.75)], 0.05), st if i % 2 else "#e6ecef", (0, 0, 0), (0, a, 0.0))
    r.add(torus(1.7, 0.06, 20, 4), "#8d979e"); r.add(cyl(0.34, 0.2, 0.7, 10), "#c8332b", (0, -0.2, 0), (math.pi / 2, 0, 0)); r.done("WindmillRotor", o, (0, -1, 14.4)); return o

def sp_small():
    s = SP(); wd, dk = "#c98d4e", "#7d4f28"   # item crate: a supply box with iron corners and a horseshoe on each face
    s.add(box(1.7, 1.7, 1.7), wd, bevel=0.05, top="#e8b676")
    for a in (-0.82, 0.82):
        for b in (-0.82, 0.82): s.add(box(0.26, 0.26, 1.9), dk, (a, b, 0)); s.add(box(1.9, 0.26, 0.26), dk, (0, a, b)); s.add(box(0.26, 1.9, 0.26), dk, (a, 0, b))
    for a in (-0.86, 0.86):
        for b in (-0.86, 0.86):
            for c in (-0.86, 0.86): s.add(box(0.42, 0.42, 0.42), "#f0c040", (a, b, c), bevel=0.05, top="#ffe79a")
    for k in range(4): s.add(torus(0.42, 0.11, 12, 6, math.pi * 1.5), "#fff3da", (0.89 * math.sin(k * math.pi / 2), -0.89 * math.cos(k * math.pi / 2), 0), (0, math.pi * 1.25, 0) if k % 2 == 0 else (0, math.pi * 1.25, 0), scale=(1, 1, 1)) if k % 2 == 0 else s.add(torus(0.42, 0.11, 12, 6, math.pi * 1.5), "#fff3da", (0.89 * (1 if k == 1 else -1), 0, 0), Matrix.Rotation(math.pi / 2, 3, "Z").to_4x4().to_euler(), scale=(1, 1, 1))
    s.done("Crate")
    s = SP(); s.add(cyl(0.62, 0.62, 0.16, 18), "#e09a1c", (0, 0, 0), (math.pi / 2, 0, 0), bevel=0.03); s.add(cyl(0.5, 0.5, 0.2, 18), "#ffd23d", (0, 0, 0), (math.pi / 2, 0, 0)); s.add(torus(0.26, 0.07, 12, 5, math.pi * 1.5), "#fff3b0", (0, -0.1, 0), (0, math.pi * 1.25, 0)); s.add(torus(0.26, 0.07, 12, 5, math.pi * 1.5), "#fff3b0", (0, 0.1, 0), (0, math.pi * 1.25, 0)); s.done("Coin")
    s = SP(); s.add(ball(0.55, 18, 12), "#7d8a9a", top="#e6eef6")   # the Steel Ball: polished, with the golden spiral grooves
    for k in range(3): s.add(torus(0.55, 0.045, 22, 5), "#e8b93c", (0, 0, 0), (0.5 + k * 1.05, k * 0.7, k))
    s.add(cyl(0.2, 0.2, 1.16, 12), "#ffd966", (0, 0, 0)); s.done("SteelBall")
    s = SP(); s.add(cyl(0.05, 0.3, 1.5, 9), "#ff7a1e", (0, 0, 0.0), top="#ffa64a"); s.add(ball(0.3, 9, 6), "#ff9430", (0, 0, 0.75), scale=(1, 1, 0.55))
    for k in range(5): a = k * 1.2566; s.add(cyl(0.09, 0.02, 0.8, 5), "#2f9a44", (math.cos(a) * 0.14, math.sin(a) * 0.14, 1.2), (math.sin(a) * -0.35, math.cos(a) * 0.35, 0), top="#8fe066")
    for z in (-0.3, 0.05, 0.4): s.add(torus(0.17 + (z + 0.3) * 0.14, 0.02, 12, 4), "#d95f10", (0, 0, z), (math.pi / 2, 0, 0))
    s.done("Carrot")
    s = SP()   # caltrops: three iron jacks
    for x, y, r, z in ((-0.5, 0.1, 0.3, 0.0), (0.45, 0.4, 1.4, 0.1), (0.12, -0.5, 2.3, 0.0)):
        for d in ((0, 0, 1), (0.94, 0, -0.33), (-0.47, 0.81, -0.33), (-0.47, -0.81, -0.33)):
            q = Vector(d).rotation_difference(Vector((0, 0, 1))).inverted(); e = (Matrix.Rotation(r, 3, "Z").to_quaternion() @ Vector((0, 0, 1)).rotation_difference(Vector(d))).to_euler(); v = Matrix.Rotation(r, 3, "Z") @ Vector(d)
            s.add(cyl(0.11, 0.0, 0.62, 6), "#3c3a48", Vector((x, y, 0.28 + z)) + v * 0.3, e, top="#e8ecf4")
        s.add(ball(0.13, 6, 5), "#3c3a48", (x, y, 0.28 + z))
    s.done("Caltrops")
    s = SP()   # podium: three steps
    for x, h, c in ((0, 2.4, "#ffd23d"), (-4.4, 1.6, "#d5dce4"), (4.4, 1.1, "#d98a4a")): s.add(box(4.2, 5, h), "#f4ead2", (x, 0, h / 2), bevel=0.08, top="#fffaf0"); s.add(box(4.3, 5.1, 0.3), c, (x, 0, h - 0.1)); s.add(cyl(0.62, 0.62, 0.14, 18), c, (x, -2.55, h * 0.5), (math.pi / 2, 0, 0))
    s.add(box(16, 8, 0.3), "#8a5a34", (0, 0, 0)); s.done("Podium")
    s = SP(); s.add(box(4.9, 0.2, 0.24), "#9b6b40", (0, 0, 1.4)); s.add(box(4.9, 0.16, 0.18), "#9b6b40", (0, 0, 0.75))   # bridge railing bay
    for x in (-2.4, 0, 2.4): s.add(box(0.26, 0.3, 2.1), "#7a5232", (x, 0, 0.6), bevel=0.03, top="#a87a50")
    for e in (-1, 1): s.add(box(0.12, 0.12, 2.6), "#8a5f3c", (e * 1.2, 0, 0.75), (0, e * 1.1, 0))
    s.done("BridgeRail")

def sp_mesa():   # a layered sandstone butte: wide scree foot, sheer banded walls, flat cap
    s = SP(); r = random.Random(4); n = 16; rings = [(-6, 1.25), (10, 0.86), (17, 0.7), (18, 0.74), (34, 0.66), (35, 0.71), (52, 0.62), (53, 0.67), (60, 0.64), (61, 0.5)]; cols = ["#c8714a", "#d98a5a", "#a8482e", "#b9543a", "#d27a4e", "#a8482e", "#cf7048", "#9c4029", "#e0965e", "#eeb27a"]; bm = s.bm; jag = [1 + r.uniform(-0.17, 0.17) for _ in range(n)]; V = []
    for z, k in rings: V.append([bm.verts.new((math.cos(i / n * 2 * math.pi) * 38 * k * jag[i] * r.uniform(0.96, 1.04), math.sin(i / n * 2 * math.pi) * 27 * k * jag[i] * r.uniform(0.96, 1.04), z + r.uniform(-0.8, 0.8) * (z > 0))) for i in range(n)])
    for j in range(len(rings) - 1):
        for i in range(n):
            f = bm.faces.new((V[j][i], V[j][(i + 1) % n], V[j + 1][(i + 1) % n], V[j + 1][i])); c = sp_lin(cols[j]); d = r.uniform(0.9, 1.08)
            for l in f.loops: l[s.col] = [min(1, v * d) for v in c] + [1]
    f = bm.faces.new(V[-1])
    for l in f.loops: l[s.col] = sp_lin("#f2bd86") + [1]
    return s.done("Mesa")

def sbr_props(out, blend=None):
    sc = bpy.data.scenes.get("sbr_props") or bpy.data.scenes.new("sbr_props"); bpy.context.window.scene = sc
    for o in list(sc.objects): m = o.data; bpy.data.objects.remove(o, do_unlink=True); m and m.users == 0 and bpy.data.meshes.remove(m)
    for n in ("ArchStart", "ArchGoal", "Church", "Windmill", "WindmillRotor", "Crate", "Coin", "SteelBall", "Carrot", "Caltrops", "Podium", "BridgeRail", "Mesa"):
        q = bpy.data.objects.get(n)
        if q: q.name = n + "_old"
    sp_arch("ArchStart", "#c8332b", "#f0b93a", "sun"); sp_arch("ArchGoal", "#2b5fb8", "#f0b93a", "shoe"); sp_church(); sp_windmill(); sp_small(); sp_mesa(); bpy.context.view_layer.update()
    print({o.name: len(o.data.polygons) for o in sc.objects})
    if blend: bpy.data.libraries.write(blend, {sc}, fake_user=True, compress=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_active_scene=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="EXPORT", export_texcoords=False, export_animations=False, export_yup=True, export_meshopt_compression_enable=True)
