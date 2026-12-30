// Copyright 2018-2026 the Deno authors. MIT license.

import { spawn } from "node:child_process";

const rendered = Promise.withResolvers<void>();
Deno.serve((request) => {
  if (new URL(request.url).pathname === "/rendered") rendered.resolve();
  return new Response("<script>fetch('/rendered')</script>", {
    headers: { "content-type": "text/html" },
  });
});
new Deno.BrowserWindow();
await rendered.promise;

const denoChild = new Deno.Command("sleep", {
  args: ["120"],
  stdin: "null",
  stdout: "null",
  stderr: "null",
}).spawn();
denoChild.unref();
const nodeChild = spawn("sleep", ["120"], { stdio: "ignore" });
nodeChild.unref();

console.log(JSON.stringify({ children: [denoChild.pid, nodeChild.pid] }));
Deno.exit(0);
