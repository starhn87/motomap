#!/usr/bin/env python3
"""Render the existing marker assets into single-silhouette transition strips."""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets" / "images"
OUTPUT = ASSETS / "marker-morphs"
NATIVE_OUTPUT = ASSETS / "marker-morph-frames"
FRAME_WIDTH, FRAME_HEIGHT = 48, 64
ANCHOR_X, ANCHOR_Y = 24, 36
CIRCLE_SIZE = (30, 30)
# generate-markers.mjs의 핀 중심 y(18)와 viewBox 높이(46)를 사용한다.
PIN_GLYPH_Y = 18 / 46
SCALE, FRAMES = 2, 9
CATEGORIES = ("cafe", "restaurant", "rest_stop", "gas_station", "repair_shop",
              "viewpoint", "gear_shop", "camping", "car_wash")


def endpoint(name, size, anchor_y):
    with Image.open(ASSETS / "markers" / f"{name}.png") as image:
        artwork = image.convert("RGBA").resize(
            tuple(value * SCALE for value in size), Image.Resampling.LANCZOS,
        )
    x = (ANCHOR_X - size[0] / 2) * SCALE
    y = (ANCHOR_Y - size[1] * anchor_y) * SCALE
    frame = Image.new("RGBA", (FRAME_WIDTH * SCALE, FRAME_HEIGHT * SCALE))
    frame.paste(artwork, (round(x), round(y)))
    return frame


def profile(frame, glyph_center):
    pixels = np.asarray(frame, dtype=float) / 255
    pixels[:, :, :3] *= pixels[:, :, 3:4]
    visible = pixels[:, :, 3] > 0.05
    rows = np.flatnonzero(visible.any(axis=1))
    left = np.argmax(visible[rows], axis=1)
    right = visible.shape[1] - np.argmax(visible[rows, ::-1], axis=1) - 1
    return pixels, rows, left, right, glyph_center


def sample(frame_profile, y, fraction):
    pixels, rows, left, right, _ = frame_profile
    minimum = np.interp(y, rows, left)
    maximum = np.interp(y, rows, right)
    x = np.clip(minimum + fraction * (maximum - minimum), 0, pixels.shape[1] - 1)
    y = np.clip(y, 0, pixels.shape[0] - 2)
    x0 = x.astype(int)
    x1 = np.minimum(x0 + 1, pixels.shape[1] - 1)
    y0 = int(y)
    dx = (x - x0)[:, None]
    low = pixels[y0, x0] * (1 - dx) + pixels[y0, x1] * dx
    high = pixels[y0 + 1, x0] * (1 - dx) + pixels[y0 + 1, x1] * dx
    return low * (1 - (y - y0)) + high * (y - y0)


def morph(circle_profile, pin_profile, progress):
    inv = 1 - progress
    width, height = FRAME_WIDTH * SCALE, FRAME_HEIGHT * SCALE
    result = np.zeros((height, width, 4))
    _, circle_rows, circle_left, circle_right, circle_center = circle_profile
    _, pin_rows, pin_left, pin_right, pin_center = pin_profile
    top = circle_rows[0] * inv + pin_rows[0] * progress
    bottom = circle_rows[-1] * inv + pin_rows[-1] * progress

    center = circle_center * inv + pin_center * progress

    for row in range(max(0, int(top)), min(height, int(bottom) + 1)):
        circle_y = np.interp(row, [top, center, bottom], [circle_rows[0], circle_center, circle_rows[-1]])
        pin_y = np.interp(row, [top, center, bottom], [pin_rows[0], pin_center, pin_rows[-1]])
        left = np.interp(circle_y, circle_rows, circle_left) * inv + np.interp(pin_y, pin_rows, pin_left) * progress
        right = np.interp(circle_y, circle_rows, circle_right) * inv + np.interp(pin_y, pin_rows, pin_right) * progress
        columns = np.arange(max(0, int(left)), min(width, int(right) + 2))
        fraction_x = (columns - left) / max(1, right - left)
        # 외곽선은 보간하되 아이콘 안의 그림은 한 원본에서만 가져온다.
        source, source_y = (circle_profile, circle_y) if progress < 0.5 else (pin_profile, pin_y)
        result[row, columns] = sample(source, source_y, fraction_x)

    alpha = result[:, :, 3:4]
    np.divide(result[:, :, :3], alpha, out=result[:, :, :3], where=alpha > 0)
    return Image.fromarray(np.uint8(np.clip(result * 255, 0, 255)))


