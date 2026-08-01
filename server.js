const express = require("express");
const cors = require("cors");
const { exec } = require("child_process");
const path = require("path");

const sites = require("./src/sites");
const { createScraper } = require("./src/core/scraper.factory");
const { normalizeProduct } = require("./src/core/normalize");
const {
  filterCategoriesByCatalog,
  filterProductByCatalog,
  getSubCatalogsForMaster
} = require("./src/core/catalog-filter");
const { DedupPool } = require("./src/core/dedup");
const { streamPremiumExcel } = require("./src/core/exporter");
const { resilientRequest, isNetworkError } = require("./src/core/network-resilience");
const { spawnHiddenServer, scheduleGhostShutdown, killGhostProcess, isPortInUse } = require("./src/core/process-manager");

const app = express();
const PORT = 5000;
const CATEGORY_CONCURRENCY = 3;
const PAGE_FETCH_DELAY_MS = 35;
const MAX_PAGES_PER_CATEGORY = 2000;
const CONSECUTIVE_EMPTY_LIMIT = 3;
const GHOST_AUTO_SHUTDOWN = process.env.GHOST_AUTO_SHUTDOWN !== "0";

const serverBootTime = Date.now();

app.use(cors());
app.use(express.json());

let currentProgress = {
  percent: 0,
  message: "Ready",
  bufferCount: 0,
  auditRejected: 0,
  networkPaused: false,
  sector: null,
  page: null
};
let latestProductsBuffer = [];
let currentCatalogName = "all";
let currentSubCatalogName = "all";
let currentSiteName = "homzmart";
let currentCurrency = "EGP";
let isAborted = false;
let activeCrawlSessionId = 0;
let auditRejectedTotal = 0;
let exportDelivered = false;
let ghostSessionActive = false;

function liveLog(message) {
  const ts = new Date().toISOString().slice(11, 19);
  console.log(`[${ts}] ${message}`);
}

function liveError(message) {
  const ts = new Date().toISOString().slice(11, 19);
  console.error(`[${ts}] ❌ ${message}`);
}

function isSessionActive(sessionId) {
  return sessionId === activeCrawlSessionId && !isAborted;
}

function updateProgress(patch) {
  currentProgress = { ...currentProgress, ...patch };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let index = 0;

  async function runner() {
    while (index < items.length) {
      if (isAborted) break;
      const currentIndex = index++;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => runner()));
  return results;
}

async function fetchProductsPageResilient(scraper, currentCat, page, sessionId) {
  return resilientRequest(
    async () => {
      if (currentCat.slug === "__all__") {
        if (typeof scraper.getProductsPage === "function") {
          return scraper.getProductsPage({ slug: "__all__", name: "All" }, page);
        }
        const items = await scraper.getProducts();
        return { items: items || [], totalPages: 1, currentPage: 1, hasMore: false };
      }

      if (typeof scraper.getProductsPage === "function") {
        return scraper.getProductsPage(currentCat, page);
      }

      const items = await scraper.getProductsForCategory(currentCat);
      return { items: items || [], totalPages: 1, currentPage: 1, hasMore: false };
    },
    {
      isAborted: () => !isSessionActive(sessionId),
      onOffline: (_err, attempt, offlineSeconds) => {
        updateProgress({
          networkPaused: true,
          message: offlineSeconds
            ? `Network paused — holding buffer (${currentProgress.bufferCount} items) | offline ${offlineSeconds}s`
            : `Network drop detected — holding buffer (${currentProgress.bufferCount} items) | retry #${attempt}`
        });
      },
      onResume: attempt => {
        updateProgress({
          networkPaused: false,
          message: `Network recovered — resuming deep scan | retry #${attempt}`
        });
      }
    }
  );
}

