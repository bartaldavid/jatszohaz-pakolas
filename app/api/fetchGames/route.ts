import { NextResponse } from "next/server";
import { getFilteredGames } from "@/lib/getFilteredGames";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const gameMastersParam = searchParams.get("game_masters") ?? "";
  const minKnownParam = searchParams.get("min_known");

  const gameMasters = gameMastersParam
    .split(",")
    .map((gm) => gm.trim())
    .filter(Boolean);

  const minKnown = Math.max(1, Number(minKnownParam ?? "1") || 1);

  try {
    const games = await getFilteredGames(gameMasters, minKnown);
    return NextResponse.json({ games });
  } catch (error) {
    console.error("Failed to fetch games", error);
    return NextResponse.json(
      { error: "Failed to fetch games" },
      { status: 500 }
    );
  }
}
