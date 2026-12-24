#!/usr/bin/env python3
"""Tests des moteurs de patch du patcher web (www/patcher/patcher.js).

1. Génère des sources aléatoires, des cibles modifiées et des patchs valides
   (encodeurs Python simples) pour IPS, BPS, UPS, PPF1/2/3, APS (GBA et N64).
2. Applique chaque patch avec un décodeur Python de référence et compare octet par octet.
3. Si node est installé, applique aussi les mêmes patchs avec le vrai code de patcher.js
   (fonctions pures de PatcherEngine) via run_js.js.

Usage : python tools/tests_patcher/test_patcher.py
"""
import bz2
import hashlib
import os
import random
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
PATCHER_JS = os.path.normpath(os.path.join(HERE, "..", "..", "www", "patcher", "patcher.js"))


class PatchError(Exception):
    pass


def crc(b):
    return zlib.crc32(bytes(b)) & 0xFFFFFFFF


def le32(n):
    return struct.pack("<I", n)


# ------------------------------------------------------------ varint (BPS/UPS)
def enc_vint(n):
    out = bytearray()
    while True:
        x = n & 0x7F
        n >>= 7
        if n == 0:
            out.append(0x80 | x)
            break
        out.append(x)
        n -= 1
    return bytes(out)


def dec_vint(b, pos):
    data, shift = 0, 1
    while True:
        x = b[pos]
        pos += 1
        data += (x & 0x7F) * shift
        if x & 0x80:
            break
        shift <<= 7
        data += shift
    return data, pos


# ------------------------------------------------------------------- BPS
def enc_bps(src, tgt):
    out = bytearray(b"BPS1")
    out += enc_vint(len(src)) + enc_vint(len(tgt)) + enc_vint(0)
    K = 8
    sidx = {}
    for i in range(len(src) - K + 1):
        sidx.setdefault(bytes(src[i:i + K]), i)
    tidx = {}
    o = 0
    srel = 0
    trel = 0
    pend = bytearray()

    def flush():
        nonlocal pend
        if pend:
            out.extend(enc_vint(((len(pend) - 1) << 2) | 1))
            out.extend(pend)
            pend = bytearray()

    def rel(d):
        return enc_vint((abs(d) << 1) | (1 if d < 0 else 0))

    while o < len(tgt):
        # SourceRead : mêmes octets à la même position
        n = 0
        while o + n < len(tgt) and o + n < len(src) and src[o + n] == tgt[o + n]:
            n += 1
        if n >= 4:
            flush()
            out.extend(enc_vint(((n - 1) << 2) | 0))
            for j in range(n):
                if o + j + K <= len(tgt):
                    tidx.setdefault(bytes(tgt[o + j:o + j + K]), o + j)
            o += n
            continue
        key = bytes(tgt[o:o + K])
        if len(key) == K and key in sidx:
            s = sidx[key]
            n = 0
            while o + n < len(tgt) and s + n < len(src) and src[s + n] == tgt[o + n]:
                n += 1
            flush()
            out.extend(enc_vint(((n - 1) << 2) | 2))
            out.extend(rel(s - srel))
            srel = s + n
            o += n
            continue
        if len(key) == K and key in tidx:
            s = tidx[key]
            n = 0
            while o + n < len(tgt) and tgt[s + n] == tgt[o + n]:  # recouvrement permis
                n += 1
            flush()
            out.extend(enc_vint(((n - 1) << 2) | 3))
            out.extend(rel(s - trel))
            trel = s + n
            o += n
            continue
        if o >= K - 1 and o - K + 1 >= 0 and len(tgt[o - K + 1:o + 1]) == K:
            tidx.setdefault(bytes(tgt[o - K + 1:o + 1]), o - K + 1)
        pend.append(tgt[o])
        o += 1
    flush()
    out += le32(crc(src)) + le32(crc(tgt))
    out += le32(crc(out))
    return bytes(out)


