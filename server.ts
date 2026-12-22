import { health } from "./db/health";
import { createServer } from "node:http";
import { stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { byteRange } from "./server/range";
import { extname } from "node:path";
import { connect } from "./db/sqlite";
import { endpoint } from "./agent/api";

const port = Number(process.env.PORT || 8080);
const db = connect(process.env.STAYDESK_DB || "staydesk.db");
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), geolocation=(), microphone=(self)",
    );
    res.setHeader("Cache-Control", "no-store");
    if (
      url.pathname === "/healthz" &&
      ["GET", "HEAD"].includes(req.method || "")
    ) {
      const result = health(db.sqlite);
      res.writeHead(result.status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(req.method === "HEAD" ? undefined : JSON.stringify(result.body));
      return;
    }
    if (url.pathname === "/api/desk" && req.method === "POST") {
      let size = 0;
      const chunks: Buffer[] = [];
      for await (const buf of req) {
        size += buf.length;
        chunks.push(buf);
        if (size > 4096) {
          res.writeHead(413).end();
          return;
        }
      }
      const headers = {
        "Content-Type": req.headers["content-type"] || "",
        "sec-fetch-site": String(req.headers["sec-fetch-site"] || ""),
      };
      const answer = await endpoint(
        new Request(url, {
          method: "POST",
          headers,
          body: Buffer.concat(chunks),
        }),
        db,
        {
          OPENAI_API_KEY: process.env.OPENAI_API_KEY,
          LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY,
          LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET,
          LIVEKIT_URL: process.env.LIVEKIT_URL,
        },
      );
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      res.end(await answer.text());
      return;
    }
    const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
    if (
      !["GET", "HEAD"].includes(req.method || "") ||
      !/^\/(assets\/)?[\w.-]+$/.test(pathname) ||
      !types[extname(pathname)]
    ) {
      res.writeHead(404).end();
      return;
    }
    const file = new URL("./dist" + pathname, import.meta.url);
    const { size } = await stat(file);
    const range =
      req.method === "HEAD" ? undefined : byteRange(req.headers.range, size);
    res.setHeader("Accept-Ranges", "bytes");
    if (range === null) {
      res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
      return;
    }
    const { start, end } = range || { start: 0, end: size - 1 };
    res.setHeader(
      "Cache-Control",
      pathname.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    );
    res.setHeader("Content-Type", types[extname(pathname)]);
    res.setHeader("Content-Length", end - start + 1);
    if (range)
      res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
    res.writeHead(range ? 206 : 200);
    if (req.method === "HEAD" || size === 0) {
      res.end();
      return;
    }
    await pipeline(createReadStream(file, { start, end }), res);
  } catch (error) {
    if (res.headersSent || res.destroyed) return;
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    res.writeHead(missing ? 404 : 500).end();
  }
});
const host = process.env.HOST || (process.env.RENDER ? "0.0.0.0" : "127.0.0.1");
server.listen(port, host, () =>
  console.log("StayDesk listening on port " + port),
);

let draining = false;
function shutdown() {
  if (draining) return;
  draining = true;
  const deadline = setTimeout(() => server.closeAllConnections(), 20000);
  deadline.unref();
  server.close(() => {
    clearTimeout(deadline);
    db.sqlite.close();
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
