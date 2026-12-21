"""Write the frame index the canvas player needs to decode an MP4 with WebCodecs.

  python3 scripts/mp4_index.py <video.mp4> <index.json>

Sample offsets are relative to the start of the mdat payload; the player finds
mdat by walking the top-level boxes of the bytes it fetched.

The film is encoded without B-frames, so decode order equals display order and
frame n is simply the n-th sample. For every sample the index stores its byte
offset and size in the MP4 and whether it is a keyframe, plus the codec string and
the avcC record that VideoDecoder.configure() needs. The player can then fetch the
MP4 once, slice samples straight out of the bytes as they arrive and decode only
the frames it needs, with no MP4 parser in the browser.
"""
import base64
import json
import struct
import subprocess
import sys


def boxes(buf, start, end):
    i = start
    while i + 8 <= end:
        size, kind = struct.unpack(">I4s", buf[i : i + 8])
        head = 8
        if size == 1:
            size = struct.unpack(">Q", buf[i + 8 : i + 16])[0]
            head = 16
        elif size == 0:
            size = end - i
        yield kind.decode("latin1"), i + head, i + size
        i += size


def find(buf, path, start=0, end=None):
    """Depth-first search for a box path such as moov/trak/mdia/minf/stbl/stsd."""
    end = len(buf) if end is None else end
    head, *rest = path
    for kind, a, b in boxes(buf, start, end):
        if kind == head:
            if not rest:
                return a, b
            if head == "stsd":
                a += 8  # version/flags + entry count
            if head == "avc1":
                a += 78  # visual sample entry fields before child boxes
            found = find(buf, rest, a, b)
            if found:
                return found
    return None


def main(src, dst):
    buf = open(src, "rb").read()
    avcc = find(buf, ["moov", "trak", "mdia", "minf", "stbl", "stsd", "avc1", "avcC"])
    if not avcc:
        sys.exit("no avcC box: is this an H.264 MP4?")
    desc = buf[avcc[0] : avcc[1]]
    profile, compat, level = desc[1], desc[2], desc[3]
    codec = f"avc1.{profile:02x}{compat:02x}{level:02x}"

    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
        "stream=width,height,r_frame_rate:packet=pts,dts,pos,size,flags", "-of", "json", src]))
    st = probe["streams"][0]
    num, den = (int(x) for x in st["r_frame_rate"].split("/"))
    pk = probe["packets"]
    pts = [int(p["pts"]) for p in pk]
    if pts != sorted(pts):
        sys.exit("frames are reordered (B-frames): encode with bframes=0")
    # offsets are stored relative to the mdat payload, so the index stays valid if a
    # host or tool inserts metadata boxes in front of it (some do: a "uuid" box
    # after ftyp shifts every absolute offset)
    mdat = next((a for kind, a, b in boxes(buf, 0, len(buf)) if kind == "mdat"), None)
    if mdat is None:
        sys.exit("no mdat box")
    frames = [[int(p["pos"]) - mdat, int(p["size"]), 1 if "K" in p["flags"] else 0] for p in pk]
    out = {
        "codec": codec,
        "width": st["width"],
        "height": st["height"],
        "fps": num / den,
        "bytes": len(buf),
        "description": base64.b64encode(desc).decode(),
        "frames": frames,
    }
    with open(dst, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    keys = sum(fr[2] for fr in frames)
    print(f"{dst}: {len(frames)} frames, {keys} keyframes, {codec}, {st['width']}x{st['height']}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
