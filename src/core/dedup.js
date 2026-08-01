const { cleanText } = require("./clean");

function normalizeUrl(url) {
  return (url || "")
    .trim()
    .toLowerCase()
    .replace(/\/+$/, "")
    .replace(/\?.*$/, "")
    .replace(/#.*$/, "");
}

/**
 * Global deduplication pool — matches both product URL and clean title+price signature.
 */
class DedupPool {
  constructor() {
    this.seenUrls = new Set();
    this.seenSignatures = new Set();
    this.count = 0;
    this.duplicatesSkipped = 0;
  }

  signature(product) {
    const title = cleanText(product.title || "").toLowerCase().trim();
    const price = Number(product.price) || 0;
    return `${title}::${price.toFixed(2)}`;
  }

  isDuplicate(product) {
    const url = normalizeUrl(product.product_url);
    const sig = this.signature(product);

    if (url && this.seenUrls.has(url)) return true;
    if (sig && this.seenSignatures.has(sig)) return true;

    return false;
  }

  add(product) {
    const url = normalizeUrl(product.product_url);
    const sig = this.signature(product);

    if (url) this.seenUrls.add(url);
    if (sig) this.seenSignatures.add(sig);
    this.count++;
    return product;
  }

  tryAdd(product) {
    if (this.isDuplicate(product)) {
      this.duplicatesSkipped++;
      return false;
    }
    this.add(product);
    return true;
  }

  reset() {
    this.seenUrls.clear();
    this.seenSignatures.clear();
    this.count = 0;
    this.duplicatesSkipped = 0;
  }
}

module.exports = { DedupPool, normalizeUrl };
