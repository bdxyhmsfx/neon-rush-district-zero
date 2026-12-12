"""Generate, export and render the South Court paper teaching building."""

import argparse
import json
import math
import random
import struct
import sys
from array import array
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


# Blender uses meters, +Z up, and the main entrance faces -Y.
OUTLINE = [
    (-18.75, -8.25), (-11.55, -8.25), (-11.55, -6.22), (-3.35, -6.22),
    (-3.35, -7.02), (3.35, -7.02), (3.35, -6.22), (11.55, -6.22),
    (11.55, -8.25), (18.75, -8.25), (18.75, 5.78), (11.55, 5.78),
    (11.55, 7.00), (-11.55, 7.00), (-11.55, 5.78), (-18.75, 5.78),
]
FLOOR = .91
STOREY = 3.02
WALL_TOP = FLOOR + 4 * STOREY

PALETTE = {
    "ivory": ("Ivory card", "efdcb7", "paper", .84),
    "honey": ("Honey card", "d6ad73", "paper", .86),
    "edge": ("Pale cut edge", "faf0d8", None, .87),
    "kraft": ("Layered kraft", "b49065", None, .90),
    "brick": ("Fired clay and wood", "9b6549", None, .87),
    "terra": ("Terracotta card", "944935", "roof", .85),
    "terra_light": ("Warm terracotta", "aa5c42", None, .87),
    "terra_deep": ("Terracotta shadow", "7d3a29", None, .90),
    "ink": ("Dark teal joinery", "294b45", None, .79),
    "glass": ("Green window paper", "527f73", None, .57),
    "glass_light": ("Pale jade window paper", "82aaa0", None, .55),
    "stone": ("Sandstone paving", "cfb593", "paper", .95),
    "moss": ("Deep moss card", "476441", None, .90),
    "sage": ("Sage foliage card", "769152", None, .88),
    "lime": ("New leaf card", "a7b96d", None, .88),
    "petal": ("Apricot petal card", "e7a86e", None, .90),
}


def linear(channel):
    return channel / 12.92 if channel < .04045 else ((channel + .055) / 1.055) ** 2.4


def rgb(hex_color):
    return tuple(int(hex_color[offset:offset + 2], 16) / 255 for offset in (0, 2, 4))


def stock_image(name, channels, family):
    """Bake repeatable paper fibres and mottling into an embedded colour texture."""
    size = 256
    rng = random.Random(939 if family == "paper" else 206)
    fibres = [0.0] * (size * size)
    for _ in range(1100 if family == "paper" else 720):
        x, y = rng.randrange(size), rng.randrange(size)
        length, density = rng.randint(2, 13), rng.uniform(-.063, .038)
        rise = rng.choice((-.35, -.15, .15, .35))
        for step in range(length):
            index = ((y + round(step * rise)) % size) * size + (x + step) % size
            fibres[index] += density * math.sin(math.pi * (step + 1) / (length + 1))
    pixels = array("f")
    for y in range(size):
        for x in range(size):
            grain = rng.gauss(0, .014) + fibres[y * size + x]
            grain += .011 * math.sin(math.tau * (3 * x + 2 * y) / size)
            grain += .006 * math.cos(math.tau * (x - 4 * y) / size)
            pixels.extend(max(0, min(1, channel * (1 + grain))) for channel in channels)
            pixels.append(1)
    image = bpy.data.images.new(name, width=size, height=size, alpha=False)
    image.colorspace_settings.name = "sRGB"
    image.pixels.foreach_set(pixels)
    image.update()
    image.pack()
    return image


def make_materials():
    materials = {}
    for key, (name, color, stock, roughness) in PALETTE.items():
        channels = rgb(color)
        rgba = (*map(linear, channels), 1.0)
        mat = bpy.data.materials.new(name)
        mat.diffuse_color = rgba
        if mat.node_tree is None:
            mat.use_nodes = True
        nodes = mat.node_tree.nodes
        shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
        shader.inputs["Base Color"].default_value = rgba
        shader.inputs["Roughness"].default_value = roughness
        if stock:
            texture = nodes.new("ShaderNodeTexImage")
            texture.label = "Packed paper fibres"
            texture.image = stock_image(f"{name} texture", channels, stock)
            texture.location = (-340, 220)
            mat.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
        materials[key] = mat
    return materials


def create_collection(name, parent):
    collection = bpy.data.collections.new(name)
    parent.children.link(collection)
    return collection


