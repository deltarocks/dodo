// Copyright 2018-2026 the Deno authors. MIT license.

const dir = await Deno.realPath(await Deno.makeTempDir());

try {
  const compiled = await new Deno.Command(Deno.execPath(), {
    args: [
      "desktop",
      "-A",
      "--no-check",
      "--snapshot",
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

  const expected = { net: "hello", http2: "hello", canvas: "image/png" };
  const failed: string[] = [];
  for (const [name, result] of Object.entries(expected)) {
    const { stdout } = await new Deno.Command(`${dir}/app/app`, {
      args: ["--ozone-platform=headless"],
      env: { CHECK: name },
      stdin: "null",
      stdout: "piped",
      stderr: "inherit",
      signal: AbortSignal.timeout(30_000),
    }).output();
    const lines = new TextDecoder().decode(stdout).split("\n");
    if (!lines.includes(`${name}: ${result}`)) failed.push(name);
  }
  if (failed.length > 0) {
    throw new Error(`failed after restoring the snapshot: ${failed}`);
  }
} finally {
  await Deno.remove(dir, { recursive: true });
}
console.log("node and canvas state survived the snapshot");
