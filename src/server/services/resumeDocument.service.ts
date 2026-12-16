import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType
} from "docx";
import JSZip from "jszip";
import mammoth from "mammoth";
import PDFDocument from "pdfkit";
import type { ResumeDocumentFormat } from "../db/schema";

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSizePt?: number;
  href?: string;
}

export type DocumentBlock =
  | {
      type: "heading";
      level: 1 | 2 | 3;
      align: "left" | "center" | "right";
      runs: InlineRun[];
    }
  | {
      type: "paragraph";
      align: "left" | "center" | "right";
      runs: InlineRun[];
    }
  | {
      type: "listItem";
      ordered: boolean;
      align: "left" | "center" | "right";
      runs: InlineRun[];
    }
  | {
      type: "table";
      rows: InlineRun[][][];
    };

export interface ExportResult {
  buffer: Buffer;
  fileName: string;
  extension: string;
  mimeType: string;
  format: ResumeDocumentFormat;
  convertedFromFormat?: ResumeDocumentFormat;
  layoutMode: "original_preserved" | "preserved_ooxml" | "regenerated_docx" | "reformatted_pdf" | "plain_text";
  warnings: string[];
}

const KNOWN_SECTION_HEADING_RE =
  /^(summary|professional summary|executive summary|profile|objective|skills|technical skills|core competencies|technical expertise|experience|professional experience|work experience|work history|employment history|projects|key projects|education|academic background|certifications|licenses|achievements|awards|publications)$/i;

export function escapeHtml(input: string): string {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function decodeHtmlEntities(input: string): string {
  return String(input || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    });
}

function escapeXml(input: string): string {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function decodeXmlEntities(input: string): string {
  return String(input || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

/**
 * Strips potentially dangerous HTML tags/attributes while retaining TipTap
 * document formatting tags, safe style rules, and safe links.
 * Applies fixed-point dangerous-block stripping before strict allowlist tag reconstruction.
 */
export function sanitizeEditorHtml(rawHtml: string): string {
  let cleaned = String(rawHtml || "");
  // Fixed-point loop defeats nested tag obfuscations like <scr<script></script>ipt>
  for (let pass = 0; pass < 5; pass++) {
    const prev = cleaned;
    cleaned = cleaned
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|input|button|textarea|meta|link|base)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
      .replace(/<\s*(script|style|iframe|object|embed|svg|math|form|input|button|textarea|meta|link|base)[^>]*\/?\s*>/gi, "");
    if (cleaned === prev) break;
  }

  const allowedTags = new Set([
    "h1",
    "h2",
    "h3",
    "h4",
    "p",
    "ul",
    "ol",
    "li",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "a",
    "span",
    "br",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "blockquote",
    "hr",
    "div"
  ]);

  const extractSafeStyle = (attrs: string): string => {
    const m = attrs.match(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const styleContent = m?.[1] ?? m?.[2] ?? "";
    if (!styleContent) return "";
    const safeProps: string[] = [];
    const alignMatch = styleContent.match(/text-align\s*:\s*(left|center|right|justify)/i);
    if (alignMatch) {
      safeProps.push(`text-align: ${alignMatch[1].toLowerCase()}`);
    }
    const sizeMatch = styleContent.match(/font-size\s*:\s*(\d{1,2}(?:\.\d+)?(?:pt|px))/i);
    if (sizeMatch) {
      safeProps.push(`font-size: ${sizeMatch[1].toLowerCase()}`);
    }
    return safeProps.join("; ");
  };

  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (full, tagName: string, attrs: string) => {
    const tag = tagName.toLowerCase();
    if (!allowedTags.has(tag)) return "";
    if (full.startsWith("</")) return `</${tag}>`;

    const keptAttrs: string[] = [];
    if (tag === "a") {
      const hrefMatch = attrs.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const href = (hrefMatch?.[1] || hrefMatch?.[2] || "").replace(/[\x00-\x20]/g, "").trim();
      if (/^(https?:\/\/|mailto:)/i.test(href)) {
        keptAttrs.push(`href="${escapeHtml(href)}" rel="noopener noreferrer"`);
      }
    }
    const safeStyle = extractSafeStyle(attrs);
    if (safeStyle) {
      keptAttrs.push(`style="${safeStyle}"`);
    }
    const selfClose = tag === "br" || tag === "hr" ? " /" : "";
    return `<${tag}${keptAttrs.length ? " " + keptAttrs.join(" ") : ""}${selfClose}>`;
  });

  return cleaned.trim();
}

/**
 * Converts clean extracted text (from PDF, DOC, TXT, or MD) into semantic
 * structured HTML compatible with TipTap Word-like editing.
 */
export function structuredTextToEditorHtml(rawText: string): string {
  const lines = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n");

  const chunks: string[] = [];
  let currentList: "ul" | "ol" | null = null;
  let seenContentLines = 0;

  const closeList = () => {
    if (currentList) {
      chunks.push(`</${currentList}>`);
      currentList = null;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      closeList();
      continue;
    }

    const mdHeading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (mdHeading) {
      closeList();
      const lvl = Math.min(3, mdHeading[1].length);
      chunks.push(`<h${lvl}>${escapeHtml(mdHeading[2].trim())}</h${lvl}>`);
      seenContentLines++;
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•▪◦●‣]|\u2022)\s+(.+)$/);
    if (bulletMatch) {
      if (currentList !== "ul") {
        closeList();
        chunks.push("<ul>");
        currentList = "ul";
      }
      chunks.push(`<li><p>${escapeHtml(bulletMatch[1].trim())}</p></li>`);
      seenContentLines++;
      continue;
    }

    const orderedMatch = trimmed.match(/^\d{1,2}[.)]\s+(.+)$/);
    if (orderedMatch) {
      if (currentList !== "ol") {
        closeList();
        chunks.push("<ol>");
        currentList = "ol";
      }
      chunks.push(`<li><p>${escapeHtml(orderedMatch[1].trim())}</p></li>`);
      seenContentLines++;
      continue;
    }

    closeList();

    const cleanHeadingCandidate = trimmed.replace(/[:|]+$/, "").trim();
    if (
      seenContentLines === 0 &&
      trimmed.length <= 60 &&
      !/@|https?:|\d{4}/.test(trimmed) &&
      trimmed.split(/\s+/).length <= 5
    ) {
      chunks.push(`<h1>${escapeHtml(trimmed)}</h1>`);
      seenContentLines++;
      continue;
    }

    if (
      KNOWN_SECTION_HEADING_RE.test(cleanHeadingCandidate) ||
      (trimmed.length <= 42 &&
        trimmed === trimmed.toUpperCase() &&
        /[A-Z]{3}/.test(trimmed) &&
        !/\d{3,}/.test(trimmed))
    ) {
      chunks.push(`<h2>${escapeHtml(cleanHeadingCandidate)}</h2>`);
      seenContentLines++;
      continue;
    }

    // Preserve **bold** inline markers if present from Markdown/raw drafts
    const htmlInline = escapeHtml(trimmed).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    chunks.push(`<p>${htmlInline}</p>`);
    seenContentLines++;
  }

  closeList();
  return chunks.join("") || "<p></p>";
}

