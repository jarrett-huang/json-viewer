const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const staticRoot = path.join(process.cwd(), ".next/static");
const files = fs
  .readdirSync(staticRoot, { recursive: true })
  .filter(
    (file) =>
      fs.statSync(path.join(staticRoot, file)).isFile() &&
      !file.endsWith(".map") &&
      !file.split(path.sep).includes("api") &&
      !/route-[^/]+\.js$/.test(file)
  )
  .map((file) => "/_next/static/" + file.split(path.sep).join("/"));
const icons = [
  "/site.webmanifest",
  "/android-chrome-192x192.png",
  "/android-chrome-256x256.png",
  "/android-chrome-512x512.png",
  "/maskable-icon-512x512.png",
  "/apple-touch-icon.png",
];
const template = fs.readFileSync("scripts/service-worker.js", "utf8");
const version = crypto
  .createHash("sha256")
  .update(template)
  .update(JSON.stringify([...files.sort(), ...icons]))
  .update(fs.readFileSync(".next/BUILD_ID", "utf8"))
  .digest("hex")
  .slice(0, 16);
fs.writeFileSync(
  "public/sw.js",
  template
    .replace("__PWA_VERSION__", JSON.stringify(version))
    .replace("__PWA_ASSETS__", JSON.stringify([...files.sort(), ...icons]))
);
console.log(`Generated PWA worker ${version} (${files.length} static assets)`);
