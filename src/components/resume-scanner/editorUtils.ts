export interface SuggestionStateEntry {
  status: "pending" | "accepted" | "rejected";
  customSuggested?: string;
  targetSection?: string;
  updatedAt: string;
}

export interface UnifiedSuggestionItem {
  id: string;
  source: "roadmap" | "grammar";
  title: string;
  explanation: string;
  priority?: string;
  atsGain?: string;
  current: string;
  suggested: string;
}

export interface DiffSegment {
  type: "unchanged" | "added" | "removed";
  text: string;
}

function escapeHtmlClient(input: string): string {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeMatchText(text: string): string {
  return String(text || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function htmlToPlainTextClient(html: string): string {
  return String(html || "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h[1-6]|li|tr|div|blockquote)>/gi, "\n")
    .replace(/<(td|th)[^>]*>/gi, " | ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function plainTextToEditorHtmlClient(rawText: string): string {
  const lines = String(rawText || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const chunks: string[] = [];
  let listMode: "ul" | "ol" | null = null;

  const closeList = () => {
    if (listMode) {
      chunks.push(`</${listMode}>`);
      listMode = null;
    }
  };

  lines.forEach((line, idx) => {
    const t = line.trim();
    if (!t) {
      closeList();
      return;
    }
    const bullet = t.match(/^(?:[-*•▪◦●‣]|\u2022)\s+(.+)$/);
    if (bullet) {
      if (listMode !== "ul") {
        closeList();
        chunks.push("<ul>");
        listMode = "ul";
      }
      chunks.push(`<li><p>${escapeHtmlClient(bullet[1])}</p></li>`);
      return;
    }
    const ordered = t.match(/^\d{1,2}[.)]\s+(.+)$/);
    if (ordered) {
      if (listMode !== "ol") {
        closeList();
        chunks.push("<ol>");
        listMode = "ol";
      }
      chunks.push(`<li><p>${escapeHtmlClient(ordered[1])}</p></li>`);
      return;
    }
    closeList();
    if (idx === 0 && t.length <= 60 && !/@/.test(t)) {
      chunks.push(`<h1>${escapeHtmlClient(t)}</h1>`);
    } else if (
      /^(summary|professional summary|experience|work experience|work history|employment history|skills|technical skills|core competencies|projects|education|academic background|certifications|achievements)$/i.test(
        t.replace(/[:|]+$/, "")
      )
    ) {
      chunks.push(`<h2>${escapeHtmlClient(t.replace(/[:|]+$/, ""))}</h2>`);
    } else {
      chunks.push(`<p>${escapeHtmlClient(t)}</p>`);
    }
  });
  closeList();
  return chunks.join("") || "<p></p>";
}

/**
 * Checks whether a target phrase still exists cleanly inside the current HTML document.
 * Prevents blindly modifying an unrelated paragraph when document edits have shifted text.
 */
export function locateSuggestionInHtml(
  html: string,
  targetText: string
): { found: boolean; matchType?: "exact" | "tag_spanning" | "normalized_block" } {
  const cleanTarget = String(targetText || "").trim();
  if (!cleanTarget) return { found: false };

  if (html.includes(cleanTarget)) {
    return { found: true, matchType: "exact" };
  }

  // Match across inline formatting tags (<strong>, <em>, <u>, <span>, <a>) inside a block
  const tokenPattern = cleanTarget
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => escapeRegExp(escapeHtmlClient(w)))
    .join("(?:\\s|<[^>]+>)+");
  if (tokenPattern) {
    const tagSpanningRe = new RegExp(tokenPattern, "i");
    if (tagSpanningRe.test(html)) {
      return { found: true, matchType: "tag_spanning" };
    }
  }

  // Fallback check against block-level plain text normalization
  const normTarget = normalizeMatchText(cleanTarget);
  const blockRe = /<(h[1-4]|p|li|td|th)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(html)) !== null) {
    if (normalizeMatchText(m[2]).includes(normTarget)) {
      return { found: true, matchType: "normalized_block" };
    }
  }

  return { found: false };
}

/**
 * Replaces a revalidated original phrase inside HTML with the suggested replacement.
 * Returns { applied: false } if the phrase can no longer be safely located in the document.
 */
export function applySuggestionToEditorHtml(
  html: string,
  params: { before: string; after: string }
): { applied: boolean; nextHtml: string; reason?: string } {
  const before = String(params.before || "").trim();
  const after = String(params.after || "").trim();
  if (!after) {
    return { applied: false, nextHtml: html, reason: "Proposed replacement text is empty." };
  }
  if (!before) {
    return {
      applied: false,
      nextHtml: html,
      reason: "Suggestion does not reference an exact original line; apply manually inside Document Editor."
    };
  }

  // 1. Direct exact text replacement (function replacer prevents $&, $1..$99 pattern corruption)
  if (html.includes(before)) {
    return {
      applied: true,
      nextHtml: html.replace(before, () => escapeHtmlClient(after))
    };
  }

  // 2. HTML-escaped exact replacement
  const escapedBefore = escapeHtmlClient(before);
  if (html.includes(escapedBefore)) {
    return {
      applied: true,
      nextHtml: html.replace(escapedBefore, () => escapeHtmlClient(after))
    };
  }

  // 3. Inline-tag-spanning replacement within a single block (<p>/<li>/<td>/<h*>)
  const words = before.split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    const tokenPattern = words.map((w) => escapeRegExp(escapeHtmlClient(w))).join("(?:\\s|<[^>]+>)+");
    const spanRe = new RegExp(tokenPattern, "i");
    if (spanRe.test(html)) {
      return {
        applied: true,
        nextHtml: html.replace(spanRe, () => escapeHtmlClient(after))
      };
    }
  }

  // 4. Normalized block-level replacement (preserves opening/closing block tag)
  const normBefore = normalizeMatchText(before);
  const blockRe = /(<(h[1-4]|p|li|td|th)([^>]*)>)([\s\S]*?)(<\/\2>)/gi;
  let foundOffset = -1;
  let matchObj: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(html)) !== null) {
    if (normalizeMatchText(m[4]).includes(normBefore)) {
      foundOffset = m.index;
      matchObj = m;
      break;
    }
  }

  if (matchObj && foundOffset !== -1) {
    const openTag = matchObj[1];
    const closeTag = matchObj[5];
    const replacementBlock = `${openTag}${escapeHtmlClient(after)}${closeTag}`;
    return {
      applied: true,
      nextHtml:
        html.slice(0, foundOffset) +
        replacementBlock +
        html.slice(foundOffset + matchObj[0].length)
    };
  }

  return {
    applied: false,
    nextHtml: html,
    reason:
      "Target phrase could not be located in the current document (already modified or removed). Apply manually in the Document Editor."
  };
}

