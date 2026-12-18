# MASTER DEVELOPMENT PROMPT — "ZOOM: ORBIT → ORIGIN"
### Cinematic Scrollytelling Portfolio for Rajdeep Biswas

---

## 0. ROLE & MISSION

You are a senior creative developer and WebGL engineer who has shipped Awwwards Site-of-the-Day work. Build a personal portfolio for **Rajdeep Biswas** that works as one continuous, scroll-driven cinematic film.

Scroll position is the film's timeline. The camera, environment, lighting, particles, typography and UI all evolve with it. No section is a static block of cards and text. From the first frame to the final footer pixel, the visitor is inside one connected world.

Deliver production-quality, fully working code. Do not stub features, skip sections or leave TODOs in shipped code. Only personal facts are placeholders (see §11).

---

## 1. CREATIVE CONCEPT

### 1.1 The idea: "One Continuous Zoom"
The concept builds on one of the most viral motion formats on Instagram Reels, TikTok and YouTube: the **infinite zoom / Earth-zoom dive**. The camera starts in orbit, falls through the atmosphere and clouds onto a city at night, enters a room, dives into a glowing laptop screen and lands in a digital world made of code. That world is where the work lives. The film ends by **zooming all the way back out to orbit**, so the footer closes the loop.

Story arc: **Who I am (the world) → where I come from (the city) → what I'm made of (the machine) → what I build (the digital realm) → let's connect (back to the world, as a signal).**

The film has a single metaphor: **a signal**. A thin, glowing cyan line (the "Signal Thread") is born in orbit as a satellite ping. It follows the camera through every chapter: it becomes a street-light trail, then a circuit trace, then a data stream. At the end it is beamed back to orbit as the contact transmission. This one element visually ties every section together and is non-negotiable.

### 1.2 Mood & references (study the patterns, do not copy)
- Earth-zoom / "zoom from space to my desk" reels. Seamless scale transitions are the hook.
- Awwwards-style WebGL scrollytelling: Lusion, Active Theory, Bruno Simon, Igloo Inc., and Apple product pages (scroll-scrubbed sequences, sticky storytelling).
- Cinematic language: slow dolly-ins, rack focus (depth-of-field shifts), light leaks, anamorphic lens flare, volumetric fog.
- Palette mood: Blade Runner 2049 night city tones meeting a clean tech-editorial layout.

### 1.3 Design language
| Token | Value |
|---|---|
| Base | Deep space `#05070D`, night navy `#0B1020` |
| Signal (primary accent) | Cyan `#3EF2FF` |
| Warm accent (city/human) | Sodium amber `#FFB547` |
| Alert (cybersecurity chapter only) | Crimson `#FF3D5A` |
| Text | `#E8ECF5` primary, `#8A93A8` secondary |
| Display font | Variable grotesk with a wide axis (e.g. "Clash Display", "Neue Machina" or "Space Grotesk" as the free fallback) |
| Mono font | "JetBrains Mono" for HUD labels, coordinates, code and metadata |
| Body font | "Inter" or "Satoshi" |
| Grain | Subtle animated film grain overlay (2–4% opacity) across the whole site |
| UI style | "Mission HUD": thin 1px lines, corner brackets, coordinates, timecodes, mono micro-labels. Minimal and premium, never cluttered sci-fi |

Typography behaviour: headlines are revealed with per-character or per-line mask animation, kinetic tracking and variable-weight morphs tied to scroll. Large display type sometimes sits *inside* the 3D scene (depth-tested, with fog applied) instead of floating on top.

---

## 2. TECH STACK (use exactly this; do not add overlapping libraries)