async function exhaustCategoryPages(scraper, currentCat, sessionId, dedup, config, catalog, subCatalog, productLimit, allRawProducts, metrics) {
  let page = 1;
  let consecutiveEmpty = 0;
  let knownTotalPages = null;
  let sectorNewCount = 0;
  let pagesScanned = 0;

  liveLog(`▶ Sector: [${currentCat.name}] — exhaustive pagination scan initiated`);

  while (page <= MAX_PAGES_PER_CATEGORY) {
    if (!isSessionActive(sessionId)) break;
    if (allRawProducts.length >= productLimit) break;

    updateProgress({
      sector: currentCat.name,
      page,
      bufferCount: allRawProducts.length
    });

    try {
      const pageResult = await fetchProductsPageResilient(scraper, currentCat, page, sessionId);
      if (!isSessionActive(sessionId)) break;

      const items = pageResult.items || [];
      pagesScanned++;

      if (pageResult.totalPages) {
        knownTotalPages = pageResult.totalPages;
      }

      if (!items.length) {
        consecutiveEmpty++;
        const totalLabel = knownTotalPages ? `${page}/${knownTotalPages}` : `${page}`;
        liveLog(`    └─ [Page ${totalLabel}] Empty (${consecutiveEmpty}/${CONSECUTIVE_EMPTY_LIMIT}) | Sector: [${currentCat.name}]`);

        if (knownTotalPages && page < knownTotalPages) {
          page++;
          await sleep(PAGE_FETCH_DELAY_MS);
          continue;
        }

        if (consecutiveEmpty >= CONSECUTIVE_EMPTY_LIMIT) break;
        page++;
        await sleep(PAGE_FETCH_DELAY_MS);
        continue;
      }

      consecutiveEmpty = 0;
      let newItemsCount = 0;
      let filteredOutCount = 0;

      for (const item of items) {
        if (!isSessionActive(sessionId)) break;
        if (allRawProducts.length >= productLimit) break;

        const norm = normalizeProduct(item, config);

        if (!norm) {
          metrics.auditRejected++;
          auditRejectedTotal++;
          continue;
        }

        if (catalog !== "all" && !filterProductByCatalog(norm, catalog, subCatalog)) {
          filteredOutCount++;
          continue;
        }

        if (dedup.tryAdd(norm)) {
          allRawProducts.push(norm);
          newItemsCount++;
          sectorNewCount++;
        }
      }

      updateProgress({
        bufferCount: allRawProducts.length,
        auditRejected: auditRejectedTotal,
        networkPaused: false,
        message: `Deep Scan Page ${page}: Buffer ${allRawProducts.length} unique rows`
      });

      const totalLabel = knownTotalPages ? `${page}/${knownTotalPages}` : `${page}`;
      const filterNote = filteredOutCount > 0 ? ` | Filtered-out: ${filteredOutCount}` : "";
      liveLog(`    └─ [Page ${totalLabel}] +${newItemsCount} NEW | Pool: ${allRawProducts.length} | Audit rejected: ${metrics.auditRejected}${filterNote}`);

      if (knownTotalPages && page >= knownTotalPages) break;

      if (pageResult.hasMore === false && (!knownTotalPages || page >= knownTotalPages)) {
        if (items.length < (scraper.pageSize || scraper.pageLimit || 100)) break;
      }

      page++;
      await sleep(PAGE_FETCH_DELAY_MS);
    } catch (pageErr) {
      if (!isSessionActive(sessionId)) break;

      if (isNetworkError(pageErr)) {
        liveError(`Network fault page ${page} [${currentCat.name}] — will resume same page after recovery`);
        updateProgress({
          networkPaused: true,
          message: `Network fault — holding page ${page} for sector [${currentCat.name}]`
        });
        continue;
      }

      liveError(`Page ${page} fault in [${currentCat.name}]: ${pageErr.message}`);
      consecutiveEmpty++;
      page++;

      if (knownTotalPages && page > knownTotalPages) break;
      if (consecutiveEmpty >= CONSECUTIVE_EMPTY_LIMIT) break;
      await sleep(PAGE_FETCH_DELAY_MS * 2);
    }
  }

  liveLog(`◼ Sector complete: [${currentCat.name}] | +${sectorNewCount} unique | ${pagesScanned} pages`);
  return { sectorNewCount, pagesScanned };
}

app.get("/api/sites", (req, res) => {
  res.json(Object.entries(sites).map(([key, config]) => ({
    key,
    site: config.site,
    platform: config.platform
  })));
});

app.get("/api/catalog/subcatalogs", (req, res) => {
  const catalog = req.query.catalog || "all";
  if (!catalog || catalog === "all") {
    return res.json({ catalog, subCatalogs: [] });
  }
  res.json({ catalog, subCatalogs: getSubCatalogsForMaster(catalog) });
});

app.get("/api/server/health", (req, res) => {
  res.json({
    online: true,
    port: PORT,
    uptimeMs: Date.now() - serverBootTime,
    message: "Central Core Engine operational",
    activeSession: activeCrawlSessionId,
    isCrawling: currentProgress.percent > 0 && currentProgress.percent < 100,
    bufferCount: currentProgress.bufferCount,
    ghostSessionActive
  });
});

app.post("/api/server/boot", async (req, res) => {
  const { spawnIfOffline } = req.body || {};

  if (spawnIfOffline) {
    try {
      const inUse = await isPortInUse(PORT);
      if (!inUse) {
        await spawnHiddenServer();
        ghostSessionActive = true;
      }
    } catch (spawnErr) {
      return res.status(503).json({
        status: "offline",
        message: spawnErr.message,
        hint: "Run scripts\\install-native-host.bat once, then use Boot from extension"
      });
    }
  }

  res.json({
    status: "online",
    port: PORT,
    uptimeMs: Date.now() - serverBootTime,
    message: "⚡ Central Core Engine verified and persistent on port 5000",
    sites: Object.keys(sites),
    ready: currentProgress.percent === 0 || currentProgress.percent >= 100,
    bufferCount: currentProgress.bufferCount,
    currency: currentCurrency
  });
});

