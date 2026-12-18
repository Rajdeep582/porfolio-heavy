# Rajdeep Biswas — "Zoom: Orbit → Origin"

A cinematic, scroll-driven portfolio. Scroll position is the film's timeline: one continuous zoom from orbit → clouds → Kolkata at night → a desk → inside the laptop → a digital realm of projects → and back out to orbit for the contact.

Stack: Vite · React 18 · TypeScript · Three.js via React Three Fiber + drei + postprocessing · Lenis + GSAP ScrollTrigger · Zustand · detect-gpu · Howler.

---

## 1. Setup

Requires Node 18+ (Node 20/22 recommended).

```bash
npm install
```

The exact dependency set (already in `package.json`):

```bash
npm install react@18.3.1 react-dom@18.3.1 three@0.170.0 @react-three/fiber@8.18.0 @react-three/drei@9.122.0 @react-three/postprocessing@2.19.1 postprocessing@6.37.0 lenis@1.3.28 gsap split-type zustand@4 detect-gpu howler
npm install -D vite@5 @vitejs/plugin-react@4 typescript@5.6 @types/react@18 @types/react-dom@18 @types/three@0.170.0 @types/howler
```

## 2. Run / build / preview

```bash
npm run dev        # http://localhost:5173 (placeholders get a dashed amber outline)
npm run build      # tsc --noEmit + vite build → dist/
npm run preview    # serve dist/ at http://localhost:4173
```

Useful URL flags:

| Flag | Effect |
|---|---|
| `?tier=high` / `medium` / `low` | Force a quality tier (skips GPU detection) |
| `#/project/<slug>` | Deep-link straight into a case study |

Fallback mode (no WebGL) turns on automatically with `prefers-reduced-motion`, when WebGL is unavailable, or via **Menu → Reduce motion**.

## 3. Deploy (Vercel CLI, no Git)

```bash
npm install -g vercel
vercel login
vercel            # first time: link/create the project, accept detected settings (Vite, dist)
vercel --prod     # production deploy
```

`vercel.json` already sets the build command, output dir, SPA rewrites and long-cache headers for `/assets`, `/models`, `/textures`, `/fonts`.

**Set your domain** for canonical / Open Graph / sitemap URLs: create `.env.production` with

```
VITE_SITE_URL=https://your-domain.vercel.app
```

(or edit `FALLBACK_SITE_URL` in `vite.config.ts`). `robots.txt` and `sitemap.xml` are generated at build time.

## 4. Editing content — everything lives in `src/content/`

No component edits needed. Unknown facts are written as `[PLACEHOLDER: …]` — search the repo for `PLACEHOLDER` to find them all.

| File | What it holds |
|---|---|
| `profile.ts` | Name, positioning line, about lines (shown inside the clouds), bio, portrait path, workstation lines |
| `journey.ts` | Milestones: `{ year, title, org, location, summary, points?, tags }` → city billboards + timeline cards |
| `skills.ts` | Skill clusters → chips on the circuit board (`moment: 'ai' \| 'cyber'` triggers the special scenes) |
| `projects.ts` | Projects → portals in the Realm + case studies |
| `lab.ts` | **In Progress** — work under way: `{ name, kind (Project/Research/Certification/Learning), status, summary, progress 0–1, stack, started }` → cards + one 3D object per item that renders up to its progress |
| `achievements.ts` | Achievements → crystal shards; `counters` count up (use numbers) |
| `contact.ts` | Email, LinkedIn URL, form endpoint (e.g. Formspree), résumé path |

Also update the `<title>`, meta description and JSON-LD (`sameAs` → your LinkedIn URL) in `index.html`.

Links/buttons whose value is still a placeholder are hidden automatically (live URL, LinkedIn, résumé). The contact form shows a clear "not connected" error until `formEndpoint` is a real URL. **No GitHub / source-code links anywhere.**

Portrait: put the image in `public/images/` and set `profile.portrait = '/images/portrait.avif'`.

## 5. Adding a project

1. Add one object to `projects` in `src/content/projects.ts`:

```ts
{
  slug: 'my-app',                       // used in /#/project/my-app
  title: 'My App',
  tagline: 'One-line description',
  status: 'live',                       // 'live' | 'in-development' | 'experiment'
  year: '2026',
  role: 'Solo — design + build',
  stack: ['React', 'Node.js', 'MongoDB'],
  liveUrl: 'https://my-app.vercel.app', // optional; button hidden if absent
  caseStudy: { problem: '…', approach: '…', outcome: '…', highlights: ['…'], architecture: '…' },
  media: { poster: '/images/projects/my-app-poster.webp', gallery: ['/images/projects/my-app-1.webp'], video: '/images/projects/my-app.mp4' },
  accent: '#3EF2FF',                    // portal glow tint
}
```

