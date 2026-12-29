import {
  buildCategoryGooglePathMap,
  resolveGoogleProductCategoryForExport,
} from "../../../../../utils/googleProductCategoryExport";
import {
  optionKeysFromVariantNames,
  variantUsesImageGroup,
} from "../../../../../utils/variantImageGroups";

export { buildCategoryGooglePathMap, resolveGoogleProductCategoryForExport };

export const filterProducts = (products, searchQuery) => {
  return products.filter(product => {
    const nameMatch = product.name.toLowerCase().includes(searchQuery.toLowerCase());
    const conditionMatch = product.condition.toLowerCase().includes(searchQuery.toLowerCase());
    const categoryMatch = product.category.toLowerCase().includes(searchQuery.toLowerCase());

    // Check if search query is a number and compare with total variants count
    const variantMatch = !isNaN(searchQuery) && product.variantValues.length === parseInt(searchQuery);

    return nameMatch || conditionMatch || categoryMatch || variantMatch;
  });
};

export const paginateProducts = (products, currentPage, itemsPerPage) => {
  const totalPages = Math.ceil(products.length / itemsPerPage);
  const paginatedProducts = products.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );
  
  return { paginatedProducts, totalPages };
};

export const correctFilePath = (path) => {
  if (!path) return "";

  // Replace Windows backslashes with forward slashes
  let correctedPath = path.replace(/\\/g, "/");

  // Remove extra parts if needed, modify based on your file structure
  if (correctedPath.includes("/uploads/")) {
    correctedPath = correctedPath.split("/uploads/")[1];
  }

  // Construct the full URL
  return `${import.meta.env.VITE_BACKEND_URL}uploads/${correctedPath}`;
};

const DEFAULT_STOREFRONT_ORIGIN = "";

/** @type {{ key: string, value: string } | null} */
let cachedStorefrontPick = undefined;

let storefrontDiagLogged = false;

/**
 * First non-empty env among these (same order as Vite docs / common monorepos).
 * VITE_FRONTEND_URL is already used in this project's .env for the public site.
 */
function pickStorefrontFromEnv() {
  if (cachedStorefrontPick !== undefined) return cachedStorefrontPick;

  const pairs = [
    ["VITE_PUBLIC_SITE_URL", import.meta.env.VITE_PUBLIC_SITE_URL],
    ["VITE_FRONTEND_URL", import.meta.env.VITE_FRONTEND_URL],
    ["VITE_STOREFRONT_URL", import.meta.env.VITE_STOREFRONT_URL],
  ];

  for (const [key, val] of pairs) {
    const s = val != null ? String(val).trim() : "";
    if (s) {
      cachedStorefrontPick = { key, value: s };
      return cachedStorefrontPick;
    }
  }
  cachedStorefrontPick = null;
  return cachedStorefrontPick;
}

function logStorefrontDiagnostics(resolvedOrigin, slug, finalUrl) {
  if (storefrontDiagLogged) return;
  storefrontDiagLogged = true;

  const picked = pickStorefrontFromEnv();
  const env = import.meta.env;
  const viteKeys = Object.keys(env)
    .filter((k) => k.startsWith("VITE_"))
    .sort();

  console.info("[Admin storefront] Product link base URL (one-time diagnostic)", {
    mode: env.MODE,
    dev: env.DEV,
    pickedFromEnv: picked
      ? { variable: picked.key, rawValue: picked.value, normalizedOrigin: resolvedOrigin }
      : null,
    usingEnvFallback: !picked,
    sampleProductUrl: finalUrl,
    slugUsed: slug || "(none)",
    allViteKeysInBundle: viteKeys,
    valuesChecked: {
      VITE_PUBLIC_SITE_URL: env.VITE_PUBLIC_SITE_URL,
      VITE_FRONTEND_URL: env.VITE_FRONTEND_URL,
      VITE_STOREFRONT_URL: env.VITE_STOREFRONT_URL,
    },
    ifWrongUrl:
      "If `usingEnvFallback` is true, no VITE_* storefront URL was set. Set VITE_PUBLIC_SITE_URL or VITE_FRONTEND_URL in .env and restart Vite.",
  });
}

