"""Draw the three studios and the common corridor of the large daylight office."""

import argparse
import json
from pathlib import Path

import numpy as np

from iso import Scene, hx, ihash
from office import DESK_DEPTH, DESK_WIDTH, LOOKS, MONITOR, SEAT_OFFSET, city, desktop, mug, plant, save_atlas
from small_office import GRAPHITE, INDIGO, JADE, OAK, STONE, TERRACOTTA, OfficePlan

WIDTH, HEIGHT = 1202, 662
ORIGIN = (365, 56)
ROOM = (820, 352)
LOOK = LOOKS["day"]
FOUNDER = (490, 266)
ROOM_STARTS = (21, 294, 567)
DESKS = tuple((start + i * 50, y) for start in ROOM_STARTS for y in (32, 110) for i in range(5)) + (FOUNDER,)
ROOM_BOUNDS = ((5, 269), (273, 542), (546, 820))
FRONT_ROOMS = ((5, 199), (204, 403), (408, 572), (577, 820))
DOORS = ((111, 153), (340, 382), (456, 505), (602, 649))
COFFEE = {"target": {"x": 352, "y": 269}, "surface": {"x": 372, "y": 268}, "height": 30}
REST = {"target": {"x": 624, "y": 277}, "surface": {"x": 603, "y": 275}, "height": 13}
VELVET = ("#819783", "#678071", "#546b63")
GLASS = ("#bacabb", "#adbbb1", "#9caeaa")


