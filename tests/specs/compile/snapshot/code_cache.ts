export async function main() {
  const { createServer } = await import("node:http");
  console.log(typeof createServer);
}
