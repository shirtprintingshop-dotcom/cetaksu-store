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
  if (!item.active) return "DIMATIKAN MANUAL (Tersembunyi)";
  if (expired) return "TAMAT TEMPOH (Auto Sembunyi)";
  return "AKTIF DI WEB";
}

function normalizeOrderStatus(raw?: string): OrderStatusType {
  if (raw === "Sedang Diproses" || raw === "Siap" || raw === "Dibatalkan") {
    return raw;
  }
  return "Baru";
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

  if (loadingAuth) {
    return <div className="admin-wrap">Memuatkan...</div>;
  }

  if (!user) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#f4f6fb",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "16px",
        }}
      >
        <form onSubmit={handleLogin} className="admin-box" style={{ width: "100%", maxWidth: "380px" }}>
          <img
            src="/logo-cetaksu.png"
            alt="Logo CETAKSU Gerik"
            style={{
              height: "44px",
              width: "auto",
              maxWidth: "160px",
              objectFit: "contain",
              display: "block",
            }}
          />
          <span className="cetaksu-section-label">CETAKSU</span>
          <h1 style={{ margin: "8px 0 18px", fontSize: "24px", fontWeight: 900 }}>Log Masuk Admin</h1>
          {authError && (
            <p style={{ margin: "0 0 12px", fontSize: "12px", fontWeight: 700, color: "#b91c1c" }}>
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
              className="cetaksu-input"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kata laluan"
              className="cetaksu-input"
            />
            <button
              type="submit"
              className="btn-pill-dark"
              style={{ width: "100%", padding: "12px 18px", marginTop: "4px" }}
            >
              Log Masuk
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

  const activeOrdersCount = orders.filter(
    (o) => o.orderStatus === "Baru" || o.orderStatus === "Sedang Diproses"
  ).length;

  const navBtnStyle = (tab: AdminSection): React.CSSProperties => ({
    width: "100%",
    textAlign: "left",
    padding: "11px 14px",
    borderRadius: "12px",
    border: activeTab === tab ? "1px solid #111111" : "1px solid transparent",
    background: activeTab === tab ? "#111111" : "transparent",
    color: activeTab === tab ? "#ffffff" : "#222222",
    fontWeight: 800,
    fontSize: "13px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  });

  return (
    <div style={{ minHeight: "100vh", background: "#f4f6fb", padding: "18px" }}>
      <div
        style={{
          maxWidth: "1280px",
          margin: "0 auto",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "18px",
          alignItems: "start",
        }}
      >
        {/* Sidebar Kiri */}
        <aside    
          className="admin-box"
          style={{
            position: "sticky",
            top: "18px",
            display: "flex",
            flexDirection: "column",
            gap: "14px",
          }}
        >
          <div>
            <img
            src="/logo-cetaksu.png"
            alt="Logo CETAKSU Gerik"
            style={{
              height: "44px",
              width: "auto",
              maxWidth: "160px",
              objectFit: "contain",
              display: "block",
            }}
            />
            <span className="cetaksu-section-label">CETAKSU ADMIN</span>
            <h1 style={{ margin: "4px 0 2px", fontSize: "20px", fontWeight: 900 }}>
              Panel Pengurusan
            </h1>
            <p style={{ margin: 0, fontSize: "12px", color: "#666666", wordBreak: "break-all" }}>
              {user.email}
            </p>
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <button type="button" onClick={() => setActiveTab("orders")} style={navBtnStyle("orders")}>
              <span>Order Masuk</span>
              <span>{orders.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("products")}
              style={navBtnStyle("products")}
            >
              <span>Produk Baju</span>
              <span>{products.length}</span>
            </button>
            <button type="button" onClick={() => setActiveTab("banners")} style={navBtnStyle("banners")}>
              <span>Banner & Iklan</span>
              <span>{banners.length}</span>
            </button>
          </nav>

          <div
            style={{
              borderTop: "1px solid #ececec",
              paddingTop: "12px",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <a href="/" className="btn-pill-outline" style={{ textAlign: "center", padding: "9px 14px" }}>
              Lihat Kedai Pelanggan
            </a>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="btn-pill-dark"
              style={{ width: "100%", padding: "9px 14px" }}
            >
              Log Keluar
            </button>
          </div>
        </aside>

        {/* Kandungan Utama (Grid 3 bahagian pada skrin lebar) */}
        <main style={{ gridColumn: "span 3" }}>
          {activeTab === "orders" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div className="admin-box">
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 900 }}>Order Masuk</h2>
                    <p style={{ margin: "3px 0 0", fontSize: "12px", color: "#666666" }}>
                      Pantau tempahan pelanggan, status cetakan, dan nilai jualan.
                    </p>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Cari nama, e-mel, baju..."
                      className="cetaksu-input"
                      style={{ width: "200px", padding: "8px 12px", fontSize: "12px" }}
                    />
                    <select
                      value={orderFilter}
                      onChange={(e) => setOrderFilter(e.target.value as "Semua" | OrderStatusType)}
                      className="cetaksu-select"
                      style={{ width: "auto", padding: "8px 12px", fontSize: "12px" }}
                    >
                      <option value="Semua">Semua Status ({orders.length})</option>
                      <option value="Baru">Baru</option>
                      <option value="Sedang Diproses">Sedang Diproses</option>
                      <option value="Siap">Siap</option>
                      <option value="Dibatalkan">Dibatalkan</option>
                    </select>
                    <button
                      type="button"
                      onClick={fetchOrders}
                      disabled={loadingOrders}
                      className="btn-pill-outline"
                      style={{ padding: "8px 14px" }}
                    >
                      {loadingOrders ? "Memuatkan..." : "Muat Semula"}
                    </button>
                  </div>
                </div>

                {/* Kad Ringkasan */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                    gap: "12px",
                    marginTop: "16px",
                  }}
                >
                  <div
                    style={{
                      border: "1px solid #ececec",
                      borderRadius: "14px",
                      padding: "14px 16px",
                      background: "#fafafa",
                    }}
                  >
                    <p style={{ margin: 0, fontSize: "11px", fontWeight: 800, color: "#666666" }}>
                      JUMLAH ORDER
                    </p>
                    <p style={{ margin: "4px 0 0", fontSize: "20px", fontWeight: 900 }}>
                      {orders.length}
                    </p>
                  </div>
                  <div
                    style={{
                      border: "1px solid #ececec",
                      borderRadius: "14px",
                      padding: "14px 16px",
                      background: "#fafafa",
                    }}
                  >
                    <p style={{ margin: 0, fontSize: "11px", fontWeight: 800, color: "#666666" }}>
                      PERLU DIPROSES / BARU
                    </p>
                    <p style={{ margin: "4px 0 0", fontSize: "20px", fontWeight: 900 }}>
                      {activeOrdersCount}
                    </p>
                  </div>
                  <div
                    style={{
                      border: "1px solid #ececec",
                      borderRadius: "14px",
                      padding: "14px 16px",
                      background: "#fafafa",
                    }}
                  >
                    <p style={{ margin: 0, fontSize: "11px", fontWeight: 800, color: "#666666" }}>
                      NILAI ORDER (TIDAK BATAL)
                    </p>
                    <p style={{ margin: "4px 0 0", fontSize: "20px", fontWeight: 900 }}>
                      RM {totalSalesAmount.toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>

              {orderMsg && (
                <p style={{ margin: 0, fontSize: "13px", fontWeight: 700 }}>{orderMsg}</p>
              )}

              {loadingOrders && orders.length === 0 ? (
                <div className="admin-box">
                  <p style={{ margin: 0, fontSize: "13px", color: "#666666" }}>
                    Memuatkan senarai order masuk...
                  </p>
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="admin-box">
                  <p style={{ margin: 0, fontSize: "13px", color: "#666666" }}>
                    Belum ada rekod order masuk untuk tapisan ini. Pastikan rekod order disimpan ke
                    koleksi <strong>orders</strong> Firestore semasa proses tempahan/checkout.
                  </p>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {filteredOrders.map((order) => (
                    <div key={order.id} className="admin-box">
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
                          <p style={{ margin: 0, fontWeight: 900, fontSize: "15px" }}>
                            {order.customerName || "Pelanggan"} —{" "}
                            {order.customerEmail || "Tiada E-mel"}
                          </p>
                          <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#666666" }}>
                            ID: <strong>#{order.id.slice(0, 8)}</strong> • Jumlah:{" "}
                            <strong>RM {Number(order.totalAmount || 0).toFixed(2)}</strong> • Bayaran:{" "}
                            <strong>{order.paymentStatus}</strong>
                            {order.createdAt > 0
                              ? ` • ${new Date(order.createdAt).toLocaleString("ms-MY")}`
                              : ""}
                          </p>
                          {order.stripeSessionId && (
                            <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#888888" }}>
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
                            className="cetaksu-select"
                            style={{ width: "auto", padding: "8px 12px", fontSize: "12px" }}
                          >
                            <option value="Baru">Baru</option>
                            <option value="Sedang Diproses">Sedang Diproses</option>
                            <option value="Siap">Siap</option>
                            <option value="Dibatalkan">Dibatalkan</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => handleDeleteOrder(order.id)}
                            className="btn-pill-outline"
                          >
                            Padam
                          </button>
                        </div>
                      </div>

                      {order.items.length > 0 && (
                        <ul style={{ margin: "12px 0 0", paddingLeft: "18px", fontSize: "13px" }}>
                          {order.items.map((it, idx) => (
                            <li key={idx}>
                              {it.name}
                              {it.size ? ` (${it.size})` : ""} × {it.quantity} — RM{" "}
                              {(Number(it.price || 0) * Number(it.quantity || 1)).toFixed(2)}
                              {it.note ? ` [Nota: ${it.note}]` : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "products" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <form onSubmit={handleAddProduct} className="admin-box">
                <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 900 }}>Tambah Produk Baru</h2>

                <div className="admin-form-grid">
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama produk (cth: Jersey Gerik Night Walk)"
                    className="cetaksu-input"
                  />

                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="cetaksu-select"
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
                    className="cetaksu-input"
                  />

                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                    className="cetaksu-input"
                    style={{ padding: "8px 12px", fontSize: "12px" }}
                  />

                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Penerangan produk, jenis kain, atau info saiz"
                    className="cetaksu-textarea admin-span-2"
                  />

                  {statusMsg && (
                    <p className="admin-span-2" style={{ margin: 0, fontSize: "13px", fontWeight: 700 }}>
                      {statusMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-pill-dark admin-span-2"
                    style={{ padding: "13px 20px" }}
                  >
                    {saving ? "Sedang Muat Naik & Simpan..." : "Simpan Produk"}
                  </button>
                </div>
              </form>

              <div className="admin-box">
                <h2 style={{ margin: "0 0 14px", fontSize: "18px", fontWeight: 900 }}>
                  Produk Aktif ({products.length})
                </h2>

                <div className="cetaksu-grid">
                  {products.map((p) => (
                    <div key={p.id} className="cetaksu-card" style={{ cursor: "default" }}>
                      <div className="cetaksu-thumb">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.name} />
                        ) : (
                          <span style={{ fontSize: "12px", fontWeight: 700, color: "#888888" }}>
                            Tiada Gambar
                          </span>
                        )}
                        <span className="cetaksu-badge">{p.category}</span>
                      </div>

                      <div className="cetaksu-card-body">
                        <p className="cetaksu-card-title">{p.name}</p>
                        <div className="cetaksu-card-foot">
                          <span className="cetaksu-price">RM {Number(p.price).toFixed(2)}</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            className="btn-pill-outline"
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
            <form onSubmit={handleAddBanner} className="admin-box">
              <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 900 }}>
                Pengurusan Banner & Iklan
              </h2>

              <div className="admin-form-grid">
                <input
                  type="text"
                  value={bannerTag}
                  onChange={(e) => setBannerTag(e.target.value)}
                  placeholder="Label kecil (cth: PROMOSI BULAN INI)"
                  className="cetaksu-input"
                />

                <input
                  type="text"
                  value={bannerCta}
                  onChange={(e) => setBannerCta(e.target.value)}
                  placeholder="Teks butang (cth: Lihat Katalog)"
                  className="cetaksu-input"
                />

                <input
                  type="text"
                  required
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  placeholder="Tajuk iklan banner"
                  className="cetaksu-input admin-span-2"
                />

                <textarea
                  rows={2}
                  value={bannerSubtitle}
                  onChange={(e) => setBannerSubtitle(e.target.value)}
                  placeholder="Penerangan ringkas iklan"
                  className="cetaksu-textarea admin-span-2"
                />

                <div
                  className="admin-span-2"
                  style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "14px" }}
                >
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "13px",
                      fontWeight: 700,
                      cursor: "pointer",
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
                      <span style={{ fontSize: "12px", fontWeight: 700 }}>Auto tamat pada:</span>
                      <input
                        type="datetime-local"
                        required={!noExpiry}
                        value={bannerExpiresAt}
                        onChange={(e) => setBannerExpiresAt(e.target.value)}
                        className="cetaksu-input"
                        style={{ width: "auto", padding: "8px 12px", fontSize: "12px" }}
                      />
                    </div>
                  )}
                </div>

                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                  className="cetaksu-input admin-span-2"
                  style={{ padding: "8px 12px", fontSize: "12px" }}
                />

                {bannerMsg && (
                  <p className="admin-span-2" style={{ margin: 0, fontSize: "13px", fontWeight: 700 }}>
                    {bannerMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingBanner}
                  className="btn-pill-dark admin-span-2"
                  style={{ padding: "13px 20px" }}
                >
                  {savingBanner ? "Menyimpan Banner..." : "Simpan Banner"}
                </button>
              </div>

              {banners.length > 0 && (
                <div
                  style={{
                    marginTop: "24px",
                    borderTop: "1px solid #e5e5e5",
                    paddingTop: "18px",
                  }}
                >
                  <p
                    style={{
                      margin: "0 0 12px",
                      fontSize: "12px",
                      fontWeight: 800,
                      textTransform: "uppercase",
                      color: "#666666",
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
                            border: "1px solid #e5e5e5",
                            borderRadius: "14px",
                            padding: "12px 16px",
                            background: liveOnStore ? "#ffffff" : "#f5f5f5",
                          }}
                        >
                          <div>
                            <p style={{ margin: 0, fontWeight: 800, fontSize: "14px" }}>
                              {b.title}{" "}
                              <span style={{ fontSize: "11px", fontWeight: 700, marginLeft: "6px" }}>
                                - {getBannerStatusLabel(b)}
                              </span>
                            </p>
                            <p style={{ margin: "3px 0 0", fontSize: "12px", color: "#666666" }}>
                              {b.expiresAt
                                ? `Auto tamat: ${new Date(b.expiresAt).toLocaleString("ms-MY")}`
                                : "Auto tamat: Tiada (ikut suis manual)"}
                            </p>
                          </div>

                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              type="button"
                              onClick={() => handleToggleBannerManual(b)}
                              className={b.active ? "btn-pill-dark" : "btn-pill-outline"}
                            >
                              {b.active ? "Matikan Manual" : "Aktifkan Manual"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBanner(b.id)}
                              className="btn-pill-outline"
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