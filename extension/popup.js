const API_BASE = 'http://localhost:5000';

const NATIVE_HOST = 'com.smartdata.enterprise.boot';



const btnDownload = document.getElementById('btnDownload');

const btnBootServer = document.getElementById('btnBootServer');

const siteSelector = document.getElementById('siteSelector');

const catalogSelector = document.getElementById('catalogSelector');

const subCatalogGroup = document.getElementById('subCatalogGroup');

const subCatalogPanel = document.getElementById('subCatalogPanel');

const currencyRadios = document.getElementsByName('reportCurrency');

const productLimit = document.getElementById('productLimit');

const statusCard = document.getElementById('status');

const bufferBadge = document.getElementById('bufferBadge');

const progressContainer = document.getElementById('progressContainer');

const progressBar = document.getElementById('progressBar');

const btnReset = document.getElementById('btnReset');

const btnCopyApi = document.getElementById('btnCopyApi');



let statusInterval = null;

let activeSite = 'homzmart';

let selectedSubCatalog = 'all';

let activeCurrency = 'EGP';

let serverOnline = false;

let ghostSpawned = false;



const SITE_LABELS = {

  homzmart: 'Homzmart',

  kemitt: 'Kemitt',

  chichomz: 'Chichomz',

  vitrine: 'Vitrine',

  raneen: 'Raneen'

};



const FALLBACK_SUB_CATALOGS = {

  electronics: [

    { key: 'all', label: 'All Electronics — Master Deep Scan', icon: '⚡' },

    { key: 'smart_screens', label: 'Smart Screens & Televisions', icon: '📺' },

    { key: 'refrigerators', label: 'Refrigerators & Freezers', icon: '🧊' },

    { key: 'washing_machines', label: 'Washing Machines & Dryers', icon: '🫧' },

    { key: 'blenders', label: 'Blenders, Mixers & Food Processors', icon: '🥤' },

    { key: 'air_conditioners', label: 'Air Conditioners & Cooling', icon: '❄️' },

    { key: 'boilers', label: 'Water Heaters & Boilers', icon: '🔥' },

    { key: 'vacuum_cleaners', label: 'Vacuum Cleaners', icon: '🧹' },

    { key: 'small_appliances', label: 'Small Kitchen & Home Appliances', icon: '🔌' }

  ],

  furniture: [

    { key: 'all', label: 'All Furniture & Decor — Master Deep Scan', icon: '🛋️' },

    { key: 'tables', label: 'Tables & Dining Sets', icon: '🪑' },

    { key: 'cabinets', label: 'Cabinets, Wardrobes & Storage', icon: '🗄️' },

    { key: 'lighting', label: 'Lighting & Lamps', icon: '💡' },

    { key: 'beds', label: 'Beds & Mattresses', icon: '🛏️' },

    { key: 'mirrors', label: 'Mirrors & Wall Decor', icon: '🪞' },

    { key: 'sofas', label: 'Sofa Sets & Seating', icon: '🛋️' }

  ],

  fashion: [

    { key: 'all', label: 'All Fashion — Master Deep Scan', icon: '👔' },

    { key: 'clothing', label: 'Clothing & Apparel', icon: '👕' },

    { key: 'footwear', label: 'Footwear & Shoes', icon: '👟' },

    { key: 'bags', label: 'Bags & Accessories', icon: '👜' },

    { key: 'bedding', label: 'Bedding & Home Textiles', icon: '🛌' }

  ]

};



init();



async function init() {

  await bootCentralCoreEngine(false);

  await loadAvailableSites();

  await syncExtensionState();

  await refreshSubCatalogPanel();

  updateDeepScanUi();

}



async function apiFetch(path, options = {}, retries = 1) {

  let lastError = null;

  for (let i = 0; i <= retries; i++) {

    try {

      const response = await fetch(`${API_BASE}${path}`, options);

      return response;

    } catch (err) {

      lastError = err;

      if (i < retries) await sleep(600);

    }

  }

  throw lastError;

}



function sleep(ms) {

  return new Promise(resolve => setTimeout(resolve, ms));

}



function getSelectedCurrency() {

  for (const radio of currencyRadios) {

    if (radio.checked) return radio.value;

  }

  return 'EGP';

}



function sendNativeBoot() {

  return new Promise((resolve, reject) => {

    if (!chrome.runtime?.sendNativeMessage) {

      reject(new Error('Native messaging unavailable'));

      return;

    }

    chrome.runtime.sendNativeMessage(NATIVE_HOST, { action: 'boot' }, response => {

      if (chrome.runtime.lastError) {

        reject(new Error(chrome.runtime.lastError.message));

        return;

      }

      resolve(response);

    });

  });

}