def dec_bps(src, patch):
    if patch[:4] != b"BPS1":
        raise PatchError("magic")
    end = len(patch) - 12
    scrc, tcrc, pcrc = struct.unpack("<III", patch[end:])
    if crc(patch[:-4]) != pcrc:
        raise PatchError("CRC32 du patch")
    pos = 4
    ssz, pos = dec_vint(patch, pos)
    tsz, pos = dec_vint(patch, pos)
    msz, pos = dec_vint(patch, pos)
    pos += msz
    if crc(src) != scrc or len(src) != ssz:
        raise PatchError("CRC32 attendu %08X, trouvé %08X" % (scrc, crc(src)))
    out = bytearray()
    srel = trel = 0
    while pos < end:
        d, pos = dec_vint(patch, pos)
        cmd, ln = d & 3, (d >> 2) + 1
        if cmd == 0:
            out += src[len(out):len(out) + ln]
        elif cmd == 1:
            out += patch[pos:pos + ln]
            pos += ln
        elif cmd == 2:
            x, pos = dec_vint(patch, pos)
            srel += -(x >> 1) if x & 1 else (x >> 1)
            out += src[srel:srel + ln]
            srel += ln
        else:
            x, pos = dec_vint(patch, pos)
            trel += -(x >> 1) if x & 1 else (x >> 1)
            for _ in range(ln):
                out.append(out[trel])
                trel += 1
    if len(out) != tsz or crc(out) != tcrc:
        raise PatchError("sortie")
    return bytes(out)


# ------------------------------------------------------------------- UPS
def enc_ups(src, tgt):
    out = bytearray(b"UPS1") + enc_vint(len(src)) + enc_vint(len(tgt))
    n = max(len(src), len(tgt))
    a = bytes(src) + b"\0" * (n - len(src))
    b = bytes(tgt) + b"\0" * (n - len(tgt))
    last = 0
    i = 0
    while i < n:
        if a[i] == b[i]:
            i += 1
            continue
        out += enc_vint(i - last)
        while i < n and a[i] != b[i]:
            out.append(a[i] ^ b[i])
            i += 1
        out.append(0)
        i += 1
        last = i
    out += le32(crc(src)) + le32(crc(tgt))
    out += le32(crc(out))
    return bytes(out)


def dec_ups(src, patch):
    if patch[:4] != b"UPS1":
        raise PatchError("magic")
    end = len(patch) - 12
    scrc, tcrc, pcrc = struct.unpack("<III", patch[end:])
    if crc(patch[:-4]) != pcrc:
        raise PatchError("CRC32 du patch")
    pos = 4
    ssz, pos = dec_vint(patch, pos)
    tsz, pos = dec_vint(patch, pos)
    if len(src) == ssz and crc(src) == scrc:
        osz, ecrc = tsz, tcrc
    elif len(src) == tsz and crc(src) == tcrc:
        osz, ecrc = ssz, scrc
    else:
        raise PatchError("CRC32 attendu %08X, trouvé %08X" % (scrc, crc(src)))
    out = bytearray(src) + bytearray(max(ssz, tsz) - len(src))
    off = 0
    while pos < end:
        d, pos = dec_vint(patch, pos)
        off += d
        while True:
            x = patch[pos]
            pos += 1
            if off < len(out):
                out[off] ^= x
            off += 1
            if x == 0:
                break
    out = bytes(out[:osz])
    if crc(out) != ecrc:
        raise PatchError("sortie")
    return out


# ------------------------------------------------------------------- IPS
def diff_runs(src, tgt):
    """Segments (offset, octets) de tgt qui diffèrent de src (src étendu de zéros)."""
    a = bytes(src) + b"\0" * max(0, len(tgt) - len(src))
    runs = []
    i = 0
    while i < len(tgt):
        if a[i] == tgt[i]:
            i += 1
            continue
        j = i
        gap = 0
        while j < len(tgt) and gap < 6:
            if a[j] == tgt[j]:
                gap += 1
            else:
                gap = 0
            j += 1
        j -= gap
        runs.append((i, bytes(tgt[i:j])))
        i = j
    return runs


def enc_ips(src, tgt, truncate=False):
    out = bytearray(b"PATCH")
    for off, data in diff_runs(src, tgt):
        if off == 0x454F46:
            continue
        for k in range(0, len(data), 0xFFFF):
            chunk = data[k:k + 0xFFFF]
            o = off + k
            if len(chunk) >= 10 and len(set(chunk)) == 1:
                out += o.to_bytes(3, "big") + b"\0\0" + len(chunk).to_bytes(2, "big") + chunk[:1]
            else:
                out += o.to_bytes(3, "big") + len(chunk).to_bytes(2, "big") + chunk
    out += b"EOF"
    if truncate:
        out += len(tgt).to_bytes(3, "big")
    return bytes(out)


