const { exec, spawn } = require("child_process");
const net = require("net");
const path = require("path");

const IS_WIN = process.platform === "win32";
const PORT = 5000;
let ghostProcessPid = null;
let ghostWindowTitle = null;

function getProjectRoot() {
  return path.resolve(__dirname, "..", "..");
}

function isPortInUse(port) {
  return new Promise(resolve => {
    const tester = net.createServer()
      .once("error", () => resolve(true))
      .once("listening", () => tester.close(() => resolve(false)))
      .listen(port, "127.0.0.1");
  });
}

function waitForPort(port, timeoutMs = 15000) {
  const started = Date.now();
  return new Promise(resolve => {
    const poll = async () => {
      if (Date.now() - started > timeoutMs) {
        resolve(false);
        return;
      }
      const inUse = await isPortInUse(port);
      if (inUse) {
        resolve(true);
        return;
      }
      setTimeout(poll, 400);
    };
    poll();
  });
}

function spawnHiddenServer() {
  return new Promise(async (resolve, reject) => {
    const alreadyRunning = await isPortInUse(PORT);
    if (alreadyRunning) {
      resolve({ pid: null, mode: "already-running", port: PORT });
      return;
    }

    const serverPath = path.join(getProjectRoot(), "server.js");
    const nodeBin = process.execPath;
    const projectRoot = getProjectRoot();

    if (IS_WIN) {
      ghostWindowTitle = `SDE_GHOST_${Date.now()}`;
      const batPath = path.join(projectRoot, "SystemServer.bat");
      const cmd = `start "${ghostWindowTitle}" /MIN cmd /c "cd /d "${projectRoot}" && "${nodeBin}" "${serverPath}""`;

      exec(cmd, { windowsHide: true, cwd: projectRoot }, async err => {
        if (err) {
          reject(err);
          return;
        }
        const ready = await waitForPort(PORT, 20000);
        if (!ready) {
          reject(new Error(`Server did not bind to port ${PORT} within timeout`));
          return;
        }
        resolve({ pid: ghostProcessPid, mode: "hidden-cmd", title: ghostWindowTitle, port: PORT });
      });
    } else {
      const child = spawn(nodeBin, [serverPath], {
        detached: true,
        stdio: "ignore",
        cwd: projectRoot,
        env: { ...process.env, GHOST_AUTO_SHUTDOWN: "1" }
      });
      child.unref();
      ghostProcessPid = child.pid;

      const ready = await waitForPort(PORT, 20000);
      if (!ready) {
        reject(new Error(`Server did not bind to port ${PORT} within timeout`));
        return;
      }
      resolve({ pid: ghostProcessPid, mode: "detached", port: PORT });
    }
  });
}

function killGhostProcess(force = true) {
  return new Promise(resolve => {
    if (IS_WIN && ghostWindowTitle) {
      const killCmd = force
        ? `taskkill /FI "WINDOWTITLE eq ${ghostWindowTitle}*" /T /F`
        : `taskkill /FI "WINDOWTITLE eq ${ghostWindowTitle}*" /T`;
      exec(killCmd, { windowsHide: true }, () => {
        ghostWindowTitle = null;
        ghostProcessPid = null;
        resolve({ killed: true, method: "window-title" });
      });
      return;
    }

    if (ghostProcessPid) {
      try {
        process.kill(ghostProcessPid, force ? "SIGKILL" : "SIGTERM");
      } catch (e) {
        /* already dead */
      }
      ghostProcessPid = null;
      resolve({ killed: true, method: "pid" });
      return;
    }

    if (IS_WIN) {
      exec('taskkill /FI "WINDOWTITLE eq SDE_GHOST_*" /T /F', { windowsHide: true }, () => {
        resolve({ killed: true, method: "pattern" });
      });
      return;
    }

    resolve({ killed: false });
  });
}

function scheduleGhostShutdown(delayMs = 1500) {
  setTimeout(async () => {
    await killGhostProcess(true);
    if (process.env.GHOST_AUTO_SHUTDOWN !== "0") {
      setTimeout(() => process.exit(0), 400);
    }
  }, delayMs);
}

module.exports = {
  spawnHiddenServer,
  killGhostProcess,
  scheduleGhostShutdown,
  isPortInUse,
  waitForPort,
  getGhostProcessPid: () => ghostProcessPid
};
