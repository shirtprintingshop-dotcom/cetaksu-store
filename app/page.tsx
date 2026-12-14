"use client";

import React, { useEffect, useState } from "react";
import {
  ShoppingCart,
  X,
  Plus,
  Minus,
  Trash2,
  Search,
  ArrowRight,
} from "lucide-react";
import {
  collection,
  getDocs,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  imageUrl?: string;
  description?: string;
  sizes?: string[];
  listingType?: "sale" | "catalog_only";
  periodLabel?: string;
};

type CartItem = {
  product: Product;
  size: string;
  quantity: number;
  note: string;
};

type BannerSlide = {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  ctaText: string;
  imageUrl?: string;
  expiresAt?: string;
  active?: boolean;
};

type CustomerTab = "menu" | "katalog" | "info";

const DEFAULT_CATEGORIES = [
  "Sublimation",
  "Merchandise",
  "Sulaman",
  "DTF",
  "Silkscreen",
  "Roundneck SS",
  "Roundneck LS",
  "Muslimah A",
  "Muslimah B",
  "Polo",
  "V Neck",
  "Kemeja",
];

const FALLBACK_BANNERS: BannerSlide[] = [
  {
    id: "default-1",
    tag: "CETAKSU STUDIO",
    title: "Sublimation, Merchandise, Sulaman & Cetakan Baju",
    subtitle:
      "Semak menu produk kedai, rujuk koleksi katalog masa tertentu, atau buat tempahan terus.",
    ctaText: "Lihat Menu Produk",
    imageUrl: "",
  },
];

const DEFAULT_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];

