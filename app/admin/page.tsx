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
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import {
  auth,
  db,
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET,
} from "@/lib/firebase";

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

type CategoryDoc = {
  id: string;
  name: string;
  order: number;
};

type ListingType = "sale" | "catalog_only";

type AdminSection =
  | "dashboard"
  | "orders"
  | "banners"
  | "products"
  | "production"
  | "sales"
  | "settings";

type ProductItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  imageUrl: string;
  description: string;
  listingType?: ListingType;
  periodLabel?: string;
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
  const [activeTab, setActiveTab] = useState<AdminSection>("dashboard");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  // State Kategori Dinamik Tersusun (Firestore `categories`)
  const [categoryDocs, setCategoryDocs] = useState<CategoryDoc[]>([]);
  const [newCategoryInput, setNewCategoryInput] = useState("");
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [categoryMsg, setCategoryMsg] = useState("");
  const [draggedCatId, setDraggedCatId] = useState<string | null>(null);
  const [dragOverCatId, setDragOverCatId] = useState<string | null>(null);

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
  const [category, setCategory] = useState(DEFAULT_CATEGORIES[0]);
  const [listingType, setListingType] = useState<ListingType>("sale");
  const [periodLabel, setPeriodLabel] = useState("");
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

  // Tetapan Kedai tempatan (UI rujukan)
  const [shopPhone, setShopPhone] = useState("+60194138287");
  const [shopHours, setShopHours] = useState("Isnin – Sabtu, 9:00 PG – 6:00 PTG");
  const [shopNotice, setShopNotice] = useState(
    "Sublimation, Merchandise, Sulaman & Tempahan • Ambil di Kedai Sahaja."
  );
  const [settingsSavedMsg, setSettingsSavedMsg] = useState("");

  const availableCategoryNames =
    categoryDocs.length > 0
      ? categoryDocs.map((c) => c.name)
      : DEFAULT_CATEGORIES;

  useEffect(() => {
    const q = query(collection(db, "categories"));
    const unsub = onSnapshot(q, (snap) => {
      const list: CategoryDoc[] = snap.docs
        .map((d, index) => {
          const data = d.data();
          const rawOrder = Number(data.order);
          return {
            id: d.id,
            name: String(data.name || "").trim(),
            order: Number.isFinite(rawOrder) ? rawOrder : index,
          };
        })
        .filter((c) => c.name.length > 0)
        .sort((a, b) => a.order - b.order);
      setCategoryDocs(list);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (
      availableCategoryNames.length > 0 &&
      !availableCategoryNames.includes(category)
    ) {
      setCategory(availableCategoryNames[0]);
    }
  }, [availableCategoryNames, category]);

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

  const handleSeedDefaultCategories = async () => {
    setCategoryMsg("");
    setCategoryBusy(true);
    try {
      const existingLower = new Set(
        categoryDocs.map((c) => c.name.trim().toLowerCase())
      );
      let nextOrder =
        categoryDocs.length > 0
          ? Math.max(...categoryDocs.map((c) => c.order)) + 1
          : 0;

      for (const baseCat of DEFAULT_CATEGORIES) {
        if (!existingLower.has(baseCat.toLowerCase())) {
          await addDoc(collection(db, "categories"), {
            name: baseCat,
            order: nextOrder,
            createdAt: serverTimestamp(),
          });
          nextOrder += 1;
        }
      }

      setCategoryMsg(
        "Kategori lalai dimuatkan. Anda kini boleh tarik (drag) mana-mana kategori ke posisi yang dimahukan."
      );
    } catch (err) {
      setCategoryMsg(
        err instanceof Error
          ? err.message
          : "Gagal memuatkan kategori lalai ke Firestore."
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryMsg("");
    const cleanName = newCategoryInput.trim();
    if (!cleanName) return;

    const alreadyInDocs = categoryDocs.some(
      (c) => c.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (alreadyInDocs) {
      setCategoryMsg(`Kategori "${cleanName}" sudah ada dalam senarai.`);
      return;
    }

    setCategoryBusy(true);
    try {
      let nextOrder = 0;

      if (categoryDocs.length === 0) {
        for (const baseCat of DEFAULT_CATEGORIES) {
          if (baseCat.toLowerCase() !== cleanName.toLowerCase()) {
            await addDoc(collection(db, "categories"), {
              name: baseCat,
              order: nextOrder,
              createdAt: serverTimestamp(),
            });
            nextOrder += 1;
          }
        }
      } else {
        nextOrder = Math.max(...categoryDocs.map((c) => c.order)) + 1;
      }

      await addDoc(collection(db, "categories"), {
        name: cleanName,
        order: nextOrder,
        createdAt: serverTimestamp(),
      });

      setCategory(cleanName);
      setNewCategoryInput("");
      setCategoryMsg(
        `Kategori "${cleanName}" berjaya ditambah di bahagian akhir.`
      );
    } catch (err) {
      setCategoryMsg(
        err instanceof Error ? err.message : "Gagal menambah kategori."
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const persistCategoryOrder = async (
    nextList: CategoryDoc[],
    movedName?: string
  ) => {
    const normalized = nextList.map((item, idx) => ({ ...item, order: idx }));
    setCategoryDocs(normalized);
    setCategoryBusy(true);
    try {
      await Promise.all(
        normalized.map((item, idx) =>
          updateDoc(doc(db, "categories", item.id), { order: idx })
        )
      );
      if (movedName) {
        setCategoryMsg(`Susunan "${movedName}" telah dikemas kini.`);
      }
    } catch (err) {
      setCategoryMsg(
        err instanceof Error ? err.message : "Gagal mengemas kini susunan."
      );
    } finally {
      setCategoryBusy(false);
    }
  };

  const handleMoveCategory = async (index: number, direction: "up" | "down") => {
    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= categoryDocs.length) return;

    setCategoryMsg("");
    const reordered = [...categoryDocs];
    const temp = reordered[index];
    reordered[index] = reordered[swapIndex];
    reordered[swapIndex] = temp;

    await persistCategoryOrder(reordered, reordered[swapIndex].name);
  };

  const handleDropCategory = async (targetCatId: string) => {
    setDragOverCatId(null);
    if (!draggedCatId || draggedCatId === targetCatId) {
      setDraggedCatId(null);
      return;
    }

    const fromIndex = categoryDocs.findIndex((c) => c.id === draggedCatId);
    const toIndex = categoryDocs.findIndex((c) => c.id === targetCatId);
    setDraggedCatId(null);

    if (fromIndex === -1 || toIndex === -1) return;

    setCategoryMsg("");
    const updated = [...categoryDocs];
    const [movedItem] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, movedItem);

    await persistCategoryOrder(updated, movedItem.name);
  };

  const handleRemoveCategory = async (catDoc: CategoryDoc) => {
    setCategoryMsg("");
    setCategoryBusy(true);
    try {
      await deleteDoc(doc(db, "categories", catDoc.id));
      const remaining = categoryDocs.filter((c) => c.id !== catDoc.id);
      await persistCategoryOrder(remaining);
      setCategoryMsg(`Kategori "${catDoc.name}" telah dibuang.`);
    } catch (err) {
      setCategoryMsg(
        err instanceof Error ? err.message : "Gagal membuang kategori."
      );
      setCategoryBusy(false);
    }
  };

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
    const q = query(collection(db, "banners"));
    const snap = await getDocs(q);
    const list: BannerItem[] = snap.docs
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
          createdAt: Number(data.createdAt || 0),
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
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
    const q = query(collection(db, "products"));
    const snap = await getDocs(q);
    const list: ProductItem[] = snap.docs
      .map((d) => {
        const data = d.data();
        const rawListing = String(data.listingType || "sale");
        const parsedListing: ListingType =
          rawListing === "catalog_only" ? "catalog_only" : "sale";

        return {
          id: d.id,
          name: String(data.name || ""),
          category: String(data.category || DEFAULT_CATEGORIES[0]),
          price: Number(data.price || 0),
          imageUrl: String(data.imageUrl || ""),
          description: String(data.description || ""),
          listingType: parsedListing,
          periodLabel: String(data.periodLabel || ""),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    setProducts(list);
  };

  const fetchOrders = async () => {
    setLoadingOrders(true);
    try {
      const q = query(collection(db, "orders"));
      const snap = await getDocs(q);
      const list: OrderItem[] = snap.docs
        .map((d) => {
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
            parsedItems.reduce(
              (sum, item) => sum + item.price * item.quantity,
              0
            );

          return {
            id: d.id,
            customerName: String(data.customerName || data.name || ""),
            customerEmail: String(data.customerEmail || data.email || ""),
            items: parsedItems,
            totalAmount: computedTotal,
            paymentStatus: String(data.paymentStatus || "pending_checkout"),
            orderStatus: normalizeOrderStatus(data.orderStatus),
            stripeSessionId: String(
              data.stripeSessionId || data.sessionId || ""
            ),
            createdAt: Number(data.createdAt || 0),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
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

  const handleUpdateOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatusType
  ) => {
    setOrderMsg("");
    try {
      await updateDoc(doc(db, "orders", orderId), { orderStatus: nextStatus });
      setOrderMsg(
        `Status order #${orderId.slice(0, 6)} dikemas kini kepada "${nextStatus}".`
      );
      await fetchOrders();
    } catch (err) {
      setOrderMsg(
        err instanceof Error ? err.message : "Ralat mengemas kini status order."
      );
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    setOrderMsg("");
    try {
      await deleteDoc(doc(db, "orders", orderId));
      setOrderMsg(`Rekod order #${orderId.slice(0, 6)} telah dipadam.`);
      await fetchOrders();
    } catch (err) {
      setOrderMsg(
        err instanceof Error ? err.message : "Ralat memadam rekod order."
      );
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
        price: Number(price || 0),
        description: description.trim(),
        imageUrl,
        listingType,
        periodLabel: listingType === "catalog_only" ? periodLabel.trim() : "",
      });

      setName("");
      setPrice("");
      setDescription("");
      setPeriodLabel("");
      setListingType("sale");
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
        --cetaksu-surface: #131D17;
        --cetaksu-surface-2: #19251E;
        --cetaksu-border: #2A3A30;
        --cetaksu-text: #F2F6F3;
        --cetaksu-muted: #9DB0A2;
      }
      .cetaksu-dark-shell {
        min-height: 100vh;
        background: radial-gradient(circle at top right, #1D2C23 0%, #0D1410 58%);
        color: var(--cetaksu-text);
      }
      .cetaksu-panel {
        background: var(--cetaksu-surface);
        border: 1px solid var(--cetaksu-border);
        border-radius: 14px;
        padding: 18px;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.28);
      }
      .cetaksu-kpi {
        background: var(--cetaksu-surface-2);
        border: 1px solid var(--cetaksu-border);
        border-radius: 12px;
        padding: 14px 16px;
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
        background: #0E1612;
        color: var(--cetaksu-text);
        border: 1px solid var(--cetaksu-border);
        border-radius: 10px;
        padding: 9px 12px;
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
        font-size: 12px;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .cetaksu-btn-green:hover:not(:disabled) {
        background: var(--cetaksu-green-hover);
      }
      .cetaksu-btn-green:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      .cetaksu-btn-ghost {
        background: #19251E;
        color: #E2ECE4;
        border: 1px solid var(--cetaksu-border);
        border-radius: 10px;
        font-weight: 700;
        font-size: 12px;
        cursor: pointer;
      }
      .cetaksu-btn-ghost:hover:not(:disabled) {
        background: #223228;
      }
      .cetaksu-btn-ghost:disabled {
        opacity: 0.35;
        cursor: not-allowed;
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
      .cetaksu-order-row {
        background: var(--cetaksu-surface-2);
        border: 1px solid var(--cetaksu-border);
        border-radius: 12px;
        padding: 14px 16px;
      }
      .cetaksu-order-row.is-siap {
        border-color: #6E8F72;
        background: linear-gradient(135deg, rgba(60, 77, 62, 0.42) 0%, #16221B 100%);
      }
      .cetaksu-sub-btn {
        background: transparent;
        border: none;
        color: #9DB0A2;
        font-size: 12px;
        font-weight: 600;
        padding: 5px 8px 5px 18px;
        text-align: left;
        cursor: pointer;
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
      }
      .cetaksu-sub-btn:hover {
        color: #FFFFFF;
        background: rgba(60, 77, 62, 0.25);
      }
      .cetaksu-main-3col {
        max-width: 1420px;
        margin: 0 auto;
        display: grid;
        grid-template-columns: 245px minmax(0, 1fr) 295px;
        gap: 18px;
        align-items: start;
      }
      @media (max-width: 1180px) {
        .cetaksu-main-3col {
          grid-template-columns: 235px minmax(0, 1fr);
        }
        .cetaksu-right-rail {
          grid-column: 1 / -1;
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 16px;
        }
      }
      @media (max-width: 860px) {
        .cetaksu-main-3col {
          grid-template-columns: 1fr;
        }
      }
    `}</style>
  );

  const renderAddProductForm = () => (
    <form onSubmit={handleAddProduct} className="cetaksu-panel">
      <h2 style={{ margin: "0 0 4px", fontSize: "17px", fontWeight: 900 }}>
        Tambah / Padam Produk & Item Katalog
      </h2>
      <p style={{ margin: "0 0 12px", fontSize: "12px", color: "#9DB0A2" }}>
        Tambah produk jualan atau item katalog baru ke Firestore &amp;
        Cloudinary.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "12px",
        }}
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nama produk / baju / merchandise / sulaman"
          className="cetaksu-dark-input"
        />

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="cetaksu-dark-select"
        >
          {availableCategoryNames.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={listingType}
          onChange={(e) => setListingType(e.target.value as ListingType)}
          className="cetaksu-dark-select"
        >
          <option value="sale">Untuk Dijual / Tempah (Masuk Troli)</option>
          <option value="catalog_only">
            Katalog Sahaja (Masa Tertentu / Tiada Jualan)
          </option>
        </select>

        <input
          type="number"
          step="0.01"
          required={listingType === "sale"}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={
            listingType === "catalog_only"
              ? "Harga rujukan (pilihan)"
              : "Harga (RM)"
          }
          className="cetaksu-dark-input"
        />

        {listingType === "catalog_only" && (
          <input
            type="text"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            placeholder="Tempoh katalog (cth: Koleksi Disember 2026)"
            className="cetaksu-dark-input"
            style={{ gridColumn: "1 / -1" }}
          />
        )}

        <input
          type="file"
          accept="image/*"
          onChange={(e) => setImageFile(e.target.files?.[0] || null)}
          className="cetaksu-dark-input"
          style={{
            gridColumn: "1 / -1",
            padding: "8px 12px",
            fontSize: "12px",
          }}
        />

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Penerangan produk, jenis kain sublimation, sulaman, atau merchandise"
          className="cetaksu-dark-textarea"
          style={{ gridColumn: "1 / -1" }}
        />

        {statusMsg && (
          <p
            style={{
              gridColumn: "1 / -1",
              margin: 0,
              fontSize: "12px",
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
          style={{
            gridColumn: "1 / -1",
            padding: "11px 18px",
            fontSize: "13px",
          }}
        >
          {saving ? "Sedang Muat Naik & Simpan..." : "Simpan Produk"}
        </button>
      </div>
    </form>
  );

  const renderCategoryManagerCard = () => (
    <div className="cetaksu-panel">
      <h2 style={{ margin: "0 0 4px", fontSize: "16px", fontWeight: 900 }}>
        Susun, Tambah &amp; Buang Kategori Produk &amp; Katalog
      </h2>
      <p style={{ margin: "0 0 12px", fontSize: "12px", color: "#9DB0A2" }}>
        Tarik (drag) mana-mana kategori ke posisi yang dimahukan — susunan ini
        kekal dalam Firestore dan tidak berubah bila produk baru ditambah.
      </p>

      <form
        onSubmit={handleAddCategory}
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px",
          marginBottom: "12px",
        }}
      >
        <input
          type="text"
          value={newCategoryInput}
          onChange={(e) => setNewCategoryInput(e.target.value)}
          placeholder="Nama kategori baru (cth: Jersey, Hoodie, Cop, Banner)"
          className="cetaksu-dark-input"
          style={{ flex: "1 1 220px", width: "auto" }}
        />
        <button
          type="submit"
          disabled={categoryBusy}
          className="cetaksu-btn-green"
          style={{ padding: "9px 16px" }}
        >
          + Tambah Kategori
        </button>
        {categoryDocs.length === 0 && (
          <button
            type="button"
            disabled={categoryBusy}
            onClick={handleSeedDefaultCategories}
            className="cetaksu-btn-ghost"
            style={{ padding: "9px 14px" }}
          >
            Aktifkan Susunan &amp; Buang Untuk Semua
          </button>
        )}
      </form>

      {categoryMsg && (
        <p
          style={{
            margin: "0 0 10px",
            fontSize: "12px",
            fontWeight: 700,
            color: "#A7F3D0",
          }}
        >
          {categoryMsg}
        </p>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
        {categoryDocs.length > 0 ? (
          categoryDocs.map((cDoc, idx) => {
            const isDragging = draggedCatId === cDoc.id;
            const isDragOver = dragOverCatId === cDoc.id && !isDragging;
            return (
              <span
                key={cDoc.id}
                draggable={!categoryBusy}
                onDragStart={() => setDraggedCatId(cDoc.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCatId !== cDoc.id) {
                    setDragOverCatId(cDoc.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverCatId === cDoc.id) {
                    setDragOverCatId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropCategory(cDoc.id);
                }}
                onDragEnd={() => {
                  setDraggedCatId(null);
                  setDragOverCatId(null);
                }}
                title="Tarik (drag) untuk susun posisi kategori"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: isDragging ? "#25362B" : "#19251E",
                  border: isDragOver
                    ? "1px dashed #A7F3D0"
                    : isDragging
                    ? "1px solid #6E8F72"
                    : "1px solid #2A3A30",
                  opacity: isDragging ? 0.65 : 1,
                  borderRadius: "999px",
                  padding: "6px 11px",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: categoryBusy ? "not-allowed" : "grab",
                  userSelect: "none",
                }}
              >
                <span
                  style={{
                    fontSize: "11px",
                    color: "#7EA383",
                    fontWeight: 900,
                  }}
                >
                  ⋮⋮
                </span>
                <span
                  style={{
                    fontSize: "10px",
                    color: "#9DB0A2",
                    fontWeight: 800,
                  }}
                >
                  {idx + 1}.
                </span>
                <span>{cDoc.name}</span>
                <button
                  type="button"
                  disabled={categoryBusy || idx === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveCategory(idx, "up");
                  }}
                  aria-label={`Gerakkan ${cDoc.name} ke atas`}
                  title="Naik ke atas"
                  style={{
                    background: "#223228",
                    border: "1px solid #354A3D",
                    borderRadius: "6px",
                    color: "#E8F5E9",
                    cursor:
                      categoryBusy || idx === 0 ? "not-allowed" : "pointer",
                    opacity: categoryBusy || idx === 0 ? 0.35 : 1,
                    fontSize: "10px",
                    fontWeight: 900,
                    padding: "1px 5px",
                    lineHeight: 1.2,
                  }}
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={categoryBusy || idx === categoryDocs.length - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveCategory(idx, "down");
                  }}
                  aria-label={`Gerakkan ${cDoc.name} ke bawah`}
                  title="Turun ke bawah"
                  style={{
                    background: "#223228",
                    border: "1px solid #354A3D",
                    borderRadius: "6px",
                    color: "#E8F5E9",
                    cursor:
                      categoryBusy || idx === categoryDocs.length - 1
                        ? "not-allowed"
                        : "pointer",
                    opacity:
                      categoryBusy || idx === categoryDocs.length - 1
                        ? 0.35
                        : 1,
                    fontSize: "10px",
                    fontWeight: 900,
                    padding: "1px 5px",
                    lineHeight: 1.2,
                  }}
                >
                  ↓
                </button>
                <button
                  type="button"
                  disabled={categoryBusy}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveCategory(cDoc);
                  }}
                  aria-label={`Buang kategori ${cDoc.name}`}
                  title="Buang kategori"
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "#FCA5A5",
                    cursor: categoryBusy ? "not-allowed" : "pointer",
                    fontWeight: 900,
                    padding: "0 2px",
                    lineHeight: 1,
                  }}
                >
                  ×
                </button>
              </span>
            );
          })
        ) : (
          <span style={{ fontSize: "12px", color: "#9DB0A2" }}>
            Sedang guna kategori lalai ({DEFAULT_CATEGORIES.join(", ")}) — tekan
            &quot;Aktifkan Susunan &amp; Buang Untuk Semua&quot; atau tambah
            kategori baru.
          </span>
        )}
      </div>
    </div>
  );

  if (loadingAuth) {
    return (
      <div
        className="cetaksu-dark-shell"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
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
        <form
          onSubmit={handleLogin}
          className="cetaksu-panel"
          style={{ width: "100%", maxWidth: "400px" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              marginBottom: "14px",
            }}
          >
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
                  fontSize: "10px",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  color: "#9DB0A2",
                }}
              >
                CETAKSU / ADMIN DASHBOARD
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
    const matchesStatus =
      orderFilter === "Semua" || o.orderStatus === orderFilter;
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
  const processingOrdersCount = orders.filter(
    (o) => o.orderStatus === "Sedang Diproses"
  ).length;
  const readyOrdersCount = orders.filter((o) => o.orderStatus === "Siap").length;
  const activeBannersCount = banners.filter(
    (b) => b.active && !isBannerExpired(b.expiresAt)
  ).length;

  const menuBtnStyle = (section: AdminSection): React.CSSProperties => ({
    width: "100%",
    textAlign: "left",
    padding: "9px 12px",
    borderRadius: "10px",
    border:
      activeTab === section ? "1px solid #6E8F72" : "1px solid transparent",
    background: activeTab === section ? "#3C4D3E" : "transparent",
    color: activeTab === section ? "#FFFFFF" : "#C8D6CC",
    fontWeight: 800,
    fontSize: "12px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  });

  const jumpToOrderStatus = (filterStatus: "Semua" | OrderStatusType) => {
    setOrderFilter(filterStatus);
    setActiveTab("dashboard");
  };

  return (
    <div className="cetaksu-dark-shell" style={{ padding: "18px" }}>
      {globalThemeStyles}

      <div className="cetaksu-main-3col">
        {/* SIDEBAR KIRI */}
        <aside
          className="cetaksu-panel"
          style={{
            position: "sticky",
            top: "18px",
            padding: "14px",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              paddingBottom: "8px",
              borderBottom: "1px solid #2A3A30",
            }}
          >
            <div
              style={{
                background: "#FFFFFF",
                padding: "4px 7px",
                borderRadius: "8px",
                display: "inline-flex",
              }}
            >
              <img
                src="/logo-cetaksu.png"
                alt="Logo CETAKSU Gerik"
                style={{ height: "28px", width: "auto", objectFit: "contain" }}
              />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: "14px", fontWeight: 900 }}>
                CETAKSU
              </p>
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 700,
                  color: "#9DB0A2",
                  letterSpacing: "0.05em",
                }}
              >
                / ADMIN DASHBOARD
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setOrderFilter("Semua");
              setActiveTab("dashboard");
            }}
            style={menuBtnStyle("dashboard")}
          >
            <span>Ringkasan Dashboard</span>
          </button>

          <div>
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              style={menuBtnStyle("orders")}
            >
              <span>PESANAN / ORDERS</span>
              <span style={{ fontSize: "11px" }}>{orders.length}</span>
            </button>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "2px",
                marginTop: "4px",
              }}
            >
              <button
                type="button"
                onClick={() => jumpToOrderStatus("Baru")}
                className="cetaksu-sub-btn"
              >
                <span>Baru</span>
                <span style={{ color: "#FCD34D", fontWeight: 700 }}>
                  {newOrdersCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => jumpToOrderStatus("Sedang Diproses")}
                className="cetaksu-sub-btn"
              >
                <span>Sedia Cetak</span>
                <span style={{ color: "#A7F3D0", fontWeight: 700 }}>
                  {processingOrdersCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => jumpToOrderStatus("Siap")}
                className="cetaksu-sub-btn"
              >
                <span>Selesai</span>
                <span style={{ color: "#9DB0A2", fontWeight: 700 }}>
                  {readyOrdersCount}
                </span>
              </button>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setActiveTab("banners")}
              style={menuBtnStyle("banners")}
            >
              <span>IKLAN / PROMOSI</span>
              <span style={{ fontSize: "11px" }}>{banners.length}</span>
            </button>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "2px",
                marginTop: "4px",
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab("banners")}
                className="cetaksu-sub-btn"
              >
                <span>Urus Iklan</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("banners")}
                className="cetaksu-sub-btn"
              >
                <span>Tambah/Tutup Iklan</span>
              </button>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setActiveTab("products")}
              style={menuBtnStyle("products")}
            >
              <span>KATALOG & PRODUK</span>
              <span style={{ fontSize: "11px" }}>{products.length}</span>
            </button>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "2px",
                marginTop: "4px",
              }}
            >
              <a
                href="/#katalog"
                className="cetaksu-sub-btn"
                style={{ textDecoration: "none" }}
              >
                <span>Paparan Katalog</span>
              </a>
              <button
                type="button"
                onClick={() => setActiveTab("production")}
                className="cetaksu-sub-btn"
              >
                <span>Tambah / Padam Produk</span>
              </button>
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setActiveTab("production")}
              style={menuBtnStyle("production")}
            >
              <span>PRODUKSI & CETAK</span>
            </button>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "2px",
                marginTop: "4px",
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab("production")}
                className="cetaksu-sub-btn"
              >
                <span>Tambah Produk &amp; Cetakan</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("production")}
                className="cetaksu-sub-btn"
              >
                <span>Sublimation, Sulaman &amp; DTF</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("sales")}
            style={menuBtnStyle("sales")}
          >
            <span>LAPORAN JUALAN</span>
          </button>

          <div>
            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              style={menuBtnStyle("settings")}
            >
              <span>TETAPAN KEDAI</span>
            </button>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "2px",
                marginTop: "4px",
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab("settings")}
                className="cetaksu-sub-btn"
              >
                <span>Profil &amp; Info Kedai</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("settings")}
                className="cetaksu-sub-btn"
              >
                <span>Waktu Operasi &amp; Notis</span>
              </button>
            </div>
          </div>

          <div
            style={{
              borderTop: "1px solid #2A3A30",
              paddingTop: "10px",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: "11px",
                color: "#9DB0A2",
                wordBreak: "break-all",
              }}
            >
              {user.email}
            </p>
            <a
              href="/"
              className="cetaksu-btn-ghost"
              style={{
                textAlign: "center",
                padding: "8px 12px",
                textDecoration: "none",
              }}
            >
              Lihat Kedai Pelanggan
            </a>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="cetaksu-btn-green"
              style={{ width: "100%", padding: "8px 12px" }}
            >
              Log Keluar
            </button>
          </div>
        </aside>

        {/* TENGAH: KANDUNGAN UTAMA */}
        <main
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "16px",
            minWidth: 0,
          }}
        >
          <div
            className="cetaksu-panel"
            style={{
              padding: "12px 18px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
            }}
          >
            <div style={{ flex: "1 1 220px" }}>
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => {
                  setOrderSearch(e.target.value);
                  if (activeTab !== "dashboard" && activeTab !== "orders") {
                    setActiveTab("dashboard");
                  }
                }}
                placeholder="Search order #, customer name..."
                className="cetaksu-dark-input"
                style={{ padding: "8px 12px", fontSize: "12px" }}
              />
            </div>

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

          {(activeTab === "dashboard" || activeTab === "orders") && (
            <>
              <div className="cetaksu-panel">
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    marginBottom: "14px",
                  }}
                >
                  <div>
                    <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 900 }}>
                      Dashboard
                    </h1>
                    <p
                      style={{
                        margin: "2px 0 0",
                        fontSize: "12px",
                        color: "#9DB0A2",
                      }}
                    >
                      {shopNotice}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={fetchOrders}
                    disabled={loadingOrders}
                    className="cetaksu-btn-green"
                    style={{ padding: "8px 14px" }}
                  >
                    {loadingOrders ? "Memuatkan..." : "Muat Semula Data"}
                  </button>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: "12px",
                  }}
                >
                  <div className="cetaksu-kpi">
                    <p
                      style={{
                        margin: 0,
                        fontSize: "11px",
                        fontWeight: 800,
                        color: "#9DB0A2",
                      }}
                    >
                      PESANAN BARU
                    </p>
                    <p
                      style={{
                        margin: "6px 0 2px",
                        fontSize: "22px",
                        fontWeight: 900,
                      }}
                    >
                      {newOrdersCount}
                    </p>
                    <p style={{ margin: 0, fontSize: "11px", color: "#FCD34D" }}>
                      Perlu semakan
                    </p>
                  </div>

                  <div className="cetaksu-kpi">
                    <p
                      style={{
                        margin: 0,
                        fontSize: "11px",
                        fontWeight: 800,
                        color: "#9DB0A2",
                      }}
                    >
                      SEDANG DICETAK
                    </p>
                    <p
                      style={{
                        margin: "6px 0 2px",
                        fontSize: "22px",
                        fontWeight: 900,
                      }}
                    >
                      {processingOrdersCount}
                    </p>
                    <p style={{ margin: 0, fontSize: "11px", color: "#A7F3D0" }}>
                      Dalam proses
                    </p>
                  </div>

                  <div className="cetaksu-kpi">
                    <p
                      style={{
                        margin: 0,
                        fontSize: "11px",
                        fontWeight: 800,
                        color: "#9DB0A2",
                      }}
                    >
                      SEDIA UNTUK PICKUP
                    </p>
                    <p
                      style={{
                        margin: "6px 0 2px",
                        fontSize: "22px",
                        fontWeight: 900,
                      }}
                    >
                      {readyOrdersCount}
                    </p>
                    <p style={{ margin: 0, fontSize: "11px", color: "#9DB0A2" }}>
                      Status Siap
                    </p>
                  </div>

                  <div className="cetaksu-kpi">
                    <p
                      style={{
                        margin: 0,
                        fontSize: "11px",
                        fontWeight: 800,
                        color: "#9DB0A2",
                      }}
                    >
                      JUALAN
                    </p>
                    <p
                      style={{
                        margin: "6px 0 2px",
                        fontSize: "22px",
                        fontWeight: 900,
                      }}
                    >
                      RM {totalSalesAmount.toFixed(2)}
                    </p>
                    <p style={{ margin: 0, fontSize: "11px", color: "#9DB0A2" }}>
                      {orders.length} order
                    </p>
                  </div>
                </div>
              </div>

              <div className="cetaksu-panel">
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    marginBottom: "14px",
                  }}
                >
                  <div>
                    <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>
                      Senarai Pesanan Masuk
                    </h2>
                    <p
                      style={{
                        margin: "2px 0 0",
                        fontSize: "12px",
                        color: "#9DB0A2",
                      }}
                    >
                      Tapis ikut status atau tukar ke &quot;Siap&quot; untuk
                      highlight hijau #3C4D3E.
                    </p>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {(
                      [
                        "Semua",
                        "Baru",
                        "Sedang Diproses",
                        "Siap",
                        "Dibatalkan",
                      ] as const
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderFilter(st)}
                        className={
                          orderFilter === st
                            ? "cetaksu-btn-green"
                            : "cetaksu-btn-ghost"
                        }
                        style={{ padding: "6px 11px", fontSize: "11px" }}
                      >
                        {st === "Semua" ? `Semua (${orders.length})` : st}
                      </button>
                    ))}
                  </div>
                </div>

                {orderMsg && (
                  <p
                    style={{
                      margin: "0 0 12px",
                      padding: "10px 12px",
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
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    {filteredOrders.map((order) => {
                      const isSiap = order.orderStatus === "Siap";
                      return (
                        <div
                          key={order.id}
                          className={`cetaksu-order-row ${
                            isSiap ? "is-siap" : ""
                          }`}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              alignItems: "flex-start",
                              justifyContent: "space-between",
                              gap: "10px",
                            }}
                          >
                            <div>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                  flexWrap: "wrap",
                                }}
                              >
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
                                <span
                                  style={{ fontWeight: 900, fontSize: "14px" }}
                                >
                                  {order.customerName || "Pelanggan"}
                                </span>
                                <span
                                  style={{ fontSize: "12px", color: "#9DB0A2" }}
                                >
                                  ({order.customerEmail || "Tiada E-mel"})
                                </span>
                                <span
                                  style={{
                                    ...getOrderBadgeStyle(order.orderStatus),
                                    padding: "2px 8px",
                                    borderRadius: "999px",
                                    fontSize: "10px",
                                    fontWeight: 800,
                                  }}
                                >
                                  {order.orderStatus.toUpperCase()}
                                </span>
                              </div>

                              <p
                                style={{
                                  margin: "5px 0 0",
                                  fontSize: "12px",
                                  color: "#C5D4C9",
                                }}
                              >
                                Jumlah:{" "}
                                <strong style={{ color: "#FFFFFF" }}>
                                  RM {Number(order.totalAmount || 0).toFixed(2)}
                                </strong>{" "}
                                • Bayaran: <strong>{order.paymentStatus}</strong>
                                {order.createdAt > 0
                                  ? ` • ${new Date(
                                      order.createdAt
                                    ).toLocaleString("ms-MY")}`
                                  : ""}
                              </p>

                              {order.stripeSessionId && (
                                <p
                                  style={{
                                    margin: "2px 0 0",
                                    fontSize: "11px",
                                    color: "#7C9182",
                                  }}
                                >
                                  Stripe Session: {order.stripeSessionId}
                                </p>
                              )}
                            </div>

                            <div
                              style={{
                                display: "flex",
                                gap: "8px",
                                alignItems: "center",
                              }}
                            >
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
                                  padding: "7px 11px",
                                  fontSize: "12px",
                                  fontWeight: 700,
                                  backgroundColor: isSiap ? "#3C4D3E" : "#0E1612",
                                  color: isSiap ? "#FFFFFF" : "#F2F6F3",
                                  borderColor: isSiap ? "#7EA383" : "#2A3A30",
                                }}
                              >
                                <option value="Baru">Baru</option>
                                <option value="Sedang Diproses">
                                  Sedang Diproses
                                </option>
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
                                margin: "10px 0 0",
                                padding: "8px 12px 8px 26px",
                                background: "rgba(13, 20, 16, 0.55)",
                                borderRadius: "10px",
                                fontSize: "12px",
                                color: "#E2ECE4",
                              }}
                            >
                              {order.items.map((it, idx) => (
                                <li key={idx}>
                                  {it.name}
                                  {it.size ? ` (${it.size})` : ""} × {it.quantity}{" "}
                                  —{" "}
                                  <strong>
                                    RM{" "}
                                    {(
                                      Number(it.price || 0) *
                                      Number(it.quantity || 1)
                                    ).toFixed(2)}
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
            <div className="cetaksu-panel">
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  marginBottom: "12px",
                }}
              >
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 900 }}>
                  Senarai Produk &amp; Katalog ({products.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("production")}
                  className="cetaksu-btn-green"
                  style={{ padding: "7px 13px" }}
                >
                  + Tambah Produk &amp; Susun Kategori
                </button>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
                  gap: "12px",
                }}
              >
                {products.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      background: "#19251E",
                      border: "1px solid #2A3A30",
                      borderRadius: "12px",
                      overflow: "hidden",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    <div
                      style={{
                        height: "150px",
                        background: "#0E1612",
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
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                          }}
                        />
                      ) : (
                        <span style={{ fontSize: "11px", color: "#7C9182" }}>
                          Tiada Gambar
                        </span>
                      )}
                      <span
                        style={{
                          position: "absolute",
                          top: "8px",
                          left: "8px",
                          background:
                            p.listingType === "catalog_only"
                              ? "#1E3A2F"
                              : "#3C4D3E",
                          color: "#FFFFFF",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          fontSize: "10px",
                          fontWeight: 700,
                        }}
                      >
                        {p.listingType === "catalog_only"
                          ? "Katalog Sahaja"
                          : p.category}
                      </span>
                    </div>
                    <div
                      style={{
                        padding: "12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                        flex: 1,
                        justifyContent: "space-between",
                      }}
                    >
                      <div>
                        <p
                          style={{
                            margin: 0,
                            fontWeight: 800,
                            fontSize: "13px",
                          }}
                        >
                          {p.name}
                        </p>
                        <p
                          style={{
                            margin: "2px 0 0",
                            fontSize: "11px",
                            color: "#9DB0A2",
                          }}
                        >
                          {p.category}
                          {p.periodLabel ? ` • ${p.periodLabel}` : ""}
                        </p>
                      </div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 900,
                            fontSize: "13px",
                            color: "#A7F3D0",
                          }}
                        >
                          {p.listingType === "catalog_only" &&
                          Number(p.price) === 0
                            ? "Rujukan Katalog"
                            : `RM ${Number(p.price).toFixed(2)}`}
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
          )}

          {activeTab === "banners" && (
            <form onSubmit={handleAddBanner} className="cetaksu-panel">
              <h2
                style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: 900 }}
              >
                Iklan / Promosi &amp; Pengurusan Banner
              </h2>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "12px",
                }}
              >
                <input
                  type="text"
                  value={bannerTag}
                  onChange={(e) => setBannerTag(e.target.value)}
                  placeholder="Label kecil"
                  className="cetaksu-dark-input"
                />
                <input
                  type="text"
                  value={bannerCta}
                  onChange={(e) => setBannerCta(e.target.value)}
                  placeholder="Teks butang"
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
                    gap: "12px",
                  }}
                >
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "12px",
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
                    <input
                      type="datetime-local"
                      required={!noExpiry}
                      value={bannerExpiresAt}
                      onChange={(e) => setBannerExpiresAt(e.target.value)}
                      className="cetaksu-dark-input"
                      style={{ width: "auto", fontSize: "12px" }}
                    />
                  )}
                </div>

                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                  className="cetaksu-dark-input"
                  style={{
                    gridColumn: "1 / -1",
                    padding: "8px 12px",
                    fontSize: "12px",
                  }}
                />

                {bannerMsg && (
                  <p
                    style={{
                      gridColumn: "1 / -1",
                      margin: 0,
                      fontSize: "12px",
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
                  style={{
                    gridColumn: "1 / -1",
                    padding: "11px 18px",
                    fontSize: "13px",
                  }}
                >
                  {savingBanner ? "Menyimpan Banner..." : "Simpan Banner"}
                </button>
              </div>

              {banners.length > 0 && (
                <div
                  style={{
                    marginTop: "20px",
                    borderTop: "1px solid #2A3A30",
                    paddingTop: "14px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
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
                          gap: "10px",
                          border: liveOnStore
                            ? "1px solid #6E8F72"
                            : "1px solid #2A3A30",
                          borderRadius: "12px",
                          padding: "12px 14px",
                          background: liveOnStore
                            ? "rgba(60, 77, 62, 0.35)"
                            : "#19251E",
                        }}
                      >
                        <div>
                          <p
                            style={{
                              margin: 0,
                              fontWeight: 800,
                              fontSize: "13px",
                            }}
                          >
                            {b.title}{" "}
                            <span
                              style={{
                                fontSize: "11px",
                                color: liveOnStore ? "#A7F3D0" : "#9DB0A2",
                              }}
                            >
                              • {getBannerStatusLabel(b)}
                            </span>
                          </p>
                          <p
                            style={{
                              margin: "2px 0 0",
                              fontSize: "11px",
                              color: "#9DB0A2",
                            }}
                          >
                            {b.expiresAt
                              ? `Auto tamat: ${new Date(
                                  b.expiresAt
                                ).toLocaleString("ms-MY")}`
                              : "Auto tamat: Tiada (ikut suis manual)"}
                          </p>
                        </div>
                        <div style={{ display: "flex", gap: "8px" }}>
                          <button
                            type="button"
                            onClick={() => handleToggleBannerManual(b)}
                            className={
                              b.active ? "cetaksu-btn-green" : "cetaksu-btn-ghost"
                            }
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
              )}
            </form>
          )}

          {activeTab === "production" && (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "16px" }}
            >
              {renderAddProductForm()}

              {renderCategoryManagerCard()}

              <div className="cetaksu-panel">
                <h3
                  style={{
                    margin: "0 0 8px",
                    fontSize: "16px",
                    fontWeight: 900,
                  }}
                >
                  Rujukan Produksi &amp; Cetak
                </h3>
                <p
                  style={{
                    margin: "0 0 14px",
                    fontSize: "12px",
                    color: "#9DB0A2",
                  }}
                >
                  Perkhidmatan cetakan &amp; produk yang ditawarkan di kedai.
                </p>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: "12px",
                  }}
                >
                  {[
                    {
                      title: "Sublimation",
                      desc: "Baju & jersi sublimasi warna penuh",
                    },
                    {
                      title: "Merchandise",
                      desc: "Item promosi & cenderamata kedai",
                    },
                    { title: "Sulaman", desc: "Sulaman logo & nama kemas" },
                  ].map((m) => (
                    <div key={m.title} className="cetaksu-kpi">
                      <p
                        style={{ margin: 0, fontWeight: 900, fontSize: "14px" }}
                      >
                        {m.title}
                      </p>
                      <p
                        style={{
                          margin: "4px 0 0",
                          fontSize: "12px",
                          color: "#9DB0A2",
                        }}
                      >
                        {m.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "sales" && (
            <div className="cetaksu-panel">
              <h2
                style={{ margin: "0 0 8px", fontSize: "17px", fontWeight: 900 }}
              >
                Laporan Jualan
              </h2>
              <p
                style={{
                  margin: "0 0 14px",
                  fontSize: "12px",
                  color: "#9DB0A2",
                }}
              >
                Ringkasan nilai pesanan daripada koleksi <strong>orders</strong>{" "}
                Firestore.
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: "12px",
                }}
              >
                <div className="cetaksu-kpi">
                  <p
                    style={{
                      margin: 0,
                      fontSize: "11px",
                      fontWeight: 800,
                      color: "#9DB0A2",
                    }}
                  >
                    JUMLAH JUALAN BERSIH
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "22px",
                      fontWeight: 900,
                      color: "#A7F3D0",
                    }}
                  >
                    RM {totalSalesAmount.toFixed(2)}
                  </p>
                </div>
                <div className="cetaksu-kpi">
                  <p
                    style={{
                      margin: 0,
                      fontSize: "11px",
                      fontWeight: 800,
                      color: "#9DB0A2",
                    }}
                  >
                    ORDER SIAP
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "22px",
                      fontWeight: 900,
                    }}
                  >
                    {readyOrdersCount}
                  </p>
                </div>
                <div className="cetaksu-kpi">
                  <p
                    style={{
                      margin: 0,
                      fontSize: "11px",
                      fontWeight: 800,
                      color: "#9DB0A2",
                    }}
                  >
                    JUMLAH REKOD
                  </p>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "22px",
                      fontWeight: 900,
                    }}
                  >
                    {orders.length}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "settings" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSettingsSavedMsg(
                  "Tetapan kedai dikemas kini untuk sesi semasa."
                );
              }}
              className="cetaksu-panel"
            >
              <h2
                style={{ margin: "0 0 12px", fontSize: "17px", fontWeight: 900 }}
              >
                Tetapan Kedai — Profil, Waktu Operasi &amp; Notis
              </h2>
              <div
                style={{ display: "flex", flexDirection: "column", gap: "12px" }}
              >
                <input
                  type="text"
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  placeholder="No. telefon kedai"
                  className="cetaksu-dark-input"
                />
                <input
                  type="text"
                  value={shopHours}
                  onChange={(e) => setShopHours(e.target.value)}
                  placeholder="Waktu operasi kedai"
                  className="cetaksu-dark-input"
                />
                <textarea
                  rows={2}
                  value={shopNotice}
                  onChange={(e) => setShopNotice(e.target.value)}
                  placeholder="Notis kedai / pickup"
                  className="cetaksu-dark-textarea"
                />
                {settingsSavedMsg && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#A7F3D0",
                    }}
                  >
                    {settingsSavedMsg}
                  </p>
                )}
                <button
                  type="submit"
                  className="cetaksu-btn-green"
                  style={{ padding: "10px 16px", width: "fit-content" }}
                >
                  Simpan Tetapan
                </button>
              </div>
            </form>
          )}
        </main>

        {/* PANEL KANAN */}
        <aside
          className="cetaksu-right-rail"
          style={{
            position: "sticky",
            top: "18px",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div className="cetaksu-panel">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "10px",
              }}
            >
              <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 900 }}>
                Katalog &amp; Produk Kedai
              </h3>
              <span
                style={{ fontSize: "11px", color: "#9DB0A2", fontWeight: 700 }}
              >
                {products.length} item
              </span>
            </div>
            <p style={{ margin: "0 0 12px", fontSize: "11px", color: "#9DB0A2" }}>
              Info: {shopHours} • Tel: {shopPhone}
            </p>

            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              {products.length === 0 ? (
                <p style={{ margin: 0, fontSize: "12px", color: "#7C9182" }}>
                  Belum ada produk dalam katalog.
                </p>
              ) : (
                products.slice(0, 4).map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      background: "#19251E",
                      border: "1px solid #2A3A30",
                      borderRadius: "10px",
                      padding: "8px 10px",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <p
                        style={{
                          margin: 0,
                          fontSize: "12px",
                          fontWeight: 800,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {p.name}
                      </p>
                      <p
                        style={{
                          margin: "2px 0 0",
                          fontSize: "11px",
                          color: "#9DB0A2",
                        }}
                      >
                        {p.category} •{" "}
                        {p.listingType === "catalog_only"
                          ? "Katalog Sahaja"
                          : `RM ${Number(p.price).toFixed(2)}`}
                      </p>
                    </div>
                    <span
                      style={{
                        background: "#3C4D3E",
                        color: "#E8F5E9",
                        borderRadius: "999px",
                        padding: "3px 8px",
                        fontSize: "10px",
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      Aktif
                    </span>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab("production")}
              className="cetaksu-btn-ghost"
              style={{ width: "100%", padding: "8px 12px", marginTop: "12px" }}
            >
              + Urus / Tambah Produk
            </button>
          </div>

          <div className="cetaksu-panel">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "10px",
              }}
            >
              <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 900 }}>
                Urus Iklan / Banner Promosi
              </h3>
              <span
                style={{ fontSize: "11px", color: "#A7F3D0", fontWeight: 700 }}
              >
                {activeBannersCount} aktif
              </span>
            </div>

            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              {banners.length === 0 ? (
                <p style={{ margin: 0, fontSize: "12px", color: "#7C9182" }}>
                  Tiada banner tersimpan.
                </p>
              ) : (
                banners.slice(0, 4).map((b) => {
                  const isLive = b.active && !isBannerExpired(b.expiresAt);
                  return (
                    <div
                      key={b.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        background: "#19251E",
                        border: "1px solid #2A3A30",
                        borderRadius: "10px",
                        padding: "8px 10px",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <p
                          style={{
                            margin: 0,
                            fontSize: "12px",
                            fontWeight: 800,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {b.title}
                        </p>
                        <p
                          style={{
                            margin: "2px 0 0",
                            fontSize: "10px",
                            color: isLive ? "#A7F3D0" : "#9DB0A2",
                          }}
                        >
                          {isLive ? "Aktif di web" : "Tidak aktif"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleBannerManual(b)}
                        className={
                          b.active ? "cetaksu-btn-green" : "cetaksu-btn-ghost"
                        }
                        style={{
                          padding: "5px 9px",
                          fontSize: "10px",
                          flexShrink: 0,
                        }}
                      >
                        {b.active ? "Matikan" : "Aktifkan"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab("banners")}
              className="cetaksu-btn-green"
              style={{ width: "100%", padding: "8px 12px", marginTop: "12px" }}
            >
              + Tambah Iklan Baru
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