function parseAlignFromAttrs(attrs: string): "left" | "center" | "right" {
  const match = attrs.match(/text-align\s*:\s*(left|center|right)/i);
  if (match) {
    const dir = match[1].toLowerCase();
    if (dir === "center" || dir === "right") return dir;
  }
  return "left";
}

function parseFontSizeFromAttrs(attrs: string): number | undefined {
  const ptMatch = attrs.match(/font-size\s*:\s*(\d{1,2}(?:\.\d+)?)pt/i);
  if (ptMatch) return Math.min(28, Math.max(8, Math.round(Number(ptMatch[1]))));
  const pxMatch = attrs.match(/font-size\s*:\s*(\d{1,2}(?:\.\d+)?)px/i);
  if (pxMatch) return Math.min(28, Math.max(8, Math.round(Number(pxMatch[1]) * 0.75)));
  return undefined;
}

function parseInlineRuns(innerHtml: string, inherited?: Partial<InlineRun>): InlineRun[] {
  const runs: InlineRun[] = [];
  const tokenRe = /(<\/?[a-zA-Z0-9]+[^>]*>)|([^<]+)/g;
  const styleStack: Array<{ bold?: boolean; italic?: boolean; underline?: boolean; fontSizePt?: number; href?: string }> = [
    {
      bold: inherited?.bold,
      italic: inherited?.italic,
      underline: inherited?.underline,
      fontSizePt: inherited?.fontSizePt,
      href: inherited?.href
    }
  ];

  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(innerHtml)) !== null) {
    const tagToken = m[1];
    const textToken = m[2];
    const current = styleStack[styleStack.length - 1] || {};

    if (textToken) {
      const decoded = decodeHtmlEntities(textToken).replace(/\s+/g, " ");
      if (decoded.length > 0) {
        runs.push({
          text: decoded,
          ...(current.bold ? { bold: true } : {}),
          ...(current.italic ? { italic: true } : {}),
          ...(current.underline ? { underline: true } : {}),
          ...(current.fontSizePt ? { fontSizePt: current.fontSizePt } : {}),
          ...(current.href ? { href: current.href } : {})
        });
      }
      continue;
    }

    if (!tagToken) continue;
    const tagMatch = tagToken.match(/^<(\/?)([a-zA-Z0-9]+)([^>]*)>$/);
    if (!tagMatch) continue;
    const isClose = tagMatch[1] === "/";
    const tag = tagMatch[2].toLowerCase();
    const attrs = tagMatch[3] || "";

    if (tag === "br") {
      runs.push({ text: "\n" });
      continue;
    }

    if (isClose) {
      if (styleStack.length > 1) styleStack.pop();
      continue;
    }

    if (tagToken.endsWith("/>")) continue;

    const next = { ...current };
    if (tag === "strong" || tag === "b") next.bold = true;
    if (tag === "em" || tag === "i") next.italic = true;
    if (tag === "u") next.underline = true;
    if (tag === "a") {
      const hrefMatch = attrs.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (hrefMatch) next.href = decodeHtmlEntities(hrefMatch[1] || hrefMatch[2] || "");
    }
    const sizePt = parseFontSizeFromAttrs(attrs);
    if (sizePt) next.fontSizePt = sizePt;
    styleStack.push(next);
  }

  // Merge adjacent runs with identical formatting and trim leading/trailing spaces safely
  const merged: InlineRun[] = [];
  for (const r of runs) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      Boolean(prev.bold) === Boolean(r.bold) &&
      Boolean(prev.italic) === Boolean(r.italic) &&
      Boolean(prev.underline) === Boolean(r.underline) &&
      prev.fontSizePt === r.fontSizePt &&
      prev.href === r.href
    ) {
      prev.text += r.text;
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

/**
 * Parses sanitized TipTap / mammoth HTML into ordered structured blocks.
 */
export function parseHtmlToBlocks(html: string): DocumentBlock[] {
  const sanitized = sanitizeEditorHtml(html);
  const blocks: DocumentBlock[] = [];

  // Process top-level structural regions sequentially (tables, lists, headings, paragraphs)
  const regionRe = /<(table|ul|ol|h[1-4]|p|blockquote)([^>]*)>([\s\S]*?)<\/\1>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushLooseText = (fragment: string) => {
    const text = decodeHtmlEntities(fragment.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (text) {
      blocks.push({ type: "paragraph", align: "left", runs: [{ text }] });
    }
  };

  while ((match = regionRe.exec(sanitized)) !== null) {
    if (match.index > lastIndex) {
      pushLooseText(sanitized.slice(lastIndex, match.index));
    }
    lastIndex = regionRe.lastIndex;

    const tag = match[1].toLowerCase();
    const attrs = match[2] || "";
    const inner = match[3] || "";
    const align = parseAlignFromAttrs(attrs);
    const blockSize = parseFontSizeFromAttrs(attrs);

    if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4") {
      const level = tag === "h1" ? 1 : tag === "h2" ? 2 : 3;
      const runs = parseInlineRuns(inner, { bold: true, fontSizePt: blockSize });
      if (runs.some((r) => r.text.trim().length > 0)) {
        blocks.push({ type: "heading", level, align, runs });
      }
    } else if (tag === "ul" || tag === "ol") {
      const ordered = tag === "ol";
      const liRe = /<li([^>]*)>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRe.exec(inner)) !== null) {
        const liAttrs = liMatch[1] || "";
        const liInner = liMatch[2].replace(/<\/?p[^>]*>/gi, " ").trim();
        const runs = parseInlineRuns(liInner, { fontSizePt: parseFontSizeFromAttrs(liAttrs) || blockSize });
        if (runs.some((r) => r.text.trim().length > 0)) {
          blocks.push({ type: "listItem", ordered, align: parseAlignFromAttrs(liAttrs), runs });
        }
      }
    } else if (tag === "table") {
      const rows: InlineRun[][][] = [];
      const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
      let trMatch: RegExpExecArray | null;
      while ((trMatch = trRe.exec(inner)) !== null) {
        const rowCells: InlineRun[][] = [];
        const cellRe = /<(td|th)([^>]*)>([\s\S]*?)<\/\1>/gi;
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellRe.exec(trMatch[1])) !== null) {
          const isHeader = cellMatch[1].toLowerCase() === "th";
          const cellInner = cellMatch[3].replace(/<\/?p[^>]*>/gi, " ").trim();
          const cellRuns = parseInlineRuns(cellInner, isHeader ? { bold: true } : undefined);
          rowCells.push(cellRuns.length > 0 ? cellRuns : [{ text: "" }]);
        }
        if (rowCells.length > 0) rows.push(rowCells);
      }
      if (rows.length > 0) {
        blocks.push({ type: "table", rows });
      }
    } else {
      const runs = parseInlineRuns(inner, { fontSizePt: blockSize });
      if (runs.some((r) => r.text.trim().length > 0)) {
        blocks.push({ type: "paragraph", align, runs });
      }
    }
  }

  if (lastIndex < sanitized.length) {
    pushLooseText(sanitized.slice(lastIndex));
  }

  return blocks;
}

