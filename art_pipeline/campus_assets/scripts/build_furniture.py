"""Independent paper furniture, planting containers, signs and bicycle modules."""

from math import cos, sin, tau

from mathutils import Vector

from campus_common import Asset, CardMesh, circle, pipe_path, rect, ring


def side_plate(mesh, x, outline, thickness, surface, edge):
    mesh.solid([(x - thickness / 2, y, z) for y, z in outline],
               (thickness, 0, 0), surface, edge)


def benches():
    classic = CardMesh("BackrestBench")
    for x in (-.73, .73):
        side_plate(classic, x, [(-.285, 0), (-.158, 0), (-.09, .36), (.12, .36),
                                (.22, 0), (.35, 0), (.27, .43), (.36, .84),
                                (.32, .99), (.225, .96), (.151, .54), (-.17, .46)],
                   .106, "metal", "ink")
        pipe_path(classic, [(x, -.24, .46), (x, -.25, .64), (x, -.03, .70), (x, .25, .72)],
                  [.029, .030, .033, .035], "metal", facets=5, edge="metal_light")
    for y in (-.245, -.095, .055, .205):
        classic.block(0, y, .448, 1.98, .124, .061, "wood_light", .026, "wood")
    for z, y in ((.64, .278), (.778, .305), (.91, .327)):
        classic.block(0, y, z, 1.94, .076, .104, "wood", .018, "wood_light")
    classic.box(0, -.095, .337, 1.54, .10, .098, "ink")

    modern = CardMesh("CourtyardBench")
    for x in (-.78, .78):
        side_plate(modern, x, [(-.29, 0), (.31, 0), (.27, .07), (.15, .41), (.09, .456),
                               (-.15, .453), (-.255, .09)], .31, "edge", "stone")
        modern.block(x, 0, .014, .384, .68, .039, "ivory", .08, "kraft")
    side_plate(modern, 0, [(-.384, .45), (-.29, .52), (.116, .535), (.235, .72), (.31, .88),
                           (.40, .88), (.41, .81), (.297, .60), (.239, .47), (-.284, .421)],
               2.09, "metal", "metal_light")
    for x in (-.534, .534):
        modern.block(x, -.123, .523, .99, .36, .047, "wood_light", .082, "wood")
        side_plate(modern, x, [(.247, .672), (.33, .843), (.369, .829), (.284, .665)],
                   .88, "wood", "kraft")
    return [
        Asset(classic, "Backrest bench", "benches", ("campus pathways", "tree shade", "pocket gardens")),
        Asset(modern, "Courtyard bench", "benches", ("plazas", "promenades", "outdoor seating")),
    ]


def tray(mesh, low, high, opening, z, height, surface, cut):
    """A hollow tray with a sloped paper wall and a distinct soil surface."""
    foot = ring(low, z)
    lip = ring(high, z + height - .055)
    rim = ring(high, z + height)
    inside = ring(opening, z + height)
    soil = ring(opening, z + height - .105)
    mesh.face(reversed(foot), "kraft")
    mesh.band(foot, lip, surface)
    mesh.band(lip, rim, cut)
    mesh.band(rim, inside, "edge")
    mesh.band(inside, soil, cut)
    mesh.face(soil, "earth")


def box_bed(mesh, x, y, z, width, depth, height, surface="clay"):
    tray(mesh, rect(x, y, width - .16, depth - .13, .095),
         rect(x, y, width, depth, .12),
         rect(x, y, width - .27, depth - .27, .102),
         z, height, surface, "clay_light" if surface == "clay" else "kraft")
    return {"center": (x, y, z + height - .105), "width": width - .27, "depth": depth - .27, "shape": "rectangle"}


def planters():
    rectangle = CardMesh("RectangularPlanter")
    rectangular = box_bed(rectangle, 0, 0, 0, 2.48, 1.12, .44)
    rectangle.block(0, 0, .018, 2.39, 1.078, .045, "clay_dark", .104, "clay_dark")

    well = CardMesh("PolygonTreeWell")
    tray(well, circle(0, 0, .87, 10), circle(0, 0, 1.00, 10), circle(0, 0, .812, 10),
         0, .35, "stone", "kraft")
    well.laminate(circle(0, 0, .93, 10), .025, .039, "clay_light", "kraft")

    terraces = CardMesh("TerracedPlanter")
    terraces.block(0, .052, 0, 2.78, 1.76, .091, "stone", .145, "kraft")
    bed_areas = [
        box_bed(terraces, -.64, -.373, .091, 1.164, .826, .337, "stone"),
        box_bed(terraces, .64, -.373, .091, 1.164, .826, .337, "stone"),
        box_bed(terraces, 0, .48, .091, 2.51, .83, .588),
    ]
    return [
        Asset(rectangle, "Rectangular planter", "planters", ("entry paths", "building thresholds"),
              planting_areas=[rectangular]),
        Asset(well, "Polygon tree well", "planters", ("courtyard trees", "seat terraces"),
              planting_areas=[{"center": (0, 0, .245), "width": 1.624, "depth": 1.624, "shape": "disc"}]),
        Asset(terraces, "Terraced planter", "planters", ("seating pockets", "flower islands"),
              planting_areas=bed_areas),
    ]


