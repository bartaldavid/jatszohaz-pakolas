"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { supabaseBrowserClient } from "@/lib/supabaseClient";
import {
  computeSessionId,
  DATE_OPTIONS,
  getTodayDateKey,
} from "@/lib/sessionUtils";

interface Game {
  game: string;
  stats: Record<string, number>;
}

interface SessionState {
  [game: string]: boolean;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", DATE_OPTIONS);

export default function HomePage() {
  const searchParams = useSearchParams();
  const gmParam = searchParams.get("game_masters") ?? "";
  const minKnownParam = searchParams.get("min_known") ?? "1";

  const gameMasters = useMemo(
    () =>
      gmParam
        .split(",")
        .map((gm: string) => gm.trim())
        .filter(Boolean),
    [gmParam]
  );
  const minKnown = useMemo(
    () => Math.max(1, Number(minKnownParam) || 1),
    [minKnownParam]
  );

  const [games, setGames] = useState<Game[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [checkedState, setCheckedState] = useState<SessionState>({});
  const [loadingGames, setLoadingGames] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const supabase = useMemo(() => {
    try {
      return supabaseBrowserClient();
    } catch (clientError) {
      console.error(clientError);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setError(
        (current: string | null) =>
          current ?? "Supabase client is not configured"
      );
    }
  }, [supabase]);

  useEffect(() => {
    const loadGames = async () => {
      if (gameMasters.length === 0) {
        setGames([]);
        setLoadingGames(false);
        return;
      }

      setLoadingGames(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          game_masters: gameMasters.join(","),
          min_known: String(minKnown),
        });

        const response = await fetch(`/api/fetchGames?${params.toString()}`);
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error ?? "Failed to load games");
        }

        const data = (await response.json()) as { games: Game[] };
        setGames(data.games);
      } catch (fetchError) {
        console.error(fetchError);
        setError(
          fetchError instanceof Error
            ? fetchError.message
            : "Failed to load games"
        );
      } finally {
        setLoadingGames(false);
      }
    };

    void loadGames();
  }, [gameMasters, minKnown]);

  useEffect(() => {
    if (gameMasters.length === 0) {
      setSessionId(null);
      return;
    }

    let aborted = false;

    const compute = async () => {
      const id = await computeSessionId(gameMasters);
      if (!aborted) {
        setSessionId(id);
      }
    };

    void compute();

    return () => {
      aborted = true;
    };
  }, [gameMasters]);

  useEffect(() => {
    if (!sessionId || gameMasters.length === 0) {
      return;
    }

    const loadSessionState = async () => {
      try {
        const params = new URLSearchParams({
          session_id: sessionId,
          game_masters: gameMasters.join(","),
        });

        const response = await fetch(`/api/session?${params.toString()}`);
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error ?? "Failed to load session");
        }

        const data = (await response.json()) as {
          session: { state: SessionState };
        };

        setCheckedState(data.session?.state ?? {});
      } catch (sessionError) {
        console.error(sessionError);
        setError(
          sessionError instanceof Error
            ? sessionError.message
            : "Failed to load session"
        );
      }
    };

    void loadSessionState();
  }, [sessionId, gameMasters]);

  useEffect(() => {
    if (!supabase || !sessionId) {
      return;
    }

    const channel = supabase
      .channel(`sessions-${sessionId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "sessions",
          filter: `session_id=eq.${sessionId}`,
        },
        (payload: RealtimePostgresChangesPayload<{ state?: SessionState }>) => {
          const newState =
            "state" in payload.new ? payload.new.state ?? {} : {};
          setCheckedState(newState);
          setIsSyncing(true);
          setTimeout(() => setIsSyncing(false), 1200);
        }
      )
      .subscribe((status: string) => {
        if (status === "TIMED_OUT" || status === "CHANNEL_ERROR") {
          setError("Realtime connection issue");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, sessionId]);

  const handleToggle = useCallback(
    async (gameName: string) => {
      if (!sessionId) {
        return;
      }

      setCheckedState((prev: SessionState) => {
        const next = { ...prev, [gameName]: !prev[gameName] };
        void fetch("/api/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, state: next }),
        }).catch((error) => {
          console.error(error);
          setError("Failed to sync with server");
        });
        return next;
      });
    },
    [sessionId]
  );

  const handleCopyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setIsSyncing(true);
      setTimeout(() => setIsSyncing(false), 800);
    } catch (copyError) {
      console.error(copyError);
      setError("Unable to copy link");
    }
  }, []);

  const today = useMemo(() => DATE_FORMATTER.format(new Date()), []);

  return (
    <main className="space-y-6">
      <header className="flex flex-col gap-3 rounded-lg border border-slate-700 bg-slate-800/70 p-4 shadow-lg">
        <div>
          <h1 className="text-xl font-semibold text-white">
            Board Game Familiarity
          </h1>
          <p className="text-sm text-slate-300">
            Daily synced checklist for the selected game masters.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-200">
          <span className="rounded-full bg-slate-700/70 px-3 py-1">
            Date: {today}
          </span>
          {gameMasters.length > 0 ? (
            <span className="rounded-full bg-emerald-700/60 px-3 py-1">
              GMs: {gameMasters.join(", ")}
            </span>
          ) : (
            <span className="rounded-full bg-red-700/60 px-3 py-1">
              Add ?game_masters=Name1,Name2
            </span>
          )}
          <span className="rounded-full bg-indigo-700/60 px-3 py-1">
            Min known: {minKnown}
          </span>
          <button
            type="button"
            onClick={handleCopyLink}
            className="ml-auto inline-flex items-center gap-1 rounded-md border border-slate-500 bg-slate-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-600"
          >
            Copy shareable link
          </button>
        </div>
        {isSyncing && <p className="text-xs text-emerald-300">All synced!</p>}
        {error && <p className="text-xs text-rose-400">{error}</p>}
      </header>

      {loadingGames ? (
        <div className="flex items-center justify-center rounded-lg border border-slate-700 bg-slate-800/60 p-8 text-slate-300">
          <svg
            className="mr-3 h-5 w-5 animate-spin text-emerald-400"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
          </svg>
          Loading games...
        </div>
      ) : games.length === 0 ? (
        <div className="rounded-lg border border-slate-700 bg-slate-800/60 p-6 text-center text-slate-300">
          No games found. Adjust your filters or verify the Google Sheet data.
        </div>
      ) : (
        <ul className="space-y-3">
          {games.map((item) => {
            const checked = checkedState[item.game] ?? false;
            return (
              <li
                key={item.game}
                className="rounded-lg border border-slate-700 bg-slate-800/60 p-4 shadow-sm"
              >
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 rounded border-slate-600 bg-slate-700 text-emerald-500 focus:ring-emerald-400"
                    checked={checked}
                    onChange={() => handleToggle(item.game)}
                  />
                  <span className="text-base font-medium text-white">
                    {item.game}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
