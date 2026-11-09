"""Bakes the three flower props of reodesuxz's Low Poly Nature Pack (raw-assets/lowpoly/flower_*.glb) into
src/visual/flowerData.json: seven colour variants (the same three models in more colours), each as plain triangles with vertex
colours. The stem and leaves are kept nearly whole (decimating the whole flower collapses the thin stem first), the petals and
centre are reduced harder, to keep a meadow of them cheap. Run with Blender's Python:  python tools/make-flowers.py
Licence: see CREDITS.md (use in a game is allowed; redistributing the asset files is not)."""
import json, pathlib, bpy, bmesh

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "src/visual/flowerData.json"
KEEP = {"leaf": 0.6}  # the stem and leaves: ratio kept
HEAD_RATIO = 0.32  # petals and centre
SRGB = lambda c: [round(v ** (1 / 2.2), 3) for v in c]

# model -> variants: (name, share, {material name: replacement display colour}); a material not listed keeps its own colour.
VARIANTS = {
    "red": [
        ("red", 0.14, {}),
        ("pink", 0.12, {"red": [0.95, 0.45, 0.62]}),
        ("orange", 0.10, {"red": [0.98, 0.58, 0.14]}),
    ],
    "yellow": [
        ("yellow", 0.18, {}),
        ("white", 0.14, {"yellow": [0.97, 0.97, 0.93], "orange": [0.98, 0.8, 0.2]}),
    ],
    "purple": [
        ("purple", 0.18, {}),
        ("blue", 0.14, {"purple": [0.3, 0.45, 0.92], "pink": [0.62, 0.74, 0.98]}),
    ],
}


def base_colors(obj):
    out = {}
    for m in obj.data.materials:
        if m and m.use_nodes:
            n = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            out[m.name] = [float(v) for v in n.inputs["Base Color"].default_value[:3]] if n else [1, 1, 1]
    return out


def part_triangles(obj, material_index, ratio):
    """The triangles of one material of the object, decimated to `ratio`, in world space and glTF axes (Y up)."""
    copy = obj.copy()
    copy.data = obj.data.copy()
    bpy.context.collection.objects.link(copy)
    bm = bmesh.new()
    bm.from_mesh(copy.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != material_index], context="FACES")
    bm.to_mesh(copy.data)
    bm.free()
    if ratio < 0.999:
        mod = copy.modifiers.new("d", "DECIMATE")
        mod.ratio = ratio
    ev = copy.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = ev.to_mesh()
    mesh.calc_loop_triangles()
    mw = copy.matrix_world
    tris = []
    for t in mesh.loop_triangles:
        pts = []
        for v in t.vertices:
            p = mw @ mesh.vertices[v].co
            pts.append((round(p.x, 4), round(p.z, 4), round(-p.y, 4)))
        tris.append(pts[::-1])  # winding flips with the axis swap
    ev.to_mesh_clear()
    bpy.data.objects.remove(copy)
    return tris


result = {}
for model, variants in VARIANTS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ROOT / f"raw-assets/lowpoly/flower_{model}.glb"))
    obj = next(o for o in bpy.data.objects if o.type == "MESH")
    colors = base_colors(obj)
    names = [m.name for m in obj.data.materials]
    parts = {}
    for i, name in enumerate(names):
        parts[name] = part_triangles(obj, i, KEEP.get(name, HEAD_RATIO))
    for vname, share, swap in variants:
        pos, nor, col, idx = [], [], [], []
        for name, tris in parts.items():
            c = SRGB(swap.get(name, colors[name]))
            for tri in tris:
                a, b, d = tri
                u = [b[k] - a[k] for k in range(3)]
                v = [d[k] - a[k] for k in range(3)]
                n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
                ln = sum(x * x for x in n) ** 0.5 or 1
                n = [x / ln for x in n]
                if n[1] < 0:
                    n = [-x for x in n]  # lit from above on both faces
                for p in tri:
                    pos += list(p)
                    nor += [round(x, 3) for x in n]
                    col += c + [1]
                    idx.append(len(idx))
        result[vname] = {"share": share, "positions": pos, "normals": nor, "colors": col, "indices": idx}
        print(vname, len(idx) // 3, "triangles")
total = sum(v["share"] for v in result.values())
for v in result.values():
    v["share"] = round(v["share"] / total, 4)
OUT.write_text(json.dumps(result, separators=(",", ":")))
print("wrote", OUT, OUT.stat().st_size // 1024, "KB")