class MeshBatch:
    """Build planar card pieces and preserve named, shared materials."""

    def __init__(self, name):
        self.name = name
        self.points = {}
        self.vertices = []
        self.faces = []
        self.surface = []

    def face(self, points, material):
        indices = []
        for point in points:
            key = tuple(round(float(v), 6) for v in point)
            if key not in self.points:
                self.points[key] = len(self.vertices)
                self.vertices.append(key)
            index = self.points[key]
            if index not in indices:
                indices.append(index)
        if len(indices) > 2:
            self.faces.append(tuple(indices))
            self.surface.append(material)

    def band(self, base, cap, material):
        for i in range(len(base)):
            j = (i + 1) % len(base)
            self.face((base[i], base[j], cap[j], cap[i]), material)

    def solid(self, profile, extrusion, material, side=None):
        direction = Vector(extrusion)
        base = [Vector(point) for point in profile]
        if (base[1] - base[0]).cross(base[2] - base[1]).dot(direction) < 0:
            base.reverse()
        cap = [point + direction for point in base]
        self.face(reversed(base), side or material)
        self.band(base, cap, side or material)
        self.face(cap, material)

    def box(self, x, y, z, width, depth, height, material):
        self.solid(ring(rect(x, y, width, depth), z), (0, 0, height), material)

    def tube(self, start, end, bottom, top, material, sides=8):
        a, b = Vector(start), Vector(end)
        rotation = (b - a).to_track_quat("Z", "Y")
        radial = [
            rotation @ Vector((math.cos(i * math.tau / sides), math.sin(i * math.tau / sides), 0))
            for i in range(sides)
        ]
        base = [a + v * bottom for v in radial]
        cap = [b + v * top for v in radial]
        self.face(reversed(base), material)
        self.band(base, cap, material)
        self.face(cap, material)

    def extend(self, other):
        for indices, material in zip(other.faces, other.surface):
            self.face((other.vertices[i] for i in indices), material)

    def object(self, collection, materials):
        mesh = bpy.data.meshes.new(self.name + " mesh")
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        indices = {}
        for name in dict.fromkeys(self.surface):
            indices[name] = len(mesh.materials)
            mesh.materials.append(materials[name])
        uv_coordinates = array("f")
        for polygon, name in zip(mesh.polygons, self.surface):
            polygon.material_index = indices[name]
            normal = polygon.normal
            drop = max(range(3), key=lambda axis: abs(normal[axis]))
            u, v = ((1, 2), (0, 2), (0, 1))[drop]
            for vertex in polygon.vertices:
                p = self.vertices[vertex]
                uv_coordinates.extend((p[u] / 3.2, p[v] / 3.2))
        uv = mesh.uv_layers.new(name="Paper stock UV")
        uv.uv.foreach_set("vector", uv_coordinates)
        item = bpy.data.objects.new(self.name, mesh)
        collection.objects.link(item)
        return item


def rect(x, y, width, depth, clip=0):
    left, right = x - width / 2, x + width / 2
    front, back = y - depth / 2, y + depth / 2
    if clip == 0:
        return [(left, front), (right, front), (right, back), (left, back)]
    return [
        (left + clip, front), (right - clip, front), (right, front + clip),
        (right, back - clip), (right - clip, back), (left + clip, back),
        (left, back - clip), (left, front + clip),
    ]


def ring(points, z):
    return [(x, y, z) for x, y in points]


def offset_outline(points, margin):
    outline = []
    for i, point in enumerate(points):
        previous = Vector(point) - Vector(points[i - 1])
        following = Vector(points[(i + 1) % len(points)]) - Vector(point)
        a = Vector((previous.y, -previous.x)).normalized()
        b = Vector((following.y, -following.x)).normalized()
        outline.append(tuple(Vector(point) + (a + b) * (margin / (1 + a.dot(b)))))
    return outline


def layered_edge(batch, points, profile):
    """Extrude joined courses around the convex and concave facade corners."""
    layers = [(ring(offset_outline(points, margin), z), material) for z, margin, material in profile]
    for (base, _), (top, material) in zip(layers, layers[1:]):
        batch.band(base, top, material)


class Facade:
    def __init__(self, a, b):
        self.origin = Vector(a)
        direction = Vector(b) - self.origin
        self.length = direction.length
        self.axis = direction / self.length
        self.normal = Vector((self.axis.y, -self.axis.x))

    def point(self, u, z, depth=0):
        x, y = self.origin + self.axis * u + self.normal * depth
        return (x, y, z)

    def path(self, left, right, low, high, depth=0):
        return [self.point(u, z, depth) for u, z in
                ((left, low), (right, low), (right, high), (left, high))]

    def panel(self, batch, left, right, low, high, depth, material):
        if right > left + .0001 and high > low + .0001:
            batch.face(self.path(left, right, low, high, depth), material)

    def block(self, batch, left, right, low, high, back, front, material, cut=None):
        batch.solid(self.path(left, right, low, high, back),
                    (*(self.normal * (front - back)), 0), material, cut)


def window(batch, face, left, right, low, high, variation):
    # The wall ends at the opening. The bevel, jamb and sash occupy three depths.
    cut = face.path(left + .055, right - .055, low + .055, high - .055, -.085)
    jamb = face.path(left + .074, right - .074, low + .074, high - .074, -.335)
    inner = face.path(left + .17, right - .17, low + .17, high - .17, -.335)
    batch.band(face.path(left, right, low, high), cut, "edge")
    batch.band(cut, jamb, "kraft")
    batch.band(jamb, inner, "ink")
    middle = (left + right) * .5
    transom = high - .54
    pane = "glass_light" if variation % 5 == 1 else "glass"
    face.panel(batch, left + .17, right - .17, low + .17, high - .17, -.342, pane)
    face.panel(batch, left + .17, right - .17, transom + .038, high - .17, -.332, "glass_light")
    face.panel(batch, middle - .037, middle + .037, low + .17, transom, -.299, "ink")
    face.panel(batch, left + .17, right - .17, transom - .036, transom + .036, -.298, "ink")
    if variation % 7 == 3:
        face.panel(batch, left + .19, middle - .043, transom - .15, transom - .043, -.323, "ivory")
    face.block(batch, left - .098, right + .098, low - .104, low - .005, -.10, .158, "edge", "kraft")
    face.panel(batch, left - .045, right + .045, high + .008, high + .112, .020, "ivory")


