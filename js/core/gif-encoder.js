window.LandNap = window.LandNap || {};

(function (NS) {
  // ============================================================================
  // ZERO-DEPENDENCY PURE-JS GIF89a LZW ANIMATION ENCODER
  // Exports crisp looping .gif animations directly from HTML5 Canvas frames!
  // Uses perceptual 256-color palette (6x7x6 RGB cube + 4 neutral greys) & true LZW.
  // ============================================================================

  // Build universal 256-color perceptual palette (6x7x6 = 252 colors + 4 crisp greys)
  const PALETTE = new Uint8Array(256 * 3);
  const R_LEV = [0, 51, 102, 153, 204, 255];
  const G_LEV = [0, 42, 85, 128, 170, 212, 255];
  const B_LEV = [0, 51, 102, 153, 204, 255];
  {
    let idx = 0;
    for (let r = 0; r < 6; r++) {
      for (let g = 0; g < 7; g++) {
        for (let b = 0; b < 6; b++) {
          PALETTE[idx * 3] = R_LEV[r];
          PALETTE[idx * 3 + 1] = G_LEV[g];
          PALETTE[idx * 3 + 2] = B_LEV[b];
          idx++;
        }
      }
    }
    const extras = [[24, 24, 27], [118, 118, 124], [218, 222, 228], [248, 248, 248]];
    for (const [er, eg, eb] of extras) {
      PALETTE[idx * 3] = er; PALETTE[idx * 3 + 1] = eg; PALETTE[idx * 3 + 2] = eb;
      idx++;
    }
  }

  function rgbaToIndexed(rgba, w, h) {
    const out = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < out.length; i++, p += 4) {
      const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
      // Preserve ultra-clean near-white & dark neutral greys without color cast
      if (Math.abs(r - g) < 8 && Math.abs(g - b) < 8) {
        if (r > 243) { out[i] = 255; continue; }
        if (r < 34) { out[i] = 252; continue; }
      }
      const ri = Math.min(5, Math.round((r * 5) / 255));
      const gi = Math.min(6, Math.round((g * 6) / 255));
      const bi = Math.min(5, Math.round((b * 5) / 255));
      out[i] = ri * 42 + gi * 6 + bi;
    }
    return out;
  }

  // True GIF89a Variable-Length-Code LZW Compressor (minCodeSize = 8)
  function lzwEncode(indices, minCodeSize = 8) {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    const outBytes = [];
    let subBlock = [];

    let bitBuf = 0, bitCnt = 0;
    function emitBits(code, size) {
      bitBuf |= (code << bitCnt);
      bitCnt += size;
      while (bitCnt >= 8) {
        subBlock.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCnt -= 8;
        if (subBlock.length === 255) {
          outBytes.push(255);
          for (let i = 0; i < 255; i++) outBytes.push(subBlock[i]);
          subBlock = [];
        }
      }
    }

    // Fast flat hash table (16,384 slots) for zero-GC LZW dictionary lookups
    const TABLE_SIZE = 16384;
    const keys = new Int32Array(TABLE_SIZE);
    const vals = new Int16Array(TABLE_SIZE);
    function resetTable() { keys.fill(-1); }

    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    resetTable();
    emitBits(clearCode, codeSize);

    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const combined = (prefix << 8) | k;
      let slot = ((prefix << 5) ^ k) & (TABLE_SIZE - 1);
      let found = -1;
      while (keys[slot] !== -1) {
        if (keys[slot] === combined) { found = vals[slot]; break; }
        slot = (slot + 1) & (TABLE_SIZE - 1);
      }
      if (found !== -1) {
        prefix = found;
      } else {
        emitBits(prefix, codeSize);
        if (nextCode < 4096) {
          keys[slot] = combined;
          vals[slot] = nextCode++;
          if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
        } else {
          emitBits(clearCode, codeSize);
          resetTable();
          codeSize = minCodeSize + 1;
          nextCode = eoiCode + 1;
        }
        prefix = k;
      }
    }

    emitBits(prefix, codeSize);
    emitBits(eoiCode, codeSize);
    if (bitCnt > 0) subBlock.push(bitBuf & 0xff);
    if (subBlock.length > 0) {
      outBytes.push(subBlock.length);
      for (let i = 0; i < subBlock.length; i++) outBytes.push(subBlock[i]);
    }
    outBytes.push(0); // block terminator
    return outBytes;
  }

  function createGifEncoder(w, h, delayCs = 10) {
    const chunks = [];
    function pushBytes(arr) { chunks.push(new Uint8Array(arr)); }
    function u16(v) { return [v & 0xff, (v >> 8) & 0xff]; }

    // 1. GIF89a Header
    pushBytes([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]); // "GIF89a"
    // 2. Logical Screen Descriptor (Global Color Table Flag=1, 8-bit color, size=7 -> 256 colors)
    pushBytes([...u16(w), ...u16(h), 0xf7, 0x00, 0x00]);
    // 3. Global Color Table (256 * 3 bytes)
    chunks.push(PALETTE);
    // 4. Netscape 2.0 Application Extension (Infinite Loop)
    pushBytes([
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, // "NETSCAPE2.0"
      0x03, 0x01, 0x00, 0x00, 0x00
    ]);

    return {
      addFrame(canvas2dCtx) {
        const img = canvas2dCtx.getImageData(0, 0, w, h).data;
        const indexed = rgbaToIndexed(img, w, h);
        // Graphic Control Extension (delay in 1/100 sec)
        pushBytes([0x21, 0xf9, 0x04, 0x04, ...u16(delayCs), 0x00, 0x00]);
        // Image Descriptor
        pushBytes([0x2c, 0x00, 0x00, 0x00, 0x00, ...u16(w), ...u16(h), 0x00]);
        // LZW Minimum Code Size + compressed sub-blocks
        pushBytes([8]);
        pushBytes(lzwEncode(indexed, 8));
      },
      finishBlob() {
        pushBytes([0x3b]); // GIF Trailer
        return new Blob(chunks, { type: "image/gif" });
      }
    };
  }

  NS.createGifEncoder = createGifEncoder;
})(window.LandNap);
