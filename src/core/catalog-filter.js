/**
 * Enterprise catalog validation — furniture contamination is rejected BEFORE
 * electronics keyword matching (e.g. "ترابيزة تلفزيون" must never enter ELC matrix).
 */

const ELECTRONICS_KEYWORDS = [
  "appliances", "electronics", "electronic", "electrical", "electrical-appliance",
  "home-appliance", "small-appliance", "smart-appliance", "powered", "motorized",
  "refrigerator", "fridge", "freezer", "washer", "washing-machine", "dryer",
  "microwave", "oven", "cooker", "air-conditioner", "air-condition", "split-ac",
  "vacuum", "blender", "mixer", "kettle", "iron", "heater", "fan", "humidifier",
  "dishwasher", "water-heater", "boiler", "geyser", "toaster", "coffee-maker",
  "projector", "speaker", "soundbar", "smart-tv", "television", "led-tv",
  "monitor", "display-panel", "circuit", "watt", "volt",
  "أجهزة", "إلكترونيات", "الكترونيات", "كهرب", "كهربائية", "كهربائي",
  "ثلاج", "فريزر", "غسالة", "مكيف", "ميكروويف", "فرن", "سخان", "مكنسة",
  "خلاط", "عجان", "مكواة", "مراوح", "غلاية", "شاشة ذكية", "تلفزيون ذكي",
  "غسالات", "ثلاجات", "مكيفات", "أجهزة منزلية", "اجهزة منزلية"
];

const ELECTRONICS_STRONG_SIGNALS = [
  "refrigerator", "fridge", "freezer", "washer", "washing", "dryer",
  "microwave", "air-condition", "vacuum", "blender", "dishwasher",
  "water-heater", "boiler", "smart-tv", "led tv", "oled", "qled",
  "ثلاج", "فريزر", "غسالة", "مكيف", "ميكروويف", "مكنسة", "خلاط",
  "سخان", "غسالات", "ثلاجات", "مكيفات", "شاشة", "led", "oled"
];

/** Violent rejection — wooden / structural items that mention TV context */
const FURNITURE_CONTAMINATION_PATTERNS = [
  /\btv\s*(stand|table|unit|cabinet|console|bench|shelf|mount\s*table)\b/i,
  /\btelevision\s*(stand|table|unit|cabinet|console|bench|shelf)\b/i,
  /\b(stand|table|unit|cabinet|console|bench|shelf|stand\s*unit)\s*(for\s*)?(tv|television)\b/i,
  /\b(wood|wooden|mdf|particle|solid\s*wood|oak|beech|pine)\b/i,
  /\b(dining|coffee|side|console|end|night|bedside|office)\s*table\b/i,
  /\b(sofa|sectional|recliner|wardrobe|closet|bookcase|dresser|nightstand|headboard|mattress)\b/i,
  /\b(curtain|carpet|rug|mirror|vase|decor|lighting\s*fixture|chandelier|pendant)\b/i,
  /ترابيز[ةه]/i,
  /طاولة/i,
  /طاول/i,
  /ترابيزة\s*تلف/i,
  /طاولة\s*تلف/i,
  /طاولة\s*تل/i,
  /حامل\s*تلف/i,
  /وحدة\s*تلف/i,
  /خشب/i,
  /mdf/i,
  /كنب/i,
  /دولاب/i,
  /سرير/i,
  /مرتبة/i,
  /سجاد/i,
  /ستائر/i,
  /ديكور/i,
  /أثاث/i,
  /اثاث/i,
  /مفروشات/i
];

const FASHION_KEYWORDS = [
  "fashion", "clothes", "clothing", "apparel", "wear", "dress",
  "shirt", "pants", "trousers", "shoes", "footwear", "bags", "handbag",
  "accessories", "bedsheets", "bedsheet", "linen", "bedding", "bed-linen",
  "textile", "fabric", "towel", "blanket", "pillow", "pijama", "sleepwear",
  "underwear", "scarf", "hijab", "abaya", "jacket", "coat", "sweater",
  "ملابس", "فاشون", "أزياء", "ازياء", "ملايات", "أقمشة", "قماش", "أحذية", "شنط"
];

