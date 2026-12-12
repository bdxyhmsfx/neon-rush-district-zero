"""Folded foliage, branching silhouettes and low-cost campus flowers."""

from math import cos, sin, tau
from random import Random

from mathutils import Vector

from campus_common import Asset, CardMesh, pipe_path

UP = Vector((0, 0, 1))
SHAPES = {
    "round": [(0, 0), (.26, -.43), (.61, -.51), (.89, -.32), (1, 0),
              (.90, .31), (.59, .49), (.25, .43)],
    "lance": [(0, 0), (.24, -.39), (.56, -.5), (1, 0), (.59, .47), (.23, .37)],
    "fan": [(0, 0), (.47, -.42), (.76, -.55), (.95, -.41), (1, -.20), (.92, 0),
            (1, .20), (.95, .41), (.76, .55), (.47, .42)],
}

GREEN = ("olive", "sage", "deep")
ROUND_GREEN = ("leaf", "grass", "underleaf")
GINKGO = ("gold", "butter", "ochre")
BLOSSOM = ("rose", "pink", "mauve")
COLUMNAR = ("leaf", "underleaf", "deep")


def paper_leaf(mesh, origin, angle, pitch, length, width, shape, colors, edge=False):
    """A cut leaf outline with a raised longitudinal fold."""
    origin = Vector(origin)
    axis = Vector((cos(angle) * cos(pitch), sin(angle) * cos(pitch), sin(pitch)))
    cross = Vector((-sin(angle), cos(angle), 0))
    normal = axis.cross(cross)
    outline = [origin + axis * (u * length) + cross * (v * width) +
               normal * (sin(u * 3.14159) * -.043 * length) for u, v in SHAPES[shape]]
    crest = origin + axis * (.54 * length) + normal * (.124 * width)
    for i, (u, v) in enumerate(SHAPES[shape]):
        j = (i + 1) % len(outline)
        tint = colors[0] if v + SHAPES[shape][j][1] < 0 else colors[1]
        mesh.face((outline[i], outline[j], crest), tint)
    if edge:
        underside = [point - normal * (.022 * width) for point in outline]
        mesh.band(underside, outline, colors[2])
        mesh.face(reversed(underside), colors[2])


def blossom(mesh, center, radius, angle, petals, pollen, lean=.24):
    center = Vector(center)
    normal = Vector((cos(angle) * lean, sin(angle) * lean, 1)).normalized()
    u = UP.cross(normal).normalized()
    v = normal.cross(u)
    core = []
    for i in range(5):
        rotation = i * tau / 5 + angle
        radial = u * cos(rotation) + v * sin(rotation)
        across = normal.cross(radial)
        root = center + radial * (radius * .13)
        left = center + radial * (radius * .75) - across * (radius * .38) + normal * (.16 * radius)
        right = center + radial * (radius * .75) + across * (radius * .38) + normal * (.16 * radius)
        tip = center + radial * radius + normal * (.20 * radius)
        crest = center + radial * (radius * .60) + normal * (.28 * radius)
        mesh.face((root, left, tip, crest), petals[0])
        mesh.face((root, crest, tip, right), petals[1])
        core.append(root + normal * (.072 * radius))
    mesh.face(core, pollen)


def pleated_bough(mesh, x, y, z, rx, ry, rise, leaves, colors, shape, rng):
    """An irregular folded lobe supports the bigger, separately cut leaves."""
    spin = rng.random() * tau
    outline = []
    for i in range(9):
        angle = spin + i * tau / 9
        rag = rng.uniform(.82, 1.04)
        outline.append(Vector((x + cos(angle) * rx * rag, y + sin(angle) * ry * rag, z +
                               rise * rng.uniform(-.13, .12))))
    top = Vector((x - .14 * rx, y + .09 * ry, z + rise * .67))
    base = Vector((x + .07 * rx, y + .09 * ry, z - rise * .48))
    for i, point in enumerate(outline):
        after = outline[(i + 1) % len(outline)]
        mesh.face((point, after, top), colors[i % 2])
        mesh.face((after, point, base), colors[2])
    for i in range(leaves):
        angle = spin + (i + rng.uniform(-.14, .14)) * tau / leaves
        begin = (x + cos(angle) * rx * .25, y + sin(angle) * ry * .25,
                 z + rise * rng.uniform(-.18, .47))
        reach = ((cos(angle) * rx) ** 2 + (sin(angle) * ry) ** 2) ** .5
        pitch = rng.uniform(-.32, .33) if shape != "fan" else rng.uniform(.04, .55)
        length = reach * rng.uniform(.64, 1.07)
        width = max(rx, ry) * rng.uniform(.44, .67)
        leaf_color = colors if i % 4 != 0 else (colors[1], colors[0], colors[2])
        paper_leaf(mesh, begin, angle, pitch, length, width, shape, leaf_color, edge=i % 4 == 0)


