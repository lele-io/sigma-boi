# Horse clips for the Steel Ball Run races, authored on the rig the race horses share (Body > Neck > Head, Tail, Leg/Shin FL FR BL BR).
# Run inside Blender: exec(open(r"C:/games/racket-game/blender/sbr_anims.py").read()); sbr_anims(horse_glb, out_glb, blend)
# horse_glb = a local copy of a race horse (only its skeleton is used: the exported GLB holds bones + clips, no mesh, so no ripped model ships).
# Timing: gallop after Muybridge's plates (four beats hind hind fore fore, then all four feet off the ground and gathered under the belly), pushed
# further: deeper folds, more back, mane / tail lag. Angles are model-axis rotations in radians: x + = swings back (legs), nose down (body, neck);
# y = roll, z = yaw. src/sbr/mount.js retargets the clips onto whichever horse is loaded.
import bpy, math
from mathutils import Euler, Quaternion, Vector
PI2 = math.pi * 2
SBR_LEGS = ["FL", "FR", "BL", "BR"]

def sa_smooth(t): t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)
def sa_key(t, keys):   # smooth curve through (time, value)
    if t <= keys[0][0]: return keys[0][1]
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if t <= b: return x + (y - x) * sa_smooth((t - a) / (b - a))
    return keys[-1][1]
def sa_leg(p, down, duty, reach, push, fold, hind):   # one leg of a gait: planted and sweeping back, then folded and thrown forward
    q = (p - down) % 1.0
    if q < duty:
        k = q / duty; ang = -reach + (reach + push) * k; knee = 0.16 * math.sin(k * math.pi)
    else:
        k = (q - duty) / (1 - duty); e = sa_smooth(k ** 0.9); ang = push - (push + reach) * e - 0.22 * math.sin(k * math.pi) * (1 if not hind else 0.6)
        knee = fold * math.sin(min(1, k * 1.12) * math.pi) ** 0.8 if k < 0.9 else fold * math.sin(min(1, k * 1.12) * math.pi) ** 2 if k < 1 / 1.12 else 0
    return ang, (-0.85 if hind else 1) * knee

def sa_gait(beats, duty, amp, fold, pitch, bob, neck, tail, second=False):
    def f(p):
        P = {}
        for i, s in enumerate(SBR_LEGS):
            hind = s[0] == "B"; a, k = sa_leg(p, beats[i], duty, amp * (0.95 if hind else 1), amp * (0.95 if hind else 0.8), fold * (0.9 if hind else 1), hind); P["Leg" + s] = (a, 0, 0); P["Shin" + s] = (k, 0, 0)
        w = 2 if second else 1; hb = (beats[2] + 0.08); c = math.cos(PI2 * (p - hb)); P["Body"] = (-pitch * c, 0.02 * math.sin(PI2 * p), 0)
        P["@"] = (0, 0, bob * math.cos(PI2 * w * (p - (0.88 if w == 1 else 0.22)))); P["Neck"] = (neck * math.cos(PI2 * w * (p - 0.52)) + pitch * c * 0.6, 0, 0); P["Head"] = (-neck * 0.75 * math.cos(PI2 * w * (p - 0.64)), 0, 0)
        P["Tail"] = (tail + 0.2 * tail * math.sin(PI2 * w * (p - 0.3)) + 0.08 * math.sin(PI2 * 2 * p), 0, 0.12 * math.sin(PI2 * p)); return P
    return f

def sa_idle(p):
    s = math.sin(PI2 * p); P = {"Body": (0.012 * s, 0.015 * math.sin(PI2 * p + 1), 0), "@": (0, 0, 0.012 * math.sin(PI2 * 2 * p)), "Neck": (0.1 * math.sin(PI2 * p) + 0.12 * sa_key(p, [(0.5, 0), (0.6, 1), (0.66, 0.2), (0.74, 1), (0.86, 0)]), 0, 0.1 * math.sin(PI2 * p + 0.6)), "Head": (0.1 * math.sin(PI2 * p + 2), 0, 0), "Tail": (0.1, 0, 0.34 * math.sin(PI2 * 2 * p) * sa_key(p, [(0, 0.2), (0.3, 1), (0.6, 0.2), (1, 0.2)]))}
    k = sa_key(p, [(0.1, 0), (0.2, 1), (0.3, 0.2), (0.36, 0.8), (0.44, 0)]); P["LegFR"] = (-0.42 * k, 0, 0); P["ShinFR"] = (0.9 * k, 0, 0); return P   # pawing the ground: let's go
