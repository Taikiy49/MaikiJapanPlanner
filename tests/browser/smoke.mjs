import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { chromium, webkit } = createRequire(import.meta.url)("playwright");
const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port >= 1024 && port <= 65535);
const origin = "http://127.0.0.1:" + port;
const date = "2030-04-12";
const fixture = {
  id: "one", tripName: "Harbor trip", createdAt: 1, timezone: "Pacific/Honolulu",
  people: [{ id: 1, name: "Mia", color: "#486490" }, { id: 2, name: "Taiki", color: "#224473" }],
  plans: [{ id: 1, title: "Visit museum", date, time: "09:15", type: "Activity", place: "Port Square" }],
  reservations: [{ id: 2, title: "Dawn flight", date: "2030-04-22", confirmation: "XYZ123", time: "06:00", kind: "Flight", flightNumber: "XY 99", location: "AAA to BBB" }],
  expenses: [{ id: 1, name: "Day pass", amount: 28, paidBy: 1, splitWith: [1, 2], category: "Travel", date }],
  packing: [{ id: "a", text: "Hat", ownerId: 1 }, { id: "b", text: "Cable", ownerId: 2 }],
  packed: ["a"], decisions: [], tripLinks: [], tripNotes: "Check gate number", auditLog: [],
};
const button = (root, name) => root.getByRole("button", { name, exact: typeof name === "string" }).first();