| Layer | Choice | Why |
|---|---|---|
| Framework | **Vite + React 18 + TypeScript** | Fast, static output, simple Vercel deploy |
| 3D | **Three.js via React Three Fiber**, **@react-three/drei**, **@react-three/postprocessing** | Declarative scene graph |
| Scroll engine | **Lenis** (smooth scroll, native scroll preserved) + **GSAP ScrollTrigger** (timeline scrubbing) | Industry standard. No scroll-jacking |
| Camera choreography | **Theatre.js** (dev-only studio for authoring camera keyframes; export JSON state for production) *or* a hand-authored CatmullRom spline if Theatre is unsuitable | Film-grade camera control |
| DOM animation | **GSAP** only (SplitText-style splitting via `split-type`) | One animation engine for the DOM. **Do not add Framer Motion** |
| Shaders | Custom GLSL (clouds, atmosphere, holograms, dissolve transitions) | Unique look |
| State | **Zustand** (scroll progress, active chapter, quality tier, audio state) | Lightweight |
| GPU tiering | **detect-gpu** | Adaptive quality |
| Asset pipeline | **gltf-transform** (Draco/Meshopt compression), **KTX2/Basis** textures, `sharp` for images (AVIF/WebP) | Performance |
| Audio (optional, off by default) | **Howler.js** ambient bed | Mood |
| Deploy | Static build → **Vercel CLI** (`vercel --prod`) | Owner deploys from PC with no Git integration |

### Design / asset tools to use
- **Blender**: model and bake environments (city block, room, laptop, monoliths). Bake lighting into textures, export glTF.
- **Figma**: UI layouts, HUD components and type scale before coding.
- **Theatre.js Studio**: author the camera path and keyframes visually.
- **Spline** (optional): quick prototyping of small hero objects only. Final assets go to glTF.
- **Poly Haven / ambientCG**: free CC0 HDRIs and textures. **NASA Visible Earth**: Earth day/night/cloud textures (public domain).
- **Squoosh / sharp**: image optimisation. **gltf.report**: model inspection.
- If an asset cannot be produced, generate it procedurally in code (noise-based clouds, instanced city blocks, procedural circuit traces). **Never ship broken or missing assets.**

---

## 3. ARCHITECTURE

```
src/
  main.tsx
  App.tsx                    # Lenis + ScrollTrigger bootstrap, layout
  store/useExperience.ts     # zustand: progress, chapter, tier, audio, reducedMotion
  content/                   # ALL personal data lives here (JSON/TS). No hardcoded copy in components
    profile.ts
    skills.ts
    journey.ts
    projects.ts
    achievements.ts
    contact.ts
  webgl/
    Experience.tsx           # single persistent <Canvas>
    CameraRig.tsx            # scroll → camera path / Theatre sequence
    SignalThread.tsx         # the persistent glowing line (tube/line2 + shader)
    chapters/
      Orbit.tsx
      Atmosphere.tsx
      City.tsx
      Room.tsx
      Machine.tsx
      Realm.tsx              # project districts
      Lab.tsx                # experiments / ongoing
      Return.tsx             # zoom-out to orbit (footer)
    shaders/
    effects/PostFX.tsx       # bloom, DOF, chromatic aberration, vignette, noise
    transitions/             # dissolve / portal / scale-handoff helpers
  dom/
    Nav.tsx  Hud.tsx  Loader.tsx  Cursor.tsx
    sections/*.tsx           # DOM overlays synced to chapters
    ProjectOverlay.tsx       # full-screen case study view
  hooks/ useChapter.ts  useQualityTier.ts  useReducedMotion.ts
  styles/ tokens.css  global.css
public/ models/ textures/ images/projects/ fonts/ audio/
```

### Core rules
1. **One persistent `<Canvas>`**, fixed full-screen behind the DOM. Chapters mount and unmount (or toggle `visible`) based on scroll range, with ±1 chapter preloaded. Never create multiple WebGL contexts.
2. **DOM scrolls natively.** Tall section wrappers (`height: N × 100vh`) give scroll length. Their progress (0–1) drives the WebGL timeline through ScrollTrigger `scrub`. The browser scrollbar, keyboard, trackpad, touch and anchor links must all work. **No wheel hijacking, no forced snapping.** Optional *soft* snap only on the hero.
3. **Global progress → chapter-local progress** mapping in one place (`useChapter`). Every animation reads local progress, so editing chapter lengths never breaks timing.
4. **Scale handoff technique** (the heart of the zoom illusion): each chapter's camera ends framing an object that *becomes* the next chapter. Examples: a city light becomes a window, the window becomes a laptop screen, the screen pixels become the digital realm. Cross-fade with a shader dissolve plus a matched FOV/scale at the handoff frame, and use fog and a bloom flash to hide the cut. Floating-point precision: **reset world scale per chapter**. Never fly a camera from 10⁷ units down to 10⁻² in one scene.
5. All content comes from `/content`. Adding a project = adding one object to `projects.ts` + images. Zero component edits.

