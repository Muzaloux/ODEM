import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type RGB } from "pdf-lib";
import { documentPalette as palette, type DocumentLanguage, type DocumentSettings } from "./config";

export type DocumentSection = { title: string; text: string };
export type DocumentPhoto = { key: string; bytes: Uint8Array; format: "jpeg" | "png" };
export type DocumentTable = {
  columns: { title: string; width: number; right?: boolean }[];
  rows: string[][];
  photos?: (DocumentPhoto | undefined)[];
};
export type CorporateDocument = {
  title: string;
  reference: string;
  identity: { name: string; details: string[]; legal: string[]; footer: string[] };
  metadata: string[];
  parties?: DocumentSection[];
  table?: DocumentTable;
  totals?: { title: string; value: string; major?: boolean }[];
  sections?: DocumentSection[];
  signature?: string;
  mark?: string;
};

const W = 595.28;
const H = 841.89;
const M = 43;
const WIDTH = W - M * 2;
const FLOOR = 68;
const color = (hex: string): RGB => rgb(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]);

function encodable(font: PDFFont, input: string) {
  return Array.from(input.replace(/[\u00a0\u202f]/g, " ")).map(char => {
    try { font.encodeText(char); return char; } catch { return "?"; }
  }).join("");
}

function wrap(input: string, width: number, font: PDFFont, size: number) {
  return input.split(/\r?\n/).flatMap(paragraph => {
    const rows: string[] = [];
    let line = "";
    for (const word of encodable(font, paragraph).trim().split(/\s+/)) {
      if (font.widthOfTextAtSize(line ? line + " " + word : word, size) <= width) { line += (line ? " " : "") + word; continue; }
      if (line) rows.push(line);
      line = "";
      for (const char of word) {
        if (font.widthOfTextAtSize(line + char, size) > width && line) { rows.push(line); line = ""; }
        line += char;
      }
    }
    return [...rows, line];
  });
}

