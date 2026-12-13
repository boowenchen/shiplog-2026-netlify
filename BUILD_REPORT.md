# ShipLog 2026 build report

Verified on December 13, 2026, on Windows with Node.js 24.22.1, npm 11.19.1, Playwright 1.66.0 and Chrome 158.0.8127.109.

**Result.** The production frontend built successfully. All 23 unit and API tests passed. The desktop and mobile browser runs each generated a new edition from live GitHub data, copied its permalink, persisted applause and downloaded a 1200 × 630 PNG. Both runs recorded zero console errors and zero uncaught page errors.

## Build and test evidence

| Command | Observed result |
| --- | --- |
| `npm.cmd install` | Exit 0. Installed 48 packages. npm reported 0 known vulnerabilities at install time. |
| `npm.cmd run build` | Exit 0. TypeScript passed. Vite 7.3.8 transformed 42 modules and built the client in 1.57 s. |
| `npm.cmd test` | Exit 0. 23 passed, 0 failed, 0 skipped, 0 cancelled. Duration 4.30 s. |
| `npm.cmd run test:e2e` | Exit 0. Two viewport runs passed using the built site and the actual Netlify Function entry points. |

```text
dist/index.html                   0.73 kB   gzip  0.43 kB
dist/assets/index-dq7Pefeb.css    22.28 kB   gzip  6.24 kB
dist/assets/index-YokRbHdg.js    256.91 kB   gzip 81.21 kB
```

The build also includes the three local illustration plates and the self-hosted fonts with their licenses. The Netlify CLI's production function packager, `@netlify/zip-it-and-ship-it` 16.8.0, produced two Functions API v2 bundles. Each bundled handler loaded in Node. The packaged reviews handler opened its included SQL migration and sent its bootstrap queries through a simulated Neon HTTP endpoint. The local embedded engine and its WASM files were absent from both deployment bundles.

## Netlify primitives

| Core feature | Implementation and evidence |
| --- | --- |
| Personalized storytelling | `netlify/functions/generate-review.mts` fetches the public GitHub profile, repository pages and authored commit search results on the server. It instantiates `new OpenAI()` and requests `gpt-4o-mini` with a strict JSON schema and the optional Ship, Read and Learned notes. Generated chapters must cite a known project when project evidence exists. A real OpenAI SDK call against a simulated HTTP response verified the model, configured destination, evidence and schema. |
| Permanent editions and community gallery | Both Functions resolve `NETLIFY_DB_URL`, `NETLIFY_DATABASE_URL` and `DATABASE_URL` in that order. Netlify serverless connections use `@neondatabase/serverless`. PostgreSQL creates `year_reviews` from the included migration and seeds three editorial editions in one guarded transaction. New editions are returned after insertion. Gallery, permalink and applause all use the saved rows. |
| Applause | A single parameterized `UPDATE … RETURNING` increments the database counter. Eight concurrent increments were all preserved. Tests closed and reopened the disk database and recovered editions and applause. |

Fourteen generation and telemetry tests cover UTC year boundaries, deduplication, upstream contributions, pagination, sampled and unavailable commit searches, sparse accounts, narrative validation, milestones, fallback rules, error paths and unique permalinks. Nine archive and route tests cover cold starts, seed stability, JSON round trips, slug resolution, concurrency, disk persistence, missing production configuration and the Neon HTTP request shape.

The local browser runs used a disposable PGlite PostgreSQL archive and the visibly labeled **Offline synthesis** narrative. GitHub requests were live. Hosted AI inference and a write to a managed Netlify database were outside this local verification. Production activation and connection requirements are in the [README](README.md).

## Browser acceptance

| Check | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Open the home page, gallery and sample yearbook without a login | Passed | Passed |
| Switch story chapters and navigate the tabs by keyboard | Passed | Passed |
| Generate from live GitHub activity | Typed `@biilmann` with all three milestones | One-click `biilmann` preset |
| Read the new permalink, inspect telemetry and copy the link to the clipboard | Passed | Passed |
| Applaud, reload and confirm the stored count by API | 0 → 1 | 0 → 1 |
| Download a real PNG and validate its signature and pixel dimensions | 1200 × 630 | 1200 × 630 |
| Find the new edition in the gallery, change sorting and use browser Back | Passed | Passed |
| Horizontal overflow, console errors, uncaught page errors | 0 / 0 / 0 | 0 / 0 / 0 |

The GitHub snapshot returned **5 qualifying owned repositories, 1 current star and 26 distinct indexed authored commits** for `biilmann`. The two generated editions had different slugs. The desktop milestones were test input. The three editorial sample builders and their measurements are fictional and labeled in the app.

The test closed both browser contexts, Chrome, the preview and the database in cleanup. The final preview process (PID 57496) exited with code 0. A socket probe confirmed that its loopback port 60508 refused new connections. The temporary database directory was removed.

## Visual evidence

| Artifact | File |
| --- | --- |
| Desktop generator and printed cover | [01-home-desktop.png](screenshots/01-home-desktop.png) |
| Generated yearbook reader | [02-yearbook-card.png](screenshots/02-yearbook-card.png) |
| Mobile generator and printed cover | [03-mobile.png](screenshots/03-mobile.png) |
| PNG downloaded from the generated edition | [04-collector-export.png](screenshots/04-collector-export.png) |

The illustration plates, original art prompts and font licenses are included with the source. [Illustration credits](public/plates/CREDITS.md) · [Font licenses](public/type-licenses/)
