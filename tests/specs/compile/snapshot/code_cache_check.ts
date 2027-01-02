const dir = Deno.makeTempDirSync();
await new Deno.Command("./app", { env: { TMPDIR: dir } }).output();
console.log([...Deno.readDirSync(dir)].map((entry) => entry.name));
Deno.removeSync(dir, { recursive: true });
