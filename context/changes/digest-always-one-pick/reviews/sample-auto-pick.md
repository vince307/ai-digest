# Sample all-„Pomiń” digest (row 1.5, for owner row 2.8)

Printed by the impl-review step on 2026-11-27 from a fixture (two skip videos, one partial skip post; no real data, no Claude call) through `renderDigest` (`src/core/digest/render.ts`) and `composeDigestMail` (`src/core/mail/compose.ts`) of branch `feat/digest-always-one-pick`. The titles, channel and texts are invented placeholders.

Mail subject: `AI Digest W49 — 0 warto obejrzeć, 1 wybór automatyczny`

Counts returned by the render: `{"watch":0,"skim":0,"skip":2,"noTranscript":0,"unreadable":0,"posts":1,"postWatch":0,"postSkim":0,"postSkip":1,"autoPick":1}`

Note for the owner: the summary line still counts the picked video in „pomiń” (stored verdicts, by plan), so it says „2 pomiń” while the „⏭ Pomiń” section lists one video and one post (posts are counted under „blogi”).

## Markdown (the digest file and the plain-text mail part)

````markdown
# AI Digest — tydzień 49 (30 listopada – 6 grudnia 2026)

2 nowych · 0 warto obejrzeć · 0 przejrzeć · 2 pomiń · blogi: 1 · wybór automatyczny: 1

## ⭐ Wybór automatyczny

W tym tygodniu żadna pozycja nie przeszła progu „przejrzeć”; tę wybrano automatycznie jako najlepszą z „Pomiń”.

### [Przykładowy tytuł vidA0000001](https://www.youtube.com/watch?v=vidA0000001)

Przykładowy kanał · 15 min · 2026-11-24

**TL;DR** Przegląd nowości w narzędziu, głównie znane rzeczy.

**Nowe:**

- Nowy tryb planowania w CLI.
- Hooki na zakończenie tury.
- Lepszy podgląd diffu.

**Dla kogo:** Dla devów pracujących z agentami.

**Fragmenty:**

- 03:10 — Demo trybu planowania
- 12:40 — Hooki w praktyce

## ⏭ Pomiń

- [Przykładowy tytuł vidB0000002](https://www.youtube.com/watch?v=vidB0000002) — Przykładowy kanał · Powtórka znanych rzeczy.
- [Wpis o promptach](https://blog.example/p/3) — blog.example · Nic, czego nie było w poprzednich wpisach. · tylko fragment wpisu
````

## HTML mail part (body only)

````html
<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;padding:0;background:#ffffff}</style></head><body>
<div style="max-width:640px;margin:0 auto;padding:16px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">
<h1 style="font-size:22px;line-height:1.3;margin:0 0 6px">AI Digest — tydzień 49 (30 listopada – 6 grudnia 2026)</h1>
<p style="margin:0 0 10px">2 nowych · 0 warto obejrzeć · 0 przejrzeć · 2 pomiń · blogi: 1 · wybór automatyczny: 1</p>
<h2 style="font-size:18px;line-height:1.3;margin:32px 0 12px;padding-top:12px;border-top:2px solid #e3e3e3">⭐ Wybór automatyczny</h2>
<p style="margin:0 0 10px">W tym tygodniu żadna pozycja nie przeszła progu „przejrzeć”; tę wybrano automatycznie jako najlepszą z „Pomiń”.</p>
<h3 style="font-size:16px;line-height:1.35;margin:0 0 2px"><a href="https://www.youtube.com/watch?v=vidA0000001" style="color:#0b57d0;text-decoration:none">Przykładowy tytuł vidA0000001</a></h3>
<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">Przykładowy kanał · 15 min · 2026-11-24</p>
<p style="margin:0 0 10px"><strong>TL;DR</strong> Przegląd nowości w narzędziu, głównie znane rzeczy.</p>
<p style="margin:0 0 10px"><strong>Nowe:</strong></p>
<ul style="margin:0 0 10px;padding-left:20px">
<li style="margin:0 0 4px">Nowy tryb planowania w CLI.</li>
<li style="margin:0 0 4px">Hooki na zakończenie tury.</li>
<li style="margin:0 0 4px">Lepszy podgląd diffu.</li>
</ul>
<p style="margin:0 0 10px"><strong>Dla kogo:</strong> Dla devów pracujących z agentami.</p>
<p style="margin:0 0 10px"><strong>Fragmenty:</strong></p>
<ul style="margin:0 0 10px;padding-left:20px">
<li style="margin:0 0 4px">03:10 — Demo trybu planowania</li>
<li style="margin:0 0 4px">12:40 — Hooki w praktyce</li>
</ul>
<h2 style="font-size:18px;line-height:1.3;margin:32px 0 12px;padding-top:12px;border-top:2px solid #e3e3e3">⏭ Pomiń</h2>
<ul style="margin:0 0 10px;padding-left:20px">
<li style="margin:0 0 4px"><a href="https://www.youtube.com/watch?v=vidB0000002" style="color:#0b57d0;text-decoration:none">Przykładowy tytuł vidB0000002</a> — Przykładowy kanał · Powtórka znanych rzeczy.</li>
<li style="margin:0 0 4px"><a href="https://blog.example/p/3" style="color:#0b57d0;text-decoration:none">Wpis o promptach</a> — blog.example · Nic, czego nie było w poprzednich wpisach. · tylko fragment wpisu</li>
</ul>
</div>
</body></html>

````
