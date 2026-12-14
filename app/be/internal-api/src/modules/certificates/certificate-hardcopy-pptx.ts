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
      const serialParagraph = `<a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="1000"><a:latin typeface="Century Gothic"/></a:rPr><a:t>${xml(values[0] ?? "")}</a:t></a:r><a:endParaRPr lang="en-US" sz="1000"><a:latin typeface="Century Gothic"/></a:endParaRPr></a:p>`;
      replaced = replaced.replace(/<a:p>[\s\S]*?<\/a:p>/, serialParagraph);
    }
    return replaced;
  });
}

function positionShape(slide: string, shapeName: string, x: number, y: number, occurrence = 0) {
  const shapePattern = new RegExp(`(<p:sp>(?:(?!<p:sp>).)*?<p:cNvPr[^>]*name="${shapeName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>(?:(?!<p:sp>).)*?</p:sp>)`, "gs");
  let shapeOccurrence = 0;
  return slide.replace(shapePattern, shape => {
    if (shapeOccurrence++ !== occurrence) return shape;
    return shape.replace(/(<a:off x=")(-?\d+)(" y=")(-?\d+)("\/>)/, (_match, prefix, _oldX, middle, _oldY, suffix) => `${prefix}${x}${middle}${y}${suffix}`);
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
    // Position comes from the supplied Microsoft hardcopy example: serial centered below the QR.
    slide = positionShape(slide, "Rectangle 10", 8_230_394, 6_727_825);
  } else {
    slide = updateShapeText(slide, "Title 1", [snapshot.participantName]);
    slide = updateShapeText(slide, "Rectangle 3", [course, locationAndDate]);
    slide = updateShapeText(slide, "Rectangle 3", [snapshot.serialNumber], 1);
    // Position comes from the supplied ExecuTrain hardcopy example.
    slide = positionShape(slide, "Rectangle 3", 4_495_800, 6_200_775, 1);
  }
  slideEntry.data = Buffer.from(slide, "utf8");

  const qrEntry = entries.find(entry => entry.name === "ppt/media/image1.png");
  if (!qrEntry) throw new Error("Certificate PowerPoint template has no QR image placeholder");
  qrEntry.data = await QRCode.toBuffer(`${certificateVerificationBaseUrl()}/preview-certificate-verification?serial=${encodeURIComponent(snapshot.serialNumber)}`, { errorCorrectionLevel: "M", type: "png", margin: 4 });
  return zipEntries(entries);
}
