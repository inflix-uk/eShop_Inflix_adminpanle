/**
 * `order.totalOrderValue` is the products total after discount, without delivery.
 * The delivery price is saved separately on `order.shippingMethod`. Use these
 * helpers wherever a screen shows what the customer paid.
 */

/** Delivery price saved on the order, or null when no delivery was saved. */
export const getDeliveryPrice = (order) => {
  const price = order?.shippingMethod?.price;
  if (price == null || !Number.isFinite(Number(price))) return null;
  return Number(price);
};

/** Adds the order's delivery price to a products total. */
export const addDelivery = (productsTotal, order) =>
  Math.round(((Number(productsTotal) || 0) + (getDeliveryPrice(order) || 0)) * 100) / 100;

/** "£3.99", "Free", or "None saved" when the order holds no delivery method. */
export const formatDelivery = (order) => {
  const price = getDeliveryPrice(order);
  if (price == null) return "None saved";
  return price === 0 ? "Free" : `£${price.toFixed(2)}`;
};