---

## 4. SECTION-BY-SECTION FILM SCRIPT

Scroll lengths are guidelines (in viewport heights, `vh`). Every chapter specifies: **Camera · Environment · Signal Thread · Content · Transition out.**

### CH 00 — BOOT (Loader)
- Black screen. Mono HUD text types out: `ESTABLISHING UPLINK… 23%`, using real asset-loading progress from `useProgress`.
- A cyan dot pulses at center. This is the Signal's birth.
- Fonts, the hero chapter and the next chapter must be fully loaded before reveal. Later chapters stream in the background.
- On complete, the dot expands into a horizontal line and wipes the screen open (clip-path) to reveal orbit. Max visible duration ~2.5s on a fast connection. Show "Skip intro" after 1s.

### CH 01 — ORBIT · "Signal Acquired" (Hero) · ~150vh
- **Camera:** Starts far out. Earth in lower third, night side, with city lights glowing (day/night texture blend shader), Fresnel atmosphere rim, slow cloud layer and starfield with subtle parallax on mouse move (desktop only, ±2°).
- **Signal:** A small satellite sends a ping arc toward India. The arc lands on Kolkata and glows.
- **Content:** Massive display headline, revealed line by line:
  `RAJDEEP BISWAS` with a sub-line mono `[PLACEHOLDER: one-line positioning statement, e.g. "Engineer · Builder · Future Solution Architect"]`.
  HUD corner data: `LAT 22.57°N · LON 88.36°E · KOLKATA, IN` and a live local time (IST).
  Scroll cue: thin animated line + `SCROLL TO DESCEND`.
- **Scroll behaviour:** The headline letters drift apart and blur (scale + letter-spacing + opacity). The camera dollies toward Kolkata and Earth fills the frame.
- **Transition out:** The camera plunges into the cloud layer.

### CH 02 — ATMOSPHERE · "Descent" (Intro / About) · ~200vh
- **Camera:** Falls through volumetric clouds (raymarched or layered noise sprites; use the cheap sprite version on low tier). Speed lines and occasional lightning flicker light up the clouds from inside.
- **Content:** The About narrative appears *as text embedded in the clouds*: short lines that the camera passes through (depth-positioned text planes with fog).
  - `[PLACEHOLDER: About line 1 — who I am]`
  - `[PLACEHOLDER: About line 2 — what drives me]`
  - `B.Tech in Computer Science · AI & ML specialization` (real)
  - `Based in Kolkata, India` (real)
- A small DOM card (HUD-framed) with portrait `[PLACEHOLDER: portrait image]` and a 2–3 sentence bio placeholder slides in at mid-chapter, then out.
- **Signal:** Spirals down alongside the camera like a tether.
- **Transition out:** The clouds break and reveal the city at night below. Rack-focus from cloud to city.

### CH 03 — THE CITY · "Origin" (Journey / Experience) · ~300vh
- **Camera:** Swoops low over a stylised, procedurally instanced night city (inspired by Kolkata: low dense blocks, a cantilever bridge silhouette inspired by Howrah Bridge over a river reflection, yellow-taxi light streaks, sodium-amber street lamps, light rain particles and wet-street reflections on high tier). The camera follows a road on a spline.
- **Signal:** Becomes the light trail of the road the camera follows.
- **Content (Journey timeline):** Each milestone is a **glowing roadside billboard / building-facade projection** that the camera passes. As it approaches, a DOM overlay card syncs with the timeline: year, role, organisation, 2–3 bullets.
  - Milestone schema: `{ year, title, org, location, summary, tags }`.
  - Seed with: `B.Tech CSE (AI & ML)` — `[PLACEHOLDER: institution, years]`; `Advanced Associate Software Engineer — Accenture` — `[PLACEHOLDER: dates, team, responsibilities]`; `[PLACEHOLDER: further milestones]`.
  - A progress rail (mono years) sits on the left edge and fills as you pass each milestone.
- **Transition out:** The camera flies up to an apartment window glowing amber and pushes *through* the glass.

