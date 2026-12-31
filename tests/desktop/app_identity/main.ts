// Copyright 2018-2026 the Deno authors. MIT license.

Deno.serve(() =>
  new Response("identity", { headers: { "content-type": "text/html" } })
);
new Deno.BrowserWindow();
