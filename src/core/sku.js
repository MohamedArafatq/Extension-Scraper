const SITE_SKU_PREFIX = {
  homzmart: "HOMZMART",
  kemitt: "KEMITT",
  chichomz: "CHICHOMZ",
  vitrine: "VITRINE",
  raneen: "RANEEN"
};

const CATALOG_CODES = {
  all: "ALL",
  furniture: "FUR",
  electronics: "ELC",
  fashion: "FSH"
};

function generatePlatformSku(product, index, site, catalog) {
  if (product.sku) return product.sku;

  const prefix = SITE_SKU_PREFIX[site] || (site || "ITEM").toUpperCase().slice(0, 8);
  const catCode = CATALOG_CODES[catalog] || "ALL";
  const serialNum = String(index + 1).padStart(6, "0");
  return `${prefix}-${catCode}-1${serialNum.slice(2)}`;
}

module.exports = {
  generatePlatformSku,
  SITE_SKU_PREFIX,
  CATALOG_CODES
};
