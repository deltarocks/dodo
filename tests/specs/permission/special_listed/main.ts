function attempt(name: string, action: () => unknown) {
  try {
    action();
    console.log(name, "ok");
  } catch (err) {
    console.log(name, (err as Error).name);
  }
}

const cgroupFile = "/sys/fs/cgroup/deno_special_listed/memory.peak";
const shmFile = `/dev/shm/deno_special_listed_${Deno.pid}`;

attempt("status", () => Deno.readTextFileSync("/proc/self/status"));
attempt("net", () => Deno.readTextFileSync("/proc/net/dev"));
attempt("readDir", () => [...Deno.readDirSync("/proc/self/fd")]);
attempt("pid status", () => Deno.readTextFileSync(`/proc/${Deno.pid}/status`));
attempt("pid net", () => Deno.readTextFileSync(`/proc/${Deno.pid}/net/dev`));
attempt("pid stat", () => Deno.statSync(`/proc/${Deno.pid}`));
attempt("readlink exe", () => Deno.readLinkSync("/proc/self/exe"));
attempt("readlink cwd", () => Deno.readLinkSync(`/proc/${Deno.pid}/cwd`));
attempt("readlink root", () => Deno.readLinkSync("/proc/self/root"));
attempt("readlink fd", () => Deno.readLinkSync("/proc/self/fd/0"));
attempt("oom_score_adj", () => {
  const file = Deno.openSync("/proc/self/oom_score_adj", { write: true });
  file.close();
});
attempt("shm write", () => Deno.writeTextFileSync(shmFile, "text"));
attempt("shm read", () => Deno.readTextFileSync(shmFile));
attempt("shm remove", () => Deno.removeSync(shmFile));
attempt("cgroup read", () => Deno.readTextFileSync(cgroupFile));
attempt("cgroup write", () => Deno.writeTextFileSync(cgroupFile, "max"));
attempt("cgroup stat", () => Deno.statSync(cgroupFile));
attempt("cgroup remove", () => Deno.removeSync(cgroupFile));
attempt("environ", () => Deno.readTextFileSync("/proc/self/environ"));
attempt("mem read", () => Deno.openSync("/proc/self/mem"));
attempt("mem write", () => Deno.openSync("/proc/self/mem", { write: true }));
attempt("root", () => Deno.statSync("/proc/self/root/etc/passwd"));
attempt("cwd", () => [...Deno.readDirSync("/proc/self/cwd")]);
attempt("exe", () => Deno.realPathSync("/proc/self/exe"));
attempt("fd", () => Deno.statSync("/proc/self/fd/0"));
attempt("readlink through root", () => {
  Deno.readLinkSync("/proc/self/root/proc/self/cwd");
});
attempt("sysctl", () => {
  Deno.openSync("/proc/sys/kernel/core_pattern", { write: true });
});
