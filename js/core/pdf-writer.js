window.LandNap = window.LandNap || {};

(function (NS) {
  /**
   * Minimal zero-dependency binary PDF 1.4 writer for multi-page high-res board export.
   * Each page embeds an RGB baseline JPEG XObject sized cleanly to the physical PDF MediaBox.
   */
  const PAPER_POINTS = {
    a1: { portrait: [1684, 2384], landscape: [2384, 1684] },
    a2: { portrait: [1191, 1684], landscape: [1684, 1191] },
    a3: { portrait: [842, 1191], landscape: [1191, 842] },
    s169: { portrait: [540, 960], landscape: [960, 540] }
  };

  function getPagePoints(paperKey, orientation) {
    const p = PAPER_POINTS[paperKey] || PAPER_POINTS.a1;
    return orientation === "portrait" ? p.portrait.slice() : p.landscape.slice();
  }

  function dataUrlToJpegBytes(dataUrl) {
    const commaIdx = dataUrl.indexOf(",");
    const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function encodeAscii(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function concatUint8(chunks) {
    let total = 0;
    for (const c of chunks) total += c.length;
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    return merged;
  }

  /**
   * Build a multi-page PDF 1.4 Blob from rendered canvases.
   * @param {Array<{canvas: HTMLCanvasElement, widthPt: number, heightPt: number, jpegQuality?: number}>} pages
   * @returns {Blob}
   */
  function buildMultiPagePdfBlob(pages) {
    if (!pages || !pages.length) {
      throw new Error("PDF_WRITER: pages array is empty");
    }

    const chunks = [];
    let byteOffset = 0;
    const pushBytes = bytes => {
      chunks.push(bytes);
      byteOffset += bytes.length;
    };
    const pushStr = s => pushBytes(encodeAscii(s));

    // Header with binary marker comment per PDF 1.4 spec
    pushStr("%PDF-1.4\n");
    pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    // Object numbering:
    // 1: Catalog
    // 2: Pages root
    // Per page i (0..N-1):
    //   imgObj     = 3 + i * 3
    //   contentObj = 4 + i * 3
    //   pageObj    = 5 + i * 3
    const totalObjs = 2 + pages.length * 3;
    const offsets = new Array(totalObjs + 1).fill(0);

    const pageObjIds = pages.map((_, i) => 5 + i * 3);

    // Obj 1: Catalog
    offsets[1] = byteOffset;
    pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    // Obj 2: Pages
    offsets[2] = byteOffset;
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj\n`);

    pages.forEach((pg, i) => {
      const cvs = pg.canvas;
      const wPx = cvs.width;
      const hPx = cvs.height;
      const wPt = Number(pg.widthPt || 1684).toFixed(2);
      const hPt = Number(pg.heightPt || 1191).toFixed(2);
      const quality = Number.isFinite(pg.jpegQuality) ? pg.jpegQuality : 0.92;

      const jpegUrl = cvs.toDataURL("image/jpeg", quality);
      const jpegBytes = dataUrlToJpegBytes(jpegUrl);

      const imgId = 3 + i * 3;
      const contentId = 4 + i * 3;
      const pageId = 5 + i * 3;
      const imName = `/Im${i + 1}`;

      // Image XObject
      offsets[imgId] = byteOffset;
      pushStr(
        `${imgId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${wPx} /Height ${hPx} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
      );
      pushBytes(jpegBytes);
      pushStr("\nendstream\nendobj\n");

      // Content Stream
      const streamBody = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n${imName} Do\nQ\n`;
      offsets[contentId] = byteOffset;
      pushStr(`${contentId} 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream\nendobj\n`);

      // Page Object
      offsets[pageId] = byteOffset;
      pushStr(
        `${pageId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] ` +
        `/Resources << /XObject << ${imName} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
      );
    });

    // Cross-reference table
    const xrefOffset = byteOffset;
    pushStr(`xref\n0 ${totalObjs + 1}\n`);
    pushStr("0000000000 65535 f \n");
    for (let id = 1; id <= totalObjs; id++) {
      pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
    }

    pushStr(
      `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
    );

    return new Blob([concatUint8(chunks)], { type: "application/pdf" });
  }

  function downloadMultiPagePdf(pages, filename) {
    const blob = buildMultiPagePdfBlob(pages);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    return blob;
  }

  NS.PDF_WRITER = {
    PAPER_POINTS,
    getPagePoints,
    buildMultiPagePdfBlob,
    downloadMultiPagePdf
  };
})(window.LandNap);