def lights():
    street = CardMesh("CampusStreetLamp")
    street.block(0, .061, 0, .54, .54, .135, "stone", .077, "kraft")
    street.laminate(circle(0, .061, .205, 8), .135, .128, "metal_light", "ink")
    pipe_path(street, [(0, .061, .24), (0, .061, 2.92), (0, .043, 3.41),
                       (0, -.135, 3.674), (0, -.41, 3.771), (0, -.647, 3.79)],
              [.103, .063, .054, .052, .046, .045], "metal", facets=7, edge="metal_light")
    street.laminate(rect(0, -.70, .43, .81, .145), 3.68, .12, "ink", "metal")
    street.laminate(rect(0, -.736, .345, .618, .109), 3.652, .031, "frost", "frost")
    street.laminate(rect(0, -.681, .357, .66, .12), 3.80, .047, "metal_light", "metal_light")

    stroll = CardMesh("PromenadeLamp")
    stroll.laminate(circle(0, 0, .255, 8), 0, .136, "ivory", "stone")
    pipe_path(stroll, [(0, 0, .11), (0, 0, .48), (0, 0, 1.89)],
              [.092, .060, .053], "metal", facets=6, edge="metal_light")
    stroll.laminate(circle(0, 0, .225, 8), 1.817, .086, "metal_light", "ink")
    stroll.band(ring(circle(0, 0, .126, 8), 1.902), ring(circle(0, 0, .205, 8), 2.225), "frost")
    for i in range(4):
        angle = i * tau / 4 + .38
        stroll.tube((cos(angle) * .146, sin(angle) * .146, 1.902),
                    (cos(angle) * .225, sin(angle) * .225, 2.219), .021, .025, "metal", 5)
    stroll.laminate(circle(0, 0, .291, 8), 2.225, .082, "ink", "metal")
    stroll.band(ring(circle(0, 0, .291, 8), 2.306), ring(circle(0, 0, .126, 8), 2.389), "metal_light")
    stroll.laminate(circle(0, 0, .126, 8), 2.388, .024, "metal", "metal")
    return [
        Asset(street, "Campus street lamp", "lights", ("roadsides", "crossings", "access lanes")),
        Asset(stroll, "Promenade lamp", "lights", ("walkways", "planters", "entry courts")),
    ]


def face_plate(mesh, center, rise, width, height, thickness, surface, edge, clip=.03):
    center, rise = Vector(center), Vector(rise).normalized()
    normal = Vector((1, 0, 0)).cross(rise).normalized()
    points = [center + Vector((x, 0, 0)) + rise * y for x, y in rect(0, 0, width, height, clip)]
    mesh.solid(points, normal * thickness, surface, edge)
    return tuple(center + normal * thickness), tuple(normal)


