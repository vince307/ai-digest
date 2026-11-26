# AI Digest — personal weekly newsletter

Self-hosted weekly digest of new YouTube videos (and optionally blog posts) from a curated list of AI / dev-tooling creators. Fetches transcripts, summarises them with Claude (via Claude Agent SDK, authenticated with the Claude subscription — no API key), and delivers one Markdown file + one e-mail every week so I can decide what is worth watching.

Runs on my Hostinger VPS from cron. Built in TypeScript / Node.

---

## 1. Goals

- Never miss a relevant video from the creators I follow, without checking YouTube.
- For each new video: TL;DR in 3 sentences, what is new (tools, workflows, releases), who it is for, a "watch / skim / skip" verdict, and timestamps of the most useful parts.
- One weekly digest (Friday morning) as:
  - `digest/YYYY-WW.md` on disk (synced to Obsidian vault later, out of scope for v1)
  - an e-mail with the same content rendered as HTML
- Keep a searchable archive of everything summarised, so I can come back and ask "what did people say about X last month".
- Zero recurring cost beyond the VPS and the existing Claude subscription.

Non-goals for v1: UI, multi-user, real-time alerts, non-YouTube video sources.

## 2. Architecture

```
cron (weekly) ─► fetch feeds ─► diff against DB ─► fetch transcripts
                                                        │
                                                        ▼
                                               summarise (Agent SDK)
                                                        │
                                                        ▼
                                        write digest .md ─► send e-mail
```

Single Node process, `pnpm run digest`, idempotent: re-running it on the same week does not re-summarise or re-send.

### Modules (`src/`)

| Module            | Responsibility                                                                   |
|-------------------|----------------------------------------------------------------------------------|
| `sources.ts`      | Load `sources.yaml` (channels, blogs). Resolve YouTube channel handle → channel_id once and cache it. |
| `feeds.ts`        | Fetch RSS: `https://www.youtube.com/feeds/videos.xml?channel_id=<ID>` for YT, plain RSS/Atom for blogs. Parse with `rss-parser`. |
| `db.ts`           | SQLite (`better-sqlite3`). Tables: `items`, `summaries`, `digests`. |
| `transcript.ts`   | Get transcript for a video id. Primary: `youtube-transcript` npm (captions). Fallback: `yt-dlp --write-auto-sub --skip-download` and parse the VTT. Store raw text in `data/transcripts/<videoId>.txt`. |
| `summarise.ts`    | Call Claude Agent SDK with a fixed prompt → structured JSON (see §4). Retry once on malformed JSON. |
| `digest.ts`       | Group summaries by source, rank by verdict, render Markdown and HTML. |
| `mail.ts`         | Send via SMTP (`nodemailer`) — Hostinger mailbox or Gmail app password, from `.env`. |
| `cli.ts`          | Commands: `digest` (full run), `fetch` (feeds only), `summarise <videoId>`, `send <week>` (re-send), `add-source <url>`. |

### Data model (SQLite)

```sql
items(id TEXT PK, source_id TEXT, title TEXT, url TEXT, published_at TEXT,
      kind TEXT CHECK(kind IN ('video','post')), seen_at TEXT, transcript_status TEXT);
summaries(item_id TEXT PK, json TEXT, model TEXT, created_at TEXT);
digests(week TEXT PK, path TEXT, sent_at TEXT);
```

## 3. Sources (`sources.yaml`)

Start list — practical AI tooling for working engineers. Edit freely.

```yaml
youtube:
  - handle: "@IndyDevDan"
  - handle: "@mattpocockuk"
  - handle: "@anthropic-ai"
  - handle: "@ColeMedin"
  - handle: "@daveebbelaar"
  - handle: "@t3dotgg"
  - handle: "@Przeprogramowani"       # Polish, keep for reference
blogs:
  - url: "https://simonwillison.net/atom/everything/"
  - url: "https://www.latent.space/feed"
  - url: "https://newsletter.pragmaticengineer.com/feed"
filters:
  min_duration_sec: 180        # skip Shorts
  max_age_days: 10             # safety net if a run is missed
```

Handle → channel_id: fetch the channel page once and regex `"channelId":"UC..."`; cache in `data/channels.json`. Skip videos with no transcript after fallback; list them in the digest under "no transcript available" with just the link.

## 4. Summarisation (Claude Agent SDK)

- Use `@anthropic-ai/claude-agent-sdk`, same auth as coiled spring: the VPS is logged in with the subscription account (`claude login` once, token persisted). No `ANTHROPIC_API_KEY` in `.env`.
- Model: default to Sonnet for cost/speed; allow override per run (`--model opus`) for weeks with few videos.
- One SDK call per item. Input: title, channel, published date, URL, transcript (trim to ~60k chars, keep beginning + end if longer). No tools, no file access — plain text in, JSON out.
- Output schema (validate with `zod`):

