"""Build and render the independent Pingfeng library using Blender 5.3.

Geometry uses game metres, Z up and the entrance facing -Y in Blender.
The building and its display landscape are kept in separate collections.
"""

import argparse
import json
import math
import os
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
ASSET_DIR = Path(__file__).resolve().parents[1]
KIT_DIR = ASSET_DIR.parent / "campus_assets"
sys.path.insert(0, str(KIT_DIR / "scripts"))
import campus_common as card
from build_teaching_building import Facade, offset_outline
from campus_common import CardMesh, area_light, create_collection, gltf_vector, rect, ring


HALL = rect(0, -.70, 21.6, 28.0, 1.0)
LEFT_WING = rect(-16.78, -3.28, 12.84, 18.38, 1.04)
RIGHT_WING = rect(16.36, .45, 13.48, 29.86, 1.16)
HALL_HEIGHT, LEFT_HEIGHT, RIGHT_HEIGHT = 14.75, 10.83, 12.55
FRONT, REAR = -14.7, 13.3
DOME_Y = -3.75
LABEL = "屏峰图书馆"
LABEL_CENTER = (0, -18.882, 5.407)

LIBRARY_STOCK = {
    "library_wall": "f0e3c9", "wing_wall": "e3cfad", "stone_shadow": "b8a486",
    "glazing_dark": "335254", "glazing_mid": "547f80", "glazing_soft": "6c9090",
    "glazing_high": "8eaaa2", "lintel_green": "426560", "dome_dark": "52766d",
    "dome_base": "6b9684", "dome_fold": "87ad98", "dome_seam": "aec7b2",
    "paper_gold": "cfad72", "exhibit_blue": "d5dfdc", "paver_light": "ecdbbd",
}


