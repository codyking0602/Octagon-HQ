"""Exact image bytes rejected by visual review; shared by ingest and inventory."""
import hashlib

VISUALLY_REJECTED_THUMB_BLOBS = {
    "9ebb2e28083c6672ec382aa903028f90f1df14db",  # Charles Johnson: owner rejected poor framing on UFC 335, Dec 8
    "64f29f5a3427f390edc15bc07e68b5064768ac36",  # first reviewed official source
    "e6ec8d8e3c9572856bd48bdc5eab3fd2ee3bc117",  # second reviewed official source
    # UFC 334 direct ESPN headshots, 2026-11-05, visually rejected in PR #2458.
    "980470d26bea70e9cf8e67363769986a20328005",  # Luis Gurule: yellow rectangle
    "23a9f2d38f63650da1ab0f68a6e72911e222ab2c",  # Charles Radtke: pink rectangle
    "3869ee9959066e4f49c2c73f4d1dc94cdef30578",  # Chris Duncan: red-brown rectangle
    # December 5 hand-reviewed image rejections; never reintroduce these blobs.
    "8911b9172380cccdad1ede8e32d9b4c7fcc14f09",  # Ion Cutelaba original UFC publisher bars
    "b98dc2e3f9b946bf8fbdd8ee6eccf5ebd1533228",  # Ion Cutelaba ESPN white publisher slab
    "82cb47b49c1f66745389aad3fa33f1bd22d72b10",  # Levan Chokheli ESPN vertical red publisher panel
    "93c7c05e316d36653dc5d648041ae5900741ca37",  # Levan Chokheli cleaned but horizontal artifact
    "04fc5856fb706ca07c67fff040021ac34ef6e7cf",  # Mairon Santos ESPN white publisher slab
    "653f407c4b5b9ac1ba1658395bc8efe0e0e7efc9",  # Akbar Abdullaev ESPN tinted publisher slab
    "db96c93a29f1d70034d752ee1939939d67ecebc3",  # Akbar Abdullaev cleaned but publisher lines
    "6f92ca93552ed5c1f626c0e6cd1fb1acbcdb01af",  # Magomed Tuchalov ESPN publisher slab
    "467170b4d35eadc0cca709d7ef67f7e4973a6c2a",  # Magomed Tuchalov cleaned but red publisher block
    "270dd18df233f212176069b09ec051d7d8f16450",  # Nov 28 review: Tuchalov white rectangular artifact
    "d0b8ce5cb683f1f69553a80c0fc6eb83e62c4de2",  # Nov 28 review: Abdullaev right-side white strip
}


def source_thumb_blob_is_rejected(payload):
    blob_hash = hashlib.sha1(
        b"blob " + str(len(payload)).encode("ascii") + b"\x00" + payload
    ).hexdigest()
    return blob_hash in VISUALLY_REJECTED_THUMB_BLOBS