app.post("/api/server/spawn-ghost", async (req, res) => {
  try {
    ghostSessionActive = true;
    await spawnHiddenServer();
    res.json({ status: "spawned", message: "Ghost CMD server launch initiated (minimized)" });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
});

app.post("/api/server/shutdown-ghost", async (req, res) => {
  const result = await killGhostProcess(true);
  ghostSessionActive = false;
  res.json({ status: "shutdown", ...result });
});

app.post("/api/files/open", (req, res) => {
  const filePath = req.body?.path;
  if (!filePath) {
    return res.status(400).json({ error: "Missing file path" });
  }

  const safePath = path.normalize(filePath);
  if (process.platform === "win32") {
    exec(`start "" "${safePath}"`, { windowsHide: true }, err => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json({ opened: true, path: safePath });
    });
  } else {
    exec(`open "${safePath}"`, err => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json({ opened: true, path: safePath });
    });
  }
});

app.post("/api/scrape", async (req, res) => {
  const { catalog, subCatalog, limit, site: siteKey, ghostMode, currency } = req.body;
  const resolvedSiteKey = siteKey && sites[siteKey] ? siteKey : "homzmart";
  const config = sites[resolvedSiteKey];

  activeCrawlSessionId++;
  const sessionId = activeCrawlSessionId;

  currentSiteName = resolvedSiteKey;
  currentCatalogName = catalog || "all";
  currentSubCatalogName = subCatalog || "all";
  currentCurrency = String(currency || "EGP").toUpperCase() === "USD" ? "USD" : "EGP";
  isAborted = false;
  auditRejectedTotal = 0;
  exportDelivered = false;
  latestProductsBuffer = [];
  ghostSessionActive = ghostMode !== false;

  const scopeLabel = currentSubCatalogName !== "all"
    ? `${currentCatalogName}/${currentSubCatalogName}`
    : currentCatalogName;

  updateProgress({
    percent: 4,
    message: `Initializing ${config.site} enterprise pipeline...`,
    bufferCount: 0,
    auditRejected: 0,
    networkPaused: false,
    sector: null,
    page: null
  });

  liveLog("════════════════════════════════════════════════════════");
  liveLog(`🚀 ENTERPRISE CRAWL | Session #${sessionId} | Site: ${config.site} | Catalog: ${scopeLabel} | Currency: ${currentCurrency}`);
  liveLog("════════════════════════════════════════════════════════");

  (async () => {
    const dedup = new DedupPool();
    const metrics = { auditRejected: 0 };

    try {
      const scraper = createScraper(config);
      if (!isSessionActive(sessionId)) return;

      updateProgress({ percent: 12, message: `Querying ${config.site} leaf sector routing points...` });

      let targetCategories = [];

      if (typeof scraper.getCategoryList === "function") {
        const fullCategoryList = await resilientRequest(
          () => scraper.getCategoryList(),
          { isAborted: () => !isSessionActive(sessionId) }
        );
        if (!isSessionActive(sessionId)) return;

        targetCategories = filterCategoriesByCatalog(
          fullCategoryList,
          currentCatalogName,
          currentSubCatalogName
        );

        liveLog(`Category audit-filter [${scopeLabel}]: ${targetCategories.length}/${fullCategoryList.length} leaf sectors matched`);

        if (targetCategories.length === 0 && currentCatalogName !== "all") {
          updateProgress({
            percent: 100,
            message: `No categories matched catalog filter: ${scopeLabel}`,
            bufferCount: 0
          });
          latestProductsBuffer = [];
          return;
        }
      } else {
        targetCategories = [{ name: "All Products", slug: "__all__", productCount: null }];
      }

      const allRawProducts = [];
      const productLimit = limit || 999999;
      let totalPagesScanned = 0;
      let completedCount = 0;

      await runWithConcurrency(targetCategories, CATEGORY_CONCURRENCY, async currentCat => {
        if (!isSessionActive(sessionId)) return;
        if (allRawProducts.length >= productLimit) return;

        const result = await exhaustCategoryPages(
          scraper,
          currentCat,
          sessionId,
          dedup,
          config,
          currentCatalogName,
          currentSubCatalogName,
          productLimit,
          allRawProducts,
          metrics
        );

        completedCount++;
        totalPagesScanned += result.pagesScanned;

        updateProgress({
          percent: Math.min(15 + Math.floor((completedCount / Math.max(targetCategories.length, 1)) * 70), 84),
          message: `Deep Scan: ${allRawProducts.length} rows captured (${completedCount}/${targetCategories.length} sectors)...`,
          bufferCount: allRawProducts.length,
          auditRejected: auditRejectedTotal
        });
      });

      if (!isSessionActive(sessionId)) {
        liveLog("🛑 [ABORTED] Atomic cancellation token fired — crawl terminated.");
        updateProgress({ percent: 0, message: "Aborted — session reset", bufferCount: 0, networkPaused: false });
        latestProductsBuffer = [];
        return;
      }

      updateProgress({ percent: 85, message: "Running final deduplication & audit pass...", bufferCount: allRawProducts.length });

      const finalDedup = new DedupPool();
      latestProductsBuffer = [];
      for (const product of allRawProducts) {
        const audited = normalizeProduct(product, config) || product;
        if (audited && finalDedup.tryAdd(audited)) {
          latestProductsBuffer.push(audited);
        }
      }
      latestProductsBuffer = latestProductsBuffer.slice(0, productLimit);

      liveLog("════════════════════════════════════════════════════════");
      liveLog(`✅ FINALIZED | Session #${sessionId} | ${latestProductsBuffer.length} unique | ${totalPagesScanned} pages | Audit rejected: ${metrics.auditRejected}`);
      liveLog(`   Site: ${config.site} | Catalog: ${scopeLabel}`);
      liveLog("════════════════════════════════════════════════════════");

      updateProgress({
        percent: 100,
        message: `Report ready — ${latestProductsBuffer.length} enterprise-validated unique rows.`,
        bufferCount: latestProductsBuffer.length,
        auditRejected: auditRejectedTotal,
        networkPaused: false,
        sector: null,
        page: null
      });
    } catch (error) {
      if (!isSessionActive(sessionId)) return;
      liveError(`CRITICAL FAULT: ${error.message}`);
      updateProgress({
        percent: 100,
        message: `System error: ${error.message}`,
        bufferCount: latestProductsBuffer.length,
        networkPaused: false
      });
    }
  })();

  res.json({
    status: "processing",
    sessionId,
    site: resolvedSiteKey,
    platform: config.platform,
    catalog: currentCatalogName,
    subCatalog: currentSubCatalogName,
    currency: currentCurrency,
    ghostMode: ghostSessionActive
  });
});

