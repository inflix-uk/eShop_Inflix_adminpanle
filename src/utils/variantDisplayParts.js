/**
 * Condition / colour / storage of a variant or order line, for display.
 *
 * Prefers the variant's saved attributes. Without them it reads the name around the storage part,
 * because values can contain "-" themselves: "brand-new-32gb-rose-gold" is Brand New / Rose Gold /
 * 32GB (not "new" / "gold" as name.split("-")[1] gave), and the older "Excellent-Black (#000000)-64GB"
 * is Excellent / Black / 64GB.
 */

const STORAGE_PART = /^\d+(\.\d+)?\s*(gb|tb|mb)(\s*[_ ]?(ssd|hdd|nvme))?$/i;

const kindOf = (attr) => {
  const key = String(attr?.attributeSlug || attr?.attributeName || attr?.name || "")
    .toLowerCase()
    .replace(/^variant[\s_-]*/, "")
    .replace(/[\s_-]+/g, "");
  if (key === "color" || key === "colour") return "color";
  if (key === "storage" || key === "capacity" || key === "memory") return "storage";
  if (key === "condition" || key === "grade") return "condition";
  return null;
};

const clean = (text) => String(text || "").replace(/\s*\(#?[0-9a-f]+\)/gi, "").trim();

/** "rose-gold" → "Rose Gold"; values that already have capitals or spaces are kept. */
const readable = (text) => {
  const value = clean(text);
  if (!value || /[A-Z ]/.test(value)) return value;
  if (STORAGE_PART.test(value)) return value.toUpperCase();
  return value.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

function fromName(name) {
  const raw = clean(name);
  // Old names separate values with "-" and keep spaces inside them ("Brand New-Rose Gold-32GB");
  // slug names have no spaces, so every "-" there may be inside a value.
  const parts = raw.split("-").map((p) => p.trim()).filter(Boolean);
  const storageAt = parts.findIndex((p) => STORAGE_PART.test(p.replace(/_/g, " ")));
  if (storageAt === -1) return { condition: readable(parts[0]), color: readable(parts.slice(1).join("-")), storage: "" };

  const before = parts.slice(0, storageAt);
  const after = parts.slice(storageAt + 1);
  const storage = readable(parts[storageAt]);
  if (after.length) {
    // condition-storage-colour ("brand-new-32gb-rose-gold")
    return { condition: readable(before.join("-")), color: readable(after.join("-")), storage };
  }
  // condition-colour-storage ("Excellent-Black-64GB"): first value is the condition
  return { condition: readable(before[0]), color: readable(before.slice(1).join("-")), storage };
}

/** { condition, color, storage } as display text ("" when unknown). Accepts a variant or an order line. */
export function variantDisplayParts(variantOrItem) {
  const name = variantOrItem?.variantName || variantOrItem?.name || "";
  const parsed = name && name.includes("-") ? fromName(name) : { condition: "", color: "", storage: "" };
  const attrs = Array.isArray(variantOrItem?.attributes) ? variantOrItem.attributes : [];
  for (const attr of attrs) {
    const kind = kindOf(attr);
    const value = clean(attr?.value || attr?.valueSlug);
    if (kind && value) parsed[kind] = readable(value);
  }
  return parsed;
}
