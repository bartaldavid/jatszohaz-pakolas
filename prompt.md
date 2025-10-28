🧠 Prompt for Copilot Agent

You are an expert full-stack engineer. I want you to build a minimal but functional web app that: 1. Fetches board game familiarity data from a private Google Sheet (≈100 × 20). 2. Filters this table based on query parameters in the URL — a list of “game masters” (e.g. ?game_masters=Pete,Adam,George,David) — returning only the board games that are known by at least a threshold number of those GMs (e.g. 4). 3. Displays the filtered list as a tickable checklist. 4. Allows real-time synchronization of checkmarks between users sharing the same link. 5. Clears or resets the real-time state each day (so sessions are daily-ephemeral). 6. Should be built fast (under 3 hours total build time) and easy to deploy (e.g. to Vercel).

Technical requirements
• Framework: Next.js 14 (App Router, TypeScript)
• Styling: Tailwind CSS
• Realtime + persistence: Supabase (Postgres + Realtime)
• Data source: Google Sheets API using a service account (the sheet is private)
• Hosting: Vercel for frontend + API routes; Supabase handles database and realtime.

Detailed behavior

1. Google Sheets fetch
   • The Google Sheet’s first row contains headers: Game, followed by GM names.
   • Each subsequent row: the board game name + binary values (1/0) for whether a GM knows it.
   • Use the Google Sheets API (service account auth).
   • Store the service account JSON key in an environment variable GOOGLE_SERVICE_ACCOUNT_KEY_JSON.
   • Store the spreadsheet ID in SPREADSHEET_ID.
   • Implement a Next.js route /api/fetchGames that:
   • Fetches the sheet data once (range A1:Z200 is fine).
   • Parses it into an array of { game: string, [gmName: string]: number }.
   • Caches the result in memory for ~5 minutes to avoid hitting API limits.
   • Accepts query params game_masters (comma-separated list) and min_known (integer, default = 1).
   • Returns only the games where the number of selected GMs with value = 1 ≥ min_known.

2. Realtime ticking
   • Each unique GM combination (sorted alphabetically) for a given day corresponds to one session.
   • Example session ID: sha1(sorted(GMs).join(",") + current_date).
   • Store this as session_id in a Supabase table sessions.
   • Supabase table schema:

create table sessions (
session_id text primary key,
game_masters text[],
state jsonb default '{}',
updated_at timestamptz default now(),
date_key date default current_date
);

    •	The state JSON maps game names to booleans:

{ "Catan": true, "Azul": false }
• The frontend subscribes to realtime updates on that row:
• When any user toggles a checkbox → update the state JSON column.
• All connected clients immediately see the update.

3. Daily reset
   • Include today’s date in the session_id (so tomorrow auto-creates a new one).
   • Optionally, add a cron or background job later to delete sessions older than 1 day.

4. Frontend page
   • Route: /
   • Reads game_masters and optional min_known from URL search params.
   • Calls /api/fetchGames to get filtered list.
   • Displays each game as a card with a checkbox (Tailwind styling).
   • Subscribes to Supabase realtime updates for session_id.
   • When a user ticks/unticks, update Supabase with new JSON state.
   • Multiple clients viewing the same link see synchronized checkboxes.

5. Deployment & configuration
   • Environment variables:
   • GOOGLE_SERVICE_ACCOUNT_KEY_JSON
   • SPREADSHEET_ID
   • NEXT_PUBLIC_SUPABASE_URL
   • NEXT_PUBLIC_SUPABASE_ANON_KEY
   • SUPABASE_SERVICE_ROLE_KEY (for server updates)
   • Deploy frontend to Vercel.
   • Use Supabase hosted instance for realtime.

6. Extras
   • Add a small header showing the selected GMs and date.
   • Add a “Copy shareable link” button.
   • Use React hooks (useEffect, useState) to manage game list and realtime subscription.
   • Use a simple optimistic-update strategy (update UI immediately, sync to Supabase).

Implementation instructions for you (the AI) 1. Scaffold a new Next.js 14 + Tailwind project. 2. Add Supabase client (@supabase/supabase-js) and Google API client (googleapis). 3. Create /api/fetchGames route implementing the server logic above. 4. Implement a single React page that handles filtering, fetching, displaying, and realtime tick state. 5. Ensure the sheet fetch is cached server-side, not in the browser. 6. Keep code modular and commented — this is a prototype but should be understandable.

Once complete, output:
• The folder structure
• Key code files (/app/page.tsx, /api/fetchGames/route.ts, /lib/supabaseClient.ts, /lib/getFilteredGames.ts)
• Instructions for .env.local setup and Vercel deployment.

You may use placeholder IDs and environment variable names where appropriate.

⸻

🧩 Optional Add-Ons (if Copilot asks for more)

You can append this section later to refine behavior:

Add caching to /api/fetchGames using a simple in-memory Map keyed by cacheKey = "sheet:"+timestamp5min".

Add a loading spinner and “No games found” message on the frontend.

Add a toast notification (“All synced!”) when realtime updates arrive.

⸻

🧰 Summary of Tools in Stack

Purpose Tool
Framework Next.js 14 (App Router)
Styling Tailwind CSS
Auth/DB Supabase (Realtime + Postgres)
External data Google Sheets API (service account)
Hosting Vercel
Language TypeScript
Approx. build time < 3 hours
