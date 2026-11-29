# Irminsul Forge

**Genshin Impact 7.2 team builder, build guides, and a personal build tracker.**
Pick a character → the weapons worth using (including 4★ and free options), the teammates they
actually want, the artifact set for this patch, talent order, Energy Recharge targets, constellation
notes, and the full material list. Then set your level, your talent levels and what you already own,
and it tells you exactly what's missing and what the next ascension needs.

Everything runs in the browser: no backend, no build step, no account, no tracking, no CDN — all 123
portraits, the weapon icons and the 309 material icons live in this repo.

---

## What is on the site

| Page | What it does |
|---|---|
| `index.html` | Home: searchable grid of all 123 characters, 7.2 highlights, 8 preset teams |
| `builder.html` | The team builder + tracker — one self-contained file, also works offline from your desktop |
| `teams.html` | The 8 meta comps explained slot by slot |
| `mitya.html`, `furina.html`, … | One build page per character (123 of them): weapons, artifacts, talents, materials, ER, teams, FAQ |
| `sitemap.xml`, `robots.txt` | Ready for Google Search Console / Bing |

### The tracker (the part you'll use every day)

Open any character in the builder and scroll to **My progress**:

1. **Type your level** (1–90). The app knows which ascension phase that is and which one comes next.
2. **Type your three talent levels** (normal / skill / burst, 1–10).
3. **Type how many of each material you own.** Only the materials that are still relevant are listed;
   everything else is computed from the tables below.

It then shows, live:
- **Next ascension** — the exact items and how many you're short of, with a "ready ✓" badge when you have enough.
- **Remaining ascension** to 90 — every item still ahead, each with *need / have / missing*.
- **Remaining talents** — costs of the talent levels you haven't bought yet, per talent and Mora total.
- **Two progress bars** and a percentage for ascension and for talents.

Press **Tracker** in the header for the overview: every character you've entered, with level, talents,
both bars, total missing items and remaining Mora. Click a row to jump to that character.

Everything is stored in **localStorage** (`irminsul:tracker`) — no login, nothing uploaded, survives
reloads. Clearing your browser's site data clears it. "Mark everything as collected" and "Reset this
character" are one click each.

### Material data

Ascension totals are 1→90 (420,000 Mora, 168 local specialties, 46 boss drops, 18/30/36 enemy drops,
plus the gem line); talent totals are per talent 1→10 (3/21/38 books, 6 weekly drops, 1 Crown,
1,652,500 Mora). Costs are stored **per ascension step** (levels 20/40/50/60/70/80) and **per talent
level** (2…10), so the tracker can subtract exactly rather than estimate. Source: genshin-db.

Mitya and Valeriy are 7.2 units that are not in that database yet — their numbers come from
pre-release checklists and are labelled beta in the UI. The Traveler is element-dependent, so it shows
the rule instead of one fixed list.

---

## Put it online in 5 minutes (GitHub Pages, free)

No git, Node or terminal needed — the web uploader is enough.

**Step 1 — grab the name (optional, but worth it).**
The GitHub username `irminsul-forge` was free when this build was made. If it still is, register it:
**github.com/irminsul-forge** → the site lands on `https://irminsul-forge.github.io`, and every URL in
this build already points there. No username? You get
`https://YOUR-USERNAME.github.io/irminsul-forge` instead (fix with `set-url.py`, below).

**Step 2 — create the repo.**
GitHub → **+** → *New repository* → name it `irminsul-forge` → **Public** → *Create repository*.

**Step 3 — upload.**
On the empty repo page click **“uploading an existing file”**, then drag **everything inside this
folder** (all `.html` files, `img/`, `style.css`, `src/`, …) into the browser. Wait for the upload to
finish → **Commit changes**.
> `index.html` must sit at the **top level** of the repo, not inside a subfolder. That is the one
> mistake that breaks a first deploy.

**Step 4 — turn on Pages.**
Repo **Settings** → **Pages** → *Build and deployment* → Source: **Deploy from a branch** →
Branch: **main**, folder **/ (root)** → **Save**.

**Step 5 — open it.**
Wait 1–2 minutes → `https://irminsul-forge.github.io`.

### Live deployment & changing the domain

This repository is configured for **`https://joshuaramos-ux.github.io/Irminsul-Forge1.0`**. If you move to a custom domain or rename the repository, run:

```bash
python3 set-url.py https://YOUR-DOMAIN-OR-PAGES-URL
```

then commit and push the updated files so canonical links, Open Graph tags, JSON-LD, `robots.txt` and `sitemap.xml` match.

### Get found on Google

After the site loads, add it to **Google Search Console**, submit `sitemap.xml`, and request indexing
for `index.html`. The traffic comes from the 123 character pages — people search “mitya ascension
materials” and “furina build”, not “genshin team builder”. Post a page or two in the relevant subreddit
or Discord when a new character drops.

---

## Why this name

**Irminsul** is the world-tree that stores Teyvat's knowledge — where everything about the game is
recorded. **Forge** is where builds get made. Together: the tree that knows every character, and the
workshop where you assemble (and now track) them.

No collision with an existing Genshin tool, not tied to a patch number or a reaction name (so it
survives 7.3 and 8.0), and “Genshin” stays out of the brand and domain — the game name lives in page
titles where it earns search traffic. `irminsulforge.gg` was unregistered if you want a custom domain.

---

## Editing content

Character data lives in `src/data.js`; materials live in `src/mats.js` (generated).

```bash
cd src
python3 build.py            # rebuild the single-file builder
python3 build.py --site     # rebuild the builder + all 127 static pages
node server.js 8080         # local preview at http://localhost:8080

# materials only, when new characters or items ship:
python3 genmats.py          # rebuild per-step totals from the genshin-db snapshot
python3 fetchmats.py        # pull any missing icons from the wiki
python3 buildmats.py        # assemble src/mats.js from data + icons
```

`src/` is only needed when editing — the published pages are already generated, so the site keeps
working if you never touch it. `src/README.md` documents the internals.

**When patch 7.3 lands:** add the characters and banners to `src/data.js`, add their materials to
`genmats.py`, run `genmats.py` → `fetchmats.py` → `buildmats.py` → `build.py --site`, copy the
regenerated pages and `img/` back over the published files, bump the “last reviewed” date in
`src/template.html`, commit.

---

## Licence / fan-project notice

- **Code** (HTML/CSS/JS/Python): MIT — do what you like with it.
- **Game data, names, portrait, weapon and material art:** © COGNOSPHERE / HoYoverse. This is an
  unofficial fan project, not affiliated with or endorsed by them, and it follows their fan-content
  expectations: free to use, no paywall on the tool, no selling of assets. If you later add ads or
  donations, re-read the HoYoverse fan-content guidelines first — donations and affiliate links are
  usually safer than display ads over official art.