def arched_opening(walls, detail, face, center, low, top, width, tall):
    radius = width * .5
    spring = top - radius
    arch = [(center + radius * math.cos(i * math.pi / 12),
             spring + radius * math.sin(i * math.pi / 12)) for i in range(13)]
    left, right = center - radius, center + radius
    face.panel(walls, 0, left, low, tall, 0, "ivory")
    face.panel(walls, right, face.length, low, tall, 0, "ivory")
    for (a, az), (b, bz) in zip(arch, arch[1:]):
        walls.face((face.point(b, bz), face.point(a, az), face.point(a, tall), face.point(b, tall)), "ivory")
    outline = [(left, low), (right, low), *arch]
    jamb = [face.point(u, z, -.39) for u, z in outline]
    detail.band([face.point(u, z) for u, z in outline], jamb, "brick")
    detail.face(jamb, "ink")
    face.panel(detail, left + .15, right - .15, low + .14, spring - .102, -.365, "glass")
    for x in (left + .21, center, right - .21):
        face.panel(detail, x - .066, x + .066, low + .09, spring - .08, -.337, "ink")
    face.panel(detail, left + .1, right - .1, spring - .151, spring - .05, -.314, "edge")
    transom = [(center, spring - .034), *[(center + (u - center) * .88, spring + (z - spring) * .81) for u, z in arch]]
    detail.face([face.point(u, z, -.347) for u, z in transom], "glass_light")
    for x in (center - .115, center + .115):
        face.block(detail, x - .031, x + .031, low + .55, low + .86, -.32, -.225, "edge")
    for i in range(12):
        a, b = i * math.pi / 12 + .019, (i + 1) * math.pi / 12 - .019
        outer = radius + (.265 if i in (5, 6) else .187)
        profile = [
            face.point(center + r * math.cos(t), spring + r * math.sin(t), .012)
            for r, t in ((radius + .012, a), (outer, a), (outer, b), (radius + .012, b))
        ]
        detail.solid(profile, (*(face.normal * .064), 0), "edge", "kraft")


def rear_door(batch, face, left, right, low, top):
    cut = face.path(left, right, low, top, -.32)
    batch.band(face.path(left, right, low, top), cut, "kraft")
    batch.face(cut, "ink")
    center = (left + right) * .5
    for a, b in ((left + .15, center - .048), (center + .048, right - .15)):
        face.panel(batch, a, b, low + .76, top - .18, -.303, "glass")
        face.panel(batch, a, b, low + .18, low + .59, -.303, "glass_light")
    for x in (center - .14, center + .14):
        face.block(batch, x - .036, x + .036, low + .89, low + 1.14, -.28, -.198, "edge")


def facades(structure, windows, courses, entry):
    counts = [3, 0, 3, 0, 2, 0, 3, 0, 3, 6, 3, 0, 9, 0, 3, 6]
    for i, point in enumerate(OUTLINE):
        face = Facade(point, OUTLINE[(i + 1) % len(OUTLINE)])
        wall = "honey" if i in (0, 8, 9, 10, 14, 15) else "ivory"
        for floor in range(4):
            low = FLOOR + floor * STOREY
            high = low + STOREY
            if i == 4 and floor == 0:
                arched_opening(structure, entry, face, face.length / 2, low, 3.60, 3.27, high)
                continue
            top, sill = low + 2.28, low + .65
            spans = [(face.length * (n + .5) / counts[i], 1.60) for n in range(counts[i])]
            if i == 4:
                spans = [(face.length * .29, 1.75), (face.length * .71, 1.75)]
            has_rear_door = i == 12 and floor == 0
            if has_rear_door:
                center = spans[4][0]
                spans[4] = (center, 2.18)
                face.panel(structure, 0, center - 1.09, low, sill, 0, wall)
                face.panel(structure, center + 1.09, face.length, low, sill, 0, wall)
            else:
                face.panel(structure, 0, face.length, low, sill, 0, wall)
            face.panel(structure, 0, face.length, top, high, 0, wall)
            position = 0
            for n, (center, width) in enumerate(spans):
                left, right = center - width / 2, center + width / 2
                face.panel(structure, position, left, sill, top, 0, wall)
                if has_rear_door and n == 4:
                    rear_door(entry, face, left, right, low, top)
                else:
                    window(windows, face, left, right, sill, top, i * 19 + n * 3 + floor)
                position = right
            face.panel(structure, position, face.length, sill, top, 0, wall)

        if face.length > 4:
            for u in (.245, face.length - .245):
                for floor in range(4):
                    z = FLOOR + floor * STOREY + .16
                    face.block(courses, u - .17, u + .17, z, z + 2.73, -.002, .066, "ivory", "kraft")
                    face.block(courses, u - .21, u + .21, z + 2.52, z + 2.69, .046, .107, "edge")
            for n in range(1, math.ceil(face.length / 1.29)):
                u = n * face.length / math.ceil(face.length / 1.29)
                face.block(courses, u - .075, u + .075, WALL_TOP - .26, WALL_TOP - .055, .02, .255, "kraft")

    structure.solid(ring(offset_outline(OUTLINE, .245), 0), (0, 0, .91), "stone", "stone")
    layered_edge(courses, OUTLINE, [
        (.02, .25, "kraft"), (.14, .25, "kraft"), (.15, .263, "edge"),
        (.23, .263, "edge"), (.25, .249, "brick"), (.33, .249, "brick"),
    ])
    for z in [FLOOR + n * STOREY for n in range(4)]:
        base_margin = .251 if z == FLOOR else .005
        layered_edge(courses, OUTLINE, [
            (z - .107, base_margin, "brick"), (z - .105, .269, "kraft"),
            (z - .031, .276, "kraft"), (z + .012, .33, "edge"),
            (z + .087, .33, "edge"), (z + .112, .024, "ivory"),
        ])
    layered_edge(courses, OUTLINE, [
        (WALL_TOP - .09, .005, "brick"), (WALL_TOP - .07, .30, "kraft"),
        (WALL_TOP + .03, .30, "kraft"), (WALL_TOP + .06, .41, "edge"),
        (WALL_TOP + .19, .41, "edge"), (WALL_TOP + .21, .07, "ivory"),
    ])


