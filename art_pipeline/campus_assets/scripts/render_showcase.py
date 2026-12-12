"""Build the reusable library, export one GLB and render the six campus views."""

import argparse
import json
import struct
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))

from build_furniture import build_furniture
from build_vegetation import build_vegetation
from campus_common import (ATLAS, CardMesh, PALETTE, PILOT, area_light, create_collection,
                           gltf_vector, paper_atlas, rect, ring, shader)


VIEWS = ("01-trees", "02-plants", "03-furniture", "04-asset-overview", "05-campus-showcase", "06-driver-height")


def text(collection, phrase, material, position, size, matrix=None):
    font = bpy.data.curves.new(phrase, "FONT")
    font.body = phrase
    font.align_x = "CENTER"
    font.align_y = "CENTER"
    font.size = size
    font.extrude = .002
    font.resolution_u = 5
    font.materials.append(material)
    obj = bpy.data.objects.new(phrase, font)
    collection.objects.link(obj)
    if matrix is not None:
        obj.matrix_world = matrix
    else:
        obj.location = position
    return obj


def place(masters, parent, name, x, y, z, yaw=0, scale=1):
    obj = bpy.data.objects.new(name, masters[name].data)
    parent.objects.link(obj)
    obj.location = (x, y, z)
    obj.rotation_euler.z = yaw
    obj.scale = (scale, scale, scale) if isinstance(scale, (float, int)) else scale
    return obj


def collect_bounds(objects):
    return [obj.matrix_world @ Vector(corner) for obj in objects if obj.type == "MESH" for corner in obj.bound_box]


def set_active(scene):
    bpy.context.window.scene = scene
    bpy.context.view_layer.update()


def gallery(scene, groups, master, assets, paper, ink, direction, aspect, original=False, row_gap=.42):
    """Space objects using their measured footprints and add readable display plaques."""
    props = create_collection("Gallery labels and card bases", scene.collection)
    plates = CardMesh("Paper catalogue bases")
    display = {asset.name: asset.display for asset in assets}
    turns = {"CampusBicycle": -1.08, "CampusStreetLamp": -.39}
    bounds = {}
    for name, obj in master.items():
        rotation = Matrix.Rotation(turns.get(name, 0), 3, "Z")
        corners = [rotation @ Vector(corner) for corner in obj.bound_box]
        bounds[name] = (max(v[0] for v in corners) - min(v[0] for v in corners),
                        max(v[1] for v in corners) - min(v[1] for v in corners))
    cursor = 0
    drawn = []
    for row in reversed(groups):
        depths = [max(bounds[name][1] + .52, 1.17) for name in row]
        widths = [max(bounds[name][0] + .57, len(display[name]) * .118 + .26, 1.49) for name in row]
        row_depth = max(depths)
        cursor += row_depth / 2
        x = -(sum(widths) + .49 * (len(row) - 1)) / 2
        for index, (name, width, depth) in enumerate(zip(row, widths, depths)):
            center = x + width / 2
            x += width + .49
            plates.block(center, cursor, 0, width, depth + .33, .059, "kraft", .12, "kraft")
            plates.block(center, cursor, .059, width - .062, depth + .267, .070,
                         "ivory" if index % 2 else "pavement", .102, "edge")
            y = cursor + .12
            yaw = turns.get(name, 0)
            if original:
                obj = master[name]
                obj.location = (center, y, .130)
                obj.rotation_euler.z = yaw
            else:
                obj = place(master, props, name, center, y, .130, yaw)
            drawn.append(obj)
            font_size = .26 if aspect > 1.95 else .205
            text(props, display[name], ink, (center, cursor - depth / 2 + .075, .139), font_size)
        cursor += row_depth / 2 + row_gap
    drawn.append(plates.object(props, paper))
    set_active(scene)
    points = collect_bounds(drawn)
    lights(scene, props, points)
    fitted_camera(scene, props, points, direction, aspect)


