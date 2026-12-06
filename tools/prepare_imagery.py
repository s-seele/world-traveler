"""Downloads the NASA source imagery and generates the globe textures.

Usage (from the repo root; needs Pillow):
    python tools/prepare_imagery.py <download-dir>

Writes:
    public/textures/{day,night}_{8k,2k}.jpg   base globe textures
    public/tiles/{day,night}/<row>_<col>.jpg  16x8 grid of 22.5° detail tiles

The download dir is a cache outside the repo (the sources are ~35 MB and
are not committed). Both images are public-domain NASA imagery.
"""

import os
import sys
import urllib.request

from PIL import Image

SOURCES = {
    # Blue Marble Next Generation, July 2004, topography + bathymetry, 21600x10800
    "day": "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/"
    "bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x10800.jpg",
    # Black Marble 2016, 3 km resolution, 13500x6750
    "night": "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/"
    "imagerecords/144000/144898/BlackMarble_2016_3km.jpg",
}

BASE_SIZES = ((8192, 85), (2048, 82))  # (width, JPEG quality)
TILE_COLS, TILE_ROWS = 16, 8
TILE_PX = {"day": (1350, 82), "night": (848, 80)}  # (tile size, JPEG quality)

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def download(name, cache_dir):
    path = os.path.join(cache_dir, f"{name}.jpg")
    if not os.path.exists(path):
        print(f"Downloading {name} …")
        urllib.request.urlretrieve(SOURCES[name], path)
    return path


def save(img, path, quality):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "JPEG", quality=quality, optimize=True, progressive=True)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    cache_dir = sys.argv[1]
    os.makedirs(cache_dir, exist_ok=True)
    Image.MAX_IMAGE_PIXELS = None

    for name in SOURCES:
        img = Image.open(download(name, cache_dir)).convert("RGB")

        for width, quality in BASE_SIZES:
            out = img.resize((width, width // 2), Image.LANCZOS)
            save(out, os.path.join(REPO, "public", "textures", f"{name}_{width // 1024}k.jpg"), quality)

        tile_px, quality = TILE_PX[name]
        full = img.resize((TILE_COLS * tile_px, TILE_ROWS * tile_px), Image.LANCZOS)
        for row in range(TILE_ROWS):
            for col in range(TILE_COLS):
                box = (col * tile_px, row * tile_px, (col + 1) * tile_px, (row + 1) * tile_px)
                save(full.crop(box), os.path.join(REPO, "public", "tiles", name, f"{row}_{col}.jpg"), quality)
        print(f"{name}: textures and tiles written")


if __name__ == "__main__":
    main()