/**
 * Live storefront origin without trailing slash.
 * Configure any of: VITE_PUBLIC_SITE_URL, VITE_FRONTEND_URL, VITE_STOREFRONT_URL in .env.
 */
export function getStorefrontOrigin() {
  const picked = pickStorefrontFromEnv();
  const origin = picked
    ? String(picked.value).trim().replace(/\/+$/, "")
    : DEFAULT_STOREFRONT_ORIGIN;
  return origin;
}

/** Full URL to a product page on the public storefront (slug = producturl or variant path segment). */
export function getStorefrontProductUrl(productSlug) {
  const origin = getStorefrontOrigin();
  const slug = productSlug ? String(productSlug).replace(/^\/+/, "").replace(/\/+$/, "") : "";
  const finalUrl = !slug ? `${origin}/products` : `${origin}/products/${slug}`;
  logStorefrontDiagnostics(origin, slug, finalUrl);
  return finalUrl;
}

/**
 * Storefront path for CSV export: /products/{producturl}/{variant.slug}, the same as the live site.
 * (The older {producturl}-{variant} form is a "not found" page.)
 */
export function buildExportVariantProductSlug(product, variant) {
  const base = product?.producturl
    ? String(product.producturl).replace(/^\/+|\/+$/g, "")
    : "";

  if (product?.productType?.type === "single") {
    return base;
  }

  let variantSlug = "";
  if (variant?.slug) {
    variantSlug = String(variant.slug).replace(/^\/+|\/+$/g, "");
  } else if (variant?.name) {
    variantSlug = String(variant.name)
      .toLowerCase()
      .replace(/_/g, "-")
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/-+/g, "-");
  }

  if (!base) return variantSlug;
  if (!variantSlug) return base;
  return `${base}/${variantSlug}`;
}

/**
 * Google Merchant mobile_link — same URL as desktop link (no ?mobile=true).
 * Mobile query params break storefront routing and are not required by Merchant.
 */
export function getStorefrontMobileProductUrl(productSlug) {
  return getStorefrontProductUrl(productSlug);
}

/** @deprecated Use resolveGoogleProductCategoryForExport(product, categoryMap) */
export const getGoogleProductCategory = (productCategory) =>
  resolveGoogleProductCategoryForExport({ category: productCategory }, null);

function normalizeAttrKey(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[\s_-]+/g, "");
}

function findVariantAttributeValue(variant, matchers) {
  const attrs = Array.isArray(variant?.attributes) ? variant.attributes : [];
  const wanted = matchers.map(normalizeAttrKey);
  const hit = attrs.find((attr) => {
    const slug = normalizeAttrKey(attr?.attributeSlug);
    const name = normalizeAttrKey(attr?.attributeName);
    return wanted.includes(slug) || wanted.includes(name);
  });
  return hit?.value ? String(hit.value).trim() : "";
}

/**
 * Color for merchant feed: prefer variant attribute, then phone-style name parse.
 * Returns "" (not "N/A") when unknown — Google treats blank as optional.
 */
/**
 * The option of one of the product's attributes (e.g. colour) that a variant name has: whole option
 * names, longest first, so "brand-new-32gb-rose-gold" gives "Rose Gold", not "Gold".
 * undefined when the product has no such attribute; "" when it has one but nothing matches.
 */
function optionFromVariantName(variantName, variantNames, wanted) {
  const attrs = Array.isArray(variantNames) ? variantNames : [];
  const attr = attrs.find((a) => {
    const key = normalizeAttrKey(String(a?.attributeSlug || a?.name || "").replace(/^variant[\s_-]*/i, ""));
    return wanted.includes(key);
  });
  if (!attr?.options?.length) return undefined;
  const known = optionKeysFromVariantNames(attrs);
  const best = attr.options
    .map((opt) => ({ opt, slug: opt?.slug || opt?.value || opt?.option || opt?.name || "" }))
    .filter(({ slug }) => slug && variantUsesImageGroup(variantName, slug, [], known))
    .sort((a, b) => String(b.slug).length - String(a.slug).length)[0];
  return best ? String(best.opt.value || best.opt.option || best.opt.name || best.slug).trim() : "";
}

