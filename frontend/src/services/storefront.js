import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";

// Only the initial document can supply data. Later navigation needs fresh stock.
const path = location.pathname;
function readStorefront() {
  const node = document.getElementById("storefront-data");
  if (!node || location.pathname !== path) return null;
  try {
    return JSON.parse(node.textContent);
  } catch {
    return null;
  }
}

export function useStorefront() {
  const { pathname } = useLocation();
  const [data, setData] = useState(readStorefront);
  useEffect(() => {
    document.getElementById("storefront-data")?.remove();
    if (pathname !== path) setData(null);
  }, [pathname]);
  return pathname === path ? data : null;
}
