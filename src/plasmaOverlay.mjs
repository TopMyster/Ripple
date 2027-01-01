// Ripple uses X11 ShapeInput on Linux. On Plasma Wayland use that same
// XWayland window as an unmanaged overlay instead of a work-area client.
function plasmaWayland(platform, env) {
  const desktops = (env.XDG_CURRENT_DESKTOP || "").toLowerCase().split(":");
  const wayland = env.XDG_SESSION_TYPE
    ? env.XDG_SESSION_TYPE === "wayland"
    : Boolean(env.WAYLAND_DISPLAY);
  return platform === "linux" && wayland && Boolean(env.DISPLAY) &&
    (desktops.includes("kde") || desktops.includes("plasma"));
}

export function usePlasmaOverlay(platform, env) {
  return plasmaWayland(platform, env) && env.RIPPLE_PLASMA_OVERLAY !== "0";
}

export function xwaylandRestartArgs(platform, env, argv) {
  if (!plasmaWayland(platform, env) || argv.includes("--ozone-platform=x11")) return null;
  return ["--ozone-platform=x11", ...argv.slice(1).filter(arg => !arg.startsWith("--ozone-platform="))];
}

export function placeOverlay(client, id, display) {
  // XWayland wants root pixels, not Electron's device-independent work area.
  const { bounds, nativeOrigin, scaleFactor } = display;
  const { x, y } = nativeOrigin ?? {
    x: Math.round(bounds.x * scaleFactor),
    y: Math.round(bounds.y * scaleFactor),
  };
  client.ConfigureWindow(id, {
    x, y,
    width: Math.round(bounds.width * scaleFactor),
    height: Math.round(bounds.height * scaleFactor),
    stackMode: 0, // Above
  });
}

export function prepareOverlay(client, id, display) {
  // Set before the first map. KWin otherwise manages this as a regular
  // window and moves it away from the panel's exclusive area.
  client.ChangeWindowAttributes(id, { overrideRedirect: 1 });
  placeOverlay(client, id, display);
}

// Clip rounded corners as well as the transparent area outside the island.
// Each horizontal band describes pixels inside the rounded rectangle.
export function islandShape([x, y, width, height], radius) {
  const r = Math.max(0, Math.min(Math.round(radius) || 0, 128,
    Math.floor(width / 2), Math.floor(height / 2)));
  const bands = [];
  for (let i = 0; i < r; i++) {
    const inset = Math.round(r - Math.sqrt(r * r - (r - i - 0.5) ** 2));
    bands.push([x + inset, y + i, width - 2 * inset, 1],
               [x + inset, y + height - i - 1, width - 2 * inset, 1]);
  }
  if (height > 2 * r) bands.push([x, y + r, width, height - 2 * r]);
  return bands;
}
