const { getRaw, postRaw, randomDelay } = require("../core/request");

const DEFAULT_TIMEOUT_MS = 22000;
const MAX_PAGES_PER_SECTOR = 2000;
const CONSECUTIVE_EMPTY_LIMIT = 3;

class HomzmartAdapter {
  constructor(config) {
    this.config = config;
    this.pageSize = 100;
    this.requestTimeout = DEFAULT_TIMEOUT_MS;
  }

  async getCategories() {
    console.log("");
    console.log("Loading Categories from Homzmart Menu API...");
    console.log("");

    const response = await getRaw(this.config.menuApi, { timeout: this.requestTimeout });
    const categories = [];
    const seenKeys = new Set();

    function walk(items, depth = 0, parentPath = "") {
      if (!Array.isArray(items)) return;
      items.forEach(item => {
        const urlPath = item.url_path || "";
        const hasChildren = Array.isArray(item.children) && item.children.length > 0;

        if (urlPath.startsWith("/c/")) {
          const urlKey = urlPath.replace("/c/", "").replace(/^\/+/, "").replace(/\/+$/, "");
          if (urlKey && !seenKeys.has(urlKey)) {
            seenKeys.add(urlKey);
            categories.push({
              id: item.category_id || "",
              name: item.name || "",
              url: urlPath,
              urlKey,
              depth,
              parentPath,
              isLeaf: !hasChildren
            });
          }
        }

        if (hasChildren) {
          walk(item.children, depth + 1, urlPath);
        }
      });
    }

    walk(response.data?.menu?.items || []);

    const leaves = categories.filter(c => c.isLeaf);
    const pool = leaves.length ? leaves : categories;

    return pool.sort((a, b) => a.depth - b.depth || a.name.localeCompare(b.name));
  }

  async getCategoryList() {
    const raw = await this.getCategories();
    return raw.map(cat => ({
      name: cat.name || "",
      slug: cat.urlKey || "",
      productCount: null,
      isLeaf: cat.isLeaf
    }));
  }

  async getProductsForCategory(category) {
    return this.getCategoryProducts(category.slug);
  }

  resolvePageInfo(result, page, itemCount) {
    const apiTotalPages = Number(result?.page_info?.total_pages);
    const apiCurrentPage = Number(result?.page_info?.current_page);

    let totalPages = null;
    if (Number.isFinite(apiTotalPages) && apiTotalPages > 0) {
      totalPages = apiTotalPages;
    }

    const hasMore = totalPages
      ? page < totalPages
      : itemCount >= this.pageSize;

    return {
      totalPages,
      currentPage: Number.isFinite(apiCurrentPage) && apiCurrentPage > 0 ? apiCurrentPage : page,
      hasMore
    };
  }

  async getProductsPage(category, page) {
    await randomDelay(60, 380);

    const urlKey = category.slug;
    const response = await postRaw(
      this.config.productsApi,
      {
        currentPage: page,
        pageSize: this.pageSize,
        lang: "ar",
        filter: { url_key: [urlKey], stock_status: "1" },
        sort: "default"
      },
      { timeout: this.requestTimeout }
    );

    const result = response.data?.data?.products;
    const items = (result?.items || []).map(item => ({
      ...item,
      category: category.name || item.category || ""
    }));
    const pageInfo = this.resolvePageInfo(result, page, items.length);

    return {
      items,
      totalPages: pageInfo.totalPages,
      currentPage: pageInfo.currentPage,
      hasMore: pageInfo.hasMore
    };
  }

  async fetchPageWithRetry(category, page, retries = 3) {
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await this.getProductsPage(category, page);
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
        }
      }
    }
    throw lastError;
  }

  async getCategoryProducts(urlKey) {
    let page = 1;
    const products = [];
    const localSeenSkus = new Set();
    let consecutiveEmpty = 0;
    let knownTotalPages = null;

    while (page <= MAX_PAGES_PER_SECTOR) {
      try {
        const pageResult = await this.fetchPageWithRetry({ slug: urlKey }, page);
        const items = pageResult.items || [];

        if (pageResult.totalPages) {
          knownTotalPages = pageResult.totalPages;
        }

        if (!items.length) {
          consecutiveEmpty++;
          if (knownTotalPages && page < knownTotalPages) {
            page++;
            continue;
          }
          if (consecutiveEmpty >= CONSECUTIVE_EMPTY_LIMIT) break;
          page++;
          continue;
        }

        consecutiveEmpty = 0;

        items.forEach(item => {
          const itemSku = item.sku || item.id || item.url_key || "";
          if (itemSku && !localSeenSkus.has(itemSku)) {
            localSeenSkus.add(itemSku);
            products.push(item);
          } else if (!itemSku) {
            products.push(item);
          }
        });

        if (knownTotalPages && page >= knownTotalPages) break;

        if (!pageResult.hasMore && (!knownTotalPages || page >= knownTotalPages)) {
          if (items.length < this.pageSize) break;
        }

        page++;
      } catch (err) {
        console.error(`Page ${page} error for [${urlKey}]: ${err.message}`);
        consecutiveEmpty++;
        if (knownTotalPages && page > knownTotalPages) break;
        if (consecutiveEmpty >= CONSECUTIVE_EMPTY_LIMIT) break;
        if (page > MAX_PAGES_PER_SECTOR) break;
      }
    }

    return products;
  }

  async getProducts() {
    const categories = await this.getCategories();
    let allProducts = [];
    for (const category of categories) {
      try {
        const products = await this.getCategoryProducts(category.urlKey);
        allProducts.push(...products);
      } catch (e) {
        console.error(`Sector [${category.urlKey}] failed: ${e.message}`);
      }
    }
    return allProducts;
  }
}

module.exports = HomzmartAdapter;