async function launchMinimizedServer() {

  try {

    await sendNativeBoot();

    ghostSpawned = true;

    return true;

  } catch (nativeErr) {

    try {

      const spawnRes = await apiFetch('/api/server/spawn-ghost', { method: 'POST' }, 0);

      if (spawnRes.ok) {

        ghostSpawned = true;

        return true;

      }

    } catch (spawnErr) {

      /* server not reachable */

    }

  }

  return false;

}



async function waitForServerOnline(maxMs = 20000) {

  const started = Date.now();

  while (Date.now() - started < maxMs) {

    try {

      const res = await apiFetch('/api/server/health', {}, 0);

      if (res.ok) return true;

    } catch (e) {

      /* keep polling */

    }

    await sleep(500);

  }

  return false;

}



async function bootCentralCoreEngine(showFeedback = true) {

  if (showFeedback) {

    btnBootServer.disabled = true;

    btnBootServer.classList.remove('online');

    btnBootServer.innerHTML = '⚡ Booting Central Core Engine...';

  }



  try {

    const health = await apiFetch('/api/server/health', {}, 0);

    if (health.ok) {

      serverOnline = true;

      btnBootServer.disabled = false;

      btnBootServer.classList.add('online');

      btnBootServer.innerHTML = '✅ Central Core Engine Online';

      if (showFeedback) {

        statusCard.className = 'status-card';

        statusCard.innerText = '🟢 Central Core Engine verified on port 5000';

        btnDownload.disabled = false;

      }

      return true;

    }

  } catch (healthErr) {

    /* offline — spawn below */

  }



  if (showFeedback) {

    statusCard.className = 'status-card waiting';

    statusCard.innerText = '⚡ Launching minimized CMD terminal on port 5000...';

  }



  const launched = await launchMinimizedServer();

  const online = launched ? await waitForServerOnline(22000) : false;



  if (online) {

    try {

      await apiFetch('/api/server/boot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 2);

    } catch (bootErr) {

      /* health already confirmed */

    }



    serverOnline = true;

    btnBootServer.disabled = false;

    btnBootServer.classList.add('online');

    btnBootServer.innerHTML = '✅ Central Core Engine Online';



    if (showFeedback) {

      statusCard.className = 'status-card';

      statusCard.innerText = '🟢 Ghost CMD launched — expand from taskbar to view live crawl logs';

      btnDownload.disabled = false;

    }

    return true;

  }



  serverOnline = false;

  btnBootServer.disabled = false;

  btnBootServer.classList.remove('online');

  btnBootServer.innerHTML = '⚡ Boot Central Core Engine';



  if (showFeedback) {

    statusCard.className = 'status-card offline';

    statusCard.innerText = '❌ Boot failed — run scripts\\install-native-host.bat once, then retry';

    btnDownload.disabled = true;

  }



  return false;

}



btnBootServer.addEventListener('click', () => bootCentralCoreEngine(true));



async function loadAvailableSites() {

  try {

    const response = await apiFetch('/api/sites', {}, 2);

    const siteList = await response.json();



    siteSelector.innerHTML = '';

    siteList.forEach(entry => {

      const opt = document.createElement('option');

      opt.value = entry.key;

      opt.textContent = `${SITE_LABELS[entry.key] || entry.site} (${entry.platform})`;

      siteSelector.appendChild(opt);

    });



    const saved = await chrome.storage.local.get('selectedSite');

    if (saved.selectedSite && siteList.some(s => s.key === saved.selectedSite)) {

      siteSelector.value = saved.selectedSite;

    }

    activeSite = siteSelector.value;

  } catch (err) {

    siteSelector.innerHTML = `

      <option value="homzmart">Homzmart (homzmart)</option>

      <option value="kemitt">Kemitt (kemitt)</option>

      <option value="chichomz">Chichomz (shopify)</option>

      <option value="vitrine">Vitrine (shopify)</option>

      <option value="raneen">Raneen (magento)</option>

    `;

  }

}



siteSelector.addEventListener('change', () => {

  activeSite = siteSelector.value;

  chrome.storage.local.set({ selectedSite: activeSite });

});



catalogSelector.addEventListener('change', async () => {

  selectedSubCatalog = 'all';

  await refreshSubCatalogPanel();

  updateDeepScanUi();

  chrome.storage.local.set({ selectedCatalog: catalogSelector.value, selectedSubCatalog: 'all' });

});



function updateDeepScanUi() {

  const catalog = catalogSelector.value;

  const isDeepScan = catalog !== 'all';

  document.body.classList.toggle('deep-scan-active', isDeepScan);

  subCatalogGroup.classList.toggle('visible', isDeepScan);

}



function renderSubCatalogOptions(subCatalogs) {

  subCatalogPanel.innerHTML = '';

  subCatalogs.forEach(entry => {

    const row = document.createElement('label');

    row.className = 'sub-catalog-item' + (entry.key === selectedSubCatalog ? ' selected' : '');

    row.dataset.key = entry.key;



    const radio = document.createElement('input');

    radio.type = 'radio';

    radio.name = 'subCatalog';

    radio.value = entry.key;

    radio.checked = entry.key === selectedSubCatalog;



    const labelSpan = document.createElement('span');

    labelSpan.textContent = `${entry.icon || '📦'} ${entry.label}`;



    row.appendChild(radio);

    row.appendChild(labelSpan);



    row.addEventListener('click', () => {

      selectedSubCatalog = entry.key;

      subCatalogPanel.querySelectorAll('.sub-catalog-item').forEach(el => {

        el.classList.toggle('selected', el.dataset.key === selectedSubCatalog);

        el.querySelector('input').checked = el.dataset.key === selectedSubCatalog;

      });

      chrome.storage.local.set({ selectedSubCatalog });

    });



    subCatalogPanel.appendChild(row);

  });

}



async function refreshSubCatalogPanel() {

  const catalog = catalogSelector.value;

  if (catalog === 'all') {

    subCatalogGroup.classList.remove('visible');

    selectedSubCatalog = 'all';

    return;

  }



  subCatalogGroup.classList.add('visible');



  const saved = await chrome.storage.local.get(['selectedCatalog', 'selectedSubCatalog']);

  if (saved.selectedCatalog === catalog && saved.selectedSubCatalog) {

    selectedSubCatalog = saved.selectedSubCatalog;

  } else {

    selectedSubCatalog = 'all';

  }



  try {

    const response = await apiFetch(`/api/catalog/subcatalogs?catalog=${encodeURIComponent(catalog)}`, {}, 1);

    const payload = await response.json();

    renderSubCatalogOptions(payload.subCatalogs || FALLBACK_SUB_CATALOGS[catalog] || []);

  } catch (err) {

    renderSubCatalogOptions(FALLBACK_SUB_CATALOGS[catalog] || []);

  }

}



function updateBufferBadge(state) {

  if (!bufferBadge) return;

  const count = state.bufferCount || 0;

  const rejected = state.auditRejected || 0;

  const paused = state.networkPaused;



  bufferBadge.style.display = 'inline-flex';

  bufferBadge.className = 'buffer-badge' + (paused ? ' paused' : '');

  bufferBadge.innerText = paused

    ? `⏸ Buffer: ${count} items (network hold)`

    : `Buffer Count: ${count} items${rejected ? ` | Audit: -${rejected}` : ''}`;

}



async function syncExtensionState() {

  try {

    const online = await bootCentralCoreEngine(false);

    if (!online) {

      bufferBadge.style.display = 'none';

      return;

    }



    const response = await apiFetch('/api/progress', {}, 1);

    const state = await response.json();



    if (state.percent > 0 && state.percent < 100) {

      setUiRunningState(state.message, state.percent, state);

      trackLiveProgress();

    } else {

      setUiReadyState();

      if (state.percent >= 100 && state.bufferCount > 0) {

        updateBufferBadge(state);

      } else {

        bufferBadge.style.display = 'none';

      }

    }

  } catch (error) {

    statusCard.className = 'status-card offline';

    statusCard.innerText = '❌ Core Backend Offline — click ⚡ Boot Central Core Engine';

    btnDownload.disabled = true;

    bufferBadge.style.display = 'none';

  }

}



function setUiRunningState(msg, pct, state = {}) {

  btnDownload.disabled = true;

  btnDownload.style.background = '#ced4da';

  btnDownload.style.color = '#6c757d';

  btnDownload.style.cursor = 'not-allowed';

  btnDownload.innerHTML = '<span>Deep Scanning Scope...</span>';



  siteSelector.disabled = true;

  catalogSelector.disabled = true;

  productLimit.disabled = true;

  btnBootServer.disabled = true;

  subCatalogPanel.querySelectorAll('input').forEach(el => { el.disabled = true; });



  progressContainer.style.display = 'block';

  progressBar.style.width = `${pct}%`;



  statusCard.style.backgroundColor = '#fff3e0';

  statusCard.style.color = '#ef6c00';

  statusCard.style.borderColor = '#ffe0b2';

  statusCard.className = 'status-card waiting';

  statusCard.innerText = `${msg} (${pct}%)`;



  updateBufferBadge(state);

}



function setUiReadyState() {

  btnDownload.disabled = !serverOnline;

  btnDownload.style.background = 'linear-gradient(135deg, #1b365d 0%, #11223b 100%)';

  btnDownload.style.color = 'white';

  btnDownload.style.cursor = serverOnline ? 'pointer' : 'not-allowed';

  btnDownload.style.boxShadow = '0 4px 12px rgba(27, 54, 93, 0.3)';

  btnDownload.innerHTML = '<span>Generate Automated Report</span>';



  siteSelector.disabled = false;

  catalogSelector.disabled = false;

  productLimit.disabled = false;

  btnBootServer.disabled = false;

  subCatalogPanel.querySelectorAll('input').forEach(el => { el.disabled = false; });



  progressContainer.style.display = 'none';

  progressBar.style.width = '0%';



  if (serverOnline) {

    statusCard.className = 'status-card';

    statusCard.style.backgroundColor = '#e8f5e9';

    statusCard.style.color = '#2e7d32';

    statusCard.style.borderColor = '#c8e6c9';

    statusCard.innerText = '🟢 Operational Core Ready for Matrix Extraction';

  }

}



btnDownload.addEventListener('click', async () => {

  if (btnDownload.disabled) return;



  activeCurrency = getSelectedCurrency();

  activeSite = siteSelector.value;

  const catalog = catalogSelector.value;

  const subCatalog = catalog === 'all' ? 'all' : selectedSubCatalog;



  setUiRunningState(`Initializing ${SITE_LABELS[activeSite] || activeSite} pipeline...`, 5, { bufferCount: 0 });



  let finalLimit = parseInt(productLimit.value, 10) || 25000;

  if (catalog !== 'all') finalLimit = 999999;



  try {

    await apiFetch('/api/scrape', {

      method: 'POST',

      headers: { 'Content-Type': 'application/json' },

      body: JSON.stringify({

        site: activeSite,

        catalog,

        subCatalog,

        currency: activeCurrency,

        limit: finalLimit,

        ghostMode: ghostSpawned

      })

    }, 2);



    trackLiveProgress(catalog, subCatalog, activeCurrency);

  } catch (err) {

    syncExtensionState();

  }

});



async function shutdownGhostSession() {

  if (!ghostSpawned) return;

  try {

    await apiFetch('/api/server/shutdown-ghost', { method: 'POST' }, 1);

  } catch (e) {

    /* ignore */

  }

  ghostSpawned = false;

}



function trackLiveProgress(catalog, subCatalog, currency) {

  if (statusInterval) clearInterval(statusInterval);



  statusInterval = setInterval(async () => {

    try {

      const response = await apiFetch('/api/progress', {}, 1);

      const state = await response.json();



      setUiRunningState(state.message, state.percent, state);



      if (state.percent >= 100) {

        clearInterval(statusInterval);

        statusInterval = null;



        updateBufferBadge(state);

        statusCard.innerText = `⏳ Matrix Captured (${state.bufferCount} rows)! Opening Save Window...`;



        const uniqueBuster = Date.now();

        const siteLabel = SITE_LABELS[activeSite] || activeSite;

        const resolvedCatalog = catalog || catalogSelector.value;

        const resolvedSub = subCatalog || selectedSubCatalog;

        const resolvedCurrency = currency || getSelectedCurrency();

        const catalogLabel = resolvedSub && resolvedSub !== 'all'

          ? `${resolvedCatalog}_${resolvedSub}`

          : resolvedCatalog;



        setTimeout(() => {

          chrome.downloads.download({

            url: `${API_BASE}/api/download?cb=${uniqueBuster}&site=${encodeURIComponent(activeSite)}&catalog=${encodeURIComponent(resolvedCatalog)}&subCatalog=${encodeURIComponent(resolvedSub)}&currency=${encodeURIComponent(resolvedCurrency)}`,

            filename: `${siteLabel}_${catalogLabel}_${resolvedCurrency}_Report_${uniqueBuster}.xlsx`,

            saveAs: true

          }, async () => {

            await shutdownGhostSession();

            setUiReadyState();

          });

        }, 1200);

      }

    } catch (err) {

      clearInterval(statusInterval);

      setUiReadyState();

    }

  }, 350);

}



btnReset.addEventListener('click', () => {

  if (statusInterval) clearInterval(statusInterval);

  bufferBadge.style.display = 'none';

  apiFetch('/api/progress/reset', { method: 'POST' }, 1)

    .then(() => syncExtensionState())

    .catch(() => syncExtensionState());

});



btnCopyApi.addEventListener('click', () => {

  const catalog = catalogSelector.value;

  const subCatalog = catalog === 'all' ? 'all' : selectedSubCatalog;

  const currency = getSelectedCurrency();

  navigator.clipboard.writeText(

    `${API_BASE}/api/download?site=${activeSite}&catalog=${catalog}&subCatalog=${subCatalog}&currency=${currency}`

  );

  alert('Stream URL copied to clipboard!');

});

