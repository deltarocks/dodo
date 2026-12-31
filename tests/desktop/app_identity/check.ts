// Copyright 2018-2026 the Deno authors. MIT license.

const identifier = "dev.dodo.identity";
const backend = Deno.args[0] ?? "cef";
const dir = await Deno.realPath(await Deno.makeTempDir());
const app = `${dir}/identity/identity`;
const started: Deno.ChildProcess[] = [];

function start(command: string, args: string[], env: Record<string, string>) {
  const child = new Deno.Command(command, {
    args,
    env: { DBUS_SESSION_BUS_ADDRESS: "disabled:", ...env },
    stdin: "null",
    stdout: "null",
    stderr: "null",
  }).spawn();
  started.push(child);
}

async function stopAll() {
  for (const child of started.splice(0).reverse()) {
    try {
      child.kill("SIGKILL");
    } catch {
      // already exited
    }
    await child.status;
  }
}

async function run(command: string, args: string[], env = {}) {
  const output = await new Deno.Command(command, { args, env }).output();
  return new TextDecoder().decode(output.stdout);
}

async function waitFor<T>(what: string, get: () => Promise<T | undefined>) {
  const end = Date.now() + 20_000;
  while (Date.now() < end) {
    const value = await get();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`timed out waiting for ${what}`);
}

async function x11Class() {
  start(app, ["--ozone-platform=x11"], {
    GDK_BACKEND: "x11",
    WAYLAND_DISPLAY: "",
  });
  return await waitFor("an X11 window", async () => {
    const tree = await run("xwininfo", ["-root", "-tree"]);
    return tree.match(/\((.*)\)  \d{3,}x\d{3,}\+/)?.[1];
  });
}

async function waylandAppId() {
  const env = {
    XDG_RUNTIME_DIR: dir,
    SWAYSOCK: `${dir}/sway.sock`,
  };
  await Deno.writeTextFile(`${dir}/sway.conf`, "xwayland disable\n");
  start("sway", ["--config", `${dir}/sway.conf`], {
    ...env,
    WLR_BACKENDS: "headless",
    WLR_RENDERER: "pixman",
    WLR_LIBINPUT_NO_DEVICES: "1",
  });
  const socket = await waitFor("sway", async () => {
    for await (const entry of Deno.readDir(dir)) {
      if (/^wayland-\d+$/.test(entry.name)) return entry.name;
    }
  });
  start(app, ["--ozone-platform=wayland"], {
    ...env,
    WAYLAND_DISPLAY: socket,
    GDK_BACKEND: "wayland",
  });
  return await waitFor("a Wayland window", async () => {
    const tree = await run("swaymsg", ["-t", "get_tree", "-r"], env);
    const appId = tree.match(/"app_id":\s*("[^"]*"|null)/)?.[1];
    return appId === undefined ? undefined : JSON.parse(appId);
  });
}

const actual: Record<string, unknown> = {};
try {
  const icon = Uint8Array.fromBase64(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  );
  await Deno.writeFile(`${dir}/icon.png`, icon);
  await Deno.copyFile(
    new URL("./main.ts", import.meta.url),
    `${dir}/main.ts`,
  );
  await Deno.writeTextFile(
    `${dir}/deno.json`,
    JSON.stringify({
      desktop: {
        app: { name: "identity", identifier, icons: { linux: "icon.png" } },
        backend,
      },
    }),
  );
  const compiled = await new Deno.Command(Deno.execPath(), {
    args: ["desktop", "-A", "--no-check", "main.ts"],
    cwd: dir,
    stdout: "inherit",
    stderr: "inherit",
  }).output();
  if (!compiled.success) throw new Error("deno desktop failed");

  const entry = await Deno.readTextFile(
    `${dir}/identity/${identifier}.desktop`,
  );
  actual.Icon = entry.match(/^Icon=(.*)$/m)?.[1];
  actual.StartupWMClass = entry.match(/^StartupWMClass=(.*)$/m)?.[1];
  actual.iconFile = await Deno.stat(`${dir}/identity/${identifier}.png`)
    .then((stat) => stat.size === icon.length, () => false);
  actual.x11 = await x11Class();
  await stopAll();
  actual.wayland = await waylandAppId();
} finally {
  await stopAll();
  await Deno.remove(dir, { recursive: true });
}

const expected: Record<string, unknown> = {
  Icon: identifier,
  StartupWMClass: identifier,
  iconFile: true,
  x11: `"${identifier}" "${identifier}"`,
  wayland: identifier,
};
const wrong = Object.keys(expected).filter((key) =>
  actual[key] !== expected[key]
);
console.log(actual);
if (wrong.length > 0) throw new Error(`wrong app identity: ${wrong}`);
console.log("the window and the desktop entry carry the app identifier");
