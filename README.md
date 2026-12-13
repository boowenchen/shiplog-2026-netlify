# ShipLog 2026

ShipLog turns a public GitHub handle into a personal builder yearbook. Add a launch, a book or a lesson and collect an illustrated edition with four chapters, a manifesto, three craft signals and a 2027 North Star. Every edition has a public permalink, a place in the community almanac and a downloadable 1200 × 630 print. Reading, printing, sharing and applauding are free and require no account.

## Run the press

Use Node.js 24 and npm. On Windows, run the commands below from the project directory. On macOS and Linux, use `npm` in place of `npm.cmd`.

```sh
npm.cmd install
npm.cmd run dev
```

Open the loopback address printed in the terminal. The local server runs the same two Functions used by the hosted app. It keeps a local PostgreSQL archive in `.shiplog/postgres/` using PGlite. Set `SHIPLOG_DATA_DIR` to choose another directory. Ctrl+C closes the server and flushes the archive.

Live generation needs an internet connection to GitHub. In local mode, with both Gateway variables absent, ShipLog prints a deterministic narrative from that live evidence and labels it **Offline synthesis**. Sample editions also work with GitHub disconnected. A configured Gateway failure or a missing hosted database produces an explicit error.

## Run the checks

```sh
npm.cmd run build
npm.cmd test
npm.cmd run test:e2e
```

The browser test serves the built site on an ephemeral loopback port and uses a separate temporary PostgreSQL directory. It generates two distinct editions from live GitHub data, checks the clipboard, downloads actual PNG files, reloads permanent links, and verifies that the server exits and releases the port. It uses Playwright Chromium when installed or local Google Chrome. To install the matching browser, run `npx playwright install chromium`. Screenshots and a downloaded print are in [screenshots](screenshots/).

## Netlify production

1. Connect this directory to a public Netlify project. The checked-in configuration builds with `npm run build`, publishes `dist`, bundles `netlify/functions` and rewrites `/api/*` to the corresponding Function.
2. Enable AI features on the project's credit-based team. Netlify activates AI Gateway after the project's first production deploy. The official OpenAI SDK reads the injected key and base URL when the generate Function calls `new OpenAI()`. Its `gpt-4o-mini` request contains the GitHub measurements and the optional notes and requires a structured narrative. [Netlify AI Gateway](https://docs.netlify.com/build/ai-gateway/overview/)
3. Enable Netlify Database for the project. The initial SQL migration lives in `netlify/database/migrations/`. The first archive request uses the same idempotent DDL and inserts the three fictional editorial samples in one transaction. A generated edition receives its permanent link after PostgreSQL confirms the insert. Applause is an atomic SQL update. [Netlify Database setup](https://docs.netlify.com/build/data-and-storage/netlify-database/getting-started/) · [Netlify migrations](https://docs.netlify.com/build/data-and-storage/netlify-database/migrations/)

| Server environment | Use |
| --- | --- |
| `NETLIFY_DB_URL`, `NETLIFY_DATABASE_URL`, `DATABASE_URL` | Both Functions use the first populated value, in this order. Netlify serverless mode uses the Neon HTTP driver. Native Postgres connections use the PostgreSQL wire protocol. |
| `OPENAI_API_KEY` and `OPENAI_BASE_URL` | Injected by Netlify AI Gateway. Keep these server-side. |
| `GITHUB_TOKEN` | Optional server-side token for a higher public REST API quota. Readers always use the app anonymously. |

## Reading the measurements

The repository scan covers up to 300 recently pushed, public, non-fork repositories owned by the account. A project qualifies with an observed 2026 creation, latest push, or indexed authored commit. Language bars count primary languages across qualifying repositories. Stars are the totals visible when the edition is printed.

Shipping bars use distinct indexed public commits by UTC author month, including contributions to other people's repositories. Busy accounts use up to 100 results per quarter. When commit search is unavailable, the chart switches units and counts repository creation or last-push marks. Each yearbook prints its measurement scope next to the chart. The personal notes and the resulting narrative are visible to anyone who opens the edition. [GitHub repository endpoints](https://docs.github.com/en/rest/repos/repos#list-repositories-for-a-user) · [GitHub commit search](https://docs.github.com/en/rest/search/search#search-commits)

## Public API

The Vite app and both Netlify Functions share the edition format in `shared/model.ts`. Generation accepts `{ handle, milestones: { ship?, read?, learned? } }`. The edition returned by the API is the same edition the gallery, permalink and Canvas export read.

| Public endpoint | Result |
| --- | --- |
| `POST /api/generate-review` | New persisted edition as `{ review }` |
| `GET /api/reviews` | Gallery in `{ reviews }` |
| `GET /api/reviews?slug=…` | One edition as `{ review }` |
| `POST /api/reviews` with `{ action: "applaud", slug }` | Atomically updated `{ applauseCount }` |
| `/?card=<slug>` | Public reader, including direct loads and reloads |

## The print edition

Three original illustration plates run through the cover, gallery and Canvas exporter. Type is self-hosted so the print renderer uses the same fonts as the reader. The source code is MIT licensed. Font redistribution notices and the original illustration prompts ship with the app. [MIT license](LICENSE) · [Type licenses](public/type-licenses/) · [Illustration credits](public/plates/CREDITS.md)