export async function renderCorporatePdf(doc: CorporateDocument, settings: DocumentSettings, language: DocumentLanguage) {
  const fr = language === "fr";
  const pdf = await PDFDocument.create();
  pdf.setTitle(doc.title + " " + doc.reference);
  pdf.setSubject(doc.identity.name);
  const [regular, bold, logo] = await Promise.all([
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
    readFile(resolve(process.cwd(), "public/odem-logo.png")).then(buffer => pdf.embedPng(buffer)),
  ]);
  const primary = color(settings.primary);
  const secondary = color(settings.secondary);
  const gold = color(palette.gold);
  const ink = color(palette.ink);
  const muted = color(palette.muted);
  const rule = color(palette.line);
  const paper = color(palette.paper);
  const white = rgb(1, 1, 1);
  let page = pdf.addPage([W, H]);
  let y = H - M;

  function text(value: string, x: number, baseline: number, size: number, font = regular, shade = ink, right?: number) {
    const printable = encodable(font, value);
    page.drawText(printable, { x: right === undefined ? x : right - font.widthOfTextAtSize(printable, size), y: baseline, font, size, color: shade });
  }
  function rect(x: number, top: number, width: number, height: number, fill: RGB) {
    page.drawRectangle({ x, y: top - height, width, height, color: fill });
  }
  function line(top: number, shade = rule, start = M, end = W - M) {
    page.drawLine({ start: { x: start, y: top }, end: { x: end, y: top }, thickness: .7, color: shade });
  }
  function newPage() {
    page = pdf.addPage([W, H]);
    y = H - M;
    rect(0, H, W, 5, primary);
    text(doc.title, M, y, 12, bold, primary);
    text(doc.reference, M, y, 10, bold, secondary, W - M);
    line(y - 9);
    y -= 31;
  }
  function ensure(height: number) { if (y - height < FLOOR) newPage(); }
  function paragraph(value: string, inkColor = ink) {
    for (const row of wrap(value, WIDTH, regular, 9.5)) {
      ensure(14);
      text(row, M, y, 9.5, regular, inkColor);
      y -= 14;
    }
  }
  function section(section: DocumentSection) {
    ensure(39);
    text(section.title.toUpperCase(), M, y, 8.5, bold, primary);
    y -= 17;
    paragraph(section.text);
    y -= 12;
  }

  rect(0, H, W, 5, primary);
  const mark = logo.scaleToFit(48, 48);
  page.drawImage(logo, { x: M, y: y - mark.height + 3, ...mark });
  const identityX = M + 60;
  let left = y;
  for (const row of wrap(doc.identity.name, 245, bold, 19)) {
    text(row, identityX, left, 19, bold, primary);
    left -= 22;
  }
  for (const row of doc.identity.details.flatMap(detail => wrap(detail, 247, regular, 8.5))) {
    text(row, identityX, left, 8.5, regular, muted);
    left -= 12;
  }
  let right = y;
  for (const row of wrap(doc.title, 184, bold, 18)) {
    text(row, M, right, 18, bold, secondary, W - M);
    right -= 21;
  }
  for (const row of wrap(doc.reference, 184, bold, 11)) {
    text(row, M, right, 11, bold, primary, W - M);
    right -= 16;
  }
  for (const row of doc.metadata.flatMap(item => wrap(item, 182, regular, 8.5))) {
    text(row, M, right, 8.5, regular, muted, W - M);
    right -= 12;
  }
  y = Math.min(left - 1, right - 1, y - 56);
  if (doc.identity.legal.length) {
    for (const row of wrap(doc.identity.legal.join("  |  "), WIDTH - 16, bold, 9)) {
      rect(M, y + 9, WIDTH, 17, paper);
      text(row, M + 8, y - 1, 9, bold, secondary);
      y -= 17;
    }
  }
  line(y - 9, gold);
  y -= 28;
  if (doc.mark) {
    rect(M, y + 10, WIDTH, 23, paper);
    text(doc.mark, M + 8, y - 4, 10, bold, secondary);
    y -= 35;
  }
  for (const party of doc.parties ?? []) section(party);

  if (doc.table) {
    const { columns, rows, photos } = doc.table;
    const embedded = new Map<string, PDFImage>();
    for (const photo of photos ?? []) {
      if (!photo || embedded.has(photo.key)) continue;
      try {
        const item = photo.format === "png" ? await pdf.embedPng(photo.bytes) : await pdf.embedJpg(photo.bytes);
        embedded.set(photo.key, item);
      } catch { /* The catalogue remains usable if an uploaded image is corrupt. */ }
    }
    const sizes = columns.map(col => WIDTH * col.width / 100);
    const lefts = sizes.map((_, i) => M + sizes.slice(0, i).reduce((sum, x) => sum + x, 0));
    const header = columns.map((col, i) => wrap(col.title, sizes[i] - 10, bold, 8.5));
    const headHeight = Math.max(...header.map(rows => rows.length)) * 11 + 10;
    function tableHead() {
      rect(M, y, WIDTH, headHeight, primary);
      header.forEach((lines, i) => lines.forEach((row, j) => text(row, lefts[i] + 5, y - 13 - j * 11, 8.5, bold, white, columns[i].right ? lefts[i] + sizes[i] - 5 : undefined)));
      y -= headHeight;
    }
    ensure(headHeight + 24);
    tableHead();
    rows.forEach((row, index) => {
      const cells = columns.map((_, i) => wrap(row[i] ?? "", sizes[i] - 10, regular, 8.5));
      const photo = photos?.[index];
      const artwork = photo && embedded.get(photo.key);
      const count = Math.max(artwork ? 5 : 1, ...cells.map(rows => rows.length));
      let offset = 0;
      while (offset < count) {
        const remaining = count - offset;
        const room = Math.floor((y - FLOOR - 8) / 11);
        if (room < 1 || (offset === 0 && remaining <= 30 && remaining > room)) {
          newPage();
          tableHead();
          continue;
        }
        const take = Math.min(room, remaining);
        const height = take * 11 + 8;
        if (index % 2 === 0) rect(M, y, WIDTH, height, paper);
        if (artwork && offset === 0) {
          const artworkSize = artwork.scaleToFit(sizes[0] - 12, Math.min(46, height - 8));
          page.drawImage(artwork, { x: M + (sizes[0] - artworkSize.width) / 2, y: y - 4 - artworkSize.height, ...artworkSize });
        }
        cells.forEach((cell, i) => cell.slice(offset, offset + take).forEach((item, j) =>
          text(item, lefts[i] + 5, y - 12 - j * 11, 8.5, regular, ink, columns[i].right ? lefts[i] + sizes[i] - 5 : undefined)));
        y -= height;
        line(y);
        offset += take;
      }
    });
    y -= 21;
  }

  if (doc.totals?.length) {
    ensure(doc.totals.length * 24 + 8);
    const x = W - M - 245;
    for (const total of doc.totals) {
      const height = total.major ? 25 : 18;
      if (total.major) rect(x, y + 8, 245, height, primary);
      else line(y - 11, rule, x);
      const font = total.major ? bold : regular;
      const shade = total.major ? white : ink;
      text(total.title, x + 8, y - 4, 9.5, font, shade);
      text(total.value, x, y - 4, 10, bold, shade, W - M - 8);
      y -= height;
    }
    y -= 13;
  }
  for (const item of doc.sections ?? []) section(item);
  if (doc.signature) {
    ensure(78);
    y -= 42;
    line(y, rule, W - M - 190);
    text(doc.signature, M, y - 14, 8.5, bold, secondary, W - M);
  }

  const pages = pdf.getPages();
  pages.forEach((part, index) => {
    page = part;
    line(49);
    const identity = [doc.identity.name, ...doc.identity.footer, ...doc.identity.legal].filter(Boolean).join("  ·  ");
    for (const [row, value] of wrap(identity, WIDTH - 84, regular, 7.4).slice(0, 2).entries()) text(value, M, 36 - row * 10, 7.4, regular, muted);
    text(`${fr ? "Page" : "Page"} ${index + 1} / ${pages.length}`, M, 36, 8, bold, secondary, W - M);
  });
  return pdf.save();
}
