const HR_LINE_REGEX = /^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/;
const CODE_FENCE_REGEX = /^\s*```/;
const MARKDOWN_HINT_REGEX = /(^|\n)\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```|[-*_]{3,})|(\*\*|__|~~|`[^`]+`|\[[^\]]+\]\([^)]+\))/;

/**
 * Strips inline and single-line block Markdown syntax so a preview line reads cleanly.
 */
function stripMarkdownFromLine(line) {
  return line
    .replace(/^#{1,6}\s+/, '')
    .replace(/^(>\s*)+/, '')
    .replace(/^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts the first meaningful line of a Markdown description for compact card previews.
 */
export function getDescriptionPreview(markdownText) {
  if (!markdownText || typeof markdownText !== 'string') {
    return { firstLine: '', hasMore: false };
  }

  const normalized = markdownText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  let targetIdx = lines.findIndex((line) => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (HR_LINE_REGEX.test(trimmed)) return false;
    if (CODE_FENCE_REGEX.test(trimmed)) return false;
    return true;
  });

  if (targetIdx === -1) {
    targetIdx = lines.findIndex((line) => line.trim().length > 0);
  }

  if (targetIdx === -1) {
    return { firstLine: '', hasMore: false };
  }

  const firstLine = stripMarkdownFromLine(lines[targetIdx].trim());
  const hasRemainingNonEmptyLine = lines
    .slice(targetIdx + 1)
    .some((line) => line.trim().length > 0);

  const hasMore =
    hasRemainingNonEmptyLine ||
    firstLine.length > 100 ||
    MARKDOWN_HINT_REGEX.test(normalized);

  return { firstLine, hasMore };
}