function isBannerExpired(expiresAt?: string): boolean {
  if (!expiresAt) return false;
  const endTime = new Date(expiresAt).getTime();
  if (Number.isNaN(endTime)) return false;
  return Date.now() > endTime;
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<CustomerTab>("menu");

  const [banners, setBanners] = useState<BannerSlide[]>(FALLBACK_BANNERS);
  const [slideIndex, setSlideIndex] = useState(0);

  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [firestoreCategories, setFirestoreCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("Semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState("M");
  const [quantity, setQuantity] = useState(1);
  const [orderNote, setOrderNote] = useState("");

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "FPX" | "VISA" | "APPLE_PAY" | "GOOGLE_PAY"
  >("FPX");
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutNotice, setCheckoutNotice] = useState<{
    type: "success" | "cancel";
    sessionId?: string;
  } | null>(null);

  useEffect(() => {
    const q = query(collection(db, "categories"), orderBy("name", "asc"));
    const unsub = onSnapshot(q, (snap) => {
      const names = snap.docs
        .map((d) => String(d.data().name || "").trim())
        .filter((n) => n.length > 0);
      setFirestoreCategories(names);
    });
    return () => unsub();
  }, []);

  const categories = React.useMemo(() => {
    const base =
      firestoreCategories.length > 0
        ? firestoreCategories
        : DEFAULT_CATEGORIES;
    const existingProductCats = products
      .map((p) => String(p.category || "").trim())
      .filter((c) => c.length > 0);

    const merged: string[] = [];
    for (const cat of [...base, ...existingProductCats]) {
      if (!merged.some((m) => m.toLowerCase() === cat.toLowerCase())) {
        merged.push(cat);
      }
    }
    return ["Semua", ...merged];
  }, [firestoreCategories, products]);

  useEffect(() => {
    if (
      selectedCategory !== "Semua" &&
      !categories.some(
        (c) => c.toLowerCase() === selectedCategory.toLowerCase()
      )
    ) {
      setSelectedCategory("Semua");
    }
  }, [categories, selectedCategory]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const status = params.get("checkout");
    const sessionId = params.get("session_id") || undefined;

    if (status === "success") {
      setCheckoutNotice({ type: "success", sessionId });
      setCart([]);

      if (sessionId) {
        const sentKey = `cetaksu_receipt_sent_${sessionId}`;
        if (!sessionStorage.getItem(sentKey)) {
          sessionStorage.setItem(sentKey, "1");
          fetch("/api/send-receipt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }),
          }).catch((err) => console.error("Gagal panggil send-receipt:", err));
        }
      }

      window.history.replaceState({}, "", "/");
    } else if (status === "cancel") {
      setCheckoutNotice({ type: "cancel" });
      window.history.replaceState({}, "", "/");
    }
  }, []);

  useEffect(() => {
    const loadStoreData = async () => {
      try {
        const bannerQuery = query(
          collection(db, "banners"),
          orderBy("createdAt", "desc")
        );
        const bannerSnap = await getDocs(bannerQuery);
        const validBanners: BannerSlide[] = bannerSnap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              tag: String(data.tag || "CETAKSU"),
              title: String(data.title || ""),
              subtitle: String(data.subtitle || ""),
              ctaText: String(data.ctaText || "Lihat Menu Produk"),
              imageUrl: String(data.imageUrl || ""),
              expiresAt: String(data.expiresAt || ""),
              active: data.active !== false,
            };
          })
          .filter((b) => b.active && !isBannerExpired(b.expiresAt));

        if (validBanners.length > 0) {
          setBanners(validBanners);
          setSlideIndex(0);
        } else {
          setBanners(FALLBACK_BANNERS);
          setSlideIndex(0);
        }

        const snap = await getDocs(collection(db, "products"));
        const list: Product[] = snap.docs.map((docItem) => {
          const data = docItem.data();
          return {
            id: docItem.id,
            name: String(data.name || "Produk CETAKSU"),
            category: String(data.category || "Sublimation"),
            price: Number(data.price || 0),
            imageUrl: data.imageUrl ? String(data.imageUrl) : "",
            description: data.description
              ? String(data.description)
              : "Produk & perkhidmatan dari CETAKSU. Hubungi +60194138287 untuk info lanjut.",
            sizes:
              Array.isArray(data.sizes) && data.sizes.length > 0
                ? data.sizes.map(String)
                : DEFAULT_SIZES,
            listingType:
              data.listingType === "catalog_only" ? "catalog_only" : "sale",
            periodLabel: data.periodLabel ? String(data.periodLabel) : "",
          };
        });
        setProducts(list);
      } catch (err) {
        console.error("Gagal memuatkan data kedai:", err);
      } finally {
        setLoadingProducts(false);
      }
    };

    loadStoreData();
  }, []);

  const matchesCommonFilters = (item: Product) => {
    const matchCategory =
      selectedCategory === "Semua" ||
      item.category.toLowerCase() === selectedCategory.toLowerCase();
    const matchSearch =
      !searchQuery.trim() ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  };

  const saleProducts = products.filter(
    (item) => item.listingType !== "catalog_only" && matchesCommonFilters(item)
  );

  const catalogOnlyProducts = products.filter(
    (item) => item.listingType === "catalog_only" && matchesCommonFilters(item)
  );

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = cart.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  const openProductModal = (product: Product) => {
    const sizes =
      product.sizes && product.sizes.length > 0 ? product.sizes : DEFAULT_SIZES;
    setActiveProduct({ ...product, sizes });
    setSelectedSize(sizes.includes("M") ? "M" : sizes[0]);
    setQuantity(1);
    setOrderNote("");
    setCheckoutError("");
  };

  const handleAddToCart = () => {
    if (!activeProduct || activeProduct.listingType === "catalog_only") return;
    setCart((prev) => [
      ...prev,
      {
        product: activeProduct,
        size: selectedSize,
        quantity,
        note: orderNote.trim(),
      },
    ]);
    setActiveProduct(null);
    setCartOpen(true);
  };

  const updateCartQty = (index: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item, idx) =>
          idx === index ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeCartItem = (index: number) => {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError("");
    setSubmittingPayment(true);

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: customerName.trim(),
          email: customerEmail.trim(),
          phone: customerPhone.trim(),
          paymentMethod,
          items: cart.map((item) => ({
            name: item.product.name,
            price: item.product.price,
            quantity: item.quantity,
            size: item.size,
            note: item.note,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Gagal membuka halaman pembayaran Stripe.");
      }

      window.location.href = data.url;
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "Ralat semasa memproses pembayaran."
      );
      setSubmittingPayment(false);
    }
  };

  const activeBanner = banners[slideIndex] || banners[0];

  return (
    <div
      style={{
        background:
          "linear-gradient(180deg, #3C4D3E 0%, #2B382D 55%, #131D17 100%)",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        color: "#FFFFFF",
      }}
    >
      <style>{`
        :root {
          --bal-green: #3C4D3E;
          --bal-green-deep: #2B382D;
          --bal-black: #111312;
          --bal-white: #FFFFFF;
        }
        .bal-header {
          position: sticky;
          top: 0;
          z-index: 30;
          background: #111312;
          border-bottom: 1px solid #262C28;
          color: #FFFFFF;
        }
        .bal-nav-link {
          color: #E5ECE7;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
          background: transparent;
          border: none;
          cursor: pointer;
          padding: 6px 12px;
          border-radius: 999px;
          transition: color 0.15s ease, background 0.15s ease;
        }
        .bal-nav-link:hover {
          color: #FFFFFF;
          background: #1E2420;
        }
        .bal-nav-link.is-active {
          color: #FFFFFF;
          background: #3C4D3E;
        }
        .bal-icon-btn {
          width: 36px;
          height: 36px;
          border-radius: 999px;
          border: 1px solid #333B35;
          background: #1B1F1D;
          color: #FFFFFF;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: border-color 0.15s ease, background 0.15s ease;
        }
        .bal-icon-btn:hover {
          border-color: #3C4D3E;
          background: #3C4D3E;
        }
        .bal-btn-green {
          background: #3C4D3E;
          color: #FFFFFF;
          border: 1px solid #5F7A63;
          border-radius: 999px;
          font-weight: 800;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          transition: background 0.15s ease, transform 0.1s ease;
        }
        .bal-btn-green:hover:not(:disabled) {
          background: #2B382D;
        }
        .bal-btn-green:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .bal-btn-white {
          background: #FFFFFF;
          color: #111312;
          border: 1px solid #FFFFFF;
          border-radius: 999px;
          font-weight: 800;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          text-decoration: none;
          transition: background 0.15s ease, color 0.15s ease;
        }
        .bal-btn-white:hover {
          background: #EBF0EC;
        }
        .bal-cat-bar {
          background: #111312;
          border: 1px solid #262C28;
          border-radius: 18px;
          padding: 16px 18px;
          box-shadow: 0 10px 24px rgba(0, 0, 0, 0.25);
        }
        .bal-cat-pill {
          background: #1B1F1D;
          color: #E2E8E4;
          border: 1px solid #2E3630;
          border-radius: 999px;
          padding: 8px 16px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .bal-cat-pill:hover {
          border-color: #FFFFFF;
          color: #FFFFFF;
        }
        .bal-cat-pill.is-active {
          background: #FFFFFF;
          color: #111312;
          border-color: #FFFFFF;
          box-shadow: 0 4px 12px rgba(255, 255, 255, 0.16);
        }
        .bal-katalog-layout {
          display: grid;
          grid-template-columns: 245px minmax(0, 1fr);
          gap: 20px;
          align-items: start;
        }
        .bal-katalog-sidebar {
          background: #111312;
          border: 1px solid #262C28;
          border-radius: 18px;
          padding: 16px;
          position: sticky;
          top: 76px;
          box-shadow: 0 12px 26px rgba(0, 0, 0, 0.28);
        }
        .bal-side-btn {
          width: 100%;
          text-align: left;
          background: #181C1A;
          color: #E2E8E4;
          border: 1px solid #2A322C;
          border-radius: 12px;
          padding: 10px 13px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.14s ease;
        }
        .bal-side-btn:hover {
          border-color: #FFFFFF;
          color: #FFFFFF;
        }
        .bal-side-btn.is-active {
          background: #FFFFFF;
          color: #111312;
          border-color: #FFFFFF;
          font-weight: 800;
        }
        @media (max-width: 820px) {
          .bal-katalog-layout {
            grid-template-columns: 1fr;
          }
          .bal-katalog-sidebar {
            position: static;
          }
        }
        .bal-card {
          background: #FFFFFF;
          color: #111312;
          border: 2px solid #111312;
          border-radius: 18px;
          overflow: hidden;
          cursor: pointer;
          box-shadow: 0 10px 24px rgba(17, 19, 18, 0.28);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .bal-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 16px 30px rgba(17, 19, 18, 0.38);
        }
        .bal-size-chip {
          padding: 8px 14px;
          border-radius: 10px;
          border: 1px solid #C8D1CB;
          background: #FFFFFF;
          color: #111312;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
          transition: all 0.12s ease;
        }
        .bal-size-chip:hover {
          border-color: #111312;
        }
        .bal-size-chip.is-active {
          background: #3C4D3E;
          color: #FFFFFF;
          border-color: #3C4D3E;
        }
        .bal-pay-pill {
          background: #FFFFFF;
          color: #111312;
          border: 1px solid #C8D1CB;
          border-radius: 12px;
          padding: 13px 16px;
          font-size: 14px;
          font-weight: 800;
          cursor: pointer;
          text-align: left;
          transition: all 0.15s ease;
        }
        .bal-pay-pill.is-active {
          background: #111312;
          color: #FFFFFF;
          border-color: #3C4D3E;
        }
      `}</style>

      {/* BAR ATAS HITAM (#111312) — KEKAL UNTUK SEMUA TAB */}
      <header className="bal-header">
        <div className="cetaksu-header-inner">
          <button
            type="button"
            onClick={() => {
              setActiveTab("menu");
              setSelectedCategory("Semua");
              setSearchQuery("");
              setActiveProduct(null);
              setCheckoutOpen(false);
              setCartOpen(false);
            }}
            aria-label="Halaman Utama CETAKSU"
            style={{
              display: "inline-flex",
              alignItems: "center",
              background: "#FFFFFF",
              border: "none",
              padding: "4px 10px",
              borderRadius: "10px",
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <img
              src="/logo-cetaksu.png"
              alt="Logo CETAKSU Gerik"
              style={{
                height: "28px",
                width: "auto",
                maxWidth: "130px",
                objectFit: "contain",
                display: "block",
              }}
            />
          </button>

          <nav
            className="cetaksu-nav"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              flexWrap: "nowrap",
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab("menu")}
              className={`bal-nav-link ${activeTab === "menu" ? "is-active" : ""}`}
              style={{ whiteSpace: "nowrap" }}
            >
              Menu Produk
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("katalog")}
              className={`bal-nav-link ${
                activeTab === "katalog" ? "is-active" : ""
              }`}
              style={{ whiteSpace: "nowrap" }}
            >
              Katalog Sahaja
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSearch(false);
                setActiveTab("info");
              }}
              className={`bal-nav-link ${activeTab === "info" ? "is-active" : ""}`}
              style={{ whiteSpace: "nowrap" }}
            >
              Info Kedai
            </button>
          </nav>

          <div className="cetaksu-header-actions" style={{ flexShrink: 0 }}>
            {activeTab !== "info" && (
              <button
                type="button"
                onClick={() => setShowSearch((prev) => !prev)}
                aria-label="Cari Produk"
                className="bal-icon-btn"
              >
                <Search size={16} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Buka Troli"
              className="bal-btn-green"
              style={{ padding: "8px 14px", fontSize: "13px" }}
            >
              <ShoppingCart size={15} />
              <span>Troli</span>
              <span
                style={{
                  background: "#FFFFFF",
                  color: "#111312",
                  borderRadius: "999px",
                  padding: "1px 7px",
                  fontSize: "11px",
                  fontWeight: 900,
                }}
              >
                {totalItems}
              </span>
            </button>
          </div>
        </div>

        {activeTab !== "info" && showSearch && (
          <div
            className="cetaksu-search-bar"
            style={{ background: "#161A18", borderTopColor: "#262C28" }}
          >
            <div
              className="cetaksu-search-box"
              style={{
                background: "#FFFFFF",
                borderColor: "#FFFFFF",
                color: "#111312",
              }}
            >
              <Search size={15} color="#111312" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === "katalog"
                    ? "Cari item dalam katalog sahaja..."
                    : "Cari sublimation, merchandise, sulaman atau baju..."
                }
                className="cetaksu-search-input"
                style={{ color: "#111312" }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="btn-pill-outline"
                >
                  Kosongkan
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="cetaksu-main" style={{ flex: 1, width: "100%" }}>
        {checkoutNotice && (
          <div
            className="admin-box"
            style={{
              marginBottom: "20px",
              background: "#FFFFFF",
              color: "#111312",
              border: "2px solid #111312",
            }}
          >
            {checkoutNotice.type === "success" ? (
              <>
                <p
                  style={{
                    margin: 0,
                    fontSize: "16px",
                    fontWeight: 900,
                    color: "#3C4D3E",
                  }}
                >
                  Pembayaran Berjaya Diterima
                </p>
                <p
                  style={{
                    margin: "6px 0 0",
                    fontSize: "13px",
                    color: "#2D332F",
                  }}
                >
                  Resit pembayaran akan dihantar ke e-mel pelanggan yang
                  dimasukkan semasa checkout. Tempahan hanya untuk ambil di kedai
                  — hubungi <strong>+60194138287</strong> jika ada pertanyaan.
                </p>
                {checkoutNotice.sessionId && (
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "11px",
                      color: "#67726B",
                    }}
                  >
                    Rujukan Sesi: {checkoutNotice.sessionId}
                  </p>
                )}
              </>
            ) : (
              <>
                <p
                  style={{
                    margin: 0,
                    fontSize: "16px",
                    fontWeight: 900,
                    color: "#111312",
                  }}
                >
                  Pembayaran Dibatalkan
                </p>
                <p
                  style={{
                    margin: "6px 0 0",
                    fontSize: "13px",
                    color: "#444B46",
                  }}
                >
                  Tiada caj dikenakan. Anda boleh cuba semula bila-bila masa.
                </p>
              </>
            )}
            <button
              type="button"
              onClick={() => setCheckoutNotice(null)}
              className="btn-pill-outline"
              style={{ marginTop: "12px" }}
            >
              Tutup Mesej
            </button>
          </div>
        )}

        {/* TAB 1: MENU PRODUK (JUALAN & TEMPAHAN SAHAJA) */}
        {activeTab === "menu" && (
          <>
            <section
              className="cetaksu-hero"
              style={{
                backgroundImage: activeBanner.imageUrl
                  ? `url("${activeBanner.imageUrl}")`
                  : "linear-gradient(130deg, #111312 0%, #19221C 50%, #3C4D3E 100%)",
                backgroundSize: "cover",
                backgroundPosition: "center",
                border: "1px solid rgba(255, 255, 255, 0.22)",
                boxShadow: "0 18px 36px rgba(0, 0, 0, 0.25)",
              }}
            >
              <div
                className="cetaksu-hero-content"
                style={{
                  background: "rgba(17, 19, 18, 0.52)",
                  backdropFilter: "blur(4px)",
                  border: "1px solid rgba(255, 255, 255, 0.16)",
                  padding: "20px 24px",
                  borderRadius: "16px",
                  maxWidth: "450px",
                }}
              >
                <span
                  className="cetaksu-hero-tag"
                  style={{
                    background: "#FFFFFF",
                    color: "#111312",
                    fontWeight: 900,
                  }}
                >
                  {activeBanner.tag}
                </span>
                <h1
                  className="cetaksu-hero-title"
                  style={{
                    color: "#FFFFFF",
                    textShadow: "0 2px 10px rgba(0, 0, 0, 0.75)",
                  }}
                >
                  {activeBanner.title}
                </h1>
                <p
                  className="cetaksu-hero-sub"
                  style={{
                    color: "#F3F7F4",
                    textShadow: "0 1px 8px rgba(0, 0, 0, 0.75)",
                  }}
                >
                  {activeBanner.subtitle}
                </p>

                <div className="cetaksu-hero-actions">
                  <a
                    href="#senarai-jualan"
                    className="bal-btn-white"
                    style={{ padding: "11px 20px", fontSize: "13px" }}
                  >
                    <span>{activeBanner.ctaText}</span>
                    <ArrowRight size={15} />
                  </a>
                </div>
              </div>

              {banners.length > 1 && (
                <div className="cetaksu-dots">
                  {banners.map((b, idx) => (
                    <button
                      key={b.id}
                      type="button"
                      aria-label={`Banner ${idx + 1}`}
                      onClick={() => setSlideIndex(idx)}
                      className={`cetaksu-dot ${
                        slideIndex === idx ? "active" : ""
                      }`}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="cetaksu-section">
              <div className="bal-cat-bar">
                <div
                  className="cetaksu-section-head"
                  style={{ marginBottom: "12px" }}
                >
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 900,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      color: "#FFFFFF",
                      borderLeft: "3px solid #3C4D3E",
                      paddingLeft: "8px",
                    }}
                  >
                    Kategori Produk Kedai
                  </span>
                  {selectedCategory !== "Semua" && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("Semua")}
                      className="bal-btn-green"
                      style={{ padding: "5px 12px", fontSize: "11px" }}
                    >
                      Tunjuk Semua
                    </button>
                  )}
                </div>

                <div className="cetaksu-cat-list">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`bal-cat-pill ${
                        selectedCategory === cat ? "is-active" : ""
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section id="senarai-jualan" className="cetaksu-section">
              <div className="cetaksu-section-head">
                <h2 className="cetaksu-section-title" style={{ color: "#FFFFFF" }}>
                  {selectedCategory === "Semua"
                    ? "Menu Produk Dijual & Tempahan"
                    : `${selectedCategory} — Dijual & Tempahan`}
                </h2>
                <span
                  style={{
                    background: "#111312",
                    border: "1px solid rgba(255, 255, 255, 0.2)",
                    color: "#FFFFFF",
                    padding: "5px 13px",
                    borderRadius: "999px",
                    fontSize: "12px",
                    fontWeight: 800,
                  }}
                >
                  {saleProducts.length} item
                </span>
              </div>

              {loadingProducts ? (
                <div className="cetaksu-grid">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="bal-card"
                      style={{
                        height: "280px",
                        background: "rgba(255,255,255,0.88)",
                      }}
                    />
                  ))}
                </div>
              ) : saleProducts.length === 0 ? (
                <div
                  className="admin-box"
                  style={{
                    marginTop: "16px",
                    textAlign: "center",
                    background: "#FFFFFF",
                    color: "#111312",
                    border: "2px solid #111312",
                  }}
                >
                  <p style={{ margin: 0, fontWeight: 900, color: "#111312" }}>
                    Tiada produk jualan dalam kategori ini buat masa ini.
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "12px",
                      color: "#3C4D3E",
                      fontWeight: 700,
                    }}
                  >
                    Sila pilih kategori lain atau hubungi{" "}
                    <strong>+60194138287</strong> untuk pertanyaan.
                  </p>
                </div>
              ) : (
                <div className="cetaksu-grid">
                  {saleProducts.map((product) => (
                    <div
                      key={product.id}
                      onClick={() => openProductModal(product)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ")
                          openProductModal(product);
                      }}
                      className="bal-card"
                    >
                      <div
                        className="cetaksu-thumb"
                        style={{ background: "#F3F5F4" }}
                      >
                        {product.imageUrl ? (
                          <img src={product.imageUrl} alt={product.name} />
                        ) : (
                          <span
                            style={{
                              fontSize: "12px",
                              fontWeight: 700,
                              color: "#556159",
                            }}
                          >
                            Tiada Gambar
                          </span>
                        )}
                        <span
                          className="cetaksu-badge"
                          style={{
                            background: "#111312",
                            color: "#FFFFFF",
                          }}
                        >
                          {product.category}
                        </span>
                      </div>

                      <div
                        className="cetaksu-card-body"
                        style={{ background: "#FFFFFF" }}
                      >
                        <p
                          className="cetaksu-card-title"
                          style={{ color: "#111312" }}
                        >
                          {product.name}
                        </p>
                        <div className="cetaksu-card-foot">
                          <span
                            className="cetaksu-price"
                            style={{ color: "#111312" }}
                          >
                            RM {product.price.toFixed(2)}
                          </span>
                          <span
                            style={{
                              background: "#3C4D3E",
                              color: "#FFFFFF",
                              borderRadius: "999px",
                              padding: "5px 14px",
                              fontSize: "12px",
                              fontWeight: 800,
                            }}
                          >
                            Pilih
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* TAB 2: KATALOG SAHAJA (BAR KATEGORI DI TEPI + GRID DI SEBELAH) */}
        {activeTab === "katalog" && (
          <section className="cetaksu-section" style={{ marginTop: 0 }}>
            <div
              style={{
                background: "#111312",
                border: "1px solid #262C28",
                borderRadius: "18px",
                padding: "16px 20px",
                marginBottom: "18px",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div>
                <h1
                  style={{
                    margin: 0,
                    fontSize: "22px",
                    fontWeight: 900,
                    color: "#FFFFFF",
                  }}
                >
                  Katalog Sahaja (Masa Tertentu)
                </h1>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: "12px",
                    color: "#C5D4C9",
                  }}
                >
                  Rujukan koleksi katalog masa tertentu — tiada jualan terus di
                  web.
                </p>
              </div>
              <span
                style={{
                  background: "#3C4D3E",
                  color: "#FFFFFF",
                  padding: "6px 14px",
                  borderRadius: "999px",
                  fontSize: "12px",
                  fontWeight: 800,
                }}
              >
                {selectedCategory} • {catalogOnlyProducts.length} item
              </span>
            </div>

            <div className="bal-katalog-layout">
              {/* BAR KATEGORI DI TEPI */}
              <aside className="bal-katalog-sidebar">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: "12px",
                    paddingBottom: "10px",
                    borderBottom: "1px solid #262C28",
                  }}
                >
                  <span
                    style={{
                      fontSize: "11px",
                      fontWeight: 900,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      color: "#FFFFFF",
                      borderLeft: "3px solid #3C4D3E",
                      paddingLeft: "8px",
                    }}
                  >
                    Kategori Katalog
                  </span>
                  {selectedCategory !== "Semua" && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("Semua")}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#9DB0A2",
                        fontSize: "11px",
                        fontWeight: 800,
                        cursor: "pointer",
                        textDecoration: "underline",
                      }}
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "7px",
                  }}
                >
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`bal-side-btn ${
                        selectedCategory === cat ? "is-active" : ""
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </aside>

              {/* SENARAI ITEM KATALOG */}
              <div style={{ minWidth: 0 }}>
                {loadingProducts ? (
                  <p style={{ color: "#DCE4DE", fontSize: "14px" }}>
                    Memuatkan katalog...
                  </p>
                ) : catalogOnlyProducts.length === 0 ? (
                  <div
                    style={{
                      background: "#111312",
                      border: "1px solid #2A342D",
                      borderRadius: "16px",
                      padding: "24px",
                      textAlign: "center",
                      fontSize: "13px",
                      color: "#C5D4C9",
                    }}
                  >
                    Tiada item katalog masa tertentu dalam kategori{" "}
                    <strong style={{ color: "#FFFFFF" }}>
                      {selectedCategory}
                    </strong>{" "}
                    buat masa ini. Hubungi{" "}
                    <strong style={{ color: "#FFFFFF" }}>+60194138287</strong>{" "}
                    untuk rujukan koleksi kedai.
                  </div>
                ) : (
                  <div className="cetaksu-grid">
                    {catalogOnlyProducts.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => openProductModal(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ")
                            openProductModal(item);
                        }}
                        className="bal-card"
                      >
                        <div
                          className="cetaksu-thumb"
                          style={{ background: "#F3F5F4" }}
                        >
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt={item.name} />
                          ) : (
                            <span
                              style={{
                                fontSize: "12px",
                                fontWeight: 700,
                                color: "#556159",
                              }}
                            >
                              Tiada Gambar
                            </span>
                          )}
                          <span
                            className="cetaksu-badge"
                            style={{
                              background: "#3C4D3E",
                              color: "#FFFFFF",
                            }}
                          >
                            Katalog Sahaja
                          </span>
                        </div>

                        <div
                          className="cetaksu-card-body"
                          style={{ background: "#FFFFFF" }}
                        >
                          <p
                            className="cetaksu-card-title"
                            style={{ color: "#111312" }}
                          >
                            {item.name}
                          </p>
                          <p
                            style={{
                              margin: "4px 0 0",
                              fontSize: "11px",
                              color: "#525C55",
                              fontWeight: 700,
                            }}
                          >
                            {item.category}
                            {item.periodLabel ? ` • ${item.periodLabel}` : ""}
                          </p>
                          <div
                            className="cetaksu-card-foot"
                            style={{ marginTop: "10px" }}
                          >
                            <span
                              style={{
                                fontSize: "12px",
                                fontWeight: 800,
                                color: "#3C4D3E",
                              }}
                            >
                              {item.price > 0
                                ? `Rujukan RM ${item.price.toFixed(2)}`
                                : "Rujukan Katalog"}
                            </span>
                            <span
                              style={{
                                background: "#111312",
                                color: "#FFFFFF",
                                borderRadius: "999px",
                                padding: "5px 12px",
                                fontSize: "11px",
                                fontWeight: 800,
                              }}
                            >
                              Lihat Info
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: INFO KEDAI SAHAJA */}
        {activeTab === "info" && (
          <section className="cetaksu-section" style={{ marginTop: 0 }}>
            <div
              style={{
                background: "#111312",
                border: "1px solid #262C28",
                borderRadius: "20px",
                padding: "24px",
                boxShadow: "0 16px 34px rgba(0, 0, 0, 0.3)",
              }}
            >
              <h1
                style={{
                  margin: 0,
                  fontSize: "24px",
                  fontWeight: 900,
                  color: "#FFFFFF",
                }}
              >
                Info Kedai CETAKSU
              </h1>
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: "13px",
                  color: "#C5D4C9",
                }}
              >
                Maklumat ringkas perkhidmatan kedai, pengambilan tempahan dan
                saluran pertanyaan.
              </p>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                  gap: "14px",
                  marginTop: "20px",
                }}
              >
                <div
                  style={{
                    background: "#181C1A",
                    border: "1px solid #2A342D",
                    borderLeft: "4px solid #3C4D3E",
                    borderRadius: "14px",
                    padding: "16px",
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontSize: "11px",
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      color: "#9DB0A2",
                    }}
                  >
                    PERKHIDMATAN KEDAI
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "15px",
                      fontWeight: 800,
                      color: "#FFFFFF",
                    }}
                  >
                    Sublimation, Merchandise & Sulaman
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "13px",
                      lineHeight: 1.55,
                      color: "#D2DDD5",
                    }}
                  >
                    Termasuk cetakan baju, DTF, silkscreen, dan tempahan khas.
                  </p>
                </div>

                <div
                  style={{
                    background: "#181C1A",
                    border: "1px solid #2A342D",
                    borderLeft: "4px solid #3C4D3E",
                    borderRadius: "14px",
                    padding: "16px",
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontSize: "11px",
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      color: "#9DB0A2",
                    }}
                  >
                    PENGAMBILAN TEMPAHAN
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "15px",
                      fontWeight: 800,
                      color: "#FFFFFF",
                    }}
                  >
                    Ambil di Kedai Sahaja
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "13px",
                      lineHeight: 1.55,
                      color: "#D2DDD5",
                    }}
                  >
                    Tiada penghantaran ke rumah. Tempahan diambil terus di
                    kedai.
                  </p>
                </div>

                <div
                  style={{
                    background: "#181C1A",
                    border: "1px solid #2A342D",
                    borderLeft: "4px solid #3C4D3E",
                    borderRadius: "14px",
                    padding: "16px",
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontSize: "11px",
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      color: "#9DB0A2",
                    }}
                  >
                    HUBUNGI / WHATSAPP
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "15px",
                      fontWeight: 800,
                      color: "#FFFFFF",
                    }}
                  >
                    +60194138287
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "13px",
                      lineHeight: 1.55,
                      color: "#D2DDD5",
                    }}
                  >
                    Hubungi nombor ini untuk sebarang pertanyaan tempahan atau
                    katalog.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* FOOTER HITAM (#111312) — DUDUK DI BAWAH BETUL-BETUL */}
      <footer
        style={{
          background: "#111312",
          borderTop: "1px solid #262C28",
          color: "#DCE4DE",
          padding: "22px 18px",
          marginTop: "auto",
          width: "100%",
        }}
      >
        <div
          style={{
            maxWidth: "1200px",
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            fontSize: "12px",
          }}
        >
          <p style={{ margin: 0, fontWeight: 800, color: "#FFFFFF" }}>
            CETAKSU • Sublimation, Merchandise, Sulaman & Tempahan (Ambil di
            Kedai Sahaja)
          </p>
          <p style={{ margin: 0 }}>
            Pertanyaan / WhatsApp:{" "}
            <strong style={{ color: "#FFFFFF" }}>+60194138287</strong>
          </p>
        </div>
      </footer>

      {/* MODAL PRODUK / KATALOG */}
      {activeProduct && (
        <div className="cetaksu-backdrop">
          <div
            className="cetaksu-modal"
            style={{
              background: "#FFFFFF",
              color: "#111312",
              border: "2px solid #111312",
            }}
          >
            <button
              type="button"
              onClick={() => setActiveProduct(null)}
              aria-label="Tutup"
              className="cetaksu-close-btn"
            >
              <X size={16} />
            </button>

            <span
              className="cetaksu-badge"
              style={{
                position: "static",
                display: "inline-block",
                background:
                  activeProduct.listingType === "catalog_only"
                    ? "#3C4D3E"
                    : "#111312",
                color: "#FFFFFF",
              }}
            >
              {activeProduct.listingType === "catalog_only"
                ? `Katalog Sahaja • ${activeProduct.category}`
                : activeProduct.category}
            </span>
            <h2
              style={{
                margin: "10px 0 0",
                fontSize: "26px",
                fontWeight: 900,
                color: "#111312",
              }}
            >
              {activeProduct.name}
            </h2>

            <div className="cetaksu-modal-grid">
              <div
                className="cetaksu-modal-img-wrap"
                style={{ background: "#F3F5F4", borderColor: "#D5DDD7" }}
              >
                {activeProduct.imageUrl ? (
                  <img src={activeProduct.imageUrl} alt={activeProduct.name} />
                ) : (
                  <span
                    style={{
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#556159",
                    }}
                  >
                    Tiada Gambar Produk
                  </span>
                )}
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "18px",
                }}
              >
                <div>
                  {activeProduct.listingType === "catalog_only" ? (
                    <>
                      <p
                        style={{
                          margin: 0,
                          fontSize: "18px",
                          fontWeight: 900,
                          color: "#3C4D3E",
                        }}
                      >
                        {activeProduct.price > 0
                          ? `Harga Rujukan: RM ${activeProduct.price.toFixed(2)}`
                          : "Paparan Katalog Masa Tertentu"}
                      </p>
                      {activeProduct.periodLabel && (
                        <p
                          style={{
                            margin: "6px 0 0",
                            fontSize: "12px",
                            fontWeight: 800,
                            color: "#111312",
                          }}
                        >
                          Tempoh: {activeProduct.periodLabel}
                        </p>
                      )}
                      <p
                        style={{
                          margin: "12px 0 0",
                          fontSize: "14px",
                          lineHeight: 1.6,
                          color: "#333A35",
                        }}
                      >
                        {activeProduct.description}
                      </p>
                      <div
                        style={{
                          marginTop: "14px",
                          padding: "12px",
                          borderRadius: "12px",
                          background: "#F4F7F5",
                          borderLeft: "4px solid #3C4D3E",
                          fontSize: "12px",
                          color: "#111312",
                        }}
                      >
                        Item ini dipaparkan untuk rujukan katalog masa tertentu
                        sahaja (tiada jualan terus di web). Hubungi{" "}
                        <strong>+60194138287</strong> untuk pertanyaan.
                      </div>
                    </>
                  ) : (
                    <>
                      <p
                        style={{
                          margin: 0,
                          fontSize: "22px",
                          fontWeight: 900,
                          color: "#3C4D3E",
                        }}
                      >
                        RM {activeProduct.price.toFixed(2)}
                      </p>
                      <p
                        style={{
                          margin: "10px 0 18px",
                          fontSize: "14px",
                          lineHeight: 1.6,
                          color: "#333A35",
                        }}
                      >
                        {activeProduct.description}
                      </p>

                      <label
                        style={{
                          display: "block",
                          fontSize: "12px",
                          fontWeight: 800,
                          textTransform: "uppercase",
                          color: "#111312",
                        }}
                      >
                        Pilih Saiz
                      </label>
                      <div className="cetaksu-size-row">
                        {(activeProduct.sizes || DEFAULT_SIZES).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setSelectedSize(sz)}
                            className={`bal-size-chip ${
                              selectedSize === sz ? "is-active" : ""
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>

                      <div
                        style={{
                          marginTop: "18px",
                          display: "flex",
                          alignItems: "center",
                          gap: "14px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: 800,
                            textTransform: "uppercase",
                            color: "#111312",
                          }}
                        >
                          Kuantiti
                        </span>
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            border: "1px solid #111312",
                            borderRadius: "10px",
                            background: "#FFFFFF",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                            className="btn-icon-modern"
                            style={{
                              border: "none",
                              width: "34px",
                              height: "34px",
                              color: "#111312",
                            }}
                          >
                            <Minus size={14} />
                          </button>
                          <span
                            style={{
                              padding: "0 14px",
                              fontSize: "14px",
                              fontWeight: 900,
                              color: "#111312",
                            }}
                          >
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQuantity((q) => q + 1)}
                            className="btn-icon-modern"
                            style={{
                              border: "none",
                              width: "34px",
                              height: "34px",
                              color: "#111312",
                            }}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>

                      <div style={{ marginTop: "18px" }}>
                        <label
                          style={{
                            display: "block",
                            fontSize: "12px",
                            fontWeight: 800,
                            textTransform: "uppercase",
                            color: "#111312",
                          }}
                        >
                          Catatan Tempahan (Pilihan)
                        </label>
                        <input
                          type="text"
                          value={orderNote}
                          onChange={(e) => setOrderNote(e.target.value)}
                          placeholder="Contoh: Nama sulaman, rekaan sublimation, atau catatan"
                          className="cetaksu-input"
                          style={{
                            marginTop: "8px",
                            borderColor: "#C8D1CB",
                            color: "#111312",
                          }}
                        />
                      </div>
                    </>
                  )}
                </div>

                {activeProduct.listingType === "catalog_only" ? (
                  <button
                    type="button"
                    onClick={() => setActiveProduct(null)}
                    className="bal-btn-green"
                    style={{ padding: "14px 20px", fontSize: "14px" }}
                  >
                    Tutup Katalog
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    className="bal-btn-green"
                    style={{ padding: "14px 20px", fontSize: "14px" }}
                  >
                    Tambah ke Troli — RM{" "}
                    {(activeProduct.price * quantity).toFixed(2)}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LACI TROLI */}
      {cartOpen && !checkoutOpen && (
        <div className="cetaksu-drawer-backdrop">
          <div
            className="cetaksu-drawer"
            style={{
              background: "#FFFFFF",
              color: "#111312",
              borderLeft: "3px solid #111312",
            }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingBottom: "14px",
                  borderBottom: "1px solid #DCE3DE",
                }}
              >
                <div
                  style={{ display: "flex", alignItems: "center", gap: "8px" }}
                >
                  <span
                    style={{
                      width: "10px",
                      height: "10px",
                      borderRadius: "999px",
                      background: "#3C4D3E",
                    }}
                  />
                  <h2
                    style={{
                      margin: 0,
                      fontSize: "18px",
                      fontWeight: 900,
                      color: "#111312",
                    }}
                  >
                    Troli Tempahan
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="cetaksu-close-btn"
                  style={{ position: "static" }}
                >
                  <X size={16} />
                </button>
              </div>

              {cart.length === 0 ? (
                <p
                  style={{
                    marginTop: "36px",
                    textAlign: "center",
                    fontSize: "14px",
                    color: "#525C55",
                  }}
                >
                  Troli masih kosong. Pilih produk dari menu kedai untuk mula.
                </p>
              ) : (
                <div
                  style={{
                    marginTop: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  {cart.map((item, idx) => (
                    <div
                      key={`${item.product.id}-${idx}`}
                      style={{
                        border: "1px solid #111312",
                        background: "#F7F9F8",
                        borderRadius: "16px",
                        padding: "14px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: "8px",
                        }}
                      >
                        <div>
                          <p
                            style={{
                              margin: 0,
                              fontWeight: 800,
                              fontSize: "14px",
                              color: "#111312",
                            }}
                          >
                            {item.product.name}
                          </p>
                          <p
                            style={{
                              margin: "4px 0 0",
                              fontSize: "12px",
                              color: "#525C55",
                            }}
                          >
                            {item.product.category} • Saiz {item.size}
                          </p>
                          {item.note && (
                            <p
                              style={{
                                margin: "4px 0 0",
                                fontSize: "12px",
                                color: "#3C4D3E",
                                fontWeight: 700,
                              }}
                            >
                              Catatan: {item.note}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCartItem(idx)}
                          className="btn-icon-modern"
                          style={{
                            width: "32px",
                            height: "32px",
                            borderColor: "#111312",
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div
                        style={{
                          marginTop: "12px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            border: "1px solid #111312",
                            borderRadius: "8px",
                            background: "#FFFFFF",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => updateCartQty(idx, -1)}
                            style={{
                              border: "none",
                              background: "transparent",
                              padding: "5px 8px",
                              cursor: "pointer",
                              color: "#111312",
                            }}
                          >
                            <Minus size={12} />
                          </button>
                          <span
                            style={{
                              padding: "0 8px",
                              fontSize: "12px",
                              fontWeight: 800,
                              color: "#111312",
                            }}
                          >
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(idx, 1)}
                            style={{
                              border: "none",
                              background: "transparent",
                              padding: "5px 8px",
                              cursor: "pointer",
                              color: "#111312",
                            }}
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        <span
                          style={{
                            fontSize: "14px",
                            fontWeight: 900,
                            color: "#3C4D3E",
                          }}
                        >
                          RM {(item.product.price * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div
                style={{
                  borderTop: "1px solid #DCE3DE",
                  paddingTop: "16px",
                  marginTop: "20px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "16px",
                    fontWeight: 900,
                    marginBottom: "14px",
                    color: "#111312",
                  }}
                >
                  <span>Jumlah</span>
                  <span>RM {totalAmount.toFixed(2)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    setCheckoutError("");
                    setCheckoutOpen(true);
                  }}
                  className="bal-btn-green"
                  style={{ width: "100%", padding: "14px 20px", fontSize: "14px" }}
                >
                  Teruskan ke Pembayaran
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL CHECKOUT */}
      {checkoutOpen && (
        <div className="cetaksu-backdrop">
          <div
            className="cetaksu-modal"
            style={{
              background: "#FFFFFF",
              color: "#111312",
              border: "2px solid #111312",
            }}
          >
            <button
              type="button"
              onClick={() => setCheckoutOpen(false)}
              className="cetaksu-close-btn"
            >
              <X size={16} />
            </button>

            <h2
              style={{
                margin: 0,
                fontSize: "24px",
                fontWeight: 900,
                color: "#111312",
              }}
            >
              Semak Tempahan & Bayaran
            </h2>

            <form onSubmit={handleCheckoutSubmit} className="cetaksu-modal-grid">
              <div
                className="admin-box"
                style={{
                  background: "#F7F9F8",
                  borderColor: "#111312",
                  padding: "20px",
                }}
              >
                <p
                  style={{
                    margin: "0 0 12px",
                    fontSize: "12px",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    color: "#3C4D3E",
                  }}
                >
                  Ringkasan Tempahan
                </p>
                {cart.map((item, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "14px",
                      marginBottom: "8px",
                      color: "#111312",
                    }}
                  >
                    <span>
                      {item.product.name} ({item.size}) x{item.quantity}
                    </span>
                    <strong>
                      RM {(item.product.price * item.quantity).toFixed(2)}
                    </strong>
                  </div>
                ))}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    borderTop: "1px solid #CFD8D2",
                    paddingTop: "10px",
                    marginTop: "10px",
                    fontSize: "16px",
                    fontWeight: 900,
                    color: "#111312",
                  }}
                >
                  <span>Jumlah Bayaran</span>
                  <span style={{ color: "#3C4D3E" }}>
                    RM {totalAmount.toFixed(2)}
                  </span>
                </div>

                <div
                  style={{
                    marginTop: "16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nama penuh"
                    className="cetaksu-input"
                    style={{ borderColor: "#C8D1CB", color: "#111312" }}
                  />
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="E-mel (untuk hantar resit tempahan)"
                    className="cetaksu-input"
                    style={{ borderColor: "#C8D1CB", color: "#111312" }}
                  />
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="No. telefon / WhatsApp"
                    className="cetaksu-input"
                    style={{ borderColor: "#C8D1CB", color: "#111312" }}
                  />
                  <div
                    style={{
                      border: "1px solid #111312",
                      borderLeft: "4px solid #3C4D3E",
                      borderRadius: "12px",
                      padding: "10px 12px",
                      background: "#FFFFFF",
                      fontSize: "12px",
                      lineHeight: 1.5,
                    }}
                  >
                    <p
                      style={{ margin: 0, fontWeight: 800, color: "#111312" }}
                    >
                      Ambil di Kedai Sahaja
                    </p>
                    <p style={{ margin: "2px 0 0", color: "#444B46" }}>
                      Tiada perkhidmatan penghantaran ke rumah. Sila ambil
                      tempahan di kedai; jika ada sebarang pertanyaan, hubungi{" "}
                      <strong>+60194138287</strong>.
                    </p>
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "16px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <p
                    style={{
                      margin: 0,
                      fontSize: "12px",
                      fontWeight: 800,
                      textTransform: "uppercase",
                      color: "#111312",
                    }}
                  >
                    Pilih Kaedah Bayaran
                  </p>
                  {(
                    [
                      { id: "FPX", label: "FPX" },
                      { id: "VISA", label: "VISA / MASTERCARD" },
                      { id: "APPLE_PAY", label: "APPLE PAY" },
                      { id: "GOOGLE_PAY", label: "GOOGLE PAY" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`bal-pay-pill ${
                        paymentMethod === opt.id ? "is-active" : ""
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {checkoutError && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#b91c1c",
                    }}
                  >
                    {checkoutError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="bal-btn-green"
                  style={{ padding: "14px 20px", fontSize: "14px" }}
                >
                  {submittingPayment
                    ? "Membuka Stripe..."
                    : `Bayar dengan ${paymentMethod.replace(
                        "_",
                        " "
                      )} (RM ${totalAmount.toFixed(2)})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