function runsToText(runs: InlineRun[]): string {
  return runs
    .map((r) => r.text)
    .join("")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/**
 * Extracts normalized plain text suitable for ATS scanning directly from edited HTML.
 */
export function htmlToPlainText(html: string): string {
  const blocks = parseHtmlToBlocks(html);
  const lines: string[] = [];
  let orderedCounter = 0;

  for (const block of blocks) {
    if (block.type === "listItem") {
      if (block.ordered) {
        orderedCounter += 1;
        lines.push(`${orderedCounter}. ${runsToText(block.runs)}`);
      } else {
        orderedCounter = 0;
        lines.push(`- ${runsToText(block.runs)}`);
      }
    } else if (block.type === "table") {
      orderedCounter = 0;
      for (const row of block.rows) {
        const rowText = row.map((cell) => runsToText(cell)).filter(Boolean).join(" | ");
        if (rowText) lines.push(rowText);
      }
    } else {
      orderedCounter = 0;
      const text = runsToText(block.runs);
      if (text) lines.push(text);
    }
  }

  return lines.join("\n").trim();
}

export function htmlToMarkdownText(html: string): string {
  const blocks = parseHtmlToBlocks(html);
  const lines: string[] = [];
  let orderedCounter = 0;

  const formatRunsMd = (runs: InlineRun[]) =>
    runs
      .map((r) => {
        let txt = r.text;
        if (!txt.trim()) return txt;
        if (r.bold && r.italic) return `***${txt.trim()}*** `;
        if (r.bold) return `**${txt.trim()}** `;
        if (r.italic) return `*${txt.trim()}* `;
        return txt;
      })
      .join("")
      .replace(/[ \t]+/g, " ")
      .trim();

  for (const block of blocks) {
    if (block.type === "heading") {
      orderedCounter = 0;
      const prefix = "#".repeat(block.level);
      lines.push(`${prefix} ${runsToText(block.runs)}`);
    } else if (block.type === "listItem") {
      if (block.ordered) {
        orderedCounter += 1;
        lines.push(`${orderedCounter}. ${formatRunsMd(block.runs)}`);
      } else {
        orderedCounter = 0;
        lines.push(`- ${formatRunsMd(block.runs)}`);
      }
    } else if (block.type === "table") {
      orderedCounter = 0;
      for (const row of block.rows) {
        lines.push(`| ${row.map((c) => runsToText(c)).join(" | ")} |`);
      }
    } else {
      orderedCounter = 0;
      lines.push(formatRunsMd(block.runs));
    }
  }

  return lines.join("\n\n").trim();
}

function normalizeParagraphMatchKey(text: string): string {
  return String(text || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[•▪◦●‣\-*]+/g, " ")
    .trim();
}

interface ParsedXmlParagraph {
  fullStart: number;
  fullEnd: number;
  xml: string;
  text: string;
  runs: Array<{
    tStart: number;
    tEnd: number;
    openTagEnd: number;
    closeTagStart: number;
    text: string;
  }>;
}

function extractXmlParagraphs(docXml: string): ParsedXmlParagraph[] {
  const result: ParsedXmlParagraph[] = [];
  const pRe = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>|<w:p\s*\/>/g;
  let pMatch: RegExpExecArray | null;

  while ((pMatch = pRe.exec(docXml)) !== null) {
    const pXml = pMatch[0];
    const runs: ParsedXmlParagraph["runs"] = [];
    const tRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:t(?:\s[^>]*)?\/>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRe.exec(pXml)) !== null) {
      const token = tMatch[0];
      if (token.endsWith("/>")) continue;
      const gtIdx = token.indexOf(">");
      const closeIdx = token.lastIndexOf("</w:t>");
      runs.push({
        tStart: tMatch.index,
        tEnd: tMatch.index + token.length,
        openTagEnd: tMatch.index + gtIdx + 1,
        closeTagStart: tMatch.index + closeIdx,
        text: decodeXmlEntities(tMatch[1] || "")
      });
    }
    result.push({
      fullStart: pMatch.index,
      fullEnd: pMatch.index + pXml.length,
      xml: pXml,
      text: runs.map((r) => r.text).join(""),
      runs
    });
  }
  return result;
}

