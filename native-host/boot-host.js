#!/usr/bin/env node
/**
 * Chrome Native Messaging host — spawns minimized Central Core Engine on port 5000.
 * Install: scripts\install-native-host.bat (run once as user)
 */
const { spawn, exec } = require("child_process");
const path = require("path");
const readline = require("readline");

const projectRoot = path.resolve(__dirname, "..");
const serverPath = path.join(projectRoot, "server.js");
const nodeBin = process.execPath;
const isWin = process.platform === "win32";

function writeMessage(obj) {
  const json = JSON.stringify(obj);
  const len = Buffer.byteLength(json, "utf8");
  const header = Buffer.alloc(4);
  header.writeUInt32LE(len, 0);
  process.stdout.write(header);
  process.stdout.write(json, "utf8");
}

function spawnMinimizedServer() {
  return new Promise((resolve, reject) => {
    if (isWin) {
      const title = `SDE_GHOST_${Date.now()}`;
      const cmd = `start "${title}" /MIN cmd /c "cd /d "${projectRoot}" && "${nodeBin}" "${serverPath}""`;
      exec(cmd, { windowsHide: true, cwd: projectRoot }, err => {
        if (err) reject(err);
        else resolve({ status: "spawned", title, port: 5000 });
      });
    } else {
      const child = spawn(nodeBin, [serverPath], {
        detached: true,
        stdio: "ignore",
        cwd: projectRoot
      });
      child.unref();
      resolve({ status: "spawned", pid: child.pid, port: 5000 });
    }
  });
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
let rawBuffer = Buffer.alloc(0);

process.stdin.on("readable", async () => {
  let chunk;
  while ((chunk = process.stdin.read()) !== null) {
    rawBuffer = Buffer.concat([rawBuffer, chunk]);

    while (rawBuffer.length >= 4) {
      const msgLen = rawBuffer.readUInt32LE(0);
      if (rawBuffer.length < 4 + msgLen) break;

      const jsonStr = rawBuffer.slice(4, 4 + msgLen).toString("utf8");
      rawBuffer = rawBuffer.slice(4 + msgLen);

      try {
        const msg = JSON.parse(jsonStr);
        if (msg.action === "boot") {
          const result = await spawnMinimizedServer();
          writeMessage({ success: true, ...result });
        } else {
          writeMessage({ success: false, error: "unknown_action" });
        }
      } catch (err) {
        writeMessage({ success: false, error: err.message });
      }
    }
  }
});

process.stdin.on("end", () => process.exit(0));