def library_paper():
    # Keep the campus atlas layout for the original swatches, then fill spare slots.
    for name, color in LIBRARY_STOCK.items():
        index = len(card.PALETTE)
        card.SLOTS[name] = (index % 8, index // 8)
        card.PALETTE[name] = color
    material = card.paper_atlas()
    material.name = "LibraryPaper"
    material.node_tree.nodes.active.image.name = "Library paper stock 512"
    return material


def profile_rings(batch, outline, levels):
    """One folded edge around each course, with no overlapping top faces."""
    first_height, first_offset, first_color = levels[0]
    before = ring(offset_outline(outline, first_offset), first_height)
    batch.face(reversed(before), first_color)
    for height, offset, color in levels[1:]:
        after = ring(offset_outline(outline, offset), height)
        batch.band(before, after, color)
        before = after
    batch.face(before, levels[-1][2])


def plinth(batch, outline):
    profile_rings(batch, outline, [
        (0, .30, "stone_shadow"), (.19, .30, "stone_shadow"), (.23, .25, "pavement"),
        (.56, .25, "stone"), (.61, .28, "edge"), (.69, .28, "library_wall"),
        (.73, -.02, "edge"),
    ])


def window(batch, face, left, right, low, high, *, divisions=2, rows=(.72,),
           recess=.39, sill=True, accent=0, showcase=False):
    """Cut the wall at the opening and build the reveal, paper sash and recessed lights."""
    aperture = face.path(left, right, low, high)
    bevel = face.path(left + .085, right - .085, low + .08, high - .08, -.10)
    reveal = face.path(left + .103, right - .103, low + .10, high - .10, -recess)
    tall = high - low > 4.3
    side = .205 if tall else .16
    l, r, b, t = left + side, right - side, low + side, high - side
    inner = face.path(l, r, b, t, -recess)
    batch.band(aperture, bevel, "edge")
    for i in range(4):
        j = (i + 1) % 4
        color = ("stone", "stone_shadow", "stone_shadow", "wing_wall")[i]
        batch.face((bevel[i], bevel[j], reveal[j], reveal[i]), color)
    batch.band(reveal, inner, "lintel_green")

    stiles = [l + (r - l) * c / divisions for c in range(divisions + 1)]
    rails = [b, *(b + (t - b) * q for q in rows), t]
    mullion = .065 if tall else .039
    transom = .060 if tall else .041
    for col, (x1, x2) in enumerate(zip(stiles, stiles[1:])):
        x1 += mullion if col else 0
        x2 -= mullion if col < divisions - 1 else 0
        for row, (y1, y2) in enumerate(zip(rails, rails[1:])):
            y1 += transom if row else 0
            y2 -= transom if row < len(rails) - 2 else 0
            shade = (accent + col * 2 + row) % 7
            tint = "glazing_soft" if shade in (2, 4) or row == len(rails) - 2 else "glazing_mid"
            if showcase and (row == 0 or shade == 0):
                curtain = x1 + (x2 - x1) * (.24 + .045 * (shade % 3))
                face.panel(batch, x1, curtain, y1, y2, -recess - .106, "glazing_dark")
                x1_glass = curtain
            else:
                x1_glass = x1
            stripe = min(.135 if tall else .071, (y2 - y1) * .26)
            face.panel(batch, x1_glass, x2, y1, y2 - stripe, -recess - .102, tint)
            face.panel(batch, x1_glass, x2, y2 - stripe, y2, -recess - .102, "glazing_dark")

    for middle in stiles[1:-1]:
        face.block(batch, middle - mullion, middle + mullion, b, t,
                   -recess - .103, -recess + .036, "lintel_green", "glazing_dark")
    for line in rails[1:-1]:
        for col, (x1, x2) in enumerate(zip(stiles, stiles[1:])):
            face.block(batch, x1 + (mullion if col else 0), x2 - (mullion if col < divisions - 1 else 0),
                       line - transom, line + transom, -recess - .104, -recess + .035,
                       "glazing_high" if showcase else "metal", "lintel_green")
    if sill:
        face.block(batch, left - .115, right + .115, low - .126, low - .031,
                   -.07, .235, "edge", "stone")
        face.block(batch, left - .062, right + .062, low - .196, low - .128,
                   .006, .125, "stone_shadow", "stone")


def window_row(batch, face, band, apertures, wall, *, seed=0):
    band_low, low, high, band_high = band
    face.panel(batch, 0, face.length, band_low, low, 0, wall)
    face.panel(batch, 0, face.length, high, band_high, 0, wall)
    last = 0
    for col, (left, right, divisions) in enumerate(apertures):
        face.panel(batch, last, left, low, high, 0, wall)
        window(batch, face, left, right, low, high, divisions=divisions, accent=seed + col)
        last = right
    face.panel(batch, last, face.length, low, high, 0, wall)


def door(batch, face, width, low, high, *, doors=3):
    left, right = (face.length - width) / 2, (face.length + width) / 2
    window(batch, face, left, right, low, high, divisions=doors * 2, rows=(.76,),
           recess=.52, sill=False, showcase=True)
    for i in range(doors):
        center = left + (i + .5) * width / doors
        for offset in (-.17, .17):
            face.block(batch, center + offset - .03, center + offset + .03, low + .96, low + 1.36,
                       -.47, -.40, "paper_gold", "kraft")
    return left, right


def glazed_atrium(batch, face):
    center = face.length / 2
    left, right = center - 7.55, center + 7.55
    floor, head = 6.19, 13.97
    door_left, door_right = door(batch, face, 8.9, .825, 4.49)
    face.panel(batch, 0, face.length, .73, .825, 0, "library_wall")
    face.panel(batch, 0, door_left, .825, 4.49, 0, "wing_wall")
    face.panel(batch, door_right, face.length, .825, 4.49, 0, "wing_wall")
    face.panel(batch, 0, face.length, 4.49, floor, 0, "library_wall")
    face.panel(batch, 0, left, floor, head, 0, "library_wall")
    face.panel(batch, right, face.length, floor, head, 0, "library_wall")
    face.panel(batch, 0, face.length, head, HALL_HEIGHT, 0, "library_wall")
    window(batch, face, left, right, floor, head, divisions=8, rows=(.25, .49, .75),
           recess=.63, accent=3, showcase=True)
    for offset in (-4.68, 0, 4.68):
        middle = center + offset
        face.block(batch, middle - .096, middle + .096, floor + .006, head - .006,
                   -.46, -.26, "dome_seam", "metal")
    for side in (-1, 1):
        u = center + side * 8.05
        face.block(batch, u - .30, u + .30, 5.93, 14.38, .003, .285, "wing_wall", "stone")
        face.block(batch, u - .18, u + .18, 6.02, 14.28, .286, .415, "edge", "library_wall")
        face.block(batch, u - .47, u + .47, 13.92, 14.19, .413, .57, "library_wall", "kraft")
    face.block(batch, left - .76, right + .76, 14.07, 14.43, .02, .61, "library_wall", "stone")
    face.block(batch, left - .81, right + .81, 14.32, 14.51, .04, .69, "edge", "kraft")


def wing_apertures(length, edge, story, right):
    if edge % 2:
        return [] if length < 1.35 else [(.23, length - .23, 1)]
    if not right and edge == 0 and story in (1, 2):
        return [(.66, length - 2.73, 5), (length - 2.38, length - .64, 1)]
    bays = 3 if length < 15 else (5 if length > 22 else 4)
    step = (length - 1.52) / bays
    apertures = []
    for bay in range(bays):
        middle = .76 + step * (bay + .5)
        width = step * (.80 if right or story == 2 else .72)
        if length >= 15 and not right and story == 2 and bay == bays - 1:
            width *= .76
        if right and edge == 4 and story == 0 and bay == 0:
            continue
        if right and story == 3 and bay % 2 == 0:
            width *= .82
        apertures.append((middle - width / 2, middle + width / 2, 3 if width > 3.35 else 2))
    return apertures


def wing(batch, outline, top, right):
    plinth(batch, outline)
    rows = ([(.73, 1.00, 3.13, 3.51), (3.51, 3.78, 5.73, 6.12),
             (6.12, 6.47, 8.76, 9.12), (9.12, 9.49, 11.73, top)] if right else
            [(.73, 1.00, 2.87, 3.24), (3.24, 3.56, 5.26, 5.64),
             (5.64, 5.97, 7.87, 8.25), (8.25, 8.59, 10.17, top)])
    for edge, a in enumerate(outline):
        face = Facade(a, outline[(edge + 1) % len(outline)])
        wall = "library_wall" if edge in (0, 1, 4, 5) else "wing_wall"
        for story, band in enumerate(rows):
            window_row(batch, face, band, wing_apertures(face.length, edge, story, right), wall,
                       seed=edge * 3 + story)
        if edge % 2 == 0:
            for u in (.37, face.length - .37):
                face.block(batch, u - .155, u + .155, .77, top - .18,
                           .008, .134, "edge", "stone")
            if not right and edge == 0:
                u = face.length - 2.55
                face.block(batch, u - .10, u + .10, 3.31, 8.165, .034, .19, "metal", "lintel_green")
            if right and edge in (0, 2):
                for n in range(3):
                    u = face.length - .51 - n * .19 if edge == 0 else .52 + n * .19
                    face.block(batch, u - .040, u + .040, 6.14, 11.96,
                               .149, .35, "dome_seam", "metal")
    for _, _, _, high in rows[:-1]:
        profile_rings(batch, outline, [(high - .18, .008, "stone_shadow"),
                     (high - .13, .16, "stone"), (high - .016, .16, "edge"),
                     (high + .027, .012, "library_wall")])


def hall(batch):
    plinth(batch, HALL)
    for edge, a in enumerate(HALL):
        face = Facade(a, HALL[(edge + 1) % len(HALL)])
        if edge == 0:
            glazed_atrium(batch, face)
            continue
        bands = [(.73, 1.09, 3.48, 3.85), (3.85, 4.2, 6.66, 7.03),
                 (7.03, 7.40, 9.72, 10.10), (10.10, 10.44, 12.47, 12.84),
                 (12.84, 13.18, 14.25, HALL_HEIGHT)]
        for story, band in enumerate(bands):
            if edge == 4 and story == 0:
                left, right = door(batch, face, 5.45, .76, 3.48, doors=2)
                face.panel(batch, 0, left, .73, 3.48, 0, "wing_wall")
                face.panel(batch, right, face.length, .73, 3.48, 0, "wing_wall")
                face.panel(batch, 0, face.length, 3.48, 3.85, 0, "library_wall")
                continue
            bays = 5 if face.length > 19 else 1
            openings = []
            if face.length > 2:
                step = (face.length - 1.8) / bays
                for i in range(bays):
                    center = .9 + step * (i + .5)
                    width = step * (.60 if story == 4 else .77)
                    openings.append((center - width / 2, center + width / 2, 2))
            window_row(batch, face, band, openings, "library_wall", seed=story + edge)
        if edge == 4:
            for u in (1.12, face.length - 1.12):
                face.block(batch, u - .24, u + .24, .82, 14.56, .003, .20, "edge", "stone")
            cap = face.length / 2
            face.block(batch, cap - 3.42, cap + 3.42, 3.58, 3.86, .018, 1.52, "dome_dark", "lintel_green")
            face.block(batch, cap - 3.50, cap + 3.50, 3.86, 4.00, .021, 1.58, "edge", "kraft")
    # Lateral courses stop at the central glass wall.
    for edge in (2, 4, 6):
        face = Facade(HALL[edge], HALL[(edge + 1) % len(HALL)])
        for z in (3.67, 6.91, 9.95, 12.72):
            if edge == 4 and z == 3.67:
                continue
            face.block(batch, .12, face.length - .12, z, z + .11, .01, .13, "edge", "stone")


def roof(batch, outline, base, low_side):
    profile_rings(batch, outline, [
        (base - .071, .23, "lintel_green"), (base + .095, .39, "lintel_green"),
        (base + .245, .47, "edge"), (base + .415, .47, "dome_dark"),
        (base + .455, .46, "dome_seam"), (base + .78, -.52, "dome_base"),
        (base + .84, -.79, "dome_fold"),
    ])
    for edge, a in enumerate(outline):
        if edge % 2:
            continue
        face = Facade(a, outline[(edge + 1) % len(outline)])
        # Broad rim plies carry at racing distance without dense tile lines.
        face.block(batch, .2, face.length - .2, base + .136, base + .195,
                   .318, .46, "paper_gold" if edge == low_side else "dome_seam", "metal")


def roof_lantern(batch, x, y, z, width, depth):
    outline = rect(x, y, width, depth, .27)
    bottom = offset_outline(outline, .19)
    batch.laminate(bottom, z, .21, "stone", "stone_shadow")
    for edge, a in enumerate(outline):
        face = Facade(a, outline[(edge + 1) % len(outline)])
        if edge % 2 or face.length < 1.7:
            face.panel(batch, 0, face.length, z + .21, z + 1.05, 0, "dome_dark")
        else:
            left, right = .22, face.length - .22
            face.panel(batch, 0, left, z + .21, z + 1.05, 0, "dome_dark")
            face.panel(batch, right, face.length, z + .21, z + 1.05, 0, "dome_dark")
            window(batch, face, left, right, z + .21, z + 1.05, divisions=3, rows=(), recess=.18, sill=False)
    profile_rings(batch, outline, [(z + 1.00, .16, "lintel_green"), (z + 1.15, .22, "edge"),
                  (z + 1.43, -.37, "dome_base"), (z + 1.50, -.54, "dome_fold")])


def ellipse(scale, height, *, count=16):
    return [(9.78 * scale * math.cos((i + .5) * math.tau / count),
             DOME_Y + 8.66 * scale * math.sin((i + .5) * math.tau / count), height)
            for i in range(count)]


def dome(batch):
    tiers = [(15.52, 1.067, "stone_shadow"), (15.72, 1.067, "library_wall"),
             (15.86, 1.095, "edge"), (16.08, 1.095, "dome_dark"),
             (16.19, 1.040, "dome_seam")]
    for (z1, s1, _), (z2, s2, color) in zip(tiers, tiers[1:]):
        batch.band(ellipse(s1, z1), ellipse(s2, z2), color)
    drum = ellipse(1.026, 0)
    for i, (x, y, _) in enumerate(drum):
        xx, yy, _ = drum[(i + 1) % len(drum)]
        face = Facade((x, y), (xx, yy))
        window_row(batch, face, (16.07, 16.34, 17.04, 17.23),
                   [(.31, face.length - .31, 2)], "library_wall", seed=i)
    rings = [(17.15, 1.025), (17.32, 1.108), (17.54, 1.108), (17.70, 1.064),
             (18.79, .981), (20.06, .811), (21.22, .591), (22.13, .317), (22.40, .156)]
    for row, ((z1, s1), (z2, s2)) in enumerate(zip(rings, rings[1:])):
        before, after = ellipse(s1, z1), ellipse(s2, z2)
        for i in range(len(before)):
            j = (i + 1) % len(before)
            swatches = ("dome_base", "dome_fold", "dome_base", "dome_dark")
            color = ("lintel_green", "dome_dark", "dome_seam")[row] if row < 3 else swatches[i % 4]
            batch.face((before[i], before[j], after[j], after[i]), color)
            if row >= 3:
                # The seam follows each actual fold, with a lip over both adjacent cards.
                p, q = Vector(before[i]), Vector(after[i])
                theta = (i + .5) * math.tau / len(before)
                tangent = .072 * Vector((-math.sin(theta), math.cos(theta), 0))
                lift = Vector((.026 * math.cos(theta), .026 * math.sin(theta), .024))
                batch.face((p + lift, p + lift + tangent, q + lift + tangent, q + lift), "dome_seam")
                batch.face((p + lift - tangent, p + lift, q + lift, q + lift - tangent), "dome_fold")
    lip = [ellipse(.980, 18.803), ellipse(.991, 18.86), ellipse(.961, 18.934)]
    batch.band(lip[0], lip[1], "dome_dark")
    batch.band(lip[1], lip[2], "dome_seam")
    crown = [(x, y) for x, y, _ in ellipse(.161, 0)]
    profile_rings(batch, crown, [(22.35, .10, "lintel_green"), (22.49, .19, "edge"),
                  (22.95, .15, "dome_dark"), (23.05, .19, "dome_seam"),
                  (23.33, -.26, "dome_fold"), (23.37, -.31, "paper_gold")])


def entry_stairs(batch):
    for index in range(5):
        front = -19.62 + .43 * index
        outline = rect(0, (front + FRONT + .15) / 2, 12.92 - index * .25,
                       FRONT + .15 - front, .32)
        height = .164 * index
        profile_rings(batch, outline, [(height, 0, "stone_shadow"), (.125 + height, 0, "stone"),
                      (.155 + height, .018, "edge"), (.165 + height, -.015, "paver_light")])
    for index in range(3):
        back = 14.47 - index * .34
        outline = rect(0, (REAR - .19 + back) / 2, 6.7 - index * .20, back - REAR + .19, .19)
        batch.laminate(outline, index * .228, .23, "paver_light", "stone")


def portico(batch):
    outline = rect(0, -16.47, 13.56, 4.22, .65)
    profile_rings(batch, outline, [(4.69, -.08, "stone_shadow"), (4.85, .05, "lintel_green"),
                  (4.99, .135, "dome_dark"), (5.08, .15, "paper_gold"),
                  (5.59, .13, "library_wall"), (5.76, .18, "edge"),
                  (5.86, .16, "dome_dark"), (6.08, -.43, "dome_base")])
    for x in (-5.46, -3.91, 3.91, 5.46):
        pier = rect(x, -17.75, .67 if abs(x) > 4 else .48, .79, .12)
        profile_rings(batch, pier, [(.82, .19, "stone_shadow"), (1.0, .19, "stone"),
                      (1.08, .13, "edge"), (1.23, .018, "wing_wall"),
                      (4.36, -.048, "library_wall"), (4.48, .102, "wing_wall"),
                      (4.66, .15, "edge"), (4.75, .17, "stone")])
        pier_front = Facade((x - .24, -18.12), (x + .24, -18.12))
        pier_front.block(batch, .17, .31, 1.31, 4.36, .018, .053, "wing_wall", "stone")
    ceiling = Facade((-5.6, -18.1), (5.6, -18.1))
    for i in range(12):
        u = .27 + i * .96
        ceiling.block(batch, u - .082, u + .082, 4.615, 4.75, -3.32, 0,
                      "wing_wall", "stone_shadow")


def nameplate(plate, letters, collection, font_path):
    face = Facade((-4.55, -18.75), (4.55, -18.75))
    face.block(plate, .05, 9.05, 5.095, 5.718, -.073, .077, "stone", "kraft")
    face.block(plate, .16, 8.94, 5.135, 5.678, .080, .125, "lintel_green", "dome_seam")
    for side in (-1, 1):
        middle = 4.55 + side * 3.68
        face.block(plate, middle - .24, middle + .24, 5.38, 5.425, .131, .145, "paper_gold")

    font = bpy.data.fonts.load(str(font_path))
    text = bpy.data.curves.new("Nameplate glyphs", type="FONT")
    text.body = LABEL
    text.font = font
    text.align_x = "CENTER"
    text.align_y = "CENTER"
    text.resolution_u = 4
    text.space_character = 1.38
    text.extrude = .018
    sign = bpy.data.objects.new("Library title template", text)
    collection.objects.link(sign)
    bpy.context.view_layer.update()
    evaluated = sign.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    if len(mesh.polygons) < 140:
        raise ValueError("The selected font needs glyphs for 屏峰图书馆")
    # FONT geometry is XY with its extrusion in Z. Fit actual glyph height,
    # not the extrusion axis, before rotating the finished lettering onto the wall.
    bounds = mesh_bounds([tuple(vertex.co) for vertex in mesh.vertices])
    min_x, min_y, _ = bounds["min"]
    max_x, max_y, _ = bounds["max"]
    center_x, center_y = (min_x + max_x) / 2, (min_y + max_y) / 2
    scale = .449 / (max_y - min_y)
    letters_at = [(LABEL_CENTER[0] + (p.co.x - center_x) * scale,
                   LABEL_CENTER[1] - p.co.z * scale,
                   LABEL_CENTER[2] + (p.co.y - center_y) * scale) for p in mesh.vertices]
    for face in mesh.polygons:
        letters.face([letters_at[i] for i in face.vertices], "frost")
    evaluated.to_mesh_clear()
    bpy.data.objects.remove(sign, do_unlink=True)
    bpy.data.curves.remove(text)
    bpy.data.fonts.remove(font)


def build_architecture(collection, material, font_path):
    root = bpy.data.objects.new("CampusLibrary", None)
    collection.objects.link(root)
    root.empty_display_size = .45
    parts = {name: CardMesh(name) for name in (
        "MainHall", "Dome", "LeftWing", "RightWing", "Entrance", "Stairs",
        "HallRoof", "LeftWingRoof", "RightWingRoof", "Nameplate", "NameplateLettering",
    )}
    hall(parts["MainHall"])
    dome(parts["Dome"])
    wing(parts["LeftWing"], LEFT_WING, LEFT_HEIGHT, right=False)
    wing(parts["RightWing"], RIGHT_WING, RIGHT_HEIGHT, right=True)
    portico(parts["Entrance"])
    entry_stairs(parts["Stairs"])
    roof(parts["HallRoof"], HALL, HALL_HEIGHT, low_side=0)
    roof(parts["LeftWingRoof"], LEFT_WING, LEFT_HEIGHT, low_side=0)
    roof(parts["RightWingRoof"], RIGHT_WING, RIGHT_HEIGHT, low_side=4)
    roof_lantern(parts["RightWingRoof"], 16.87, .42, RIGHT_HEIGHT + .831, 4.24, 6.2)
    roof_lantern(parts["RightWingRoof"], 16.87, 9.04, RIGHT_HEIGHT + .831, 4.24, 6.2)
    roof_lantern(parts["LeftWingRoof"], -17.23, -2.42, LEFT_HEIGHT + .831, 4.95, 5.45)
    nameplate(parts["Nameplate"], parts["NameplateLettering"], collection, font_path)
    objects = {name: batch.object(collection, material) for name, batch in parts.items()}
    for obj in objects.values():
        obj.parent = root
    objects["NameplateLettering"].parent = objects["Nameplate"]
    root["front_blender"] = "-Y"
    root["units"] = "metres"
    return root, objects


def convex_hull(points):
    points = sorted(set((round(x, 5), round(z, 5)) for x, z in points))

    def half(sequence):
        side = []
        for p in sequence:
            while len(side) >= 2:
                a, b = side[-2:]
                if (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0:
                    break
                side.pop()
            side.append(p)
        return side[:-1]

    return half(points) + half(reversed(points))


def mesh_bounds(points):
    return {"min": [round(min(axis), 5) for axis in zip(*points)],
            "max": [round(max(axis), 5) for axis in zip(*points)]}


def export_model(output_dir, root, objects, cameras):
    destination = output_dir / "models" / "campus_library.glb"
    destination.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for item in (root, *objects.values()):
        item.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB", use_selection=True,
                              export_yup=True, export_animations=False, export_texcoords=True,
                              export_cameras=False, export_lights=False)
    with destination.open("rb") as handle:
        magic, version, total, length, chunk = struct.unpack("<5I", handle.read(20))
        assert (magic, version, total, chunk) == (0x46546C67, 2, destination.stat().st_size, 0x4E4F534A)
        gltf = json.loads(handle.read(length))
        binary_length, binary_kind = struct.unpack("<2I", handle.read(8))
        assert binary_kind == 0x004E4942
        binary = handle.read(binary_length)
    accessors = gltf["accessors"]
    total_points, modules = [], {}
    assets = {node["name"]: gltf["meshes"][node["mesh"]] for node in gltf["nodes"] if "mesh" in node}
    assert assets.keys() == objects.keys(), "The export must contain just the independent architecture"
    for name, obj in objects.items():
        vertices = [gltf_vector(vertex.co) for vertex in obj.data.vertices]
        total_points.extend(vertices)
        primitives = assets[name]["primitives"]
        modules[name] = {
            "bounds": mesh_bounds(vertices),
            "projectedHullXZ": convex_hull((x, z) for x, _, z in vertices),
            "triangleCount": sum(accessors[p["indices"]]["count"] // 3 for p in primitives),
            "vertexCount": sum(accessors[p["attributes"]["POSITION"]]["count"] for p in primitives),
            "editableVertexCount": len(vertices),
            "primitiveCount": len(primitives),
        }
    textures = []
    for item in gltf["images"]:
        assert item["mimeType"] == "image/png" and "uri" not in item
        view = gltf["bufferViews"][item["bufferView"]]
        start = view.get("byteOffset", 0)
        assert binary[start:start + 8] == b"\x89PNG\r\n\x1a\n"
        width, height = struct.unpack_from(">2I", binary, start + 16)
        textures.append({"name": item["name"], "width": width, "height": height,
                         "mimeType": item["mimeType"], "bytes": view["byteLength"]})
    bounds = mesh_bounds(total_points)
    width, height, depth = [round(b - a, 5) for a, b in zip(bounds["min"], bounds["max"])]
    assert bounds["min"][1] == 0 and width <= 49 and height <= 24
    stair_vertices = [gltf_vector(vertex.co) for vertex in objects["Stairs"].data.vertices]
    frontmost_step = modules["Stairs"]["bounds"]["max"][2]
    canopy_front = modules["Entrance"]["bounds"]["max"][2]
    base = {
        "name": "CampusLibrary", "displayName": LABEL, "glb": "models/campus_library.glb",
        "blenderVersion": bpy.app.version_string,
        "axes": {"blender": {"up": "+Z", "entrance": "-Y"}, "glb": {"up": "+Y", "entrance": "+Z"}},
        "units": "metres", "origin": [0, 0, 0], "bounds": bounds,
        "dimensions": {"width": width, "height": height, "depth": depth},
        "footprint": {"mainHallXZ": convex_hull((x, -y) for x, y in offset_outline(HALL, .30)),
                      "leftWingXZ": convex_hull((x, -y) for x, y in offset_outline(LEFT_WING, .30)),
                      "rightWingXZ": convex_hull((x, -y) for x, y in offset_outline(RIGHT_WING, .30)),
                      "entryStairsXZ": convex_hull((x, z) for x, _, z in stair_vertices if z > 0),
                      "rearStairsXZ": convex_hull((x, z) for x, _, z in stair_vertices if z < 0)},
        "projections": {"roofBounds": {name: modules[name]["bounds"] for name in modules
                                        if "Roof" in name or name == "Dome"},
                        "standardEaveOverhangMetres": .47, "frontmostStepZ": frontmost_step,
                        "canopyFrontZ": canopy_front,
                        "stepsBeyondFrontWallMetres": round(frontmost_step + FRONT, 5),
                        "canopyBeyondFrontWallMetres": round(canopy_front + FRONT, 5),
                        "stepsBeyondRearWallMetres": round(-modules["Stairs"]["bounds"]["min"][2] - REAR, 5)},
        "mounts": {"Nameplate": {"center": gltf_vector(LABEL_CENTER), "normal": [0, 0, 1],
                                  "replaceableLetteringNode": "NameplateLettering"},
                   "EntranceThreshold": {"center": [0, .825, -FRONT], "normal": [0, 0, 1]}},
        "triangleCount": sum(part["triangleCount"] for part in modules.values()),
        "vertexCount": sum(part["vertexCount"] for part in modules.values()),
        "editableVertexCount": sum(part["editableVertexCount"] for part in modules.values()),
        "meshCount": len(gltf["meshes"]), "primitiveCount": sum(part["primitiveCount"] for part in modules.values()),
        "materialCount": len(gltf["materials"]), "materials": [m["name"] for m in gltf["materials"]],
        "textureCount": len(gltf["textures"]), "textures": textures, "glbBytes": destination.stat().st_size,
        "parts": modules, "previewCameras": cameras,
    }
    (output_dir / "asset_manifest.json").write_text(json.dumps(base, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"LIBRARY_STATS {base['triangleCount']} triangles, {base['vertexCount']} vertices, "
          f"{base['meshCount']} meshes, {base['glbBytes']} bytes, dimensions {base['dimensions']}", flush=True)


def campus_display(collection, material):
    kit = KIT_DIR / "models" / "campus_assets.glb"
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(kit))
    imported = set(bpy.data.objects) - before
    models = {obj.name: obj for obj in imported if obj.type == "MESH"}

    def place(name, x, y, z=.054, yaw=0, scale=1):
        original = models[name]
        copy = bpy.data.objects.new(name, original.data)
        collection.objects.link(copy)
        copy.matrix_world = original.matrix_world
        copy.location = (x, y, z)
        copy.rotation_euler.z += math.radians(yaw)
        copy.scale *= scale

    stage = CardMesh("Exhibition landscape base")
    stage.block(0, -4.0, -.81, 71.5, 55.2, .43, "wing_wall", clip=1.4, edge="stone_shadow")
    stage.block(0, -4.0, -.38, 71.2, 54.9, .359, "pavement", clip=1.38, edge="stone")
    for side in (-1, 1):
        lawn = rect(side * 21.12, -4.64, 25.20, 49.9, 1.32)
        stage.laminate(lawn, -.024, .073, "grass", "sage")
        lawn = rect(side * 27.34, -8.60, 11.74, 36.9, 1.65)
        stage.laminate(lawn, .036, .027, "sage", "verge")
    stage.block(0, -19.54, -.006, 27.44, 10.04, .054, "pavement", clip=.91, edge="stone")
    stage.block(0, -26.17, .044, 66.8, 4.16, .057, "paver_light", clip=.81, edge="stone")
    stage.block(0, -20.58, .052, 10.9, 10.85, .06, "paver_light", clip=.40, edge="stone")
    stage.block(0, 15.86, .002, 8.0, 7.5, .048, "pavement", clip=.8, edge="stone")
    for j in range(4):
        for i in range(29):
            x = -32.5 + 2.25 * i + (j % 2) * .33
            y = -27.69 + j * 1.02
            if abs(x) > 5.50 or y < -26.4:
                shade = ("paver_light", "pavement", "paver_light", "ivory")[(i * 41 + j * 11) % 4]
                stage.block(x, y, .101, 2.188, .957, .008, shade, clip=.04, edge="stone")
    stage.object(collection, material)

    for name, x, y, z, yaw, scale in [
        ("BroadleafTree", -27.7, -19.1, .064, 25, 1.56),
        ("GinkgoTree", -29.4, 2.8, .064, 52, 1.27),
        ("ColumnarStreetTree", -25.55, 10.7, .064, 17, 1.13),
        ("BlossomTree", 27.3, -18.0, .064, -16, 1.42),
        ("BroadleafTree", 28.7, -9.35, .064, 89, 1.20),
        ("RoundCourtyardTree", 29.5, 7.8, .064, 23, 1.27),
        ("ColumnarStreetTree", 26.66, 14.4, .064, 64, 1.20),
        ("RoundCourtyardTree", -20.9, 13.0, .050, 103, 1.00),
        ("LayeredRoundShrub", 11.25, -17.55, .05, 0, 1.02),
        ("LayeredRoundShrub", -11.3, -17.55, .05, 38, 1.08),
        ("BackrestBench", -10.42, -21.82, .049, 0, 1.00),
        ("CourtyardBench", 10.46, -21.9, .049, 0, 1.00),
        ("PromenadeLamp", -13.10, -19.24, .049, -10, 1.02),
        ("PromenadeLamp", 13.10, -19.24, .049, 16, 1.02),
        ("TeachingNoticeBoard", -17.83, -22.37, .050, 0, 1.03),
        ("WayfindingSign", 17.43, -23.25, .050, -17, 1.14),
        ("ModularCycleRack", 22.25, -22.48, .050, 9, 1.25),
        ("CampusBicycle", 21.46, -21.81, .052, -60, 1.02),
        ("CampusBicycle", 22.89, -21.74, .052, -76, 1.02),
    ]:
        place(name, x, y, z, yaw, scale)
    for side in (-1, 1):
        place("TerracedPlanter", side * 8.62, -18.18, .049, 15 * side, 1.36)
        for i in range(3):
            place("CreamGoldFlowers" if side < 0 else "RoseLilacFlowers", side * 8.62 + .58 * (i - 1),
                  -18.20, .732 + .034 * i, 32 * i, 1.47)
        for i in range(3):
            place("LowHedge", side * (15.17 + 2.79 * i), -15.98, .055, 0, 1.33)
        for i in range(4):
            place("FloweringShrub", side * (25.28 + 1.72 * (i % 2)), -21.62 + 1.82 * (i // 2),
                  .07, 54 * i, 1.07)
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)


def studio(scene, collection, material):
    backdrop = CardMesh("Neutral paper stage")
    backdrop.box(0, 0, -1.116, 2000, 2000, .3, "exhibit_blue")
    backdrop.object(collection, material)
    base = CardMesh("Building studio base")
    base.block(0, -1.45, -.816, 49.5, 39.2, .812, "wing_wall", clip=.97, edge="stone")
    base.object(collection, material)
    lights = create_collection("Daylight studio", scene.collection)
    scene.world = bpy.data.worlds.new("Soft ambient daylight")
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (.65, .76, .82, 1)
    background.inputs["Strength"].default_value = .34
    area_light(lights, "Large daylight softbox", (-31, -42, 65), (0, 0, 4), (1, .91, .80), 46200, 26)
    area_light(lights, "Sky bounce", (38, -18, 38), (0, 0, 7), (.79, .89, 1), 19000, 34)
    area_light(lights, "Rear paper edge light", (9, 35, 53), (0, 0, 6), (1, .98, .90), 31000, 30)


def preview_cameras(scene):
    collection = create_collection("Five library review cameras", scene.collection)
    views = [
        ("01-front", (0, -115, 26.6), (0, -1.4, 11.20), 55, True),
        ("02-perspective", (56, -80, 46), (0, -2, 10.0), 53, False),
        ("03-rear", (-56, 78, 42), (0, .8, 9.05), 54, False),
        ("04-driver-height", (24, -36.5, 4.049), (-1.9, -8.8, 9.70), 29, False),
        ("05-library-showcase", (54, -94, 50), (0, -5, 8.2), 49, False),
    ]
    cameras, metadata = {}, {}
    for name, position, target, size, orthographic in views:
        camera = bpy.data.cameras.new(name)
        obj = bpy.data.objects.new(name, camera)
        collection.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
        camera.clip_end = 700
        camera.type = "ORTHO" if orthographic else "PERSP"
        if orthographic:
            camera.ortho_scale = size
        else:
            camera.lens = size
        cameras[name] = obj
        metadata[name] = {"positionBlender": position, "targetBlender": target,
                          "type": camera.type, ("orthographicWidthMetres" if orthographic else "lensMm"): size}
    return cameras, metadata


def show_landscape(is_showcase, stage, model_base):
    stage.hide_render = stage.hide_viewport = not is_showcase
    model_base.hide_render = model_base.hide_viewport = is_showcase


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=ASSET_DIR)
    parser.add_argument("--font", type=Path, default=Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts/simhei.ttf")
    parser.add_argument("--draft", action="store_true", help="Render a quick half-size iteration")
    parser.add_argument("--view", action="append", help="Render only the named preview. Repeat for several views.")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    folder = args.output_dir.resolve()
    output = folder / "previews"
    output.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Pingfeng Library · paper architecture"
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "METERS"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12 if args.draft else 48
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.resolution_x, scene.render.resolution_y = 1600, 1200
    scene.render.resolution_percentage = 50 if args.draft else 100
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 94
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = .10

    building = create_collection("Architecture · CampusLibrary GLB", scene.collection)
    material = library_paper()
    root, parts = build_architecture(building, material, args.font)
    cameras, metadata = preview_cameras(scene)
    if not args.draft:
        export_model(folder, root, parts, metadata)

    model_base = create_collection("Studio display base", scene.collection)
    studio(scene, model_base, material)
    background = bpy.data.objects["Neutral paper stage"]
    scene.collection.objects.link(background)
    model_base.objects.unlink(background)
    stage = create_collection("Showcase · temporary campus kit", scene.collection)
    if not args.draft or not args.view or "05-library-showcase" in args.view:
        campus_display(stage, material)
    scene.camera = cameras["02-perspective"]
    show_landscape(False, stage, model_base)
    if not args.draft:
        source = folder / "source" / "campus_library.blend"
        source.parent.mkdir(parents=True, exist_ok=True)
        bpy.context.preferences.filepaths.save_version = 0
        bpy.context.preferences.filepaths.file_preview_type = "NONE"
        scene.render.filepath = "//../previews/02-perspective.webp"
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == "VIEW_3D":
                    area.spaces.active.region_3d.view_perspective = "CAMERA"
        bpy.ops.wm.save_as_mainfile(filepath=str(source))
    for view in args.view or cameras:
        scene.camera = cameras[view]
        show_landscape(view == "05-library-showcase", stage, model_base)
        scene.render.filepath = str(output / f"{view}.webp")
        print(f"LIBRARY_RENDER {view}", flush=True)
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    run()
