"""Strand painter: hair is built from locks (ribbons along a curve) with painted strands.

A Canvas is one greyscale layer (white = the chosen colour, see docs/asset-spec.md section 5) at
SS times master size, covering the area hair can reach. Curves are lists of (x, y) in master
pixels. Painting order is back to front, like paint.
"""

import cv2
import numpy as np

SS = 4  # supersampling
X0, Y0, X1, Y1 = 180, 30, 844, 930  # painted area in master pixels
W, H = 1024, 1536


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def spline(points, n):
    """Catmull-Rom curve through the points, resampled to n equal steps."""
    p = np.asarray(points, np.float64)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    q = np.vstack(out + [p[-2][None]])
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
    u = np.linspace(0, s[-1], n)
    return np.column_stack([np.interp(u, s, q[:, 0]), np.interp(u, s, q[:, 1])]), s[-1]


def mirror(points, axis=1023):
    return [(axis - x, y) for x, y in points]


def noise1(rng, x, cells):
    """Smooth value noise in -1..1 over x in 0..1 (any array) with the given number of cells."""
    g = rng.uniform(-1, 1, cells + 3)
    f = np.clip(x, 0, 1) * cells
    i = np.minimum(f.astype(int), cells)
    t = f - i
    t = t * t * (3 - 2 * t)
    return g[i] * (1 - t) + g[i + 1] * t


