# songillion.

**how deep is your rotation?**

Songillion is a guest-only music trivia game. Every rotation has 10 questions, 20 seconds per question, and a maximum score of 1,000.

| Mode | How it plays |
| --- | --- |
| Daily Rotation | One shared, locked set each UTC day. Players can resume an unfinished set and share a spoiler-free result. |
| Unlimited | A random set with optional difficulty, decade, genre, and answer-type filters. |
| Artist Specialist | Search MusicBrainz by artist name or alias and play with their verified recording and release metadata. |
| Genre Battle | Pick one or more genres and subgenres. A narrow selection may need another genre to reach ten questions. |

The game includes answer autocomplete, disambiguation, score reveals, reports, guest stats, streaks, game history, and a data deletion control. Aux Battle, public rankings, installable PWA features, and questions about samples, awards, and production credits are phase-two scope.

## Run locally

Use Node 22 or newer and pnpm.

```shell
pnpm install --frozen-lockfile
pnpm dev
```

Open [the local game](http://localhost:3000). An environment file is optional for local play. An unconfigured local server uses an in-memory store. Reloading the page resumes an active game while that server stays running. Completed game history also has a browser copy. Local reports are kept in server memory until restart.

## Architecture

- `src/app` contains Next.js App Router pages, original icons and social preview, and the server-side game API.
- `src/components` contains the accessible game interface, countdown, results, and guest settings.
- `src/server/questions.ts` generates questions from supplied catalog records, requires at least six distinct eligible answers, normalizes matches, and locks scores.
- `src/server/play.ts` enforces the 20-second deadline and advances rounds using a version-checked update. The client sees the prompt and prior results. The server keeps the eligible answer pools and score data.
- `src/server/musicbrainz.ts` implements live artist discovery and a bounded recording lookup. The provider uses MusicBrainz IDs, a named User-Agent, a request queue that spaces requests, timeout and throttling handling, and cached results. The app falls back to the starter catalog during provider failures.
- `src/server/store.ts` supports local memory and Supabase. Individual daily snapshots are insert-only. Each guest has one daily game per date.
- `src/data/catalog.json` contains a checked-in snapshot with 60 release groups, 842 recordings, and 914 positive ListenBrainz listener counts across tracks, artists, and releases. The starter data powers Daily, Unlimited, and Genre Battle.

The default genre mix is weighted toward hip-hop (35%) and R&B/soul (30%), followed by pop and alternative/indie (10% each), and rock, electronic, and international/other (5% each). Edit the weights in `src/lib/model.ts`. Individual sets depend on the verified pools, so the percentages apply to sampling over many games.

## Music and scoring

- The snapshot contains MusicBrainz titles, IDs, artist credits, official edition dates, and track lists. Genre and subgenre labels in the snapshot are curated. Date questions ask about a release edition represented in the pool. [MusicBrainz API](https://musicbrainz.org/doc/MusicBrainz_API) · [Rate limits](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting) · [Data license](https://musicbrainz.org/doc/About/Data_License)
- The catalog script batches public ListenBrainz listener counts by MusicBrainz ID. A missing or zero count does not become evidence of obscurity. [ListenBrainz API and rate limits](https://listenbrainz.readthedocs.io/en/latest/users/api/) · [Popularity endpoints](https://listenbrainz.readthedocs.io/en/latest/users/api/popularity.html)
- Measured answers are ranked by distinct listener count among eligible answers with measurements. Tied counts receive the midpoint of their ranks. A score between 1 and 100 follows from the rank, with lower listening counts scoring higher. When track or album data is insufficient, an artist familiarity estimate is constrained to the middle of the scale, and an answer without a usable signal earns 51. Passes, wrong answers, and timeouts earn zero.
- Each new hosted Daily set can blend listener ranks with recent Daily answer frequencies once a question has at least 30 observations and four distinct observed answers. Aggregation counts distinct guests within the past 90 days. Daily scores stay fixed after the day's snapshot is created.
- Autocomplete distinguishes artist and release. Typo suggestions must be selected before they can score. Selected IDs and typed answers both use the server's eligible answer pool.
- The starter catalog covers a sample of verified releases. Artist Specialist extends it through live search, with coverage depending on the available recording and release records. Use the report action for a legitimate answer missing from the pool.
- Last.fm was evaluated but requires an API account and has separate terms and discretionary limits. Wikidata can supplement future verified fact types. Cover Art Archive provides access to album metadata and art, with artwork rights determined separately. This version uses original vinyl visuals. [Last.fm API terms](https://www.last.fm/api/tos) · [Wikidata data access](https://www.wikidata.org/wiki/Wikidata:Data_access) · [Cover Art Archive API](https://musicbrainz.org/doc/Cover_Art_Archive/API)

Refresh the snapshot with `pnpm catalog`, then check the changes and rerun the tests. The script uses public metadata requests with delays and produces the checked-in fallback. Existing daily snapshots retain their locked questions.

## Supabase and Vercel

The no-database release runs automatically on Vercel while the server-role key is absent. It also runs locally with `SONGILLION_BROWSER_SAVE=1` at build and start. Scores, streaks, progress, and feedback notes stay in the browser. The server authenticates encrypted saves and uses its clock for scoring. A new deployment can expire an in-progress save unless a stable `SONGILLION_SESSION_SECRET` is configured. Historical results remain on the browser. Browser saves can be copied or reset by the player, so this mode is for casual play.

For durable hosted storage, configure Supabase as follows.

Apply `supabase/migrations/202612080001_songillion.sql` to a disposable or staging database first. In the existing Supabase project, apply only this migration using the SQL editor or your normal managed migration procedure. It creates four Songillion tables and server-only functions for rate limiting, scoring aggregates, and data deletion. Client roles have no privileges on the game tables. Server access uses the service role. The migration leaves existing project tables and users intact.

Configure these as Vercel server-side variables:

| Variable | Role |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase credential for Songillion’s tables. |
| `SONGILLION_SESSION_SECRET` | Stable random signing secret with at least 32 characters. Keep separate values in Preview and Production. |
| `MUSIC_USER_AGENT` | Optional provider User-Agent with a project contact URL or address. |
| `ENABLE_EXPERIMENTAL_COREPACK` | Set to `1` on Vercel to use the repository’s pinned pnpm version. |

The inherited `GEMINI_API_KEY`, `SUPABASE_PUBLISHABLE_KEY`, and Resend/feedback settings can stay in project settings. Songillion uses metadata generation, guest sessions, and database-backed reports. Review new reports in `songillion_reports`. Keep all real values in Vercel or an ignored local environment file.

Use the Next.js preset with `pnpm build`. After configuring a Preview environment, verify a full Daily game, a live Artist Specialist search, page reload during a round, and game-data deletion there before promoting the branch. Local builds and Postgres compatibility tests can run with zero hosted credentials. [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build)

## Verification

```shell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:browser
```

Unit and integration tests cover mode generation, metadata filters, duplicate titles, typo confirmation, deadline checks, scoring, history, and local Postgres grants and RLS. The browser tests use installed Chrome and verify mobile and desktop layouts, gameplay, timeout, route navigation, and guest data flows. The production build output is used by the browser suite.