```ts
{
  tldr: string;                 // ≤ 3 sentences, Polish
  whats_new: string[];          // concrete tools / features / workflows mentioned, max 6
  for_whom: string;             // one line
  verdict: "watch" | "skim" | "skip";
  verdict_reason: string;       // one line
  highlights: { t: string; note: string }[];  // "mm:ss" + what happens, max 5, only if transcript has timestamps
  tags: string[];               // e.g. claude-code, cursor, mcp, agents, rag, testing
}
```

- System prompt (keep in `prompts/summarise.md`, editable):
  - You summarise for a senior full-stack TypeScript/Node/React engineer who wants to stay current with AI tooling for daily work.
  - Be concrete: name the tool, the feature, the command. Skip hype and intros.
  - Verdict "watch" only if the whole video (or most of it) is worth watching because it shows a workflow or tool I could use this week; "skim" only if one clearly bounded, timestamped section gives something I can apply this week (or changes a tool decision) beyond the TL;DR; "skip" otherwise, and "skip" when torn between "skim" and "skip" (owner decision 2026-11-26; the prompt `src/core/prompts/summarise.md` is the source of truth).
  - Write `tldr`, `for_whom`, `verdict_reason`, `highlights.note` in Polish; keep tool names in English.
  - Return only JSON.

## 5. Digest format

`digest/2026-W45.md`:

```markdown
# AI Digest — tydzień 45 (3–9 listopada 2026)

12 nowych · 3 warto obejrzeć · 5 przejrzeć · 4 pomiń

## 🎯 Warto obejrzeć
### [Tytuł filmu](url) — IndyDevDan · 24 min · 2026-11-05
TL;DR …
**Nowe:** …
**Dla kogo:** …
**Fragmenty:** 03:12 — …, 14:40 — …

## 👀 Przejrzeć
…

## ⏭ Pomiń
- [Tytuł](url) — kanał · powód jednym zdaniem

## 📝 Blogi
…

## ⚠️ Bez transkryptu
- [Tytuł](url)
```

HTML e-mail: same content, rendered with `marked`, inline minimal CSS, subject `AI Digest W45 — 3 warto obejrzeć`.

## 6. Scheduling & ops