export function getExportColor(variant, productType, variantNames) {
  if (!variant) return "";
  if (productType === "single" || variant.name === "single") {
    return findVariantAttributeValue(variant, ["color", "colour"]) || "";
  }

  const fromAttr = findVariantAttributeValue(variant, ["color", "colour"]);
  if (fromAttr) return fromAttr;

  const variantName = String(variant.name || "").trim();
  if (!variantName || variantName === "single") return "";

  // The product's colour options name the colour exactly ("Rose Gold", never "brand-new-rose-gold").
  const fromOptions = optionFromVariantName(variantName, variantNames, ["color", "colour"]);
  if (fromOptions !== undefined) return fromOptions;

  const nameParts = variantName.split("-").map((p) => p.trim()).filter(Boolean);
  const colorParts = nameParts.filter((part) => !/\d+(gb|tb)/i.test(part));
  const colorName = colorParts
    .join("-")
    .split(" (")[0]
    .trim()
    .replace(/\s+/g, "-");
  return colorName || "";
}

/** Capacity / storage for merchant feed. */
export function getExportCapacity(variant, productType) {
  if (!variant) return "";
  if (productType === "single" || variant.name === "single") {
    return (
      findVariantAttributeValue(variant, [
        "capacity",
        "storage",
        "size",
        "memory",
      ]) || ""
    );
  }

  const fromAttr = findVariantAttributeValue(variant, [
    "capacity",
    "storage",
    "size",
    "memory",
  ]);
  if (fromAttr) return fromAttr;

  const variantName = String(variant.name || "").trim();
  const storagePart =
    variantName.split("-").find((part) => /\d+(gb|tb)/i.test(part.trim())) ||
    "";
  return storagePart.trim();
}

/** Clothing / shoe size for the feed, e.g. "S/M" or "One Size". Blank when the product has no size. */
export function getExportSize(variant, productType, variantNames) {
  if (!variant) return "";
  const fromAttr = findVariantAttributeValue(variant, ["size"]);
  if (fromAttr) return fromAttr;
  if (productType === "single" || variant.name === "single") return "";
  return optionFromVariantName(variant.name, variantNames, ["size"]) || "";
}

/**
 * Google requires gender and age_group for clothing in the UK. They are read from the store
 * category ("Women's-Wear"), and left blank when it doesn't say.
 */
export function getExportGenderAndAge(category) {
  const text = String(category || "").toLowerCase();
  if (/\b(kids?|child|children|girls?|boys?|baby|babies|toddlers?|infants?)/.test(text)) {
    return { gender: "", age_group: "" };
  }
  const women = /\b(women|woman|ladies)/.test(text);
  const men = /\b(men|man)\b/.test(text);
  if (!women && !men) return { gender: "", age_group: "" };
  return { gender: women && men ? "unisex" : women ? "female" : "male", age_group: "adult" };
}

/**
 * Tells Google which rows are the same product. Only when the variants differ by just colour
 * and size: Google doesn't group by condition or storage.
 */
function getExportItemGroupId(product, variants) {
  if (variants.length < 2) return "";
  const names = Array.isArray(product.variantNames) && product.variantNames.length > 0
    ? product.variantNames.map((a) => a?.attributeSlug || a?.name)
    : variants.flatMap((v) => (v?.attributes || []).map((a) => a?.attributeSlug || a?.attributeName));
  const keys = names.map((n) => normalizeAttrKey(String(n || "").replace(/^variant[\s_-]*/i, "")));
  const onlyColourAndSize =
    keys.length > 0 && keys.every((k) => ["color", "colour", "size"].includes(k));
  return onlyColourAndSize ? String(product._id || "") : "";
}

/** Product brand for feed — trimmed display name only (never invent a default). */
export function getExportBrand(product) {
  return String(product?.brand || "").trim();
}

/**
 * Merchant feed description must be plain text — Product_summary is often
 * rich-text HTML from the admin editor (&lt;p&gt;, spans, entities, etc.).
 */