def tree(name, display, height, shape, colors, clusters, seed, flowers=False):
    mesh = CardMesh(name)
    rng = Random(seed)
    pipe_path(mesh, [(0, 0, 0), (-.09, .024, height * .27), (.094, -.075, height * .52),
                     (.17, .08, height * .75), (.19, .07, height)],
              [.25, .176, .135, .075, .032], "bark", facets=7, edge="bark_edge")
    for angle in (.38, 2.73, 4.45):
        reach = Vector((cos(angle) * .48, sin(angle) * .48, .021))
        side = Vector((-sin(angle), cos(angle), 0))
        mesh.face((reach, side * .152, Vector((0, 0, .32))), "bark")
        mesh.face((reach, Vector((0, 0, .32)), -side * .155), "wood_dark")
    for i, (x, y, z, rx, ry, rise, leaves) in enumerate(clusters):
        stem = max(.98, z - .88 - .23 * (i % 3))
        pipe_path(mesh, [(0, -.034, stem), (x * .52, y * .45, z - .43), (x, y, z - .08)],
                  [.13, .088, .032], "bark", facets=6, edge="wood_light")
        pleated_bough(mesh, x, y, z, rx, ry, rise, leaves, colors, shape, rng)
        if flowers:
            for n in range(4):
                angle = n * tau / 4 + .47 * i
                blossom(mesh, (x + cos(angle) * rx * .63, y + sin(angle) * ry * .61,
                               z + .25 * rise), rng.uniform(.22, .37), angle,
                        ("blush", "pink") if n % 3 else ("pink", "cream"), "pollen", .61)
    return Asset(mesh, display, "trees", ("roadside", "lawn", "courtyard"))


def trees():
    return [
        tree("BroadleafTree", "Layered broadleaf", 4.95, "round", GREEN, [
            (-.96, -.47, 3.05, 1.37, 1.06, .69, 8), (.95, -.52, 3.28, 1.45, 1.13, .76, 8),
            (-.71, .92, 3.73, 1.36, 1.18, .72, 7), (.74, .68, 4.25, 1.36, 1.04, .83, 7),
            (-.18, .04, 4.82, 1.30, 1.13, .77, 7),
        ], 511),
        tree("GinkgoTree", "Golden ginkgo", 5.21, "fan", GINKGO, [
            (-1.04, -.33, 2.85, 1.13, .78, .67, 7), (.95, .45, 3.19, 1.20, .86, .71, 7),
            (-.73, .48, 3.73, 1.09, .89, .71, 7), (.51, -.24, 4.23, 1.19, .82, .78, 7),
            (-.05, .26, 5.08, .88, .76, .77, 6),
        ], 3218),
        tree("BlossomTree", "Paper blossom", 4.05, "round", BLOSSOM, [
            (-1.1, -.21, 2.55, 1.23, 1.02, .65, 6), (.94, -.35, 2.79, 1.21, .95, .62, 6),
            (-.68, .64, 3.16, 1.12, .95, .79, 6), (.53, .74, 3.49, .99, .94, .69, 6),
            (.04, -.12, 3.97, 1.12, .87, .67, 6),
        ], 731, flowers=True),
        tree("ColumnarStreetTree", "Columnar tree", 6.09, "lance", COLUMNAR, [
            (-.25, .11, 2.68, .78, .74, .81, 6), (.17, -.18, 3.36, .98, .77, .98, 7),
            (-.13, .21, 4.12, .92, .82, .98, 7), (.20, -.04, 4.86, .85, .67, .95, 7),
            (.05, .18, 5.52, .70, .63, .84, 6), (.13, -.03, 6.08, .59, .52, .92, 6),
        ], 82),
        tree("RoundCourtyardTree", "Round courtyard tree", 3.72, "round", ROUND_GREEN, [
            (-.62, -.32, 2.39, .88, .78, .81, 6), (.51, -.49, 2.56, .96, .83, .98, 6),
            (.62, .43, 2.98, .91, .88, .97, 6), (-.50, .56, 2.89, 1.00, .87, .96, 6),
            (-.27, -.23, 3.28, .94, .88, .95, 6), (.23, .18, 3.60, .81, .80, .82, 7),
        ], 319),
    ]


