/**
 * Formats ISO timestamps or date strings into localized display strings safely without throwing on non-ISO labels.
 */
export function formatDisplayDate(value?: string | null, fallback = "Recent"): string {
  if (!value || !String(value).trim()) {
    return fallback;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }
  return parsed.toLocaleDateString();
}

export function formatDisplayDateTime(value?: string | null, fallback = "Recent"): string {
  if (!value || !String(value).trim()) {
    return fallback;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }
  return (
    parsed.toLocaleDateString() +
    " " +
    parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  );
}