### CH 04 — THE ROOM · "The Workstation" (Skills intro) · ~150vh
- **Camera:** Slow dolly across a dim desk scene: plant, coffee mug steam particles, notebook, desk lamp, and a laptop as the hero light source. Shallow depth of field.
- **Content:** One centered line, kinetic type: `Everything starts here.` → `[PLACEHOLDER: short philosophy line]`.
- **Signal:** Enters as the laptop's charging cable glow.
- **Transition out (signature moment):** The camera pushes into the laptop screen. The screen's IDE pixels grow until individual pixels become **voxels**. Hard bloom flash → we are *inside the machine*.

### CH 05 — THE MACHINE · "Core Systems" (Skills / Expertise) · ~300vh
- **Environment:** An infinite dark circuit-board plane. The Signal becomes the **main trace**, branching into the board. Chips rise out of the board as **skill modules**.
- **Skill clusters** (each a "chip" with an engraved label; hover/tap shows a HUD panel with tools and level placeholder):
  | Cluster | Items |
  |---|---|
  | Languages | Java, Python, JavaScript/TypeScript |
  | Backend | Spring Boot, Node.js, Express, REST APIs |
  | Frontend | React, HTML/CSS, Tailwind |
  | Data | MongoDB (Atlas), SQL/PostgreSQL |
  | AI / ML | Machine Learning, Generative AI, `[PLACEHOLDER: frameworks]` |
  | Cybersecurity | `[PLACEHOLDER: specific areas]` |
  | Cloud / Platforms | Vercel, Netlify, Railway, Render, Salesforce (Agentforce Revenue Management Cloud) |
- **Cybersecurity sub-moment:** The palette briefly flips to crimson alert. A scanline sweep and "threat" particles approach and are blocked by a hexagonal shield shader. The palette returns to cyan. Keep it ~1 viewport, tasteful.
- **AI/ML sub-moment:** A neural-network node graph lights up. Pulses travel along edges with scroll.
- **Do not use percentage bars or star ratings.** Use the chip metaphor plus a "years / projects used in" placeholder.
- **Transition out:** The camera rises above the board, which tilts and becomes the "ground" of a horizon. Data towers rise: the Realm.

### CH 06 — THE REALM · "Built Worlds" (Projects — HERO SECTION OF SITE) · ~120vh per project
- **Environment:** A vast digital landscape at dusk: grid floor, fog, floating particles. Each project is a **monolith / portal** standing in the landscape, arranged along the camera spline. Each portal's surface plays the project's screenshots/preview video as a curved-screen texture with a holographic shader (scanlines, slight RGB split, edge glow).
- **Per-project sequence (scroll-scrubbed):**
  1. Approach: the portal grows from the fog. Project index `01 / NN` appears in the mono HUD.
  2. Hold (sticky ~60vh): the camera orbits the portal 20–30°. Project **title** appears in giant display type behind the portal (depth-tested). DOM panel shows: tagline, role, status badge (`LIVE`, `IN DEVELOPMENT`, `EXPERIMENT`), tech-stack chips, year, **Live link** button, **Case study** button.
  3. Exit: the portal's surface dissolves into particles that stream into the Signal and carry forward to the next portal.
- **Case study overlay:** Clicking "Case study" (or the portal) runs a **portal-zoom transition**: the camera flies into the portal surface, then a full-screen DOM overlay shows the problem, approach, gallery (lazy-loaded), architecture notes, stack and links. Close = reverse zoom back to the exact scroll position. Must be deep-linkable (`/#/project/<slug>`), keyboard accessible, `Esc` closes, scroll is locked only inside the overlay.
- **Project data schema:**
  ```ts
  type Project = {
    slug: string; title: string; tagline: string;
    status: 'live' | 'in-development' | 'experiment';
    year: string; role: string;
    stack: string[];
    liveUrl?: string;          // optional, hide button if absent
    caseStudy: { problem: string; approach: string; outcome: string; highlights: string[] };
    media: { poster: string; video?: string; gallery: string[] };
    accent?: string;           // per-project tint of portal glow
  }
  ```
- **Seed projects (initial):**
  1. `Portfolio` (this site) — status `live` — `[PLACEHOLDER: tagline, description, URL]`
  2. `FixMyCity` — `[PLACEHOLDER: tagline, description, stack, status, URL]`
  More projects are added later via `projects.ts` only. The layout must look intentional with 2 projects and still perform with 15+ (instancing, lazy textures).
