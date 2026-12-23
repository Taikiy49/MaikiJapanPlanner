import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { approvedEmail, validSession, issueSession } from "../lib/session.ts";

test("only the three verified Google addresses can hold sessions", async () => {
  process.env.MIAKI_SESSION_SECRET = randomBytes(32).toString("hex");
  for (const email of ["mimiumesurf@gmail.com", "taikiy49@gmail.com", "taiemammy@gmail.com"]) {
    assert.equal(approvedEmail(email, true), email);
    assert.equal(approvedEmail(email, false), null);
    assert.equal(approvedEmail(email, "true"), null);
    const token = await issueSession(email);
    assert.equal(await validSession(token), true);
    assert.equal(await validSession(token + "x"), false);
  }
  assert.equal(approvedEmail("other@gmail.com", true), null);
  assert.equal(await validSession(), false);
  assert.throws(() => issueSession("other@gmail.com"));
});
