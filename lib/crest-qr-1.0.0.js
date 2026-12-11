/* crest-qr 1.0.0: a small QR code maker written for House Crest (36f release 1, Join by QR). No third-party code.
 * Byte mode only (UTF-8), error correction L, M, Q or H, versions 1 to 40, the eight masks scored the usual way.
 * CrestQR.encode(text, {ecl, mask, version}) -> {version, size, mask, modules: rows of true (dark) / false}
 * CrestQR.svg(text, {ecl, margin, dark, light, label}) -> an <svg> string (one path; scales to any size). */
(function (root) {
  'use strict';
  var ECL = { L: 0, M: 1, Q: 2, H: 3 }, FORMAT_BITS = [1, 0, 3, 2];
  var ECC_PER_BLOCK = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]];
  var BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]];

  function utf8(text) {
    var s = String(text), out = [], i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) { var d = s.charCodeAt(i + 1); if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function rawModules(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) { var n = Math.floor(ver / 7) + 2; r -= (25 * n - 10) * n - 55; if (ver >= 7) r -= 36; }
    return r;
  }
  function dataCodewords(ver, e) { return Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[e][ver] * BLOCKS[e][ver]; }
  function gfMul(x, y) {
    var z = 0, i;
    for (i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
    return z & 255;
  }
  function rsDivisor(n) {
    var r = [], i, j, root = 1;
    for (i = 0; i < n - 1; i++) r.push(0);
    r.push(1);
    for (i = 0; i < n; i++) {
      for (j = 0; j < n; j++) { r[j] = gfMul(r[j], root); if (j + 1 < n) r[j] ^= r[j + 1]; }
      root = gfMul(root, 2);
    }
    return r;
  }
  function rsRemainder(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) {
      var f = b ^ r.shift();
      r.push(0);
      div.forEach(function (c, i) { r[i] ^= gfMul(c, f); });
    });
    return r;
  }
  function alignPositions(ver, size) {
    if (ver === 1) return [];
    var n = Math.floor(ver / 7) + 2, step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2, r = [6], pos;
    for (pos = size - 7; r.length < n; pos -= step) r.splice(1, 0, pos);
    return r;
  }
  function bit(x, i) { return ((x >>> i) & 1) !== 0; }

  function encode(text, opts) {
    opts = opts || {};
    var e = ECL[String(opts.ecl || 'M').toUpperCase()];
    if (e === undefined) e = 1;
    var bytes = utf8(text), ver = 0, v;
    for (v = Math.max(1, opts.version || 1); v <= 40; v++) {
      var cc = v < 10 ? 8 : 16;
      if (4 + cc + bytes.length * 8 <= dataCodewords(v, e) * 8) { ver = v; break; }
      if (opts.version) break;
    }
    if (!ver) throw new Error('Too long for a QR code');
    // the bits: mode 0100 (bytes), the count, the bytes, up to four 0s, then pad bytes
    var bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    var cap = dataCodewords(ver, e) * 8;
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
    var data = [];
    for (var k = 0; k < bits.length; k += 8) { var by = 0; for (var q = 0; q < 8; q++) by = (by << 1) | bits[k + q]; data.push(by); }
    // error correction blocks, interleaved
    var nb = BLOCKS[e][ver], eccLen = ECC_PER_BLOCK[e][ver], raw = Math.floor(rawModules(ver) / 8);
    var nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(eccLen), blocks = [], at = 0, i, j;
    for (i = 0; i < nb; i++) {
      var dat = data.slice(at, at + shortLen - eccLen + (i < nShort ? 0 : 1));
      at += dat.length;
      var ecc = rsRemainder(dat, div);
      if (i < nShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var all = [];
    for (i = 0; i < blocks[0].length; i++) for (j = 0; j < blocks.length; j++) if (i !== shortLen - eccLen || j >= nShort) all.push(blocks[j][i]);
    // the grid
    var size = ver * 4 + 17, mod = [], fn = [], x, y;
    for (y = 0; y < size; y++) { mod.push([]); fn.push([]); for (x = 0; x < size; x++) { mod[y].push(false); fn[y].push(false); } }
    function setF(x, y, d) { mod[y][x] = d; fn[y][x] = true; }
    for (i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = c[0] + dx, yy = c[1] + dy;
        if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, d !== 2 && d !== 4);
      }
    });
    var al = alignPositions(ver, size), n = al.length;
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (var ay = -2; ay <= 2; ay++) for (var ax = -2; ax <= 2; ax++) setF(al[i] + ax, al[j] + ay, Math.max(Math.abs(ax), Math.abs(ay)) !== 1);
    }
    function formatBits(mask) {
      var d = FORMAT_BITS[e] << 3 | mask, r = d;
      for (var t = 0; t < 10; t++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var b = (d << 10 | r) ^ 0x5412, t2;
      for (t2 = 0; t2 <= 5; t2++) setF(8, t2, bit(b, t2));
      setF(8, 7, bit(b, 6)); setF(8, 8, bit(b, 7)); setF(7, 8, bit(b, 8));
      for (t2 = 9; t2 < 15; t2++) setF(14 - t2, 8, bit(b, t2));
      for (t2 = 0; t2 < 8; t2++) setF(size - 1 - t2, 8, bit(b, t2));
      for (t2 = 8; t2 < 15; t2++) setF(8, size - 15 + t2, bit(b, t2));
      setF(8, size - 8, true);
    }
    formatBits(0);
    if (ver >= 7) {
      var r7 = ver;
      for (i = 0; i < 12; i++) r7 = (r7 << 1) ^ ((r7 >>> 11) * 0x1f25);
      var vb = ver << 12 | r7;
      for (i = 0; i < 18; i++) { var a = size - 11 + i % 3, b = Math.floor(i / 3); setF(a, b, bit(vb, i)); setF(b, a, bit(vb, i)); }
    }
    // the codewords, in the zigzag
    var bi = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
        x = right - j;
        y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
        if (!fn[y][x] && bi < all.length * 8) { mod[y][x] = bit(all[bi >>> 3], 7 - (bi & 7)); bi++; }
      }
    }
    function maskOn(m, x, y) {
      switch (m) {
        case 0: return (x + y) % 2 === 0;
        case 1: return y % 2 === 0;
        case 2: return x % 3 === 0;
        case 3: return (x + y) % 3 === 0;
        case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
        case 5: return x * y % 2 + x * y % 3 === 0;
        case 6: return (x * y % 2 + x * y % 3) % 2 === 0;
        default: return ((x + y) % 2 + x * y % 3) % 2 === 0;
      }
    }
    function applyMask(m) { for (var yy = 0; yy < size; yy++) for (var xx = 0; xx < size; xx++) if (!fn[yy][xx] && maskOn(m, xx, yy)) mod[yy][xx] = !mod[yy][xx]; }
    var mask = typeof opts.mask === 'number' && opts.mask >= 0 && opts.mask <= 7 ? opts.mask : -1;
    if (mask < 0) {
      var best = Infinity;
      for (var m = 0; m < 8; m++) {
        applyMask(m); formatBits(m);
        var p = penalty(mod, size);
        if (p < best) { best = p; mask = m; }
        applyMask(m);
      }
    }
    applyMask(mask); formatBits(mask);
    return { version: ver, size: size, mask: mask, modules: mod };
  }
  // the usual four scores: runs of five or more, 2x2 blocks, finder-like 1:1:3:1:1 patterns, and the dark share
  function penalty(mod, size) {
    var s = 0, x, y, run, prev, i;
    for (y = 0; y < size; y++) {
      for (var dir = 0; dir < 2; dir++) {
        run = 0; prev = null;
        for (x = 0; x < size; x++) {
          var c = dir ? mod[x][y] : mod[y][x];
          if (c === prev) run++; else { if (run >= 5) s += 3 + run - 5; prev = c; run = 1; }
        }
        if (run >= 5) s += 3 + run - 5;
      }
    }
    for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) {
      var c0 = mod[y][x];
      if (c0 === mod[y][x + 1] && c0 === mod[y + 1][x] && c0 === mod[y + 1][x + 1]) s += 3;
    }
    var A = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], B = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    function at(d, a, b) { return (d ? mod[b][a] : mod[a][b]) ? 1 : 0; }
    for (var d2 = 0; d2 < 2; d2++) for (y = 0; y < size; y++) for (x = 0; x + 10 < size; x++) {
      var ma = true, mb = true;
      for (i = 0; i < 11 && (ma || mb); i++) { var v = at(d2, y, x + i); if (v !== A[i]) ma = false; if (v !== B[i]) mb = false; }
      if (ma) s += 40; if (mb) s += 40;
    }
    var dark = 0;
    for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (mod[y][x]) dark++;
    s += Math.floor(Math.abs(dark * 100 / (size * size) - 50) / 5) * 10;
    return s;
  }
  function svg(text, opts) {
    opts = opts || {};
    var q = encode(text, opts), m = opts.margin === undefined ? 4 : opts.margin, w = q.size + m * 2, path = '', x, y;
    for (y = 0; y < q.size; y++) for (x = 0; x < q.size; x++) if (q.modules[y][x]) path += 'M' + (x + m) + ' ' + (y + m) + 'h1v1h-1z';
    var esc = function (t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + w + '" shape-rendering="crispEdges" role="img" aria-label="' + esc(opts.label || 'QR code') + '">' +
      '<rect width="' + w + '" height="' + w + '" fill="' + esc(opts.light || '#ffffff') + '"/><path d="' + path + '" fill="' + esc(opts.dark || '#000000') + '"/></svg>';
  }
  var API = { encode: encode, svg: svg, version: '1.0.0' };
  if (typeof module === 'object' && module && module.exports) module.exports = API; else root.CrestQR = API;
})(typeof self !== 'undefined' ? self : this);
