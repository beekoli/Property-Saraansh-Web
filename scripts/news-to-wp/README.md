# News → WordPress (Property Saraansh)

Turns a batch of written news stories into posts in the WordPress **News**
category (plus the city column: Noida News / Pune News / Real Estate News), with
tags, Rank Math SEO meta and a cover image. Posts appear on the site within ~60 s.

The full step-by-step workflow (writing, SEO fields, cover images, checks) is the
`/news` skill: `.claude/skills/news/SKILL.md` in the workspace root.

## One-time setup (done on the Mac, 2026-11-28)
1. `.env` in this folder holds `WP_URL`, `WP_USERNAME`, `WP_APP_PASSWORD`
   (git-ignored, never printed or committed).
2. `npm ci` in this folder.

## Each batch
1. Save the stories as a new file `batches/YYYY-MM-DD-HHMM.md` (a ```json array —
   see `today.example.md` for the fields). Don't overwrite `today.md`.
2. From this folder:
   ```
   node create-news-drafts.js batches/<file>.md --publish   # live (default choice)
   node create-news-drafts.js batches/<file>.md             # drafts only
   node create-news-drafts.js batches/<file>.md --dry-run   # covers only, posts nothing
   ```
3. Check the posts on www.propertysaraansh.com (see the skill's verify steps).

## Notes
- Duplicates: every existing News post (all pages, any status) is checked by title;
  a match is updated in place instead of creating a second post.
- Cover: `image_file` on an item (e.g. `images/<slug>.png`, a Nano Banana Pro image)
  is used if present; otherwise a branded gold/teal cover is generated.
- The `run-*.bat` files are from the old Windows PC and don't run on the Mac.