def tiled_slope(batch, a, b, c, d, rows, rng):
    a, b, c, d = map(Vector, (a, b, c, d))
    batch.face((a, b, c, d), "terra_deep")
    normal = (b - a).cross(d - a).normalized()

    def slope(u, v):
        return a.lerp(d, v).lerp(b.lerp(c, v), u)

    for row in range(rows):
        low = row / rows
        high = min(1, (row + 1.075) / rows)
        length = (slope(1, low) - slope(0, low)).length
        count = max(1, round(length / .93))
        seam = min(.023 / max(length, .045), .14 / count)
        shift = .5 if row % 2 and count > 1 else 0
        dividers = [0, *[(i + shift) / count for i in range(1, count)], 1]
        for u, v in zip(dividers, dividers[1:]):
            x0, x1 = u + seam * .55, v - seam * .55
            lip = normal * (.064 + rng.uniform(0, .01))
            upper = normal * .027
            bottom_left = slope(x0, low)
            bottom_right = slope(x1, low)
            color = rng.choices(("terra", "terra_light", "terra_deep"), (90, 8, 2))[0]
            batch.face((bottom_left + lip, bottom_right + lip, slope(x1, high) + upper, slope(x0, high) + upper),
                       color)
            batch.face((bottom_left, bottom_right, bottom_right + lip, bottom_left + lip), "terra_deep")


def hipped_roof(batch, x, y, width, depth, base, peak, rng):
    corners = ring(rect(x, y, width, depth), base)
    if width >= depth:
        delta = width / 2 - depth * .36
        a, b = (x - delta, y, peak), (x + delta, y, peak)
        ridge = [a, b, b, a]
    else:
        delta = depth / 2 - width * .40
        a, b = (x, y - delta, peak), (x, y + delta, peak)
        ridge = [a, a, b, b]
    batch.solid(ring(rect(x, y, width, depth), base - .09), (0, 0, .09), "terra_deep")
    batch.solid(ring(rect(x, y, width - .09, depth - .09), base - .166), (0, 0, .075), "edge")
    for i in range(4):
        j = (i + 1) % 4
        tiled_slope(batch, corners[i], corners[j], ridge[j], ridge[i], 8 if width > 12 else 6, rng)
    batch.tube(Vector(a) + Vector((0, 0, .058)), Vector(b) + Vector((0, 0, .058)), .117, .117, "terra_light")
    for i, corner in enumerate(corners):
        batch.tube(Vector(corner) + Vector((0, 0, .034)), Vector(ridge[i]) + Vector((0, 0, .034)),
                   .071, .093, "terra")


def gable(batch, x, front, back, width, base, high, rear_high, rng, rows=6):
    left, right = x - width / 2, x + width / 2
    # Lower the rear eaves by the same amount as the ridge so tiles stay on planar slopes.
    rear_base = base + rear_high - high
    a, b = (left, front, base), (right, front, base)
    c, d = (right, back, rear_base), (left, back, rear_base)
    r, s = (x, front, high), (x, back, rear_high)
    tiled_slope(batch, b, c, s, r, rows, rng)
    tiled_slope(batch, d, a, r, s, rows, rng)
    batch.face((a, b, r), "ivory")
    batch.face((c, d, s), "ivory")
    batch.face((d, c, b, a), "kraft")
    batch.tube(Vector(r) + Vector((0, 0, .059)), Vector(s) + Vector((0, 0, .059)),
               .108, .11, "terra_light", 6)
    for eave in (a, b):
        batch.tube(Vector(eave) + Vector((0, -.026, -.025)), Vector(r) + Vector((0, -.026, -.025)),
                   .089, .089, "edge", 6)