def dec_ips(src, patch):
    if patch[:5] != b"PATCH":
        raise PatchError("magic")
    out = bytearray(src)
    pos = 5
    while patch[pos:pos + 3] != b"EOF":
        off = int.from_bytes(patch[pos:pos + 3], "big")
        n = int.from_bytes(patch[pos + 3:pos + 5], "big")
        pos += 5
        if n == 0:
            rl = int.from_bytes(patch[pos:pos + 2], "big")
            v = patch[pos + 2]
            pos += 3
            data = bytes([v]) * rl
        else:
            data = patch[pos:pos + n]
            pos += n
        if off + len(data) > len(out):
            out += bytearray(off + len(data) - len(out))
        out[off:off + len(data)] = data
    pos += 3
    if len(patch) >= pos + 3:
        del out[int.from_bytes(patch[pos:pos + 3], "big"):]
    return bytes(out)


# ------------------------------------------------------------------- PPF
def ppf_desc(text):
    return text.encode("ascii").ljust(50, b" ")


def enc_ppf(version, src, tgt, undo=False, blockcheck=False, diz=False, big_offset=False):
    if version == 1:
        out = bytearray(b"PPF10") + b"\0" + ppf_desc("test ppf1")
    elif version == 2:
        out = bytearray(b"PPF20") + b"\0" + ppf_desc("test ppf2") + le32(len(src)) + bytes(src[0x9320:0x9320 + 1024])
    else:
        out = bytearray(b"PPF30") + b"\2" + ppf_desc("test ppf3")
        out += bytes([0, 1 if blockcheck else 0, 1 if undo else 0, 0])
        if blockcheck:
            out += bytes(src[0x9320:0x9320 + 1024])
    a = bytes(src) + b"\0" * max(0, len(tgt) - len(src))
    for off, data in diff_runs(src, tgt):
        for k in range(0, len(data), 255):
            chunk = data[k:k + 255]
            o = off + k
            out += (struct.pack("<Q", o) if version == 3 else le32(o)) + bytes([len(chunk)]) + chunk
            if version == 3 and undo:
                out += a[o:o + len(chunk)]
    if diz:
        out += b"@BEGIN_FILE_ID.DIZ" + b"Test\r\n" + b"@END_FILE_ID.DIZ" + le32(22)
    return bytes(out)


def dec_ppf(src, patch):
    if patch[:3] != b"PPF":
        raise PatchError("magic")
    v = patch[3] - 0x30
    undo = False
    if v == 1:
        pos = 56
    elif v == 2:
        if struct.unpack("<I", patch[56:60])[0] != len(src):
            raise PatchError("taille")
        pos = 1084
    else:
        undo = patch[58] == 1
        pos = 1084 if patch[57] == 1 else 60
    out = bytearray(src)
    while pos < len(patch):
        if patch[pos:pos + 18] == b"@BEGIN_FILE_ID.DIZ":
            break
        if v == 3:
            off = struct.unpack("<Q", patch[pos:pos + 8])[0]
            pos += 8
        else:
            off = struct.unpack("<I", patch[pos:pos + 4])[0]
            pos += 4
        n = patch[pos]
        pos += 1
        data = patch[pos:pos + n]
        pos += n * (2 if undo else 1)
        if off + n > len(out):
            out += bytearray(off + n - len(out))
        out[off:off + n] = data
    return bytes(out)


# ------------------------------------------------------------------- APS
def enc_aps_gba(src, tgt):
    out = bytearray(b"APS1") + le32(len(src)) + le32(len(tgt))
    a = bytes(src) + b"\0" * max(0, len(tgt) - len(src))
    for off in range(0, len(tgt), 0x10000):
        blk_t = bytes(tgt[off:off + 0x10000]).ljust(0x10000, b"\0")
        blk_s = a[off:off + 0x10000].ljust(0x10000, b"\0")
        if blk_t != blk_s:
            out += le32(off) + struct.pack("<HH", 0, 0)  # CRC16 non vérifiés par le patcher
            out += bytes(x ^ y for x, y in zip(blk_s, blk_t))
    return bytes(out)


def dec_aps_gba(src, patch):
    osz, nsz = struct.unpack("<II", patch[4:12])
    if len(src) != osz:
        raise PatchError("taille")
    out = bytearray(src[:nsz]) + bytearray(max(0, nsz - len(src)))
    for pos in range(12, len(patch), 0x10008):
        off = struct.unpack("<I", patch[pos:pos + 4])[0]
        for i in range(min(0x10000, nsz - off)):
            out[off + i] ^= patch[pos + 8 + i]
    return bytes(out)


