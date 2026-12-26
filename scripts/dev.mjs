import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { backupRequest } from "./backups.mjs";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const port = Number(process.env.PORT || 5173);
const host = "127.0.0.1";
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === "/api/backup") return await backupRequest(req, res, port);
    if (!["GET", "HEAD"].includes(req.method)) {
      res.writeHead(405, { Allow: "GET, HEAD" });
      return res.end();
    }
    const request = new URL(req.url, "http://127.0.0.1");
    const decoded = decodeURIComponent(request.pathname);
    if (decoded.includes("\\") || decoded.includes("\0")) throw new Error("Invalid path");
    let file = path.resolve(root, "." + decoded);
    if (file !== path.resolve(root) && !file.startsWith(root)) {
      res.writeHead(403);
      return res.end("Forbidden");
    }
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
    const body = await readFile(file);
    res.writeHead(200, {
      "Content-Type": types[path.extname(file)] || "application/octet-stream",
      "Content-Length": body.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
});
server.on("error", (error) => {
  console.error(
    error.code === "EADDRINUSE"
      ? "Port " + port + " is already in use. Close the other server or set PORT."
      : error.message,
  );
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log("Life Quest is running at http://" + host + ":" + port);
  console.log("Open that URL in your browser. Refresh after editing. Press Ctrl+C to stop.");
});