def sa_lean(s):
    def f(p): return {"Body": (0, 0.2 * s, 0), "Neck": (0.04, 0.06 * s, 0.26 * -s), "Head": (0, 0, 0.16 * -s), "Tail": (0, 0, -0.3 * -s), "@": (0, 0, -0.03)}
    return f
def sa_drift(p):   # haunches tucked, hooves chattering, neck arched into the turn
    P = {"Body": (-0.16 + 0.03 * math.sin(PI2 * 2 * p), 0, 0), "@": (0, 0, -0.14 + 0.025 * math.sin(PI2 * 4 * p)), "Neck": (-0.16 + 0.05 * math.sin(PI2 * 2 * p), 0, 0), "Head": (0.3, 0, 0), "Tail": (1.05 + 0.1 * math.sin(PI2 * 2 * p), 0, 0.3 * math.sin(PI2 * p))}
    for i, s in enumerate(SBR_LEGS):
        h = s[0] == "B"; q = math.sin(PI2 * (2 * p + i * 0.25)); P["Leg" + s] = ((-0.72 if h else -0.42) + 0.24 * q, (0.16 if s[1] == "L" else -0.16), 0); P["Shin" + s] = ((-0.62 if h else 0.35) + 0.2 * (q if not h else -abs(q)), 0, 0)
    return P
def sa_air(front, fk, hind, hk, body=0, neck=0, tail=1.1, head=0):
    P = {"Body": (body, 0, 0), "Neck": (neck, 0, 0), "Head": (head, 0, 0), "Tail": (tail, 0, 0)}
    for s in SBR_LEGS:
        h = s[0] == "B"; o = 0.1 if s[1] == "L" else -0.1; P["Leg" + s] = ((hind if h else front) + o, 0, 0); P["Shin" + s] = (hk if h else fk, 0, 0)
    return P
def sa_mix(a, b, k): return {n: tuple((a.get(n, (0, 0, 0))[i]) * (1 - k) + (b.get(n, (0, 0, 0))[i]) * k for i in range(3)) for n in set(a) | set(b)}
def sa_poses(keys):   # (time, pose) list -> clip
    def f(p):
        if p <= keys[0][0]: return keys[0][1]
        for (a, x), (b, y) in zip(keys, keys[1:]):
            if p <= b: return sa_mix(x, y, sa_smooth((p - a) / (b - a)))
        return keys[-1][1]
    return f
SA_STAND = {"Body": (0, 0, 0), "@": (0, 0, 0)}
SA_FLY = sa_air(-1.15, 1.35, 0.95, -0.35, -0.12, 0.18)          # over the fence: knees up, hind legs trailing
SA_STAR = sa_air(-1.35, 0.1, 1.25, 0.1, -0.1, -0.35, 1.6, -0.3)  # trick 1: everything stretched, head thrown back
SA_TUCK = sa_air(-0.9, 2.1, -0.75, -1.9, 0, 0.35, 0.7, 0.3)      # trick 2: a ball, rolling
SA_KICK = sa_air(-0.5, 1.6, 1.75, 0.05, 0.42, -0.3, 1.9, 0.2)    # trick 3: buck and kick out behind
def sa_trick(pose, spin):
    def f(p):
        k = sa_key(p, [(0, 0), (0.28, 1), (0.72, 1), (1, 0)]); P = sa_mix(SA_FLY, pose, k); b = P["Body"]; e = sa_smooth(min(1, p / 0.86)); P["Body"] = (b[0], b[1] + spin[1] * PI2 * e, b[2] + spin[2] * PI2 * e); return P
    return f