def lettering(batch, collection, name, front, x, y, z, size, material):
    font = bpy.data.curves.new("Built-in lettering", "FONT")
    font.body = name
    font.align_x = "CENTER"
    font.align_y = "CENTER"
    font.size = size
    font.space_character = 1.13
    font.extrude = .003
    font.resolution_u = 5
    text_object = bpy.data.objects.new("Lettering source", font)
    collection.objects.link(text_object)
    yaw = 0 if front else math.pi
    text_object.matrix_world = (Matrix.Translation((x, y, z))
                                @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X"))
    bpy.context.view_layer.update()
    evaluated = text_object.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh = evaluated.to_mesh()
    for face in mesh.polygons:
        batch.face([text_object.matrix_world @ mesh.vertices[index].co for index in face.vertices], material)
    evaluated.to_mesh_clear()
    bpy.data.objects.remove(text_object, do_unlink=True)
    bpy.data.curves.remove(font)


def portico(entry, roof, collection, rng):
    for n in range(4):
        front = -11.08 + n * .36
        depth = -6.94 - front
        z = n * .227
        shape = rect(0, front + depth / 2, 6.79, depth, .112)
        entry.solid(ring(shape, z), (0, 0, .190), "stone", "kraft")
        entry.solid(ring(offset_outline(shape, .022), z + .19), (0, 0, .037), "edge")
    entry.box(0, -8.23, .908, 6.72, 2.53, .065, "ivory")
    for x in (-2.83, -1.98, 1.98, 2.83):
        y = -9.21
        entry.box(x, y, .971, .74, .74, .107, "kraft")
        entry.box(x, y, 1.078, .68, .68, .125, "edge")
        entry.tube((x, y, 1.20), (x, y, 1.33), .35, .277, "ivory", 8)
        entry.tube((x, y, 1.33), (x, y, 3.58), .265, .218, "edge", 8)
        entry.tube((x, y, 3.58), (x, y, 3.72), .23, .32, "kraft", 8)
        entry.box(x, y, 3.72, .667, .667, .164, "ivory")
    for z, width, depth, height, mat in [
        (3.88, 6.39, 2.845, .154, "kraft"), (4.03, 6.63, 3.06, .12, "edge"),
        (4.15, 6.51, 2.93, .44, "ivory"), (4.59, 6.75, 3.13, .095, "kraft"),
        (4.69, 6.91, 3.27, .102, "edge"),
    ]:
        entry.box(0, -8.265, z, width, depth, height, mat)
    entry.box(0, -9.75, 4.223, 4.06, .105, .324, "edge")
    lettering(entry, collection, "SOUTH COURT", True, 0, -9.811, 4.386, .442, "ink")
    gable(roof, 0, -9.96, -6.92, 7.05, 4.79, 5.72, 5.38, rng, rows=4)

    for n in range(4):
        depth = 1.62 - .29 * n
        entry.box(0, 6.97 + depth / 2, n * .227, 3.68, depth, .226, "stone")
        entry.box(0, 6.97 + depth, .180 + n * .227, 3.73, .084, .046, "edge")
    entry.box(0, 7.43, 3.335, 3.77, 1.28, .17, "kraft")
    entry.box(0, 7.43, 3.50, 3.91, 1.37, .09, "edge")
    entry.box(0, 7.43, 3.59, 3.84, 1.31, .12, "terra")
    lettering(entry, collection, "NORTH ENTRY", False, 0, 8.077, 3.397, .207, "edge")

    for x in (-17.91, -12.12, 12.12, 17.91):
        entry.tube((x, 5.88, .47), (x, 5.88, 12.87), .079, .083, "brick", 6)
        for z in (1.21, 4.48, 7.58, 10.66):
            entry.tube((x, 5.88, z), (x, 5.88, z + .083), .101, .101, "kraft", 6)


def building(collection, rng):
    structure = MeshBatch("Wall surfaces and plinth")
    courses = MeshBatch("Layered seams and pilasters")
    windows = MeshBatch("Recessed windows and sills")
    roofs = MeshBatch("Folded and tiled roofs")
    entry = MeshBatch("Porticos, entries and signage")
    facades(structure, windows, courses, entry)
    hipped_roof(roofs, 0, .39, 24.24, 14.33, 13.245, 15.93, rng)
    for x in (-15.15, 15.15):
        hipped_roof(roofs, x, -1.235, 8.19, 15.04, 13.197, 15.37, rng)
    gable(roofs, 0, -7.57, -2.58, 7.73, 13.19, 15.88, 14.70, rng)
    entry.tube((0, -7.60, 14.18), (0, -7.69, 14.18), .425, .425, "edge", 12)
    entry.tube((0, -7.69, 14.18), (0, -7.723, 14.18), .319, .319, "ink", 12)
    for z in (13.99, 14.12, 14.25, 14.38):
        opening = math.sqrt(.305 ** 2 - (z - 14.18) ** 2)
        entry.box(0, -7.737, z, opening * 2, .077, .03, "kraft")
    for x in (-6.88, 6.88):
        # The rear wall is lower, following the dormer's sloped eave.
        roofs.solid([
            (x - .80, -5.685, 13.70), (x - .80, -4.075, 13.70),
            (x - .80, -4.075, 14.15), (x - .80, -5.685, 14.60),
        ], (1.60, 0, 0), "ivory")
        gable(roofs, x, -5.76, -3.9, 1.88, 14.63, 15.33, 14.81, rng, rows=4)
        entry.box(x, -5.704, 13.92, 1.14, .060, .53, "edge")
        entry.box(x, -5.749, 13.98, .93, .052, .41, "ink")
        for z in (14.033, 14.151, 14.269):
            entry.box(x, -5.785, z, .858, .071, .037, "glass")
    portico(entry, roofs, collection, rng)
    return (structure, courses, windows, roofs, entry)


def contains(points, x, y):
    inside = False
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        if (ay > y) != (by > y) and x < ax + (bx - ax) * (y - ay) / (by - ay):
            inside = not inside
    return inside


PHI = (1 + math.sqrt(5)) / 2
FOLIAGE_POINTS = [
    (-1, PHI, 0), (1, PHI, 0), (-1, -PHI, 0), (1, -PHI, 0),
    (0, -1, PHI), (0, 1, PHI), (0, -1, -PHI), (0, 1, -PHI),
    (PHI, 0, -1), (PHI, 0, 1), (-PHI, 0, -1), (-PHI, 0, 1),
]
FOLIAGE_FACES = [
    (0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11),
    (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
    (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9),
    (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1),
]


def folded_crown(batch, x, y, z, width, depth, height, colors, rng):
    yaw = rng.uniform(0, math.tau)
    c, s = math.cos(yaw), math.sin(yaw)
    points = []
    for vx, vy, vz in FOLIAGE_POINTS:
        radius = rng.uniform(.46, .56)
        points.append((x + (c * vx - s * vy) * width * radius,
                       y + (s * vx + c * vy) * depth * radius,
                       z + vz * height * radius))
    for ids in FOLIAGE_FACES:
        batch.face([points[i] for i in ids], rng.choices(colors, (7, 3, 1))[0])


def planter(hardscape, planting, x, y, width, depth, rng, tree=False):
    sill = rect(x, y, width, depth, .24)
    hardscape.solid(ring(sill, .181), (0, 0, .41), "kraft", "stone")
    rim = offset_outline(sill, .074)
    inner = offset_outline(sill, -.158)
    hardscape.band(ring(sill, .569), ring(rim, .594), "kraft")
    hardscape.band(ring(rim, .594), ring(rim, .695), "edge")
    hardscape.band(ring(rim, .695), ring(inner, .695), "ivory")
    hardscape.band(ring(inner, .695), ring(inner, .553), "edge")
    planting.face(ring(inner, .553), "moss")
    count = max(3, int(width / 1.45))
    for n in range(count):
        px = x + (n - (count - 1) / 2) * width / count
        py = y + rng.uniform(-.19, .19) * depth
        foliage = (.75, .55, .55) if tree else (.98, .69, .77)
        folded_crown(planting, px, py, .74, *foliage, ("moss", "sage", "lime"), rng)
        for shift in (-.19, .20):
            stem = Vector((px + shift, py - .27, .81 + rng.uniform(.10, .30)))
            color = rng.choice(("petal", "petal", "edge", "terra_light"))
            for petal in range(5):
                angle = math.tau * petal / 5
                a = stem + Vector((math.cos(angle) * .14, math.sin(angle) * .14, .022))
                b = stem + Vector((math.cos(angle + .41) * .181, math.sin(angle + .41) * .181, .083))
                c = stem + Vector((math.cos(angle + .83) * .15, math.sin(angle + .83) * .15, .04))
                planting.face((stem, a, b, c), color)
    if tree:
        trunk = Vector((x, y + .14, 3.21))
        planting.tube((x - .13, y, .58), trunk, .247, .135, "brick", 7)
        for dx, dy, z in ((.83, -.29, 3.67), (-.68, .42, 3.94), (.18, .62, 4.04)):
            branch = (x + dx, y + dy, z)
            planting.tube(trunk - Vector((0, 0, .59)), branch, .114, .065, "kraft", 6)
            folded_crown(planting, *branch, 1.71, 1.50, 1.55, ("sage", "moss", "lime"), rng)
        folded_crown(planting, x - .19, y + .18, 4.65, 1.50, 1.37, 1.48,
                     ("sage", "lime", "moss"), rng)


def bench(batch, x, y):
    for side in (-1, 1):
        px = x + side * 1.02
        for py in (y - .29, y + .29):
            batch.box(px, py, .184, .145, .146, .555, "ink")
        batch.box(px, y, .71, .147, .76, .102, "ink")
        batch.box(px, y + .343, .72, .112, .129, .747, "ink")
        batch.box(px, y + .034, .93, .13, .631, .078, "ink")
    for n in range(4):
        batch.box(x, y - .265 + n * .175, .782, 2.735, .143, .084, "brick")
    for z in (1.10, 1.264, 1.428):
        batch.box(x, y + .337, z, 2.70, .090, .123, "brick")


def plaza(rng):
    paving = MeshBatch("Cut-paper paving and edging")
    hardscape = MeshBatch("Planter walls and timber benches")
    planting = MeshBatch("Folded trees, shrubs and flowers")
    outline = [
        (-17.78, -21.1), (17.78, -21.1), (18.58, -20.30), (18.58, -9.13),
        (17.78, -8.33), (3.54, -8.33), (3.54, -11.08), (-3.54, -11.08),
        (-3.54, -8.33), (-17.78, -8.33), (-18.58, -9.13), (-18.58, -20.30),
    ]
    paving.solid(ring(outline, 0), (0, 0, .093), "kraft")
    paving.solid(ring(offset_outline(outline, -.038), .093), (0, 0, .063), "stone", "edge")
    for row in range(15):
        y = -20.65 + row * .856
        for column in range(31):
            x = -18.17 + column * 1.22 + (.61 if row % 2 else 0)
            tile = rect(x, y, 1.182, .821)
            if not all(contains(outline, tx, ty) for tx, ty in tile):
                continue
            if abs(x) < 3.25:
                color = rng.choices(("ivory", "stone", "edge"), (13, 1, 1))[0]
            else:
                color = rng.choices(("stone", "ivory"), (21, 1))[0]
            paving.face(ring(tile, .181), color)
    for x in (-3.29, 3.29):
        paving.box(x, -16.09, .181, .172, 9.97, .018, "terra_light")
    for side in (-1, 1):
        planter(hardscape, planting, side * 12.83, -13.40, 7.39, 2.88, rng, tree=True)
        planter(hardscape, planting, side * 6.70, -17.41, 3.83, 1.72, rng)
        planter(hardscape, planting, side * 8.54, -9.53, 5.72, 1.23, rng)
        bench(hardscape, side * 12.79, -16.95)
        for x in (side * 4.32, side * 16.74):
            y = -11.42 if abs(x) < 5 else -17.64
            hardscape.box(x, y, .181, .392, .392, .13, "stone")
            hardscape.tube((x, y, .303), (x, y, 2.87), .073, .056, "ink", 6)
            hardscape.box(x, y, 2.827, .494, .365, .279, "edge")
            hardscape.box(x, y, 3.106, .544, .413, .123, "ink")
    return paving, hardscape, planting


def area_light(collection, name, position, target, color, energy, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.color = color
    data.shape = "DISK"
    data.size = size
    light = bpy.data.objects.new(name, data)
    collection.objects.link(light)
    light.location = position
    light.rotation_euler = (Vector(target) - light.location).to_track_quat("-Z", "Y").to_euler()


def preview_camera(collection, name, direction, points, orthographic=False):
    data = bpy.data.cameras.new(name)
    data.lens = 62
    data.sensor_width = 36
    data.clip_end = 500
    camera = bpy.data.objects.new(name, data)
    collection.objects.link(camera)
    rotation = (-Vector(direction)).to_track_quat("-Z", "Y")
    project = rotation.inverted()
    coordinates = [project @ Vector(point) for point in points]
    low = Vector(tuple(min(point[i] for point in coordinates) for i in range(3)))
    high = Vector(tuple(max(point[i] for point in coordinates) for i in range(3)))
    center = (low + high) / 2
    center.y -= .46  # Include the shadows in front of the terrace.
    aspect = 1600 / 1200
    if orthographic:
        data.type = "ORTHO"
        data.ortho_scale = max((high.x - low.x) / .865, (high.y - low.y) * aspect / .83)
        distance = 85
    else:
        tangent = data.sensor_width / (2 * data.lens)
        distance = max(point.z - center.z + max(
            abs(point.x - center.x) / (tangent * .87),
            abs(point.y - center.y) * aspect / (tangent * .835),
        ) for point in coordinates)
    camera.rotation_euler = rotation.to_euler()
    camera.location = rotation @ (center + Vector((0, 0, distance)))
    return camera


def studio(scene, groups, collection):
    backdrop = bpy.data.materials.new("Warm neutral studio surface")
    backdrop.diffuse_color = (*map(linear, rgb("c5c1b5")), 1)
    if backdrop.node_tree is None:
        backdrop.use_nodes = True
    shader = next(node for node in backdrop.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = backdrop.diffuse_color
    shader.inputs["Roughness"].default_value = .95
    mesh = bpy.data.meshes.new("Studio surface mesh")
    mesh.from_pydata(ring(rect(0, 0, 340, 340), -.015), [], [(0, 1, 2, 3)])
    mesh.materials.append(backdrop)
    ground = bpy.data.objects.new("Studio surface", mesh)
    collection.objects.link(ground)
    ground.hide_select = True
    world = bpy.data.worlds.new("Soft daylight")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (.56, .63, .72, 1)
    background.inputs["Strength"].default_value = .35
    area_light(collection, "Soft afternoon key", (-25, -31, 38), (0, -4, 4), (1, .89, .75), 41000, 23)
    area_light(collection, "Cool sky fill", (31, -14, 24), (0, 0, 5), (.83, .94, 1), 14000, 22)
    area_light(collection, "Rear softbox", (9, 28, 31), (0, -1, 4), (1, .95, .86), 28000, 20)
    vertices = [point for group in groups for batch in group for point in batch.vertices]
    return {
        "front": preview_camera(collection, "Front elevation", (0, -1, .205), vertices, True),
        "perspective": preview_camera(collection, "Front perspective", (.78, -1, .61), vertices),
        "rear": preview_camera(collection, "Rear perspective", (-.79, 1, .60), vertices),
    }


def render_settings(scene, draft):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 12 if draft else 40
    scene.cycles.adaptive_threshold = .045 if draft else .032
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 56 if draft else 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = .08


def inspect_glb(path):
    with path.open("rb") as handle:
        magic, version, byte_length = struct.unpack("<4sII", handle.read(12))
        json_size, json_type = struct.unpack("<I4s", handle.read(8))
        document = json.loads(handle.read(json_size))
    assert (magic, version, byte_length, json_type) == (b"glTF", 2, path.stat().st_size, b"JSON")
    roots = document["scenes"][document.get("scene", 0)]["nodes"]
    objects = {document["nodes"][index]["name"]: document["nodes"][index] for index in roots}
    assert set(objects) == {"TeachingBuilding", "FrontPlaza"}
    assert all("bufferView" in image for image in document.get("images", []))
    assert all("uri" not in buffer for buffer in document["buffers"])
    accessors = document["accessors"]
    totals = {}
    for name, node in objects.items():
        assert "matrix" not in node
        assert node.get("translation", [0, 0, 0]) == [0, 0, 0]
        primitives = document["meshes"][node["mesh"]]["primitives"]
        positions = [accessors[p["attributes"]["POSITION"]] for p in primitives]
        low = [min(a["min"][i] for a in positions) for i in range(3)]
        high = [max(a["max"][i] for a in positions) for i in range(3)]
        assert abs(low[1]) < 1e-5 and high[2] > 0
        totals[name] = {
            "triangles": sum(accessors[p["indices"]]["count"] // 3 for p in primitives),
            "primitives": len(primitives),
            "bounds_min": [round(value, 3) for value in low],
            "bounds_max": [round(value, 3) for value in high],
            "size_xyz": [round(b - a, 3) for a, b in zip(low, high)],
        }
    return {
        "glb_bytes": byte_length,
        "materials": len(document["materials"]),
        "textures": len(document.get("images", [])),
        "modules": totals,
        "triangles": sum(item["triangles"] for item in totals.values()),
    }


def export_asset(scene, modules, materials, path):
    export_group = create_collection("Temporary export", scene.collection)
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    for name, batches in modules.items():
        merged = MeshBatch(name)
        for batch in batches:
            merged.extend(batch)
        obj = merged.object(export_group, materials)
        obj["units"] = "meters"
        obj["front_blender"] = "-Y"
        obj.select_set(True)
    result = bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True,
                                      export_yup=True, export_cameras=False, export_lights=False,
                                      export_extras=True)
    if "FINISHED" not in result:
        raise RuntimeError("GLB export failed")
    for obj in list(export_group.objects):
        mesh = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)
    bpy.data.collections.remove(export_group)
    print("PILOT_ASSET " + json.dumps(inspect_glb(path)), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--draft", action="store_true", help="Render a quick front perspective only.")
    parser.add_argument("--camera", choices=("front", "perspective", "rear"), help="Render one selected camera.")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    destination = args.output_dir.resolve()
    destination.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "South Court teaching building"
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "METERS"
    materials = make_materials()
    teaching = create_collection("TeachingBuilding", scene.collection)
    terrace = create_collection("FrontPlaza", scene.collection)
    stage = create_collection("Studio Render Only", scene.collection)
    modules = {
        "TeachingBuilding": building(teaching, random.Random(3821)),
        "FrontPlaza": plaza(random.Random(7193)),
    }
    for group in (teaching, terrace):
        for batch in modules[group.name]:
            batch.object(group, materials)
    cameras = studio(scene, modules.values(), stage)
    render_settings(scene, args.draft)
    scene.camera = cameras["perspective"]
    scene.render.filepath = "//preview_perspective.png"
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.clip_end = 500
                area.spaces.active.shading.color_type = "MATERIAL"
                area.spaces.active.region_3d.view_perspective = "CAMERA"

    if not args.draft:
        export_asset(scene, modules, materials, destination / "teaching_building.glb")
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(destination / "teaching_building.blend"), compress=True)

    views = (args.camera,) if args.camera else ("perspective",) if args.draft else ("perspective", "front", "rear")
    for name in views:
        scene.camera = cameras[name]
        scene.render.filepath = str(destination / f"preview_{name}.png")
        bpy.ops.render.render(write_still=True)
        print(f"PILOT_RENDER {name} {scene.render.filepath}", flush=True)


if __name__ == "__main__":
    main()