def signs():
    way = CardMesh("WayfindingSign")
    way.block(0, .025, 0, .53, .46, .11, "stone", .078)
    way.tube((0, .068, .11), (0, .068, 2.65), .064, .051, "metal", 6)
    way.laminate(circle(0, .068, .079, 6), 2.632, .069, "gold", "ink")
    way_slots = []
    for n, (side, z, tone, size) in enumerate(((1, 2.40, "metal", .94),
                                               (-1, 2.055, "clay", .94), (1, 1.71, "teal", .77))):
        shape = [(.05, -.123), (size - .235, -.123), (size, 0),
                 (size - .235, .123), (.05, .123)]
        way.solid([(side * x, -.036, z + v) for x, v in shape], (0, -.071, 0), tone, "edge")
        center, normal = face_plate(way, (side * size * .41, -.107, z), (0, 0, 1),
                                    size * .605, .157, .013, "label", "label")
        way_slots.append({"name": f"arrow_{n + 1}", "center": center, "normal": normal,
                          "width": size * .57, "height": .139})

    kiosk = CardMesh("CampusMapKiosk")
    kiosk.block(0, .109, 0, 1.274, .634, .128, "stone", .104)
    for x in (-.51, .51):
        side_plate(kiosk, x, [(-.083, .10), (.14, .10), (.22, .45), (.189, 1.344),
                              (.082, 1.713), (-.014, 1.627), (-.038, .546)],
                   .122, "metal", "ink")
    face_plate(kiosk, (0, .082, 1.436), (0, .355, .935), 1.56, 1.134, .104, "metal_light", "ink", .083)
    center, normal = face_plate(kiosk, (0, -.018, 1.475), (0, .355, .935), 1.396, .94,
                                .023, "label", "edge", .048)
    kiosk_slot = {"name": "campus_map", "center": center, "normal": normal, "width": 1.27, "height": .80}

    board = CardMesh("TeachingNoticeBoard")
    for x in (-.78, .78):
        board.block(x, .098, 0, .31, .342, .095, "stone", .055)
        side_plate(board, x, [(-.032, .09), (.185, .09), (.174, 2.244), (.128, 2.31), (-.021, 2.19)],
                   .109, "wood", "wood_dark")
    face_plate(board, (0, .055, 1.523), (0, 0, 1), 1.89, 1.06, .136, "metal", "ink", .051)
    center, normal = face_plate(board, (0, -.083, 1.522), (0, 0, 1), 1.637, .81, .022, "label", "kraft")
    side_plate(board, 0, [(-.292, 2.103), (.28, 2.268), (.29, 2.347), (-.308, 2.194)],
               2.095, "clay", "clay_light")
    board.block(0, -.059, 1.024, 1.944, .171, .082, "wood_light", .04, "kraft")
    board_slot = {"name": "notices", "center": center, "normal": normal, "width": 1.51, "height": .68}
    return [
        Asset(way, "Wayfinding sign", "signs", ("junctions", "entry paths"), panel_slots=way_slots),
        Asset(kiosk, "Campus map kiosk", "signs", ("campus plazas", "public entrances"), panel_slots=[kiosk_slot]),
        Asset(board, "Notice board", "signs", ("teaching buildings", "student paths"), panel_slots=[board_slot]),
    ]


def wheel(mesh, y, z, radius):
    count = 18
    def rim(x, r):
        return [(x, y + r * cos(i * tau / count), z + r * sin(i * tau / count)) for i in range(count)]
    outside = rim(-.031, radius)
    other = rim(.031, radius)
    inside = rim(-.035, radius - .072)
    other_inside = rim(.035, radius - .072)
    mesh.band(outside, other, "dark")
    mesh.band(inside, outside, "dark")
    mesh.band(other, other_inside, "dark")
    mesh.band(other_inside, inside, "ink")
    mesh.band(rim(-.037, radius - .065), rim(-.037, radius - .090), "edge")
    mesh.band(rim(.037, radius - .090), rim(.037, radius - .065), "edge")
    for i in range(8):
        angle = i * tau / 8 + .20
        radial = Vector((0, cos(angle), sin(angle)))
        across = Vector((0, -sin(angle), cos(angle))) * .009
        center = Vector((0, y, z))
        a, b = center + .036 * radial, center + (radius - .080) * radial
        mesh.face((a - across, b - across, b + across, a + across), "stone")
    mesh.tube((-.06, y, z), (.06, y, z), .037, .037, "wood_dark", 6)


def bicycle():
    bike = CardMesh("CampusBicycle")
    for y in (-.683, .664):
        wheel(bike, y, .35, .35)
    frame = "clay"
    crank, saddle, head, tail = (0, .089, .384), (0, .313, .827), (0, -.391, .866), (0, .664, .35)
    for start, end in ((crank, saddle), (saddle, head), (head, crank), (crank, tail), (saddle, tail)):
        bike.tube(start, end, .025, .022, frame, 5)
    for side in (-1, 1):
        pipe_path(bike, [(side * .023, -.353, 1.012), (side * .043, -.440, .723),
                         (side * .049, -.683, .351)], [.030, .020, .017], "metal", facets=5)
    bike.tube(saddle, (0, .358, .932), .029, .024, "ink", 5)
    bike.block(0, .369, .934, .181, .252, .040, "wood_dark", .055, "wood")
    pipe_path(bike, [(-.277, -.413, 1.001), (-.145, -.485, .998), (0, -.357, 1.038),
                     (.145, -.485, .998), (.277, -.413, 1.001)],
              [.027, .020, .025, .020, .027], "ink", facets=5)
    bike.tube((-.106, .089, .384), (.106, .089, .384), .056, .056, "wood_dark", 8)
    for x, y, z in ((-.127, .063, .257), (.127, .127, .486)):
        bike.tube((x, .089, .384), (x, y, z), .011, .012, "stone", 4)
        bike.box(x, y, z - .014, .083, .092, .028, "dark")
    bike.tube((.063, .302, .404), (.172, .395, .008), .011, .010, "ink", 5)
    return Asset(bike, "Campus bicycle", "cycling", ("parking racks", "cycle shelters", "campus approaches"))