- cron on VPS: `0 6 * * 5  cd /opt/ai-digest && pnpm run digest >> logs/digest.log 2>&1` (Friday 06:00 Europe/Warsaw; set `TZ` in crontab).
- Also run `fetch` daily (`0 7 * * *`) so items are captured even if YouTube's RSS only shows the last 15 videos per channel.
- `.env`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_TO`, `MAIL_FROM`, `DIGEST_DIR`.
- Logging: `pino` to stdout; log per-item status so a failed transcript does not fail the run.
- Failure policy: any item failing is recorded with `transcript_status = 'failed'` and retried next run; the digest still goes out.
- `yt-dlp` installed on the VPS via pip; keep it updated monthly (YouTube breaks it).

## 7. Implementation order

1. `pnpm init`, TypeScript, `tsx`, eslint. Deps: `rss-parser`, `better-sqlite3`, `youtube-transcript`, `zod`, `yaml`, `nodemailer`, `marked`, `pino`, `@anthropic-ai/claude-agent-sdk`.
2. `sources.ts` + `feeds.ts` + `db.ts` → `pnpm run fetch` lists new items. Test with 2 channels.
3. `transcript.ts` with fallback → `pnpm run transcript <videoId>` prints text.
4. `summarise.ts` → `pnpm run summarise <videoId>` prints validated JSON. Iterate on the prompt here until the output is useful on 3–4 real videos.
5. `digest.ts` → Markdown on disk.
6. `mail.ts` → e-mail. Test with `send`.
7. Deploy to VPS: clone, `pnpm i`, `claude login`, `.env`, crontab. Run once manually.

## 8. Phase 2 — web app (single user, on the VPS)

Phase 1 stays the engine. Phase 2 wraps it in a small web app so I can manage it, browse the archive, go deeper on any item with Claude, and turn a good conversation into something shareable with one click.

### 8.1 Stack

- **Next.js (App Router) + TypeScript**, one repo with phase 1 (`src/core/` = engine, `src/app/` = web). Keeps a single SQLite DB and the same Agent SDK session.
- Server components for pages, route handlers for actions, **SSE** for streaming chat.
- UI: Tailwind + shadcn/ui, dark mode, minimal. No design system work in v2.
- Auth: single user. Password from `.env` (`APP_PASSWORD`, bcrypt hash), session cookie (`iron-session`). Everything behind auth. No signup.
- Process: `next start` under **pm2**, Nginx reverse proxy with TLS (certbot) on a subdomain of my Hostinger domain. Cron jobs call the same engine via `pnpm run digest` (not via HTTP).

### 8.2 Pages

| Route                | What it shows / does |
|----------------------|----------------------|
| `/`                  | Dashboard: next scheduled run, last run status, counts this week (new / watch / skim / skip), quick "Run fetch now" / "Build digest now" buttons (run in background, show log). |
| `/settings`          | Edit `sources.yaml` in a form (add/remove channel or blog, test a feed, show last fetch time per source). Filters (min duration, max age). Schedule (cron string, timezone). Model choice (sonnet/opus). Mail settings (SMTP fields, `MAIL_TO` list) with "send test e-mail". Prompt editor for `prompts/summarise.md` and `prompts/share.md` with "preview on item X". |
| `/digests`           | Every weekly digest: week, sent at, recipients, status. Actions: **view** (rendered), **resend**, **forward** (enter extra e-mail(s), optional note on top), download `.md`. |
| `/items`             | The asset list: every video/post ever fetched. Filters: source, verdict, tag, week, text search over title + summary + transcript. Row: thumbnail, title, source, duration, date, verdict badge, tags. |
| `/items/[id]`        | Item detail: summary (TL;DR, what's new, for whom, verdict, highlights with links to `?t=` timestamps), embedded YouTube player or post link, full transcript (collapsible), and the **chat panel** (8.3). |
| `/items/[id]/shares` | Shares produced from this item (8.4). |
| `/shares`            | All shares sent: subject, recipients, date, open, resend, forward. |

### 8.3 Chat on an item ("go deeper")

- Chat panel on `/items/[id]`. Threads persisted in SQLite (`threads`, `messages`), one item can have several threads.
- Backend: Claude Agent SDK, subscription auth (same as engine). Streaming to the browser over SSE.
- Context assembled per thread, in this order: `prompts/chat-system.md` (who I am, how I work, what "useful" means), the item summary JSON, the transcript (full if < 80k chars, else summary + relevant chunks via simple keyword retrieval), then the thread history.
- Tools available to the agent in chat (via SDK tools): `search_items(query)` to pull related items/summaries from my archive, `get_transcript(itemId)`, `web_fetch(url)` for links mentioned in the video. No file write, no shell.
- UX: markdown rendering, code blocks with copy, "Stop", "Regenerate", thread rename, pin a thread. Suggested starter prompts: "Jak to zastosować w moim stacku (Node/React, Heroku)?", "Porównaj z tym, co robimy teraz", "Jakie ryzyka / koszty?", "Zrób mi checklistę do wypróbowania w tym tygodniu".

### 8.4 One click: conversation → shareable summary → e-mail

- Button **"Podsumuj i wyślij"** on a thread.
- Step 1: agent call with `prompts/share.md`: turn this thread into a short write-up for engineers on my team — context (what the video/post is), key insight, how it applies to our work, concrete next step, link to the source + timestamps. Language: selectable (PL / EN) — default EN, since the team is international. Output as Markdown.
- Step 2: preview + edit in a textarea (markdown editor), subject line auto-suggested, recipients field (defaults from settings, free-form add, remembered recently used addresses).
- Step 3: send via the same `mail.ts`. Stored in `shares(id, item_id, thread_id, subject, markdown, html, recipients, sent_at)`. Forward/resend from `/shares`.
- Also "Copy as Markdown" and "Copy for Slack" (strip headings → bold) for pasting instead of mailing.

### 8.5 Data model additions

```sql
threads(id TEXT PK, item_id TEXT, title TEXT, pinned INTEGER, created_at TEXT, updated_at TEXT);
messages(id TEXT PK, thread_id TEXT, role TEXT, content TEXT, created_at TEXT);
shares(id TEXT PK, item_id TEXT, thread_id TEXT, subject TEXT, markdown TEXT, html TEXT,
       recipients TEXT, lang TEXT, sent_at TEXT);
mail_log(id TEXT PK, kind TEXT CHECK(kind IN ('digest','share','test')), ref_id TEXT,
         recipients TEXT, subject TEXT, status TEXT, error TEXT, sent_at TEXT);
settings(key TEXT PK, value TEXT);   -- mirrors sources.yaml / .env values editable in UI
runs(id TEXT PK, kind TEXT, started_at TEXT, finished_at TEXT, status TEXT, log TEXT);
```

Settings precedence: `settings` table overrides `sources.yaml` / `.env` defaults; engine reads through one `config.ts`.

### 8.6 Implementation order (phase 2)

1. Next.js scaffold inside the repo, auth, layout, `/` dashboard reading `runs` + `digests`.
2. `/items` list + `/items/[id]` detail (read-only) — this alone is already useful.
3. `/digests` with view / resend / forward; `mail_log`.
4. Chat: SSE route handler, Agent SDK with the three tools, thread persistence, UI.
5. Share flow: prompt, preview/edit, send, `/shares`.
6. `/settings` (sources, schedule, mail, prompts) + "run now" buttons.
7. Deploy: pm2, Nginx, TLS, backups of `data/` (nightly `sqlite3 .backup` + rsync).

### 8.7 Non-goals for phase 2

Multi-user, public pages, comments, mobile app, analytics. If the team later wants to subscribe, that becomes phase 3 (public `/shares/[id]` pages + opt-in list).

## 9. Later ideas

- Sync `digest/` to Obsidian vault (git or rsync).
- Per-source relevance weighting; auto-suggest new channels from tools mentioned often.
- Telegram push for "watch" items only.
- Podcast sources (RSS with audio → whisper transcription).
- Weekly "what did I share with the team" recap.