def enc_aps_n64(src, tgt, n64_header=True):
    out = bytearray(b"APS10") + bytes([1 if n64_header else 0, 0]) + ppf_desc("test aps n64")
    if n64_header:
        out += b"\0" + b"NAB" + b"E" + bytes(8) + bytes(5)
    out += le32(len(tgt))
    for off, data in diff_runs(src, tgt):
        k = 0
        while k < len(data):
            chunk = data[k:k + 255]
            o = off + k
            if len(chunk) >= 6 and len(set(chunk)) == 1:
                out += le32(o) + b"\0" + chunk[:1] + bytes([len(chunk)])
            else:
                out += le32(o) + bytes([len(chunk)]) + chunk
            k += 255
    return bytes(out)


def dec_aps_n64(src, patch):
    pos = 57 + (18 if patch[5] == 1 else 0)
    sz = struct.unpack("<I", patch[pos:pos + 4])[0]
    pos += 4
    out = bytearray(src[:sz]) + bytearray(max(0, sz - len(src)))
    while pos < len(patch):
        off = struct.unpack("<I", patch[pos:pos + 4])[0]
        n = patch[pos + 4]
        pos += 5
        if n == 0:
            v, rl = patch[pos], patch[pos + 1]
            pos += 2
            data = bytes([v]) * rl
        else:
            data = patch[pos:pos + n]
            pos += n
        out[off:off + len(data)] = data
    return bytes(out)