async function run(browser, width) {
  const mobile = width <= 900;
  const page = await browser.newPage({
    viewport: { width, height: width <= 320 ? 640 : 820 }, isMobile: mobile, hasTouch: mobile,
    reducedMotion: width === 320 ? "reduce" : "no-preference", serviceWorkers: "block",
  });
  // Never read or modify the computer's actual clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async text => { window.testClipboard = text; } }
    });
  });
  const errors = [];
  page.on("pageerror", err => errors.push(err.message));
  page.setDefaultTimeout(5000);
  let state = { version: 2, trips: [structuredClone(fixture)], activeTripId: fixture.id };
  let updatedAt = 0;
  let writes = 0;
  let failNextWrite = false;
  let failFirstRead = width === 320;
  let slowWrite = false;
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/state") {
      if (req.method() === "GET" && failFirstRead) {
        failFirstRead = false;
        return route.fulfill({ status: 503, json: {} });
      }
      if (req.method() === "PUT") {
        writes++;
        if (slowWrite) {
          slowWrite = false;
          await new Promise(resolve => setTimeout(resolve, 850));
        }
        if (failNextWrite) {
          failNextWrite = false;
          return route.fulfill({ status: 503, json: { error: "Simulated network failure" } });
        }
        state = req.postDataJSON().state;
        updatedAt++;
      }
      return route.fulfill({ json: { state, updatedAt } });
    }
    if (url.pathname === "/api/profile") {
      return route.fulfill({ json: { owner: "Taiki", partner: "Mia", fields: [], shared: [], version: null } });
    }
    if (url.pathname.startsWith("/api/")) {
      errors.push("Unexpected API request " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });

  const modal = page.locator(".modal");
  const menu = page.locator(".mobile-nav");
  const selector = page.locator(".trip-menu summary");
  const save = () => modal.locator("button.confirm-save").click();
  const saved = async (action, predicate) => {
    const sent = page.waitForRequest(req => req.url() === origin + "/api/state" && req.method() === "PUT"
      && predicate(req.postDataJSON().state.trips[0]));
    const [request] = await Promise.all([sent, action()]);
    assert.equal((await request.response())?.status(), 200);
    return request.postDataJSON().state.trips[0];
  };
  const fit = async label => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(overflow <= 1, label + " overflows viewport by " + overflow + "px");
  };
  const search = async (name, query, matches, excluded) => {
    if (mobile) await button(page, name).click();
    else await page.keyboard.press("Control+k");
    const field = page.getByRole("searchbox", { name });
    await field.and(page.locator(":focus")).waitFor();
    await field.fill(query);
    await matches.waitFor();
    await excluded.waitFor({ state: "hidden" });
    await fit(name);
    await field.fill("");
    await field.press("Escape");
    await excluded.waitFor();
  };
  const navigate = async tab => {
    const secondary = ["Mia Budget", "Audit Log", "Notes"].includes(tab);
    if (mobile && secondary) await button(menu, "More").click();
    const nav = mobile ? (secondary ? page.locator("#mobile-navigation") : menu) : page.locator("aside nav");
    await button(nav, tab).click();
    await fit(tab);
  };

  const checkTripSwitching = async () => {
    // WebKit can send focus to the workspace before dispatching a button click.
    // Use native taps/clicks for that case, plus keyboard selection on Chromium.
    const activate = locator => mobile ? locator.tap() : locator.click();
    await activate(selector);
    await activate(button(page, "Create trip"));
    await modal.locator("[name=name]").fill("Island trip");
    await save();
    await selector.filter({ hasText: "Island trip" }).waitFor();
    await button(page, "Add your first plan").waitFor();
    await fit("Empty trip");
    await activate(selector);
    await activate(button(page, "Rename Island trip"));
    await modal.locator("[name=name]").fill("Island weekend");
    await Promise.all([
      page.waitForResponse(res => res.url() === origin + "/api/state" && res.request().method() === "PUT"
        && res.ok() && res.request().postDataJSON().state.trips.some(trip => trip.tripName === "Island weekend")),
      save(),
    ]);
    const savedWrites = writes;
    await page.reload();
    await selector.filter({ hasText: "Island weekend" }).waitFor();
    await activate(selector);
    const original = button(page, fixture.tripName);
    if (mobile || browser.browserType() === webkit) await activate(original);
    else await original.press("Enter");
    await selector.filter({ hasText: fixture.tripName }).waitFor();
    await navigate("Packing");
    const hat = page.getByRole("checkbox", { name: "Hat" });
    assert(await hat.isChecked(), "Switching back restores the original packing list");

    // A different traveler creates trips and changes the shared default. Wait
    // for the actual poll to render the new choices without changing this tab.
    const empty = state.trips.find(trip => trip.tripName === "Island weekend");
    const others = Array.from({ length: 4 }, (_, index) => ({
      ...empty, id: "remote-" + index, tripName: "Weekend " + (index + 1),
    }));
    // Older trips can predate packing IDs and the audit log.
    delete others[0].auditLog;
    others[0].packing = ["Travel adapter"];
    others[0].packed = ["Travel adapter"];
    state = { ...state, trips: [...state.trips, ...others], activeTripId: others.at(-1).id };
    updatedAt++;
    await page.locator(".trip-choice").filter({ hasText: "Weekend 4" }).waitFor({ state: "attached", timeout: 9000 });
    assert.equal(await selector.innerText(), fixture.tripName);
    assert(await hat.isChecked());
    assert.equal(writes, savedWrites, "Switching trips must not write to the shared planner");
    await page.reload();
    await selector.filter({ hasText: fixture.tripName }).waitFor();
    await activate(selector);
    assert.equal(await page.locator(".trip-choice").count(), 6);
    await button(page, "Island weekend").waitFor();
    await activate(button(page, "Weekend 1"));
    await navigate("Packing");
    assert(await page.getByRole("checkbox", { name: "Travel adapter" }).isChecked());
    await activate(selector);
    await activate(original);
    await selector.filter({ hasText: fixture.tripName }).waitFor();

    if (!mobile) {
      // Switch back before a slow save finishes. Navigation must neither
      // overwrite the pending edit nor enqueue the same document twice.
      await activate(selector);
      await activate(button(page, "Island weekend"));
      await activate(selector);
      await activate(button(page, "Rename Island weekend"));
      await modal.locator("[name=name]").fill("Coast trip");
      slowWrite = true;
      const [request] = await Promise.all([
        page.waitForRequest(req => req.method() === "PUT"
          && req.postDataJSON().state.trips.some(t => t.tripName === "Coast trip")),
        save(),
      ]);
      await activate(selector);
      await activate(original);
      await selector.filter({ hasText: fixture.tripName }).waitFor();
      assert.ok((await request.response())?.ok());
      await page.waitForResponse(res => res.url() === origin + "/api/state" && res.request().method() === "GET", { timeout: 9000 });
      assert.equal(writes, savedWrites + 1);
      assert.equal(state.trips.length, 6);
      assert.equal(state.trips[1].tripName, "Coast trip");
      assert.equal(state.activeTripId, others.at(-1).id, "Navigation does not change the shared default");
    }
    await navigate("Packing");
    assert(await hat.isChecked());
  };

  try {
    await page.goto(origin, { timeout: 60000 });
    if (width === 320) await button(page, "Try again").click();
    await selector.filter({ hasText: fixture.tripName }).waitFor();
    await fit("Overview");
    if (browser.browserType() === webkit) {
      await checkTripSwitching();
      assert.deepEqual(errors, []);
      console.log(width + "px WebKit passed trip switching");
      return;
    }
    const addLink = button(page, "Add link");
    await addLink.click();
    const close = button(modal, "Close dialog");
    await close.and(page.locator(":focus")).waitFor();
    await page.keyboard.press("Shift+Tab");
    assert(await modal.locator("button.confirm-save:focus").count());
    await page.keyboard.press("Tab");
    assert(await close.and(page.locator(":focus")).count());
    await page.keyboard.press("Escape");
    await addLink.and(page.locator(":focus")).waitFor();
    await selector.press("Enter");
    await button(page, "Create trip").waitFor();
    await page.keyboard.press("Escape");
    assert(await selector.evaluate(el => el === document.activeElement && !el.parentElement.open));
    await navigate("Notes");
    await button(page, "Add note").click();
    const editor = page.getByRole("textbox", { name: "Trip notes" });
    assert.equal(await editor.inputValue(), fixture.tripNotes + "\n\n");
    await saved(() => editor.pressSequentially("https://example.org/ticket."), trip => trip.tripNotes.endsWith("ticket."));
    await editor.press("Control+Enter");
    await button(page, "Add note").and(page.locator(":focus")).waitFor();
    await search("Search notes", "TICKET", page.locator('a[href="https://example.org/ticket"]'), page.getByText(fixture.tripNotes));
    await button(page, "With links").click();
    await page.locator('a[href="https://example.org/ticket"]').waitFor();
    assert.equal(await page.getByText(fixture.tripNotes).count(), 0);
    await fit("Notes with links");

    await navigate("Mia Budget");
    await page.getByLabel("Monthly paycheck", { exact: true }).fill("1500.75");
    await page.getByLabel("Rent amount", { exact: true }).fill("625.25");
    await page.getByText("$875.50", { exact: true }).first().waitFor();
    await button(page, "Record month").click();
    await button(page, "Record month").click();
    await button(page, "Replace month").waitFor();
    await fit("Budget confirmation");
    await button(page, "Cancel").click();

    await navigate("Overview");
    if (mobile) await button(menu, "More").click();
    await button(page, "Manage travelers").click();
    await button(modal, "Edit profile").click();
    await modal.locator("input:focus").waitFor();
    await fit("Profile editor");
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "hidden" });

    await navigate("Itinerary");
    const flight = fixture.reservations[0];
    await search("Search itinerary and bookings", flight.confirmation, button(page, "Edit Dawn flight"), button(page, "Edit Visit museum"));
    await page.getByLabel("Jump to day", { exact: true }).selectOption(flight.date);
    await page.waitForFunction(day => {
      const rect = document.querySelector('[data-date="' + day + '"]').getBoundingClientRect();
      return rect.top >= 0 && rect.top < innerHeight - 70;
    }, flight.date);
    await button(page, "Copy confirmation for " + flight.title).click();
    assert.equal(await page.evaluate(() => window.testClipboard), flight.confirmation);
    await button(page, "Copy schedule for " + flight.date).click();
    const flightDay = await page.evaluate(() => window.testClipboard);
    assert(flightDay.includes(flight.title) && !flightDay.includes(flight.confirmation));
    await button(page, "Horizontal").click();
    await page.getByLabel("Jump to day", { exact: true }).selectOption(flight.date);
    await page.waitForFunction(day => {
      const item = document.activeElement;
      return item.getAttribute("data-date") === day && item.getBoundingClientRect().left < innerWidth;
    }, flight.date);
    await fit("Horizontal itinerary");
    await button(page, "List").click();
    await button(page, "Copy schedule for " + date).click();
    const schedule = await page.evaluate(() => window.testClipboard);
    assert.match(schedule, /Visit museum/);
    assert(!schedule.includes(flight.confirmation));
    await button(page, "Add itinerary item on " + date).click();
    await fit("Itinerary editor");
    assert.equal(await modal.locator("[name=date]").inputValue(), date);
    await modal.locator("[name=title]").fill("Harbor walk");
    await modal.locator("[name=time]").fill("2:15 PM");
    await modal.locator("[name=location]").fill("Dock A");
    await button(modal, "Add location").click();
    await modal.locator("[name=location]").nth(1).fill("Dock B");
    const added = await saved(save, trip => trip.plans.length === 2);
    const walk = added.plans.find(plan => plan.title === "Harbor walk");
    assert.equal(walk.time, "14:15");
    assert.equal(walk.place, "Dock A\nDock B");
    assert.equal(await page.locator("article").filter({ hasText: "Harbor walk" }).locator('a[href*="google.com/maps"]').count(), 2);
    await button(page, "Edit Harbor walk").click();
    await modal.locator("[name=title]").fill("Pier walk");
    await saved(save, trip => trip.plans.some(item => item.title === "Pier walk"));
    await button(page, "Edit Pier walk").click();
    await saved(() => button(modal, "Delete itinerary item").click(), trip => trip.plans.length === 1);
    await page.keyboard.press("Control+z");
    await button(page, "Edit Pier walk").waitFor();
    await page.keyboard.press("Control+Shift+z");
    await button(page, "Edit Pier walk").waitFor({ state: "hidden" });

    await navigate("Expenses");
    await button(page, "Add expense").click();
    await modal.locator("[name=name]").fill("Late snack");
    assert.equal(await modal.locator("[name=date]").count(), 0);
    await modal.getByRole("checkbox", { name: "Mia" }).uncheck();
    const partner = modal.getByRole("checkbox", { name: "Taiki" });
    await partner.uncheck();
    await save();
    assert(await modal.isVisible(), "A split requires at least one person");
    await partner.check();
    const pending = await saved(save, trip => trip.expenses.length === 2);
    const snack = pending.expenses.find(e => e.name === "Late snack");
    assert.equal(snack.amount, null);
    assert.deepEqual(snack.splitWith, [2]);
    await page.reload();
    await selector.filter({ hasText: fixture.tripName }).waitFor();
    await navigate("Expenses");
    await search("Search expenses", "snack", button(page, "Edit Late snack"), button(page, "Edit Day pass"));
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button(page, "Export expenses as CSV").click(),
    ]);
    assert.match(download.suggestedFilename(), /\.csv$/i);
    const csv = await readFile(await download.path(), "utf8");
    assert.match(csv, /"Day pass","Travel",28\.00/);
    assert.match(csv, /"Late snack","Food",""/);
    await download.delete();
    await button(page, "1 pending").click();
    assert.equal(await button(page, "Edit Day pass").count(), 0);
    await fit("Pending expenses");
    await button(page, "Set amount for Late snack").click();
    assert.equal(await modal.locator("[name=amount]").inputValue(), "");
    await modal.locator("[name=amount]").fill("12.34");
    const filled = await saved(save, trip => trip.expenses.some(e => e.amount === 12.34));
    assert.equal(filled.expenses.find(e => e.id === snack.id).date, snack.date);
    await page.getByText("$40.34", { exact: true }).first().waitFor();

    await button(page, "Clear").click();
    const categories = page.getByRole("combobox", { name: "Filter expenses" });
    await categories.click();
    await page.getByRole("option", { name: "Travel", exact: true }).click();
    await button(page, "Edit Day pass").waitFor();
    assert.equal(await button(page, "Edit Late snack").count(), 0);

    await navigate("Packing");
    const cable = page.getByRole("checkbox", { name: "Cable" });
    await search("Search packing list", "cab", cable, page.getByRole("checkbox", { name: "Hat" }));
    await button(page, /^To pack/).click();
    failNextWrite = true;
    await cable.press("Space");
    const retry = button(page, "Retry");
    await retry.waitFor();
    assert.equal(state.trips[0].packed.length, 1);
    await saved(() => retry.click(), trip => trip.packed.length === 2);
    await retry.waitFor({ state: "hidden" });
    await cable.waitFor({ state: "hidden" });
    await button(page, /^Packed/).click();
    assert(await cable.isChecked());
    await button(page, "Add item").click();
    await modal.locator("[name=item]").fill(" Gloves  \n\nScarf");
    const batch = await saved(save, trip => trip.packing.length === 4);
    assert.deepEqual(batch.packing.slice(-2).map(item => item.text), ["Gloves", "Scarf"]);
    assert.equal(new Set(batch.packing.map(item => item.id)).size, 4);
    const gloves = page.getByRole("checkbox", { name: "Gloves" });
    await gloves.waitFor();
    assert(!await gloves.isChecked());
    await saved(() => button(page, "Remove Gloves").click(), trip => trip.packing.length === 3);
    assert(await page.getByRole("checkbox", { name: "Scarf" }).isVisible());
    // The previous tick must survive a fast remove/undo sequence.
    const scarf = page.getByRole("checkbox", { name: "Scarf" });
    await scarf.check();
    await button(page, "Remove Scarf").click();
    await saved(() => button(page.locator(".toast"), "Undo").click(), trip => trip.packing.length === 3 && trip.packed.length === 3);
    assert(await scarf.isChecked());
    // Restore the old value while a slow update is still on its way to the server.
    slowWrite = true;
    await Promise.all([
      page.waitForRequest(req => req.method() === "PUT" && req.postDataJSON().state.trips[0].packing.length === 2),
      button(page, "Remove Scarf").click(),
    ]);
    await saved(() => button(page.locator(".toast"), "Undo").click(), trip => trip.packing.length === 3);
    assert(await scarf.isChecked());
    await navigate("Audit Log");
    const log = page.getByRole("region", { name: "Audit log" });
    await button(log, /^Expenses/).click();
    await log.getByText(/Late snack/).first().waitFor();
    assert.equal(await log.getByText(/Pier walk/).count(), 0);
    await button(log, "Newest first").click();
    await button(log, "Oldest first").waitFor();
    await fit("Audit log with saved expenses");
    await checkTripSwitching();
    assert(await scarf.isChecked());
    assert.deepEqual(errors, []);
    console.log(width + "px passed all planner journeys and layout checks");
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
try {
  for (const width of [390, 1350, 320]) await run(browser, width);
} finally {
  await browser.close();
}

// Set MIAKI_TEST_WEBKIT=1 with Playwright WebKit installed for Safari coverage.
if (process.env.MIAKI_TEST_WEBKIT === "1") {
  const safari = await webkit.launch();
  try {
    for (const width of [390, 1350]) await run(safari, width);
  } finally {
    await safari.close();
  }
}
