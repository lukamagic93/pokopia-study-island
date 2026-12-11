"""
Pokopia V3 Hand-Painted Watercolor & Soft-Touch Polymer-Clay Texture Synthesizer
Pure NumPy procedural generator (runs directly inside Blender 5.3.1 Python).
Generates real packed image textures (512x512) so BOTH Blender Cycles AND Three.js WebGL
display rich painterly brushstrokes, grass blades, tiny flowers, warm crevice AO,
wood grain, gingham weave, and soft clay micro-stipple -- ZERO flat plastic colors!
"""

import math
import os
import bpy
import numpy as np


def _value_noise_2d(h: int, w: int, grid_y: int, grid_x: int, seed: int) -> np.ndarray:
    """Seamless tileable 2D smooth value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    grid = rng.random((grid_y, grid_x), dtype=np.float32)

    ys = np.linspace(0, grid_y, h, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, grid_x, w, endpoint=False, dtype=np.float32)
    yi = np.floor(ys).astype(np.int32)
    xi = np.floor(xs).astype(np.int32)
    yf = ys - yi
    xf = xs - xi
    # Quintic smoothstep
    sy = yf * yf * yf * (yf * (yf * 6.0 - 15.0) + 10.0)
    sx = xf * xf * xf * (xf * (xf * 6.0 - 15.0) + 10.0)

    y0 = yi % grid_y
    y1 = (yi + 1) % grid_y
    x0 = xi % grid_x
    x1 = (xi + 1) % grid_x

    v00 = grid[np.ix_(y0, x0)]
    v10 = grid[np.ix_(y0, x1)]
    v01 = grid[np.ix_(y1, x0)]
    v11 = grid[np.ix_(y1, x1)]

    sx2 = sx[None, :]
    sy2 = sy[:, None]
    top = v00 * (1.0 - sx2) + v10 * sx2
    bot = v01 * (1.0 - sx2) + v11 * sx2
    return top * (1.0 - sy2) + bot * sy2


def _fbm(size: int, octaves, seed: int = 42) -> np.ndarray:
    """Tileable multi-octave fBM normalized to [0, 1]."""
    acc = np.zeros((size, size), dtype=np.float32)
    weight_sum = 0.0
    for idx, (freq, amp) in enumerate(octaves):
        acc += amp * _value_noise_2d(size, size, freq, freq, seed + idx * 97)
        weight_sum += amp
    acc /= max(weight_sum, 1e-6)
    return np.clip(acc, 0.0, 1.0)


def _hex_rgb(hex_str: str) -> np.ndarray:
    h = hex_str.lstrip("#")
    return np.array([int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)], dtype=np.float32) / 255.0


def _save_rgb_image(rgb: np.ndarray, filepath: str, quality: int = 88):
    """Save HxWx3 float [0,1] sRGB array via Blender's native image saver as JPEG or PNG."""
    h, w, _ = rgb.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(rgb, 0.0, 1.0)
    # Blender image buffer is bottom-to-top
    flat = np.flipud(rgba).ravel()

    img_name = os.path.basename(filepath)
    if img_name in bpy.data.images:
        bpy.data.images.remove(bpy.data.images[img_name])
    img = bpy.data.images.new(img_name, width=w, height=h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(flat)

    scene = bpy.context.scene
    prev_fmt = scene.render.image_settings.file_format
    prev_qual = scene.render.image_settings.quality
    prev_cm = scene.render.image_settings.color_mode
    ext = os.path.splitext(filepath)[1].lower()
    if ext in (".jpg", ".jpeg"):
        scene.render.image_settings.file_format = "JPEG"
        scene.render.image_settings.quality = quality
        scene.render.image_settings.color_mode = "RGB"
    else:
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_mode = "RGB"
    img.save_render(filepath, scene=scene)
    scene.render.image_settings.file_format = prev_fmt
    scene.render.image_settings.quality = prev_qual
    scene.render.image_settings.color_mode = prev_cm
    bpy.data.images.remove(img)


def _draw_soft_disk(canvas: np.ndarray, cy: float, cx: float, rad: float, color: np.ndarray, alpha: float = 0.8):
    h, w, _ = canvas.shape
    y0 = max(0, int(cy - rad - 2))
    y1 = min(h, int(cy + rad + 3))
    x0 = max(0, int(cx - rad - 2))
    x1 = min(w, int(cx + rad + 3))
    if y0 >= y1 or x0 >= x1:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1]
    dist = np.sqrt((yy - cy) ** 2 + (xx - cx) ** 2)
    mask = np.clip(1.0 - (dist / max(rad, 1e-4)) ** 2.2, 0.0, 1.0) * alpha
    canvas[y0:y1, x0:x1] = canvas[y0:y1, x0:x1] * (1.0 - mask[:, :, None]) + color[None, None, :] * mask[:, :, None]


