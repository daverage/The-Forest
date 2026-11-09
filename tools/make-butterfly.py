"""Bakes the owner's Butterfly.fbx (raw-assets/models/Butterfly.fbx) into src/visual/butterflyData.json: the wings-spread rest pose
as plain triangles, lying flat in the XZ plane, forward +z, scaled so the half-span is 0.5. The game flaps the wing tips in a
vertex shader (FlapPlugin), so the rig and its 9-frame clip are not needed. Run with Blender's Python."""
import bpy, json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(ROOT / "raw-assets/models/Butterfly.fbx"))
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
me = next(o for o in bpy.data.objects if o.type == "MESH")
arm.data.pose_position = "REST"
bpy.context.view_layer.update()
ev = me.evaluated_get(bpy.context.evaluated_depsgraph_get())
mesh = ev.to_mesh()
mesh.calc_loop_triangles()
pts = [ev.matrix_world @ v.co for v in mesh.vertices]
half = max(abs(p.x) for p in pts)
k = 0.5 / half
FORWARD = 1  # +1: the head is towards +z in the file's rest pose, -1: the other way (checked by eye)
positions = []
for p in pts:
    positions += [round(p.x * k, 4), round(p.y * k, 4), round(p.z * k * FORWARD, 4)]
indices = [i for t in mesh.loop_triangles for i in t.vertices]
(ROOT / "src/visual/butterflyData.json").write_text(json.dumps({"positions": positions, "indices": indices}, separators=(",", ":")))
print("vertices", len(pts), "triangles", len(indices) // 3, "z range", min(p.z for p in pts) * k, max(p.z for p in pts) * k)
