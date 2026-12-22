/** Parse a single byte range. Unsupported multipart requests receive the full file. */
export function byteRange(header: string | undefined, length: number) {
  if (!header || !header.startsWith("bytes=") || header.includes(","))
    return undefined;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, length - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), length - 1) : length - 1;
  if (start > end || start >= length || length === 0) return null;
  return { start, end };
}
