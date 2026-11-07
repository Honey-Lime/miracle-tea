// All amounts are derived from the saved order, never from the payment request.
const toKopecks = (value) => Math.round((Number(value) || 0) * 100);

function getPaymentAmounts(order) {
  const items = order.list.reduce((sum, item) => sum + toKopecks(item.priceAtOrder * item.count), 0);
  const goods = Math.max(0, items - toKopecks(order.promo?.discount) - toKopecks(order.bonuses?.spent));
  const delivery = Math.max(0, toKopecks(order.delivery?.price));
  return {
    online: order.paymentMethod === "postpay" ? delivery : goods + delivery,
    onReceipt: order.paymentMethod === "postpay" ? goods : 0,
    total: goods + delivery,
  };
}

// Cumulative rounding preserves the exact sum, including the last kopeck.
function allocateCollection(places, totalKopecks) {
  const amounts = places.map((place) => toKopecks(place.price) * (place.count || 1));
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  let cumulative = 0;
  let allocated = 0;
  return places.map((place, index) => {
    cumulative += amounts[index];
    const target = total > 0 ? Math.round(totalKopecks * cumulative / total) : 0;
    const collection = target - allocated;
    allocated = target;
    return { ...place, collectionPrice: collection / 100 / (place.count || 1) };
  });
}

module.exports = { getPaymentAmounts, allocateCollection };