/**
 * Replaces the full text of a <w:p> across its existing <w:r><w:t> runs cleanly,
 * preserving paragraph properties (<w:pPr>) and the primary run style (<w:rPr>)
 * even when original Word XML split words across multiple runs.
 */
function rewriteXmlParagraphText(para: ParsedXmlParagraph, nextText: string): string {
  if (para.runs.length === 0) {
    const closeIdx = para.xml.lastIndexOf("</w:p>");
    if (closeIdx === -1) return para.xml;
    const escaped = escapeXml(nextText);
    return (
      para.xml.slice(0, closeIdx) +
      `<w:r><w:t xml:space="preserve">${escaped}</w:t></w:r>` +
      para.xml.slice(closeIdx)
    );
  }

  // Write the updated text into the first non-empty (or first) run to retain its <w:rPr>,
  // and blank out subsequent run <w:t> elements so split-run fragments don't duplicate.
  const targetIdx = Math.max(
    0,
    para.runs.findIndex((r) => r.text.trim().length > 0)
  );

  let out = "";
  let cursor = 0;
  para.runs.forEach((run, idx) => {
    out += para.xml.slice(cursor, run.tStart);
    const replacement = idx === targetIdx ? escapeXml(nextText) : "";
    out += `<w:t xml:space="preserve">${replacement}</w:t>`;
    cursor = run.tEnd;
  });
  out += para.xml.slice(cursor);
  return out;
}

/**
 * Inspects OOXML metadata (tables, headers, footers, hyperlinks, paragraphs) for audit & UI notices.
 */
export async function inspectDocxStructure(buffer: Buffer): Promise<{
  paragraphCount: number;
  hasTables: boolean;
  hasHeadersOrFooters: boolean;
  hyperlinkCount: number;
}> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const docXml = (await zip.file("word/document.xml")?.async("string")) || "";
    const paragraphs = extractXmlParagraphs(docXml).filter((p) => p.text.trim().length > 0);
    const hasTables = /<w:tbl[\s>]/i.test(docXml);
    const hyperlinkCount = (docXml.match(/<w:hyperlink[\s>]/gi) || []).length;
    const hasHeadersOrFooters = Object.keys(zip.files).some((name) =>
      /^word\/(header|footer)\d*\.xml$/i.test(name)
    );
    return {
      paragraphCount: paragraphs.length,
      hasTables,
      hasHeadersOrFooters,
      hyperlinkCount
    };
  } catch {
    return { paragraphCount: 0, hasTables: false, hasHeadersOrFooters: false, hyperlinkCount: 0 };
  }
}

function toDocxAlignment(align: "left" | "center" | "right"): (typeof AlignmentType)[keyof typeof AlignmentType] {
  if (align === "center") return AlignmentType.CENTER;
  if (align === "right") return AlignmentType.RIGHT;
  return AlignmentType.LEFT;
}

function buildDocxParagraphChildren(runs: InlineRun[], defaultSizeHalfPt = 22, forceBold = false) {
  const children: Array<TextRun | ExternalHyperlink> = [];
  for (const run of runs) {
    const sizeHalfPt = run.fontSizePt ? Math.round(run.fontSizePt * 2) : defaultSizeHalfPt;
    const textRun = new TextRun({
      text: run.text,
      bold: forceBold || Boolean(run.bold),
      italics: Boolean(run.italic),
      underline: run.underline ? { type: UnderlineType.SINGLE } : undefined,
      size: sizeHalfPt,
      font: "Calibri"
    });
    if (run.href && /^https?:\/\//i.test(run.href)) {
      children.push(
        new ExternalHyperlink({
          link: run.href,
          children: [textRun]
        })
      );
    } else {
      children.push(textRun);
    }
  }
  return children.length > 0 ? children : [new TextRun({ text: "", font: "Calibri", size: defaultSizeHalfPt })];
}

/**
 * Generates a clean structured OOXML .docx package directly from parsed HTML blocks.
 */