def shrubs():
    round_shrub = CardMesh("LayeredRoundShrub")
    for n, (z, rx, ry) in enumerate(((.30, .76, .64), (.56, .64, .53), (.75, .45, .40))):
        pleated_bough(round_shrub, .015 * n, 0, z, rx, ry, .27, 6, GREEN, "round", Random(51 + n))
    hedge = CardMesh("LowHedge")
    for n, x in enumerate((-.57, 0, .57)):
        pleated_bough(hedge, x, 0, .37 + .016 * n, .56, .33, .32, 5, ROUND_GREEN, "lance", Random(671 + n))
    rose_shrub = CardMesh("FloweringShrub")
    for n, (x, y, z) in enumerate(((-.28, -.10, .41), (.27, .09, .49), (-.025, -.03, .67))):
        pleated_bough(rose_shrub, x, y, z, .53, .46, .38, 5, GREEN, "round", Random(712 + n))
        for j in range(3):
            angle = (j + .31 * n) * tau / 3
            blossom(rose_shrub, (x + .31 * cos(angle), y + .27 * sin(angle), z + .20),
                    .14 + j * .012, angle, ("rose", "blush"), "gold", .65)
    return [
        Asset(round_shrub, "Layered round shrub", "shrubs", ("planting borders", "tree beds", "entry courts")),
        Asset(hedge, "Low hedge", "shrubs", ("curbs", "path edges", "lawn framing")),
        Asset(rose_shrub, "Flowering shrub", "shrubs", ("planters", "seating gardens", "courtyards")),
    ]


def flower_cluster(name, display, palette, seed, height, spread):
    rng = Random(seed)
    mesh = CardMesh(name)
    for i in range(9):
        angle = i * 2.39996 + rng.uniform(-.19, .19)
        reach = spread * (i / 8) ** .55
        x = cos(angle) * reach
        y = sin(angle) * reach * .77
        z = height * rng.uniform(.52, 1)
        crown = (x + cos(angle) * .118, y + sin(angle) * .105, z)
        pipe_path(mesh, [(x, y, .005), (x + .032 * cos(angle), y + .024 * sin(angle), z * .49), crown],
                  [.017, .013, .009], "leaf", facets=3)
        for turn, level in ((.9, .30), (-1.7, .48)):
            paper_leaf(mesh, (x, y, z * level), angle + turn, .20, .15 + z * .27, .11 + z * .12,
                       "lance", GREEN)
        blossom(mesh, crown, rng.uniform(.103, .164), angle, palette[i % len(palette)], "pollen", .44)
    return Asset(mesh, display, "flowers", ("flowerbeds", "tree wells", "terraced planters"))


def flowers():
    return [
        flower_cluster("CreamGoldFlowers", "Cream and gold", [("cream", "ivory"), ("gold", "butter")],
                       185, .49, .48),
        flower_cluster("RoseLilacFlowers", "Rose and lilac", [("rose", "pink"), ("lavender", "lilac")],
                       912, .58, .42),
        flower_cluster("CampusMixedFlowers", "Campus flower mix",
                       [("pink", "blush"), ("gold", "butter"), ("lavender", "lilac"), ("cream", "ivory")],
                       2012, .52, .52),
    ]


def build_vegetation():
    return trees() + shrubs() + flowers()
