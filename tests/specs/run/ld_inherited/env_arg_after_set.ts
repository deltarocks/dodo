Deno.env.set("LD_DENO_TEST", "2");

try {
  await new Deno.Command("deno", {
    args: ["eval", ""],
    clearEnv: true,
    env: { "LD_DENO_TEST": "2" },
  }).output();
} catch (err) {
  console.log((err as Error).message);
}
