# Screenshots — `landing-gates` (row 1.5)

Judgement: `../reviews/visual-review.md`. Source for comparison: `designs/signal/screenshots/landing-desktop.jpg` (local-only, read-only, not referenced from code).

Capture 2026-11-24: Playwright (repo `@playwright/test` Chromium, headless; temporary script outside the repo, never committed) against two standalone builds served one at a time on the visual port 3101, logged out (`GET /` is the landing). `branch-*` = `feat/landing-gates` at `791d1e2` (after the fix), `main-*` = `main` (`b78b981`; built by putting main's `newsletter.tsx` and `landing.css` into the tree for one build and restoring them with `git show HEAD:<path>`; tree clean afterwards). Theme through `localStorage` `ai-digest-theme`; viewports 1280x900 and 400x860; no horizontal scroll in any shot. The landing is always dark by design, so `-light` equals `-dark`.

| Shot | Files | How |
|---|---|---|
| Newsletter section, branch and main, light and dark, 1280 and 400 | `newsletter-{branch,main}-{light,dark}-{1280,400}.png` (8) | element shot of `#newsletter` |
| Full landing, branch and main, dark, 1280 and 400 | `landing-full-{branch,main}-dark-{1280,400}.png` (4) | full-page shot; judge content, not layout (the header is drawn once) |

Pixel comparison (PIL `ImageChops.difference`): all pairs identical except the 400 px pair (newsletter and full page), where the paragraph text differs by one space (see review).
