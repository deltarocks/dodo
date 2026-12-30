// Copyright 2018-2026 the Deno authors. MIT license.

const dir = await Deno.realPath(await Deno.makeTempDir());
const app = `${dir}/app/app`;
const sleep = (ms: number) =>
  new Promise<undefined>((resolve) => setTimeout(resolve, ms));

function appProcesses(): number[] {
  return [...Deno.readDirSync("/proc")]
    .map((entry) => Number(entry.name))
    .filter((pid) => {
      if (Number.isNaN(pid)) return false;
      try {
        return Deno.readLinkSync(`/proc/${pid}/exe`) === app;
      } catch {
        return false;
      }
    });
}

function isSleeping(pid: number): boolean {
  try {
    return Deno.readTextFileSync(`/proc/${pid}/cmdline`).includes("sleep");
  } catch {
    return false;
  }
}

const compiled = await new Deno.Command(Deno.execPath(), {
  args: [
    "desktop",
    "-A",
    "--no-check",
    "--backend",
    "cef",
    "--output",
    `${dir}/app`,
    new URL("./main.ts", import.meta.url).pathname,
  ],
  cwd: dir,
  stdout: "inherit",
  stderr: "inherit",
}).output();
if (!compiled.success) throw new Error("deno desktop failed");

const running = new Deno.Command(app, {
  args: ["--ozone-platform=headless"],
  stdin: "null",
  stdout: "piped",
  stderr: "inherit",
}).spawn();
const kill = setTimeout(() => running.kill("SIGKILL"), 60_000);

let children: number[] = [];
let left: number[] = [];
try {
  const status = await running.status;
  clearTimeout(kill);
  if (!status.success) {
    throw new Error(
      `the app did not quit by itself: ${JSON.stringify(status)}`,
    );
  }

  let output = "";
  for await (
    const chunk of running.stdout.pipeThrough(new TextDecoderStream())
  ) {
    output += chunk;
    const report = output.match(/^\{"children":.*\}$/m);
    if (report) {
      children = JSON.parse(report[0]).children;
      break;
    }
  }

  const end = Date.now() + 20_000;
  while ((left = appProcesses()).length > 0 && Date.now() < end) {
    await sleep(200);
  }
  if (children.length !== 2 || !children.every(isSleeping)) {
    throw new Error(`the children did not outlive the app: ${children}`);
  }
  if (left.length > 0) {
    throw new Error(`${left.length} Chromium processes outlived the app`);
  }
} finally {
  for (const pid of [...children.filter(isSleeping), ...left]) {
    try {
      Deno.kill(pid, "SIGKILL");
    } catch (error) {
      if (!(error instanceof Deno.errors.NotFound)) throw error;
    }
  }
  await Deno.remove(dir, { recursive: true });
}
console.log("no Chromium process outlived the app");
