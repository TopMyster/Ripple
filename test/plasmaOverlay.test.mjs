import test from "node:test";
import assert from "node:assert/strict";
import { usePlasmaOverlay, islandShape, prepareOverlay } from "../src/plasmaOverlay.mjs";

const enabled = (platform, env) => usePlasmaOverlay(platform, env, ["--ozone-platform=x11"]);

test("only KDE Wayland with XWayland gets an unmanaged window", () => {
  const env = { XDG_CURRENT_DESKTOP: "KDE", XDG_SESSION_TYPE: "wayland", DISPLAY: ":1" };
  assert.ok(enabled("linux", env));
  assert.ok(enabled("linux", {
    ...env, XDG_SESSION_TYPE: "", WAYLAND_DISPLAY: "wayland-0", XDG_CURRENT_DESKTOP: "foo:Plasma",
  }));
  for (const change of [
    { XDG_CURRENT_DESKTOP: "GNOME" },
    { XDG_SESSION_TYPE: "x11", WAYLAND_DISPLAY: "stale" },
    { DISPLAY: "" },
    { RIPPLE_PLASMA_OVERLAY: "0" },
  ]) assert.equal(enabled("linux", { ...env, ...change }), false);
  assert.equal(enabled("win32", env), false);
});

test("use the physical origin before mapping, ignoring the panel work area", () => {
  const calls = [];
  prepareOverlay({
    ChangeWindowAttributes: (...args) => calls.push(args),
    ConfigureWindow: (...args) => calls.push(args),
  }, 8, {
    scaleFactor: 1.5,
    bounds: { x: -800, y: 0, width: 800, height: 600 },
    nativeOrigin: { x: -1280, y: 0 },
    workArea: { x: -800, y: 40, width: 800, height: 560 },
  });
  assert.deepEqual(calls, [
    [8, { overrideRedirect: 1 }],
    [8, { x: -1280, y: 0, width: 1200, height: 900, stackMode: 0 }],
  ]);
});

test("only the island intercepts pointer input, including rounded corners", () => {
  const rect = [200, 0, 180, 32];
  assert.deepEqual(islandShape(rect, 0), [rect]);
  const shape = islandShape(rect, 14);
  const hit = (x, y) => shape.some(([l, t, w, h]) =>
    l <= x && x < l + w && t <= y && y < t + h);
  assert.ok(hit(280, 0));
  assert.ok(hit(200, 16));
  for (const [x, y] of [[200, 0], [379, 31], [199, 16], [380, 16], [280, 32]]) {
    assert.equal(hit(x, y), false);
  }
});

test("a native Wayland launch never receives XWayland overlay calls", () => {
  const env = { XDG_CURRENT_DESKTOP: "KDE", XDG_SESSION_TYPE: "wayland", DISPLAY: ":1" };
  assert.equal(usePlasmaOverlay("linux", env, ["ripple"]), false);
  assert.equal(usePlasmaOverlay("linux", env, ["ripple", "--ozone-platform=wayland"]), false);
});
