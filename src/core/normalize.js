const { cleanText } = require("./clean");
const { auditNormalizedProduct } = require("./audit");
const { generatePlatformSku } = require("./sku");

function normalizeProduct(product, config) {
  let normalized;

  switch (config.platform) {
    case "shopify":
      normalized = normalizeShopify(product, config);
      break;
    case "magento":
      normalized = normalizeMagento(product, config);
      break;
    case "homzmart":
      normalized = normalizeHomzmart(product, config);
      break;
    case "kemitt":
      normalized = normalizeKemitt(product, config);
      break;
    default:
      normalized = product;
  }

  return finalizeNormalizedProduct(normalized, config);
}

function finalizeNormalizedProduct(product, config) {
  if (!product || typeof product !== "object") return null;

  const skuFallback = product.sku || product.product_id || product.handle || "";
  if (!product.sku && skuFallback) {
    product.sku = String(skuFallback);
  }

  if (!product.product_url && product.handle && config?.baseUrl) {
    if (config.platform === "shopify") {
      product.product_url = `${config.baseUrl}/products/${product.handle}`;
    } else if (config.platform === "homzmart") {
      product.product_url = `${config.baseUrl}/p/${product.handle}`;
    } else if (config.platform === "magento") {
      product.product_url = `${config.baseUrl}/${product.handle}`;
    } else if (config.platform === "kemitt" && product.product_id) {
      product.product_url = `${config.baseUrl}/en-eg/products/${product.product_id}`;
    }
  }

  if (!product.product_url && product.product_id && config?.baseUrl) {
    product.product_url = `${config.baseUrl}/product/${product.product_id}`;
  }

  product.price = Number(product.price) || 0;
  product.compare_price = Number(product.compare_price) || 0;
  product.audit_passed = false;
  product.audit_errors = [];

  const audit = auditNormalizedProduct(product);
  if (audit.valid) {
    product.audit_passed = true;
    return audit.product;
  }

  product.audit_errors = audit.errors;
  return null;
}

function normalizeShopify(product, config) {
  const variant = product.variants?.[0] || {};
  const price = Number(variant.price || 0);
  const comparePrice = Number(variant.compare_at_price || 0);
  const discountPercent = comparePrice > price
    ? Math.round(((comparePrice - price) / comparePrice) * 100)
    : 0;

  return {
    product_url: `${config.baseUrl}/products/${product.handle}`,
    site: config.site,
    platform: "shopify",
    product_id: product.id,
    sku: variant.sku || String(product.id || product.handle || ""),
    title: cleanText(product.title || ""),
    handle: product.handle || "",
    category: cleanText(product.product_type || ""),
    categories: cleanText(product.product_type || ""),
    price,
    compare_price: comparePrice,
    discount_percent: discountPercent,
    has_discount: discountPercent > 0,
    main_image: product.image?.src || product.images?.[0]?.src || "",
    images_count: product.images?.length || 0,
    gallery: product.images?.map(img => img.src).join(" | ") || "",
    description: cleanText(product.body_html || ""),
    stock_status: variant.available || false,
    scraped_at: new Date().toISOString()
  };
}

function normalizeMagento(product, config) {
  const price = Number(product?.price_range?.minimum_price?.final_price?.value || 0);
  const comparePrice = Number(product?.price_range?.minimum_price?.regular_price?.value || 0);
  const discountPercent = comparePrice > price
    ? Math.round(((comparePrice - price) / comparePrice) * 100)
    : 0;

  return {
    product_url: `${config.baseUrl}/${product.url_key}`,
    site: config.site,
    platform: "magento",
    product_id: product.id,
    sku: product.sku || String(product.id || product.url_key || ""),
    title: cleanText(product.name || ""),
    handle: product.url_key || "",
    category: product.categories?.[0]?.name || "",
    categories: product.categories?.map(cat => cleanText(cat.name)).join(" | ") || "",
    price,
    compare_price: comparePrice,
    discount_percent: discountPercent,
    has_discount: discountPercent > 0,
    main_image: product.small_image?.url || "",
    images_count: product.small_image?.url ? 1 : 0,
    gallery: product.small_image?.url || "",
    description: cleanText(product.description?.html || ""),
    stock_status: product.stock_status === "IN_STOCK",
    scraped_at: new Date().toISOString()
  };
}

function normalizeKemitt(product, config) {
  const price = Number(product.allPriceAfterOffer || 0);
  const comparePrice = Number(product.allPriceBeforeOffer || 0);
  const discountPercent = comparePrice > price
    ? Math.round(((comparePrice - price) / comparePrice) * 100)
    : 0;

  return {
    product_url: `${config.baseUrl}/en-eg/products/${product._id}`,
    site: config.site,
    platform: "kemitt",
    product_id: product._id || "",
    sku: product.sku || String(product._id || product.slug || ""),
    title: cleanText(product.arName || product.name || ""),
    handle: product.slug || "",
    category: cleanText(product.category || ""),
    categories: cleanText(product.category || ""),
    price,
    compare_price: comparePrice,
    discount_percent: discountPercent,
    has_discount: discountPercent > 0,
    main_image: product.primaryProductImagePath || "",
    images_count: product.images?.length || 0,
    gallery: product.images?.map(img => img.path).join(" | ") || "",
    description: cleanText(product.arDescription || product.description || ""),
    stock_status: product.productStatus === true,
    scraped_at: new Date().toISOString()
  };
}

function normalizeHomzmart(product, config) {
  const price = Number(
    product?.price_range?.minimum_price?.final_price?.value ||
    product?.special_price ||
    0
  );
  const comparePrice = Number(
    product?.price_range?.minimum_price?.regular_price?.value || 0
  );
  const discountPercent = comparePrice > price
    ? Math.round(((comparePrice - price) / comparePrice) * 100)
    : 0;

  return {
    product_url: product.url_key ? `${config.baseUrl}/p/${product.url_key}` : "",
    site: config.site,
    platform: "homzmart",
    product_id: product.id || "",
    sku: product.sku || String(product.id || product.url_key || ""),
    title: cleanText(product.name || ""),
    handle: product.url_key || "",
    category: cleanText(product.category || ""),
    categories: cleanText(product.category || ""),
    price,
    compare_price: comparePrice,
    discount_percent: discountPercent,
    has_discount: discountPercent > 0,
    main_image: product.image?.url || "",
    images_count: product.media_gallery?.length || 0,
    gallery: product.media_gallery?.map(image => image.url).join(" | ") || "",
    description: cleanText(product.description?.html || ""),
    stock_status: product.stock_status === "IN_STOCK",
    scraped_at: new Date().toISOString()
  };
}

module.exports = {
  normalizeProduct,
  generatePlatformSku,
  finalizeNormalizedProduct
};
