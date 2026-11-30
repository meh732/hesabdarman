import { toPersianDigits } from './jalali';
import { isRunningInAndroidApk } from './notifications';

export interface PrintableKpiBox {
  label: string;
  value: string;
  tone?: 'emerald' | 'rose' | 'amber' | 'slate';
}

export interface PrintableTableColumn {
  header: string;
  widthWeight: number;
  align?: 'right' | 'center' | 'left';
}

export interface PrintableTableCell {
  text: string;
  subText?: string;
  tone?: 'emerald' | 'rose' | 'amber' | 'slate' | 'bold';
  align?: 'right' | 'center' | 'left';
}

export interface PrintableDocumentSpec {
  title: string;
  subtitle: string;
  metaRightLines: string[];
  metaLeftLines: string[];
  kpis: PrintableKpiBox[];
  columns: PrintableTableColumn[];
  rows: PrintableTableCell[][];
  footerSummaryRow?: PrintableTableCell[];
  extraNotes?: string[];
  leftSignatureLabel: string;
  rightSignatureLabel: string;
}

function stringToAsciiBytes(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(sub));
  }
  return btoa(binary);
}

/**
 * Encodes one or more rendered JPEG canvases into a standard multi-page PDF 1.4 binary document.
 */
function buildPdfFromJpegPages(
  pages: Array<{ jpegBytes: Uint8Array; pixelWidth: number; pixelHeight: number }>
): Uint8Array {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // object 0
  let byteLength = 0;

  const pushBytes = (arr: Uint8Array) => {
    chunks.push(arr);
    byteLength += arr.length;
  };
  const pushStr = (s: string) => {
    pushBytes(stringToAsciiBytes(s));
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Object 1: Catalog
  // Object 2: Pages
  // For each page i (0..N-1):
  //   pageObjId = 3 + i * 3
  //   contentObjId = 4 + i * 3
  //   imageObjId = 5 + i * 3
  const totalObjects = 2 + pages.length * 3;

  // 1: Catalog
  offsets[1] = byteLength;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  const kidsRefs = pages.map((_, idx) => `${3 + idx * 3} 0 R`).join(' ');
  offsets[2] = byteLength;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRefs} ] /Count ${pages.length} >>\nendobj\n`);

  const pdfPageWidthPt = 595.28; // Standard A4 width in points

  pages.forEach((p, idx) => {
    const pageObjId = 3 + idx * 3;
    const contentObjId = 4 + idx * 3;
    const imageObjId = 5 + idx * 3;
    const pdfPageHeightPt = Number(
      ((p.pixelHeight / p.pixelWidth) * pdfPageWidthPt).toFixed(2)
    );

    const contentStream = `q\n${pdfPageWidthPt} 0 0 ${pdfPageHeightPt} 0 0 cm\n/Im${idx} Do\nQ\n`;

    // Page Object
    offsets[pageObjId] = byteLength;
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 ${pdfPageWidthPt} ${pdfPageHeightPt} ] /Resources << /XObject << /Im${idx} ${imageObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    // Content Stream Object
    offsets[contentObjId] = byteLength;
    pushStr(
      `${contentObjId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
    );

    // Image XObject (DCTDecode = JPEG)
    offsets[imageObjId] = byteLength;
    pushStr(
      `${imageObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.pixelWidth} /Height ${p.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(p.jpegBytes);
    pushStr('\nendstream\nendobj\n');
  });

  const xrefOffset = byteLength;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjects; i++) {
    const padded = String(offsets[i] || 0).padStart(10, '0');
    pushStr(`${padded} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const finalPdf = new Uint8Array(byteLength);
  let pos = 0;
  for (const chunk of chunks) {
    finalPdf.set(chunk, pos);
    pos += chunk.length;
  }
  return finalPdf;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 2 && ctx.measureText(trimmed + '…').width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed + '…';
}

/**
 * Renders a PrintableDocumentSpec onto high-resolution mobile/A4 canvas page(s)
 * and returns a valid PDF Blob + Base64 payload.
 */
