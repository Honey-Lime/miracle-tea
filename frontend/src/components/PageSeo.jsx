import { useLocation } from "react-router-dom";
import { useSeo } from "./Seo";

const getPageSeo = (pathname) => {
  if (pathname.startsWith("/blog") || pathname.startsWith("/tea/") || pathname.startsWith("/product/")) {
    return { enabled: false };
  }

  if (pathname === "/") {
    return {
      title: "Чудо чай — интернет-магазин листового чая с доставкой по России",
      description:
        "Китайский и индийский чай, пуэр, улуны и травяные сборы в магазине «Чудо чай». Листовой чай от 50 г, пробники и доставка по всей России.",
    };
  }

  if (pathname === "/catalog" || pathname.startsWith("/catalog/")) return { enabled: false };

  if (pathname === "/about") {
    return {
      title: "О компании Чудо чай | Чай из Воронежа с доставкой по России",
      description:
        "Чудо чай — молодая компания из Воронежа. Отбираем чай, который пьем сами, сохраняем честные цены и доставляем заказы по всей России.",
      canonicalPath: "/about",
    };
  }

  if (
    pathname.startsWith("/admin") ||
    [
      "/cart",
      "/checkout",
      "/profile",
      "/thank-you",
      "/personal-data-policy",
      "/refund-policy",
    ].includes(pathname)
  ) {
    return {
      title: "Чудо чай",
      description: "Интернет-магазин чая Чудо чай.",
      canonicalPath: pathname,
      noIndex: true,
    };
  }

  return {
    title: "Страница не найдена | Чудо чай",
    noIndex: true,
    description: "Интернет-магазин чая Чудо чай.",
    canonicalPath: pathname,
  };
};

const PageSeo = () => {
  const { pathname } = useLocation();
  useSeo(getPageSeo(pathname));
  return null;
};

export default PageSeo;