export async function buildCleanDocxBuffer(editorHtml: string): Promise<Buffer> {
  const blocks = parseHtmlToBlocks(editorHtml);
  const children: Array<Paragraph | Table> = [];

  for (const block of blocks) {
    if (block.type === "heading") {
      const heading =
        block.level === 1
          ? HeadingLevel.HEADING_1
          : block.level === 2
          ? HeadingLevel.HEADING_2
          : HeadingLevel.HEADING_3;
      const defaultSize = block.level === 1 ? 32 : block.level === 2 ? 26 : 23;
      children.push(
        new Paragraph({
          heading,
          alignment: toDocxAlignment(block.align),
          spacing: { before: block.level === 1 ? 0 : 180, after: 80 },
          children: buildDocxParagraphChildren(block.runs, defaultSize, true)
        })
      );
    } else if (block.type === "listItem") {
      children.push(
        new Paragraph({
          ...(block.ordered ? { numbering: { reference: "resume-numbered", level: 0 } } : { bullet: { level: 0 } }),
          alignment: toDocxAlignment(block.align),
          spacing: { before: 20, after: 60 },
          children: buildDocxParagraphChildren(block.runs, 21)
        })
      );
    } else if (block.type === "table") {
      const tableRows = block.rows.map(
        (row) =>
          new TableRow({
            children: row.map(
              (cellRuns) =>
                new TableCell({
                  width: { size: Math.floor(100 / Math.max(1, row.length)), type: WidthType.PERCENTAGE },
                  borders: {
                    top: { style: BorderStyle.SINGLE, size: 4, color: "D1D5DB" },
                    bottom: { style: BorderStyle.SINGLE, size: 4, color: "D1D5DB" },
                    left: { style: BorderStyle.SINGLE, size: 4, color: "D1D5DB" },
                    right: { style: BorderStyle.SINGLE, size: 4, color: "D1D5DB" }
                  },
                  children: [
                    new Paragraph({
                      spacing: { before: 40, after: 40 },
                      children: buildDocxParagraphChildren(cellRuns, 20)
                    })
                  ]
                })
            )
          })
      );
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: tableRows
        })
      );
    } else {
      children.push(
        new Paragraph({
          alignment: toDocxAlignment(block.align),
          spacing: { before: 40, after: 90 },
          children: buildDocxParagraphChildren(block.runs, 22)
        })
      );
    }
  }

  if (children.length === 0) {
    children.push(new Paragraph({ children: [new TextRun({ text: " ", font: "Calibri", size: 22 })] }));
  }

  const doc = new Document({
    numbering: {
      config: [
        {
          reference: "resume-numbered",
          levels: [
            {
              level: 0,
              format: "decimal",
              text: "%1.",
              alignment: AlignmentType.LEFT
            }
          ]
        }
      ]
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 }
          }
        },
        children
      }
    ]
  });

  const buffer = await Packer.toBuffer(doc);
  return Buffer.from(buffer);
}

/**
 * Patches an uploaded DOCX binary at the OOXML XML level while preserving styles,
 * headers, footers, margins, hyperlinks, and split formatting runs where paragraphs align.
 * Falls back cleanly to structured DOCX generation if heavy structural edits make XML patching unsafe.
 */