def sa_rear(p, hold=0.45, paw=3):
    k = sa_key(p, [(0, 0), (0.07, -0.16), (0.3, 1.06), (0.36, 0.96), (0.3 + hold, 1), (0.92, -0.08), (1, 0)]); P = {"Body": (-0.88 * k, 0, 0), "@": (0, 0.1 * max(0, k), 0.16 * max(0, k)), "Neck": (0.28 * k, 0, 0.12 * math.sin(PI2 * 2 * p) * max(0, k)), "Head": (0.34 * k + 0.14 * math.sin(PI2 * 4 * p) * max(0, k), 0, 0), "Tail": (-0.35 * k, 0, 0.3 * math.sin(PI2 * 2 * p))}
    for s in SBR_LEGS:
        if s[0] == "B": P["Leg" + s] = (0.78 * k, 0, 0); P["Shin" + s] = (0.1 * k, 0, 0)
        else: q = math.sin(PI2 * paw * p + (0 if s[1] == "L" else math.pi)); P["Leg" + s] = ((-0.75 + 0.42 * q) * max(0, k), 0, 0); P["Shin" + s] = ((1.25 - 0.5 * q) * max(0, k), 0, 0)
    return P
def sa_stumble(p):   # two whole turns on the spot, legs everywhere, then shake it off
    d = 1 - sa_smooth((p - 0.72) / 0.28); e = 1 - (1 - min(1, p / 0.86)) ** 2.2; P = {"Body": (0.14 * math.sin(PI2 * 3 * p) * d, 0.26 * math.sin(PI2 * 2 * p) * d, 2 * PI2 * e), "@": (0, 0, 0.42 * math.sin(min(1, p / 0.3) * math.pi) * (p < 0.3) - 0.16 * d * (p > 0.3)), "Neck": (0.35 * math.sin(PI2 * 4 * p) * d, 0, 0.4 * math.sin(PI2 * 3 * p) * d), "Head": (0.3 * math.sin(PI2 * 4 * p + 1) * d, 0, 0), "Tail": (0.9 * d, 0, 0.6 * math.sin(PI2 * 3 * p) * d)}
    for i, s in enumerate(SBR_LEGS): h = s[0] == "B"; q = math.sin(PI2 * 4 * p + i * 1.7); P["Leg" + s] = (0.7 * q * d, (0.3 if s[1] == "L" else -0.3) * d, 0); P["Shin" + s] = ((0.7 + 0.5 * q) * d * (-1 if h else 1), 0, 0)
    return P
def sa_land(p):
    k = sa_key(p, [(0, 0.3), (0.2, 1), (0.5, -0.28), (0.78, 0.08), (1, 0)]); P = {"Body": (0.1 * k, 0, 0), "@": (0, 0, -0.3 * k), "Neck": (0.4 * k, 0, 0), "Head": (0.25 * k, 0, 0), "Tail": (1.0 - 0.5 * k, 0, 0)}
    for s in SBR_LEGS: h = s[0] == "B"; P["Leg" + s] = (-0.62 * k if not h else -0.5 * k, 0, 0); P["Shin" + s] = (1.15 * k if not h else 0.95 * k, 0, 0)
    return P
def sa_dangle(p):
    P = {"Body": (0.12 * math.sin(PI2 * p), 0.1 * math.sin(PI2 * p + 1), 0), "Neck": (-0.3 + 0.15 * math.sin(PI2 * 2 * p), 0, 0), "Head": (-0.2, 0, 0), "Tail": (2.3 + 0.2 * math.sin(PI2 * 2 * p), 0, 0)}
    for i, s in enumerate(SBR_LEGS): h = s[0] == "B"; q = math.sin(PI2 * 2 * p + i * 1.57); P["Leg" + s] = (0.75 * q, 0, 0); P["Shin" + s] = ((0.6 + 0.5 * q) * (-1 if h else 1), 0, 0)
    return P