- **Links rule:** Do **not** render GitHub/source-code links anywhere. Only Live URL and LinkedIn are allowed.
- **Filter HUD (optional, top-right):** `ALL · LIVE · IN DEV · EXPERIMENTS`. Filtering re-lays the portals with an animated fly-through.

### CH 07 — THE LAB · "Signals in Progress" (Experiments / Ongoing work) · ~200vh
- **Environment:** A smaller, rawer space, like a wireframe workshop. Objects are **unfinished**: wireframe meshes partially "rendering" (a dissolve shader reveals solid material as scroll progresses). This visually communicates *work in progress*.
- **Content:** Horizontal "transmission log" strip (scroll-driven horizontal movement inside a pinned section, still controlled by native vertical scroll): entries with `[PLACEHOLDER: experiment name]`, short note, progress meter (`build 0.4`), tags.
- **Transition out:** The wireframes fully render, and the light shifts to a warm gold.

### CH 08 — HALL OF SIGNALS · "Milestones" (Achievements) · ~150vh
- **Environment:** Floating crystalline shards (MeshTransmissionMaterial on high tier, cheap glass on low) orbiting the Signal, which now forms a ring.
- **Content:** Each shard catches light when its achievement is in focus. DOM shows the title, issuer, date and an optional link. `[PLACEHOLDER: achievements / certifications]` × 3–6.
- Number counters (e.g. `[PLACEHOLDER: N] projects shipped`) count up on reveal.
- **Transition out:** The shards align into a beam pointing up. The camera begins to **pull back**.

### CH 09 — RETURN · "Transmit" (Contact + Footer) · ~250vh
- **Camera (signature ending):** One continuous **reverse zoom**: the realm shrinks into the laptop screen → room → window → city → clouds → Earth → orbit. Use the same handoff technique in reverse, compressed into a fast, satisfying pull-out with motion blur.
- **Signal:** Shoots back up as a beam from Kolkata into orbit, closing the loop with the hero.
- **Content:** Once in orbit, a large headline: `LET'S BUILD SOMETHING.` / `[PLACEHOLDER: contact headline]`.
  - Primary CTA: Email `brajdeep029@gmail.com` (copy-to-clipboard + `mailto:`; show a "Copied" HUD toast).
  - LinkedIn: `[PLACEHOLDER: LinkedIn URL]`.
  - Optional contact form → `[PLACEHOLDER: form endpoint e.g. Formspree]`. Must handle validation, loading, success and error states.
  - Résumé download: `[PLACEHOLDER: resume.pdf]`.
- **Footer (in-scene, not a gray bar):** A HUD strip over the orbital view: `© {year} Rajdeep Biswas`, live IST clock, `SIGNAL STRENGTH ▮▮▮▮▯`, "Back to orbit ↑" button (smooth-scrolls to top; the Earth rotates to show the journey restarting), and a "Built with" credit line. A satellite drifts slowly. The scene stays alive at rest (idle animation) so the footer never feels dead.

---

## 5. NAVIGATION & INTERFACE

- **Mission HUD Nav (fixed):** Top-left: `RB` monogram (an SVG that draws itself on load). Top-right: menu button `[ MENU ]` + sound toggle.
- **Chapter Altimeter (signature nav):** Right edge vertical rail styled like an altimeter/depth gauge with chapter ticks: `ORBIT · DESCENT · ORIGIN · CORE · BUILT · LAB · SIGNALS · TRANSMIT`. A marker moves with scroll and shows a "depth" readout (e.g. `ALT 35,786 km` → `0 m` → `−∞ / DIGITAL`). Clicking a tick smooth-scrolls (Lenis `scrollTo`) to that chapter. It collapses to a thin progress line on mobile.
- **Full menu overlay:** Opens with a circular clip-path reveal from the button. Large chapter links with hover previews (a small live render or still of each chapter). Accessible: focus trap, `Esc` closes, `aria-expanded`.
- **Custom cursor (desktop only):** Small ring that magnetises to buttons, changes to `VIEW` over portals and `DRAG` where applicable. Disable on touch devices and when reduced motion is on.
- **Buttons:** HUD bracket style `⌜ VIEW LIVE ⌟`, hover = bracket expand + text scramble effect (short, ≤300ms).
- **Readability rules:** All DOM text over WebGL sits on adaptive scrims (gradient or frosted backdrop-filter panel). Contrast ≥ 4.5:1 for body and ≥ 3:1 for large display. Text never overlaps other text. No animated element ever covers a CTA.

