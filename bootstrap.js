/**
 * Lightweight ghost bootstrap listener (port 5099).
 * Keeps a silent always-on hook so the extension can spawn the main server hidden.
 */
const express = require("express");
const cors = require("cors");
const { spawnHiddenServer } = require("./src/core/process-manager");

const app = express();
const BOOTSTRAP_PORT = 5099;

app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ online: true, port: BOOTSTRAP_PORT, role: "ghost-bootstrap" });
});

app.post("/spawn", async (req, res) => {
  try {
    await spawnHiddenServer();
    res.json({ status: "spawned", message: "Hidden server launch initiated on port 5000" });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
});

app.listen(BOOTSTRAP_PORT, () => {
  console.log(`[bootstrap] Ghost bootstrap active on port ${BOOTSTRAP_PORT}`);
});
