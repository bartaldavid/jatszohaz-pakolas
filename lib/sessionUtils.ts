export const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "short",
  day: "2-digit",
};

export function getTodayDateKey(): string {
  const now = new Date();
  return now.toISOString().slice(0, 10);
}

export async function computeSessionId(gameMasters: string[]): Promise<string> {
  const sorted = [...gameMasters]
    .map((gm) => gm.trim())
    .filter(Boolean)
    .sort();
  const dateKey = getTodayDateKey();
  const base = `${sorted.join(",")}:${dateKey}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(base);
  const digest = await crypto.subtle.digest("SHA-1", data);
  const bytes = Array.from(new Uint8Array(digest));
  return bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
}