const FASHION_EXCLUSIONS = [
  "refrigerator", "fridge", "washer", "microwave", "air-conditioner",
  "sofa", "wardrobe", "dining-table", "cabinet", "mattress", "tv stand",
  "ثلاج", "غسالة", "مكيف", "كنب", "أثاث", "اثاث", "ترابيز", "طاولة"
];

const FURNITURE_KEYWORDS = [
  "furniture", "decor", "home-decor", "living-room", "bedroom", "dining-room",
  "outdoor-furniture", "garden-furniture", "sofa", "chair", "table", "bed",
  "wardrobe", "cabinet", "shelf", "bookcase", "mattress", "curtain", "carpet",
  "rug", "lighting", "lamp", "mirror", "vase", "console-table", "tv-stand",
  "tv-unit", "entertainment-unit",
  "أثاث", "اثاث", "ديكور", "غرف", "كنب", "طاولات", "كراسي", "ترابيز",
  "سرير", "دولاب", "مفروشات", "سجاد", "ستائر", "إضاءة", "مرايا", "طاولة"
];

const FURNITURE_EXCLUSIONS = [
  "refrigerator", "fridge", "washer", "microwave", "air-conditioner",
  "smart-tv", "blender", "vacuum-cleaner", "water-heater",
  "ثلاج", "غسالة", "مكيف", "مكنسة", "خلاط", "سخان", "شاشة led", "تلفزيون"
];