export function stripHtmlForExport(value) {
  if (value == null) return "";
  let text = String(value);

  // Drop script/style blocks entirely
  text = text.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  // Line breaks from block tags
  text = text.replace(/<\/(p|div|h[1-6]|li|tr|br)\s*>/gi, "\n");
  text = text.replace(/<br\s*\/?>/gi, "\n");
  // Strip remaining tags
  text = text.replace(/<[^>]+>/g, " ");

  text = decodeHtmlEntities(text);

  return text
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** Decode every HTML entity (named, decimal, hex) — e.g. d&eacute;cor → décor. */
function decodeHtmlEntities(text) {
  if (typeof document !== "undefined") {
    // <textarea> content is RCDATA: entities decode, tags stay literal text, nothing executes
    const el = document.createElement("textarea");
    el.innerHTML = text;
    return el.value;
  }

  // Non-DOM fallback: common entities only (order matters for &amp;)
  const entities = {
    "&nbsp;": " ",
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&#39;": "'",
    "&apos;": "'",
    "&rsquo;": "'",
    "&lsquo;": "'",
    "&rdquo;": '"',
    "&ldquo;": '"',
    "&mdash;": "—",
    "&ndash;": "–",
    "&hellip;": "…",
  };
  text = text.replace(
    /&(?:nbsp|amp|lt|gt|quot|apos|rsquo|lsquo|rdquo|ldquo|mdash|ndash|hellip|#39);/gi,
    (m) => entities[m.toLowerCase()] ?? entities[m] ?? " "
  );
  // Numeric entities
  text = text.replace(/&#(\d+);/g, (_, n) => {
    const code = Number(n);
    return Number.isFinite(code) ? String.fromCharCode(code) : " ";
  });
  text = text.replace(/&#x([0-9a-f]+);/gi, (_, h) => {
    const code = parseInt(h, 16);
    return Number.isFinite(code) ? String.fromCharCode(code) : " ";
  });
  return text;
}

export function getExportDescription(product) {
  const summary = stripHtmlForExport(product?.Product_summary);
  if (summary) return summary;
  // Fallback if summary empty — still strip HTML from long description
  return stripHtmlForExport(product?.Product_description);
}

/**
 * GTIN from variant EIN — plain digits only. Google fetches the CSV directly
 * (not through Excel), so an Excel text-formula wrapper like ="5065025022043"
 * is sent literally and rejected as an invalid GTIN. Also strips spaces/dashes.
 */
export function formatExportGtin(ein) {
  return String(ein ?? "").replace(/\D/g, "");
}

export function getExportIdentifierExists(ein) {
  return formatExportGtin(ein) ? "yes" : "no";
}

/**
 * Merchant Center item id — must be identical on every export, or Google treats
 * each export as a brand-new set of products. Uses the saved SKU when present,
 * otherwise derives the id from the product's Mongo _id. (Variant subdocument
 * _ids are regenerated whenever a product is saved, so they can't be used.)
 */