class Canvas:
    def __init__(self, seed=1):
        self.g = np.zeros(((Y1 - Y0) * SS, (X1 - X0) * SS), np.float32)
        self.a = np.zeros_like(self.g)
        self.soft = np.zeros_like(self.g)  # paint without a contour where it meets skin
        self.rng = np.random.default_rng(seed)
        self.who = {}  # strand number -> how much of each pixel is its paint (see `strands`)

    def _px(self, pts):
        return np.round((np.asarray(pts) - [X0, Y0]) * SS * 16).astype(np.int32)

    def put(self, g, a, box=None, soft=False, who=None):
        """Paints grey g with alpha a over the canvas (box = y0, y1, x0, x1 in canvas pixels). `who` says
        which strand the paint belongs to: {number: 0..1 mask, or all of it (None)}."""
        y0, y1, x0, x1 = box or (0, self.g.shape[0], 0, self.g.shape[1])
        G, A = self.g[y0:y1, x0:x1], self.a[y0:y1, x0:x1]
        out = a + A * (1 - a)
        G[:] = np.where(out > 1e-4, (g * a + G * A * (1 - a)) / np.maximum(out, 1e-4), 0)
        A[:] = out
        S = self.soft[y0:y1, x0:x1]
        S[:] = S * (1 - a) + (a if soft else 0)
        for m in self.who.values():
            m[y0:y1, x0:x1] *= 1 - a
        for k, m in (who or {}).items():
            if k not in self.who:
                self.who[k] = np.zeros_like(self.g)
            self.who[k][y0:y1, x0:x1] += a if m is None else a * m

    def put_canvas(self, other):
        """Paints another canvas over this one, strands and all."""
        self.put(other.g, other.a, who={k: m / np.maximum(other.a, 1e-4) for k, m in other.who.items()})

    def put_master(self, G, A, who=None):
        """Paints a master-size layer (0..1 floats)."""
        size = (self.g.shape[1], self.g.shape[0])
        up = lambda m: np.clip(cv2.resize(m[Y0:Y1, X0:X1], size, interpolation=cv2.INTER_CUBIC), 0, 1)
        a = up(A)
        mine = {k: up(m) for k, m in (who or {}).items()}
        self.put(np.clip(up(G * A) / np.maximum(a, 1e-3), 0, 1), a, soft=True, who=mine)

    def mass(self, curves, clumps=6, tone=0.80, shine=(0.35,), gloss=0.20, contrast=1.0, root=0.0, tip=0.10,
             teeth=0.16, uneven=0.08, fade=0.0, edge=(1.0, 1.0), round_=0.12, light=0.0, width=None,
             sep=0.8, flow=0.05, bands=1.0, point=0.62, ids=()):
        """A body of hair between guide curves (all with the same number of points), or along one
        curve with `width` (a list of thicknesses from root to tip).

        clumps   how many locks it divides into; each ends in a point (teeth = length of the point,
                 uneven = how much the lengths differ, both as a share of the total length)
        shine    where the highlight bands sit (0 = root, 1 = tip); gloss = their strength
        fade     share of the length over which the root blends into what lies below
        edge     strength of the contour line on the first and last side
        root/tip extra shade at the ends; light -1..1 = lit from the first or the last side
        sep      strength of the lines between locks; flow = how much strands wander sideways
        bands    width of the highlight bands; point = shape of the ends (0.6 round, 1 pointed)
        ids      the strands she can colour in it (numbers), from the first side to the last"""
        rng = self.rng
        nu = 170
        u = np.linspace(0, 1, nu)
        if width is not None:
            c, _ = spline(curves, nu)
            w = np.interp(u, np.linspace(0, 1, len(width)), width)
            w = np.convolve(np.pad(w, 8, mode="edge"), np.ones(17) / 17, "valid")
            d = np.gradient(c, axis=0)
            d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
            n = np.column_stack([-d[:, 1], d[:, 0]]) * w[:, None] / 2
            guides = np.stack([c + n, c, c - n])
        else:
            guides = np.stack([spline(c, nu)[0] for c in curves])
        span = np.hypot(*np.moveaxis(guides[-1] - guides[0], -1, 0))
        px = max(span.max(), 4.0)
        nv = int(np.clip(px * SS / 2.2, 10, 260))
        v = np.linspace(0, 1, nv + 1)
        # Smooth interpolation across the guides.
        k = len(guides)
        f = v * (k - 1)
        i = np.minimum(f.astype(int), k - 2)
        t = (f - i)[:, None, None]
        P = lambda j: guides[np.clip(j, 0, k - 1)]
        p0, p1, p2, p3 = P(i - 1), P(i), P(i + 1), P(i + 2)
        if k == 2:
            p0, p3 = 2 * p1 - p2, 2 * p2 - p1
        else:
            p0 = np.where((i == 0)[:, None, None], 2 * p1 - p2, p0)
            p3 = np.where((i == k - 2)[:, None, None], 2 * p2 - p1, p3)
        grid = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t**2 + (3 * p1 - p0 - 3 * p2 + p3) * t**3)
        grid = np.moveaxis(grid, 0, 1)

        uu, vv = np.meshgrid((u[:-1] + u[1:]) / 2, (v[:-1] + v[1:]) / 2, indexing="ij")
        um = uu[:, 0]
        spanm = (span[:-1] + span[1:]) / 2
        q = np.clip(vv + flow * noise1(rng, um, 3)[:, None] * np.sin(np.pi * vv), 0, 1)
        cells = max(4, int(px / 2.6))
        fine = noise1(rng, q, cells) * (0.6 + 0.4 * noise1(rng, um, 6)[:, None])
        mid = noise1(rng, q, max(3, cells // 3)) * (0.7 + 0.5 * noise1(rng, um, 4)[:, None])
        # Clumps: borders wander a little; each has its own tone, length and highlight offset.
        b = np.linspace(0, 1, clumps + 1)
        b[1:-1] += rng.uniform(-0.28, 0.28, clumps - 1) / clumps
        ci = np.clip(np.searchsorted(b, q, "right") - 1, 0, clumps - 1)
        lo, hi = b[ci], b[ci + 1]
        cv = (q - lo) / np.maximum(hi - lo, 1e-6) * 2 - 1  # -1..1 across the clump
        ctone = rng.uniform(-0.045, 0.045, clumps)[ci]
        cend = 1 - np.abs(rng.uniform(0, uneven, clumps))
        cend[rng.integers(clumps)] = 1.0
        cend = cend[ci]

        g = tone + contrast * (0.050 * fine + 0.045 * mid) + ctone
        g -= round_ * np.abs(2 * vv - 1) ** 3
        g -= 0.075 * contrast * np.abs(cv) ** 3
        g += light * (vv - 0.5) * 0.22
        jag = 0.026 * noise1(rng, q, max(3, cells // 4)) + 0.020 * noise1(rng, q, cells) + rng.uniform(-0.02, 0.02, clumps)[ci]
        for s in shine:
            core = np.exp(-(((uu - s - jag * bands) / (0.045 * bands)) ** 2))
            halo = np.exp(-(((uu - s - jag * 1.6 * bands) / (0.13 * bands)) ** 2))
            g += gloss * (0.65 * core + 0.55 * halo) * np.clip(0.85 + 0.55 * mid + 0.4 * fine, 0.15, 1.3) * (1 - 0.35 * np.abs(cv) ** 2)
        g -= root * np.exp(-uu / 0.09)
        g -= tip * smooth(uu, 0.65, 1.0)

        # Dark lines between locks: present near root and tip, thin out in the middle.
        dist = np.minimum(q - lo, hi - q) * spanm[:, None]
        press = np.clip(0.55 + 0.75 * noise1(rng, np.clip(uu * 0.6 + 0.37 * np.round(q * clumps) % 0.4, 0, 1), 9), 0, 1)
        press = press * (0.45 + 0.55 * np.maximum(1 - smooth(uu, 0.05, 0.4), smooth(uu, 0.5, 0.9)))
        inside = np.minimum(vv, 1 - vv) * spanm[:, None]
        g -= 0.30 * sep * contrast * press * np.exp(-((dist / 0.75) ** 2)) * (inside > 1.0)
        # A few long loose strands, dark and light.
        for sign in (-1, -1, 1):
            for _ in range(max(1, clumps // 2)):
                v0, u0 = rng.uniform(0.06, 0.94), rng.uniform(0, 0.6)
                u1 = u0 + rng.uniform(0.2, 0.5)
                track = v0 + 0.05 * noise1(rng, um, 3)[:, None]
                env = smooth(uu, u0, u0 + 0.1) * (1 - smooth(uu, u1 - 0.12, u1))
                g += sign * (0.15 if sign < 0 else 0.10) * env * np.exp(-(((vv - track) * spanm[:, None] / 0.55) ** 2))
        # Outer contour.
        for side, amp in enumerate(edge):
            away = (vv if side == 0 else 1 - vv) * spanm[:, None]
            swell = np.clip(0.8 + 0.4 * noise1(rng, um, 7), 0.3, 1.2)[:, None]
            m = np.clip(1.6 - away / (0.75 * swell), 0, 1) * min(amp, 1)
            g = g * (1 - m) + np.minimum(g, 0.36) * m
        # Pointed ends.
        al = np.ones_like(g)
        if teeth:
            room = np.clip((cend - uu) / teeth, 0, 1)
            keep = room**point
            al = (np.abs(cv + 0.25 * (1 - keep) * np.where(ci % 2, 1, -1)) <= keep).astype(np.float32) * (uu < cend)
            rim = (keep - np.abs(cv)) * (hi - lo) / 2 * spanm[:, None]
            m = np.clip(1.5 - rim / 0.8, 0, 1) * (keep < 0.985)
            g = g * (1 - 0.8 * m) + np.minimum(g, 0.38) * 0.8 * m
        if fade:
            al = al * smooth(uu + 0.35 * fade * mid, 0.0, fade)
        g = np.clip(g, 0.06, 1)

        pxy = self._px(grid.reshape(-1, 2)).reshape(nu, nv + 1, 2)
        lo_, hi_ = pxy.reshape(-1, 2).min(0) // 16 - 3, pxy.reshape(-1, 2).max(0) // 16 + 4
        x0, y0 = np.maximum(lo_, 0)
        x1, y1 = np.minimum(hi_, [self.g.shape[1], self.g.shape[0]])
        tg = np.zeros((y1 - y0, x1 - x0), np.uint8)
        ta = np.zeros_like(tg)
        pxy = pxy - np.array([x0, y0]) * 16
        quads = np.stack([pxy[:-1, :-1], pxy[1:, :-1], pxy[1:, 1:], pxy[:-1, 1:]], 2).reshape(-1, 4, 2)
        on = al.reshape(-1) > 0.004
        gi = np.round(g.reshape(-1) * 255).astype(int)
        ai = np.round(al.reshape(-1) * 255).astype(int)
        for n_ in np.nonzero(on)[0]:
            cv2.fillConvexPoly(tg, quads[n_], int(gi[n_]), cv2.LINE_8, 4)
            cv2.fillConvexPoly(ta, quads[n_], int(ai[n_]), cv2.LINE_8, 4)
        who = {}
        if ids:
            # A strand is whole locks where there are enough of them.
            part = ci * len(ids) // clumps if clumps >= len(ids) else (q * len(ids)).astype(int)
            of = np.asarray(ids)[np.clip(part, 0, len(ids) - 1)].reshape(-1)
            ti = np.zeros_like(tg)
            for n_ in np.nonzero(on)[0]:
                cv2.fillConvexPoly(ti, quads[n_], int(of[n_]), cv2.LINE_8, 4)
            who = {int(k): (ti == k).astype(np.float32) for k in set(ids)}
        self.put(tg.astype(np.float32) / 255, ta.astype(np.float32) / 255, (y0, y1, x0, x1), who=who)

    def shade(self, mask_fn, amount):
        """Darkens the paint: mask_fn(x, y) gives 0..1 in master pixels."""
        yy, xx = np.mgrid[0 : self.g.shape[0], 0 : self.g.shape[1]].astype(np.float32)
        self.g *= 1 - amount * np.clip(mask_fn(xx / SS + X0, yy / SS + Y0), 0, 1)

    def erase(self, mask):
        """Removes paint where mask (0..1, master size) is set."""
        m = cv2.resize(mask[Y0:Y1, X0:X1], (self.a.shape[1], self.a.shape[0]), interpolation=cv2.INTER_LINEAR)
        self.a *= 1 - m
        for w in self.who.values():
            w *= 1 - m

    def finish(self, outline=0.34, skin=None):
        """Outer contour (not where soft paint meets skin = the bald base's alpha), then down to master size: (grey, alpha) as 0..1 floats."""
        solid = (self.a > 0.5).astype(np.uint8)
        d = cv2.distanceTransform(solid, cv2.DIST_L2, 5) / SS
        k = (1 - smooth(d, 0.4, 1.5)) * solid
        if skin is not None:
            up = cv2.resize(skin[Y0:Y1, X0:X1], (k.shape[1], k.shape[0]), interpolation=cv2.INTER_LINEAR)
            k = k * (1 - np.clip(cv2.GaussianBlur(self.soft, (0, 0), 1.5 * SS) * 3, 0, 1) * up)
        g = self.g * (1 - k) + np.minimum(self.g, outline) * k
        size = (X1 - X0, Y1 - Y0)
        pa = cv2.resize(self.a, size, interpolation=cv2.INTER_AREA)
        pg = cv2.resize(g * self.a, size, interpolation=cv2.INTER_AREA) / np.maximum(pa, 1e-4)
        G, A = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
        G[Y0:Y1, X0:X1], A[Y0:Y1, X0:X1] = pg, pa
        A[A < 0.02] = 0
        return np.clip(G, 0, 1), np.clip(A, 0, 1)

    def strands(self):
        """{number: how much of each pixel (0..1, master size) is that strand's}."""
        out = {}
        for k, m in self.who.items():
            M = np.zeros((H, W), np.float32)
            M[Y0:Y1, X0:X1] = cv2.resize(m, (X1 - X0, Y1 - Y0), interpolation=cv2.INTER_AREA)
            out[k] = M
        return out


def to_rgba(G, A):
    """Greyscale layer with warm shadows: dark parts lean red, so blond does not turn olive and
    brown stays rich (the game multiplies by the chosen colour)."""
    G = np.power(G, 0.8)  # lift the middle tones: the swatch colour should be what you get
    warm = (G * (1 - G))[..., None] * np.array([0.0, 0.25, 0.42], np.float32)
    # The validator allows an average saturation of 25 of 255 in tintable art.
    rgb = G[..., None] - np.minimum(warm, 0.088)
    out = np.dstack([np.round(rgb * 255), np.round(A * 255)]).astype(np.uint8)
    out[out[..., 3] == 0] = 0
    return out


def strand_map(strands, alpha):
    """Which strand each pixel belongs to, as a picture the game reads (src/ui/strands.ts): red = its
    number x 16, green = how much of the pixel is hers to colour (a hair tie is not)."""
    out = np.zeros((H, W, 3), np.uint8)
    if not strands:
        return out
    nums = np.array(sorted(strands))
    share = np.stack([strands[k] for k in nums]) / np.maximum(alpha, 1e-3)
    best = share.argmax(0)
    # Where two strands meet they share a pixel; together they have all of it.
    much = smooth(share.sum(0), 0.2, 0.8) * (alpha > 0.02)
    out[..., 0] = np.where(much > 0.03, nums[best] * 16, 0)
    out[..., 1] = np.where(much > 0.03, np.round(much * 255), 0)
    return out