export async function exportAsDocxBuffer(params: {
  editorHtml: string;
  originalDocxBuffer?: Buffer | null;
  baselineText?: string;
  suggestionReplacements?: Array<{ before: string; after: string }>;
}): Promise<{ buffer: Buffer; layoutMode: "preserved_ooxml" | "regenerated_docx"; warnings: string[] }> {
  const warnings: string[] = [];
  const editedBlocks = parseHtmlToBlocks(params.editorHtml);
  const editedLines: string[] = [];
  for (const b of editedBlocks) {
    if (b.type === "table") {
      for (const row of b.rows) {
        for (const cell of row) {
          const cellText = runsToText(cell);
          if (cellText) editedLines.push(cellText);
        }
      }
    } else {
      const lineText = runsToText(b.runs);
      if (lineText) editedLines.push(lineText);
    }
  }

  if (!params.originalDocxBuffer) {
    const cleanBuf = await buildCleanDocxBuffer(params.editorHtml);
    return {
      buffer: cleanBuf,
      layoutMode: "regenerated_docx",
      warnings: ["Generated clean OOXML DOCX layout from edited document."]
    };
  }

  try {
    const zip = await JSZip.loadAsync(params.originalDocxBuffer);
    const docFile = zip.file("word/document.xml");
    if (!docFile) {
      throw new Error("Missing word/document.xml inside uploaded DOCX archive.");
    }

    const originalDocXml = await docFile.async("string");
    const xmlParagraphs = extractXmlParagraphs(originalDocXml);
    const nonEmptyXmlParas = xmlParagraphs.filter((p) => p.text.trim().length > 0);

    // Build replacement map from accepted suggestions (even across multi-run XML)
    const activeReplacements = (params.suggestionReplacements || []).filter(
      (rep) => rep.before.trim().length > 0 && rep.after.trim().length > 0 && rep.before.trim() !== rep.after.trim()
    );

    const xmlMatches = new Map<ParsedXmlParagraph, string>();
    const usedEditedIndices = new Set<number>();

    // First map non-table non-empty XML paragraphs cleanly against edited lines by exact or similarity match
    let searchStart = 0;
    for (const para of nonEmptyXmlParas) {
      const pNorm = normalizeParagraphMatchKey(para.text);
      let matchedReplacement: string | null = null;

      // Exact/substring accepted suggestion match first
      for (const rep of activeReplacements) {
        const beforeTrim = rep.before.trim();
        if (para.text.includes(beforeTrim) || pNorm.includes(normalizeParagraphMatchKey(beforeTrim))) {
          const candidateAfter = para.text.includes(beforeTrim)
            ? para.text.replace(beforeTrim, rep.after.trim())
            : rep.after.trim();
          const candidateNorm = normalizeParagraphMatchKey(candidateAfter);
          const editIdx = editedLines.findIndex(
            (l, i) => !usedEditedIndices.has(i) && normalizeParagraphMatchKey(l) === candidateNorm
          );
          if (editIdx !== -1) {
            usedEditedIndices.add(editIdx);
            matchedReplacement = editedLines[editIdx];
            break;
          }
        }
      }

      if (matchedReplacement !== null) {
        xmlMatches.set(para, matchedReplacement);
        continue;
      }

      // Exact unchanged paragraph alignment
      const exactIdx = editedLines.findIndex(
        (l, i) => i >= searchStart && !usedEditedIndices.has(i) && normalizeParagraphMatchKey(l) === pNorm
      );
      if (exactIdx !== -1) {
        usedEditedIndices.add(exactIdx);
        searchStart = exactIdx + 1;
        continue; // Unchanged XML paragraph stays byte-for-byte intact!
      }

      // Positional fallback if normalized edit at cursor looks like an inline edit of same paragraph
      const candidateLine = editedLines[searchStart];
      if (candidateLine && !usedEditedIndices.has(searchStart)) {
        const wordsOrig = new Set(pNorm.split(/\s+/).filter((w) => w.length > 2));
        const wordsEdit = normalizeParagraphMatchKey(candidateLine)
          .split(/\s+/)
          .filter((w) => w.length > 2);
        const overlap = wordsEdit.filter((w) => wordsOrig.has(w)).length;
        if (wordsOrig.size > 0 && overlap / Math.max(wordsOrig.size, wordsEdit.length, 1) >= 0.3) {
          usedEditedIndices.add(searchStart);
          xmlMatches.set(para, candidateLine);
          searchStart += 1;
          continue;
        }
      }

      // If not matched at all, mark paragraph deleted when user removed content
      xmlMatches.set(para, "__DELETE_PARAGRAPH__");
    }

    const unmatchedDeletedCount = Array.from(xmlMatches.values()).filter((v) => v === "__DELETE_PARAGRAPH__").length;
    const unmatchedInsertedLines = editedLines.filter((_, idx) => !usedEditedIndices.has(idx));

    // If user heavily restructured the document (>45% deleted or no XML paragraphs preserved),
    // rebuild clean OOXML so we never drop formatting or leave ghost layout frames.
    if (
      nonEmptyXmlParas.length > 0 &&
      unmatchedDeletedCount / nonEmptyXmlParas.length > 0.45 &&
      editedLines.length > 0
    ) {
      const cleanBuf = await buildCleanDocxBuffer(params.editorHtml);
      warnings.push(
        "Extensive structural edits detected (>45% paragraphs restructured); exported a clean styled DOCX preserving all edited content."
      );
      return { buffer: cleanBuf, layoutMode: "regenerated_docx", warnings };
    }

    // Apply OOXML paragraph patches & deletions safely
    let patchedDocXml = "";
    let cursor = 0;
    for (const para of xmlParagraphs) {
      patchedDocXml += originalDocXml.slice(cursor, para.fullStart);
      const action = xmlMatches.get(para);
      if (action === "__DELETE_PARAGRAPH__") {
        // Avoid breaking required table cell minimum empty paragraph: blank instead of deleting inside <w:tc>
        const beforeCtx = originalDocXml.slice(Math.max(0, para.fullStart - 120), para.fullStart);
        const insideTableCell = beforeCtx.lastIndexOf("<w:tc") > beforeCtx.lastIndexOf("</w:tc>");
        if (insideTableCell) {
          patchedDocXml += rewriteXmlParagraphText(para, "");
        }
        // Outside table cells, omit deleted paragraph XML cleanly
      } else if (typeof action === "string") {
        patchedDocXml += rewriteXmlParagraphText(para, action);
      } else {
        patchedDocXml += para.xml;
      }
      cursor = para.fullEnd;
    }
    patchedDocXml += originalDocXml.slice(cursor);

    // Append newly added lines cleanly before <w:sectPr> or </w:body>
    if (unmatchedInsertedLines.length > 0) {
      const appendedXml = unmatchedInsertedLines
        .map(
          (line) =>
            `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
        )
        .join("");
      const sectIdx = patchedDocXml.lastIndexOf("<w:sectPr");
      const bodyCloseIdx = patchedDocXml.lastIndexOf("</w:body>");
      const insertAt = sectIdx !== -1 ? sectIdx : bodyCloseIdx;
      if (insertAt !== -1) {
        patchedDocXml = patchedDocXml.slice(0, insertAt) + appendedXml + patchedDocXml.slice(insertAt);
      }
      warnings.push(
        `Appended ${unmatchedInsertedLines.length} newly added paragraph(s) using default body formatting while keeping existing sections intact.`
      );
    }

    zip.file("word/document.xml", patchedDocXml);

    // Patch matching accepted suggestions in headers/footers if any exist
    if (activeReplacements.length > 0) {
      const headerFooterFiles = Object.keys(zip.files).filter((name) =>
        /^word\/(header|footer)\d*\.xml$/i.test(name)
      );
      for (const hfName of headerFooterFiles) {
        const hfFile = zip.file(hfName);
        if (!hfFile) continue;
        const hfXml = await hfFile.async("string");
        const hfParas = extractXmlParagraphs(hfXml);
        let hfChanged = false;
        let nextHfXml = "";
        let hfCursor = 0;
        for (const p of hfParas) {
          nextHfXml += hfXml.slice(hfCursor, p.fullStart);
          let updatedText = p.text;
          let matched = false;
          for (const rep of activeReplacements) {
            if (updatedText.includes(rep.before.trim())) {
              updatedText = updatedText.replace(rep.before.trim(), rep.after.trim());
              matched = true;
            }
          }
          if (matched) {
            hfChanged = true;
            nextHfXml += rewriteXmlParagraphText(p, updatedText);
          } else {
            nextHfXml += p.xml;
          }
          hfCursor = p.fullEnd;
        }
        if (hfChanged) {
          nextHfXml += hfXml.slice(hfCursor);
          zip.file(hfName, nextHfXml);
        }
      }
    }

    const outBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    // Self-check exported OOXML readability via mammoth
    await mammoth.extractRawText({ buffer: outBuffer });

    return { buffer: outBuffer, layoutMode: "preserved_ooxml", warnings };
  } catch (err: any) {
    warnings.push(
      `Original DOCX XML could not be patched cleanly (${err?.message || "structure mismatch"}); generated clean DOCX instead.`
    );
    const fallbackBuf = await buildCleanDocxBuffer(params.editorHtml);
    return { buffer: fallbackBuf, layoutMode: "regenerated_docx", warnings };
  }
}

/**
 * Maps common UTF-8 punctuation to WinAnsi-safe ASCII equivalents so PDFKit's built-in
 * Helvetica fonts never drop glyphs or emit mojibake.
 */
function sanitizePdfText(text: string): string {
  return String(text || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, "--")
    .replace(/\u2013/g, "-")
    .replace(/\u2022|\u25CF|\u25E6|\u25AA/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x09\x0A\x20-\xFF]/g, " ");
}

/**
 * Generates a clean multi-page ATS-friendly PDF using PDFKit with automatic word wrapping,
 * headings, lists, alignment, bold/italic/underline runs, and page breaks.
 */
export async function exportAsPdfBuffer(editorHtml: string): Promise<Buffer> {
  const blocks = parseHtmlToBlocks(editorHtml);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "LETTER",
      margins: { top: 48, bottom: 48, left: 50, right: 50 },
      bufferPages: true
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    let orderedCounter = 0;

    const ensurePageSpace = (minHeight: number) => {
      if (doc.y + minHeight > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
      }
    };

    const renderRuns = (
      runs: InlineRun[],
      options: {
        defaultSize: number;
        forceBold?: boolean;
        align: "left" | "center" | "right";
        indent?: number;
        prefix?: string;
        color?: string;
      }
    ) => {
      const startX = doc.page.margins.left + (options.indent || 0);
      const availWidth =
        doc.page.width - doc.page.margins.left - doc.page.margins.right - (options.indent || 0);

      doc.x = startX;
      doc.fillColor(options.color || "#111827");

      const validRuns = runs
        .map((r) => ({ ...r, text: sanitizePdfText(r.text) }))
        .filter((r) => r.text.length > 0);

      if (validRuns.length === 0) return;

      const combinedTokens: Array<InlineRun> = options.prefix
        ? [{ text: sanitizePdfText(options.prefix), bold: options.forceBold, fontSizePt: options.defaultSize }, ...validRuns]
        : validRuns;

      combinedTokens.forEach((run, idx) => {
        const isLast = idx === combinedTokens.length - 1;
        const isBold = options.forceBold || Boolean(run.bold);
        const isItalic = Boolean(run.italic);
        const fontName =
          isBold && isItalic
            ? "Helvetica-BoldOblique"
            : isBold
            ? "Helvetica-Bold"
            : isItalic
            ? "Helvetica-Oblique"
            : "Helvetica";

        doc.font(fontName).fontSize(run.fontSizePt || options.defaultSize);
        if (run.href && /^https?:\/\//i.test(run.href)) {
          doc.fillColor("#1D4ED8");
        } else {
          doc.fillColor(options.color || "#111827");
        }

        doc.text(run.text, idx === 0 ? startX : undefined, idx === 0 ? doc.y : undefined, {
          width: availWidth,
          align: options.align,
          underline: Boolean(run.underline || run.href),
          link: run.href && /^https?:\/\//i.test(run.href) ? run.href : undefined,
          continued: !isLast
        });
      });
    };

    if (blocks.length === 0) {
      doc.font("Helvetica").fontSize(11).text(" ", { align: "left" });
    }

    for (const block of blocks) {
      if (block.type === "heading") {
        orderedCounter = 0;
        const size = block.level === 1 ? 18 : block.level === 2 ? 12.5 : 11;
        ensurePageSpace(block.level === 1 ? 40 : 30);
        if (block.level === 2) {
          doc.moveDown(0.35);
        }
        renderRuns(block.runs, {
          defaultSize: size,
          forceBold: true,
          align: block.align,
          color: block.level === 1 ? "#0F172A" : "#1E293B"
        });
        if (block.level === 2) {
          doc
            .moveTo(doc.page.margins.left, doc.y + 1)
            .lineTo(doc.page.width - doc.page.margins.right, doc.y + 1)
            .lineWidth(0.75)
            .strokeColor("#CBD5E1")
            .stroke();
          doc.y += 4;
        } else {
          doc.moveDown(0.25);
        }
      } else if (block.type === "listItem") {
        ensurePageSpace(20);
        const prefix = block.ordered ? `${++orderedCounter}. ` : "- ";
        renderRuns(block.runs, {
          defaultSize: 10.5,
          align: block.align,
          indent: 14,
          prefix
        });
        doc.moveDown(0.18);
      } else if (block.type === "table") {
        orderedCounter = 0;
        for (const row of block.rows) {
          ensurePageSpace(24);
          const lineRuns: InlineRun[] = [];
          row.forEach((cellRuns, cIdx) => {
            if (cIdx > 0) lineRuns.push({ text: "  |  " });
            lineRuns.push(...cellRuns);
          });
          renderRuns(lineRuns, { defaultSize: 10, align: "left" });
          doc.moveDown(0.18);
        }
        doc.moveDown(0.2);
      } else {
        orderedCounter = 0;
        ensurePageSpace(22);
        renderRuns(block.runs, { defaultSize: 10.5, align: block.align });
        doc.moveDown(0.25);
      }
    }

    doc.end();
  });
}

function buildDownloadFilename(originalName: string, extension: string, variant: "original" | "edited"): string {
  const stem = String(originalName || "Resume")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9._\- ]/g, "_")
    .trim()
    .slice(0, 100) || "Resume";
  const cleanExt = extension.replace(/^\./, "");
  return variant === "original" ? `${stem}_original.${cleanExt}` : `${stem}_edited.${cleanExt}`;
}

export async function exportResumeDocument(params: {
  variant: "original" | "edited";
  requestedFormat: "same" | "pdf" | "docx" | "rtf" | "txt" | "md";
  originalFormat: ResumeDocumentFormat;
  originalExtension: string;
  originalMimeType: string;
  originalFileName: string;
  originalBuffer?: Buffer | null;
  editorHtml: string;
  baselineText?: string;
  suggestionReplacements?: Array<{ before: string; after: string }>;
}): Promise<ExportResult> {
  if (params.variant === "original") {
    if (!params.originalBuffer || params.originalBuffer.length === 0) {
      throw new Error("Original uploaded binary file is not available for this legacy record.");
    }
    return {
      buffer: params.originalBuffer,
      fileName: buildDownloadFilename(params.originalFileName, params.originalExtension || params.originalFormat, "original"),
      extension: (params.originalExtension || params.originalFormat).replace(/^\./, ""),
      mimeType: params.originalMimeType || "application/octet-stream",
      format: params.originalFormat,
      layoutMode: "original_preserved",
      warnings: []
    };
  }

  let targetFormat: ResumeDocumentFormat;
  let convertedFromFormat: ResumeDocumentFormat | undefined;

  if (params.requestedFormat === "same") {
    if (params.originalFormat === "doc") {
      // Never serve DOCX/text under a fake .doc extension
      targetFormat = "docx";
      convertedFromFormat = "doc";
    } else {
      targetFormat = params.originalFormat || "docx";
    }
  } else {
    targetFormat = params.requestedFormat;
    if (params.originalFormat !== targetFormat) {
      convertedFromFormat = params.originalFormat;
    }
  }

  if (targetFormat === "docx") {
    const docxResult = await exportAsDocxBuffer({
      editorHtml: params.editorHtml,
      originalDocxBuffer: params.originalFormat === "docx" ? params.originalBuffer : null,
      baselineText: params.baselineText,
      suggestionReplacements: params.suggestionReplacements
    });
    const warnings = [...docxResult.warnings];
    if (convertedFromFormat === "doc") {
      warnings.unshift(
        "Legacy binary .doc cannot be safely encoded in place; your edited document was exported as OOXML .docx while your original .doc remains preserved."
      );
    }
    return {
      buffer: docxResult.buffer,
      fileName: buildDownloadFilename(params.originalFileName, "docx", "edited"),
      extension: "docx",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      format: "docx",
      ...(convertedFromFormat ? { convertedFromFormat } : {}),
      layoutMode: docxResult.layoutMode,
      warnings
    };
  }

  if (targetFormat === "pdf") {
    const pdfBuffer = await exportAsPdfBuffer(params.editorHtml);
    if (pdfBuffer.length < 100 || !pdfBuffer.subarray(0, 8).includes("%PDF-")) {
      throw new Error("Exported PDF validation failed: generated file header was invalid.");
    }
    const warnings =
      params.originalFormat === "pdf"
        ? [
            "Exported as a clean multi-page ATS PDF generated from your edited document. Original PDF remains preserved unchanged because PDFs use fixed glyph coordinates."
          ]
        : [];
    return {
      buffer: pdfBuffer,
      fileName: buildDownloadFilename(params.originalFileName, "pdf", "edited"),
      extension: "pdf",
      mimeType: "application/pdf",
      format: "pdf",
      ...(convertedFromFormat ? { convertedFromFormat } : {}),
      layoutMode: "reformatted_pdf",
      warnings
    };
  }

  if (targetFormat === "rtf") {
    const blocks = parseHtmlToBlocks(params.editorHtml);
    const escRtf = (s: string) =>
      sanitizePdfText(s)
        .replace(/\\/g, "\\\\")
        .replace(/\{/g, "\\{")
        .replace(/\}/g, "\\}")
        .replace(/\n/g, "\\line ");
    const formatRunsRtf = (runs: InlineRun[], forceBold = false) =>
      runs
        .map((r) => {
          let txt = escRtf(r.text);
          if (forceBold || r.bold) txt = `{\\b ${txt}}`;
          if (r.italic) txt = `{\\i ${txt}}`;
          if (r.underline) txt = `{\\ul ${txt}}`;
          return txt;
        })
        .join("");
    let orderedCounter = 0;
    const bodyParts: string[] = [];
    for (const block of blocks) {
      const alignCmd = block.type !== "table" && block.align === "center" ? "\\qc" : block.type !== "table" && block.align === "right" ? "\\qr" : "\\ql";
      if (block.type === "heading") {
        orderedCounter = 0;
        const fsSize = block.level === 1 ? 32 : block.level === 2 ? 26 : 23;
        bodyParts.push(`\\pard${alignCmd}\\sb120\\sa80\\fs${fsSize} ${formatRunsRtf(block.runs, true)}\\par`);
      } else if (block.type === "listItem") {
        const prefix = block.ordered ? `${++orderedCounter}. ` : "\\bullet  ";
        bodyParts.push(`\\pard${alignCmd}\\li360\\sa60\\fs21 ${prefix}${formatRunsRtf(block.runs)}\\par`);
      } else if (block.type === "table") {
        orderedCounter = 0;
        for (const row of block.rows) {
          bodyParts.push(`\\pard\\ql\\sa60\\fs20 ${row.map((c) => formatRunsRtf(c)).join("  |  ")}\\par`);
        }
      } else {
        orderedCounter = 0;
        bodyParts.push(`\\pard${alignCmd}\\sa80\\fs22 ${formatRunsRtf(block.runs)}\\par`);
      }
    }
    const rtfContent = `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\f0\\fs22\n${bodyParts.join("\n")}\n}`;
    return {
      buffer: Buffer.from(rtfContent, "latin1"),
      fileName: buildDownloadFilename(params.originalFileName, "rtf", "edited"),
      extension: "rtf",
      mimeType: "application/rtf",
      format: "rtf",
      ...(convertedFromFormat ? { convertedFromFormat } : {}),
      layoutMode: "plain_text",
      warnings: []
    };
  }

  if (targetFormat === "md") {
    const mdText = htmlToMarkdownText(params.editorHtml);
    const buffer = Buffer.from(mdText || htmlToPlainText(params.editorHtml), "utf-8");
    return {
      buffer,
      fileName: buildDownloadFilename(params.originalFileName, "md", "edited"),
      extension: "md",
      mimeType: "text/markdown; charset=utf-8",
      format: "md",
      ...(convertedFromFormat ? { convertedFromFormat } : {}),
      layoutMode: "plain_text",
      warnings: []
    };
  }

  const plainText = htmlToPlainText(params.editorHtml);
  const buffer = Buffer.from(plainText, "utf-8");
  return {
    buffer,
    fileName: buildDownloadFilename(params.originalFileName, "txt", "edited"),
    extension: "txt",
    mimeType: "text/plain; charset=utf-8",
    format: "txt",
    ...(convertedFromFormat ? { convertedFromFormat } : {}),
    layoutMode: "plain_text",
    warnings: []
  };
}
