import assert from "node:assert/strict";
import test from "node:test";
import {
  formatNotificationAge,
  renderSessionsNotificationCard,
} from "../vendor/ds/src/components/cards/notificationCard.js";

test("notification ages roll over at whole minutes, hours and days", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  const age = (seconds) => formatNotificationAge(now - seconds * 1000, now);
  assert.equal(age(-1), "Just now");
  assert.equal(age(59), "Just now");
  assert.equal(age(60), "1 min ago");
  assert.equal(age(300), "5 min ago");
  assert.equal(age(3599), "59 min ago");
  assert.equal(age(3600), "1 hr ago");
  assert.equal(age(86399), "23 hr ago");
  assert.equal(age(86400), "1 day ago");
  assert.equal(age(172800), "2 days ago");
});

test("notification timestamps are optional and independent of the appointment date", () => {
  const meta = "Thu, Sep 1 at 2:30pm • Motion";
  const createdAt = "2026-12-20T11:55:00.000Z";
  const html = renderSessionsNotificationCard({ meta, createdAt });
  assert.ok(html.includes(`<time class="sessions-notification-card__time" datetime="${createdAt}"`));
  assert.ok(html.includes(meta));
  for (const invalid of [undefined, null, "", "invalid date"]) {
    assert.doesNotMatch(renderSessionsNotificationCard({ meta, createdAt: invalid }), /<time/);
  }
});