def parking():
    rack = CardMesh("ModularCycleRack")
    rack.block(0, 0, 0, 2.71, .75, .084, "stone", .094)
    for x in (-.993, -.333, .333, .993):
        pipe_path(rack, [(x, -.27, .076), (x, -.27, .46), (x, -.19, .562),
                         (x, .17, .562), (x, .247, .47), (x, .247, .076)],
                  [.036] * 6, "metal", facets=6, edge="metal_light")
    rack.box(0, 0, .078, 2.58, .072, .071, "ink")

    shelter = CardMesh("CampusCycleShelter")
    shelter.block(0, .019, 0, 4.79, 2.82, .127, "stone", .154)
    for x in (-2.103, 2.103):
        for y in (-.898, 1.049):
            shelter.block(x, y, .124, .275, .247, .15, "edge", .041, "kraft")
            shelter.tube((x, y, .273), (x + (.022 if x < 0 else -.022), y, 2.439),
                         .058, .052, "ink", 6)
        for y in (-.644, .764):
            shelter.tube((x, y, 1.721), (x, y - (.593 if y < 0 else -.535), 2.46),
                         .041, .036, "metal", 5)
        side_plate(shelter, x, [(-1.356, 2.398), (-.87, 2.589), (.38, 2.528), (1.35, 2.413),
                                (1.35, 2.365), (.37, 2.471), (-.843, 2.522), (-1.36, 2.342)],
                   .104, "metal_light", "ink")
    for i in range(16):
        x = (i - 7.5) * .255
        shelter.box(x, 1.056, .57, .073, .063, 1.59, "metal_light")
    for z in (.52, 1.34, 2.17):
        shelter.box(0, 1.057, z, 4.24, .115, .093, "ink")
    profile = [(-1.47, 2.396), (-.86, 2.625), (.656, 2.509), (1.43, 2.418)]
    top = [(y, z + .058) for y, z in reversed(profile)]
    side_plate(shelter, 0, profile + top, 4.98, "metal", "metal_light")
    for n in range(7):
        x = (n - 3) * .697
        pipe_path(shelter, [(x, y, z + .067) for y, z in profile], [.020] * len(profile), "metal_light", facets=4)
    return [
        bicycle(),
        Asset(rack, "Modular cycle rack", "cycling", ("parking pockets", "cycle shelters")),
        Asset(shelter, "Campus cycle shelter", "cycling", ("bicycle courts", "covered parking")),
    ]


def ground_modules():
    path = CardMesh("CampusPathSegment")
    path.laminate(rect(0, 0, 3.0, 2.0, .025), 0, .069, "pavement", "kraft")
    for row in range(5):
        y = (row - 2) * .397
        divisions = (-1.496, -.76, 0, .76, 1.496) if row % 2 == 0 else (-1.496, -1.10, -.39, .39, 1.10, 1.496)
        for i, (left, right) in enumerate(zip(divisions, divisions[1:])):
            tone = "ivory" if (row * 5 + i * 3) % 11 == 0 else "pavement"
            path.face(ring(rect((left + right) / 2, y, right - left - .023, .373), .086), tone)

    lawn = CardMesh("CampusLawnPanel")
    outline = rect(0, 0, 4, 3, .235)
    inset = rect(0, 0, 3.92, 2.92, .208)
    lawn.laminate(outline, 0, .066, "grass", "kraft")
    lawn.solid(ring(inset, .066), (0, 0, .037), "grass", "verge")
    for n in range(4):
        y = (n - 1.5) * .57
        lawn.face(ring(rect(0, y, 3.87, .285, .079), .104), "underleaf" if n == 3 else "verge")
    return [
        Asset(path, "Campus paving", "ground", ("promenades", "sidewalks", "courtyard links")),
        Asset(lawn, "Campus lawn", "ground", ("lawn plots", "planting edges", "campus islands")),
    ]


def build_furniture():
    return benches() + planters() + lights() + signs() + parking() + ground_modules()