def floor(x, y, _):
    row = y // 7
    grain = (ihash(x // 12, y) - .5) * 8
    plank = (y % 7 < .8) | ((x + row % 5 * 11) % 49 < .8)
    result = hx("c5a77e") + (grain - plank * 15)[:, None]
    rugs = (
        (7, 266, 10, 161, "adb5a0", "888f79"), (276, 539, 10, 161, "c4b294", "9d8d74"),
        (549, 815, 10, 161, "aab8b7", "899b9d"), (13, 191, 240, 345, "bea38d", "a08173"),
        (416, 568, 239, 345, "afbeb9", "899e9a"), (587, 812, 238, 346, "b2b89c", "919977"),
    )
    for x0, x1, y0, y1, fabric, border in rugs:
        inset = np.minimum.reduce((x - x0, x1 - x, y - y0, y1 - y))
        inside = inset >= 0
        tone = np.where((inset < 2)[:, None], hx(border), hx(fabric))
        weave = (ihash(x // 2, y // 2) - .5) * 10
        result[inside] = (tone + weave[:, None])[inside]

    tile = (x > 205) & (x < 402) & (y > 230) & (y < 348)
    seams = (x % 13 < .8) | (y % 13 < .8)
    porcelain = hx("ded5bd") + ((ihash(x // 13, y // 13) - .5) * 11 - seams * 20)[:, None]
    result[tile] = porcelain[tile]
    corridor_edge = ((y >= 193) & (y < 194.5)) | ((y >= 212) & (y < 213.5))
    result[corridor_edge] = hx("ab8d69")

    for dx, dy in DESKS:
        distance = np.maximum.reduce((dx - x, x - dx - DESK_WIDTH, dy - y, y - dy - 38))
        result -= np.where(distance < 1, 12, np.where(distance < 4, 4, 0))[:, None]
    shaft = x - y * .54
    lit = (shaft > 14) & (shaft < 804) & (shaft % 44 > 3) & (y > 7)
    strength = np.maximum(0, .43 - y / 157) * lit
    return result + (hx("fff1c9") - result) * strength[:, None]


class LargeOffice(OfficePlan):
    def __init__(self):
        self.scene = Scene(WIDTH, HEIGHT, *ORIGIN, self.backdrop)
        self.blockers = []

    @staticmethod
    def backdrop(scene):
        scene.col[:] = hx("343836")
        scene.box(8, ROOM[0] + 6, 0, ROOM[1] + 7, -12, -9, "#2c312e", "#2c312e", "#2c312e", mode="none")

    def glass_wall(self, left, right, y):
        self.wall((left, right, y, y + 5), 11)
        self.box((left + 1, right - 1, y + 2, y + 4), (11, 21), GLASS, outline="none")
        self.box((left, right, y + 1, y + 5), (21, 22.5), JADE, outline="none")
        for x in range(left + 2, right - 1, 24):
            self.box((x, x + 1.5, y + 1, y + 5), (10, 22), JADE, outline="none")

    def architecture(self):
        w, h = ROOM
        self.box((0, w, 0, h), (-8, -2), (None, "#a1886b", "#786856"), outline="bg")
        self.box((0, w, 0, h), (-2, 0), (floor, "#b49a78", "#92816d"))
        self.wall((0, 5, 0, 172), 42)
        self.wall((0, 5, 172, 248), 13)
        self.wall((0, 5, 248, 310), 39)
        self.wall((0, 5, 310, h), 12)
        self.wall((5, w, 0, 5), 48)
        window = city(LOOK, "day", window_start=10, window_end=804)
        for x0, x1 in ROOM_BOUNDS:
            for x in range(x0 + 12, x1 - 41, 43):
                self.box((x - 2, x + 40, 4, 6), (11, 45), OAK, outline="none")
                self.box((x, x + 38, 6, 7), (15, 42), (None, window, None), outline="none")
                self.box((x, x + 38, 7, 8), (29, 30), (None, "#b8ad93", None), outline="none")
                self.box((x - 2, x + 40, 5, 9), (11, 14), STONE, outline="none")

        for x in (269, 542):
            self.wall((x, x + 4, 5, 177), 17)
            for y in (7, 161):
                self.box((x, x + 4, y, y + 4), (17, 29), OAK)
        self.studio_display(5, 91, ("#85998d", "#bb9980"))
        self.studio_display(273, 44, ("#bc8a73", "#c2a272"))
        self.studio_display(546, 91, ("#879f9d", "#a7b794"))
        for x in (199, 403, 572):
            self.wall((x, x + 5, 230, 352), 12)

        for bounds in ROOM_BOUNDS:
            self.entrance(bounds, (bounds[0] + 102, bounds[0] + 151), 176)
        for bounds, door in zip(FRONT_ROOMS, DOORS):
            self.entrance(bounds, door, 225)

    def studio_display(self, x, y, notes):
        self.box((x - 4, x, y - 2, y + 35), (16, 34), STONE)
        self.box((x - .5, x + 2, y, y + 33), (18, 32), OAK)
        self.box((x + 1, x + 2.6, y + 2, y + 31), (20, 30), (None, None, "#e9dcc0"), outline="none")
        for offset, z, tint in ((5, 23, notes[0]), (13, 25, notes[1]), (23, 21, notes[0])):
            self.box((x + 2, x + 3, y + offset, y + offset + 4), (z, z + 3), (None, None, tint), outline="none")

    def entrance(self, bounds, doors, y):
        x0, x1 = bounds
        left, right = doors
        self.glass_wall(x0, left, y)
        self.glass_wall(right, x1, y)
        self.box((left, right, y, y + 5), (0, .65), OAK, outline="none")
        for x in (left - 2, right):
            self.box((x, x + 2, y, y + 5), (0, 25), OAK)

    def meeting(self):
        self.table((61, 150, 271, 307), OAK, 16)
        for x in (67, 99, 131):
            self.armchair(x, 252, TERRACOTTA)
            self.armchair(x, 314, TERRACOTTA, front=True)
        self.box((79, 134, 285, 291), (16, 16.6), INDIGO, outline="none")
        for x, y in ((70, 278), (104, 296), (139, 278)):
            self.box((x, x + 8, y, y + 7), (16, 17), STONE, outline="none")
            mug(self.scene, x + 8, y + 2, 16, "#d8c5a1")
        self.box((6, 19, 253, 310), (0, 14), JADE, solid=True)
        self.box((5, 10, 255, 303), (21, 38), OAK)
        self.box((9, 11, 258, 300), (23, 36), (None, None, "#eee2c9"), outline="none")
        for y, span, tone in ((263, 6, "#83998c"), (276, 12, "#c08e76"), (292, 5, "#ad9d7b")):
            self.box((11, 12, y, y + span), (29, 32), (None, None, tone), outline="none")
        self.potted(30, 333)
        self.potted(171, 331)

    def kitchenette(self):
        self.box((363, 388, 247, 326), (0, 15), JADE, solid=True)
        self.box((362, 389, 247, 326), (15, 18), STONE)
        for y in range(250, 325, 15):
            self.box((388, 389.6, y, y + 13), (3, 14), (None, None, "#809587"), outline="none")
            self.box((389, 390.5, y + 4, y + 9), (11, 12), (None, None, "#c9c2a6"), outline="none")
        self.box((366, 378, 250, 257), (18, 18.6), GRAPHITE, outline="none")
        self.box((367, 383, 261, 275), (18, 20), GRAPHITE)
        self.box((367, 372, 262, 274), (20, 32), GRAPHITE)
        self.box((372, 382, 262, 274), (29, 32), GRAPHITE)
        self.box((375, 380, 266, 271), (20, 27), OAK)
        mug(self.scene, 365, 267, 18, "#be907a")
        mug(self.scene, 377, 279, 18, "#d9c6ad")
        self.box((373, 386, 292, 309), (18, 18.8), GRAPHITE)
        self.box((375, 384, 293, 307), (18.8, 19.2), ("#aeb7a4", None, None), outline="none")
        self.box((382, 384, 301, 304), (19, 25), GRAPHITE, outline="none")
        self.box((378, 384, 301, 304), (24, 25), GRAPHITE, outline="none")
        self.box((362, 388, 327, 346), (0, 34), STONE, solid=True)
        self.box((388, 390, 327, 346), (0, 34), JADE)
        self.box((389, 391, 330, 333), (19, 29), GRAPHITE, outline="none")
        self.table((243, 299, 276, 302), OAK, 15)
        self.armchair(260, 307, JADE, front=True)
        self.armchair(281, 307, JADE, front=True)
        self.armchair(260, 258, JADE)
        plant(self.scene, 250, 282, 15, tabletop=True)

    def founder_nook(self):
        self.box((427, 451, 275, 332), (0, 14), INDIGO, solid=True)
        self.box((426, 452, 274, 333), (14, 16), OAK)
        for y in (280, 301, 320):
            self.box((432, 446, y, y + 8), (16, 18), STONE, outline="none")
        self.potted(426, 246)
        self.potted(550, 332)
        self.box((550, 563, 254, 276), (0, 8), OAK, solid=True)
        self.box((551, 562, 256, 274), (8, 9), INDIGO)

    def lounge(self):
        self.box((589, 608, 259, 307), (1, 9), VELVET, solid=True)
        self.box((589, 594, 259, 307), (8, 23), VELVET)
        for y in (262, 278, 294):
            self.box((594, 608, y, y + 12), (8, 12), VELVET)
        self.box((599, 606, 263, 273), (12, 17), TERRACOTTA)
        self.box((599, 606, 292, 301), (12, 15), STONE)
        self.table((647, 675, 277, 301), OAK, 12)
        mug(self.scene, 657, 283, 12, "#d6c5a2")
        self.box((653, 666, 290, 296), (12, 13), INDIGO)
        self.armchair(681, 306, JADE, front=True)
        self.armchair(703, 278, INDIGO)
        self.potted(595, 330)
        self.potted(725, 323)
        self.box((753, 797, 252, 271), (0, 15), OAK, solid=True)
        for x in range(756, 794, 7):
            self.box((x, x + 4, 258, 268), (15, 19), INDIGO if x % 2 else TERRACOTTA, outline="none")
        self.box((758, 801, 312, 332), (0, 10), VELVET, solid=True)
        self.box((760, 799, 328, 332), (10, 19), VELVET)
        self.potted(804, 276)
        self.potted(802, 333)

    def draw(self):
        self.architecture()
        self.meeting()
        self.kitchenette()
        self.founder_nook()
        self.lounge()
        for x, y in ((12, 75), (258, 106), (283, 73), (530, 112), (558, 66), (810, 93), (201, 212), (581, 209)):
            self.potted(x, y)
        for seat, position in enumerate(DESKS):
            look = {**LOOK, "wood": "bc9772 99775a 775e4a"} if position == FOUNDER else LOOK
            detail = (seat + seat // 5) % 6
            desktop(self.scene, look, "day", 0 if position == FOUNDER else detail, None,
                    position=position, with_chair=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    output = parser.parse_args().output
    output.mkdir(parents=True, exist_ok=True)
    office = LargeOffice()
    office.draw()
    data = {
        "width": WIDTH, "height": HEIGHT, "origin": ORIGIN, "room": ROOM, "desks": DESKS,
        "deskSize": (DESK_WIDTH, DESK_DEPTH), "seatOffset": SEAT_OFFSET, "monitor": MONITOR,
        "fixedObstacles": office.blockers, "chair": save_atlas(output, "large-office-art", office.scene),
        "spawn": {"x": 473, "y": 205}, "coffee": COFFEE, "rest": REST,
        "breakPoints": [{"x": x, "y": y} for x, y in (
            (100, 200), (121, 200), (142, 200), (163, 200), (184, 200),
            (100, 212), (121, 212), (142, 212), (163, 212), (184, 212),
            (312, 200), (333, 200), (354, 200), (375, 200), (396, 200),
            (312, 212), (333, 212), (354, 212), (375, 212), (396, 212),
            (627, 200), (648, 200), (669, 200), (690, 200), (711, 200),
            (627, 212), (648, 212), (669, 212), (690, 212), (711, 212),
        )],
    }
    (output / "large-office-art.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    main()
