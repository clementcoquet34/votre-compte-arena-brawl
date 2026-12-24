from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]


def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)


def write_png(path, width, height, pixel, alpha=True):
    rows = []
    for y in range(height):
        row = bytearray([0])
        for x in range(width):
            row.extend(pixel((x + 0.5) / width, (y + 0.5) / height))
        rows.append(bytes(row))
    color_type = 6 if alpha else 2
    data = b'\x89PNG\r\n\x1a\n'
    data += chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, color_type, 0, 0, 0))
    data += chunk(b'IDAT', zlib.compress(b''.join(rows), 9))
    data += chunk(b'IEND', b'')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def logo_pixel(u, v, foreground=False, round_icon=False):
    dx = u - 0.5
    dy = v - 0.5
    if round_icon and dx * dx + dy * dy > 0.25:
        return (0, 0, 0, 0)
    color = (0, 0, 0, 0) if foreground else (17, 21, 47, 255)
    outer = abs(dx) * 1.65 + abs(dy) < 0.43
    if outer:
        amount = max(0, min(1, (u + v) / 2))
        color = (round(114 + 141 * amount), round(87 - 8 * amount), round(255 - 101 * amount), 255)
    inner = abs(dx) * 1.65 + abs(dy) < 0.32
    if inner:
        color = (25, 29, 61, 255)
    diamond = abs(dx) + abs(dy) < 0.22
    if diamond:
        color = (66, 232, 255, 255)
        if abs(dx) < 0.025 or abs(dy) < 0.025:
            color = (17, 21, 47, 255)
    if dx * dx + (dy + 0.08) ** 2 < 0.0016:
        color = (255, 247, 174, 255)
    return color


def splash_pixel(u, v, width, height):
    color = (round(17 + 12 * v), round(21 + 8 * u), round(47 + 24 * v))
    dx = u - 0.5
    dy = v - 0.5
    if (dx + 0.42) ** 2 + (dy + 0.35) ** 2 < 0.002:
        color = (63, 45, 118)
    if (dx - 0.43) ** 2 + (dy - 0.36) ** 2 < 0.0015:
        color = (92, 35, 78)
    size = min(width, height) * 0.34
    logo_u = 0.5 + (u - 0.5) * min(width, height) / size
    logo_v = 0.5 + (v - 0.5) * min(width, height) / size
    logo = logo_pixel(logo_u, logo_v, foreground=True)
    if logo[3]:
        return logo[:3]
    return color


def generate_icons():
    densities = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
    for density, size in densities.items():
        folder = ROOT / 'android/app/src/main/res' / f'mipmap-{density}'
        write_png(folder / 'ic_launcher.png', size, size, lambda u, v: logo_pixel(u, v))
        write_png(folder / 'ic_launcher_round.png', size, size, lambda u, v: logo_pixel(u, v, round_icon=True))
        write_png(folder / 'ic_launcher_foreground.png', size, size, lambda u, v: logo_pixel(u, v, foreground=True))


def generate_splashes():
    densities = {'mdpi': (320, 480), 'hdpi': (480, 720), 'xhdpi': (640, 960), 'xxhdpi': (960, 1440), 'xxxhdpi': (1280, 1920)}
    for density, (port_width, port_height) in densities.items():
        for orientation, width, height in [('port', port_width, port_height), ('land', port_height, port_width)]:
            folder = ROOT / 'android/app/src/main/res' / f'drawable-{orientation}-{density}'
            write_png(folder / 'splash.png', width, height, lambda u, v, w=width, h=height: splash_pixel(u, v, w, h), alpha=False)
    write_png(ROOT / 'android/app/src/main/res/drawable/splash.png', 480, 320, lambda u, v: splash_pixel(u, v, 480, 320), alpha=False)


generate_icons()
generate_splashes()