2. Add images to `public/images/projects/`:

| Asset | Size / format |
|---|---|
| Poster (portal surface + case-study hero) | **1600×1000**, AVIF/WebP (SVG also works) |
| Gallery images | **1920 px wide**, AVIF/WebP |
| Preview video (optional) | **≤ 4 MB**, H.264 MP4 or WebM, **8–12 s loop, muted** |

The Realm scroll length grows by 160 vh per project automatically. Only the portals near the camera are mounted, so 15+ projects stay fast.

## 6. Camera authoring

Camera moves are hand-authored keyframes interpolated with Catmull-Rom splines (the §2 alternative to Theatre.js — no studio code ships to production):

- `src/webgl/camera/path.ts` — `CamKey { t, pos, tgt, fov, roll }`, `samplePath()`, `applyCamera()` (handheld noise, mouse parallax, portrait-aware FOV).
- Keyframes live at the top of each chapter in `src/webgl/chapters/*.tsx` (e.g. `ORBIT_KEYS`, `ROOM_KEYS`, Lab `KEYS`). `t` is chapter-local progress 0–1.

**Re-authoring workflow:** run `npm run dev`, scroll to the moment you want, press **Shift + C** — the console prints the current camera `{ pos, tgt }` ready to paste into a keyframe.

**Using Theatre.js Studio instead (optional):** `npm install -D @theatre/core @theatre/studio @theatre/r3f`, author the sequence in dev only (wrap the studio import in `if (import.meta.env.DEV)`), export the project state JSON, then sample it in the chapter's `useChapterFrame` in place of `samplePath()`. Never import `@theatre/studio` in production code.

## 7. Architecture

```
src/
  App.tsx                 Lenis + ScrollTrigger bootstrap, layout, deep links
  store/useExperience.ts  zustand: chapter, tier, reduced motion, audio, overlay…
  config/chapters.ts      chapter order, scroll lengths, transitions, altimeter
  config/timeline.ts      shared DOM ↔ WebGL timing (milestones, chips, portals)
  core/scroll.ts          global scroll → chapter-local progress (one place)
  content/                ALL personal data
  dom/                    Nav, Altimeter, Menu, Loader, Cursor, ProjectOverlay, sections/
  webgl/Experience.tsx    single persistent <Canvas>, chapter mounting (active ±1)
  webgl/chapters/         Home(Orbit), About(Atmosphere), Origin(City), Workspace(Room), Skills(Machine),
                          Projects(Realm), In Progress(Lab), Achievements(Hall), Contact(Return)
  webgl/parts/            Earth, Stars, CloudField, CityField, CityLights, DeskScene, Label3D
  webgl/SignalThread.tsx  the persistent cyan Signal line
  webgl/effects/PostFX    bloom, DOF (high), chromatic aberration, vignette, ACES
  webgl/transitions/      boundary veil + flash that hides every world-scale reset
```

Chapters stay mounted once visited and are pre-warmed (shaders compiled, textures uploaded) in idle time on high/medium tiers; hidden chapters run no per-frame work. Long menu jumps use a fast fade-cut.

Quality tiers: **high** (transmission glass, rain, blur-behind panels, most particles) · **medium** (bloom + vignette, Radeon-iGPU class laptops) · **low** (cheap bloom, fewer particles) · **fallback** (no WebGL, static art-directed layout). `PerformanceMonitor` downgrades at runtime, never upgrades.

All 3D assets are procedural (no external models). `public/textures/earth-data.webp` packs land mask (R), city lights (G) and terrain variation (B), generated from Natural Earth coastlines (public domain).

## Tests

| Command | What it checks |
|---|---|
| `npm test` | Unit tests (Vitest): timeline maths, chapter lengths, content sanity (no placeholder name/bio, valid accents, links are real or placeholders, no source-code links) |
| `npm run test:e2e` | UI tests (Playwright, desktop 1440×900, laptop 1280×720, Pixel 7): loader progress only moves forward and reaches 100, page loads with no errors, every chapter activates, Skills shows one big card per domain (only the current domain visible, nothing clipped, text ≥ 15px), no clipped text in In Progress / Achievements cards, achievement cards are large and side cards come forward on click, menu navigation, reduced-motion fallback |
| `npm run test:all` | Both |

First run: `npx playwright install chromium`. To use an installed Chrome instead: set `PW_CHROMIUM_PATH`.
