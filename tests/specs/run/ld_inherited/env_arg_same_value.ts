const { stdout } = await new Deno.Command("deno", {
  args: ["eval", "console.log(Deno.env.get('LD_DENO_TEST'))"],
  clearEnv: true,
  env: { "LD_DENO_TEST": "1" },
}).output();
console.log(new TextDecoder().decode(stdout).trim());