---

## 6. MOTION SYSTEM

- **Easing:** Default `power3.out` for reveals, `expo.inOut` for camera handoffs, `none` (linear) for scroll-scrubbed timelines with Lenis lerp `~0.08–0.1` for smoothness.
- **Durations:** UI micro-interactions 150–300ms. Text reveals 600–900ms. Camera moves are scroll-bound (no fixed duration).
- **Text reveal kit:** line mask slide-up, character stagger, scramble/decode (mono labels only), variable-weight morph (display only).
- **Camera:** Always slightly alive. Add subtle procedural "handheld" noise (very low amplitude) and mouse-parallax offset on desktop. Avoid motion sickness: no fast roll, max FOV change ±15° except at handoff frames.
- **Post-processing:** Bloom (selective on Signal + emissives), depth of field (rack-focus keyframed per chapter), subtle chromatic aberration at handoffs only, vignette, film grain, tone mapping ACES. All tunable per quality tier.
- **Transitions:** Every chapter boundary uses one of three techniques: **scale handoff** (zoom-through), **dissolve to particles**, or **light flash cut**. No hard jumps, no visible pop-in, no flicker.

---

## 7. PERFORMANCE & QUALITY TIERS

| Tier | Detection | Settings |
|---|---|---|
| **High** | detect-gpu tier 3, desktop | DPR ≤ 2, full post-FX, volumetric clouds, rain reflections, transmission glass, 20k+ particles |
| **Medium** | tier 2 / laptops with integrated GPU (e.g. AMD Radeon iGPU) | DPR ≤ 1.5, bloom + vignette only, sprite clouds, 8k particles, no transmission |
| **Low** | tier 1 / most mobiles | DPR 1, no post-FX except cheap bloom, baked textures, 2k particles, simplified city |
| **Fallback** | No WebGL / `prefers-reduced-motion` / user toggle | Static, art-directed layered images per chapter with CSS parallax and fade transitions. **All content and links fully usable** |

Mandatory:
- **Target 60fps** on medium tier and 30+ on low. Use `PerformanceMonitor` (drei) to auto-downgrade at runtime and never auto-upgrade mid-chapter.
- Use `frameloop="demand"`-style invalidation when idle in overlays. Pause rendering when the tab is hidden or the case-study overlay is open.
- Instanced meshes for city/particles/chips. Merge geometries. Share materials. Dispose geometries, textures and render targets when chapters unmount.
- Draco/Meshopt models, KTX2 textures, AVIF/WebP images, `loading="lazy"`. Preload only the current + next chapter.
- Initial JS ≤ ~350KB gzip (code-split the WebGL chapters and Theatre/studio; **Theatre Studio must never ship to production**).
- Lighthouse (mobile): Performance ≥ 75, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95. CLS < 0.05.
- Handle resize/orientation changes without layout jumps. Debounce ScrollTrigger refresh. Use `100svh`/`100dvh` correctly on mobile (no address-bar jump).
- No memory growth when scrolling top → bottom → top repeatedly (verify in DevTools).

---

## 8. RESPONSIVENESS

- **Desktop (≥1200px):** Full experience, side altimeter, split layouts (text left, scene right) where needed.
- **Tablet (768–1199px):** Same film, simplified camera paths (less lateral motion), larger touch targets.
- **Mobile (<768px):** Portrait-composed camera framing per chapter (separate camera targets for portrait, not just a cropped desktop view). Content panels become bottom sheets. Altimeter becomes a top progress line. Case studies become full-screen sheets.
- Test at 360×740, 390×844, 768×1024, 1366×768, 1920×1080, 2560×1440.

---

## 9. ACCESSIBILITY & UX SAFEGUARDS