/**
 * Reverts a previously applied suggestion by revalidating that `appliedText` is present.
 */
export function revertSuggestionInEditorHtml(
  html: string,
  params: { before: string; appliedText: string }
): { reverted: boolean; nextHtml: string; reason?: string } {
  const res = applySuggestionToEditorHtml(html, {
    before: params.appliedText,
    after: params.before
  });
  return {
    reverted: res.applied,
    nextHtml: res.nextHtml,
    reason: res.applied
      ? undefined
      : "Previously applied suggestion text was further edited manually; restore an earlier revision to revert."
  };
}

/**
 * Computes an accurate line-level LCS diff between original extracted text
 * and current saved editor text.
 */
export function computeLineDiff(originalText: string, updatedText: string): DiffSegment[] {
  const origLines = String(originalText || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l, i, arr) => l.length > 0 || (i > 0 && arr[i - 1].length > 0));
  const nextLines = String(updatedText || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l, i, arr) => l.length > 0 || (i > 0 && arr[i - 1].length > 0));

  const m = origLines.length;
  const n = nextLines.length;

  // Guard extreme line counts safely
  if (m * n > 250000) {
    return [
      ...origLines.map((text) => ({ type: "removed" as const, text })),
      ...nextLines.map((text) => ({ type: "added" as const, text }))
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (origLines[i] === nextLines[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const out: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (origLines[i] === nextLines[j]) {
      out.push({ type: "unchanged", text: origLines[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "removed", text: origLines[i] });
      i++;
    } else {
      out.push({ type: "added", text: nextLines[j] });
      j++;
    }
  }
  while (i < m) {
    out.push({ type: "removed", text: origLines[i++] });
  }
  while (j < n) {
    out.push({ type: "added", text: nextLines[j++] });
  }
  return out;
}
