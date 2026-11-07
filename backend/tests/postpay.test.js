const { test } = require("node:test");
const assert = require("node:assert/strict");
const { getPaymentAmounts, allocateCollection } = require("../src/services/orderPayment");
const cdek = require("../src/services/delivery/cdek");
const yandex = require("../src/services/delivery/yandex");
const ozon = require("../src/services/delivery/ozon");

const order = {
  list: [{ priceAtOrder: 12.34, count: 50 }, { priceAtOrder: 3.83, count: 100 }],
  delivery: { price: 250.55 },
  promo: { discount: 100 },
  bonuses: { spent: 200 },
};
const places = allocateCollection([
  { name: "Чай 1", price: 617, count: 1, weight: 0.05 },
  { name: "Чай 2", price: 383, count: 1, weight: 0.1 },
], 70000);
const pkg = { weightGrams: 150, length: 15, width: 10, height: 12 };
const deliveryData = { service: "cdek", type: "terminal", code: "TEST", name: "Покупатель", phone: "+79991234567" };

test("online payment includes goods, discounts, bonuses and delivery", () => {
  assert.deepEqual(getPaymentAmounts(order), { online: 95055, onReceipt: 0, total: 95055 });
});

test("postpay charges delivery online and discounted goods on receipt", () => {
  assert.deepEqual(getPaymentAmounts({ ...order, paymentMethod: "postpay" }), { online: 25055, onReceipt: 70000, total: 95055 });
  assert.equal(getPaymentAmounts({ ...order, paymentMethod: "postpay", delivery: { price: 0 } }).online, 0);
});

test("discount allocation preserves every kopeck", () => {
  for (const total of [1, 2, 101, 33333, 70000]) {
    const result = allocateCollection([{ price: 1 }, { price: 1 }, { price: 1 }], total);
    assert.equal(result.reduce((sum, place) => sum + Math.round(place.collectionPrice * 100), 0), total);
  }
  assert.equal(places.reduce((sum, place) => sum + Math.round(place.collectionPrice * 100), 0), 70000);
});

test("carrier requests collect goods only and keep prepaid behavior", async (t) => {
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; });
  const requests = [];
  global.fetch = async (url, init) => {
    const path = new URL(url).pathname;
    const body = JSON.parse(init.body?.startsWith("{") ? init.body : "{}");
    requests.push({ path, body });
    const response = path.endsWith("/oauth/token") ? { access_token: "test", expires_in: 3600 }
      : path.endsWith("/orders") ? { entity: { uuid: "test-order" }, requests: [{ state: "SUCCESSFUL" }] }
      : path.endsWith("/offers/create") ? { offers: [{ offer_id: "offer" }] }
      : path.endsWith("/offers/confirm") ? { request_id: "request" }
      : path.endsWith("/pickup-points/list") ? { points: [] }
      : [];
    return new Response(JSON.stringify(response), { status: 200 });
  };
  const companyData = { senderName: "Магазин", senderCompany: "Чудочай", senderPhone: "+79991234567" };
  for (const payment of ["postpay", "already_paid"]) {
    const orderData = { id: "test", places, payment };
    await cdek.createOrder({ deliveryData, orderData, pkg, companyData });
    const cdekBody = requests.findLast((request) => request.path === "/v2/orders").body;
    assert.equal(cdekBody.packages[0].items.reduce((sum, item) => sum + Math.round(item.payment.value * 100) * item.amount, 0), payment === "postpay" ? 70000 : 0);
    assert.equal(cdekBody.delivery_recipient_cost?.value || 0, 0);

    for (const type of ["terminal", "door"]) {
      await yandex.createOrder({ deliveryData: { ...deliveryData, type, address: { value: "Москва", lat: 55, lon: 37 } }, orderData, pkg });
      const yandexBody = requests.findLast((request) => request.path.endsWith("/offers/create")).body;
      assert.equal(yandexBody.billing_info.payment_method, payment === "postpay" ? (type === "terminal" ? "card_on_receipt" : "postpay") : "already_paid");
      assert.equal(yandexBody.billing_info.delivery_cost, 0);
      assert.equal(yandexBody.items.reduce((sum, item) => sum + item.billing_details.unit_price * item.count, 0), payment === "postpay" ? 70000 : 100000);
    }
  }
  await assert.rejects(cdek.validatePostpay(deliveryData), /не поддерживает/);
  await assert.rejects(yandex.validatePostpay(deliveryData), /не поддерживает/);
  const beforeOzon = requests.length;
  await assert.rejects(ozon.createOrder({ deliveryData, orderData: { payment: "postpay" }, pkg }), /недоступна/);
  assert.equal(requests.length, beforeOzon);
});

test("guest promo codes are rejected before looking up a code", async () => {
  const { resolvePromoForOrder, PromoError } = require("../src/services/promoService");
  await assert.rejects(resolvePromoForOrder({ code: "SALE", userId: null, itemsTotal: 1000 }), PromoError);
});
