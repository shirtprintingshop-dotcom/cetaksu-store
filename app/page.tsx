"use client";

import React, { useEffect, useState } from "react";
import { ShoppingCart, X, Plus, Minus, Trash2, Search, ArrowRight } from "lucide-react";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";

type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  imageUrl?: string;
  description?: string;
  sizes?: string[];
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

const CATEGORIES = [
  "Semua",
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
    title: "Cetakan Baju Yang Kemas, Tahan Lama & Moden",
    subtitle:
      "Roundneck SS, Roundneck LS, Muslimah A, Muslimah B, Polo, V Neck dan Kemeja untuk tempahan individu, kelab serta acara.",
    ctaText: "Lihat Katalog",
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
  const [banners, setBanners] = useState<BannerSlide[]>(FALLBACK_BANNERS);
  const [slideIndex, setSlideIndex] = useState(0);

  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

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
  const [paymentMethod, setPaymentMethod] = useState<"FPX" | "VISA" | "APPLE_PAY" | "GOOGLE_PAY">("FPX");
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutNotice, setCheckoutNotice] = useState<{
    type: "success" | "cancel";
    sessionId?: string;
  } | null>(null);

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
        const bannerQuery = query(collection(db, "banners"), orderBy("createdAt", "desc"));
        const bannerSnap = await getDocs(bannerQuery);
        const validBanners: BannerSlide[] = bannerSnap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              tag: String(data.tag || "CETAKSU"),
              title: String(data.title || ""),
              subtitle: String(data.subtitle || ""),
              ctaText: String(data.ctaText || "Lihat Katalog"),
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
            category: String(data.category || "Roundneck SS"),
            price: Number(data.price || 0),
            imageUrl: data.imageUrl ? String(data.imageUrl) : "",
            description: data.description
              ? String(data.description)
              : "Cetakan berkualiti dari CETAKSU. Sila pilih saiz dan kuantiti.",
            sizes:
              Array.isArray(data.sizes) && data.sizes.length > 0
                ? data.sizes.map(String)
                : DEFAULT_SIZES,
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

  const filteredProducts = products.filter((item) => {
    const matchCategory = selectedCategory === "Semua" || item.category === selectedCategory;
    const matchSearch =
      !searchQuery.trim() ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  const openProductModal = (product: Product) => {
    const sizes = product.sizes && product.sizes.length > 0 ? product.sizes : DEFAULT_SIZES;
    setActiveProduct({ ...product, sizes });
    setSelectedSize(sizes.includes("M") ? "M" : sizes[0]);
    setQuantity(1);
    setOrderNote("");
    setCheckoutError("");
  };

  const handleAddToCart = () => {
    if (!activeProduct) return;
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
    <div style={{ background: "#F5F8F6", minHeight: "100vh", color: "#141E18" }}>
      <style>{`
        :root {
          --brand-green: #3C4D3E;
          --brand-green-dark: #2B382D;
          --brand-green-soft: #EBF0EC;
          --brand-border: #D3DDD5;
        }
        .store-primary-btn {
          background: #3C4D3E;
          color: #FFFFFF;
          border: 1px solid #3C4D3E;
          border-radius: 999px;
          font-weight: 800;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          transition: background 0.15s ease;
        }
        .store-primary-btn:hover:not(:disabled) {
          background: #2B382D;
        }
        .store-primary-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .store-cat-pill {
          background: #FFFFFF;
          color: #263329;
          border: 1px solid #D3DDD5;
          border-radius: 999px;
          padding: 8px 16px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .store-cat-pill:hover {
          border-color: #3C4D3E;
          background: #EBF0EC;
        }
        .store-cat-pill.is-active {
          background: #3C4D3E;
          color: #FFFFFF;
          border-color: #3C4D3E;
        }
        .store-product-card {
          background: #FFFFFF;
          border: 1px solid #D3DDD5;
          border-radius: 16px;
          overflow: hidden;
          cursor: pointer;
          transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
        }
        .store-product-card:hover {
          transform: translateY(-2px);
          border-color: #3C4D3E;
          box-shadow: 0 10px 24px rgba(60, 77, 62, 0.12);
        }
        .store-size-chip {
          padding: 8px 14px;
          border-radius: 10px;
          border: 1px solid #C6D2C8;
          background: #FFFFFF;
          color: #1F2B23;
          font-size: 13px;
          font-weight: 800;
          cursor: pointer;
        }
        .store-size-chip.is-active {
          background: #3C4D3E;
          color: #FFFFFF;
          border-color: #3C4D3E;
        }
      `}</style>

      <header className="cetaksu-header">
        <div className="cetaksu-header-inner">
          <button
            type="button"
            onClick={() => {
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
              background: "transparent",
              border: "none",
              padding: 0,
              cursor: "pointer",
              flexShrink: 0,
            }}
          >
            <img
              src="/logo-cetaksu.png"
              alt="Logo CETAKSU Gerik"
              style={{
                height: "32px",
                width: "auto",
                maxWidth: "135px",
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
              gap: "24px",
              flexWrap: "nowrap",
            }}
          >
            <a href="#kategori" className="cetaksu-nav-link" style={{ whiteSpace: "nowrap" }}>
              Kategori
            </a>
            <a href="#katalog" className="cetaksu-nav-link" style={{ whiteSpace: "nowrap" }}>
              Katalog
            </a>
            <button
              type="button"
              onClick={() => {
                if (cart.length > 0) {
                  setCheckoutError("");
                  setCheckoutOpen(true);
                } else {
                  setCartOpen(true);
                }
              }}
              className="cetaksu-nav-link"
              style={{ whiteSpace: "nowrap" }}
            >
              Tempahan
            </button>
          </nav>

          <div className="cetaksu-header-actions" style={{ flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setShowSearch((prev) => !prev)}
              aria-label="Cari Produk"
              className="btn-icon-modern"
            >
              <Search size={16} />
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Buka Troli"
              className="store-primary-btn"
              style={{ padding: "8px 14px", fontSize: "13px" }}
            >
              <ShoppingCart size={15} />
              <span>Troli</span>
              <span
                style={{
                  background: "#FFFFFF",
                  color: "#3C4D3E",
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

        {showSearch && (
          <div className="cetaksu-search-bar">
            <div className="cetaksu-search-box">
              <Search size={15} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari rekaan atau jenis baju..."
                className="cetaksu-search-input"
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

      <main className="cetaksu-main">
        {checkoutNotice && (
          <div
            className="admin-box"
            style={{
              marginBottom: "20px",
              background: "#FFFFFF",
              borderColor: "#3C4D3E",
            }}
          >
            {checkoutNotice.type === "success" ? (
              <>
                <p style={{ margin: 0, fontSize: "16px", fontWeight: 900, color: "#2B382D" }}>
                  Pembayaran Berjaya Diterima
                </p>
                <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#4A5A4E" }}>
                  Resit pembayaran akan dihantar ke e-mel pelanggan yang dimasukkan semasa checkout. Tempahan hanya untuk ambil di kedai — hubungi <strong>+60194138287</strong> jika ada pertanyaan.
                </p>
                {checkoutNotice.sessionId && (
                  <p style={{ margin: "6px 0 0", fontSize: "11px", color: "#6E7E73" }}>
                    Rujukan Sesi: {checkoutNotice.sessionId}
                  </p>
                )}
              </>
            ) : (
              <>
                <p style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>
                  Pembayaran Dibatalkan
                </p>
                <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#555555" }}>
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

        <section
          className="cetaksu-hero"
          style={{
            backgroundImage: activeBanner.imageUrl
              ? `linear-gradient(135deg, rgba(43,56,45,0.88) 0%, rgba(60,77,62,0.76) 100%), url("${activeBanner.imageUrl}")`
              : "linear-gradient(135deg, #2B382D 0%, #3C4D3E 100%)",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="cetaksu-hero-content">
            <span
              className="cetaksu-hero-tag"
              style={{
                background: "rgba(255, 255, 255, 0.14)",
                border: "1px solid rgba(255, 255, 255, 0.28)",
                color: "#FFFFFF",
              }}
            >
              {activeBanner.tag}
            </span>
            <h1 className="cetaksu-hero-title">{activeBanner.title}</h1>
            <p className="cetaksu-hero-sub">{activeBanner.subtitle}</p>

            <div className="cetaksu-hero-actions">
              <a
                href="#katalog"
                className="btn-pill-white"
                style={{ color: "#2B382D" }}
              >
                <span>{activeBanner.ctaText}</span>
                <ArrowRight size={15} />
              </a>
              <button
                type="button"
                onClick={() => setSelectedCategory("Roundneck SS")}
                className="btn-pill-light"
              >
                Roundneck SS
              </button>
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
                  className={`cetaksu-dot ${slideIndex === idx ? "active" : ""}`}
                />
              ))}
            </div>
          )}
        </section>

        <section id="kategori" className="cetaksu-section">
          <div className="cetaksu-section-head">
            <span className="cetaksu-section-label" style={{ color: "#3C4D3E" }}>
              Kategori
            </span>
            {selectedCategory !== "Semua" && (
              <button
                type="button"
                onClick={() => setSelectedCategory("Semua")}
                className="btn-pill-outline"
              >
                Tunjuk Semua
              </button>
            )}
          </div>

          <div className="cetaksu-cat-list">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`store-cat-pill ${selectedCategory === cat ? "is-active" : ""}`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        <section id="katalog" className="cetaksu-section">
          <div className="cetaksu-section-head">
            <h2 className="cetaksu-section-title">
              {selectedCategory === "Semua" ? "Semua Produk" : selectedCategory}
            </h2>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "#4A5A4E" }}>
              {filteredProducts.length} item
            </span>
          </div>

          {loadingProducts ? (
            <div className="cetaksu-grid">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="store-product-card"
                  style={{ height: "280px", background: "#EBF0EC" }}
                />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="admin-box" style={{ marginTop: "20px", textAlign: "center", background: "#FFFFFF" }}>
              <p style={{ margin: 0, fontWeight: 800 }}>
                Tiada produk dalam kategori ini buat masa ini.
              </p>
              <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#555555" }}>
                Sila pilih kategori lain atau hubungi <strong>+60194138287</strong> untuk pertanyaan.
              </p>
            </div>
          ) : (
            <div className="cetaksu-grid">
              {filteredProducts.map((product) => (
                <div
                  key={product.id}
                  onClick={() => openProductModal(product)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") openProductModal(product);
                  }}
                  className="store-product-card"
                >
                  <div className="cetaksu-thumb">
                    {product.imageUrl ? (
                      <img src={product.imageUrl} alt={product.name} />
                    ) : (
                      <span style={{ fontSize: "12px", fontWeight: 700, color: "#6E7E73" }}>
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
                      {product.category}
                    </span>
                  </div>

                  <div className="cetaksu-card-body">
                    <p className="cetaksu-card-title">{product.name}</p>
                    <div className="cetaksu-card-foot">
                      <span className="cetaksu-price" style={{ color: "#2B382D" }}>
                        RM {product.price.toFixed(2)}
                      </span>
                      <span
                        style={{
                          background: "#EBF0EC",
                          color: "#2B382D",
                          border: "1px solid #B8C7BC",
                          borderRadius: "999px",
                          padding: "5px 12px",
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
      </main>

      {activeProduct && (
        <div className="cetaksu-backdrop">
          <div className="cetaksu-modal">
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
                background: "#3C4D3E",
                color: "#FFFFFF",
              }}
            >
              {activeProduct.category}
            </span>
            <h2 style={{ margin: "10px 0 0", fontSize: "26px", fontWeight: 900 }}>
              {activeProduct.name}
            </h2>

            <div className="cetaksu-modal-grid">
              <div className="cetaksu-modal-img-wrap">
                {activeProduct.imageUrl ? (
                  <img src={activeProduct.imageUrl} alt={activeProduct.name} />
                ) : (
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#6E7E73" }}>
                    Tiada Gambar Produk
                  </span>
                )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "18px" }}>
                <div>
                  <p style={{ margin: 0, fontSize: "22px", fontWeight: 900, color: "#2B382D" }}>
                    RM {activeProduct.price.toFixed(2)}
                  </p>
                  <p style={{ margin: "10px 0 18px", fontSize: "14px", lineHeight: 1.6, color: "#4A5A4E" }}>
                    {activeProduct.description}
                  </p>

                  <label style={{ display: "block", fontSize: "12px", fontWeight: 800, textTransform: "uppercase" }}>
                    Pilih Saiz
                  </label>
                  <div className="cetaksu-size-row">
                    {(activeProduct.sizes || DEFAULT_SIZES).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSelectedSize(sz)}
                        className={`store-size-chip ${selectedSize === sz ? "is-active" : ""}`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>

                  <div style={{ marginTop: "18px", display: "flex", alignItems: "center", gap: "14px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 800, textTransform: "uppercase" }}>
                      Kuantiti
                    </span>
                    <div style={{ display: "inline-flex", alignItems: "center", border: "1px solid #C6D2C8", borderRadius: "10px" }}>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="btn-icon-modern"
                        style={{ border: "none", width: "34px", height: "34px" }}
                      >
                        <Minus size={14} />
                      </button>
                      <span style={{ padding: "0 14px", fontSize: "14px", fontWeight: 800 }}>
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => q + 1)}
                        className="btn-icon-modern"
                        style={{ border: "none", width: "34px", height: "34px" }}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>

                  <div style={{ marginTop: "18px" }}>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 800, textTransform: "uppercase" }}>
                      Catatan Tempahan (Pilihan)
                    </label>
                    <input
                      type="text"
                      value={orderNote}
                      onChange={(e) => setOrderNote(e.target.value)}
                      placeholder="Contoh: Nama cetakan atau catatan tambahan"
                      className="cetaksu-input"
                      style={{ marginTop: "8px" }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="store-primary-btn"
                  style={{ padding: "14px 20px", fontSize: "14px" }}
                >
                  Tambah ke Troli — RM {(activeProduct.price * quantity).toFixed(2)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {cartOpen && !checkoutOpen && (
        <div className="cetaksu-drawer-backdrop">
          <div className="cetaksu-drawer">
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: "14px", borderBottom: "1px solid #D3DDD5" }}>
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 900, color: "#2B382D" }}>
                  Troli Tempahan
                </h2>
                <button type="button" onClick={() => setCartOpen(false)} className="cetaksu-close-btn" style={{ position: "static" }}>
                  <X size={16} />
                </button>
              </div>

              {cart.length === 0 ? (
                <p style={{ marginTop: "36px", textAlign: "center", fontSize: "14px", color: "#55665A" }}>
                  Troli masih kosong. Pilih baju untuk mula menempah.
                </p>
              ) : (
                <div style={{ marginTop: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
                  {cart.map((item, idx) => (
                    <div
                      key={`${item.product.id}-${idx}`}
                      style={{ border: "1px solid #D3DDD5", background: "#F5F8F6", borderRadius: "16px", padding: "14px" }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                        <div>
                          <p style={{ margin: 0, fontWeight: 800, fontSize: "14px" }}>{item.product.name}</p>
                          <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#55665A" }}>
                            {item.product.category} • Saiz {item.size}
                          </p>
                          {item.note && (
                            <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#2B382D" }}>
                              Catatan: {item.note}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCartItem(idx)}
                          className="btn-icon-modern"
                          style={{ width: "32px", height: "32px" }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div style={{ marginTop: "12px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", border: "1px solid #C6D2C8", borderRadius: "8px", background: "#FFFFFF" }}>
                          <button type="button" onClick={() => updateCartQty(idx, -1)} style={{ border: "none", background: "transparent", padding: "5px 8px", cursor: "pointer" }}>
                            <Minus size={12} />
                          </button>
                          <span style={{ padding: "0 8px", fontSize: "12px", fontWeight: 800 }}>{item.quantity}</span>
                          <button type="button" onClick={() => updateCartQty(idx, 1)} style={{ border: "none", background: "transparent", padding: "5px 8px", cursor: "pointer" }}>
                            <Plus size={12} />
                          </button>
                        </div>
                        <span style={{ fontSize: "14px", fontWeight: 900, color: "#2B382D" }}>
                          RM {(item.product.price * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <div style={{ borderTop: "1px solid #D3DDD5", paddingTop: "16px", marginTop: "20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "16px", fontWeight: 900, marginBottom: "14px" }}>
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
                  className="store-primary-btn"
                  style={{ width: "100%", padding: "14px 20px", fontSize: "14px" }}
                >
                  Teruskan ke Pembayaran
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {checkoutOpen && (
        <div className="cetaksu-backdrop">
          <div className="cetaksu-modal">
            <button type="button" onClick={() => setCheckoutOpen(false)} className="cetaksu-close-btn">
              <X size={16} />
            </button>

            <h2 style={{ margin: 0, fontSize: "24px", fontWeight: 900, color: "#2B382D" }}>
              Semak Tempahan & Bayaran
            </h2>

            <form onSubmit={handleCheckoutSubmit} className="cetaksu-modal-grid">
              <div className="admin-box" style={{ background: "#F5F8F6", borderColor: "#D3DDD5", padding: "20px" }}>
                <p style={{ margin: "0 0 12px", fontSize: "12px", fontWeight: 800, textTransform: "uppercase", color: "#4A5A4E" }}>
                  Ringkasan Tempahan
                </p>
                {cart.map((item, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: "14px", marginBottom: "8px" }}>
                    <span>
                      {item.product.name} ({item.size}) x{item.quantity}
                    </span>
                    <strong>RM {(item.product.price * item.quantity).toFixed(2)}</strong>
                  </div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #C6D2C8", paddingTop: "10px", marginTop: "10px", fontSize: "16px", fontWeight: 900, color: "#2B382D" }}>
                  <span>Jumlah Bayaran</span>
                  <span>RM {totalAmount.toFixed(2)}</span>
                </div>

                <div style={{ marginTop: "16px", display: "flex", flexDirection: "column", gap: "10px" }}>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Nama penuh"
                    className="cetaksu-input"
                  />
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="E-mel (untuk hantar resit tempahan)"
                    className="cetaksu-input"
                  />
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="No. telefon / WhatsApp"
                    className="cetaksu-input"
                  />
                  <div
                    style={{
                      border: "1px solid #C6D2C8",
                      borderRadius: "12px",
                      padding: "10px 12px",
                      background: "#FFFFFF",
                      fontSize: "12px",
                      lineHeight: 1.5,
                    }}
                  >
                    <p style={{ margin: 0, fontWeight: 800, color: "#2B382D" }}>Ambil di Kedai Sahaja</p>
                    <p style={{ margin: "2px 0 0", color: "#4A5A4E" }}>
                      Tiada perkhidmatan penghantaran ke rumah. Sila ambil tempahan di kedai; jika ada sebarang pertanyaan, hubungi{" "}
                      <strong>+60194138287</strong>.
                    </p>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "16px" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <p style={{ margin: 0, fontSize: "12px", fontWeight: 800, textTransform: "uppercase", color: "#4A5A4E" }}>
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
                      className={`store-cat-pill ${paymentMethod === opt.id ? "is-active" : ""}`}
                      style={{ padding: "14px 18px", fontSize: "14px", borderRadius: "12px" }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {checkoutError && (
                  <p style={{ margin: 0, fontSize: "13px", fontWeight: 700, color: "#b91c1c" }}>
                    {checkoutError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="store-primary-btn"
                  style={{ padding: "14px 20px", fontSize: "14px" }}
                >
                  {submittingPayment
                    ? "Membuka Stripe..."
                    : `Bayar dengan ${paymentMethod.replace("_", " ")} (RM ${totalAmount.toFixed(2)})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