def lights(scene, collection, points):
    low = Vector(tuple(min(point[i] for point in points) for i in range(3)))
    high = Vector(tuple(max(point[i] for point in points) for i in range(3)))
    center = (low + high) / 2
    span = max((high - low).x, (high - low).y, 4)
    background, _ = shader("c6c9c0", "Sage grey studio surface")
    underlay = CardMesh("Neutral floor")
    underlay.face(ring(rect(center.x, center.y, 400, 400), -.024), "stone")
    ground = underlay.object(collection, background)
    ground.hide_select = True
    world = bpy.data.worlds.new("Paper campus open sky")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    sky = world.node_tree.nodes.get("Background")
    sky.inputs["Color"].default_value = (.55, .63, .73, 1)
    sky.inputs["Strength"].default_value = .31
    # Keep the daylight backdrop light while preserving legible contact shadows.
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    camera_sky = nodes.new("ShaderNodeBackground")
    camera_sky.inputs["Color"].default_value = (.52, .59, .66, 1)
    camera_sky.inputs["Strength"].default_value = .86
    sky_mix = nodes.new("ShaderNodeMixShader")
    light_path = nodes.new("ShaderNodeLightPath")
    links.new(light_path.outputs["Is Camera Ray"], sky_mix.inputs[0])
    links.new(sky.outputs["Background"], sky_mix.inputs[1])
    links.new(camera_sky.outputs["Background"], sky_mix.inputs[2])
    links.new(sky_mix.outputs[0], nodes.get("World Output").inputs["Surface"])
    for name, position, tint, watts, diameter in (
        ("Soft daylight key", (-.66, -.80, .96), (1, .91, .79), 28, .45),
        ("Sky reflected fill", (.72, -.46, .71), (.83, .94, 1), 9, .52),
        ("Paper edge rim", (.13, .61, .80), (1, .97, .87), 15, .44),
    ):
        area_light(collection, name, center + Vector(position) * span, center,
                   tint, watts * span ** 2, diameter * span)


def camera(scene, collection, name):
    data = bpy.data.cameras.new(name)
    data.clip_end = 500
    camera_object = bpy.data.objects.new(name, data)
    collection.objects.link(camera_object)
    scene.camera = camera_object
    return camera_object


def fitted_camera(scene, collection, points, direction, aspect):
    cam = camera(scene, collection, "Catalogue camera")
    rotation = (-Vector(direction)).to_track_quat("-Z", "Y")
    inverse = rotation.inverted()
    projected = [inverse @ point for point in points]
    low = Vector(tuple(min(point[i] for point in projected) for i in range(3)))
    high = Vector(tuple(max(point[i] for point in projected) for i in range(3)))
    center = (low + high) / 2
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max((high.x - low.x) / .90, (high.y - low.y) * aspect / .86)
    cam.location = rotation @ (center + Vector((0, 0, 115)))
    cam.rotation_euler = rotation.to_euler()
    return cam


def place_panel_text(board, slot, collection, words, size, ink):
    right = Vector((1, 0, 0))
    normal = Vector(slot["normal"])
    rise = normal.cross(right)
    offset = Vector(slot["center"]) + normal * .003
    matrix = Matrix((right, rise, normal)).transposed().to_4x4()
    matrix.translation = offset
    return text(collection, words, ink, None, size, board.matrix_world @ matrix)


def paint_map(board, slot, collection, paper):
    # These graphic cards belong to the showcase. The exported sign face stays editable.
    image = CardMesh("Illustrated campus map")
    for x, y, w, h, color in (
        (-.32, .13, .22, .20, "grass"), (.01, .142, .33, .17, "sage"),
        (.38, .079, .189, .262, "grass"), (-.29, -.113, .21, .143, "sage"),
        (.092, -.13, .47, .105, "pavement"), (-.012, -.042, .104, .098, "clay"),
        (.147, .148, .111, .066, "wood"), (.374, .118, .081, .129, "teal"),
    ):
        image.face(ring(rect(x, y, w, h, .018), .004), color)
    normal = Vector(slot["normal"])
    right = Vector((1, 0, 0))
    transform = Matrix((right, normal.cross(right), normal)).transposed().to_4x4()
    transform.translation = Vector(slot["center"])
    image.object(collection, paper).matrix_world = board.matrix_world @ transform