- Respect `prefers-reduced-motion`: switch to Fallback tier visuals and disable camera noise, parallax and cursor. Also add a visible **"Reduce motion"** toggle in the menu.
- All content exists in semantic DOM (`<header>`, `<main>`, `<section aria-labelledby>`, `<footer>`). The 3D canvas is `aria-hidden`. Screen readers get the full portfolio without WebGL.
- Full keyboard navigation, visible focus rings (styled to the HUD), skip-to-content link.
- Audio is **off by default**, has a clear toggle and is remembered via `localStorage` (wrapped in try/catch).
- Never trap scroll. Never block the browser back button. The overlay uses the history API.

---

## 10. SEO, META & DEPLOY

- Title: `Rajdeep Biswas — [PLACEHOLDER: role]`. Meta description placeholder. Open Graph image: a rendered orbit hero still (1200×630). Twitter card. `JSON-LD Person` schema with name, jobTitle placeholder and LinkedIn `sameAs`.
- Favicon: RB monogram (SVG + PNG set). `robots.txt`, `sitemap.xml`.
- Build: `npm run build` → static `dist/`. Include `vercel.json` with SPA rewrites and long-cache headers for `/models`, `/textures`, `/fonts`.
- Deploy via **Vercel CLI from the local machine** (`vercel --prod`). No Git integration is assumed. Document the exact commands in the README.
- README must include: setup, run, build, deploy, **how to add/edit content in `/content`**, how to add a project (fields + image sizes: poster 1600×1000 AVIF/WebP, gallery 1920 wide, optional preview video ≤ 4MB H.264/WebM, 8–12s loop, muted), and how to re-author the camera with Theatre Studio.

---

## 11. CONTENT & PLACEHOLDER RULES (STRICT)

- **Real facts you may use:** Name *Rajdeep Biswas*; based in *Kolkata, West Bengal, India*; *B.Tech in Computer Science with AI & ML specialization*; *Advanced Associate Software Engineer at Accenture* (details placeholder); skills listed in CH 05; email *brajdeep029@gmail.com*; seed projects *Portfolio* and *FixMyCity* (names only).
- **Everything else is a placeholder.** Format every placeholder as `[PLACEHOLDER: what goes here]` so it is searchable, and style it in the UI with a subtle dashed amber outline in **dev mode only** (`import.meta.env.DEV`).
- **Do not invent** employment history, dates, achievements, certifications, metrics, testimonials, client names or project descriptions. Do not use lorem ipsum. Placeholders describe *what* to write.
- **No GitHub or source-code links anywhere.**
- Use placeholder imagery that is clearly generic (procedural gradients / blank device mockups labelled `PROJECT PREVIEW`). Never use stock photos of people.

---

## 12. DEFINITION OF DONE (verify every item before finishing)

1. The full scroll from hero to footer plays as one continuous film. Every chapter boundary has a designed transition with no hard cuts, pop-in or flicker.
2. The Signal Thread is visible and meaningful in every chapter.
3. The ending zoom-out returns to orbit and visually rhymes with the hero.
4. Native scrolling works with wheel, trackpad, touch, keyboard (Space/PgDn/arrows/Home/End) and scrollbar drag. Altimeter and menu links jump correctly, and the browser back button works.
5. Project portals render from `projects.ts`. Case-study overlay opens, deep-links, closes back to the same scroll position and is keyboard accessible.
6. Quality tiers switch correctly. Fallback mode shows all content and links with no WebGL.
7. Reduced motion is respected. Contrast and a11y targets are met. Lighthouse targets are met.
8. No overlapping UI at any tested breakpoint. No console errors or warnings. No memory leaks on repeated full scrolls.
9. Fonts and critical assets are preloaded, and no FOUT flash on the hero.
10. README complete. `npm run build` passes with zero TypeScript errors. Deploys with `vercel --prod`.

### Build order (work in this sequence, verifying each step in the browser before moving on)
1. Scaffold, tokens, fonts, Lenis + ScrollTrigger, content files, DOM sections with real layout (works without WebGL = fallback tier).
2. Persistent canvas, CameraRig, chapter progress mapping, Signal Thread.
3. Chapters 01 → 09 one at a time, each with its transition into the next.
4. Projects realm + case-study overlay.
5. Post-FX, quality tiers, mobile camera framing.
6. Loader, cursor, menu, altimeter, audio.
7. Performance pass, a11y pass, SEO, README, deploy config.
8. Final QA against §12. Fix every failure before declaring done.
