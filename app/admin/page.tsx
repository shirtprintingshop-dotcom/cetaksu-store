"use client";

import React, { useEffect, useState } from "react";
import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  User,
} from "firebase/auth";
import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  doc,
  query,
  orderBy,
} from "firebase/firestore";
import { auth, db, CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET } from "@/lib/firebase";

const ADMIN_CATEGORIES = [
  "Roundneck SS",
  "Roundneck LS",
  "Muslimah A",
  "Muslimah B",
  "Polo",
  "V Neck",
  "Kemeja",
];

type AdminSection = "orders" | "products" | "banners";

type ProductItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  imageUrl: string;
  description: string;
};

type BannerItem = {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  ctaText: string;
  imageUrl: string;
  expiresAt: string;
  active: boolean;
  createdAt: number;
};

type OrderLineItem = {
  name: string;
  size?: string;
  quantity: number;
  price: number;
  note?: string;
};

type OrderStatusType = "Baru" | "Sedang Diproses" | "Siap" | "Dibatalkan";

type OrderItem = {
  id: string;
  customerName: string;
  customerEmail: string;
  items: OrderLineItem[];
  totalAmount: number;
  paymentStatus: string;
  orderStatus: OrderStatusType;
  stripeSessionId: string;
  createdAt: number;
};

function isBannerExpired(expiresAt?: string): boolean {
  if (!expiresAt) return false;
  const endTime = new Date(expiresAt).getTime();
  if (Number.isNaN(endTime)) return false;
  return Date.now() > endTime;
}

function getBannerStatusLabel(item: BannerItem): string {
  const expired = isBannerExpired(item.expiresAt);
  if (!item.active && expired) return "DIMATIKAN MANUAL & TAMAT TEMPOH";
  if (!item.active) return "DIMATIKAN MANUAL";
  if (expired) return "TAMAT TEMPOH";
  return "AKTIF DI WEB";
}

function normalizeOrderStatus(raw?: string): OrderStatusType {
  if (raw === "Sedang Diproses" || raw === "Siap" || raw === "Dibatalkan") {
    return raw;
  }
  return "Baru";
}

function getOrderBadgeStyle(status: OrderStatusType): React.CSSProperties {
  switch (status) {
    case "Siap":
      return {
        backgroundColor: "#3C4D3E",
        color: "#E8F5E9",
        border: "1px solid #6E8F72",
      };
    case "Sedang Diproses":
      return {
        backgroundColor: "#1E3A2F",
        color: "#A7F3D0",
        border: "1px solid #34D399",
      };
    case "Dibatalkan":
      return {
        backgroundColor: "#3F1D1D",
        color: "#FCA5A5",
        border: "1px solid #EF4444",
      };
    default:
      return {
        backgroundColor: "#3D2E14",
        color: "#FCD34D",
        border: "1px solid #F59E0B",
      };
  }
}

