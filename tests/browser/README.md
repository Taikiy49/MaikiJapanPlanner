# Local planner smoke tests

Run from the repository root after installing the app dependencies. To keep browser tooling out of the deployed app, install Playwright in a separate location or use an existing installation.

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" playwright
"$tools/node_modules/.bin/playwright" install chromium
NODE_PATH="$tools/node_modules" bash tests/browser/run.sh
```

If Chrome is already installed, skip the browser download and set `BROWSER_CHANNEL=chrome`. The default loopback port is 3998. Set `MIAKI_TEST_PORT` to use another free port.

The launcher makes a temporary Next.js project, renders the planner directly, and removes the project on exit. It excludes server routes and environment files. Playwright uses a fresh browser context for each width, serves the API from an in-memory fixture and blocks external HTTP requests. No personal account, real trip data or deployed service is needed.

The checks cover navigation, editing and reloading saved data, keyboard shortcuts, and viewport overflow on a desktop and two phone widths, including reduced motion. They do not exercise authentication or the database.

Each size also exercises a failed save and retry, trip-specific search, dual-location map links, copying a day without its booking code, CSV download, and pasting multiple packing items. The clipboard is simulated. The downloaded file is checked and removed.

For Safari coverage, install Playwright WebKit alongside Chromium and run the same command with `MIAKI_TEST_WEBKIT=1`. The trip picker tests cover touch, mouse, and keyboard selection, reloading a saved trip, and syncing new trips without changing the trip on screen.
