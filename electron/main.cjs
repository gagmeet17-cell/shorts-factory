const { app, BrowserWindow, dialog } = require("electron");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

function waitForUrl(url, timeoutMs = 45000) {
  const started = Date.now();

  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });

      req.on("error", () => {
        if (Date.now() - started > timeoutMs) {
          reject(new Error("Shorts Factory took too long to start."));
          return;
        }
        setTimeout(attempt, 500);
      });
    };

    attempt();
  });
}

function resourcePath(...parts) {
  const root = app.isPackaged
    ? process.resourcesPath
    : path.join(__dirname, "..");
  return path.join(root, ...parts);
}

async function startNextServer() {
  const port = await getFreePort();
  const dataDir = path.join(app.getPath("userData"), "data");
  const standaloneDir = resourcePath(".next", "standalone");

  process.env.NODE_ENV = "production";
  process.env.PORT = String(port);
  process.env.HOSTNAME = "127.0.0.1";
  process.env.SHORTS_FACTORY_DATA_DIR = dataDir;
  process.env.FFMPEG_PATH = resourcePath("bin", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
  process.env.FFPROBE_PATH = resourcePath("bin", process.platform === "win32" ? "ffprobe.exe" : "ffprobe");

  process.chdir(standaloneDir);
  require(path.join(standaloneDir, "server.js"));

  const url = `http://127.0.0.1:${port}`;
  await waitForUrl(url);
  return url;
}

function createWindow(url) {
  const win = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    title: "Shorts Factory",
    autoHideMenuBar: true,
    backgroundColor: "#f7f5ef",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadURL(url);
}

app.whenReady().then(async () => {
  try {
    const url = await startNextServer();
    createWindow(url);
  } catch (error) {
    dialog.showErrorBox(
      "Shorts Factory could not start",
      error instanceof Error ? error.message : String(error),
    );
    app.quit();
  }
});

app.on("window-all-closed", () => {
  app.quit();
});