export function getExportItemId(product, variant, isSingle, repeatedSkus = new Set()) {
  const sku = String(variant?.SKU || "").trim();
  // Google keeps only one row per id, so a SKU used twice can't be the id
  if (sku && !repeatedSkus.has(sku)) return sku;

  const productId = String(product?._id || "");
  if (isSingle) return productId;

  const variantKey = String(variant?.variantId || variant?.slug || variant?.name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const id = `${productId}-${variantKey}`;
  // Merchant ids max out at 50 chars — fall back to a short deterministic hash
  return id.length <= 50 ? id : `${productId}-${stableHash(variantKey)}`;
}

/** FNV-1a 32-bit, base36 — same input always gives the same short key. */
function stableHash(value) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** SKUs used by more than one variant, in stock or not, so ids don't change with stock. */
function findRepeatedSkus(products) {
  const seen = new Set();
  const repeated = new Set();
  for (const product of products) {
    for (const variant of product?.variantValues || []) {
      const sku = String(variant?.SKU || "").trim();
      if (!sku) continue;
      if (seen.has(sku)) repeated.add(sku);
      seen.add(sku);
    }
  }
  return repeated;
}

/**
 * Merchant shipping attribute `country:region:service:price`, comma-separated.
 * A cost saved on the product wins; otherwise the store's delivery options, at the price the
 * checkout charges (above the free delivery threshold only the first option is free).
 * Blank when neither is known: Merchant Center then uses the account's own delivery settings.
 */
export function formatExportShipping(shippingCost, shippingOptions = null, itemPrice = null) {
  const raw = String(shippingCost ?? "").trim();
  if (raw.includes(":")) return raw; // already in Merchant composite format
  if (raw) return `GB:::${/[a-z]{3}$/i.test(raw) ? raw : `${raw} GBP`}`;

  const threshold = Number(shippingOptions?.freeShippingThreshold);
  const isFree =
    Boolean(shippingOptions?.freeShippingEnabled) &&
    threshold > 0 &&
    itemPrice !== null &&
    itemPrice >= threshold;

  return [...(shippingOptions?.methods || [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((method, index) => {
      const name = String(method.name || "").replace(/[:,]/g, " ").replace(/\s+/g, " ").trim();
      const price = Number(method.price);
      // Collecting from the shop is not delivery
      if (/collect|pick[\s-]?up/i.test(name)) return "";
      if (method.price == null || !Number.isFinite(price) || price < 0) return "";
      return `GB::${name}:${(isFree && index === 0 ? 0 : price).toFixed(2)} GBP`;
    })
    .filter(Boolean)
    .join(",");
}

/** What the variant costs. sale_price only when it is lower: Google rejects one that isn't. */
function getExportPrices(variant) {
  const toPrice = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const regular = toPrice(variant?.Price);
  const sale = toPrice(variant?.salePrice);
  // As on the shop, the sale price is what the customer pays whenever there is one
  const payable = sale ?? regular;
  if (payable === null) return null;
  const isReduced = regular !== null && sale !== null && sale < regular;
  return {
    payable,
    price: `${(isReduced ? regular : payable).toFixed(2)} GBP`,
    sale_price: isReduced ? `${sale.toFixed(2)} GBP` : null,
  };
}

function resolveImageUrl(img) {
  if (!img) return "";
  if (img.url) return img.url;
  if (img.path) {
    const base = String(import.meta.env.VITE_BACKEND_URL || "").replace(
      /\/+$/,
      ""
    );
    const path = String(img.path).startsWith("/")
      ? img.path
      : `/${img.path}`;
    return `${base}${path}`;
  }
  return "";
}

/**
 * Google Merchant `additional_image_link`: up to 10 URLs, comma-separated with
 * NO spaces (e.g. url1,url2). Spaces after commas make Google / browsers treat
 * the cell as one invalid URL. Field max 2000 chars.
 * @see https://support.google.com/merchants/answer/6324370
 */
function formatAdditionalImageLinks(images, { excludeUrl = "" } = {}) {
  const exclude = String(excludeUrl || "").trim();
  const urls = [];
  for (const img of images || []) {
    const url = String(resolveImageUrl(img) || "").trim();
    if (!url || (exclude && url === exclude)) continue;
    urls.push(url);
    if (urls.length >= 10) break;
  }
  let joined = urls.join(",");
  // Keep under Merchant's 2000-char attribute limit
  while (joined.length > 2000 && urls.length > 1) {
    urls.pop();
    joined = urls.join(",");
  }
  return joined.length > 2000 ? "" : joined;
}

/**
 * Build Google Merchant CSV rows.
 * @param {object} options
 * @param {boolean} [options.includeAccessories=false]
 * @param {boolean} [options.includeOutOfStock=false] — when true, emit out_of_stock rows
 * @param {object|null} [options.categoryGooglePathMap]
 * @param {object|null} [options.shippingOptions] — data of GET shipping/methods/active
 */
export function buildMerchantFeedRows(
  products,
  {
    includeAccessories = false,
    includeOutOfStock = false,
    categoryGooglePathMap = null,
    shippingOptions = null,
  } = {}
) {
  if (!Array.isArray(products)) return [];
  const repeatedSkus = findRepeatedSkus(products);

  return products.flatMap((product) => {
    if (product?.isdeleted === true) return [];
    const category = String(product?.category || "");
    if (
      !includeAccessories &&
      (category.includes("Accessories") || category.includes("PAYG-SIM-Card"))
    ) {
      return [];
    }

    const variants = Array.isArray(product?.variantValues)
      ? product.variantValues
      : [];
    if (variants.length === 0) return [];

    const googleProductCategory = resolveGoogleProductCategoryForExport(
      product,
      categoryGooglePathMap
    );
    const condition =
      product.condition === "Brand New" ? "New" : product.condition || "";
    const brand = getExportBrand(product);
    const { gender, age_group } = getExportGenderAndAge(category);
    const productType = product.productType?.type || "single";
    const isRefurbished =
      String(product.condition || "").toLowerCase() === "refurbished";

    if (productType === "single") {
      const variant = variants[0];
      const quantity = Number(variant?.Quantity) || 0;
      if (!includeOutOfStock && quantity <= 0) return [];

      const prices = getExportPrices(variant);
      if (!prices) return [];

      const productNameSlug = product.producturl;
      const ein = variant?.EIN;

      return [
        {
          id: getExportItemId(product, variant, true, repeatedSkus),
          title: product.name || "",
          description: getExportDescription(product),
          availability: quantity > 0 ? "in_stock" : "out_of_stock",
          link: getStorefrontProductUrl(productNameSlug),
          image_link: resolveImageUrl(product.thumbnail_image),
          additional_image_link: formatAdditionalImageLinks(
            product.Gallery_Images,
            { excludeUrl: resolveImageUrl(product.thumbnail_image) }
          ),
          price: prices.price,
          sale_price: prices.sale_price,
          identifier_exists: getExportIdentifierExists(ein),
          gtin: formatExportGtin(ein),
          mpn: variant?.MPN || "",
          brand,
          condition: condition || "",
          custom_label_0: "",
          color: getExportColor(variant, productType, product.variantNames),
          size: getExportSize(variant, productType, product.variantNames),
          gender,
          age_group,
          item_group_id: "",
          shipping: formatExportShipping(product.shipping_cost, shippingOptions, prices.payable),
          mobile_link: getStorefrontMobileProductUrl(productNameSlug),
          google_product_category: googleProductCategory,
        },
      ];
    }

    const itemGroupId = getExportItemGroupId(product, variants);
    return variants.flatMap((variant) => {
      const quantity = Number(variant?.Quantity) || 0;
      if (!includeOutOfStock && quantity <= 0) return [];
      const prices = getExportPrices(variant);
      if (!prices) return [];

      const variantName = variant.name || "";
      const fullProductNameSlug = buildExportVariantProductSlug(
        product,
        variant
      );
      const colorName = getExportColor(variant, productType, product.variantNames);
      const storage = getExportCapacity(variant, productType);
      const ein = variant?.EIN;
      const size = getExportSize(variant, productType, product.variantNames);
      // Google rejects a row with no picture, so fall back to the product's own pictures
      const hasOwnImages = Boolean(resolveImageUrl(variant.variantImages?.[0]));
      const images = hasOwnImages
        ? variant.variantImages
        : [product.thumbnail_image, ...(product.Gallery_Images || [])].filter((img) =>
            resolveImageUrl(img)
          );
      const firstImageLink = resolveImageUrl(images[0]);
      const titleParts = [product.name, colorName, storage || size].filter(Boolean);

      return [
        {
          id: getExportItemId(product, variant, false, repeatedSkus),
          title: titleParts.join(" - "),
          description: getExportDescription(product),
          availability: quantity > 0 ? "in_stock" : "out_of_stock",
          link: getStorefrontProductUrl(fullProductNameSlug),
          image_link: firstImageLink,
          additional_image_link: formatAdditionalImageLinks(
            images,
            { excludeUrl: firstImageLink }
          ),
          price: prices.price,
          sale_price: prices.sale_price,
          identifier_exists: getExportIdentifierExists(ein),
          gtin: formatExportGtin(ein),
          mpn: variant.MPN || "",
          brand,
          condition: condition || "",
          custom_label_0: isRefurbished
            ? variant.slug || variantName || ""
            : "",
          color: colorName,
          size,
          gender,
          age_group,
          item_group_id: itemGroupId,
          shipping: formatExportShipping(product.shipping_cost, shippingOptions, prices.payable),
          mobile_link: getStorefrontMobileProductUrl(fullProductNameSlug),
          google_product_category: googleProductCategory,
        },
      ];
    });
  });
}

export const transformProductsForExport = (
  products,
  includeAccessories = false,
  categoryGooglePathMap = null
) =>
  buildMerchantFeedRows(products, {
    includeAccessories,
    includeOutOfStock: false,
    categoryGooglePathMap,
  });
