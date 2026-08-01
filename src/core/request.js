const axios = require("axios");

const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36"
];

const ACCEPT_LANGUAGES = [
  "en-US,en;q=0.9,ar-EG;q=0.8,ar;q=0.7",
  "ar-EG,ar;q=0.9,en-US;q=0.8,en;q=0.7",
  "en-GB,en;q=0.9",
  "ar,en-US;q=0.9,en;q=0.8"
];

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function randomDelay(minMs = 80, maxMs = 420) {
  const span = Math.max(maxMs - minMs, 0);
  return minMs + Math.floor(Math.random() * span);
}

function buildRotatedHeaders(extra = {}) {
  return {
    "User-Agent": pickRandom(USER_AGENTS),
    Accept: "application/json, text/plain, */*",
    "Accept-Language": pickRandom(ACCEPT_LANGUAGES),
    "Accept-Encoding": "gzip, deflate, br",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
    Connection: "keep-alive",
    ...extra
  };
}

function createRotatedClient(baseConfig = {}) {
  return axios.create({
    timeout: baseConfig.timeout || 22000,
    ...baseConfig
  });
}

async function get(url, config = {}) {
  await new Promise(r => setTimeout(r, randomDelay()));

  const client = createRotatedClient(config);
  const response = await client.get(url, {
    ...config,
    headers: buildRotatedHeaders(config.headers || {})
  });

  return response.data;
}

async function post(url, body, config = {}) {
  await new Promise(r => setTimeout(r, randomDelay()));

  const client = createRotatedClient(config);
  const response = await client.post(url, body, {
    ...config,
    headers: buildRotatedHeaders({
      "Content-Type": "application/json",
      ...(config.headers || {})
    })
  });

  return response;
}

async function getRaw(url, config = {}) {
  await new Promise(r => setTimeout(r, randomDelay()));

  const client = createRotatedClient(config);
  return client.get(url, {
    ...config,
    headers: buildRotatedHeaders(config.headers || {})
  });
}

async function postRaw(url, body, config = {}) {
  await new Promise(r => setTimeout(r, randomDelay()));

  const client = createRotatedClient(config);
  return client.post(url, body, {
    ...config,
    headers: buildRotatedHeaders({
      "Content-Type": "application/json",
      ...(config.headers || {})
    })
  });
}

module.exports = {
  get,
  post,
  getRaw,
  postRaw,
  buildRotatedHeaders,
  randomDelay,
  createRotatedClient
};
