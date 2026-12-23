/** True for "Color", "Colour", "Variant Colour"...: the same rule the website uses. */
export const isColourAttribute = (nameOrSlug) => /colou?r/i.test(String(nameOrSlug || ""));
