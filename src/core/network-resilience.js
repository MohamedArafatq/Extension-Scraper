const dns = require("dns").promises;
const axios = require("axios");

const PROBE_HOSTS = ["1.1.1.1", "8.8.8.8", "google.com"];
const PROBE_TIMEOUT_MS = 4000;
const OFFLINE_POLL_MS = 2500;
const MAX_OFFLINE_WAIT_MS = 600000;

function isNetworkError(error) {
  if (!error) return false;
  const code = error.code || "";
  const msg = (error.message || "").toLowerCase();
  return (
    code === "ECONNRESET" ||
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "EAI_AGAIN" ||
    code === "ETIMEDOUT" ||
    code === "ENETUNREACH" ||
    msg.includes("network") ||
    msg.includes("timeout") ||
    msg.includes("socket hang up")
  );
}

async function probeConnectivity() {
  for (const host of PROBE_HOSTS) {
    try {
      if (/^\d/.test(host)) {
        await axios.get(`http://${host}`, { timeout: PROBE_TIMEOUT_MS, validateStatus: () => true });
      } else {
        await dns.lookup(host);
      }
      return true;
    } catch (e) {
      /* try next probe */
    }
  }
  return false;
}

async function waitForNetworkRecovery(onWaiting, isAborted) {
  const started = Date.now();

  while (Date.now() - started < MAX_OFFLINE_WAIT_MS) {
    if (typeof isAborted === "function" && isAborted()) {
      throw new Error("Crawl aborted during network recovery wait");
    }

    const online = await probeConnectivity();
    if (online) {
      return true;
    }

    if (typeof onWaiting === "function") {
      onWaiting(Math.floor((Date.now() - started) / 1000));
    }

    await new Promise(r => setTimeout(r, OFFLINE_POLL_MS));
  }

  throw new Error("Network recovery timeout exceeded");
}

async function resilientRequest(requestFn, options = {}) {
  const {
    onOffline,
    onResume,
    isAborted,
    maxRetries = 12
  } = options;

  let attempt = 0;

  while (attempt <= maxRetries) {
    if (typeof isAborted === "function" && isAborted()) {
      throw new Error("Request aborted");
    }

    try {
      const result = await requestFn();
      if (typeof onResume === "function" && attempt > 0) {
        onResume(attempt);
      }
      return result;
    } catch (error) {
      if (!isNetworkError(error)) {
        throw error;
      }

      attempt++;

      if (typeof onOffline === "function") {
        onOffline(error, attempt);
      }

      await waitForNetworkRecovery(
        seconds => {
          if (typeof onOffline === "function") {
            onOffline(error, attempt, seconds);
          }
        },
        isAborted
      );
    }
  }

  throw new Error("Network request failed after maximum recovery attempts");
}

module.exports = {
  isNetworkError,
  probeConnectivity,
  waitForNetworkRecovery,
  resilientRequest
};
