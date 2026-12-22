import { health } from "./db/health";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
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
    const content = await readFile(
      new URL("./dist" + pathname, import.meta.url),
    );
    res.setHeader("Content-Type", types[extname(pathname)]);
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if (range) {
      const from = Number(range[1]),
        to = Math.min(
          content.length - 1,
          Number(range[2] || content.length - 1),
        );
      if (to < from) {
        res.writeHead(416).end();
        return;
      }
      res.writeHead(206, {
        "Content-Range": "bytes " + from + "-" + to + "/" + content.length,
        "Content-Length": to - from + 1,
      });
      res.end(content.subarray(from, to + 1));
      return;
    }
    res.writeHead(200, {
      "Content-Length": content.length,
      "Accept-Ranges": "bytes",
    });
    res.end(content);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(port, process.env.HOST || "127.0.0.1", () =>
  console.log("StayDesk listening on port " + port),
);
