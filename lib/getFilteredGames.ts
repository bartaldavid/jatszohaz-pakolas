import { google } from "googleapis";

export type GameRow = {
  game: string;
  stats: Record<string, number>;
};

const FIVE_MINUTES_MS = 5 * 60 * 1000;

type CacheEntry = {
  data: GameRow[];
  expiresAt: number;
};

let cache: CacheEntry | null = null;

const SHEET_RANGE = "A1:Z200";

function parseSheet(values: string[][]): GameRow[] {
  if (!values || values.length < 2) {
    return [];
  }

  const [header, ...rows] = values;
  const gmHeaders = header.slice(1); // Skip the "Game" column

  return rows
    .filter((row) => row[0])
    .map((row) => {
      const stats: Record<string, number> = {};
      gmHeaders.forEach((gm, index) => {
        const cellValue = row[index + 1] ?? "0";
        const numeric = Number(cellValue);
        stats[gm] = Number.isFinite(numeric) ? (numeric >= 1 ? 1 : 0) : 0;
      });

      return {
        game: row[0]!.trim(),
        stats,
      } satisfies GameRow;
    });
}

async function fetchSheetData(): Promise<GameRow[]> {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_KEY_JSON) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY_JSON is not set");
  }

  if (!process.env.SPREADSHEET_ID) {
    throw new Error("SPREADSHEET_ID is not set");
  }

  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY_JSON);

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });

  const sheets = google.sheets({ version: "v4", auth });

  const { data } = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.SPREADSHEET_ID,
    range: SHEET_RANGE,
  });

  const values = (data.values as string[][] | undefined) ?? [];
  return parseSheet(values);
}

export async function getFilteredGames(
  requestedGameMasters: string[],
  minKnown: number
): Promise<GameRow[]> {
  const now = Date.now();
  if (!cache || cache.expiresAt < now) {
    const freshData = await fetchSheetData();
    cache = {
      data: freshData,
      expiresAt: now + FIVE_MINUTES_MS,
    };
  }

  const gmSet = new Set(
    requestedGameMasters.map((gm) => gm.trim()).filter(Boolean)
  );
  if (gmSet.size === 0) {
    return cache?.data ?? [];
  }

  const filtered = (cache?.data ?? []).filter(({ stats }) => {
    const knownCount = Array.from(gmSet).reduce((count, gm) => {
      const value = stats[gm];
      return count + (value === 1 ? 1 : 0);
    }, 0);

    return knownCount >= minKnown;
  });

  return filtered;
}