app.get("/api/progress", (req, res) => res.json(currentProgress));

app.post("/api/progress/reset", (req, res) => {
  isAborted = true;
  activeCrawlSessionId++;
  latestProductsBuffer = [];
  auditRejectedTotal = 0;
  updateProgress({
    percent: 0,
    message: "Ready",
    bufferCount: 0,
    auditRejected: 0,
    networkPaused: false,
    sector: null,
    page: null
  });
  liveLog("🔄 [RESET] isAborted=true — all active async fetch threads will terminate immediately.");
  res.json({ status: "cleared", aborted: true, sessionId: activeCrawlSessionId });
});

app.get("/api/download", async (req, res) => {
  const site = req.query.site || currentSiteName;
  const catalog = req.query.catalog || currentCatalogName;
  const subCatalog = req.query.subCatalog || currentSubCatalogName;
  const currency = req.query.currency || currentCurrency;
  const catalogLabel = subCatalog && subCatalog !== "all" ? `${catalog}_${subCatalog}` : catalog;

  if (!latestProductsBuffer || latestProductsBuffer.length === 0) {
    return res.status(404).send("Report not generated yet.");
  }

  try {
    await streamPremiumExcel(latestProductsBuffer, site, catalogLabel, res, currency);
    exportDelivered = true;

    if (GHOST_AUTO_SHUTDOWN && ghostSessionActive && currentProgress.percent >= 100) {
      liveLog("👻 Ghost session complete — scheduling silent CMD shutdown...");
      scheduleGhostShutdown(1200);
    }
  } catch (err) {
    liveError(`Excel stream fault: ${err.message}`);
    if (!res.headersSent) {
      res.status(500).send("Excel generation failed.");
    }
  }
});

app.post("/api/server/shutdown", (req, res) => {
  res.json({ message: "Shutting down..." });
  setTimeout(() => process.exit(0), 800);
});

const server = app.listen(PORT, () => {
  liveLog(`⚡ Central backend active on port ${PORT}`);
  liveLog(`📡 Registered sites: ${Object.keys(sites).join(", ")}`);
});

server.on("error", err => {
  if (err.code === "EADDRINUSE") {
    liveError(`Port ${PORT} already in use — reuse existing instance or stop the conflicting process.`);
    process.exit(1);
  }
  liveError(`Server fault: ${err.message}`);
  process.exit(1);
});

module.exports = { app };
