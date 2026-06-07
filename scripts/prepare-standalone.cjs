const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const standalone = path.join(root, ".next", "standalone");
const staticSource = path.join(root, ".next", "static");
const staticTarget = path.join(standalone, ".next", "static");
const publicSource = path.join(root, "public");
const publicTarget = path.join(standalone, "public");

function copyIfExists(source, target) {
  if (!fs.existsSync(source)) {
    return;
  }

  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(source, target, { recursive: true });
}

if (!fs.existsSync(standalone)) {
  throw new Error("Standalone build was not found. Run npm run build first.");
}

copyIfExists(staticSource, staticTarget);
copyIfExists(publicSource, publicTarget);

for (const runtimeJunk of [
  ".venv",
  "dist",
  "electron",
  "exports",
  "launcher",
  "models",
  "samples",
  "scripts",
  "src",
  "uploads",
]) {
  fs.rmSync(path.join(standalone, runtimeJunk), { recursive: true, force: true });
}

console.log("Prepared Next standalone assets for desktop packaging.");