def _draw_brush_stroke(canvas: np.ndarray, cy: float, cx: float, length: float, width: float, angle: float, color: np.ndarray, alpha: float = 0.55):
    """Draw a soft elliptical painterly grass-blade or watercolor dab with tile wrapping."""
    h, w, _ = canvas.shape
    r_bound = int(max(length, width) + 3)
    ca = math.cos(angle)
    sa = math.sin(angle)
    for oy in (-h, 0, h):
        for ox in (-w, 0, w):
            scy = cy + oy
            scx = cx + ox
            y0 = max(0, int(scy - r_bound))
            y1 = min(h, int(scy + r_bound + 1))
            x0 = max(0, int(scx - r_bound))
            x1 = min(w, int(scx + r_bound + 1))
            if y0 >= y1 or x0 >= x1:
                continue
            yy, xx = np.mgrid[y0:y1, x0:x1]
            dy = yy - scy
            dx = xx - scx
            u = dx * ca + dy * sa
            v = -dx * sa + dy * ca
            d2 = (u / max(length, 1e-3)) ** 2 + (v / max(width, 1e-3)) ** 2
            mask = np.clip(1.0 - d2, 0.0, 1.0) ** 1.4 * alpha
            canvas[y0:y1, x0:x1] = canvas[y0:y1, x0:x1] * (1.0 - mask[:, :, None]) + color[None, None, :] * mask[:, :, None]