export async function renderDocumentToPdf(
  spec: PrintableDocumentSpec
): Promise<{ blob: Blob; base64: string }> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await (document as Document & { fonts: { ready: Promise<unknown> } }).fonts.ready;
    } catch {
      // Continue with fallback font if font loader rejects
    }
  }

  const rowsPerPage = 22;
  const rowChunks: PrintableTableCell[][][] = [];
  if (spec.rows.length === 0) {
    rowChunks.push([]);
  } else {
    for (let i = 0; i < spec.rows.length; i += rowsPerPage) {
      rowChunks.push(spec.rows.slice(i, i + rowsPerPage));
    }
  }

  const scale = 2; // Crisp 2x DPI (1680px wide canvas)
  const logicalWidth = 840;
  const padX = 36;
  const contentWidth = logicalWidth - padX * 2;
  const fontStack = 'Vazirmatn, Tahoma, system-ui, sans-serif';

  const pagesOutput: Array<{
    jpegBytes: Uint8Array;
    pixelWidth: number;
    pixelHeight: number;
  }> = [];

  for (let pageIdx = 0; pageIdx < rowChunks.length; pageIdx++) {
    const pageRows = rowChunks[pageIdx];
    const isLastPage = pageIdx === rowChunks.length - 1;

    const rowHeight = 44;
    const headerBlockHeight = 148;
    const metaBoxHeight = Math.max(spec.metaRightLines.length, spec.metaLeftLines.length) * 24 + 24;
    const kpiBlockHeight = spec.kpis.length > 0 ? 96 : 0;
    const tableHeaderHeight = 42;
    const tableBodyHeight = Math.max(1, pageRows.length) * rowHeight;
    const footerSummaryHeight = isLastPage && spec.footerSummaryRow ? 46 : 0;
    const notesHeight =
      isLastPage && spec.extraNotes && spec.extraNotes.length > 0
        ? spec.extraNotes.length * 24 + 24
        : 0;
    const signatureHeight = isLastPage ? 84 : 36;

    const logicalHeight = Math.max(
      1120,
      headerBlockHeight +
        metaBoxHeight +
        kpiBlockHeight +
        tableHeaderHeight +
        tableBodyHeight +
        footerSummaryHeight +
        notesHeight +
        signatureHeight +
        90
    );

    const canvas = document.createElement('canvas');
    canvas.width = logicalWidth * scale;
    canvas.height = logicalHeight * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.direction = 'rtl';

    // Page background
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, logicalWidth, logicalHeight);

    // Outer card sheet
    drawRoundedRect(ctx, 18, 18, logicalWidth - 36, logicalHeight - 36, 22);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    // Top Emerald Banner inside sheet
    ctx.save();
    drawRoundedRect(ctx, 18, 18, logicalWidth - 36, 114, 22);
    ctx.clip();
    const grad = ctx.createLinearGradient(0, 18, logicalWidth, 132);
    grad.addColorStop(0, '#023A31');
    grad.addColorStop(0.55, '#0F766E');
    grad.addColorStop(1, '#0F172A');
    ctx.fillStyle = grad;
    ctx.fillRect(18, 18, logicalWidth - 36, 114);
    ctx.restore();

    // Accent Gold Line under Header
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(18, 129, logicalWidth - 36, 3);

    // Title & Subtitle in Header (RTL right side)
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 22px ${fontStack}`;
    ctx.fillText(spec.title, logicalWidth - padX - 8, 66);

    ctx.fillStyle = '#CCFBF1';
    ctx.font = `600 13px ${fontStack}`;
    ctx.fillText(spec.subtitle, logicalWidth - padX - 8, 98);

    // Page Badge on Top Left
    if (rowChunks.length > 1) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FDE68A';
      ctx.font = `700 12px ${fontStack}`;
      ctx.fillText(
        `صفحه ${toPersianDigits(pageIdx + 1)} از ${toPersianDigits(rowChunks.length)}`,
        padX + 8,
        66
      );
    }

    let curY = 152;

    // Metadata Box (Party / Date / Account Details)
    drawRoundedRect(ctx, padX, curY, contentWidth, metaBoxHeight, 14);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    ctx.font = `600 13px ${fontStack}`;
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'right';
    spec.metaRightLines.forEach((line, idx) => {
      ctx.fillText(line, logicalWidth - padX - 16, curY + 26 + idx * 24);
    });

    ctx.textAlign = 'left';
    spec.metaLeftLines.forEach((line, idx) => {
      ctx.fillText(line, padX + 16, curY + 26 + idx * 24);
    });

    curY += metaBoxHeight + 16;

    // KPI Strip (3 side-by-side cards: Debit, Credit, Balance)
    if (spec.kpis.length > 0) {
      const gap = 12;
      const boxW = (contentWidth - gap * (spec.kpis.length - 1)) / spec.kpis.length;
      spec.kpis.forEach((kpi, idx) => {
        // RTL order: index 0 on the right
        const boxX = logicalWidth - padX - boxW - idx * (boxW + gap);
        drawRoundedRect(ctx, boxX, curY, boxW, 76, 14);
        ctx.fillStyle =
          kpi.tone === 'emerald'
            ? '#ECFDF5'
            : kpi.tone === 'rose'
            ? '#FFF1F2'
            : kpi.tone === 'amber'
            ? '#FFFBEB'
            : '#F8FAFC';
        ctx.fill();
        ctx.strokeStyle =
          kpi.tone === 'emerald'
            ? '#A7F3D0'
            : kpi.tone === 'rose'
            ? '#FECDD3'
            : kpi.tone === 'amber'
            ? '#FDE68A'
            : '#E2E8F0';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#64748B';
        ctx.font = `600 12px ${fontStack}`;
        ctx.fillText(kpi.label, boxX + boxW / 2, curY + 28);

        ctx.fillStyle =
          kpi.tone === 'emerald'
            ? '#047857'
            : kpi.tone === 'rose'
            ? '#BE123C'
            : kpi.tone === 'amber'
            ? '#B45309'
            : '#0F172A';
        ctx.font = `800 15px ${fontStack}`;
        ctx.fillText(
          truncateTextToWidth(ctx, kpi.value, boxW - 16),
          boxX + boxW / 2,
          curY + 56
        );
      });
      curY += 92;
    }

    // Compute Column X bounds in RTL (column 0 on right, last column on left)
    const totalWeight = spec.columns.reduce((s, c) => s + c.widthWeight, 0);
    let runningRightX = logicalWidth - padX;
    const colBounds = spec.columns.map((col) => {
      const w = (col.widthWeight / totalWeight) * contentWidth;
      const rightX = runningRightX;
      const leftX = runningRightX - w;
      runningRightX -= w;
      return {
        ...col,
        leftX,
        rightX,
        width: w,
        centerX: leftX + w / 2,
      };
    });

    // Table Header Bar
    drawRoundedRect(ctx, padX, curY, contentWidth, tableHeaderHeight, 10);
    ctx.fillStyle = '#0F172A';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 12.5px ${fontStack}`;
    colBounds.forEach((col, cIdx) => {
      if (cIdx > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.beginPath();
        ctx.moveTo(col.rightX, curY + 8);
        ctx.lineTo(col.rightX, curY + tableHeaderHeight - 8);
        ctx.stroke();
      }
      ctx.textAlign = col.align || 'right';
      const textX =
        col.align === 'left'
          ? col.leftX + 10
          : col.align === 'center'
          ? col.centerX
          : col.rightX - 10;
      ctx.fillText(col.header, textX, curY + 26);
    });

    curY += tableHeaderHeight;

    // Table Rows
    if (pageRows.length === 0) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 13px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.fillText('هیچ ردیفی ثبت نشده است.', logicalWidth / 2, curY + 28);
      curY += rowHeight;
    } else {
      pageRows.forEach((row, rIdx) => {
        // Alternating row background
        ctx.fillStyle = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        ctx.fillRect(padX, curY, contentWidth, rowHeight);

        // Row bottom border
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX, curY + rowHeight);
        ctx.lineTo(padX + contentWidth, curY + rowHeight);
        ctx.stroke();

        // Column vertical dividers & cell text
        colBounds.forEach((col, cIdx) => {
          if (cIdx > 0) {
            ctx.strokeStyle = '#E2E8F0';
            ctx.beginPath();
            ctx.moveTo(col.rightX, curY);
            ctx.lineTo(col.rightX, curY + rowHeight);
            ctx.stroke();
          }

          const cell = row[cIdx];
          if (!cell) return;

          const align = cell.align || col.align || 'right';
          ctx.textAlign = align;
          const textX =
            align === 'left'
              ? col.leftX + 10
              : align === 'center'
              ? col.centerX
              : col.rightX - 10;

          ctx.fillStyle =
            cell.tone === 'emerald'
              ? '#047857'
              : cell.tone === 'rose'
              ? '#BE123C'
              : cell.tone === 'amber'
              ? '#B45309'
              : '#0F172A';

          ctx.font = `${cell.tone ? '700' : '600'} 12px ${fontStack}`;
          const maxCellW = col.width - 18;

          if (cell.subText) {
            ctx.fillText(truncateTextToWidth(ctx, cell.text, maxCellW), textX, curY + 19);
            ctx.fillStyle = '#64748B';
            ctx.font = `500 10.5px ${fontStack}`;
            ctx.fillText(truncateTextToWidth(ctx, cell.subText, maxCellW), textX, curY + 35);
          } else {
            ctx.fillText(truncateTextToWidth(ctx, cell.text, maxCellW), textX, curY + 27);
          }
        });

        curY += rowHeight;
      });
    }

    // Table outer border
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      padX,
      curY - Math.max(1, pageRows.length) * rowHeight,
      contentWidth,
      Math.max(1, pageRows.length) * rowHeight
    );

    // Footer Summary Row (Totals for Debit & Credit columns side by side)
    if (isLastPage && spec.footerSummaryRow) {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(padX, curY, contentWidth, 44);
      ctx.strokeStyle = '#94A3B8';
      ctx.strokeRect(padX, curY, contentWidth, 44);

      colBounds.forEach((col, cIdx) => {
        if (cIdx > 0) {
          ctx.beginPath();
          ctx.moveTo(col.rightX, curY);
          ctx.lineTo(col.rightX, curY + 44);
          ctx.stroke();
        }
        const cell = spec.footerSummaryRow?.[cIdx];
        if (!cell) return;
        const align = cell.align || col.align || 'right';
        ctx.textAlign = align;
        const textX =
          align === 'left'
            ? col.leftX + 10
            : align === 'center'
            ? col.centerX
            : col.rightX - 10;
        ctx.fillStyle =
          cell.tone === 'emerald'
            ? '#047857'
            : cell.tone === 'rose'
            ? '#BE123C'
            : cell.tone === 'amber'
            ? '#B45309'
            : '#0F172A';
        ctx.font = `800 12.5px ${fontStack}`;
        ctx.fillText(
          truncateTextToWidth(ctx, cell.text, col.width - 16),
          textX,
          curY + 27
        );
      });
      curY += 44;
    }

    // Extra Notes
    if (isLastPage && spec.extraNotes && spec.extraNotes.length > 0) {
      curY += 14;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#475569';
      ctx.font = `600 12px ${fontStack}`;
      spec.extraNotes.forEach((noteLine) => {
        ctx.fillText(
          truncateTextToWidth(ctx, noteLine, contentWidth - 16),
          logicalWidth - padX - 4,
          curY + 18
        );
        curY += 22;
      });
    }

    // Signatures Footer
    if (isLastPage) {
      const sigY = logicalHeight - 62;
      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(padX, sigY - 22);
      ctx.lineTo(logicalWidth - padX, sigY - 22);
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = `600 12px ${fontStack}`;
      ctx.textAlign = 'right';
      ctx.fillText(spec.rightSignatureLabel, logicalWidth - padX - 4, sigY);
      ctx.textAlign = 'left';
      ctx.fillText(spec.leftSignatureLabel, padX + 4, sigY);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    pagesOutput.push({
      jpegBytes: base64ToUint8Array(dataUrl),
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
    });
  }

  const pdfBytes = buildPdfFromJpegPages(pagesOutput);
  const base64 = uint8ArrayToBase64(pdfBytes);
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  return { blob, base64 };
}

