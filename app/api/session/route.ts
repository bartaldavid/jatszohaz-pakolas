import { NextResponse } from "next/server";
import { supabaseAdminClient } from "@/lib/supabaseAdmin";
import { getTodayDateKey } from "@/lib/sessionUtils";

type SessionPayload = {
  sessionId: string;
  state: Record<string, boolean>;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("session_id");
  const gameMastersParam = searchParams.get("game_masters") ?? "";

  if (!sessionId) {
    return NextResponse.json(
      { error: "session_id is required" },
      { status: 400 }
    );
  }

  try {
    const supabase = supabaseAdminClient();
    const { data, error } = await supabase
      .from("sessions")
      .select("session_id, state, game_masters")
      .eq("session_id", sessionId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (data) {
      return NextResponse.json({ session: data });
    }

    const gameMasters = gameMastersParam
      .split(",")
      .map((gm) => gm.trim())
      .filter(Boolean);

    const dateKey = getTodayDateKey();
    const { data: inserted, error: insertError } = await supabase
      .from("sessions")
      .insert({
        session_id: sessionId,
        game_masters: gameMasters,
        state: {},
        date_key: dateKey,
      })
      .select()
      .single();

    if (insertError) {
      throw insertError;
    }

    return NextResponse.json({ session: inserted });
  } catch (error) {
    console.error("Failed to load session", error);
    return NextResponse.json(
      { error: "Failed to load session" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let payload: SessionPayload;
  try {
    payload = (await request.json()) as SessionPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!payload.sessionId) {
    return NextResponse.json(
      { error: "sessionId is required" },
      { status: 400 }
    );
  }

  try {
    const supabase = supabaseAdminClient();
    const { data, error } = await supabase
      .from("sessions")
      .update({ state: payload.state })
      .eq("session_id", payload.sessionId)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return NextResponse.json({ session: data });
  } catch (error) {
    console.error("Failed to update session", error);
    return NextResponse.json(
      { error: "Failed to update session" },
      { status: 500 }
    );
  }
}
