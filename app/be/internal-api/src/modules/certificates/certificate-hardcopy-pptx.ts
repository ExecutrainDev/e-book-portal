import { readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import QRCode from "qrcode";
import { certificateTrainingDateLabel, certificateTrainingLocation, certificateVerificationBaseUrl, type CertificateSnapshot } from "./certificates.service";

type ZipEntry = { name: string; data: Buffer; time: number; date: number; externalAttributes: number };

const u16 = (buffer: Buffer, offset: number) => buffer.readUInt16LE(offset);
const u32 = (buffer: Buffer, offset: number) => buffer.readUInt32LE(offset);

function crc32(data: Buffer) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function unzipEntries(zip: Buffer): ZipEntry[] {
  let eocd = -1;
  for (let offset = zip.length - 22; offset >= Math.max(0, zip.length - 65_557); offset--) {
    if (u32(zip, offset) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error("Invalid certificate PowerPoint template: ZIP directory not found");
  const totalEntries = u16(zip, eocd + 10);
  const centralSize = u32(zip, eocd + 12);
  let cursor = u32(zip, eocd + 16);
  const end = cursor + centralSize;
  const entries: ZipEntry[] = [];
  while (cursor < end && entries.length < totalEntries) {
    if (u32(zip, cursor) !== 0x02014b50) throw new Error("Invalid certificate PowerPoint template: corrupt ZIP directory");
    const flags = u16(zip, cursor + 8);
    const method = u16(zip, cursor + 10);
    const time = u16(zip, cursor + 12);
    const date = u16(zip, cursor + 14);
    const compressedSize = u32(zip, cursor + 20);
    const nameLength = u16(zip, cursor + 28);
    const extraLength = u16(zip, cursor + 30);
    const commentLength = u16(zip, cursor + 32);
    const externalAttributes = u32(zip, cursor + 38);
    const localOffset = u32(zip, cursor + 42);
    if (flags & 1) throw new Error("Encrypted PowerPoint templates are not supported");
    const name = zip.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    const localNameLength = u16(zip, localOffset + 26);
    const localExtraLength = u16(zip, localOffset + 28);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = zip.subarray(dataOffset, dataOffset + compressedSize);
    const data = method === 0 ? Buffer.from(compressed) : method === 8 ? inflateRawSync(compressed) : null;
    if (!data) throw new Error(`Unsupported compression method in certificate template: ${method}`);
    entries.push({ name, data, time, date, externalAttributes });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function zipEntries(entries: ZipEntry[]) {
  const localParts: Buffer[] = [];
  const directoryParts: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const compressed = deflateRawSync(entry.data);
    const crc = crc32(entry.data);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(entry.time, 10);
    local.writeUInt16LE(entry.date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    name.copy(local, 30);
    localParts.push(local, compressed);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(entry.time, 12);
    central.writeUInt16LE(entry.date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(entry.externalAttributes, 38);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    directoryParts.push(central);
    offset += local.length + compressed.length;
  }
  const directory = Buffer.concat(directoryParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, directory, end]);
}

function xml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function updateShapeText(slide: string, shapeName: string, values: string[], occurrence = 0, insertIfEmpty = false) {
  const shapePattern = new RegExp(`(<p:sp>(?:(?!<p:sp>).)*?<p:cNvPr[^>]*name="${shapeName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>(?:(?!<p:sp>).)*?</p:sp>)`, "gs");
  let shapeOccurrence = 0;
  return slide.replace(shapePattern, shape => {
    if (shapeOccurrence++ !== occurrence) return shape;
    let index = 0;
    let replaced = shape.replace(/<a:t(?:\s+[^>]*)?>[\s\S]*?<\/a:t>/g, () => {
      const value = values[index++];
      return value === undefined ? "<a:t></a:t>" : `<a:t>${xml(value)}</a:t>`;
    });
    if (insertIfEmpty && index === 0) {
      const serialParagraph = `<a:p><a:pPr algn="r"/><a:r><a:rPr lang="en-US" sz="1000"><a:latin typeface="Century Gothic"/></a:rPr><a:t>${xml(values[0] ?? "")}</a:t></a:r><a:endParaRPr lang="en-US" sz="1000"><a:latin typeface="Century Gothic"/></a:endParaRPr></a:p>`;
      replaced = replaced.replace(/<a:p>[\s\S]*?<\/a:p>/, serialParagraph);
    }
    return replaced;
  });
}

function templatePath(isMicrosoft: boolean) {
  const name = isMicrosoft ? "moc-template.pptx" : "sda-template.pptx";
  const candidates = [
    join(__dirname, "../../assets/certificate-templates", name),
    join(process.cwd(), "src/assets/certificate-templates", name),
    join(process.cwd(), "app/be/internal-api/src/assets/certificate-templates", name),
  ];
  const path = candidates.find(candidate => {
    try { readFileSync(candidate); return true; } catch { return false; }
  });
  if (!path) throw new Error(`Certificate hardcopy PowerPoint template is missing: ${name}`);
  return path;
}

export async function certificateHardcopyPptx(snapshot: CertificateSnapshot) {
  const isMicrosoft = snapshot.designKey === "MICROSOFT";
  const entries = unzipEntries(readFileSync(templatePath(isMicrosoft)));
  const slideEntry = entries.find(entry => entry.name === "ppt/slides/slide1.xml");
  if (!slideEntry) throw new Error("Certificate PowerPoint template has no first slide");
  let slide = slideEntry.data.toString("utf8");
  const course = snapshot.printedCourseName ?? snapshot.courseName;
  const location = certificateTrainingLocation(snapshot);
  const date = certificateTrainingDateLabel(snapshot);
  const locationAndDate = [location, date].filter(Boolean).join(", ");

  if (isMicrosoft) {
    slide = updateShapeText(slide, "Text Box 16", [snapshot.participantName]);
    slide = updateShapeText(slide, "Text Box 18", [course]);
    slide = updateShapeText(slide, "Text Box 19", [locationAndDate]);
    slide = updateShapeText(slide, "Rectangle 10", [snapshot.serialNumber], 0, true);
  } else {
    slide = updateShapeText(slide, "Title 1", [snapshot.participantName]);
    slide = updateShapeText(slide, "Rectangle 3", [course, locationAndDate]);
    slide = updateShapeText(slide, "Rectangle 3", [snapshot.serialNumber], 1);
  }
  slideEntry.data = Buffer.from(slide, "utf8");

  const qrEntry = entries.find(entry => entry.name === "ppt/media/image1.png");
  if (!qrEntry) throw new Error("Certificate PowerPoint template has no QR image placeholder");
  qrEntry.data = await QRCode.toBuffer(`${certificateVerificationBaseUrl()}/preview-certificate-verification?serial=${encodeURIComponent(snapshot.serialNumber)}`, { errorCorrectionLevel: "M", type: "png", margin: 4 });
  return zipEntries(entries);
}

function svgText(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&apos;");
}

export async function certificateHardcopyPrintHtml(snapshot: CertificateSnapshot) {
  const isMicrosoft = snapshot.designKey === "MICROSOFT";
  const width = isMicrosoft ? 10_328_275 : 9_144_000;
  const height = isMicrosoft ? 7_118_350 : 6_858_000;
  const inches = (emu: number) => (emu / 914_400).toFixed(4);
  const points = (emu: number) => (emu / 12_700).toFixed(2);
  const course = snapshot.printedCourseName ?? snapshot.courseName;
  const locationAndDate = [certificateTrainingLocation(snapshot), certificateTrainingDateLabel(snapshot)].filter(Boolean).join(", ");
  const qr = await QRCode.toDataURL(`${certificateVerificationBaseUrl()}/preview-certificate-verification?serial=${encodeURIComponent(snapshot.serialNumber)}`, { errorCorrectionLevel: "M", margin: 4, width: 320 });
  const text = isMicrosoft
    ? `<text x="${points(4_844_256)}" y="${points(2_769_394)}" text-anchor="middle" dominant-baseline="middle" font-family="Arial, sans-serif" font-size="30">${svgText(snapshot.participantName)}</text>
<text x="${points(5_659_438)}" y="${points(4_225_925)}" text-anchor="middle" dominant-baseline="middle" font-family="Arial, sans-serif" font-size="12">${svgText(course)}</text>
<text x="${points(5_507_038)}" y="${points(4_883_944)}" text-anchor="middle" dominant-baseline="middle" font-family="Arial, sans-serif" font-size="10">${svgText(locationAndDate)}</text>
<text x="${points(8_974_138)}" y="${points(5_518_150)}" text-anchor="middle" dominant-baseline="middle" font-family="Century Gothic, sans-serif" font-size="10">${svgText(snapshot.serialNumber)}</text>
<image x="${points(8_440_738)}" y="${points(5_692_775)}" width="${points(950_912)}" height="${points(950_913)}" href="${qr}" preserveAspectRatio="none"/>`
    : `<image x="${points(228_600)}" y="${points(309_563)}" width="${points(985_838)}" height="${points(985_837)}" href="${qr}" preserveAspectRatio="none"/>
<text x="${points(4_228_306)}" y="${points(2_971_800)}" text-anchor="middle" dominant-baseline="middle" font-family="Monotype Corsiva, cursive" font-size="40">${svgText(snapshot.participantName)}</text>
<text x="${points(4_231_100)}" y="${points(4_755_000)}" text-anchor="middle" dominant-baseline="middle" font-family="Times New Roman, serif" font-size="12" font-weight="700">${svgText(course)}</text>
<text x="${points(4_231_100)}" y="${points(5_030_000)}" text-anchor="middle" dominant-baseline="middle" font-family="Book Antiqua, serif" font-size="10">${svgText(locationAndDate)}</text>
<text x="${points(8_115_300)}" y="${points(6_400_000)}" text-anchor="middle" dominant-baseline="middle" font-family="Century Gothic, sans-serif" font-size="9">${svgText(snapshot.serialNumber)}</text>`;

  const pageWidth = inches(width);
  const pageHeight = inches(height);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Hardcopy Certificate ${svgText(snapshot.serialNumber)}</title><style>
@page{size:${pageWidth}in ${pageHeight}in;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff}body{width:${pageWidth}in;height:${pageHeight}in}.page,svg{display:block;width:100%;height:100%}svg{font-family:Arial,sans-serif;color:#000}@media screen{body{margin:16px auto;box-shadow:0 2px 16px #999}}@media print{body{margin:0;box-shadow:none}}
</style></head><body><main class="page"><svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}in" height="${pageHeight}in" viewBox="0 0 ${points(width)} ${points(height)}" role="img" aria-label="Hardcopy certificate for ${svgText(snapshot.participantName)}">${text}</svg></main><script>window.addEventListener('load',()=>{document.fonts.ready.then(()=>{window.focus();window.print()})})</script></body></html>`;
}
