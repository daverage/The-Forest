"""Bakes Gobkit's CC0 Hill001-003 and Cloud001-003 (raw-assets/gobkit/*.glb) into src/visual/propData.json:
flat-shaded triangles (positions and face normals), centred and scaled so the widest side is 1.
Run with Blender's Python:  python tools/make-props.py"""
import json, pathlib, bpy

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "src/visual/propData.json"
result = {}
for kind, names in {"hills": ["Hill001", "Hill002", "Hill003"], "clouds": ["Cloud001", "Cloud002", "Cloud003"]}.items():
    result[kind] = []
    for n in names:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(ROOT / f"raw-assets/gobkit/{n}.glb"))
        obj = next(o for o in bpy.data.objects if o.type == "MESH")
        mesh = obj.data
        mesh.calc_loop_triangles()
        mw = obj.matrix_world
        pts = [[(mw @ mesh.vertices[v].co) for v in t.vertices] for t in mesh.loop_triangles]
        flat = [(p.x, p.z, -p.y) for tri in pts for p in tri]  # Blender Z-up -> Y-up
        xs, ys, zs = zip(*flat)
        width = max(max(xs) - min(xs), max(zs) - min(zs))
        cx, cz = (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2
        base = 0 if kind == "hills" else (max(ys) + min(ys)) / 2
        positions, normals = [], []
        for i in range(0, len(flat), 3):
            tri = [((x - cx) / width, (y - base) / width, (z - cz) / width) for x, y, z in flat[i:i + 3]]
            a, b, c = tri
            u = [b[k] - a[k] for k in range(3)]
            v = [c[k] - a[k] for k in range(3)]
            nx, ny, nz = u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]
            ln = (nx * nx + ny * ny + nz * nz) ** 0.5 or 1
            for p in tri:
                positions += [round(p[0], 4), round(p[1], 4), round(p[2], 4)]
                normals += [round(nx / ln, 3), round(ny / ln, 3), round(nz / ln, 3)]
        result[kind].append({"positions": positions, "normals": normals, "height": round(max(ys) / width, 3) if kind == "hills" else 0})
        print(n, len(flat) // 3, "triangles")
OUT.write_text(json.dumps(result, separators=(",", ":")))
print("wrote", OUT)
