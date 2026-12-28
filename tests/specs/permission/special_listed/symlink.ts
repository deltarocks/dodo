const link = "/dev/shm/deno_special_listed_symlink";

switch (Deno.args[0]) {
  case "create":
    Deno.symlinkSync("/proc/self/environ", link);
    break;
  case "read":
    try {
      Deno.readTextFileSync(link);
    } catch (err) {
      console.log((err as Error).name);
    }
    break;
  case "remove":
    Deno.removeSync(link);
    break;
}
