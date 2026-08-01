const { cleanText } = require("./clean");

function isValidUrl(url) {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  return /^https?:\/\/.+/i.test(trimmed) && trimmed.length > 10;
}

function isValidSku(sku, productId, handle) {
  const candidate = cleanText(String(sku || productId || handle || ""));
  return candidate.length >= 1;
}

function isValidTitle(title) {
  return cleanText(title || "").length >= 2;
}

function isValidPrice(value) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0;
}

/**
 * Enterprise audit gate — permissive enough to retain real catalog rows,
 * strict enough to reject structurally broken payloads.
 */
function auditNormalizedProduct(product) {
  const errors = [];

  if (!isValidTitle(product.title)) {
    errors.push("empty_title");
  }

  if (!isValidPrice(product.price)) {
    errors.push("invalid_promo_price");
  }

  if (product.compare_price != null && product.compare_price !== "" && !isValidPrice(product.compare_price)) {
    errors.push("invalid_regular_price");
  }

  const hasIdentity = isValidSku(product.sku, product.product_id, product.handle);
  const hasUrl = isValidUrl(product.product_url);

  if (!hasIdentity && !hasUrl) {
    errors.push("missing_identity");
  }

  if (!hasUrl && hasIdentity) {
    product.audit_warnings = [...(product.audit_warnings || []), "synthetic_url_pending"];
  }

  const hardReject = errors.some(e =>
    e === "empty_title" || e === "invalid_promo_price" || e === "missing_identity"
  );

  return {
    valid: !hardReject,
    errors,
    product: hardReject ? null : product
  };
}

function auditBatch(products) {
  const accepted = [];
  const rejected = [];

  for (const product of products) {
    const result = auditNormalizedProduct(product);
    if (result.valid) {
      accepted.push(result.product);
    } else {
      rejected.push({ product, errors: result.errors });
    }
  }

  return { accepted, rejected, rejectedCount: rejected.length };
}

module.exports = {
  auditNormalizedProduct,
  auditBatch,
  isValidUrl,
  isValidSku,
  isValidTitle,
  isValidPrice
};
