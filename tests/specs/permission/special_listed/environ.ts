const environ = Deno.readTextFileSync("/proc/self/environ");
console.log(environ.includes("PATH="));