/**
 * Generates and downloads a real PDF file (.pdf) on Android APK, Mobile Web, PWA, and Desktop.
 */
export async function exportAndDownloadPdf(
  spec: PrintableDocumentSpec,
  fileName: string
): Promise<boolean> {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const { blob, base64 } = await renderDocumentToPdf(spec);

  if (isRunningInAndroidApk() && window.AndroidBridge?.saveBase64FileToDownloads) {
    try {
      const ok = window.AndroidBridge.saveBase64FileToDownloads(
        safeName,
        base64,
        'application/pdf'
      );
      if (ok) return true;
    } catch {
      // Fallback to anchor download
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

/**
 * Generates a real PDF file (.pdf) and immediately opens the native OS Share Sheet
 * (WhatsApp, Eitaa, Telegram, etc.) with the PDF file attached.
 */
export async function exportAndSharePdfFile(
  spec: PrintableDocumentSpec,
  fileName: string,
  title: string,
  captionText: string
): Promise<{ ok: boolean; method: 'native_file' | 'web_file' | 'download_fallback' }> {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const { blob, base64 } = await renderDocumentToPdf(spec);

  // 1. Native Android APK Share Chooser (FileProvider content:// URI -> WhatsApp, Eitaa, Telegram...)
  if (isRunningInAndroidApk() && window.AndroidBridge?.shareBase64File) {
    try {
      const shared = window.AndroidBridge.shareBase64File(
        safeName,
        base64,
        'application/pdf',
        captionText
      );
      if (shared) {
        return { ok: true, method: 'native_file' };
      }
    } catch {
      // Fall through to Web Share API
    }
  }

  // 2. Web Share API Level 2 with attached PDF File (Android Chrome / iOS Safari / Modern PWA)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const pdfFile = new File([blob], safeName, {
        type: 'application/pdf',
        lastModified: Date.now(),
      });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdfFile] });

      if (canShareFiles) {
        await navigator.share({
          files: [pdfFile],
          title,
          text: captionText,
        });
        return { ok: true, method: 'web_file' };
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, method: 'web_file' };
      }
    }
  }

  // 3. Fallback (Desktop browser without file-share): download the PDF file + open text share or copy
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text: captionText }).catch(() => {});
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(captionText).catch(() => {});
    }
    return { ok: true, method: 'download_fallback' };
  } catch {
    return { ok: false, method: 'download_fallback' };
  }
}
