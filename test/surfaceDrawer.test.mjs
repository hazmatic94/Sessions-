import assert from "node:assert/strict";
import test from "node:test";
import { setSessionsSurfaceDrawerOpen as toggle } from "../src/utils/surfaceDrawer.js";

test("reopening a closing drawer preserves the mobile scroll lock until the last drawer closes", async () => {
  let reduced = false;
  const bodyClasses = new Set();
  globalThis.window = { matchMedia: (query) => ({ matches: query.includes("max-width") || reduced }) };
  globalThis.document = { body: { classList: {
    toggle: (name, on) => on ? bodyClasses.add(name) : bodyClasses.delete(name),
  } } };
  const transition = Promise.withResolvers();
  const drawer = {
    hidden: true,
    classList: { add() {}, remove() {} },
    getAnimations: () => [{ transitionProperty: "transform", finished: transition.promise }],
  };
  const other = { ...drawer };
  let closed = 0;
  await toggle({ drawer, open: true });
  const closing = toggle({ drawer, open: false, onClosed: () => closed++ });
  await toggle({ drawer, open: true });
  transition.reject(new Error("transition reversed"));
  await closing;
  assert.equal(drawer.hidden, false);
  assert.equal(closed, 0);

  await toggle({ drawer: other, open: true });
  await toggle({ drawer, open: false, onClosed: () => closed++ });
  assert.equal(closed, 1);
  assert.ok(bodyClasses.has("is-sessions-inner-page-open"));
  reduced = true;
  await toggle({ drawer: other, open: false });
  assert.equal(other.hidden, true);
  assert.equal(bodyClasses.size, 0);
});
