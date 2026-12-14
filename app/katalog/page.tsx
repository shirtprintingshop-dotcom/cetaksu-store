"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, Search, X } from "lucide-react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";

type CatalogProduct = {
  id: string;
  name: string;
  category: string;
  price: number;
  imageUrl?: string;
  description?: string;
  periodLabel?: string;
};

const CATALOG_CATEGORIES = [
  "Semua",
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

export default function KatalogSahajaPage() {
  const [items, setItems] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("Semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeItem, setActiveItem] = useState<CatalogProduct | null>(null);

  useEffect(() => {
    const loadCatalogOnly = async () => {
      try {
        const snap = await getDocs(collection(db, "products"));
        const catalogList: CatalogProduct[] = snap.docs
          .map((docItem) => {
            const data = docItem.data();
            return {
              id: docItem.id,
              name: String(data.name || "Item Katalog"),
              category: String(data.category || "Sublimation"),
              price: Number(data.price || 0),
              imageUrl: data.imageUrl ? String(data.imageUrl) : "",
              description: data.description
                ? String(data.description)
                : "Paparan rujukan katalog kedai CETAKSU.",
              periodLabel: data.periodLabel ? String(data.periodLabel) : "",
              isCatalogOnly: data.listingType === "catalog_only",
            };
          })
          .filter((item) => item.isCatalogOnly)
          .map(({ isCatalogOnly: _ignored, ...rest }) => rest);

        setItems(catalogList);
      } catch (err) {
        console.error("Gagal memuatkan katalog sahaja:", err);
      } finally {
        setLoading(false);
      }
    };

    loadCatalogOnly();
  }, []);

  const filteredItems = items.filter((item) => {
    const matchCat =
      selectedCategory === "Semua" || item.category === selectedCategory;
    const matchSearch =
      !searchQuery.trim() ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div
      style={{
        background:
          "linear-gradient(180deg, #3C4D3E 0%, #2B382D 55%, #131D17 100%)",
        minHeight: "100vh",
        color: "#FFFFFF",
      }}
    >
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 30,
          background: "#111312",
          borderBottom: "1px solid #262C28",
          padding: "12px 18px",
        }}
      >
        <div
          style={{
            maxWidth: "1200px",
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <a
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              color: "#FFFFFF",
              textDecoration: "none",
              fontSize: "13px",
              fontWeight: 800,
              background: "#3C4D3E",
              border: "1px solid #5F7A63",
              padding: "8px 14px",
              borderRadius: "999px",
            }}
          >
            <ArrowLeft size={15} />
            <span>Kembali ke Kedai Jualan</span>
          </a>

          <span
            style={{
              fontSize: "13px",
              fontWeight: 900,
              letterSpacing: "0.04em",
            }}
          >
            KATALOG SAHAJA (MASA TERTENTU)
          </span>
        </div>
      </header>

      <main className="cetaksu-main">
        <section className="cetaksu-section" style={{ marginTop: 0 }}>
          <div
            style={{
              background: "#111312",
              border: "1px solid #262C28",
              borderRadius: "18px",
              padding: "20px",
              marginBottom: "18px",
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
              Katalog Sahaja
            </h1>
            <p
              style={{
                margin: "6px 0 14px",
                fontSize: "13px",
                color: "#C5D4C9",
              }}
            >
              Halaman khas untuk rujukan katalog masa tertentu sahaja (tiada
              pembelian terus di halaman ini). Hubungi{" "}
              <strong>+60194138287</strong> untuk pertanyaan.
            </p>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                background: "#FFFFFF",
                color: "#111312",
                borderRadius: "999px",
                padding: "8px 14px",
                marginBottom: "14px",
              }}
            >
              <Search size={15} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari item dalam katalog sahaja..."
                style={{
                  flex: 1,
                  border: "none",
                  outline: "none",
                  background: "transparent",
                  color: "#111312",
                  fontSize: "13px",
                }}
              />
            </div>

            <div className="cetaksu-cat-list">
              {CATALOG_CATEGORIES.map((cat) => (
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

          {loading ? (
            <p style={{ color: "#DCE4DE", fontSize: "14px" }}>
              Memuatkan katalog...
            </p>
          ) : filteredItems.length === 0 ? (
            <div
              style={{
                background: "#FFFFFF",
                color: "#111312",
                border: "2px solid #111312",
                borderRadius: "16px",
                padding: "24px",
                textAlign: "center",
              }}
            >
              <p style={{ margin: 0, fontWeight: 900 }}>
                Tiada item katalog sahaja buat masa ini.
              </p>
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: "12px",
                  color: "#3C4D3E",
                  fontWeight: 700,
                }}
              >
                Tambah item dengan pilihan &quot;Katalog Sahaja&quot; di panel
                Admin untuk memaparkannya di sini.
              </p>
            </div>
          ) : (
            <div className="cetaksu-grid">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setActiveItem(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setActiveItem(item);
                  }}
                  className="bal-card"
                >
                  <div className="cetaksu-thumb" style={{ background: "#F3F5F4" }}>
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
                      style={{ background: "#3C4D3E", color: "#FFFFFF" }}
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
        </section>
      </main>

      {activeItem && (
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
              onClick={() => setActiveItem(null)}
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
              Katalog Sahaja • {activeItem.category}
            </span>
            <h2
              style={{
                margin: "10px 0 0",
                fontSize: "24px",
                fontWeight: 900,
                color: "#111312",
              }}
            >
              {activeItem.name}
            </h2>
            {activeItem.periodLabel && (
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: "12px",
                  fontWeight: 800,
                  color: "#3C4D3E",
                }}
              >
                Tempoh: {activeItem.periodLabel}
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
              {activeItem.description}
            </p>
            <p
              style={{
                margin: "14px 0 0",
                fontSize: "12px",
                color: "#111312",
                fontWeight: 700,
              }}
            >
              Rujukan katalog sahaja — untuk pertanyaan lanjut hubungi
              +60194138287.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}