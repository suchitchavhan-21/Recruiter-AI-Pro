import mammoth from "mammoth";

const PDF_MAGIC = Buffer.from("%PDF-", "ascii");
const ZIP_MAGIC_PREFIX = Buffer.from([0x50, 0x4b]); // PK
const OLE2_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

export function sanitizeUploadFilename(rawName?: string, fallback = "document.txt"): string {
  const base = String(rawName || "")
    .replace(/[\x00-\x1f\x7f]/g, "")
    .split(/[\\/]/)
    .pop() || "";
  const safe = base
    .replace(/\.\.+/g, ".")
    .replace(/[^a-zA-Z0-9._\- ()]/g, "_")
    .trim()
    .slice(0, 160);
  return safe || fallback;
}

function assertValidPdfMagic(buffer: Buffer): void {
  const head = buffer.subarray(0, 1024);
  if (head.indexOf(PDF_MAGIC) === -1) {
    throw new Error("Invalid PDF file header: magic bytes do not match a real PDF document.");
  }
}

function assertValidDocxMagic(buffer: Buffer): void {
  if (
    buffer.length < 4 ||
    buffer[0] !== ZIP_MAGIC_PREFIX[0] ||
    buffer[1] !== ZIP_MAGIC_PREFIX[1] ||
    !(
      (buffer[2] === 0x03 && buffer[3] === 0x04) ||
      (buffer[2] === 0x05 && buffer[3] === 0x06)
    )
  ) {
    throw new Error("Invalid DOCX file header: magic bytes do not match an OOXML ZIP archive.");
  }
}

function assertValidDocMagic(buffer: Buffer): void {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(OLE2_MAGIC)) {
    throw new Error("Invalid DOC file header: magic bytes do not match an OLE2 Word document.");
  }
}

function assertValidPlainText(buffer: Buffer): string {
  if (buffer.includes(0x00)) {
    throw new Error("Binary null bytes detected inside plain text upload.");
  }
  if (
    buffer.subarray(0, 16).indexOf(PDF_MAGIC) !== -1 ||
    (buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) ||
    (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) || // MZ PE executable
    (buffer.length >= 4 && buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) // ELF
  ) {
    throw new Error("Binary file signatures are not permitted inside plain text documents.");
  }
  const text = buffer.toString("utf-8");
  if (/<script[\s>]/i.test(text) || /<svg[\s>]/i.test(text)) {
    throw new Error("Executable markup tags are rejected inside uploaded text files.");
  }
  return text;
}

function extractReadableTextFromLegacyDoc(buffer: Buffer): string {
  assertValidDocMagic(buffer);
  const asciiMatches = buffer.toString("latin1").match(/[A-Za-z0-9.,;:'"()\-/%+@ ]{6,}/g) || [];
  const joined = asciiMatches
    .filter((seg) => !/^(Root Entry|WordDocument|SummaryInformation|DocumentSummaryInformation|1Table|0Table)$/i.test(seg.trim()))
    .join("\n")
    .trim();
  if (joined.length < 50) {
    throw new Error("Legacy binary .doc content could not be extracted reliably. Please upload .docx, .pdf, or .txt.");
  }
  return joined;
}

async function parsePdfBuffer(buffer: Buffer): Promise<string> {
  assertValidPdfMagic(buffer);
  try {
    const pdfParseModule: any = await import("pdf-parse");
    if (typeof pdfParseModule.PDFParse === "function") {
      const parser = new pdfParseModule.PDFParse({ data: buffer });
      try {
        const result = await parser.getText();
        if (result?.text && result.text.trim()) {
          return result.text;
        }
      } finally {
        await parser.destroy().catch(() => {});
      }
    } else {
      const legacyPdfParse = pdfParseModule.default || pdfParseModule;
      if (typeof legacyPdfParse === "function") {
        const data = await legacyPdfParse(buffer);
        if (data?.text && data.text.trim()) {
          return data.text;
        }
      }
    }
  } catch (err) {
    console.error("[FILE PARSE] PDF parsing error:", err);
  }

  throw new Error(
    "Unable to extract selectable text from PDF document. Ensure it is not a scanned image-only or corrupted binary PDF."
  );
}

async function parseDocxBuffer(buffer: Buffer): Promise<string> {
  assertValidDocxMagic(buffer);
  try {
    const result = await mammoth.extractRawText({ buffer });
    return result.value || "";
  } catch (err) {
    console.error("[FILE PARSE] DOCX parsing error:", err);
    throw new Error("Unable to parse DOCX document structure.");
  }
}

export interface ExtractedDocument {
  text: string;
  wordCount: number;
  charCount: number;
  mimeType: string;
}

export async function extractDocumentText(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): Promise<ExtractedDocument> {
  const lowerName = (fileName || "").toLowerCase();
  const normalizedMime = (mimeType || "").toLowerCase();
  let extractedText = "";

  if (normalizedMime === "application/pdf" || lowerName.endsWith(".pdf")) {
    extractedText = await parsePdfBuffer(buffer);
  } else if (
    normalizedMime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lowerName.endsWith(".docx")
  ) {
    extractedText = await parseDocxBuffer(buffer);
  } else if (normalizedMime === "application/msword" || lowerName.endsWith(".doc")) {
    extractedText = extractReadableTextFromLegacyDoc(buffer);
  } else if (
    normalizedMime === "text/plain" ||
    normalizedMime === "text/markdown" ||
    lowerName.endsWith(".txt") ||
    lowerName.endsWith(".md")
  ) {
    extractedText = assertValidPlainText(buffer);
  } else {
    throw new Error("Unsupported document format. Accepted formats: PDF, DOCX, DOC, or TXT.");
  }

  // Clean and normalize while preserving line and section boundaries for ATS parsing
  const sanitized = extractedText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim();

  const words = sanitized.length > 0 ? sanitized.split(/\s+/).length : 0;

  return {
    text: sanitized.substring(0, 50000),
    wordCount: words,
    charCount: sanitized.length,
    mimeType: normalizedMime || mimeType
  };
}