const SUB_CATALOGS = {
  electronics: {
    all: {
      label: "All Electronics — Master Deep Scan",
      icon: "⚡",
      keywords: ELECTRONICS_KEYWORDS,
      strongKeywords: ELECTRONICS_STRONG_SIGNALS,
      requireStrong: false
    },
    smart_screens: {
      label: "Smart Screens & Televisions",
      icon: "📺",
      keywords: ["smart-tv", "television", "smart-screen", "led-tv", "oled", "qled", "projector", "monitor", "display", "شاش", "تلفز", "تليفز", "led", "oled"],
      strongKeywords: ["smart-tv", "television", "led", "oled", "qled", "شاش", "تلفز"],
      requireStrong: true
    },
    refrigerators: {
      label: "Refrigerators & Freezers",
      icon: "🧊",
      keywords: ["refrigerator", "fridge", "freezer", "cooler", "mini-fridge", "ثلاج", "فريزر", "تبريد"],
      strongKeywords: ["refrigerator", "fridge", "freezer", "ثلاج", "فريزر"],
      requireStrong: true
    },
    washing_machines: {
      label: "Washing Machines & Dryers",
      icon: "🫧",
      keywords: ["washer", "washing-machine", "dryer", "laundry", "spin", "غسالة", "نشاف", "تجفيف", "غسالات"],
      strongKeywords: ["washer", "washing", "dryer", "غسالة", "غسالات"],
      requireStrong: true
    },
    blenders: {
      label: "Blenders, Mixers & Food Processors",
      icon: "🥤",
      keywords: ["blender", "mixer", "food-processor", "juicer", "grinder", "خلاط", "عجان", "كبة"],
      strongKeywords: ["blender", "mixer", "خلاط", "عجان"],
      requireStrong: true
    },
    air_conditioners: {
      label: "Air Conditioners & Cooling",
      icon: "❄️",
      keywords: ["air-condition", "air-conditioner", "split-ac", "cooling", "ac-unit", "مكيف", "تكييف", "مكيفات"],
      strongKeywords: ["air-condition", "مكيف", "مكيفات", "تكييف"],
      requireStrong: true
    },
    boilers: {
      label: "Water Heaters & Boilers",
      icon: "🔥",
      keywords: ["water-heater", "boiler", "geyser", "instant-heater", "سخان", "تسخين"],
      strongKeywords: ["water-heater", "boiler", "geyser", "سخان"],
      requireStrong: true
    },
    vacuum_cleaners: {
      label: "Vacuum Cleaners",
      icon: "🧹",
      keywords: ["vacuum", "hoover", "مكنسة"],
      strongKeywords: ["vacuum", "مكنسة"],
      requireStrong: true
    },
    small_appliances: {
      label: "Small Kitchen & Home Appliances",
      icon: "🔌",
      keywords: ["microwave", "oven", "toaster", "kettle", "coffee-maker", "iron", "fan", "dishwasher", "cooker", "small-appliance", "ميكروويف", "فرن", "غلاية", "مكواة", "مراوح"],
      strongKeywords: ["microwave", "toaster", "kettle", "iron", "dishwasher", "ميكروويف", "غلاية", "مكواة"],
      requireStrong: true
    }
  },
  furniture: {
    all: { label: "All Furniture & Decor — Master Deep Scan", icon: "🛋️", keywords: FURNITURE_KEYWORDS, requireStrong: false },
    tables: { label: "Tables & Dining Sets", icon: "🪑", keywords: ["table", "dining", "desk", "coffee-table", "side-table", "console", "طاول", "ترابيز", "سفرة", "مكتب"], requireStrong: true },
    cabinets: { label: "Cabinets, Wardrobes & Storage", icon: "🗄️", keywords: ["cabinet", "wardrobe", "closet", "shelf", "bookcase", "storage", "drawer", "دولاب", "خزان", "رف"], requireStrong: true },
    lighting: { label: "Lighting & Lamps", icon: "💡", keywords: ["light", "lighting", "lamp", "chandelier", "pendant", "إضاء", "نجف", "لمبة", "ثريا"], requireStrong: true },
    beds: { label: "Beds & Mattresses", icon: "🛏️", keywords: ["bed", "mattress", "bedframe", "headboard", "سرير", "مرتبة"], requireStrong: true },
    mirrors: { label: "Mirrors & Wall Decor", icon: "🪞", keywords: ["mirror", "wall-decor", "frame", "art", "مرايا", "ديكور", "إطار"], requireStrong: true },
    sofas: { label: "Sofa Sets & Seating", icon: "🛋️", keywords: ["sofa", "couch", "sectional", "recliner", "chair", "seating", "armchair", "كنب", "انتريه", "كراسي", "جلوس"], requireStrong: true }
  },
  fashion: {
    all: { label: "All Fashion — Master Deep Scan", icon: "👔", keywords: FASHION_KEYWORDS, requireStrong: false },
    clothing: { label: "Clothing & Apparel", icon: "👕", keywords: ["clothes", "clothing", "apparel", "dress", "shirt", "pants", "jacket", "ملابس", "أزياء", "فستان", "قميص"], requireStrong: true },
    footwear: { label: "Footwear & Shoes", icon: "👟", keywords: ["shoe", "footwear", "sneaker", "boot", "sandal", "أحذية", "حذاء", "جزمة"], requireStrong: true },
    bags: { label: "Bags & Accessories", icon: "👜", keywords: ["bag", "handbag", "backpack", "wallet", "accessories", "شنط", "حقيب", "اكسسوار"], requireStrong: true },
    bedding: { label: "Bedding & Home Textiles", icon: "🛌", keywords: ["bedsheet", "bedding", "linen", "blanket", "pillow", "towel", "textile", "ملايات", "مفروشات", "بطانية", "وسادة"], requireStrong: true }
  }
};

function normalize(text) {
  return (text || "").toLowerCase().trim();
}

function matchesAny(text, keywords) {
  if (!keywords || !keywords.length) return false;
  const norm = normalize(text);
  return keywords.some(kw => norm.includes(kw.toLowerCase()));
}

function hasFurnitureContamination(text) {
  const raw = text || "";
  return FURNITURE_CONTAMINATION_PATTERNS.some(pattern => pattern.test(raw));
}