def gen_clay_velvet_normal(size: int = 256, seed: int = 777) -> np.ndarray:
    """Seamless Pop-Mart soft-touch matte polymer-clay micro-velvet tangent-space normal map."""
    h_field = _fbm(size, [(24, 0.45), (48, 0.35), (96, 0.20)], seed=seed)
    # Periodic finite differences for clean tileable derivatives
    dx = (np.roll(h_field, -1, axis=1) - np.roll(h_field, 1, axis=1)) * 2.2
    dy = (np.roll(h_field, -1, axis=0) - np.roll(h_field, 1, axis=0)) * 2.2
    nx = -dx
    ny = -dy
    nz = np.ones_like(h_field, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([
        nx * inv_len * 0.5 + 0.5,
        ny * inv_len * 0.5 + 0.5,
        nz * inv_len * 0.5 + 0.5,
    ], axis=-1)
    return np.clip(rgb, 0.0, 1.0)


def gen_painterly_clay(size: int, base_hex: str, warm_hi_hex: str, shadow_hex: str, seed: int, grain: float = 0.012) -> np.ndarray:
    """Silky-clean Pop-Mart soft-touch matte vinyl/polymer clay (rich vibrant hue, ZERO muddy blotches!)."""
    n_fine = _fbm(size, [(32, 0.55), (64, 0.45)], seed=seed + 501)
    c_base = _hex_rgb(base_hex)
    c_hi = _hex_rgb(warm_hi_hex)
    c_sh = _hex_rgb(shadow_hex)

    # Ultra-clean gentle top-warm to bottom-soft studio gradient (no dark noise clouds!)
    v_grad = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    mix_hi = np.clip((0.55 - v_grad) * 0.22, 0.0, 0.14)
    mix_sh = np.clip((v_grad - 0.55) * 0.22, 0.0, 0.12)

    rgb = np.broadcast_to(c_base, (size, size, 3)).copy()
    rgb = rgb * (1.0 - mix_hi[:, :, None]) + c_hi[None, None, :] * mix_hi[:, :, None]
    rgb = rgb * (1.0 - mix_sh[:, :, None]) + c_sh[None, None, :] * mix_sh[:, :, None]

    # Delicate micro-velvet grain only (tactile vinyl softness without any dirtiness!)
    stipple = (n_fine - 0.5) * (2.0 * grain)
    rgb = np.clip(rgb + stipple[:, :, None], 0.0, 1.0)
    return rgb


def gen_pokopia_grass_top(size: int = 512, seed: int = 101) -> np.ndarray:
    """Vibrant Pokopia sunlit meadow grass with watercolor patches, painterly blades & tiny wildflowers."""
    n_patch = _fbm(size, [(4, 0.5), (8, 0.32), (16, 0.18)], seed=seed)
    n_grain = _fbm(size, [(32, 0.6), (64, 0.4)], seed=seed + 19)

    c_mid = _hex_rgb("#79C752")
    c_sun = _hex_rgb("#A6DE66")
    c_deep = _hex_rgb("#54A143")
    c_blade_hi = _hex_rgb("#BBE977")
    c_blade_lo = _hex_rgb("#488E3C")

    rgb = np.broadcast_to(c_mid, (size, size, 3)).copy()
    t_sun = np.clip((n_patch - 0.46) * 2.1, 0.0, 1.0)
    t_deep = np.clip((0.48 - n_patch) * 2.1, 0.0, 1.0)
    rgb = rgb * (1.0 - t_sun[:, :, None] * 0.58) + c_sun[None, None, :] * (t_sun[:, :, None] * 0.58)
    rgb = rgb * (1.0 - t_deep[:, :, None] * 0.52) + c_deep[None, None, :] * (t_deep[:, :, None] * 0.52)
    rgb += (n_grain[:, :, None] - 0.5) * 0.055

    # Soft painterly grass-tuft brushstrokes
    rng = np.random.default_rng(seed + 77)
    for _ in range(340):
        cy = rng.uniform(0, size)
        cx = rng.uniform(0, size)
        length = rng.uniform(10, 24) * (size / 512.0)
        width = rng.uniform(3.0, 6.2) * (size / 512.0)
        ang = rng.uniform(-0.7, 0.7) + math.pi * 0.5
        col = c_blade_hi if rng.random() > 0.45 else c_blade_lo
        _draw_brush_stroke(rgb, cy, cx, length, width, ang, col, alpha=rng.uniform(0.24, 0.48))

    # Tiny sunlit clover dots & delicate cream/buttercup wildflower specks
    flower_colors = [_hex_rgb("#FFF9DC"), _hex_rgb("#FFE566"), _hex_rgb("#FFD0DC")]
    for _ in range(26):
        fy = rng.uniform(20, size - 20)
        fx = rng.uniform(20, size - 20)
        fc = flower_colors[int(rng.integers(0, len(flower_colors)))]
        rad = rng.uniform(4.0, 6.8) * (size / 512.0)
        _draw_soft_disk(rgb, fy, fx, rad, fc, alpha=0.88)
        _draw_soft_disk(rgb, fy, fx, rad * 0.42, _hex_rgb("#F7AD31"), alpha=0.92)

    # Subtle warm Pokopia bevel-edge border shading so tiled 1x1 grass blocks feel cozy & readable
    yy, xx = np.mgrid[0:size, 0:size]
    edge_dist = np.minimum(np.minimum(yy, size - 1 - yy), np.minimum(xx, size - 1 - xx)) / (size * 0.14)
    edge_ao = np.clip(edge_dist, 0.0, 1.0)
    warm_rim = _hex_rgb("#5EA645")
    rgb = rgb * (0.86 + 0.14 * edge_ao[:, :, None]) + warm_rim[None, None, :] * (0.14 * (1.0 - edge_ao[:, :, None]))
    return np.clip(rgb, 0.0, 1.0)


def gen_pokopia_dirt_side(size: int = 512, seed: int = 202) -> np.ndarray:
    """Warm terracotta-cocoa Pokopia soil wall with clay strata, soft pebbles & top overhang AO."""
    n_strata = _value_noise_2d(size, size, 12, 4, seed=seed)
    n_mottle = _fbm(size, [(6, 0.5), (14, 0.3), (32, 0.2)], seed=seed + 31)

    c_soil = _hex_rgb("#B97A4E")
    c_light = _hex_rgb("#D29668")
    c_dark = _hex_rgb("#8B5637")
    c_pebble_a = _hex_rgb("#CDA07E")
    c_pebble_b = _hex_rgb("#9B6A49")

    rgb = np.broadcast_to(c_soil, (size, size, 3)).copy()
    t_l = np.clip((n_mottle * 0.65 + n_strata * 0.35 - 0.46) * 2.0, 0.0, 1.0)
    t_d = np.clip((0.50 - (n_mottle * 0.6 + n_strata * 0.4)) * 2.0, 0.0, 1.0)
    rgb = rgb * (1.0 - t_l[:, :, None] * 0.45) + c_light[None, None, :] * (t_l[:, :, None] * 0.45)
    rgb = rgb * (1.0 - t_d[:, :, None] * 0.45) + c_dark[None, None, :] * (t_d[:, :, None] * 0.45)

    # Hand-painted clay pebbles & horizontal soil strokes
    rng = np.random.default_rng(seed + 88)
    for _ in range(110):
        cy = rng.uniform(size * 0.16, size * 0.96)
        cx = rng.uniform(0, size)
        col = c_pebble_a if rng.random() > 0.5 else c_pebble_b
        _draw_brush_stroke(
            rgb, cy, cx,
            length=rng.uniform(12, 34) * (size / 512.0),
            width=rng.uniform(4.5, 10.5) * (size / 512.0),
            angle=rng.uniform(-0.18, 0.18),
            color=col,
            alpha=rng.uniform(0.28, 0.52),
        )

    # Warm purple-brown contact AO band near the top (under grass lip) & subtle ground AO at bottom
    v = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    top_ao = np.exp(-((v / 0.19) ** 2)) * 0.46
    bot_ao = np.exp(-(((1.0 - v) / 0.12) ** 2)) * 0.28
    ao_tint = _hex_rgb("#683D2D")
    ao_mask = np.clip(top_ao + bot_ao, 0.0, 0.65)
    rgb = rgb * (1.0 - ao_mask[:, :, None]) + ao_tint[None, None, :] * ao_mask[:, :, None]
    return np.clip(rgb, 0.0, 1.0)


def gen_pokopia_sand(size: int = 512, seed: int = 303) -> np.ndarray:
    """Warm cream-honey Pokopia beach sand with gentle wind ripples & speckled shell flecks."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    warp = _fbm(size, [(4, 0.6), (8, 0.4)], seed=seed)
    ripple = 0.5 + 0.5 * np.sin((yy * 6.0 + xx * 2.0 + warp * 1.1) * 2.0 * math.pi)
    grain = _fbm(size, [(32, 0.55), (64, 0.45)], seed=seed + 23)

    c_sand = _hex_rgb("#F4D99B")
    c_hi = _hex_rgb("#FFF0C5")
    c_sh = _hex_rgb("#DFB774")

    rgb = np.broadcast_to(c_sand, (size, size, 3)).copy()
    rgb = rgb * (1.0 - ripple[:, :, None] * 0.36) + c_hi[None, None, :] * (ripple[:, :, None] * 0.36)
    rgb = rgb * (1.0 - (1.0 - ripple)[:, :, None] * 0.24) + c_sh[None, None, :] * ((1.0 - ripple)[:, :, None] * 0.24)
    rgb += (grain[:, :, None] - 0.5) * 0.06

    rng = np.random.default_rng(seed + 45)
    for _ in range(180):
        cy = rng.uniform(0, size)
        cx = rng.uniform(0, size)
        col = _hex_rgb("#FFF7E4") if rng.random() > 0.5 else _hex_rgb("#CE9F62")
        _draw_soft_disk(rgb, cy, cx, rng.uniform(2.0, 4.8), col, alpha=0.45)
    return np.clip(rgb, 0.0, 1.0)


def gen_pokopia_water(size: int = 512, seed: int = 404) -> np.ndarray:
    """Luminous stylized Pokopia pond water with watercolor caustics & crisp white foam arcs."""
    n_caustic = _fbm(size, [(4, 0.45), (8, 0.35), (16, 0.20)], seed=seed)
    n_ring = _fbm(size, [(6, 0.6), (12, 0.4)], seed=seed + 71)

    c_water = _hex_rgb("#5BC8E8")
    c_deep = _hex_rgb("#35A0CD")
    c_aqua = _hex_rgb("#9AEAF8")
    c_foam = _hex_rgb("#F5FDFF")

    rgb = np.broadcast_to(c_water, (size, size, 3)).copy()
    t_d = np.clip((0.52 - n_caustic) * 2.0, 0.0, 1.0)
    rgb = rgb * (1.0 - t_d[:, :, None] * 0.55) + c_deep[None, None, :] * (t_d[:, :, None] * 0.55)

    # Soft caustic bright ribbons
    caustic_band = np.exp(-(((n_ring - 0.58) / 0.055) ** 2)) * 0.55
    rgb = rgb * (1.0 - caustic_band[:, :, None]) + c_aqua[None, None, :] * caustic_band[:, :, None]

    # Painted curved surface ripple highlights
    rng = np.random.default_rng(seed + 91)
    for _ in range(28):
        cy = rng.uniform(24, size - 24)
        cx = rng.uniform(24, size - 24)
        _draw_brush_stroke(rgb, cy, cx, rng.uniform(18, 42), rng.uniform(2.5, 4.5), rng.uniform(-0.2, 0.2), c_foam, alpha=0.58)

    # Cozy white-aqua rim foam around tile border
    yy, xx = np.mgrid[0:size, 0:size]
    edge = np.minimum(np.minimum(yy, size - 1 - yy), np.minimum(xx, size - 1 - xx)) / (size * 0.11)
    foam_edge = np.clip(1.0 - edge, 0.0, 1.0) ** 1.6 * 0.65
    rgb = rgb * (1.0 - foam_edge[:, :, None]) + c_foam[None, None, :] * foam_edge[:, :, None]
    return np.clip(rgb, 0.0, 1.0)


def gen_pokopia_stone(size: int = 512, seed: int = 505) -> np.ndarray:
    """Warm cream-sandstone rounded flagstones with soft mortar seams & watercolor mottling."""
    n_mottle = _fbm(size, [(5, 0.5), (12, 0.3), (28, 0.2)], seed=seed)
    c_stone = _hex_rgb("#E8DFCF")
    c_warm = _hex_rgb("#F5EFE1")
    c_shade = _hex_rgb("#C9BCAE")
    c_mortar = _hex_rgb("#A6998B")

    rgb = np.broadcast_to(c_stone, (size, size, 3)).copy()
    rgb = rgb * (1.0 - n_mottle[:, :, None] * 0.32) + c_warm[None, None, :] * (n_mottle[:, :, None] * 0.32)
    rgb = rgb * (1.0 - (1.0 - n_mottle)[:, :, None] * 0.25) + c_shade[None, None, :] * ((1.0 - n_mottle)[:, :, None] * 0.25)

    # Soft rounded 2x2 flagstone seams
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    wobble = (n_mottle - 0.5) * 0.025
    fy = np.abs(((yy + wobble) * 2.0) % 1.0 - 0.5) * 2.0
    row_shift = (np.floor((yy + wobble) * 2.0) % 2.0) * 0.5
    fx = np.abs(((xx + row_shift + wobble) * 2.0) % 1.0 - 0.5) * 2.0
    seam = np.maximum(np.clip((fy - 0.90) / 0.10, 0.0, 1.0), np.clip((fx - 0.90) / 0.10, 0.0, 1.0))
    rgb = rgb * (1.0 - seam[:, :, None] * 0.65) + c_mortar[None, None, :] * (seam[:, :, None] * 0.65)

    # Subtle moss accents near joints
    rng = np.random.default_rng(seed + 11)
    for _ in range(36):
        cy = rng.uniform(0, size)
        cx = rng.uniform(0, size)
        _draw_soft_disk(rgb, cy, cx, rng.uniform(6, 15), _hex_rgb("#8CC365"), alpha=0.18)
    return np.clip(rgb, 0.0, 1.0)


def gen_pokopia_wood(size: int = 512, seed: int = 606, light_hex="#E2B47C", dark_hex="#B57E48") -> np.ndarray:
    """Warm hand-painted honey-oak planks with organic wood grain & rounded bevel seams."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    warp = _fbm(size, [(4, 0.6), (10, 0.4)], seed=seed)
    grain_wave = 0.5 + 0.5 * np.sin((yy * 18.0 + warp * 3.8) * 2.0 * math.pi)
    fine = _fbm(size, [(8, 0.5), (32, 0.5)], seed=seed + 17)

    c_l = _hex_rgb(light_hex)
    c_d = _hex_rgb(dark_hex)
    c_seam = _hex_rgb("#7C512B")

    t = np.clip(grain_wave * 0.55 + fine * 0.45, 0.0, 1.0)
    rgb = c_d[None, None, :] * (1.0 - t[:, :, None]) + c_l[None, None, :] * t[:, :, None]

    # 4 plank seams horizontally
    plank_f = np.abs((yy * 4.0) % 1.0 - 0.5) * 2.0
    seam = np.clip((plank_f - 0.91) / 0.09, 0.0, 1.0)
    rgb = rgb * (1.0 - seam[:, :, None] * 0.62) + c_seam[None, None, :] * (seam[:, :, None] * 0.62)
    return np.clip(rgb, 0.0, 1.0)


def gen_pokopia_brick(size: int = 512, seed: int = 707) -> np.ndarray:
    """Warm terracotta & cream garden planter bricks with soft mortar seams."""
    n_m = _fbm(size, [(6, 0.55), (16, 0.45)], seed=seed)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size

    c_brick_a = _hex_rgb("#DC845C")
    c_brick_b = _hex_rgb("#C96F4B")
    c_mortar = _hex_rgb("#EDE2D0")

    row = np.floor(yy * 4.0)
    col = np.floor((xx + (row % 2.0) * 0.25) * 4.0)
    checker = ((row * 7 + col * 13) % 3) / 2.0
    rgb = c_brick_a[None, None, :] * (1.0 - checker[:, :, None] * 0.45) + c_brick_b[None, None, :] * (checker[:, :, None] * 0.45)
    rgb = np.clip(rgb + (n_m[:, :, None] - 0.5) * 0.14, 0.0, 1.0)

    fy = np.abs((yy * 4.0) % 1.0 - 0.5) * 2.0
    fx = np.abs(((xx + (row % 2.0) * 0.25) * 4.0) % 1.0 - 0.5) * 2.0
    seam = np.maximum(np.clip((fy - 0.86) / 0.14, 0.0, 1.0), np.clip((fx - 0.88) / 0.12, 0.0, 1.0))
    rgb = rgb * (1.0 - seam[:, :, None] * 0.82) + c_mortar[None, None, :] * (seam[:, :, None] * 0.82)
    return np.clip(rgb, 0.0, 1.0)


def gen_gingham_fabric(size: int = 512, seed: int = 808) -> np.ndarray:
    """Cozy strawberry-red & warm cream Pokopia picnic gingham with soft cotton weave."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    weave = _fbm(size, [(32, 0.5), (64, 0.5)], seed=seed)

    c_cream = _hex_rgb("#FFF6E6")
    c_pink = _hex_rgb("#F7A09A")
    c_red = _hex_rgb("#E36562")

    sy = ((yy * 8.0) % 1.0) < 0.5
    sx = ((xx * 8.0) % 1.0) < 0.5
    rgb = np.broadcast_to(c_cream, (size, size, 3)).copy()
    xor_mask = np.logical_xor(sy, sx)
    both_mask = np.logical_and(sy, sx)
    rgb[xor_mask] = c_pink
    rgb[both_mask] = c_red
    rgb += (weave[:, :, None] - 0.5) * 0.065
    return np.clip(rgb, 0.0, 1.0)


def gen_woven_boucle(size: int = 512, base_hex: str = "#F7EFE2", seed: int = 909) -> np.ndarray:
    """Soft tufted woven wool/boucle fabric texture for cozy rugs and beanbag sofas."""
    n1 = _fbm(size, [(16, 0.45), (36, 0.35), (72, 0.20)], seed=seed)
    n2 = _fbm(size, [(6, 0.6), (12, 0.4)], seed=seed + 37)
    base = _hex_rgb(base_hex)
    rgb = np.broadcast_to(base, (size, size, 3)).copy()
    rgb += (n1[:, :, None] - 0.5) * 0.11 + (n2[:, :, None] - 0.5) * 0.06
    return np.clip(rgb, 0.0, 1.0)


def build_all_v3_textures(tex_dir: str, force: bool = False) -> dict:
    """Generate and cache all Pokopia V3 painterly textures to disk and return {key: path}."""
    os.makedirs(tex_dir, exist_ok=True)
    specs = {
        # Terrain & architecture (256x256 crisp painterly detail -> 4x smaller GLBs, identical on-screen sharpness!)
        "grass_top": lambda: gen_pokopia_grass_top(256, seed=101),
        "dirt_side": lambda: gen_pokopia_dirt_side(256, seed=202),
        "sand": lambda: gen_pokopia_sand(256, seed=303),
        "water": lambda: gen_pokopia_water(256, seed=404),
        "stone": lambda: gen_pokopia_stone(256, seed=505),
        "wood_honey": lambda: gen_pokopia_wood(256, seed=606, light_hex="#E6BC84", dark_hex="#BC854E"),
        "wood_dark": lambda: gen_pokopia_wood(256, seed=616, light_hex="#B78355", dark_hex="#8B5A33"),
        "brick_warm": lambda: gen_pokopia_brick(256, seed=707),
        "gingham": lambda: gen_gingham_fabric(256, seed=808),
        "boucle_cream": lambda: gen_woven_boucle(256, "#F8F0E3", seed=909),
        "boucle_caramel": lambda: gen_woven_boucle(256, "#D59960", seed=919),
        # High-Definition Authentic Pop-Mart Polymer-Clay Textures (256x256 rich blind-box matte vinyl palette!)
        "clay_duck_yellow": lambda: gen_painterly_clay(256, "#FFA814", "#FFC94D", "#E58208", seed=1101, grain=0.005),
        "clay_duck_orange": lambda: gen_painterly_clay(256, "#F05624", "#FF7F4D", "#C83B12", seed=1102, grain=0.005),
        "clay_duck_bill": lambda: gen_painterly_clay(256, "#F45D2A", "#FF8658", "#CE3E14", seed=1128, grain=0.005),
        "clay_capy_caramel": lambda: gen_painterly_clay(256, "#CB773D", "#E69960", "#A65724", seed=1103, grain=0.005),
        "clay_capy_cocoa": lambda: gen_painterly_clay(256, "#7D401E", "#9E5933", "#5B2B11", seed=1104, grain=0.005),
        "clay_charcoal": lambda: gen_painterly_clay(256, "#2E343E", "#434B59", "#1E222A", seed=1105, grain=0.005),
        "clay_charcoal_trim": lambda: gen_painterly_clay(256, "#454E5E", "#5C677A", "#303744", seed=1122, grain=0.005),
        "clay_olive": lambda: gen_painterly_clay(256, "#5B733E", "#779454", "#42572B", seed=1106, grain=0.005),
        "clay_olive_trim": lambda: gen_painterly_clay(256, "#88A156", "#A4BD72", "#6A823F", seed=1123, grain=0.005),
        # 4-Class Tactical Squad Materials (01 Patrol Blue-Grey / 02 Rock-Orange / 03 Moss-Green / 04 Copper-Red)
        "clay_patrol_navy": lambda: gen_painterly_clay(256, "#324861", "#486280", "#213245", seed=1131, grain=0.005),
        "clay_patrol_slate": lambda: gen_painterly_clay(256, "#5B7188", "#768FA9", "#435669", seed=1132, grain=0.005),
        "clay_patrol_cyan": lambda: gen_painterly_clay(256, "#66C7C4", "#8FE3E0", "#47A5A2", seed=1133, grain=0.005),
        "clay_rock_cream": lambda: gen_painterly_clay(256, "#F0E2CA", "#FFF5E3", "#D6C2A3", seed=1134, grain=0.005),
        "clay_rock_stone": lambda: gen_painterly_clay(256, "#C8B39A", "#DFCCB4", "#A79177", seed=1135, grain=0.005),
        "clay_rock_orange": lambda: gen_painterly_clay(256, "#F5771F", "#FF9A4D", "#D15B0E", seed=1136, grain=0.005),
        "clay_moss_dark": lambda: gen_painterly_clay(256, "#405031", "#586C45", "#2D3922", seed=1137, grain=0.005),
        "clay_moss_lime": lambda: gen_painterly_clay(256, "#A7D938", "#C8F261", "#85B522", seed=1138, grain=0.005),
        "clay_copper_red": lambda: gen_painterly_clay(256, "#6E2B2B", "#8F3D3D", "#4F1D1D", seed=1139, grain=0.005),
        "clay_copper_metal": lambda: gen_painterly_clay(256, "#C97A42", "#E89B64", "#A15C2B", seed=1140, grain=0.005),
        "clay_copper_tan": lambda: gen_painterly_clay(256, "#C7A489", "#E0BFA4", "#A6846A", seed=1141, grain=0.005),
        "clay_teal": lambda: gen_painterly_clay(256, "#4F737B", "#6E959F", "#36545A", seed=1107, grain=0.005),
        "clay_sky": lambda: gen_painterly_clay(256, "#58B4FA", "#8FD0FF", "#348CE0", seed=1108, grain=0.005),
        "clay_coral": lambda: gen_painterly_clay(256, "#FF837A", "#FFADA6", "#E05B52", seed=1109, grain=0.005),
        "clay_cream": lambda: gen_painterly_clay(256, "#FFF9F0", "#FFFFFF", "#EDE0CC", seed=1110, grain=0.004),
        "clay_gold": lambda: gen_painterly_clay(256, "#FFBE2E", "#FFE27A", "#D99210", seed=1111, grain=0.005),
        "clay_leaf": lambda: gen_painterly_clay(256, "#57C94F", "#8AE874", "#389A36", seed=1112, grain=0.005),
        "clay_pink": lambda: gen_painterly_clay(256, "#FF8CA8", "#FFB8CA", "#E06282", seed=1113, grain=0.005),
        "clay_mint": lambda: gen_painterly_clay(256, "#7AEBC7", "#B3F7E0", "#45C29D", seed=1114, grain=0.005),
        "clay_lavender": lambda: gen_painterly_clay(256, "#B99BFF", "#DBC9FF", "#8C68DB", seed=1115, grain=0.005),
        "clay_pigeon_grey": lambda: gen_painterly_clay(256, "#C0CFE0", "#DCE7F5", "#96A9BD", seed=1116, grain=0.005),
        "clay_pigeon_grey_dark": lambda: gen_painterly_clay(256, "#97A8BE", "#B4C4D9", "#74869E", seed=1124, grain=0.005),
        "clay_satchel_tan": lambda: gen_painterly_clay(256, "#BA7240", "#D68E5A", "#945428", seed=1125, grain=0.005),
        "clay_satchel_dark": lambda: gen_painterly_clay(256, "#854D26", "#A3663B", "#633516", seed=1126, grain=0.005),
        "clay_penguin_navy": lambda: gen_painterly_clay(256, "#232936", "#374054", "#151924", seed=1117, grain=0.005),
        "clay_khaki": lambda: gen_painterly_clay(256, "#CEB786", "#E8D3A5", "#AA9262", seed=1118, grain=0.005),
        "clay_khaki_dark": lambda: gen_painterly_clay(256, "#A68E5E", "#C2AA78", "#856E42", seed=1127, grain=0.005),
        "clay_iron": lambda: gen_painterly_clay(256, "#4C4759", "#69637A", "#322E3D", seed=1119, grain=0.006),
        "clay_brass": lambda: gen_painterly_clay(256, "#EBB548", "#FFD97D", "#BA8123", seed=1120, grain=0.006),
        "clay_lava": lambda: gen_painterly_clay(256, "#FF8A1F", "#FFE054", "#E64612", seed=1121, grain=0.006),
    }

    paths = {}
    for key, fn in specs.items():
        out_path = os.path.join(tex_dir, f"tex_{key}.jpg")
        if force or not os.path.exists(out_path):
            rgb = fn()
            _save_rgb_image(rgb, out_path, quality=92)
        paths[key] = out_path

    # Seamless lossless micro-velvet normal map for Pop-Mart soft-touch polymer clay!
    norm_path = os.path.join(tex_dir, "tex_clay_velvet_normal.png")
    if force or not os.path.exists(norm_path):
        n_rgb = gen_clay_velvet_normal(256, seed=777)
        _save_rgb_image(n_rgb, norm_path, quality=100)
    paths["clay_velvet_normal"] = norm_path
    return paths


def make_textured_pbr_mat(
    name: str,
    tex_path: str,
    roughness: float = 0.56,
    metallic: float = 0.0,
    specular_ior: float = 0.36,
    coat_weight: float = 0.04,
    coat_roughness: float = 0.30,
    emission_strength: float = 0.0,
    uv_scale: float = 1.0,
    alpha: float = 1.0,
    normal_path: str = None,
    normal_strength: float = 0.16,
):
    """Create a glTF-2.0-safe Principled BSDF material backed by real Image Texture + optional Velvet Normal Map."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular_ior
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"

    img_name = os.path.basename(tex_path)
    img = bpy.data.images.get(img_name)
    if img is None:
        img = bpy.data.images.load(tex_path, check_existing=True)
    img.colorspace_settings.name = "sRGB"

    uv_node = nt.nodes.new("ShaderNodeUVMap")
    uv_node.uv_map = "UVMap"
    uv_node.location = (-860, 220)

    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = img
    tex_node.location = (-420, 220)

    if abs(uv_scale - 1.0) > 1e-4:
        map_node = nt.nodes.new("ShaderNodeMapping")
        map_node.location = (-640, 220)
        map_node.inputs["Scale"].default_value = (uv_scale, uv_scale, 1.0)
        nt.links.new(uv_node.outputs["UV"], map_node.inputs["Vector"])
        nt.links.new(map_node.outputs["Vector"], tex_node.inputs["Vector"])
    else:
        nt.links.new(uv_node.outputs["UV"], tex_node.inputs["Vector"])

    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    if emission_strength > 0.0 and "Emission Color" in bsdf.inputs:
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    # Optional micro-velvet soft-touch normal map (exported natively as glTF normalTexture!)
    if normal_path and os.path.exists(normal_path):
        n_name = os.path.basename(normal_path)
        n_img = bpy.data.images.get(n_name)
        if n_img is None:
            n_img = bpy.data.images.load(normal_path, check_existing=True)
        n_img.colorspace_settings.name = "Non-Color"

        n_map = nt.nodes.new("ShaderNodeMapping")
        n_map.location = (-640, -140)
        n_map.inputs["Scale"].default_value = (3.5, 3.5, 1.0)
        nt.links.new(uv_node.outputs["UV"], n_map.inputs["Vector"])

        n_tex = nt.nodes.new("ShaderNodeTexImage")
        n_tex.image = n_img
        n_tex.location = (-420, -140)
        nt.links.new(n_map.outputs["Vector"], n_tex.inputs["Vector"])

        norm_node = nt.nodes.new("ShaderNodeNormalMap")
        norm_node.location = (-160, -140)
        norm_node.inputs["Strength"].default_value = normal_strength
        nt.links.new(n_tex.outputs["Color"], norm_node.inputs["Color"])
        nt.links.new(norm_node.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_solid_accent_mat(
    name: str,
    hex_color: str,
    roughness: float = 0.32,
    metallic: float = 0.0,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
):
    """Clean glTF-safe accent material for glossy jet-black eyes, catchlights, or tinted translucent lenses."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    h = hex_color.lstrip("#")
    def _lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    rgba = (_lin(int(h[0:2], 16) / 255.0), _lin(int(h[2:4], 16) / 255.0), _lin(int(h[4:6], 16) / 255.0), 1.0)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission_strength > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def auto_box_uv(obj, scale: float = 1.0):
    """Fast deterministic tri-planar box UV projection directly in bmesh (zero Blender UI context dependency!)."""
    if obj.type != "MESH" or not obj.data:
        return
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale + 0.5, co.y * scale + 0.5
            elif ax >= ay and ax >= az:
                u, v = co.y * scale + 0.5, co.z * scale + 0.5
            else:
                u, v = co.x * scale + 0.5, co.z * scale + 0.5
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(me)
    bm.free()
    me.update()


# Lazy import bmesh only inside Blender
import bmesh  # noqa: E402
