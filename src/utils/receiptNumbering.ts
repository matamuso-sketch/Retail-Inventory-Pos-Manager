export function getUserInitials(displayName: string): string {
  const cleaned = (displayName || '')
    .trim()
    .replace(/[^a-zA-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'MP';

  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0][0] || 'M';
    const last = parts[parts.length - 1][0] || 'P';
    return `${first}${last}`.toUpperCase();
  }

  const single = parts[0];
  if (single.length >= 2) {
    return single.slice(0, 2).toUpperCase();
  }
  return `${single[0]}P`.toUpperCase();
}

export function formatReceiptNumber(initials: string, seqNumber: number): string {
  const prefix = (initials || 'MP').toUpperCase().slice(0, 3);
  const num = Math.max(1, Math.floor(Number(seqNumber) || 1));
  return `${prefix}-${String(num).padStart(4, '0')}`;
}

export function resolveUniqueReceiptNumber(
  candidate: string,
  existingNumbers: Set<string>
): { receiptNumber: string; wasDeduplicated: boolean } {
  if (!existingNumbers.has(candidate)) {
    return { receiptNumber: candidate, wasDeduplicated: false };
  }
  let suffix = 1;
  while (existingNumbers.has(`${candidate}-R${suffix}`)) {
    suffix += 1;
  }
  return {
    receiptNumber: `${candidate}-R${suffix}`,
    wasDeduplicated: true,
  };
}
