import { useEffect } from "react";
import {
  BrowserRouter as Router,
  Link,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";
import Blog from "./pages/Blog";
import Header from "./components/Header";
import Footer from "./components/Footer";
import HomePage from "./pages/HomePage";
import CatalogPage from "./pages/CatalogPage";
import ProductPage from "./pages/ProductPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import ThankYouPage from "./pages/ThankYouPage";
import ProfilePage from "./pages/ProfilePage";
import PersonalDataPolicyPage from "./pages/PersonalDataPolicyPage";
import RefundPolicyPage from "./pages/RefundPolicyPage";
import AboutPage from "./pages/AboutPage";
import AdminPanel from "./pages/AdminPanel";
import LoginModal from "./components/LoginModal";
import ChatWidget from "./components/ChatWidget";
import PageSeo from "./components/PageSeo";
import { CartProvider } from "./context/CartContext";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { SamplerSettingsProvider } from "./context/SamplerSettingsContext";
import { saveReferralCodeFromSearch } from "./utils/referral";

function AppContent() {
  const location = useLocation();
  const isAdminPage = location.pathname.startsWith("/admin");
  const isFullBleedPage = ["/", "/catalog"].includes(location.pathname) || location.pathname.startsWith("/catalog/");

  useEffect(() => {
    saveReferralCodeFromSearch(location.search);
  }, [location.search]);

  return (
    <>
      <PageSeo />
      <a className="skip-link" href="#main-content">
        Перейти к содержимому
      </a>
      <Header />
      {isAdminPage ? (
        <Routes>
          <Route path="/admin/*" element={<AdminPanel />} />
        </Routes>
      ) : (
        <>
          <main className={isFullBleedPage ? undefined : "container"} id="main-content">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/catalog/:slug?" element={<CatalogPage />} />
              <Route path="/blog/*" element={<Blog key={location.pathname + location.search} />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/tea/:product" element={<ProductPage />} />
              <Route path="/product/:id" element={<ProductPage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/personal-data-policy" element={<PersonalDataPolicyPage />} />
              <Route path="/refund-policy" element={<RefundPolicyPage />} />
              <Route path="/thank-you" element={<ThankYouPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="*" element={<section><h1>Страница не найдена</h1><Link to="/catalog">Каталог чая</Link></section>} />
            </Routes>
          </main>
          <Footer />
          <LoginModal />
          <ChatWidget />
        </>
      )}
    </>
  );
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <ToastProvider>
          <SamplerSettingsProvider>
            <CartProvider>
              <div className="app">
                <AppContent />
              </div>
            </CartProvider>
          </SamplerSettingsProvider>
        </ToastProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
