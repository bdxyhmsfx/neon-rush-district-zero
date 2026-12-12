"""Shared card geometry, palette atlas and asset contracts for the campus kit."""

import random
import sys
from array import array
from dataclasses import dataclass, field
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

PILOT = Path(__file__).resolve().parents[2] / "pilot"
sys.path.insert(0, str(PILOT))
from build_teaching_building import MeshBatch, area_light, create_collection, linear, rect, rgb, ring


PALETTE = {
    "ivory": "f0e3c9", "edge": "fff1d8", "kraft": "c7a77b", "pavement": "e6d2ad",
    "stone": "d2c1a4", "sand": "dcc09a", "clay": "b9684e", "clay_light": "d98a6a",
    "clay_dark": "a45a44", "wood": "a47c54", "wood_light": "bb9369", "wood_dark": "795a41",
    "bark": "86664a", "bark_edge": "ba9468", "earth": "77694c", "dark": "414a41",
    "deep": "466b50", "leaf": "567e59", "olive": "759760", "grass": "91b373",
    "sage": "b2c98d", "mint": "c4d699", "underleaf": "6e946f", "verge": "809f68",
    "gold": "e8bd62", "ochre": "c99138", "butter": "f6db8b", "gold_edge": "f2cb73",
    "rose": "d58c91", "pink": "e9a7ae", "blush": "f3c0c3", "mauve": "af6b82",
    "lilac": "c5abd2", "lavender": "a48db8", "cream": "fbebcf", "pollen": "d89e50",
    "metal": "547f65", "metal_light": "789d81", "ink": "355048", "frost": "f5edcf",
    "label": "f8efd8", "blue": "87a6a5", "teal": "5d8481", "asphalt": "a79886",
}

TILE = 64
ATLAS = 512
SLOTS = {name: (i % 8, i // 8) for i, name in enumerate(PALETTE)}


def shader(color, name, roughness=.91):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*map(linear, rgb(color)), 1)
    if mat.node_tree is None:
        mat.use_nodes = True
    node = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Base Color"].default_value = mat.diffuse_color
    node.inputs["Roughness"].default_value = roughness
    return mat, node


def paper_atlas():
    """Pack all swatches with gutters and short, pale fibres into one texture."""
    rng = random.Random(76112)
    pixels = array("f", [1]) * (ATLAS * ATLAS * 4)
    for name, (column, row) in SLOTS.items():
        tint = rgb(PALETTE[name])
        fibres = [0.0] * (TILE * TILE)
        for _ in range(125):
            fx, fy = rng.randrange(TILE), rng.randrange(TILE)
            length = rng.randint(2, 8)
            weight = rng.uniform(-.056, .035)
            for j in range(length):
                index = ((fy + j // 3) % TILE) * TILE + (fx + j) % TILE
                fibres[index] += weight * sin(pi * (j + 1) / (length + 1))
        noise = [rng.gauss(0, .012) for _ in fibres]
        for y in range(TILE):
            for x in range(TILE):
                grain = fibres[y * TILE + x] + noise[y * TILE + x]
                grain += .009 * sin(tau * (x + 2 * y) / TILE)
                start = ((row * TILE + y) * ATLAS + column * TILE + x) * 4
                for channel, base in enumerate(tint):
                    pixels[start + channel] = min(1, max(0, base * (1 + grain)))
    image = bpy.data.images.new("Campus paper stock atlas", width=ATLAS, height=ATLAS, alpha=False)
    image.colorspace_settings.name = "sRGB"
    image.pixels.foreach_set(pixels)
    image.update()
    image.pack()
    mat, surface = shader(PALETTE["ivory"], "CampusPaper")
    texture = mat.node_tree.nodes.new("ShaderNodeTexImage")
    texture.label = "Shared packed stock"
    texture.image = image
    texture.extension = "EXTEND"
    texture.location = (-330, 160)
    mat.node_tree.nodes.active = texture
    mat.node_tree.links.new(texture.outputs["Color"], surface.inputs["Base Color"])
    return mat


class CardMesh(MeshBatch):
    """Use the pilot's welded card pieces with one atlas slot per face."""

    def object(self, collection, material):
        mesh = bpy.data.meshes.new(self.name + " mesh")
        mesh.from_pydata(self.vertices, [], self.faces)
        if mesh.validate(verbose=True):
            raise ValueError(f"Invalid geometry in {self.name}; repair the model before assigning UVs")
        mesh.materials.append(material)
        mesh.update()
        coords = array("f")
        for polygon, color in zip(mesh.polygons, self.surface):
            col, row = SLOTS[color]
            drop = max(range(3), key=lambda axis: abs(polygon.normal[axis]))
            u, v = ((1, 2), (0, 2), (0, 1))[drop]
            points = [self.vertices[i] for i in polygon.vertices]
            center = polygon.center
            extent = max(.10, max(abs(p[i] - center[i]) for p in points for i in (u, v)))
            for p in points:
                coords.extend(((col * TILE + 32 + 20 * (p[u] - center[u]) / extent) / ATLAS,
                               (row * TILE + 32 + 20 * (p[v] - center[v]) / extent) / ATLAS))
        uv = mesh.uv_layers.new(name="Paper palette and fibres")
        uv.uv.foreach_set("vector", coords)
        obj = bpy.data.objects.new(self.name, mesh)
        collection.objects.link(obj)
        return obj

    def laminate(self, outline, z, height, surface, edge="kraft"):
        """Use a thin visible cut edge on a shaped card plate."""
        self.solid(ring(outline, z), (0, 0, height), surface, edge)

    def block(self, x, y, z, width, depth, height, surface, clip=.04, edge="kraft"):
        self.laminate(rect(x, y, width, depth, clip), z, height, surface, edge)


def circle(x, y, radius, sides, squash=1):
    return [(x + radius * cos(i * tau / sides), y + radius * squash * sin(i * tau / sides))
            for i in range(sides)]


def pipe_path(mesh, points, radii, side, facets=6, edge=None):
    """One smoothly tapered, low-sided tube around a bent centreline."""
    points = list(map(Vector, points))
    frames = []
    for i, (point, radius) in enumerate(zip(points, radii)):
        direction = points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
        rotation = direction.to_track_quat("Z", "Y")
        frames.append([point + rotation @ Vector((radius * cos(j * tau / facets),
                                                   radius * sin(j * tau / facets), 0))
                       for j in range(facets)])
    mesh.face(reversed(frames[0]), side)
    for before, after in zip(frames, frames[1:]):
        for i in range(facets):
            j = (i + 1) % facets
            mesh.face((before[i], before[j], after[j], after[i]), edge if edge and i == 1 else side)
    mesh.face(frames[-1], edge or side)


@dataclass
class Asset:
    mesh: CardMesh
    display: str
    category: str
    scenes: tuple
    panel_slots: list = field(default_factory=list)
    planting_areas: list = field(default_factory=list)

    @property
    def name(self):
        return self.mesh.name

    def ground(self):
        floor = min(point[2] for point in self.mesh.vertices)
        if abs(floor) < 1e-6:
            return
        self.mesh.vertices = [(x, y, z - floor) for x, y, z in self.mesh.vertices]
        for item in self.panel_slots + self.planting_areas:
            x, y, z = item["center"]
            item["center"] = (x, y, z - floor)


def gltf_vector(value):
    return [round(value[0], 5), round(value[2], 5), round(-value[1], 5)]