function isPoweredElectronicsItem(text) {
  if (hasFurnitureContamination(text)) return false;

  if (matchesAny(text, ELECTRONICS_STRONG_SIGNALS)) return true;

  const norm = normalize(text);
  const hasTvWord = /\b(tv|television|تلف|تليف)\b/i.test(norm);
  const hasScreenWord = /\b(screen|monitor|display|شاش)\b/i.test(norm);

  if (hasTvWord || hasScreenWord) {
    const isActualDevice = matchesAny(text, [
      "smart-tv", "led tv", "oled", "qled", "android tv", "google tv",
      "television", "smart screen", "شاشة", "تلفزيون", "تليفزيون", "led", "oled", "بوصة", "inch"
    ]);
    if (isActualDevice && !hasFurnitureContamination(text)) return true;
    return false;
  }

  return matchesAny(text, ELECTRONICS_KEYWORDS);
}

function matchesFashion(text) {
  if (matchesAny(text, FASHION_EXCLUSIONS)) return false;
  return matchesAny(text, FASHION_KEYWORDS);
}

function matchesFurniture(text) {
  if (matchesAny(text, FURNITURE_EXCLUSIONS)) return false;
  return matchesAny(text, FURNITURE_KEYWORDS) || hasFurnitureContamination(text);
}

function getSubCatalogDefinition(catalog, subCatalog) {
  const master = SUB_CATALOGS[catalog];
  if (!master) return null;
  const key = subCatalog && master[subCatalog] ? subCatalog : "all";
  return { key, ...master[key] };
}

function getSubCatalogsForMaster(catalog) {
  const master = SUB_CATALOGS[catalog];
  if (!master) return [];
  return Object.entries(master).map(([key, def]) => ({
    key,
    label: def.label,
    icon: def.icon || "📦"
  }));
}

function matchesSubCatalog(text, subDef, catalog) {
  if (!subDef || subDef.key === "all") return true;

  const electronicsSafe = catalog !== "electronics" || !hasFurnitureContamination(text);

  if (subDef.requireStrong && subDef.strongKeywords) {
    if (matchesAny(text, subDef.strongKeywords)) {
      return electronicsSafe;
    }
  }

  if (matchesAny(text, subDef.keywords)) {
    return electronicsSafe;
  }

  return false;
}

function matchesMasterCatalog(text, catalog) {
  if (catalog === "electronics") return isPoweredElectronicsItem(text);
  if (catalog === "fashion") return matchesFashion(text);
  if (catalog === "furniture") return matchesFurniture(text);
  return true;
}

function filterCategoriesByCatalog(categories, catalog, subCatalog) {
  if (!catalog || catalog === "all") return categories;

  const subDef = getSubCatalogDefinition(catalog, subCatalog);

  return categories.filter(cat => {
    const combined = `${cat.slug || ""} ${cat.name || ""}`;
    if (!matchesMasterCatalog(combined, catalog)) return false;
    if (subDef && subDef.key !== "all") {
      return matchesSubCatalog(combined, subDef, catalog);
    }
    return true;
  });
}

function filterProductByCatalog(product, catalog, subCatalog) {
  if (!catalog || catalog === "all") return true;

  const combined = [
    product.title,
    product.category,
    product.categories,
    product.description,
    product.handle
  ].filter(Boolean).join(" ");

  if (!matchesMasterCatalog(combined, catalog)) return false;

  const subDef = getSubCatalogDefinition(catalog, subCatalog);
  if (subDef && subDef.key !== "all") {
    return matchesSubCatalog(combined, subDef, catalog);
  }

  return true;
}

module.exports = {
  SUB_CATALOGS,
  getSubCatalogsForMaster,
  getSubCatalogDefinition,
  filterCategoriesByCatalog,
  filterProductByCatalog,
  hasFurnitureContamination,
  isPoweredElectronicsItem,
  matchesFashion,
  matchesFurniture
};