def courtyard(scene, master, assets, paper, ink):
    terrain = create_collection("Layered paper landscape", scene.collection)
    props = create_collection("Instances of the campus asset kit", scene.collection)
    stage = create_collection("Studio and cameras", scene.collection)
    graphics = create_collection("Editable example sign artwork", scene.collection)
    with bpy.data.libraries.load(str(PILOT / "teaching_building.blend"), link=False) as (source, target):
        if "TeachingBuilding" not in source.collections:
            raise RuntimeError("The pilot BLEND is missing TeachingBuilding")
        target.collections = ["TeachingBuilding"]
    teaching = target.collections[0]
    scene.collection.children.link(teaching)
    base_z = .37
    for obj in teaching.objects:
        obj.location.z += base_z

    ground = CardMesh("Four card layers, plaza and street")
    for z, w, d, h, surface, edge in (
        (0, 49.0, 46.6, .128, "kraft", "kraft"), (.128, 48.73, 46.41, .071, "edge", "edge"),
        (.199, 48.55, 46.26, .091, "clay", "clay"), (.290, 48.42, 46.12, .08, "ivory", "kraft"),
    ):
        ground.block(0, -13.41, z, w, d, h, surface, .82, edge)
    ground.block(0, -33.95, base_z, 47.7, 4.54, .063, "asphalt", .23, "stone")
    ground.block(0, -31.59, base_z + .013, 47.55, .193, .072, "edge", .05, "clay")
    for i in range(-10, 11):
        ground.box(i * 2.21, -33.923, base_z + .063, 1.0, .091, .009, "ivory")
    for i in range(-3, 4):
        ground.box(i * .562, -33.14, base_z + .064, .29, 1.28, .009, "edge")
    ground.block(14.38, -26.99, base_z + .006, 14.61, 8.92, .059, "pavement", .21, "stone")
    for x in (7.30, 21.42):
        ground.box(x, -26.97, base_z + .068, .091, 8.55, .009, "clay_light")
    for x in (-13.15, 13.15):
        place(master, terrain, "CampusLawnPanel", x, -14.81, base_z, scale=(4.15, 2.32, 1))
    place(master, terrain, "CampusLawnPanel", -12.66, -26.82, base_z, scale=(4.30, 2.96, 1))
    for y in (-31, -28, -25, -22, -19, -16, -13):
        for x in (-2, 0, 2):
            place(master, terrain, "CampusPathSegment", x, y, base_z, pi / 2)
    ground.block(0, -11.30, base_z, 6.0, .44, .085, "pavement", .03, "kraft")
    for side in (-1, 1):
        for x in (4.5, 7.5, 10.5, 13.5, 16.5, 19.5, 22.5):
            for y in (-19.50, -21.50):
                place(master, terrain, "CampusPathSegment", side * x, y, base_z)
    ground.object(terrain, paper)

    grass = base_z + .105
    pavers = base_z + .086
    for name, x, y, scale, yaw in (
        ("BlossomTree", -12.2, -13.55, 1.21, -.44),
        ("BroadleafTree", -18.75, -15.16, 1.12, .31),
        ("RoundCourtyardTree", -13.8, -26.3, 1.18, -.40),
        ("GinkgoTree", -17.0, -28.1, .93, -.54),
        ("ColumnarStreetTree", -11.10, -28.35, .87, .28),
        ("GinkgoTree", 12.8, -13.62, 1.22, -.32),
        ("BroadleafTree", 19.7, -15.60, 1.03, .89),
        ("ColumnarStreetTree", 22.35, -24.1, .98, .5),
    ):
        z = grass if x < 20.5 else base_z
        place(master, props, name, x, y, z, yaw, scale)

    info = {asset.name: asset for asset in assets}
    for n, (x, y, yaw) in enumerate(((-5.44, -14.34, 0), (5.48, -15.45, .14), (-9.20, -25.89, -.21),
                                     (8.03, -28.59, pi / 2))):
        soil = grass if n < 3 else base_z + .070
        planter = place(master, props, "TerracedPlanter", x, y, soil, yaw, 1.17)
        set_active(scene)
        slots = info["TerracedPlanter"].planting_areas
        for k, slot in enumerate(slots):
            cx, cy, cz = planter.matrix_world @ Vector(slot["center"])
            style = ("CreamGoldFlowers", "RoseLilacFlowers", "CampusMixedFlowers")[(n + k) % 3]
            place(master, props, style, cx, cy, cz, yaw + k, .72 if k < 2 else .90)
            if k == 2:
                place(master, props, "FloweringShrub", cx + .68 * cos(yaw), cy + .68 * sin(yaw), cz, yaw, .64)
    for n, (x, y, angle) in enumerate(((-8.1, -17.65, 0), (7.96, -17.74, 0),
                                      (-17.63, -23.82, .10), (7.35, -22.79, pi / 2))):
        level = grass if n < 3 else base_z + .068
        place(master, props, "RectangularPlanter", x, y, level, angle)
        for j in (-1, 0, 1):
            variety = ("CreamGoldFlowers", "RoseLilacFlowers", "CampusMixedFlowers")[(j + n) % 3]
            place(master, props, variety, x + j * .60 * cos(angle), y + j * .60 * sin(angle),
                  level + .335, angle + .4 * j, .55)
    place(master, props, "PolygonTreeWell", -7.94, -27.77, grass, .16, 1.18)
    place(master, props, "RoundCourtyardTree", -7.94, -27.77, grass + .29, -.62, .70)
    place(master, props, "PolygonTreeWell", 19.61, -28.93, base_z + .072, .41, 1.24)
    place(master, props, "GinkgoTree", 19.61, -28.93, base_z + .377, -.81, .69)
    for i in range(9):
        side = -1 if i < 5 else 1
        x = side * (8.1 + (i % 5) * 2.75)
        y = -12.06 - (i % 2) * .39
        place(master, props, "LowHedge", x, y, grass, -.08 + (i % 3) * .067, .93)
    for i, (x, y) in enumerate(((-16.26, -16.92), (-11.55, -16.11), (-15.85, -25.07), (-20.0, -26.3),
                                (-6.15, -23.6), (9.18, -14.20), (15.58, -17.2), (18.32, -12.96))):
        place(master, props, "LayeredRoundShrub" if i % 3 else "FloweringShrub", x, y, grass, .53 * i, .86)
    for name, x, y, turn in (
        ("BackrestBench", -11.48, -18.99, 0), ("CourtyardBench", -14.53, -22.11, pi),
        ("BackrestBench", -6.43, -26.4, -pi / 2), ("CourtyardBench", 10.88, -18.87, 0),
        ("BackrestBench", 18.73, -22.05, pi),
    ):
        level = grass if y < -25 else pavers
        place(master, props, name, x, y, level, turn)

    for x, y, turn in ((-9.36, -31.17, 0), (6.58, -31.2, 0), (22.62, -27.2, -pi / 2)):
        place(master, props, "CampusStreetLamp", x, y, base_z, turn)
    for x, y in ((-3.42, -14.18), (3.49, -16.91), (-3.66, -22.76), (3.84, -26.46),
                 (-18.38, -20.21), (16.9, -20.12)):
        place(master, props, "PromenadeLamp", x, y, base_z)

    place(master, props, "CampusCycleShelter", 15.58, -24.84, base_z + .067, -.09, 1.37)
    place(master, props, "ModularCycleRack", 15.52, -25.22, base_z + .246, -.09, 1.32)
    for n, (x, y, yaw) in enumerate(((14.16, -25.22, .06), (15.02, -25.32, -.10), (15.91, -25.34, -.08),
                                    (16.80, -25.40, -.22), (13.23, -28.39, -1.02), (11.89, -27.83, -.73))):
        place(master, props, "CampusBicycle", x, y, base_z + (.253 if n < 4 else .069), yaw, 1.10)
    place(master, props, "ModularCycleRack", 12.65, -28.10, base_z + .067, -.74, 1.02)

    way = place(master, props, "WayfindingSign", -3.79, -26.57, base_z + .085, .10, 1.22)
    kiosk = place(master, props, "CampusMapKiosk", 4.12, -23.25, base_z + .072, -.16, 1.29)
    board = place(master, props, "TeachingNoticeBoard", -5.34, -12.10, base_z + .115, .24, 1.12)
    set_active(scene)
    for slot, label in zip(info["WayfindingSign"].panel_slots, ("LIBRARY", "SOUTH GATE", "CYCLE COURT")):
        place_panel_text(way, slot, graphics, label, .092, ink)
    map_slot = info["CampusMapKiosk"].panel_slots[0]
    paint_map(kiosk, map_slot, graphics, paper)
    lifted = dict(map_slot, center=Vector(map_slot["center"]) + Vector((0, .355, .935)) * .302)
    place_panel_text(kiosk, lifted, graphics, "CAMPUS MAP", .132, ink)
    notice = info["TeachingNoticeBoard"].panel_slots[0]
    for title, shift, size in (("SOUTH COURT", .17, .173), ("STUDENT NOTICES", -.072, .127),
                               ("TEACHING HALL", -.224, .095)):
        slot = dict(notice, center=Vector(notice["center"]) + Vector((0, 0, shift)))
        place_panel_text(board, slot, graphics, title, size, ink)

    set_active(scene)
    points = collect_bounds([*teaching.objects, *props.objects, *terrain.objects])
    lights(scene, stage, points)
    hero = fitted_camera(scene, stage, points, (.61, -1, .79), 1.6)
    hero.name = "Courtyard overview"
    driver = camera(scene, stage, "Driver height 3.82 m above street")
    driver.location = (-10.8, -43.6, base_z + .063 + 3.82)
    driver.data.lens = 27.5
    driver.rotation_euler = (Vector((4.4, -13.72, 4.92)) - driver.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = hero
    return hero, driver


def inspect_pack(path, assets):
    with path.open("rb") as handle:
        magic, version, byte_length = struct.unpack("<4sII", handle.read(12))
        count, chunk = struct.unpack("<I4s", handle.read(8))
        gltf = json.loads(handle.read(count))
    assert (magic, version, byte_length, chunk) == (b"glTF", 2, path.stat().st_size, b"JSON")
    assert len(gltf["materials"]) == len(gltf["images"]) == len(gltf["textures"]) == 1
    assert all("bufferView" in image for image in gltf["images"])
    assert all("uri" not in buffer for buffer in gltf["buffers"])
    assert not gltf.get("extensionsRequired"), "The pack should load with the stock GLTFLoader"
    nodes = {node["name"]: node for node in gltf["nodes"]}
    assert set(nodes) == {asset.name for asset in assets}
    accessors = gltf["accessors"]
    records = []
    for asset in assets:
        node = nodes[asset.name]
        assert "matrix" not in node and node.get("translation", [0, 0, 0]) == [0, 0, 0]
        primitives = gltf["meshes"][node["mesh"]]["primitives"]
        assert len(primitives) == 1
        mesh = primitives[0]
        positions = accessors[mesh["attributes"]["POSITION"]]
        low, high = positions["min"], positions["max"]
        assert abs(low[1]) < 1e-6, asset.name
        panels = [dict(slot, center=gltf_vector(slot["center"]), normal=gltf_vector(slot["normal"]))
                  for slot in asset.panel_slots]
        soil = [dict(bed, center=gltf_vector(bed["center"])) for bed in asset.planting_areas]
        records.append({
            "name": asset.name, "node": asset.name, "display_name": asset.display, "category": asset.category,
            "dimensions": {axis: round(high[i] - low[i], 5)
                           for i, axis in enumerate(("width", "height", "depth"))},
            "bounds": {"min": low, "max": high},
            "footprint": {"min_xz": [low[0], low[2]], "max_xz": [high[0], high[2]]},
            "triangles": accessors[mesh["indices"]]["count"] // 3, "vertices": positions["count"],
            "primitives": len(primitives), "material": gltf["materials"][mesh["material"]]["name"],
            "palette": sorted(set(asset.mesh.surface)), "suitable_for": asset.scenes,
            **({"panels": panels} if panels else {}), **({"planting_areas": soil} if soil else {}),
        })
    return {
        "coordinates": {"units": "metres", "up": "+Y", "forward": "+Z", "origin": "ground level"},
        "pack": {
            "file": "models/campus_assets.glb", "bytes": byte_length, "asset_count": len(records),
            "triangles": sum(asset["triangles"] for asset in records),
            "vertices": sum(asset["vertices"] for asset in records), "materials": len(gltf["materials"]),
            "textures": len(gltf["textures"]), "atlas_size": [ATLAS, ATLAS],
        },
        "assets": records,
    }


def new_scene(name):
    scene = bpy.data.scenes.new(name)
    scene.unit_settings.system = "METRIC"
    return scene


def render_settings(scene, size, draft):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 13 if draft else 44
    scene.cycles.use_denoising = True
    scene.cycles.adaptive_threshold = .041 if draft else .027
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 54 if draft else 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = .02


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=HERE.parent)
    parser.add_argument("--draft", action="store_true", help="Render small previews without publishing the pack.")
    parser.add_argument("--view", action="append", choices=VIEWS, help="Render just the selected view(s).")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    destination = args.output_dir.resolve()
    previews = destination / "previews"
    previews.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    overview = bpy.context.scene
    overview.name = "04 Campus asset catalogue"
    overview.unit_settings.system = "METRIC"
    paper = paper_atlas()
    ink, _ = shader(PALETTE["ink"], "Editable sign and label ink")
    assets = build_vegetation() + build_furniture()
    groups = {key: create_collection(key.title(), overview.collection)
              for key in dict.fromkeys(asset.category for asset in assets)}
    master = {}
    for asset in assets:
        asset.ground()
        obj = asset.mesh.object(groups[asset.category], paper)
        obj["category"] = asset.category
        obj["front_blender"] = "-Y"
        master[asset.name] = obj
    set_active(overview)
    if not args.draft:
        export = destination / "models" / "campus_assets.glb"
        export.parent.mkdir(parents=True, exist_ok=True)
        for obj in master.values():
            obj.select_set(True)
        result = bpy.ops.export_scene.gltf(filepath=str(export), export_format="GLB", use_selection=True,
                                          export_yup=True, export_cameras=False, export_lights=False,
                                          export_extras=True)
        if result != {"FINISHED"}:
            raise RuntimeError("Campus GLB export failed")
        manifest = inspect_pack(export, assets)
        (destination / "asset_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print("CAMPUS_PACK " + json.dumps(manifest["pack"]), flush=True)
    for obj in master.values():
        obj.select_set(False)

    tree_row = [[a.name for a in assets if a.category == "trees"]]
    plant_rows = [[a.name for a in assets if a.category == category] for category in ("shrubs", "flowers")]
    furniture_rows = [
        ["CampusStreetLamp", "PromenadeLamp", "CampusCycleShelter", "TeachingNoticeBoard"],
        ["WayfindingSign", "CampusMapKiosk", "ModularCycleRack", "CampusBicycle", "BackrestBench"],
        ["CourtyardBench", "RectangularPlanter", "PolygonTreeWell", "TerracedPlanter"],
    ]
    specs = [
        (new_scene("01 Tree silhouettes"), tree_row, (0, -1, .51), (1920, 920)),
        (new_scene("02 Shrubs and flowers"), plant_rows, (.10, -1, .86), (1800, 1125)),
        (new_scene("03 Campus furniture"), furniture_rows, (.08, -1, .96), (1920, 1200)),
        (overview, tree_row + furniture_rows + [
            [*plant_rows[0], "CampusPathSegment", "CampusLawnPanel"], plant_rows[1],
        ], (.09, -1, 1.14), (1920, 1280)),
    ]
    views = {}
    for index, (scene, rows, direction, size) in enumerate(specs):
        gallery(scene, rows, master, assets, paper, ink, direction, size[0] / size[1],
                original=scene == overview, row_gap=1.45 if index == 2 else .57)
        views[VIEWS[index]] = (scene, scene.camera, size)
    plaza = new_scene("05 South Court demonstration plaza")
    hero, driver = courtyard(plaza, master, assets, paper, ink)
    views["05-campus-showcase"] = (plaza, hero, (1920, 1200))
    views["06-driver-height"] = (plaza, driver, (1920, 1200))
    for name, (scene, cam, size) in views.items():
        if name != "06-driver-height":
            render_settings(scene, size, args.draft)
            scene.render.filepath = "//../previews/" + name + ".png"

    if not args.draft:
        source = destination / "source" / "campus_assets.blend"
        source.parent.mkdir(parents=True, exist_ok=True)
        set_active(plaza)
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == "VIEW_3D":
                    area.spaces.active.shading.color_type = "TEXTURE"
                    area.spaces.active.region_3d.view_perspective = "CAMERA"
        bpy.context.preferences.filepaths.save_version = 0
        bpy.context.preferences.filepaths.file_preview_type = "NONE"
        bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True)
    for name in args.view or VIEWS:
        scene, cam, size = views[name]
        set_active(scene)
        scene.camera = cam
        render_settings(scene, size, args.draft)
        scene.render.filepath = str(previews / (name + ".png"))
        bpy.ops.render.render(write_still=True)
        print("CAMPUS_RENDER", name, flush=True)


if __name__ == "__main__":
    main()
