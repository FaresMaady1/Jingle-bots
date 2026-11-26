/* ===== qr.js - offline QR code maker (no internet needed) =====
   Byte mode, error correction level M, versions 1-10 (texts up to 213 characters).
   Usage:  var canvas = QR.toCanvas("http://...", 8);   // 8 = pixels per square
*/
var QR = (function () {
    // [EC codewords per block, blocks in group 1, data codewords each, blocks in group 2, data codewords each]
    var BLOCKS = [
        null,
        [10, 1, 16, 0, 0],
        [16, 1, 28, 0, 0],
        [26, 1, 44, 0, 0],
        [18, 2, 32, 0, 0],
        [24, 2, 43, 0, 0],
        [16, 4, 27, 0, 0],
        [18, 4, 31, 0, 0],
        [22, 2, 38, 2, 39],
        [22, 3, 36, 2, 37],
        [26, 4, 43, 1, 44]
    ];
    var ALIGN = [
        null,
        [],
        [6, 18],
        [6, 22],
        [6, 26],
        [6, 30],
        [6, 34],
        [6, 22, 38],
        [6, 24, 42],
        [6, 26, 46],
        [6, 28, 50]
    ];

    // ---- GF(256) arithmetic ----
    var EXP = [],
        LOG = [];
    (function () {
        var x = 1;
        for (var i = 0; i < 255; i++) {
            EXP[i] = x;
            LOG[x] = i;
            x <<= 1;
            if (x & 256) x ^= 0x11d;
        }
        for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    })();
    function mul(a, b) {
        return a && b ? EXP[LOG[a] + LOG[b]] : 0;
    }

    // ---- Reed-Solomon error correction codewords of one block ----
    function rsEncode(data, ecLen) {
        var gen = [1],
            i,
            j;
        for (i = 0; i < ecLen; i++) {
            var next = [];
            for (j = 0; j <= gen.length; j++) next.push(0);
            for (j = 0; j < gen.length; j++) {
                next[j] ^= gen[j];
                next[j + 1] ^= mul(gen[j], EXP[i]);
            }
            gen = next;
        }
        var res = data.slice(0);
        for (i = 0; i < ecLen; i++) res.push(0);
        for (i = 0; i < data.length; i++) {
            var coef = res[i];
            if (coef) for (j = 0; j < gen.length; j++) res[i + j] ^= mul(gen[j], coef);
        }
        return res.slice(data.length);
    }

    function utf8Bytes(text) {
        var s = unescape(encodeURIComponent(text)),
            out = [];
        for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
        return out;
    }

    // ---- data + error correction codewords, interleaved ----
    function makeCodewords(bytes, version) {
        var b = BLOCKS[version],
            dataLen = b[1] * b[2] + b[3] * b[4];
        var bits = [],
            i,
            k,
            n,
            g;
        function put(value, len) {
            for (var p = len - 1; p >= 0; p--) bits.push((value >>> p) & 1);
        }
        put(4, 4); // byte mode
        put(bytes.length, version < 10 ? 8 : 16); // character count
        for (i = 0; i < bytes.length; i++) put(bytes[i], 8);
        for (i = 0; i < 4 && bits.length < dataLen * 8; i++) bits.push(0); // terminator
        while (bits.length % 8) bits.push(0);
        var data = [];
        for (i = 0; i < bits.length; i += 8) {
            var v = 0;
            for (k = 0; k < 8; k++) v = (v << 1) | bits[i + k];
            data.push(v);
        }
        for (i = 0; data.length < dataLen; i++) data.push(i % 2 ? 0x11 : 0xec); // padding

        var blocks = [],
            ecs = [],
            pos = 0,
            groups = [
                [b[1], b[2]],
                [b[3], b[4]]
            ];
        for (g = 0; g < 2; g++) {
            for (n = 0; n < groups[g][0]; n++) {
                var block = data.slice(pos, pos + groups[g][1]);
                pos += groups[g][1];
                blocks.push(block);
                ecs.push(rsEncode(block, b[0]));
            }
        }
        var out = [],
            longest = Math.max(b[2], b[4]);
        for (i = 0; i < longest; i++)
            for (n = 0; n < blocks.length; n++) if (i < blocks[n].length) out.push(blocks[n][i]);
        for (i = 0; i < b[0]; i++) for (n = 0; n < ecs.length; n++) out.push(ecs[n][i]);
        return out;
    }

    function maskBit(k, y, x) {
        switch (k) {
            case 0:
                return (x + y) % 2 === 0;
            case 1:
                return y % 2 === 0;
            case 2:
                return x % 3 === 0;
            case 3:
                return (x + y) % 3 === 0;
            case 4:
                return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
            case 5:
                return ((x * y) % 2) + ((x * y) % 3) === 0;
            case 6:
                return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
            default:
                return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
        }
    }

    function penalty(q) {
        var size = q.length,
            p = 0,
            y,
            x,
            t,
            d,
            run,
            dark = 0;
        for (d = 0; d < 2; d++) {
            // runs of 5+ in rows / columns
            for (y = 0; y < size; y++) {
                run = 1;
                for (x = 1; x < size; x++) {
                    var cur = d ? q[x][y] : q[y][x],
                        prev = d ? q[x - 1][y] : q[y][x - 1];
                    if (cur === prev) {
                        run++;
                        if (run === 5) p += 3;
                        else if (run > 5) p++;
                    } else run = 1;
                }
            }
        }
        for (y = 0; y < size - 1; y++)
            for (x = 0; x < size - 1; x++) {
                // 2x2 blocks
                var c = q[y][x];
                if (c === q[y][x + 1] && c === q[y + 1][x] && c === q[y + 1][x + 1]) p += 3;
            }
        var pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0],
            pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
        for (d = 0; d < 2; d++) {
            // finder-like patterns
            for (y = 0; y < size; y++)
                for (x = 0; x + 11 <= size; x++) {
                    var ok1 = true,
                        ok2 = true;
                    for (t = 0; t < 11; t++) {
                        var val = (d ? q[x + t][y] : q[y][x + t]) ? 1 : 0;
                        if (val !== pat1[t]) ok1 = false;
                        if (val !== pat2[t]) ok2 = false;
                    }
                    if (ok1) p += 40;
                    if (ok2) p += 40;
                }
        }
        for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (q[y][x]) dark++;
        p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
        return p;
    }

    // ---- returns the QR matrix: array of rows, true = black square ----
    function encode(text) {
        var bytes = utf8Bytes(text),
            version = 0,
            v,
            r,
            c,
            i,
            j;
        for (v = 1; v <= 10; v++) {
            var b = BLOCKS[v],
                cap = (b[1] * b[2] + b[3] * b[4]) * 8;
            if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap) {
                version = v;
                break;
            }
        }
        if (!version) throw new Error("QR: text is too long");

        var size = version * 4 + 17,
            m = [],
            fn = [];
        for (r = 0; r < size; r++) {
            m.push([]);
            fn.push([]);
            for (c = 0; c < size; c++) {
                m[r].push(false);
                fn[r].push(false);
            }
        }
        function set(row, col, dark) {
            m[row][col] = dark;
            fn[row][col] = true;
        }

        function finder(r0, c0) {
            // 7x7 finder + light separator
            for (var dr = -1; dr <= 7; dr++)
                for (var dc = -1; dc <= 7; dc++) {
                    var rr = r0 + dr,
                        cc = c0 + dc;
                    if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
                    var ring = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
                    set(rr, cc, ring !== 2 && ring !== 4);
                }
        }
        finder(0, 0);
        finder(0, size - 7);
        finder(size - 7, 0);

        var al = ALIGN[version]; // alignment patterns
        for (i = 0; i < al.length; i++)
            for (j = 0; j < al.length; j++) {
                var ar = al[i],
                    ac = al[j];
                if (fn[ar][ac]) continue;
                for (r = -2; r <= 2; r++)
                    for (c = -2; c <= 2; c++) set(ar + r, ac + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
            }
        for (i = 8; i < size - 8; i++) {
            // timing patterns
            if (!fn[6][i]) set(6, i, i % 2 === 0);
            if (!fn[i][6]) set(i, 6, i % 2 === 0);
        }
        set(size - 8, 8, true); // dark module
        for (i = 0; i < 9; i++) {
            fn[8][i] = true;
            fn[i][8] = true;
        } // format areas
        for (i = 0; i < 8; i++) {
            fn[8][size - 1 - i] = true;
            fn[size - 1 - i][8] = true;
        }
        if (version >= 7) {
            // version information
            var rem = version;
            for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
            var vbits = (version << 12) | rem;
            for (i = 0; i < 18; i++) {
                var bit = ((vbits >>> i) & 1) === 1,
                    a = size - 11 + (i % 3),
                    bb = Math.floor(i / 3);
                set(bb, a, bit);
                set(a, bb, bit);
            }
        }

        var cw = makeCodewords(bytes, version),
            bitIdx = 0,
            total = cw.length * 8;
        for (var right = size - 1; right >= 1; right -= 2) {
            // zigzag data placement
            if (right === 6) right = 5;
            for (var vert = 0; vert < size; vert++) {
                for (j = 0; j < 2; j++) {
                    var x = right - j,
                        upward = ((right + 1) & 2) === 0;
                    var y = upward ? size - 1 - vert : vert;
                    if (!fn[y][x] && bitIdx < total) {
                        m[y][x] = ((cw[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
                        bitIdx++;
                    }
                }
            }
        }

        function withMask(k) {
            var out = [],
                yy,
                xx,
                q;
            for (yy = 0; yy < size; yy++) {
                out.push(m[yy].slice(0));
                for (xx = 0; xx < size; xx++) if (!fn[yy][xx] && maskBit(k, yy, xx)) out[yy][xx] = !out[yy][xx];
            }
            var data = k,
                fr = data; // format bits, level M = 00
            for (q = 0; q < 10; q++) fr = (fr << 1) ^ ((fr >>> 9) * 0x537);
            var bits = ((data << 10) | fr) ^ 0x5412;
            function fb(n) {
                return ((bits >>> n) & 1) === 1;
            }
            for (q = 0; q <= 5; q++) out[q][8] = fb(q);
            out[7][8] = fb(6);
            out[8][8] = fb(7);
            out[8][7] = fb(8);
            for (q = 9; q < 15; q++) out[8][14 - q] = fb(q);
            for (q = 0; q < 8; q++) out[8][size - 1 - q] = fb(q);
            for (q = 8; q < 15; q++) out[size - 15 + q][8] = fb(q);
            out[size - 8][8] = true;
            return out;
        }

        var best = null,
            bestP = Infinity;
        for (var k = 0; k < 8; k++) {
            var cand = withMask(k),
                pk = penalty(cand);
            if (pk < bestP) {
                bestP = pk;
                best = cand;
            }
        }
        return best;
    }

    // ---- draws the QR code on a new canvas (white background, quiet zone) ----
    function toCanvas(text, scale, margin) {
        var q = encode(text),
            n = q.length;
        scale = scale || 8;
        if (margin === undefined) margin = 4;
        var px = (n + margin * 2) * scale,
            canvas = document.createElement("canvas");
        canvas.width = px;
        canvas.height = px;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, px, px);
        ctx.fillStyle = "#000000";
        for (var y = 0; y < n; y++)
            for (var x = 0; x < n; x++)
                if (q[y][x]) ctx.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale);
        return canvas;
    }

    return { encode: encode, toCanvas: toCanvas };
})();
