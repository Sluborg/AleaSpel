"""The hairstyles. Each style paints a back layer (behind the body) and a front layer (over face,
ears and clothes). Curves are master pixels, drawn for the right half of the picture and mirrored
with both(). Head facts: top y 125, widest x 412-612 at y 215, ears y 257-314, chin y 345,
shoulders y 412 at x 410 and 613.

The top of every style keeps the master's own hair outline (Head.crown / Head.swept), so hats and
headbands that fit the master fit every style.

Every style is divided into strands that she can colour one by one, each about as wide as a finger
when she is close (`ids`): 1 2 3 on the right half from the outside in, 4 5 6 what hangs or is tied up
there, 7 to 12 the same on the left half. Colours are saved by number, so a style keeps its numbers,
and a style and the one it turns into under a hat (data/hair.ts UNDER_HAT) share them.
"""

import cv2
import numpy as np
from base import diffuse, split_master
from paint import Canvas, mirror, smooth, spline, strand_map, to_rgba


class Head:
    """The master's crown as paint, and its outline for the styles that comb the hair elsewhere."""

    def __init__(self):
        self.bald, hair, lum = split_master()
        yy, xx = np.mgrid[0:1536, 0:1024].astype(np.float32)
        raw = hair.copy()
        raw[292:] = 0
        # A calm hairline: the raw mask smoothed, small holes closed.
        a = cv2.morphologyEx(raw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        soft = smooth(cv2.GaussianBlur(a, (0, 0), 2.2), 0.30, 0.72)
        # Against the background the master's own edge is kept.
        inside = cv2.GaussianBlur((self.bald[..., 3] > 250).astype(np.float32), (0, 0), 1.5)
        k = smooth(inside, 0.4, 0.9)
        self.alpha = np.where(yy < 292, soft * k + raw * (1 - k), 0).astype(np.float32)
        # Paint only from well inside the hair: its rim is mixed with skin and with the old background.
        depth = cv2.distanceTransform((raw > 0.9).astype(np.uint8), cv2.DIST_L2, 5)
        known = (depth > 5).astype(np.float32)
        l3 = np.repeat(lum[..., None], 3, 2)
        box = (slice(105, 300), slice(395, 630))
        fill = l3.copy()
        fill[box] = diffuse(l3[box], known[box], 60)
        mix = smooth(depth, 3, 7)[..., None]
        lum = (l3 * mix + fill * (1 - mix))[..., 0]
        p = np.percentile(lum[raw > 0.9], [2, 25, 50, 75, 97])
        self.grey = np.interp(lum, [0, *p, 1], [0.2, 0.50, 0.69, 0.80, 0.90, 1, 1]).astype(np.float32)
        # The parting shows skin, thinning out towards the back of the head.
        mid = 514.5 - (yy - 150) * 0.02
        self.left = xx < mid
        self.part = np.exp(-(((xx - mid) / (0.6 + 0.9 * smooth(yy, 135, 185))) ** 2)) * smooth(yy, 136, 160) * (yy < 190)
        bun = hair.copy()
        bun[:300] = 0
        self.bun = bun
        self.bands = self._bands(raw)

    def _bands(self, raw):
        """The crown's strands: they fall from the parting to the ear, side by side."""
        hair = (raw > 0.5).astype(np.uint8)
        face = np.zeros_like(hair)
        for y in range(292):
            on = np.flatnonzero(hair[y])
            if len(on):
                face[y] = (hair[y] == 0) & (np.arange(1024) > on[0]) & (np.arange(1024) < on[-1])
        inner = cv2.distanceTransform(1 - face, cv2.DIST_L2, 5)
        outer = cv2.distanceTransform(np.maximum(hair, face), cv2.DIST_L2, 5)
        rng = np.random.default_rng(5)
        wobble = cv2.GaussianBlur(rng.uniform(-1, 1, hair.shape).astype(np.float32), (0, 0), 9) * 2.2
        t = cv2.GaussianBlur(outer / np.maximum(inner + outer, 1e-3), (0, 0), 2) + wobble * 0.5
        n = np.clip((t * 3).astype(int), 0, 2) + 1
        return {k + 6 * s: ((n == k) & (self.left == bool(s))).astype(np.float32) for k in (1, 2, 3) for s in (0, 1)}

    def crown(self, cv, parting=True):
        cv.put_master(self.grey, self.alpha * (1 - 0.8 * self.part) if parting else self.alpha, self.bands)

    def swept(self, cv, apex=(512, 118), seed=2, clumps=13):
        """Hair combed up and back to a point on top (ponytail, top bun)."""
        t = Canvas(seed)
        ax, ay = apex
        side = [
            [(417, 268), (411, 215), (428, 168), (466, 134), (ax - 9, ay + 4)],
            [(437, 262), (428, 215), (442, 172), (474, 140), (ax - 7, ay + 6)],
            [(441, 234), (446, 200), (460, 168), (484, 143), (ax - 5, ay + 7)],
            [(470, 200), (473, 180), (482, 160), (496, 142), (ax - 2, ay + 8)],
        ]
        mid = [[(512, 184), (512, 168), (512, 152), (512, 138), (ax, ay + 8)]]
        curves = side + mid + [mirror(c) for c in side[::-1]]
        t.mass(curves, clumps * 2, teeth=0, shine=(0.44,), gloss=0.24, tone=0.76, root=0.10, tip=0.14,
               edge=(0, 0), round_=0.05, sep=0.9, flow=0.02, ids=[7, 8, 9, 3, 2, 1])
        G, A = t.finish(outline=1.0)
        # The rim of the head outside the locks goes with the nearest one.
        who = t.strands()
        nums = np.array(sorted(who))
        share = np.stack([who[k] for k in nums])
        _, near = cv2.distanceTransformWithLabels((share.sum(0) < 0.5).astype(np.uint8), cv2.DIST_L2, 5,
                                                  labelType=cv2.DIST_LABEL_PIXEL)
        known = share.sum(0) >= 0.5
        of = np.zeros(near.max() + 1, int)
        of[near[known]] = nums[share.argmax(0)[known]]
        cv.put_master(np.where(A > 0.3, G, 0.62), self.alpha, {int(k): (of[near] == k).astype(np.float32) for k in nums})


def both(f):
    f(lambda p: p)
    f(mirror)


def on(m, *ids):
    """The strands `ids` of the right half, on the side that `m` draws."""
    return [k + 6 if m([(0, 0)])[0][0] else k for k in ids]


def ball(cv, x, y, rx, ry, turn=0.0, tone=0.80, way=1, id_=4):
    """A coiled bun: one thick lock wound into a spiral. turn = where it starts (radians),
    way = 1 clockwise, -1 anticlockwise."""
    ang = np.linspace(0, 2 * np.pi, 60, endpoint=False)
    m = np.zeros(cv.a.shape, np.uint8)
    cv2.fillPoly(m, [cv._px(np.column_stack([x + rx * np.cos(ang), y + ry * np.sin(ang)]))], 255, cv2.LINE_8, 4)
    m = m.astype(np.float32) / 255
    cv.put(np.full_like(m, tone * 0.55), m, who={id_: None})
    turns = 2.25
    q = np.linspace(0, 1, 40)
    k = 0.75 - 0.60 * smooth(q, 0.30, 1.05)
    th = turn + way * 2 * np.pi * turns * q
    # The middle of the coil sits a little high, as a round bun seen from the front.
    pts = [(x + rx * a * np.cos(b), y + ry * (a * np.sin(b) - 0.16 * (0.75 - a))) for a, b in zip(k, th)]
    r = max(rx, ry)
    # Highlights where the coil faces the light (up and to the left).
    up = (((-0.7 * np.pi - turn) * way) / (2 * np.pi)) % 1
    cv.mass(pts, 4, width=[r * 0.52, r * 0.52, r * 0.52, r * 0.48, r * 0.40, r * 0.26], teeth=0, tone=tone,
            shine=[(up + i) / turns for i in range(3)], gloss=0.30, round_=0.24, sep=1.0, tip=0.05, flow=0.05,
            bands=0.6, contrast=1.3, ids=[id_])


def braid(cv, path, widths, n, tone=0.80, tail=34, ids=(4, 5, 6)):
    """A three-strand braid along a path: lobes from alternating sides, then a tie and a tuft."""
    c, _ = spline(path, 200)
    d = np.gradient(c, axis=0)
    d /= np.hypot(*d.T)[:, None]
    nr = np.column_stack([-d[:, 1], d[:, 0]])
    w = np.interp(np.linspace(0, 1, 200), np.linspace(0, 1, len(widths)), widths)
    step = 1.0 / n

    def at(u, off):
        k = u * 199
        i = int(np.clip(k, 0, 199))
        return tuple(c[i] + d[i] * (k - i) * 0.6 + nr[i] * off * w[i])

    # Dark core, so no gap shows between the lobes.
    cv.mass(path, 1, width=[k * 0.62 for k in widths], teeth=0, tone=0.40, shine=(), edge=(0, 0))
    e = c[-1]
    end = [e, e + d[-1] * tail * 0.45 + nr[-1] * 2, e + d[-1] * tail]
    cv.mass([tuple(q) for q in end], 3, width=[w[-1] * 0.55, w[-1] * 1.05, w[-1] * 0.45], teeth=0.4, tone=tone * 0.98,
            shine=(0.4,), root=0.18, ids=ids)
    for i in range(-1, n):
        u = i * step
        s = 1 if i % 2 else -1
        pts = [at(u - 0.35 * step, 0.16 * s), at(u + 0.20 * step, 0.34 * s), at(u + 0.90 * step, 0.30 * s),
               at(u + 1.50 * step, 0.06 * s), at(u + 1.95 * step, -0.20 * s)]
        ww = w[int(np.clip(u + 0.5 * step, 0, 1) * 199)] * 0.62
        cv.mass(pts, 3, width=[ww * 0.45, ww * 0.95, ww * 1.05, ww * 0.85, ww * 0.35], teeth=0, tone=tone,
                shine=(0.42,), gloss=0.26, root=0.14, tip=0.18, round_=0.20, sep=0.7, ids=[ids[i % 3]])
    p = [tuple(e + nr[-1] * k * w[-1] * 0.36 - d[-1] * 1) for k in (-1, 0, 1)]
    cv.mass(p, 1, width=[6.5, 7.5, 6.5], teeth=0, tone=0.42, shine=(0.45,), gloss=0.25)


def curl(cv, start, end, amp, turns, widths, phase=0.0, **kw):
    """A corkscrew lock: a wave that swings around the line from start to end."""
    s, e = np.array(start, float), np.array(end, float)
    d = (e - s) / np.hypot(*(e - s))
    n = np.array([-d[1], d[0]])
    t = np.linspace(0, 1, int(turns * 6) + 2)
    env = np.clip(t * 3.5, 0, 1)
    pts = [tuple(s + (e - s) * q + n * amp * k * np.sin(2 * np.pi * turns * q + phase)) for q, k in zip(t, env)]
    cv.mass(pts, kw.pop("clumps", 2), width=widths, **kw)


def fringe(cv, y=239, seed_tone=0.82):
    """Straight fringe from the crown to the brows, longer and thinner at the temples."""
    def row(k, drop, shift=0.0):
        out = []
        for i in range(7):
            t = i / 6 * 2 - 1
            out.append([(512 + t * 30, 140 + 8 * abs(t)), (512 + t * 54 * k, 164 + 5 * abs(t)), (512 + t * 72 * k, 199),
                        (511.5 + t * 78 * k + shift, y + drop + 20 * abs(t) ** 3.0)])
        return out

    kw = {"shine": (0.50,), "gloss": 0.26, "fade": 0.22, "tip": 0.08, "round_": 0.02, "edge": (0.5, 0.5), "flow": 0.02}
    kw["ids"] = [9, 12, 6, 3]
    cv.mass(row(1.0, -5), 14, tone=seed_tone * 0.86, teeth=0.10, uneven=0.03, sep=0.5, **kw)
    cv.mass(row(0.985, 2), 9, tone=seed_tone, teeth=0.16, uneven=0.05, point=0.8, **kw)


def drape(cv, m, bottom, clumps=4, **kw):
    """One side of loose hair: from the crown over the ear and down in front of the shoulder.
    bottom = [(x, y) outer, middle, inner] tips; the ends turn in a little."""
    (ox, oy), (mx, my), (ix, iy) = bottom
    kw = {"shine": (0.20, 0.60), "tone": 0.82, "fade": 0.17, "teeth": 0.13, "uneven": 0.07, "flow": 0.09,
          "ids": on(m, 1, 2, 3), **kw}

    def side(start, x, yb):
        (x3, y3) = start[-1]
        return m([*start, (x3 * 0.35 + (x + 10) * 0.65, y3 * 0.55 + yb * 0.45), (x + 9, yb - 62), (x, yb)])

    cv.mass([
        side([(556, 146), (601, 196), (617, 262), (624, 340)], ox, oy),
        side([(545, 160), (586, 202), (602, 268), (605, 345)], mx, my),
        side([(528, 172), (565, 207), (587, 266), (583, 340)], ix, iy),
    ], clumps, **kw)


def backfall(cv, y, spread=0, tone=0.60, clumps=7, **kw):
    """Loose hair behind the neck and shoulders, with a rounded lower edge."""
    kw = {"shine": (0.75,), "gloss": 0.10, "contrast": 0.9, "teeth": 0.10, "uneven": 0.05, "ids": [11, 5], **kw}
    cv.mass([
        [(440, 170), (412, 260), (406 - spread, 360), (404 - spread, y - 90), (424 - spread, y - 34)],
        [(470, 160), (455, 260), (452, 380), (450, y - 70), (462, y - 8)],
        [(512, 160), (512, 260), (512, 380), (512, y - 60), (512, y)],
        [(553, 160), (568, 260), (571, 380), (573, y - 70), (561, y - 8)],
        [(583, 170), (611, 260), (617 + spread, 360), (619 + spread, y - 90), (599 + spread, y - 34)],
    ], clumps, tone=tone, **kw)


def strand(cv, m, pts, w=9, **kw):
    kw = {"shine": (0.35,), "fade": 0.10, "teeth": 0.35, "tone": 0.84, "ids": on(m, 3), **kw}
    cv.mass(m(pts), 2, width=[w * 0.55, w, w * 1.05, w * 0.9, w * 0.5], **kw)


# --- the styles ---


def bun(h, back, front):
    """Low bun: the master's own hair."""
    ball(back, 575, 322, 20, 19, 0.6, 0.66)
    back.put_master(h.grey, h.bun, {4: np.ones_like(h.bun)})
    h.crown(front)


def bun_top(h, back, front):
    """Gymnast's top bun."""
    ball(back, 512, 97, 45, 38, 1.9, 0.82)
    h.swept(front, (512, 120))
    front.mass([(484, 129), (498, 122.5), (512, 121), (526, 122.5), (540, 129)], 1, width=[4, 8, 9, 8, 4], teeth=0,
               tone=0.42, shine=(0.45,), gloss=0.3)
    both(lambda m: strand(front, m, [(586, 240), (593, 262), (592, 290), (585, 314)], 6))


def ponytail(h, back, front):
    """High ponytail that swings to one side."""
    back.mass([(508, 126), (538, 92), (590, 96), (626, 144), (640, 220), (636, 305), (626, 385), (640, 468)], 5,
              width=[26, 46, 60, 66, 66, 62, 48, 20], tone=0.77, shine=(0.27, 0.62), teeth=0.14, uneven=0.09, light=-0.5, ids=[4, 5, 6])
    back.mass([(508, 124), (526, 94), (566, 82), (612, 106), (640, 166), (652, 236)], 3,
              width=[18, 28, 34, 34, 28, 8], tone=0.85, shine=(0.42,), teeth=0.2, uneven=0.2, ids=[4])
    h.swept(front, (514, 120))
    front.mass([(492, 127), (504, 121.5), (514, 120), (526, 121.5), (538, 127)], 1, width=[4, 9, 10, 9, 4], teeth=0,
               tone=0.42, shine=(0.45,), gloss=0.3)
    both(lambda m: strand(front, m, [(585, 238), (594, 264), (594, 296), (587, 328)], 7))


def ponytail_low(h, back, front):
    """Low ponytail over one shoulder."""
    back.mass([[(470, 200), (452, 290), (470, 344), (520, 366), (572, 372)], [(560, 200), (580, 270), (592, 310), (600, 330), (606, 352)]],
              6, tone=0.58, shine=(), teeth=0, ids=[4])
    for cv in (back, front):
        t = Canvas(41)
        t.mass([(582, 322), (606, 352), (616, 402), (606, 462), (592, 522), (596, 580)], 4, width=[18, 40, 54, 56, 48, 18],
               tone=0.82, shine=(0.30, 0.66), teeth=0.16, uneven=0.10, light=-0.3, ids=[4, 5, 6])
        cv.put_canvas(t)
    front.cut_above = 336
    h.crown(front.later)
    both(lambda m: strand(front.later, m, [(566, 206), (588, 238), (597, 276), (593, 312), (582, 342)], 10, fade=0.2))


def buns_low(h, back, front):
    """Two low buns behind the ears."""
    ball(back, 427, 326, 31, 30, 0.6, 0.80, -1, 10)
    ball(back, 596, 326, 31, 30, 2.54, 0.80)
    h.crown(front)
    both(lambda m: strand(front, m, [(566, 206), (588, 238), (597, 276), (594, 306), (587, 330)], 9, fade=0.2))


def buns_space(h, back, front):
    """Two buns on top."""
    ball(back, 434, 124, 39, 37, 0.6, 0.82, -1, 10)
    ball(back, 589, 124, 39, 37, 2.54, 0.82)
    h.crown(front)
    both(lambda m: strand(front, m, [(566, 206), (588, 238), (597, 278), (593, 318), (580, 352)], 11, fade=0.2))


def pigtails(h, back, front):
    """Two bouncy tails from behind the ears, with a fringe."""
    def f(m):
        back.mass(m([(594, 272), (622, 262), (647, 296), (652, 352), (641, 408), (652, 462)]), 4,
                  width=[16, 38, 56, 58, 46, 14], tone=0.80, shine=(0.28, 0.66), teeth=0.16, uneven=0.10, light=-0.3, ids=on(m, 4, 5))
        back.mass(m([(598, 268), (620, 256), (646, 270), (664, 312), (668, 356)]), 2, width=[12, 22, 26, 22, 6],
                  tone=0.86, shine=(0.45,), teeth=0.25, ids=on(m, 4))
        back.mass(m([(605, 256), (608, 265), (607, 275)]), 1, width=[10, 12, 10], teeth=0, tone=0.42, shine=(0.4,))

    both(f)
    h.crown(front, parting=False)
    fringe(front)


def braids(h, back, front):
    """Two braids over the shoulders."""
    def f(m):
        for cv in (back, front):
            t = Canvas(21 if m([(0, 0)])[0][0] else 22)
            braid(t, m([(590, 312), (602, 345), (605, 395), (598, 455), (590, 512), (588, 548)]), [28, 36, 37, 35, 31, 21], 9,
                  ids=on(m, 4, 5, 6))
            cv.put_canvas(t)

    both(f)
    front.cut_above = 336
    h.crown(front.later)
    both(lambda m: strand(front.later, m, [(566, 206), (587, 236), (596, 270), (593, 304), (584, 332)], 9, fade=0.2))


def braid_side(h, back, front):
    """One thick braid over one shoulder, with swept locks in front."""
    back.mass([[(470, 200), (452, 290), (470, 344), (520, 366), (572, 372)], [(560, 200), (580, 270), (592, 310), (600, 330), (606, 352)]],
              6, tone=0.58, shine=(), teeth=0, ids=[4])
    for cv in (back, front):
        t = Canvas(31)
        braid(t, [(584, 322), (602, 360), (608, 410), (598, 470), (584, 530), (576, 580)], [40, 50, 51, 48, 41, 26], 9, tail=42)
        cv.put_canvas(t)
    front.cut_above = 336
    top = front.later
    h.crown(top)
    top.mass([(516, 178), (548, 192), (578, 226), (594, 270), (592, 318), (576, 358)], 3, width=[10, 20, 23, 22, 18, 9],
             tone=0.84, shine=(0.36,), fade=0.16, teeth=0.3, uneven=0.2, ids=[3])
    top.mass([(508, 178), (476, 192), (446, 226), (429, 268), (430, 312), (444, 350)], 3, width=[10, 18, 20, 18, 14, 7],
             tone=0.84, shine=(0.36,), fade=0.16, teeth=0.3, uneven=0.2, ids=[9])


def long(h, back, front):
    """Long and straight, middle parting."""
    backfall(back, 580, 6)
    h.crown(front)
    both(lambda m: drape(front, m, [(620, 560), (594, 588), (566, 556)]))
    both(lambda m: strand(front, m, [(520, 180), (551, 201), (580, 243), (590, 310), (580, 390)], 13, fade=0.18, ids=on(m, 4)))


def long_fringe(h, back, front):
    """Long and straight with a fringe."""
    backfall(back, 590, 6)
    h.crown(front, parting=False)
    both(lambda m: drape(front, m, [(618, 572), (592, 600), (566, 570)]))
    fringe(front)
    both(lambda m: strand(front, m, [(562, 196), (584, 230), (592, 280), (588, 335), (577, 378)], 12, fade=0.16, ids=on(m, 4)))


def bob(h, back, front):
    """Chin-length bob with a fringe."""
    backfall(back, 376, 0, teeth=0.06)
    h.crown(front, parting=False)
    def f(m):
        front.mass([
            m([(556, 146), (603, 196), (621, 258), (628, 312), (616, 358), (590, 378)]),
            m([(545, 160), (587, 202), (605, 262), (608, 315), (598, 352), (577, 370)]),
            m([(528, 172), (565, 207), (587, 258), (588, 308), (579, 340), (563, 356)]),
        ], 5, shine=(0.24, 0.62), tone=0.82, fade=0.18, teeth=0.13, uneven=0.05, gloss=0.24,
           ids=on(m, 1, 2, 4))
    both(f)
    fringe(front)


def wavy(h, back, front):
    """Long soft waves, middle parting."""
    def b(m):
        for i, (x, y1, p) in enumerate([(532, 560, 0), (560, 585, 1.2), (590, 575, 2.2), (612, 556, 0.6)]):
            curl(back, m([(512 + (x - 512) * 0.62, 200)])[0], m([(x, y1)])[0], 7, 2.6, [30, 42, 44, 40, 14], p, tone=0.60, shine=(), clumps=2,
                 ids=on(m, 5))
    both(b)
    h.crown(front)
    def wave(m, pts, w, **kw):
        kw = {"tone": 0.82, "shine": (0.18, 0.46, 0.76), "fade": 0.13, "teeth": 0.16, "uneven": 0.14, "gloss": 0.20, **kw}
        front.mass(m(pts), kw.pop("clumps", 3), width=w, **kw)
    def f(m):
        wave(m, [(552, 158), (596, 198), (614, 256), (628, 312), (618, 372), (634, 432), (622, 492), (632, 556)], [10, 26, 32, 36, 38, 38, 32, 10], ids=on(m, 1))
        wave(m, [(545, 170), (583, 208), (599, 262), (610, 318), (598, 378), (612, 438), (600, 498), (610, 566)], [10, 24, 30, 34, 36, 36, 30, 9], tone=0.79, ids=on(m, 2))
        wave(m, [(522, 179), (556, 203), (583, 246), (594, 300), (582, 356), (594, 412), (582, 470), (590, 520)], [9, 18, 22, 24, 26, 26, 20, 7], tone=0.85, ids=on(m, 3))
    both(f)


def curly(h, back, front):
    """Big corkscrew curls."""
    rng = np.random.default_rng(8)

    def b(m):
        for x, y1 in [(520, 440), (548, 468), (580, 480), (610, 470), (634, 440)]:
            curl(back, m([(512 + (x - 512) * 0.55, 200)])[0], m([(x, y1)])[0], 8, 4.2, [26, 34, 36, 34, 16], rng.uniform(0, 6),
                 tone=0.60, shine=(), clumps=2, ids=on(m, 5))

    both(b)
    h.crown(front)

    def f(m):
        flip = -1 if m([(0, 0)])[0][0] else 1
        for pts, w, p, id_ in [
            ([(570, 160), (604, 215), (630, 300), (645, 425)], 27, 0.0, 1),
            ([(566, 168), (600, 225), (620, 320), (626, 468)], 28, 2.4, 2),
            ([(580, 172), (614, 235), (641, 300), (654, 372)], 23, 4.0, 4),
            ([(556, 172), (590, 222), (606, 320), (603, 452)], 27, 1.1, 3),
            ([(540, 178), (578, 222), (596, 300), (588, 412)], 23, 3.3, 6),
            ([(528, 181), (562, 206), (587, 258), (582, 352)], 18, 5.0, 6),
        ]:
            c, length = spline(m(pts), 60)
            d = np.gradient(c, axis=0)
            d /= np.hypot(*d.T)[:, None]
            n = np.column_stack([-d[:, 1], d[:, 0]])
            u = np.linspace(0, 1, 60)
            wave = np.sin(2 * np.pi * length / 58 * u + flip * p) * 7.5 * smooth(u, 0.1, 0.4)
            c = (c + n * wave[:, None])[::3]
            front.mass([tuple(q) for q in c], 2, width=[w * 0.45, w * 0.9, w * 1.05, w * 1.08, w, w * 0.4],
                       tone=float(rng.uniform(0.78, 0.86)), shine=(0.18, 0.40, 0.62, 0.84), gloss=0.20, fade=0.12, teeth=0.09, round_=0.2, ids=on(m, id_))

    both(f)


STYLES = {
    "hair_bun": bun,
    "hair_bun_top": bun_top,
    "hair_ponytail": ponytail,
    "hair_ponytail_low": ponytail_low,
    "hair_buns_space": buns_space,
    "hair_buns_low": buns_low,
    "hair_pigtails": pigtails,
    "hair_braids": braids,
    "hair_braid_side": braid_side,
    "hair_long": long,
    "hair_long_fringe": long_fringe,
    "hair_bob": bob,
    "hair_wavy": wavy,
    "hair_curly": curly,
}


def paint(name, head):
    """(back RGBA, front RGBA, back strands, front strands) of a style, 1024x1536."""
    seed = sum(map(ord, name))
    back, front = Canvas(seed), Canvas(seed + 1)
    # A style may paint a part that only shows below cut_above (a braid that starts behind the
    # neck, on the back layer, and lies over the shoulder on the front layer).
    front.cut_above, front.later = None, Canvas(seed + 2)
    STYLES[name](head, back, front)
    skin = cv2.erode(head.bald[..., 3], np.ones((5, 5))).astype(np.float32) / 255
    g, a = front.finish(skin=skin)
    who = front.strands()
    if front.cut_above:
        cut = smooth(np.arange(a.shape[0], dtype=np.float32)[:, None], front.cut_above, front.cut_above + 3)
        a = a * cut
        g2, a2 = front.later.finish(skin=skin)
        out = a2 + a * (1 - a2)
        g = np.where(out > 1e-4, (g2 * a2 + g * a * (1 - a2)) / np.maximum(out, 1e-4), 0)
        a = out
        who = {k: m * cut * (1 - a2) for k, m in who.items()}
        for k, m in front.later.strands().items():
            who[k] = who.get(k, 0) + m
    bg, ba = back.finish()
    return to_rgba(bg, ba), to_rgba(g, a), strand_map(back.strands(), ba), strand_map(who, a)
