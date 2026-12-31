import { spawn } from "node:child_process";
import { once } from "node:events";
import http2 from "node:http2";
import type { AddressInfo } from "node:net";

const canvasClass = OffscreenCanvas;

async function openIpcChannel() {
  const child = spawn("true", [], {
    stdio: ["ignore", "ignore", "ignore", "ipc"],
    serialization: "advanced",
  });
  const [code] = await once(child, "close");
  return code;
}

await openIpcChannel();

export async function main() {
  console.log("ipc", await openIpcChannel());

  const server = http2.createServer((_request, response) =>
    response.end("hello")
  );
  await once(server.listen(0, "127.0.0.1"), "listening");
  const { port } = server.address() as AddressInfo;
  const session = http2.connect(`http://127.0.0.1:${port}`);
  const request = session.request({ ":path": "/" });
  request.end();
  const [data] = await once(request, "data");
  console.log("http2", String(data));
  session.destroy();
  server.close();

  const canvas = new canvasClass(1, 1);
  canvas.getContext("bitmaprenderer");
  console.log("canvas", (await canvas.convertToBlob()).type);
}