#         name: (frames at 30 fps, pose function, loops)
SBR_CLIPS = {
    "idle": (96, sa_idle, True), "trot": (22, sa_gait([0.0, 0.5, 0.5, 0.0], 0.42, 0.5, 1.05, 0.015, 0.055, 0.05, 0.45, True), True),
    "canter": (20, sa_gait([0.3, 0.55, 0.0, 0.3], 0.34, 0.66, 1.25, 0.075, 0.07, 0.12, 0.7), True), "gallop": (16, sa_gait([0.34, 0.5, 0.02, 0.17], 0.25, 0.96, 1.75, 0.115, 0.1, 0.2, 1.05), True),
    "boost_gallop": (16, (lambda g: (lambda p: {**g(p), "Neck": (g(p)["Neck"][0] + 0.3, 0, 0), "Head": (g(p)["Head"][0] - 0.22, 0, 0), "@": (0, 0, g(p)["@"][2] - 0.1)}))(sa_gait([0.34, 0.5, 0.02, 0.17], 0.22, 1.16, 2.0, 0.15, 0.12, 0.16, 1.45)), True),
    "lean_left": (2, sa_lean(-1), True), "lean_right": (2, sa_lean(1), True), "drift": (16, sa_drift, True),
    "jump_takeoff": (14, sa_poses([(0, sa_mix(SA_STAND, sa_land(0.2), 0.7)), (0.35, sa_air(-1.3, 1.9, 0.9, 0.0, -0.36, 0.05)), (1, SA_FLY)]), False),
    "air_trick_1": (22, sa_trick(SA_STAR, (0, 0, 0)), False), "air_trick_2": (22, sa_trick(SA_TUCK, (0, 1, 0)), False), "air_trick_3": (22, sa_trick(SA_KICK, (0, 0, 1)), False),
    "landing_squash": (13, sa_land, False), "stumble_spinout": (33, sa_stumble, False), "rear_up": (38, sa_rear, False), "celebrate": (66, lambda p: sa_rear(p, 0.5, 5), True), "respawn_drop": (20, sa_dangle, True),
}

def sbr_anims(horse, out, blend=None):
    sc = bpy.data.scenes.get("sbr_anim") or bpy.data.scenes.new("sbr_anim"); bpy.context.window.scene = sc; sc.render.fps = 30
    for o in list(sc.objects): bpy.data.objects.remove(o, do_unlink=True)
    for a in [a for a in bpy.data.actions if a.name in SBR_CLIPS]: bpy.data.actions.remove(a)
    bpy.ops.import_scene.gltf(filepath=horse); rig = next(o for o in sc.objects if o.type == "ARMATURE"); rig.name = "HorseRig"; rig.animation_data_create()
    for pb in rig.pose.bones: pb.rotation_mode = "QUATERNION"
    rest = {b.name: b.matrix_local.to_quaternion() for b in rig.data.bones}
    for name, (n, fn, loop) in SBR_CLIPS.items():
        act = bpy.data.actions.new(name); act.use_fake_user = True; rig.animation_data.action = act; last = {}
        for f in range(n + 1):
            P = fn((f / n) % 1.0 if loop and n > 2 else f / n)
            for pb in rig.pose.bones:
                r = P.get(pb.name, (0, 0, 0)); q = Quaternion((0, 0, 1), r[2]) @ Quaternion((0, 1, 0), r[1]) @ Quaternion((1, 0, 0), r[0]); R = rest[pb.name]; b = R.inverted() @ q @ R
                if pb.name in last and last[pb.name].dot(b) < 0: b.negate()
                last[pb.name] = b; pb.rotation_quaternion = b; pb.keyframe_insert("rotation_quaternion", frame=f)
                if pb.name == "Body": pb.location = R.inverted() @ Vector(P.get("@", (0, 0, 0))); pb.keyframe_insert("location", frame=f)
    rig.animation_data.action = None
    for pb in rig.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    if blend: bpy.data.libraries.write(blend, {rig, *(bpy.data.actions[n] for n in SBR_CLIPS)}, fake_user=True, compress=True)   # bones + clips only, never the horse
    for o in sc.objects: o.select_set(o is rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, use_active_scene=True, export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True, export_optimize_animation_size=True, export_def_bones=False, export_meshopt_compression_enable=True)
