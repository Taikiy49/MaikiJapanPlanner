import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { seal, unseal, validFields } from "../lib/profile.ts";
import { issueSession, sessionUser, lifetime } from "../lib/session.ts";

test("profiles are encrypted, bound to their owner and shared in full", async () => {
  process.env.MIAKI_PROFILE_KEY = randomBytes(32).toString("hex");
  const fields = [{ label: "Test", value: "private-example", shared: false }, { label: "Airline", value: "example", shared: true }];
  const blob = await seal("Taiki", fields);
  assert.ok(!blob.includes("private-example"));
  assert.deepEqual(await unseal("Taiki", blob), fields);
  await assert.rejects(unseal("Mia", blob));
  await assert.rejects(unseal("Taiki", blob + "x"));
  assert.equal(validFields([{...fields[0],shared:"false"}]),false);
});

test("remember sign-in for 90 days", async () => {
  process.env.MIAKI_SESSION_SECRET = randomBytes(32).toString("hex");
  const user = await sessionUser(await issueSession("taikiy49@gmail.com"));
  assert.equal(lifetime, 90*86400);
  assert.ok(user && Math.abs(user.expires-Date.now()/1000-lifetime)<2);
});
