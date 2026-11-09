"""Bakes the three flower props of reodesuxz's Low Poly Nature Pack (raw-assets/lowpoly/flower_*.glb) into
src/visual/flowerData.json: positions, normals, vertex colours and indices, decimated to keep a meadow of them cheap.
Run with Blender's Python:  python tools/make-flowers.py   (see CREDITS.md for the licence)."""
import json, pathlib, bpy

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "src/visual/flowerData.json"
RATIO = 0.45
result = {}
for name in ["red", "yellow", "purple"]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ROOT / f"raw-assets/lowpoly/flower_{name}.glb"))
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    # Keep per-face material colour as vertex colour before joining.
    for o in meshes:
        o.data.materials  # noqa
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    mod = obj.modifiers.new("d", "DECIMATE")
    mod.ratio = RATIO
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mesh = obj.data
    mesh.calc_loop_triangles()
    mats = [m.diffuse_color[:3] if m else (1, 1, 1) for m in mesh.materials]
    # Base colour of the principled node is more reliable than diffuse_color for glTF imports.
    for i, m in enumerate(mesh.materials):
        if m and m.use_nodes:
            n = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if n:
                mats[i] = tuple(n.inputs["Base Color"].default_value[:3])
    # Bake into world space (Blender Z up -> glTF Y up), unwelded per triangle so each face keeps one colour.
    mw = obj.matrix_world
    pos, nor, col, idx = [], [], [], []
    for tri in mesh.loop_triangles:
        c = mats[tri.material_index] if tri.material_index < len(mats) else (1, 1, 1)
        c = [v ** (1 / 2.2) for v in c]  # linear -> display colour: the game's materials are not colour-managed
        for v in tri.vertices:
            p = mw @ mesh.vertices[v].co
            n = (mw.to_3x3() @ mesh.vertices[v].normal).normalized()
            pos += [round(p.x, 4), round(p.z, 4), round(-p.y, 4)]
            nor += [round(n.x, 3), round(n.z, 3), round(-n.y, 3)]
            col += [round(c[0], 3), round(c[1], 3), round(c[2], 3), 1]
            idx.append(len(idx))
    # Winding flips with the axis swap's handedness.
    for i in range(0, len(idx), 3):
        idx[i + 1], idx[i + 2] = idx[i + 2], idx[i + 1]
    result[name] = {"positions": pos, "normals": nor, "colors": col, "indices": idx}
    print(name, len(idx) // 3, "triangles; colours", sorted(set(tuple(col[i:i+3]) for i in range(0, len(col), 4)))[:4])
OUT.write_text(json.dumps(result, separators=(",", ":")))
print("wrote", OUT, OUT.stat().st_size // 1024, "KB")
