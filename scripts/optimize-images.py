"""Resize and strip metadata (incl. GPS) from property photos in place.
Usage: python3 scripts/optimize-images.py properties/<slug>/media/images/*.jpg
Needs Pillow (pip install pillow). Long edge 2000 px, JPEG quality 80."""
import sys
from PIL import Image, ImageOps

for path in sys.argv[1:]:
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    im.thumbnail((2000, 2000))
    im.info.pop("comment", None)  # Pillow would otherwise re-write the JPEG comment
    im.save(path, "JPEG", quality=80, optimize=True, progressive=True)  # saving without exif drops metadata
    print(f"optimized {path} {im.size[0]}x{im.size[1]}")
