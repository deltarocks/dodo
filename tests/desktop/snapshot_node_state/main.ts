// Copyright 2018-2026 the Deno authors. MIT license.

import { once } from "node:events";
import http2 from "node:http2";
import net from "node:net";
import process from "node:process";

const canvasClass = OffscreenCanvas;
const title = process.title;

const checks: Record<string, () => Promise<unknown>> = {
  async net() {
    const server = net.createServer((socket) => socket.pipe(socket));
    await once(server.listen(0, "127.0.0.1"), "listening");
    const { port } = server.address() as net.AddressInfo;
    const socket = net.connect(port, "127.0.0.1");
    socket.write("hello");
    const [data] = await once(socket, "data");
    socket.destroy();
    server.close();
    return String(data);
  },
  async http2() {
    const server = http2.createServer((_request, response) =>
      response.end("hello")
    );
    await once(server.listen(0, "127.0.0.1"), "listening");
    const { port } = server.address() as net.AddressInfo;
    const session = http2.connect(`http://127.0.0.1:${port}`);
    const request = session.request({ ":path": "/" });
    request.end();
    const [data] = await once(request, "data");
    session.destroy();
    server.close();
    return String(data);
  },
  async canvas() {
    const canvas = new canvasClass(1, 1);
    canvas.getContext("bitmaprenderer");
    return (await canvas.convertToBlob()).type;
  },
};

export async function main() {
  void title;
  const name = process.env.CHECK!;
  console.log(`${name}: ${await checks[name]()}`);
  Deno.exit(0);
}
