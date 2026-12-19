const { getProductPath } = require("../utils/seo");
const { site } = require("./seoDocument");
const getAbsoluteUrl = path => path?.startsWith("http") ? path : site + path;

module.exports = function productSeo(product) {
  const isGrams = product.unit !== "pieces";
  const image = product.images?.find((media) => media.url && media.type !== "video")?.url;
  const canonicalPath = getProductPath(product);

  return {
    title: `Купить ${product.name} | Чудо чай`,
    description: `Купить ${product.name} в интернет-магазине Чудо чай. ${product.description}`.slice(0, 160),
    canonicalPath,
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description: product.description,
      image: product.images
        ?.filter((media) => media.url && media.type !== "video")
        .map((media) => getAbsoluteUrl(media.url)),
      brand: {
        "@type": "Brand",
        name: "Чудо чай",
      },
      offers: {
        "@type": "Offer",
        url: getAbsoluteUrl(canonicalPath),
        priceCurrency: "RUB",
        price: product.price,
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: product.price,
          priceCurrency: "RUB",
          referenceQuantity: {
            "@type": "QuantitativeValue",
            value: isGrams ? 100 : 1,
            unitCode: isGrams ? "GRM" : "C62",
          },
        },
        availability:
          product.remains > 0
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
        itemCondition: "https://schema.org/NewCondition",
      },
    },
  };
};
