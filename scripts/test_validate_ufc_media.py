import json
import tempfile
import unittest
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageDraw
from scripts.validate_ufc_media import audit, blob_id, validate_role_bytes


def webp(size, opaque=False, lossless=True):
    image = Image.new("RGBA", size, (200, 100, 80, 255) if opaque else (0, 0, 0, 0))
    ImageDraw.Draw(image).ellipse((size[0]//4, 10, size[0]*3//4, size[1]-10), fill=(200,100,80,255))
    output = BytesIO()
    image.save(output, "WEBP", lossless=lossless)
    return output.getvalue()


class UFCMediaGateTests(unittest.TestCase):
    def test_new_media_minimum_and_lossless(self):
        validate_role_bytes("fighter-thumb.webp", webp((436,436)))
        validate_role_bytes("fighter-spotlight.webp", webp((626,800)))
        for name, data in (
            ("fighter-thumb.webp", webp((160,160))),
            ("fighter-thumb.webp", webp((436,320))),
            ("fighter-thumb.webp", webp((436,436), opaque=True)),
            ("fighter-thumb.webp", webp((436,436), lossless=False)),
            ("fighter-thumb.png", webp((436,436))),
            ("fighter-spotlight.webp", webp((460,700))),
        ):
            with self.subTest(name=name):
                with self.assertRaises(ValueError):
                    validate_role_bytes(name, data)

    def test_exact_legacy_bytes_only_and_no_home_recreation(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            directory = root / "public/assets/fighters"
            directory.mkdir(parents=True)
            docs = root / "docs/audits"
            docs.mkdir(parents=True)
            old = webp((160,160))
            (directory / "legacy-thumb.webp").write_bytes(old)
            (docs / "ufc-media-pr8-baseline.json").write_text(json.dumps({
                "blobs": {"legacy-thumb.webp": blob_id(old)}, "unresolvedThumbs": ["legacy-thumb.webp"]}))
            self.assertEqual(audit(root), [])
            (directory / "legacy-thumb.webp").write_bytes(webp((160,160), opaque=True))
            (directory / "fighter.home.webp").write_bytes(old)
            self.assertEqual(len(audit(root)), 2)