def render_strip(name, circle, pin, pin_size):
    pin_anchor = 1 - CIRCLE_SIZE[1] / (2 * pin_size[1])
    start = endpoint(circle, CIRCLE_SIZE, 0.5)
    end = endpoint(pin, pin_size, pin_anchor)
    start_profile = profile(start, ANCHOR_Y * SCALE)
    end_profile = profile(end, (ANCHOR_Y + pin_size[1] * (PIN_GLYPH_Y - pin_anchor)) * SCALE)
    strip = Image.new("RGBA", (start.width * FRAMES, start.height))
    for index in range(FRAMES):
        frame = start if index == 0 else end if index == FRAMES - 1 else morph(start_profile, end_profile, index / (FRAMES - 1))
        strip.paste(frame, (start.width * index, 0))
    strip.save(OUTPUT / f"{name}.png", optimize=True)
    return strip


def render_native_frames(strip, name, size, opacity):
    width, height = size
    left = round((ANCHOR_X - width / 2) * SCALE)
    top = round((ANCHOR_Y - height + CIRCLE_SIZE[1] / 2) * SCALE)
    names = []
    for index in range(1, FRAMES - 1):
        x = index * FRAME_WIDTH * SCALE + left
        frame = strip.crop((x, top, x + width * SCALE, top + height * SCALE))
        if opacity < 1:
            frame.putalpha(frame.getchannel("A").point(lambda value: round(value * opacity)))
        stem = f"{name}_{index}"
        frame.save(NATIVE_OUTPUT / f"{stem}.png", optimize=True)
        names.append(requirement("marker-morph-frames", stem))
    return names


def requirement(folder, name):
    return f"require('@/assets/images/{folder}/{name}.png')"


def main():
    OUTPUT.mkdir(exist_ok=True)
    NATIVE_OUTPUT.mkdir(exist_ok=True)
    entries = []
    styles = [(f"{name}{suffix}", f"{name}_circle{suffix}", f"{name}{suffix}", (38, 44), True)
              for name in CATEGORIES for suffix in ("", "_fav")]
    styles.extend([
        ("general", "general_circle", "general", (32, 37), False),
        ("general_fav", "general_circle_fav", "general_fav", (38, 44), False),
        ("general_fav_compact", "general_circle_fav", "general_fav", (32, 37), False),
        ("general_shared_fav", "general_circle", "general_fav", (38, 44), False),
    ])
    for name, circle, pin, size, has_dimmed in styles:
        strip = render_strip(name, circle, pin, size)
        variants = [("", 1), ("_dimmed", 0.52)] if has_dimmed else [("", 1)]
        for suffix, opacity in variants:
            key = "`${" + requirement("markers", circle + suffix) + "}:${" + requirement("markers", pin + suffix) + "}:" + str(size[0]) + "`"
            properties = f"source: {requirement('marker-morphs', name)}, opacity: {opacity}"
            if has_dimmed:
                frames = render_native_frames(strip, name + suffix, size, opacity)
                properties += ",\n    mapFrames: [\n      " + ",\n      ".join(frames) + ",\n    ],"
            entries.append(f"  [{key}]: {{ {properties} }},")
    constants = [
        "// scripts/generate-marker-morphs.py에서 생성한다.",
        f"export const MARKER_MORPH_FRAME = {{ width: {FRAME_WIDTH}, height: {FRAME_HEIGHT}, x: {ANCHOR_X}, y: {ANCHOR_Y}, count: {FRAMES} }};",
        "",
        "export const MARKER_MORPH_IMAGES: Readonly<Record<string, { source: number; opacity: number; mapFrames?: readonly number[] }>> = {",
        *entries,
        "};",
    ]
    (ROOT / "constants" / "markerMorphImages.ts").write_text("\n".join(constants) + "\n")


if __name__ == "__main__":
    main()