export default function AdminPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminSection>("orders");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  // State Banner Iklan
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [bannerTag, setBannerTag] = useState("CETAKSU STUDIO");
  const [bannerTitle, setBannerTitle] = useState("");
  const [bannerSubtitle, setBannerSubtitle] = useState("");
  const [bannerCta, setBannerCta] = useState("Lihat Katalog");
  const [bannerExpiresAt, setBannerExpiresAt] = useState("");
  const [noExpiry, setNoExpiry] = useState(true);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [savingBanner, setSavingBanner] = useState(false);
  const [bannerMsg, setBannerMsg] = useState("");

  // State Produk
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [name, setName] = useState("");
  const [category, setCategory] = useState(ADMIN_CATEGORIES[0]);
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  // State Order Masuk
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderFilter, setOrderFilter] = useState<"Semua" | OrderStatusType>("Semua");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderMsg, setOrderMsg] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoadingAuth(false);
      if (currentUser) {
        fetchOrders();
        fetchProducts();
        fetchBanners();
      }
    });
    return () => unsub();
  }, []);

  const uploadToCloudinary = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
      {
        method: "POST",
        body: formData,
      }
    );
    const data = await res.json();
    if (!data.secure_url) {
      throw new Error("Gagal memuat naik gambar ke Cloudinary.");
    }
    return data.secure_url as string;
  };

  const fetchBanners = async () => {
    const q = query(collection(db, "banners"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const list: BannerItem[] = snap.docs.map((d) => {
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
        createdAt: Number(data.createdAt || 0),
      };
    });
    setBanners(list);
  };

  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBanner(true);
    setBannerMsg("");
    try {
      let imageUrl = "";
      if (bannerFile) {
        imageUrl = await uploadToCloudinary(bannerFile);
      }

      const finalExpiry = noExpiry ? "" : bannerExpiresAt;

      await addDoc(collection(db, "banners"), {
        tag: bannerTag.trim() || "CETAKSU",
        title: bannerTitle.trim(),
        subtitle: bannerSubtitle.trim(),
        ctaText: bannerCta.trim() || "Lihat Katalog",
        imageUrl,
        expiresAt: finalExpiry,
        active: true,
        createdAt: Date.now(),
      });

      setBannerTitle("");
      setBannerSubtitle("");
      setBannerExpiresAt("");
      setNoExpiry(true);
      setBannerFile(null);
      setBannerMsg(
        finalExpiry
          ? "Banner ditambah (auto tamat ikut tarikh & boleh dimatikan manual bila-bila masa)."
          : "Banner ditambah (kekal selagi tidak dimatikan manual)."
      );
      await fetchBanners();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : "Ralat menyimpan banner.");
    } finally {
      setSavingBanner(false);
    }
  };

  const handleToggleBannerManual = async (item: BannerItem) => {
    const nextActive = !item.active;
    await updateDoc(doc(db, "banners", item.id), { active: nextActive });
    setBannerMsg(
      nextActive
        ? `"${item.title}" diaktifkan semula secara manual.`
        : `"${item.title}" dimatikan secara manual dan disembunyikan dari kedai.`
    );
    await fetchBanners();
  };

  const handleDeleteBanner = async (id: string) => {
    await deleteDoc(doc(db, "banners", id));
    await fetchBanners();
  };

  const fetchProducts = async () => {
    const q = query(collection(db, "products"), orderBy("name"));
    const snap = await getDocs(q);
    const list: ProductItem[] = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProductItem, "id">),
    }));
    setProducts(list);
  };

  const fetchOrders = async () => {
    setLoadingOrders(true);
    try {
      const q = query(collection(db, "orders"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      const list: OrderItem[] = snap.docs.map((d) => {
        const data = d.data();
        const rawItems = Array.isArray(data.items) ? data.items : [];
        const parsedItems: OrderLineItem[] = rawItems.map((it) => ({
          name: String(it?.name || "Item"),
          size: it?.size ? String(it.size) : undefined,
          quantity: Math.max(1, Number(it?.quantity || 1)),
          price: Number(it?.price || 0),
          note: it?.note ? String(it.note) : undefined,
        }));

        const computedTotal =
          Number(data.totalAmount || 0) ||
          parsedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

        return {
          id: d.id,
          customerName: String(data.customerName || data.name || ""),
          customerEmail: String(data.customerEmail || data.email || ""),
          items: parsedItems,
          totalAmount: computedTotal,
          paymentStatus: String(data.paymentStatus || "pending_checkout"),
          orderStatus: normalizeOrderStatus(data.orderStatus),
          stripeSessionId: String(data.stripeSessionId || data.sessionId || ""),
          createdAt: Number(data.createdAt || 0),
        };
      });
      setOrders(list);
    } catch (err) {
      setOrderMsg(
        err instanceof Error
          ? err.message
          : "Gagal memuatkan senarai order dari Firestore."
      );
    } finally {
      setLoadingOrders(false);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, nextStatus: OrderStatusType) => {
    setOrderMsg("");
    try {
      await updateDoc(doc(db, "orders", orderId), { orderStatus: nextStatus });
      setOrderMsg(`Status order #${orderId.slice(0, 6)} dikemas kini kepada "${nextStatus}".`);
      await fetchOrders();
    } catch (err) {
      setOrderMsg(err instanceof Error ? err.message : "Ralat mengemas kini status order.");
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    setOrderMsg("");
    try {
      await deleteDoc(doc(db, "orders", orderId));
      setOrderMsg(`Rekod order #${orderId.slice(0, 6)} telah dipadam.`);
      await fetchOrders();
    } catch (err) {
      setOrderMsg(err instanceof Error ? err.message : "Ralat memadam rekod order.");
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      setAuthError("Email atau kata laluan Admin tidak sah.");
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg("");
    try {
      let imageUrl = "";
      if (imageFile) {
        imageUrl = await uploadToCloudinary(imageFile);
      }

      await addDoc(collection(db, "products"), {
        name: name.trim(),
        category,
        price: Number(price),
        description: description.trim(),
        imageUrl,
      });

      setName("");
      setPrice("");
      setDescription("");
      setImageFile(null);
      setStatusMsg("Produk berjaya disimpan ke Firestore & Cloudinary.");
      await fetchProducts();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Ralat menyimpan produk.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    await deleteDoc(doc(db, "products", id));
    await fetchProducts();
  };

  const globalThemeStyles = (
    <style>{`
      :root {
        --cetaksu-green: #3C4D3E;
        --cetaksu-green-hover: #4A5F4D;
        --cetaksu-bg: #0D1410;
        --cetaksu-surface: #141E18;
        --cetaksu-surface-2: #1A261F;
        --cetaksu-border: #2B3B31;
        --cetaksu-text: #F2F6F3;
        --cetaksu-muted: #9DB0A2;
      }
      .cetaksu-dark-shell {
        min-height: 100vh;
        background: radial-gradient(circle at top right, #1D2B22 0%, #0D1410 55%);
        color: var(--cetaksu-text);
      }
      .cetaksu-panel {
        background: var(--cetaksu-surface);
        border: 1px solid var(--cetaksu-border);
        border-radius: 16px;
        padding: 20px;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
      }
      .cetaksu-kpi {
        background: var(--cetaksu-surface-2);
        border: 1px solid var(--cetaksu-border);
        border-radius: 14px;
        padding: 16px;
        position: relative;
        overflow: hidden;
      }
      .cetaksu-kpi::before {
        content: "";
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 3px;
        background: var(--cetaksu-green);
      }
      .cetaksu-dark-input,
      .cetaksu-dark-select,
      .cetaksu-dark-textarea {
        width: 100%;
        background: #0F1713;
        color: var(--cetaksu-text);
        border: 1px solid var(--cetaksu-border);
        border-radius: 10px;
        padding: 10px 13px;
        font-size: 13px;
        outline: none;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .cetaksu-dark-input:focus,
      .cetaksu-dark-select:focus,
      .cetaksu-dark-textarea:focus {
        border-color: #6E8F72;
        box-shadow: 0 0 0 3px rgba(60, 77, 62, 0.35);
      }
      .cetaksu-btn-green {
        background: var(--cetaksu-green);
        color: #FFFFFF;
        border: 1px solid #59725C;
        border-radius: 10px;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
        transition: background 0.15s ease, transform 0.1s ease;
      }
      .cetaksu-btn-green:hover:not(:disabled) {
        background: var(--cetaksu-green-hover);
      }
      .cetaksu-btn-green:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      .cetaksu-btn-ghost {
        background: #1A261F;
        color: #E2ECE4;
        border: 1px solid var(--cetaksu-border);
        border-radius: 10px;
        font-weight: 700;
        font-size: 12px;
        cursor: pointer;
        transition: background 0.15s ease, border-color 0.15s ease;
      }
      .cetaksu-btn-ghost:hover {
        background: #233329;
        border-color: #4D6652;
      }
      .cetaksu-btn-danger {
        background: rgba(185, 28, 28, 0.16);
        color: #FCA5A5;
        border: 1px solid rgba(239, 68, 68, 0.35);
        border-radius: 10px;
        font-weight: 700;
        font-size: 12px;
        padding: 7px 12px;
        cursor: pointer;
      }
      .cetaksu-btn-danger:hover {
        background: rgba(185, 28, 28, 0.28);
      }
      .cetaksu-order-row {
        background: var(--cetaksu-surface-2);
        border: 1px solid var(--cetaksu-border);
        border-radius: 14px;
        padding: 16px;
        transition: border-color 0.15s ease;
      }
      .cetaksu-order-row.is-siap {
        border-color: #59725C;
        background: linear-gradient(135deg, rgba(60, 77, 62, 0.36) 0%, #16221B 100%);
      }
      .cetaksu-admin-layout {
        max-width: 1360px;
        margin: 0 auto;
        display: grid;
        grid-template-columns: 260px 1fr;
        gap: 20px;
        align-items: start;
      }
      @media (max-width: 900px) {
        .cetaksu-admin-layout {
          grid-template-columns: 1fr;
        }
      }
    `}</style>
  );

  if (loadingAuth) {
    return (
      <div
        className="cetaksu-dark-shell"
        style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        {globalThemeStyles}
        <p style={{ fontSize: "14px", color: "#9DB0A2", fontWeight: 700 }}>
          Memuatkan Panel Admin CETAKSU...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className="cetaksu-dark-shell"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "16px",
        }}
      >
        {globalThemeStyles}
        <form onSubmit={handleLogin} className="cetaksu-panel" style={{ width: "100%", maxWidth: "400px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "14px" }}>
            <div
              style={{
                background: "#FFFFFF",
                padding: "6px 10px",
                borderRadius: "10px",
                display: "inline-flex",
              }}
            >
              <img
                src="/logo-cetaksu.png"
                alt="Logo CETAKSU Gerik"
                style={{ height: "34px", width: "auto", objectFit: "contain" }}
              />
            </div>
            <div>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  color: "#9DB0A2",
                }}
              >
                CETAKSU STUDIO
              </span>
              <h1 style={{ margin: "2px 0 0", fontSize: "20px", fontWeight: 900 }}>
                Log Masuk Admin
              </h1>
            </div>
          </div>

          {authError && (
            <p
              style={{
                margin: "0 0 12px",
                padding: "10px 12px",
                borderRadius: "10px",
                background: "rgba(185, 28, 28, 0.2)",
                border: "1px solid rgba(239, 68, 68, 0.4)",
                fontSize: "12px",
                fontWeight: 700,
                color: "#FCA5A5",
              }}
            >
              {authError}
            </p>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Admin"
              className="cetaksu-dark-input"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kata laluan"
              className="cetaksu-dark-input"
            />
            <button
              type="submit"
              className="cetaksu-btn-green"
              style={{ width: "100%", padding: "12px 18px", marginTop: "4px" }}
            >
              Log Masuk Dashboard
            </button>
          </div>
        </form>
      </div>
    );
  }

  const searchLower = orderSearch.trim().toLowerCase();
  const filteredOrders = orders.filter((o) => {
    const matchesStatus = orderFilter === "Semua" || o.orderStatus === orderFilter;
    if (!matchesStatus) return false;
    if (!searchLower) return true;
    return (
      o.id.toLowerCase().includes(searchLower) ||
      o.customerName.toLowerCase().includes(searchLower) ||
      o.customerEmail.toLowerCase().includes(searchLower) ||
      o.items.some((it) => it.name.toLowerCase().includes(searchLower))
    );
  });

  const totalSalesAmount = orders
    .filter((o) => o.orderStatus !== "Dibatalkan")
    .reduce((acc, o) => acc + Number(o.totalAmount || 0), 0);

  const newOrdersCount = orders.filter((o) => o.orderStatus === "Baru").length;
  const processingOrdersCount = orders.filter((o) => o.orderStatus === "Sedang Diproses").length;
  const readyOrdersCount = orders.filter((o) => o.orderStatus === "Siap").length;

  const navBtnStyle = (tab: AdminSection): React.CSSProperties => ({
    width: "100%",
    textAlign: "left",
    padding: "11px 14px",
    borderRadius: "11px",
    border: activeTab === tab ? "1px solid #6E8F72" : "1px solid transparent",
    background: activeTab === tab ? "#3C4D3E" : "transparent",
    color: activeTab === tab ? "#FFFFFF" : "#B8C7BC",
    fontWeight: 800,
    fontSize: "13px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    transition: "all 0.15s ease",
  });

  return (
    <div className="cetaksu-dark-shell" style={{ padding: "20px" }}>
      {globalThemeStyles}

      <div className="cetaksu-admin-layout">
        {/* Sidebar Kiri */}
        <aside
          className="cetaksu-panel"
          style={{
            position: "sticky",
            top: "20px",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                background: "#FFFFFF",
                padding: "5px 8px",
                borderRadius: "9px",
                display: "inline-flex",
              }}
            >
              <img
                src="/logo-cetaksu.png"
                alt="Logo CETAKSU Gerik"
                style={{ height: "32px", width: "auto", objectFit: "contain" }}
              />
            </div>
            <div>
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  color: "#9DB0A2",
                  display: "block",
                }}
              >
                CETAKSU / ADMIN
              </span>
              <h1 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>Dashboard Kedai</h1>
            </div>
          </div>

          <div
            style={{
              background: "#1A261F",
              border: "1px solid #2B3B31",
              borderRadius: "10px",
              padding: "10px 12px",
            }}
          >
            <p style={{ margin: 0, fontSize: "11px", color: "#9DB0A2" }}>Log masuk sebagai</p>
            <p
              style={{
                margin: "2px 0 0",
                fontSize: "12px",
                fontWeight: 700,
                color: "#F2F6F3",
                wordBreak: "break-all",
              }}
            >
              {user.email}
            </p>
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <p
              style={{
                margin: "0 0 4px 6px",
                fontSize: "10px",
                fontWeight: 800,
                letterSpacing: "0.08em",
                color: "#7C9182",
              }}
            >
              PENGURUSAN
            </p>
            <button type="button" onClick={() => setActiveTab("orders")} style={navBtnStyle("orders")}>
              <span>Pesanan / Orders</span>
              <span
                style={{
                  background: activeTab === "orders" ? "#263328" : "#1F2D24",
                  padding: "2px 8px",
                  borderRadius: "999px",
                  fontSize: "11px",
                }}
              >
                {orders.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("products")}
              style={navBtnStyle("products")}
            >
              <span>Katalog Baju</span>
              <span
                style={{
                  background: activeTab === "products" ? "#263328" : "#1F2D24",
                  padding: "2px 8px",
                  borderRadius: "999px",
                  fontSize: "11px",
                }}
              >
                {products.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("banners")}
              style={navBtnStyle("banners")}
            >
              <span>Banner & Iklan</span>
              <span
                style={{
                  background: activeTab === "banners" ? "#263328" : "#1F2D24",
                  padding: "2px 8px",
                  borderRadius: "999px",
                  fontSize: "11px",
                }}
              >
                {banners.length}
              </span>
            </button>
          </nav>

          <div
            style={{
              borderTop: "1px solid #2B3B31",
              paddingTop: "14px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <a
              href="/"
              className="cetaksu-btn-ghost"
              style={{ textAlign: "center", padding: "10px 14px", textDecoration: "none" }}
            >
              Lihat Kedai Pelanggan
            </a>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="cetaksu-btn-green"
              style={{ width: "100%", padding: "10px 14px" }}
            >
              Log Keluar
            </button>
          </div>
        </aside>

        {/* Kandungan Utama */}
        <main style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          {/* Top Bar Ringkas */}
          <div
            className="cetaksu-panel"
            style={{
              padding: "14px 20px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 900 }}>
                {activeTab === "orders"
                  ? "Dashboard & Senarai Pesanan"
                  : activeTab === "products"
                  ? "Pengurusan Katalog Baju"
                  : "Pengurusan Banner & Promosi"}
              </h2>
              <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#9DB0A2" }}>
                Tema Rasmi CETAKSU (#3C4D3E) • Kawalan masa nyata
              </p>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span
                style={{
                  background: "#3C4D3E",
                  border: "1px solid #6E8F72",
                  color: "#E8F5E9",
                  padding: "6px 12px",
                  borderRadius: "999px",
                  fontSize: "12px",
                  fontWeight: 700,
                }}
              >
                ● Admin - Kedai Printing
              </span>
            </div>
          </div>

          {activeTab === "orders" && (
            <>
              {/* 4 Kad KPI */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                  gap: "14px",
                }}
              >
                <div className="cetaksu-kpi">
                  <p style={{ margin: 0, fontSize: "11px", fontWeight: 800, color: "#9DB0A2" }}>
                    PESANAN BARU
                  </p>
                  <p style={{ margin: "6px 0 2px", fontSize: "24px", fontWeight: 900 }}>
                    {newOrdersCount}
                  </p>
                  <p style={{ margin: 0, fontSize: "11px", color: "#FCD34D" }}>Perlu semakan</p>
                </div>

                <div className="cetaksu-kpi">
                  <p style={{ margin: 0, fontSize: "11px", fontWeight: 800, color: "#9DB0A2" }}>
                    SEDANG DICETAK
                  </p>
                  <p style={{ margin: "6px 0 2px", fontSize: "24px", fontWeight: 900 }}>
                    {processingOrdersCount}
                  </p>
                  <p style={{ margin: 0, fontSize: "11px", color: "#A7F3D0" }}>Dalam proses</p>
                </div>

                <div className="cetaksu-kpi">
                  <p style={{ margin: 0, fontSize: "11px", fontWeight: 800, color: "#9DB0A2" }}>
                    SIAP / SELESAI
                  </p>
                  <p style={{ margin: "6px 0 2px", fontSize: "24px", fontWeight: 900 }}>
                    {readyOrdersCount}
                  </p>
                  <p style={{ margin: 0, fontSize: "11px", color: "#9DB0A2" }}>Sedia diambil</p>
                </div>

                <div className="cetaksu-kpi">
                  <p style={{ margin: 0, fontSize: "11px", fontWeight: 800, color: "#9DB0A2" }}>
                    JUMLAH JUALAN
                  </p>
                  <p style={{ margin: "6px 0 2px", fontSize: "24px", fontWeight: 900 }}>
                    RM {totalSalesAmount.toFixed(2)}
                  </p>
                  <p style={{ margin: 0, fontSize: "11px", color: "#9DB0A2" }}>
                    {orders.length} jumlah rekod
                  </p>
                </div>
              </div>

              {/* Panel Kawalan & Senarai Pesanan */}
              <div className="cetaksu-panel">
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    marginBottom: "16px",
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>
                      Senarai Pesanan Masuk
                    </h3>
                    <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#9DB0A2" }}>
                      Tukar status kepada &quot;Siap&quot; untuk menandakan kad dengan warna hijau #3C4D3E.
                    </p>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Cari ID, nama, e-mel, baju..."
                      className="cetaksu-dark-input"
                      style={{ width: "220px", padding: "8px 12px", fontSize: "12px" }}
                    />
                    <select
                      value={orderFilter}
                      onChange={(e) => setOrderFilter(e.target.value as "Semua" | OrderStatusType)}
                      className="cetaksu-dark-select"
                      style={{ width: "auto", padding: "8px 12px", fontSize: "12px" }}
                    >
                      <option value="Semua">Semua ({orders.length})</option>
                      <option value="Baru">Baru</option>
                      <option value="Sedang Diproses">Sedang Diproses</option>
                      <option value="Siap">Siap</option>
                      <option value="Dibatalkan">Dibatalkan</option>
                    </select>
                    <button
                      type="button"
                      onClick={fetchOrders}
                      disabled={loadingOrders}
                      className="cetaksu-btn-green"
                      style={{ padding: "8px 14px", fontSize: "12px" }}
                    >
                      {loadingOrders ? "Memuatkan..." : "Muat Semula"}
                    </button>
                  </div>
                </div>

                {orderMsg && (
                  <p
                    style={{
                      margin: "0 0 14px",
                      padding: "10px 14px",
                      borderRadius: "10px",
                      background: "rgba(60, 77, 62, 0.45)",
                      border: "1px solid #6E8F72",
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#E8F5E9",
                    }}
                  >
                    {orderMsg}
                  </p>
                )}

                {loadingOrders && orders.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "13px", color: "#9DB0A2" }}>
                    Memuatkan senarai order masuk...
                  </p>
                ) : filteredOrders.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "13px", color: "#9DB0A2" }}>
                    Belum ada rekod order masuk untuk tapisan ini.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {filteredOrders.map((order) => {
                      const isSiap = order.orderStatus === "Siap";
                      return (
                        <div
                          key={order.id}
                          className={`cetaksu-order-row ${isSiap ? "is-siap" : ""}`}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              alignItems: "flex-start",
                              justifyContent: "space-between",
                              gap: "12px",
                            }}
                          >
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                <span
                                  style={{
                                    fontFamily: "monospace",
                                    fontSize: "12px",
                                    fontWeight: 800,
                                    color: "#A7F3D0",
                                  }}
                                >
                                  #{order.id.slice(0, 8)}
                                </span>
                                <span style={{ fontWeight: 900, fontSize: "15px" }}>
                                  {order.customerName || "Pelanggan"}
                                </span>
                                <span style={{ fontSize: "12px", color: "#9DB0A2" }}>
                                  ({order.customerEmail || "Tiada E-mel"})
                                </span>
                                <span
                                  style={{
                                    ...getOrderBadgeStyle(order.orderStatus),
                                    padding: "2px 9px",
                                    borderRadius: "999px",
                                    fontSize: "11px",
                                    fontWeight: 800,
                                  }}
                                >
                                  {order.orderStatus.toUpperCase()}
                                </span>
                              </div>

                              <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#C5D4C9" }}>
                                Jumlah:{" "}
                                <strong style={{ color: "#FFFFFF" }}>
                                  RM {Number(order.totalAmount || 0).toFixed(2)}
                                </strong>{" "}
                                • Bayaran: <strong>{order.paymentStatus}</strong>
                                {order.createdAt > 0
                                  ? ` • ${new Date(order.createdAt).toLocaleString("ms-MY")}`
                                  : ""}
                              </p>

                              {order.stripeSessionId && (
                                <p style={{ margin: "3px 0 0", fontSize: "11px", color: "#7C9182" }}>
                                  Stripe Session: {order.stripeSessionId}
                                </p>
                              )}
                            </div>

                            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                              <select
                                value={order.orderStatus}
                                onChange={(e) =>
                                  handleUpdateOrderStatus(
                                    order.id,
                                    e.target.value as OrderStatusType
                                  )
                                }
                                className="cetaksu-dark-select"
                                style={{
                                  width: "auto",
                                  padding: "8px 12px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  backgroundColor: isSiap ? "#3C4D3E" : "#0F1713",
                                  color: isSiap ? "#FFFFFF" : "#F2F6F3",
                                  borderColor: isSiap ? "#7EA383" : "#2B3B31",
                                }}
                              >
                                <option value="Baru">Baru</option>
                                <option value="Sedang Diproses">Sedang Diproses</option>
                                <option value="Siap">Siap</option>
                                <option value="Dibatalkan">Dibatalkan</option>
                              </select>

                              <button
                                type="button"
                                onClick={() => handleDeleteOrder(order.id)}
                                className="cetaksu-btn-danger"
                              >
                                Padam
                              </button>
                            </div>
                          </div>

                          {order.items.length > 0 && (
                            <ul
                              style={{
                                margin: "12px 0 0",
                                padding: "10px 14px 10px 28px",
                                background: "rgba(13, 20, 16, 0.55)",
                                borderRadius: "10px",
                                fontSize: "13px",
                                color: "#E2ECE4",
                              }}
                            >
                              {order.items.map((it, idx) => (
                                <li key={idx} style={{ marginBottom: "2px" }}>
                                  {it.name}
                                  {it.size ? ` (${it.size})` : ""} × {it.quantity} —{" "}
                                  <strong>
                                    RM {(Number(it.price || 0) * Number(it.quantity || 1)).toFixed(2)}
                                  </strong>
                                  {it.note ? ` [Nota: ${it.note}]` : ""}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === "products" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              <form onSubmit={handleAddProduct} className="cetaksu-panel">
                <h3 style={{ margin: "0 0 14px", fontSize: "17px", fontWeight: 900 }}>
                  Tambah Produk Baru
                </h3>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "12px",
                  }}
                >
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama produk (cth: Jersey Gerik Night Walk)"
                    className="cetaksu-dark-input"
                  />

                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="cetaksu-dark-select"
                  >
                    {ADMIN_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    step="0.01"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="Harga (RM)"
                    className="cetaksu-dark-input"
                  />

                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                    className="cetaksu-dark-input"
                    style={{ padding: "8px 12px", fontSize: "12px" }}
                  />

                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Penerangan produk, jenis kain, atau info saiz"
                    className="cetaksu-dark-textarea"
                    style={{ gridColumn: "1 / -1" }}
                  />

                  {statusMsg && (
                    <p
                      style={{
                        gridColumn: "1 / -1",
                        margin: 0,
                        fontSize: "13px",
                        fontWeight: 700,
                        color: "#A7F3D0",
                      }}
                    >
                      {statusMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="cetaksu-btn-green"
                    style={{ gridColumn: "1 / -1", padding: "12px 20px" }}
                  >
                    {saving ? "Sedang Muat Naik & Simpan..." : "Simpan Produk"}
                  </button>
                </div>
              </form>

              <div className="cetaksu-panel">
                <h3 style={{ margin: "0 0 14px", fontSize: "17px", fontWeight: 900 }}>
                  Produk Aktif ({products.length})
                </h3>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                    gap: "14px",
                  }}
                >
                  {products.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        background: "#1A261F",
                        border: "1px solid #2B3B31",
                        borderRadius: "14px",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                      }}
                    >
                      <div
                        style={{
                          height: "170px",
                          background: "#0F1713",
                          position: "relative",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {p.imageUrl ? (
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                        ) : (
                          <span style={{ fontSize: "12px", fontWeight: 700, color: "#7C9182" }}>
                            Tiada Gambar
                          </span>
                        )}
                        <span
                          style={{
                            position: "absolute",
                            top: "10px",
                            left: "10px",
                            background: "#3C4D3E",
                            color: "#FFFFFF",
                            border: "1px solid #6E8F72",
                            padding: "3px 9px",
                            borderRadius: "999px",
                            fontSize: "11px",
                            fontWeight: 700,
                          }}
                        >
                          {p.category}
                        </span>
                      </div>

                      <div
                        style={{
                          padding: "14px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "10px",
                          flex: 1,
                          justifyContent: "space-between",
                        }}
                      >
                        <p style={{ margin: 0, fontWeight: 800, fontSize: "14px" }}>{p.name}</p>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                          }}
                        >
                          <span style={{ fontWeight: 900, fontSize: "15px", color: "#A7F3D0" }}>
                            RM {Number(p.price).toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            className="cetaksu-btn-danger"
                          >
                            Padam
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "banners" && (
            <form onSubmit={handleAddBanner} className="cetaksu-panel">
              <h3 style={{ margin: "0 0 14px", fontSize: "17px", fontWeight: 900 }}>
                Pengurusan Banner & Iklan
              </h3>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "12px",
                }}
              >
                <input
                  type="text"
                  value={bannerTag}
                  onChange={(e) => setBannerTag(e.target.value)}
                  placeholder="Label kecil (cth: PROMOSI BULAN INI)"
                  className="cetaksu-dark-input"
                />

                <input
                  type="text"
                  value={bannerCta}
                  onChange={(e) => setBannerCta(e.target.value)}
                  placeholder="Teks butang (cth: Lihat Katalog)"
                  className="cetaksu-dark-input"
                />

                <input
                  type="text"
                  required
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  placeholder="Tajuk iklan banner"
                  className="cetaksu-dark-input"
                  style={{ gridColumn: "1 / -1" }}
                />

                <textarea
                  rows={2}
                  value={bannerSubtitle}
                  onChange={(e) => setBannerSubtitle(e.target.value)}
                  placeholder="Penerangan ringkas iklan"
                  className="cetaksu-dark-textarea"
                  style={{ gridColumn: "1 / -1" }}
                />

                <div
                  style={{
                    gridColumn: "1 / -1",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "14px",
                  }}
                >
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: "pointer",
                      color: "#E2ECE4",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={noExpiry}
                      onChange={(e) => setNoExpiry(e.target.checked)}
                    />
                    Tiada tarikh tamat (kawal manual)
                  </label>

                  {!noExpiry && (
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontSize: "12px", fontWeight: 700, color: "#9DB0A2" }}>
                        Auto tamat pada:
                      </span>
                      <input
                        type="datetime-local"
                        required={!noExpiry}
                        value={bannerExpiresAt}
                        onChange={(e) => setBannerExpiresAt(e.target.value)}
                        className="cetaksu-dark-input"
                        style={{ width: "auto", padding: "8px 12px", fontSize: "12px" }}
                      />
                    </div>
                  )}
                </div>

                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                  className="cetaksu-dark-input"
                  style={{ gridColumn: "1 / -1", padding: "8px 12px", fontSize: "12px" }}
                />

                {bannerMsg && (
                  <p
                    style={{
                      gridColumn: "1 / -1",
                      margin: 0,
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#A7F3D0",
                    }}
                  >
                    {bannerMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingBanner}
                  className="cetaksu-btn-green"
                  style={{ gridColumn: "1 / -1", padding: "12px 20px" }}
                >
                  {savingBanner ? "Menyimpan Banner..." : "Simpan Banner"}
                </button>
              </div>

              {banners.length > 0 && (
                <div
                  style={{
                    marginTop: "24px",
                    borderTop: "1px solid #2B3B31",
                    paddingTop: "18px",
                  }}
                >
                  <p
                    style={{
                      margin: "0 0 12px",
                      fontSize: "12px",
                      fontWeight: 800,
                      textTransform: "uppercase",
                      color: "#9DB0A2",
                    }}
                  >
                    Senarai Banner — Mod Auto & Manual ({banners.length})
                  </p>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {banners.map((b) => {
                      const expired = isBannerExpired(b.expiresAt);
                      const liveOnStore = b.active && !expired;
                      return (
                        <div
                          key={b.id}
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "12px",
                            border: liveOnStore ? "1px solid #59725C" : "1px solid #2B3B31",
                            borderRadius: "14px",
                            padding: "12px 16px",
                            background: liveOnStore ? "rgba(60, 77, 62, 0.28)" : "#1A261F",
                          }}
                        >
                          <div>
                            <p style={{ margin: 0, fontWeight: 800, fontSize: "14px" }}>
                              {b.title}{" "}
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  marginLeft: "6px",
                                  color: liveOnStore ? "#A7F3D0" : "#9DB0A2",
                                }}
                              >
                                • {getBannerStatusLabel(b)}
                              </span>
                            </p>
                            <p style={{ margin: "3px 0 0", fontSize: "12px", color: "#9DB0A2" }}>
                              {b.expiresAt
                                ? `Auto tamat: ${new Date(b.expiresAt).toLocaleString("ms-MY")}`
                                : "Auto tamat: Tiada (ikut suis manual)"}
                            </p>
                          </div>

                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              type="button"
                              onClick={() => handleToggleBannerManual(b)}
                              className={b.active ? "cetaksu-btn-green" : "cetaksu-btn-ghost"}
                              style={{ padding: "7px 12px" }}
                            >
                              {b.active ? "Matikan Manual" : "Aktifkan Manual"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBanner(b.id)}
                              className="cetaksu-btn-danger"
                            >
                              Padam
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
