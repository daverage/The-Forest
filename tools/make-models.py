#!/usr/bin/env python3
"""
Step 2 of preparing the premade models (see CREDITS.md for sources and licences). Uses Blender's Python module, so that
the skeleton, the skin weights and the animations come out clean: Blender reads the model, we drop everything the game does
not use, and it writes a plain glTF binary with ordinary (unquantised) data that the game's lean loader can read.

The game draws every guide with its own glowing material, so materials, textures and vertex colours are removed, the
pieces are joined into one mesh (one draw call), and only two animations are kept, renamed Walk and Idle.

    python3 -m venv /tmp/bp && /tmp/bp/bin/pip install bpy         (a large download)
    /tmp/bp/bin/python tools/make-models.py
"""
import sys
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parent.parent
STAGE = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/stage")
OUT = ROOT / "public/models"
OUT.mkdir(parents=True, exist_ok=True)

# source, output name, {the end of the clip's name: the name the game uses}, meshes to drop (names start with)
MODELS = [
    # The fox: the Khronos sample model (model CC0, rigging CC-BY 4.0). Its clips are Walk and Survey (used as the idle).
    (ROOT / "raw-assets/models/KFox.glb", "fox", {"Walk": "Walk", "Survey": "Idle"}, []),
    (ROOT / "raw-assets/models/Rabbit.glb", "rabbit", {"|Running": "Walk", "|Sitting.000": "Idle"}, ["Fur"]),
    # The deer: CDmir's "Old Deer Male" (OpenGameArt, CC0); its Run clip is the walk, Idle.000 the idle.
    (ROOT / "raw-assets/models/Deer.blend", "deer", {"Walk": "Walk", "Idle.000": "Idle"}, ["Plane"]),
    # The Quaternius deer and fox were tried (QDeer.glb, QFox.glb, after tools/decode-meshopt.mjs): their quantised, meshopt-compressed
    # skinning came out stretched in Babylon and in Blender, so they are not used until a clean copy of the files is available.
]


def make_deer_walk():
    """The deer's own clips are a gallop and idles, nothing at walking pace, so build a four-beat walk by keyframing its IK foot
    controllers (left hind, left fore, right hind, right fore, a quarter of a cycle apart). Forward is -Y in this rig."""
    import math
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    feet = {"IK-Backleg_L": 0.0, "IK-Fronleg_L": 0.25, "IK-Backleg_R": 0.5, "IK-Frontleg_R": 0.75}
    stride, lift, frames, stance = 3.0, 0.9, 36, 0.6
    act = bpy.data.actions.new("Walk")
    if arm.animation_data is None:
        arm.animation_data_create()
    arm.animation_data.action = act
    rest = {n: arm.pose.bones[n].matrix.copy() for n in feet}
    for frame in range(frames + 1):
        bpy.context.scene.frame_set(frame)
        for name, offset in feet.items():
            ph = ((frame / frames) + offset) % 1.0
            if ph < stance:
                along = 0.5 - ph / stance  # the foot slides back under the body (the body moves forward)
                up = 0.0
            else:
                t = (ph - stance) / (1 - stance)
                along = -0.5 + t
                up = lift * math.sin(math.pi * t)
            m = rest[name].copy()
            m.translation = m.translation + __import__("mathutils").Vector((0, -stride * along, up))
            pb = arm.pose.bones[name]
            pb.matrix = m
            bpy.context.view_layer.update()
            pb.keyframe_insert("location", frame=frame)
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.animation_data.action = None
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 0, frames


def pick_actions(keep):
    """Keep one action per wanted name (the plain-named one if there are two), rename it, delete the rest."""
    chosen = {}
    for act in list(bpy.data.actions):
        for tail, new in keep.items():
            hit = act.name == tail or (tail.startswith("|") and act.name.endswith(tail))
            if hit and (new not in chosen or "|" not in act.name):
                chosen[new] = act
    for act in list(bpy.data.actions):
        if act not in chosen.values():
            bpy.data.actions.remove(act)
    for new, act in chosen.items():
        act.name = new
    return chosen


for src, name, keep, drop in MODELS:
    if src.suffix == ".blend":
        bpy.ops.wm.open_mainfile(filepath=str(src))
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(src))
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and any(obj.name.startswith(d) for d in drop):
            bpy.data.objects.remove(obj, do_unlink=True)
    if name == "deer":
        make_deer_walk()
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in meshes:
        o.data.materials.clear()
        for attr in list(o.data.color_attributes):
            o.data.color_attributes.remove(attr)
        # The game does not use texture coordinates either.
        for uv in list(o.data.uv_layers):
            o.data.uv_layers.remove(uv)
    for o in bpy.data.objects:
        o.select_set(False)
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    chosen = pick_actions(keep)
    # Make sure the kept actions are exported: give each its own NLA track on the armature.
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    if arm.animation_data is None:
        arm.animation_data_create()
    for tr in list(arm.animation_data.nla_tracks):
        arm.animation_data.nla_tracks.remove(tr)
    for new, act in chosen.items():
        track = arm.animation_data.nla_tracks.new()
        track.name = new
        track.strips.new(new, int(act.frame_range[0]), act)
    arm.animation_data.action = None
    dest = OUT / f"{name}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(dest),
        export_format="GLB",
        export_materials="NONE",
        export_image_format="NONE",
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_apply=False,
        export_yup=True,
    )
    print(f"{name}: {dest.stat().st_size // 1024} KB, animations: {sorted(chosen)}")