# --------------------------------------------------------------- jeux d'essai
# ---------- RUP (NINJA 2.0) ----------
def _rup_int(n):
    o = n.to_bytes((n.bit_length() + 7) // 8, "little")
    return bytes([len(o)]) + o


def enc_rup(src, tgt):
    out = bytearray(b"NINJA2" + b"\x01")
    out += b"\0" * (0x800 - len(out))
    out += b"\x01" + _rup_int(0) + b"\0" + _rup_int(len(src)) + _rup_int(len(tgt))
    out += hashlib.md5(src).digest() + hashlib.md5(tgt).digest()
    n = min(len(src), len(tgt))
    if len(src) != len(tgt):
        reste = src[n:] if len(src) > len(tgt) else tgt[n:]
        out += (b"M" if len(src) > len(tgt) else b"A") + _rup_int(len(reste)) + bytes(x ^ 0xFF for x in reste)
    i = 0
    while i < n:
        if src[i] == tgt[i]:
            i += 1
            continue
        j = i
        while j < n and src[j] != tgt[j]:
            j += 1
        out += b"\x02" + _rup_int(i) + _rup_int(j - i) + bytes(x ^ y for x, y in zip(src[i:j], tgt[i:j]))
        i = j
    return bytes(out + b"\0")


def dec_rup(src, patch):
    pos = 0x800

    def lire(n):
        nonlocal pos
        pos += n
        return patch[pos - n:pos]

    def ent():
        return int.from_bytes(lire(lire(1)[0]), "little")
    assert patch[:6] == b"NINJA2" and lire(1) == b"\x01"
    lire(ent())
    lire(1)
    ts, tt = ent(), ent()
    ms, mt = lire(16), lire(16)
    deb = b""
    if ts != tt:
        lire(1)
        deb = bytes(x ^ 0xFF for x in lire(ent()))
    aller = hashlib.md5(src).digest() == ms
    if not aller and hashlib.md5(src).digest() != mt:
        raise PatchError("MD5 attendu")
    out = bytearray(src) + b"\0" * (max(ts, tt) - len(src))
    while lire(1) == b"\x02":
        o = ent()
        for k, x in enumerate(lire(ent())):
            out[o + k] ^= x
    fin = tt if aller else ts
    if fin > min(ts, tt):
        out[min(ts, tt):] = deb
    return bytes(out[:fin])


# ---------- BDF (BSDIFF40) ----------
def _i64(n):
    return (abs(n) | ((1 << 63) if n < 0 else 0)).to_bytes(8, "little")


def enc_bdf(src, tgt):
    # Deux triplets, dont un avec recul dans la source, puis la fin en données ajoutées.
    n = min(len(src), len(tgt))
    m = n // 2
    recul = 100
    zones = [(0, m, 0), (m, n, m - recul)]
    ctrl = _i64(m) + _i64(0) + _i64(-recul) + _i64(n - m) + _i64(len(tgt) - n) + _i64(0)
    diff = bytes((tgt[a + k] - src[s + k]) & 255 for a, b, s in zones for k in range(b - a))
    c, d, e = (bz2.compress(x) for x in (ctrl, diff, tgt[n:]))
    return b"BSDIFF40" + _i64(len(c)) + _i64(len(d)) + _i64(len(tgt)) + c + d + e


def dec_bdf(src, patch):
    lc, ld, taille = (int.from_bytes(patch[o:o + 8], "little") for o in (8, 16, 24))
    ctrl = bz2.decompress(patch[32:32 + lc])
    diff = bz2.decompress(patch[32 + lc:32 + lc + ld])
    extra = bz2.decompress(patch[32 + lc + ld:])
    out, d, e, s = bytearray(), 0, 0, 0
    for o in range(0, len(ctrl), 24):
        x, y, z = (int.from_bytes(ctrl[o + k:o + k + 8], "little") for k in (0, 8, 16))
        if z >> 63:
            z = -(z & ((1 << 63) - 1))
        out += bytes((diff[d + k] + (src[s + k] if s + k < len(src) else 0)) & 255 for k in range(x))
        out += extra[e:e + y]
        d, e, s = d + x, e + y, s + x + z
    assert len(out) == taille
    return bytes(out)


def make_pair(rng, size, tgt_size=None, edits=12):
    """Source aléatoire (avec zones répétitives) et cible modifiée."""
    src = bytearray(rng.randbytes(size))
    src[1000:1500] = bytes([0x55]) * 500
    tgt = bytearray(src)
    for _ in range(edits):
        p = rng.randrange(0, len(tgt) - 300)
        kind = rng.choice(["rand", "fill", "copy"])
        n = rng.randrange(1, 250)
        if kind == "rand":
            tgt[p:p + n] = rng.randbytes(n)
        elif kind == "fill":
            tgt[p:p + n] = bytes([rng.randrange(1, 255)]) * n
        else:
            q = rng.randrange(0, len(src) - n)
            tgt[p:p + n] = src[q:q + n]
    # Zone répétée (TargetCopy pour BPS)
    tgt[3000:3016] = b"ABCDEFGH" * 2
    tgt[3016:3200] = tgt[3000:3016] * 11 + tgt[3000:3008]
    if tgt_size is not None:
        if tgt_size > len(tgt):
            tgt += rng.randbytes(tgt_size - len(tgt))
        else:
            del tgt[tgt_size:]
    return bytes(src), bytes(tgt)


def build_cases():
    rng = random.Random(1234)
    cases = []  # (nom, format, src, patch, attendu, ref_decode)

    def add(name, fmt, src, patch, expected, ref):
        cases.append((name, fmt, src, patch, expected, ref))

    S = 70000
    s, t = make_pair(rng, S)
    add("ips_meme_taille", "ips", s, enc_ips(s, t), t, dec_ips)
    s2, t2 = make_pair(rng, S, S + 5000)
    add("ips_agrandi", "ips", s2, enc_ips(s2, t2), t2, dec_ips)
    s3, t3 = make_pair(rng, S, S - 4000)
    add("ips_tronque", "ips", s3, enc_ips(s3, t3, truncate=True), t3, dec_ips)

    add("bps_meme_taille", "bps", s, enc_bps(s, t), t, dec_bps)
    add("bps_agrandi", "bps", s2, enc_bps(s2, t2), t2, dec_bps)
    add("bps_reduit", "bps", s3, enc_bps(s3, t3), t3, dec_bps)

    add("ups_meme_taille", "ups", s, enc_ups(s, t), t, dec_ups)
    add("ups_agrandi", "ups", s2, enc_ups(s2, t2), t2, dec_ups)
    add("ups_reduit", "ups", s3, enc_ups(s3, t3), t3, dec_ups)
    add("ups_sens_inverse", "ups", t2, enc_ups(s2, t2), s2, dec_ups)

    add("ppf1", "ppf", s, enc_ppf(1, s, t), t, dec_ppf)
    add("ppf2", "ppf", s, enc_ppf(2, s, t), t, dec_ppf)
    add("ppf2_diz", "ppf", s, enc_ppf(2, s, t, diz=True), t, dec_ppf)
    add("ppf3", "ppf", s, enc_ppf(3, s, t), t, dec_ppf)
    add("ppf3_undo_blockcheck", "ppf", s, enc_ppf(3, s, t, undo=True, blockcheck=True), t, dec_ppf)
    add("ppf3_agrandi_diz", "ppf", s2, enc_ppf(3, s2, t2, diz=True), t2, dec_ppf)

    G = 200000
    gs, gt = make_pair(rng, G, G + 70000, edits=30)
    add("aps_gba", "aps", gs, enc_aps_gba(gs, gt), gt, dec_aps_gba)
    ns, nt = make_pair(rng, S, S + 300)
    add("aps_n64", "aps", ns, enc_aps_n64(ns, nt), nt, dec_aps_n64)
    add("aps_simple", "aps", ns, enc_aps_n64(ns, nt, n64_header=False), nt, dec_aps_n64)

    add("rup_meme_taille", "rup", s, enc_rup(s, t), t, dec_rup)
    add("rup_agrandi", "rup", s2, enc_rup(s2, t2), t2, dec_rup)
    add("rup_reduit", "rup", s3, enc_rup(s3, t3), t3, dec_rup)
    add("rup_sens_inverse", "rup", t2, enc_rup(s2, t2), s2, dec_rup)
    add("bdf_meme_taille", "bdf", s, enc_bdf(s, t), t, dec_bdf)
    add("bdf_agrandi", "bdf", s2, enc_bdf(s2, t2), t2, dec_bdf)
    add("bdf_reduit", "bdf", s3, enc_bdf(s3, t3), t3, dec_bdf)

    # Cas d'erreur : mauvaise source (doit lever une erreur « CRC32 attendu »)
    bad = bytearray(s)
    bad[5000] ^= 0xFF
    M_CRC = r"attend une autre version du jeu \(CRC32"
    errors = [
        ("bps_mauvaise_source", "bps", bytes(bad), enc_bps(s, t), M_CRC),
        ("ups_mauvaise_source", "ups", bytes(bad), enc_ups(s, t), M_CRC),
        ("rup_mauvaise_source", "rup", bytes(bad), enc_rup(s, t), M_MD5),
    ]
    extras = build_extras(rng, s, t, s2, bytes(bad), gs, gt, ns, nt)
    return cases, errors, extras


M_MD5 = r"attend une autre version du jeu \(MD5"
M_TAILLE = r"attend une autre version du jeu \(taille"
M_CORROMPU = r"corrompu ou incomplet"
M_INCONNU = r"n.est pas un patch g[ée]r[ée]"
M_ARCHIVE = r"est une archive"
M_CSO = r"ISO compress[ée]e"
M_VIDE = r"est vide \(0 octet\)"
M_PATCH_EN_JEU = r"est un patch, pas un jeu"
M_JEU_EN_PATCH = r"ressemble [àa] un jeu, pas [àa] un patch"
M_PAS_UN_PATCH = r"n.est pas un patch .+ valide"


def ips_records(patch):
    """Positions de début des enregistrements IPS (avant EOF)."""
    pos, out = 5, []
    while patch[pos:pos + 3] != b"EOF":
        out.append(pos)
        n = int.from_bytes(patch[pos + 3:pos + 5], "big")
        pos += 5 + (3 if n == 0 else n)
    return out


def build_extras(rng, s, t, s2, bad, gs, gt, ns, nt):
    """Cas hors référence Python : (genre, nom, fmt, extra, {fichier: octets}).

    Pour err et note : fichiers nom.src et nom.patch. Pour slot : le fichier
    déposé s'appelle nom (avec sa vraie extension), plus nom.jeu pour patch-apply."""
    ex = []

    def err(name, fmt, src, patch):
        ex.append(("err", name, fmt, M_CORROMPU, {name + ".src": src, name + ".patch": bytes(patch)}))

    def note(name, fmt, src, patch, value):
        ex.append(("note", name, fmt, value, {name + ".src": src, name + ".patch": bytes(patch)}))

    # Mauvaise taille de source (PPF2, APS GBA)
    ex.append(("err", "ppf2_mauvaise_taille", "ppf", M_TAILLE,
               {"ppf2_mauvaise_taille.src": s[:60000], "ppf2_mauvaise_taille.patch": enc_ppf(2, s, t)}))
    ex.append(("err", "aps_gba_mauvaise_taille", "aps", M_TAILLE,
               {"aps_gba_mauvaise_taille.src": gs[:150000], "aps_gba_mauvaise_taille.patch": enc_aps_gba(gs, gt)}))

    # Appliqué sans erreur mais source non vérifiable ou bloc différent
    blk = bytearray(s)
    blk[0x9400] ^= 0xFF
    note("ppf3_bloc_mauvaise_source", "ppf", bytes(blk), enc_ppf(3, s, t, blockcheck=True), "bloc")
    note("ips_source_inconnue", "ips", bad, enc_ips(s, t), "aucun")
    note("ppf1_source_inconnue", "ppf", bad, enc_ppf(1, s, t), "aucun")
    note("ppf3_source_inconnue", "ppf", bad, enc_ppf(3, s, t), "aucun")
    note("aps_n64_source_inconnue", "aps", bad, enc_aps_n64(ns, nt), "aucun")

    # Patchs tronqués
    ips = enc_ips(s, t)
    recs = ips_records(ips)
    r = next(p for p in recs if int.from_bytes(ips[p + 3:p + 5], "big") >= 2)
    err("ips_tronque_milieu", "ips", s, ips[:r + 6])
    err("ips_tronque_frontiere", "ips", s, ips[:-3])
    bps, ups = enc_bps(s, t), enc_ups(s, t)
    err("bps_tronque_moitie", "bps", s, bps[:len(bps) // 2])
    err("ups_tronque_moitie", "ups", s, ups[:len(ups) // 2])
    err("ppf2_tronque_500", "ppf", s, enc_ppf(2, s, t)[:500])
    p3 = enc_ppf(3, s, t)
    n3 = p3[68]
    err("ppf3_tronque_milieu", "ppf", s, p3[:60 + 9 + (1 if n3 >= 2 else -4)])
    err("aps_gba_tronque_100", "aps", gs, enc_aps_gba(gs, gt)[:-100])
    an = enc_aps_n64(ns, nt)
    err("aps_n64_tronque_milieu", "aps", ns, an[:75 + 4 + 3])
    err("rup_tronque_moitie", "rup", s, enc_rup(s, t)[:3000])
    err("rup_sans_fin", "rup", s, enc_rup(s, t)[:-1])
    err("bdf_tronque_moitie", "bdf", s, enc_bdf(s, t)[:1000])
    err("bps_tronque_6", "bps", s, bps[:6])
    err("ups_tronque_6", "ups", s, ups[:6])
    err("ppf3_tronque_6", "ppf", s, p3[:6])

    # Octets altérés
    fb = bytearray(bps)
    fb[len(fb) // 2] ^= 0xFF
    err("bps_octet_altere", "bps", s, fb)
    fu = bytearray(ups)
    fu[len(fu) // 2] ^= 0xFF
    err("ups_octet_altere", "ups", s, fu)
    fp = bytearray(p3)
    fp[64:68] = b"\xff\xff\xff\xff"
    err("ppf3_offset_enorme", "ppf", s, fp)
    fa = bytearray(an)
    fa[75:79] = struct.pack("<I", 0xFFFFFFF0)
    err("aps_n64_taille_enorme", "aps", ns, fa)
    fg = bytearray(enc_aps_gba(gs, gt))
    fg[8:12] = struct.pack("<I", 0xFFFFFFF0)
    err("aps_gba_taille_enorme", "aps", gs, fg)

    # Emplacement du patch (interface)
    def slot(name, fmt, data, regex, companion=None):
        files = {name: data}
        if companion is not None:
            files[name + ".jeu"] = companion
        ex.append(("slot", name, fmt, regex, files))

    slot("slot_notes.txt", "patch", b"Ceci est un simple fichier texte.\n" * 20, M_INCONNU)
    slot("slot_archive.zip", "patch", b"PK\x03\x04" + rng.randbytes(2000), M_ARCHIVE)
    slot("slot_jeu.iso", "patch", rng.randbytes(65536), M_JEU_EN_PATCH)
    slot("slot_vide.ips", "patch", b"", M_VIDE)
    slot("slot_faux.ips", "patch-apply", rng.randbytes(3000), M_PAS_UN_PATCH, companion=rng.randbytes(4096))
    slot("slot_faux.xdelta", "patch-apply", rng.randbytes(3000), M_PAS_UN_PATCH, companion=rng.randbytes(4096))
    slot("slot_tronque.xdelta", "patch-apply", b"\xD6\xC3\xC4\x00\x00" + b"\x00\x40" + b"\x11" * 20, M_CORROMPU, companion=rng.randbytes(4096))
    # Emplacement du jeu
    slot("slot_vide.bin", "jeu", b"", M_VIDE)
    slot("slot_patch.bps", "jeu", bps, M_PATCH_EN_JEU)
    slot("slot_jeu_archive.zip", "jeu", b"PK\x03\x04" + rng.randbytes(2000), M_ARCHIVE)
    slot("slot_jeu.cso", "jeu", b"CISO" + rng.randbytes(2000), M_CSO)
    return ex


def write_extras(outdir, extras, manifest):
    for kind, name, fmt, extra, files in extras:
        for fname, data in files.items():
            with open(os.path.join(outdir, fname), "wb") as f:
                f.write(data)
        manifest.append("%s\t%s\t%s\t%s" % (kind, name, fmt, extra))


def detection_checks():
    """Signatures magiques attendues (même logique que detectFormat)."""
    return [
        (b"\xD6\xC3\xC4\x00\x00", "x.bin", "xdelta"), (b"BPS1\x80", "x.ips", "bps"),
        (b"UPS1\x80", "x.bin", "ups"), (b"PPF30\x02", "x", "ppf"), (b"PPF10", "x", "ppf"),
        (b"NINJA2\1", "x", "rup"), (b"BSDIFF40", "x", "bdf"),
        (b"APS1\0\0", "x", "aps"), (b"APS10\0", "x", "aps"), (b"PATCH\0", "x.bps", "ips"),
        (b"\0\0\0\0", "mon.xdelta", "xdelta"), (b"\0\0\0\0", "mon.vcdiff", "xdelta"),
        (b"\0\0\0\0", "mon.zip", None),
    ]


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    fixtures_dir = None
    if "--fixtures" in sys.argv:
        i = sys.argv.index("--fixtures")
        if i + 1 >= len(sys.argv):
            print("--fixtures demande un dossier.")
            return 2
        fixtures_dir = sys.argv[i + 1]
    cases, errors, extras = build_cases()
    fails = 0
    if fixtures_dir:
        os.makedirs(fixtures_dir, exist_ok=True)
        tmp = fixtures_dir
    else:
        tmp = tempfile.mkdtemp(prefix="patcher_tests_")
    manifest = []
    if not fixtures_dir:
        print("== Référence Python (encodeur -> décodeur, comparaison octet par octet) ==")
    for name, fmt, src, patch, expected, ref in cases:
        if not fixtures_dir:
            try:
                got = ref(src, patch)
                ok = got == expected
                info = "" if ok else " (différence à l'octet %d)" % next(
                    (i for i, (x, y) in enumerate(zip(got, expected)) if x != y), min(len(got), len(expected)))
            except Exception as e:  # noqa
                ok, info = False, " (exception : %r)" % e
            print("  [%s] %s : %d octets de patch, %d octets de sortie%s" % ("OK" if ok else "ECHEC", name, len(patch), len(expected), info))
            fails += 0 if ok else 1
        for ext, data in (("src", src), ("patch", patch), ("exp", expected)):
            with open(os.path.join(tmp, name + "." + ext), "wb") as f:
                f.write(data)
        manifest.append("ok\t%s\t%s\t" % (name, fmt))
    for name, fmt, src, patch, regex in errors:
        if not fixtures_dir:
            ref = {"bps": dec_bps, "ups": dec_ups, "rup": dec_rup}[fmt]
            try:
                ref(src, patch)
                ok, msg = False, "aucune erreur"
            except PatchError as e:
                ok, msg = re.search("(CRC32|MD5) attendu", str(e)) is not None, str(e)
            print("  [%s] %s : %s" % ("OK" if ok else "ECHEC", name, msg))
            fails += 0 if ok else 1
        for ext, data in (("src", src), ("patch", patch)):
            with open(os.path.join(tmp, name + "." + ext), "wb") as f:
                f.write(data)
        manifest.append("err\t%s\t%s\t%s" % (name, fmt, regex))
    write_extras(tmp, extras, manifest)
    with open(os.path.join(tmp, "manifest.txt"), "w", newline="\n") as f:
        f.write("\n".join(manifest))
    if fixtures_dir:
        print("%d fichiers de cas écrits dans %s (manifest.txt inclus)." % (len(manifest), tmp))
        return 0

    node = shutil.which("node")
    print("\n== Code JS réel de patcher.js (node) ==")
    if not node:
        print("  node n'est pas installé : tests JS NON exécutés (les fichiers de test sont dans %s)." % tmp)
        print("  Pour les lancer plus tard : node tools/tests_patcher/run_js.js <dossier>")
        js_status = "non exécuté"
    else:
        r = subprocess.run([node, os.path.join(HERE, "run_js.js"), PATCHER_JS, tmp], capture_output=True, text=True)
        print(r.stdout.rstrip())
        if r.returncode != 0:
            print(r.stderr.rstrip())
            fails += 1
        js_status = "OK" if r.returncode == 0 else "ECHEC"
    print("\nRésultat : %d échec(s). JS : %s." % (fails, js_status))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
