import { useMemo, useState } from "react";
import { Boxes, ImagePlus, Loader2, Minus, MoreVertical, Package, Pencil, Plus as PlusIcon, Trash2, TrendingUp } from "lucide-react";
import { bn, now, uid, useDB, type Product } from "@/lib/store";
import { useSettings } from "@/lib/settings";
import { Confirm, Field, Input, PrimaryBtn, Sheet, useToast, useDeleting } from "@/components/ui-kit";
import { EmptyState, FAB, Header, SummaryCard } from "./TransactionsScreen";
import { useT } from "@/lib/i18n";

export default function InventoryScreen() {
  const { db, update } = useDB();
  const [openNew, setOpenNew] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [listRefreshKey, setListRefreshKey] = useState(0);
  const toast = useToast();
  const del = useDeleting();
  const t = useT();

  const totals = useMemo(() => {
    let items = 0;
    let buy = 0;
    let sell = 0;
    let profit = 0;
    for (const p of db.products) {
      items += p.stock;
      buy += p.stock * p.buyPrice;
      sell += p.stock * p.sellPrice;
      profit += p.sold * (p.sellPrice - p.buyPrice);
    }
    return { items, buy, sell, profit };
  }, [db.products]);

  const activeP = active ? db.products.find((p) => p.id === active) ?? null : null;

  return (
    <div className="flex flex-col gap-4 px-4 pb-32 pt-4">
      <Header title={t("nav_stock")} subtitle={t("inv_subtitle")} />

      <div className="grid grid-cols-2 gap-3">
        <SummaryCard label={t("stock_items")} amount={totals.items} suffix="" tone="primary" />
        <SummaryCard label={t("inv_total_buy")} amount={totals.buy} tone="warning" />
        <SummaryCard label={t("inv_total_sell")} amount={totals.sell} tone="accent" />
        <SummaryCard label={t("inv_est_profit")} amount={totals.profit} tone="success" />
      </div>

      <div key={listRefreshKey} className="flex flex-col gap-2">
        {db.products.length === 0 ? (
          <EmptyState
            icon={<Package className="h-8 w-8" />}
            title={t("inv_empty_title")}
            hint={t("inv_empty_hint")}
          />
        ) : (
          db.products.map((p) => (
            <div key={p.id} className="relative rounded-2xl bg-card p-3.5 shadow-card">
              <button
                onClick={() => setActive(p.id)}
                className="block w-full text-left active:scale-[0.99] transition"
              >
                <div className="flex items-start gap-3 pr-8">
                  {p.image ? (
                    <img
                      src={p.image}
                      alt={p.name}
                      className="h-12 w-12 shrink-0 rounded-xl object-cover border border-border"
                    />
                  ) : (
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground border border-border">
                      <Package className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-foreground">{p.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {t("inv_buy_short")}: ৳{bn(p.buyPrice)} • {t("inv_sell_short")}: ৳{bn(p.sellPrice)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">{t("inv_total_stock")}</p>
                    <p className="text-base font-extrabold text-foreground">{bn(p.stock)}</p>
                  </div>
                </div>
                <div className="mt-2.5 flex gap-2">
                  <div className="flex-1 rounded-lg bg-[color:var(--success)]/10 px-2 py-1.5 text-center text-[11px] font-semibold text-[color:var(--success)]">
                    {t("inv_total_sold_prefix")}: {bn(p.sold)}
                  </div>
                  <div className="flex-1 rounded-lg bg-secondary px-2 py-1.5 text-center text-[11px] font-semibold text-secondary-foreground">
                    {t("inv_remaining_prefix")}: {bn(p.stock)}
                  </div>
                </div>
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setMenuId(menuId === p.id ? null : p.id); }}
                className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-muted text-muted-foreground active:scale-95"
                aria-label={t("inv_menu_aria")}
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {menuId === p.id && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenuId(null)} />
                  <div className="absolute right-2 top-11 z-40 w-40 overflow-hidden rounded-xl border bg-popover shadow-elevated">
                    <button
                      onClick={() => { setMenuId(null); setEditId(p.id); }}
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-accent"
                    >
                      <Pencil className="h-4 w-4" /> {t("inv_edit_action")}
                    </button>
                    <button
                      onClick={() => { setMenuId(null); setConfirmId(p.id); }}
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-4 w-4" /> {t("delete")}
                    </button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>

      <FAB onClick={() => setOpenNew(true)} />

      <Sheet open={openNew} onClose={() => setOpenNew(false)} title={t("new_product")}>
        <ProductForm
          onSave={(data) => {
            update((d) => ({
              ...d,
              products: [
                ...d.products,
                {
                  id: uid(),
                  name: data.name,
                  buyPrice: data.buy,
                  sellPrice: data.sell,
                  stock: data.stock,
                  sold: 0,
                  createdAt: now(),
                  image: data.image,
                },
              ],
            }));
            setOpenNew(false);
            toast.show(t("inv_added_toast"));
          }}
        />
      </Sheet>

      <Sheet
        open={!!activeP}
        onClose={() => setActive(null)}
        title={activeP?.name ?? ""}
      >
        {activeP && (
          <ProductActions
            product={activeP}
            onBuy={(qty, newBuyPrice) => {
              update((d) => ({
                ...d,
                products: d.products.map((p) => {
                  if (p.id !== activeP.id) return p;
                  const usePrice = newBuyPrice > 0 ? newBuyPrice : p.buyPrice;
                  const newStock = p.stock + qty;
                  const avg =
                    newStock > 0
                      ? (p.stock * p.buyPrice + qty * usePrice) / newStock
                      : p.buyPrice;
                  return { ...p, stock: newStock, buyPrice: Math.round(avg * 100) / 100 };
                }),
              }));
              toast.show(t("inv_stock_added_toast"));
              setActive(null);
            }}
            onSell={(qty) => {
              if (qty > activeP.stock) {
                toast.show(t("inv_insufficient_stock"));
                return;
              }
              update((d) => ({
                ...d,
                products: d.products.map((p) =>
                  p.id === activeP.id
                    ? { ...p, stock: p.stock - qty, sold: p.sold + qty }
                    : p,
                ),
              }));
              toast.show(t("inv_sold_toast"));
              setActive(null);
            }}
          />
        )}
      </Sheet>

      <Sheet
        open={!!editId}
        onClose={() => setEditId(null)}
        title={t("inv_edit_action")}
      >
        {(() => {
          const ep = editId ? db.products.find((p) => p.id === editId) ?? null : null;
          if (!ep) return null;
          return (
            <ProductEditForm
              key={ep.id}
              product={ep}
              onSave={async (data) => {
                await new Promise((r) => setTimeout(r, 350));
                await update((d) => ({
                  ...d,
                  products: d.products.map((p) =>
                    p.id === ep.id
                      ? {
                          ...p,
                          name: data.name,
                          buyPrice: data.buy,
                          sellPrice: data.sell,
                          stock: data.stock,
                          image: data.image,
                        }
                      : p,
                  ),
                }));
                setListRefreshKey((n) => n + 1);
                window.dispatchEvent(new CustomEvent("bm-db-change"));
                setEditId(null);
                toast.show(t("inv_updated_toast"));
              }}
            />
          );
        })()}
      </Sheet>

      <Confirm
        open={!!confirmId}
        message={t("inv_delete_confirm")}
        onCancel={() => setConfirmId(null)}
        onConfirm={() => {
          const id = confirmId!;
          setConfirmId(null);
          del.run(() => {
            update((d) => ({ ...d, products: d.products.filter((p) => p.id !== id) }));
            toast.show(t("inv_deleted_toast"));
          });
        }}
      />
      {toast.node}
      {del.overlay}
    </div>
  );
}

function ProductForm({
  onSave,
}: {
  onSave: (d: { name: string; buy: number; sell: number; stock: number; image?: string }) => void;
}) {
  const { settings } = useSettings();
  const t = useT();
  const [name, setName] = useState("");
  const [buy, setBuy] = useState("");
  const [sell, setSell] = useState("");
  const [stock, setStock] = useState("");
  const [image, setImage] = useState<string | undefined>(undefined);

  const onFile = (f: File | undefined) => {
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => setImage(String(rd.result));
    rd.readAsDataURL(f);
  };

  return (
    <div className="flex flex-col gap-3">
      <Field label={t("inv_product_name_required")}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("inv_product_name_placeholder")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("inv_buy_price_unit")}>
          <Input value={buy} onChange={(e) => setBuy(e.target.value)} inputMode="decimal" placeholder="0" />
        </Field>
        <Field label={t("inv_sell_price_unit")}>
          <Input value={sell} onChange={(e) => setSell(e.target.value)} inputMode="decimal" placeholder="0" />
        </Field>
      </div>
      <Field label={t("inv_initial_stock")}>
        <Input value={stock} onChange={(e) => setStock(e.target.value)} inputMode="numeric" placeholder="0" />
      </Field>
      {settings.productImages && (
        <Field label={t("inv_product_image_optional")}>
          <div className="flex items-center gap-3">
            {image ? (
              <img src={image} alt="preview" className="h-14 w-14 rounded-xl object-cover" />
            ) : (
              <div className="grid h-14 w-14 place-items-center rounded-xl bg-muted text-muted-foreground">
                <ImagePlus className="h-5 w-5" />
              </div>
            )}
            <label className="flex-1 cursor-pointer rounded-xl bg-primary/10 px-3 py-2.5 text-center text-xs font-black text-primary active:scale-95">
              {t("inv_choose_image")}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
          </div>
        </Field>
      )}
      <PrimaryBtn
        disabled={!name.trim()}
        onClick={() =>
          onSave({
            name: name.trim(),
            buy: Number(buy) || 0,
            sell: Number(sell) || 0,
            stock: Number(stock) || 0,
            image,
          })
        }
      >
        {t("inv_add_action")}
      </PrimaryBtn>
    </div>
  );
}


function ProductActions({
  product,
  onBuy,
  onSell,
}: {
  product: Product;
  onBuy: (qty: number, newBuyPrice: number) => void;
  onSell: (qty: number) => void;
}) {
  const t = useT();
  const [section, setSection] = useState<"sell" | "buy">("sell");
  const [sellQty, setSellQty] = useState("");
  const [buyQty, setBuyQty] = useState("");
  const [buyRate, setBuyRate] = useState("");

  const sellQtyN = Number(sellQty) || 0;
  const buyQtyN = Number(buyQty) || 0;
  const buyRateN = Number(buyRate) || 0;

  const projectedAvg =
    buyQtyN > 0 && buyRateN > 0
      ? (product.stock * product.buyPrice + buyQtyN * buyRateN) /
        (product.stock + buyQtyN)
      : null;

  return (
    <div className="flex flex-col gap-3" style={{ fontFamily: "Kalpurush, system-ui, sans-serif" }}>
      {/* Live summary */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-xl bg-secondary p-2.5">
          <p className="text-muted-foreground">{t("inv_current_stock")}</p>
          <p className="font-bold">{bn(product.stock)}</p>
        </div>
        <div className="rounded-xl bg-secondary p-2.5">
          <p className="text-muted-foreground">{t("inv_avg_buy")}</p>
          <p className="font-bold">৳{bn(product.buyPrice)}</p>
        </div>
        <div className="rounded-xl bg-secondary p-2.5">
          <p className="text-muted-foreground">{t("sell_price")}</p>
          <p className="font-bold">৳{bn(product.sellPrice)}</p>
        </div>
      </div>

      {/* Section selector — two clear actions */}
      <div className="flex rounded-xl bg-muted p-1">
        <button
          onClick={() => setSection("sell")}
          className={`flex-1 rounded-lg py-2.5 text-sm font-extrabold transition ${section === "sell" ? "bg-primary text-primary-foreground shadow-elevated ring-2 ring-primary/40" : "text-muted-foreground"}`}
        >
          <Minus className="mr-1 inline h-4 w-4" /> {t("sell")}
        </button>
        <button
          onClick={() => setSection("buy")}
          className={`flex-1 rounded-lg py-2.5 text-sm font-extrabold transition ${section === "buy" ? "bg-primary text-primary-foreground shadow-elevated ring-2 ring-primary/40" : "text-muted-foreground"}`}
        >
          <PlusIcon className="mr-1 inline h-4 w-4" /> {t("inv_add_stock_action")}
        </button>
      </div>

      {section === "sell" ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3">
          <p className="text-sm font-extrabold text-foreground">{t("sell")}</p>
          <Field label={t("inv_sold_qty")}>
            <Input
              value={sellQty}
              onChange={(e) => setSellQty(e.target.value)}
              inputMode="numeric"
              placeholder="0"
            />
          </Field>
          <PrimaryBtn disabled={!sellQtyN} onClick={() => onSell(sellQtyN)}>
            {t("inv_confirm_sell")}
          </PrimaryBtn>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3">
          <p className="text-sm font-extrabold text-foreground">{t("inv_add_stock_action")}</p>
          <Field label={t("inv_new_stock_qty")}>
            <Input
              value={buyQty}
              onChange={(e) => setBuyQty(e.target.value)}
              inputMode="numeric"
              placeholder="0"
            />
          </Field>
          <Field label={t("inv_new_buy_rate")}>
            <Input
              value={buyRate}
              onChange={(e) => setBuyRate(e.target.value)}
              inputMode="decimal"
              placeholder={`${t("inv_current_avg_prefix")}: ৳${bn(product.buyPrice)}`}
            />
          </Field>
          {projectedAvg !== null && (
            <div className="rounded-xl bg-primary/10 px-3 py-2 text-center text-xs font-bold text-primary">
              {t("inv_updated_avg_prefix")}: ৳{bn(projectedAvg)} • {t("inv_new_total_stock_prefix")}: {bn(product.stock + buyQtyN)}
            </div>
          )}
          <PrimaryBtn
            disabled={!buyQtyN || !buyRateN}
            onClick={() => onBuy(buyQtyN, buyRateN)}
          >
            {t("inv_add_to_stock_action")}
          </PrimaryBtn>
        </div>
      )}
    </div>
  );
}

function ProductEditForm({
  product,
  onSave,
}: {
  product: Product;
  onSave: (d: { name: string; buy: number; sell: number; stock: number; image: string | null }) => void | Promise<void>;
}) {
  const t = useT();
  const [name, setName] = useState(product.name);
  const [buy, setBuy] = useState(String(product.buyPrice));
  const [sell, setSell] = useState(String(product.sellPrice));
  const [stock, setStock] = useState(String(product.stock));
  const [image, setImage] = useState<string | null>(product.image ?? null);
  const [saving, setSaving] = useState(false);
  const [readingImage, setReadingImage] = useState(false);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setReadingImage(true);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      setImage(result.startsWith("data:image/") ? result : null);
      setReadingImage(false);
    };
    reader.onerror = () => {
      setImage(product.image ?? null);
      setReadingImage(false);
    };
    reader.readAsDataURL(file);
  };

  const submit = async () => {
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        buy: Number(buy) || 0,
        sell: Number(sell) || 0,
        stock: Number(stock) || 0,
        image: image || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3" style={{ fontFamily: "Kalpurush, system-ui, sans-serif" }}>
      <Field label={t("inv_product_name_required")}>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("inv_buy_price_unit")}>
          <Input value={buy} onChange={(e) => setBuy(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label={t("inv_sell_price_unit")}>
          <Input value={sell} onChange={(e) => setSell(e.target.value)} inputMode="decimal" />
        </Field>
      </div>
      <Field label={t("inv_total_stock")}>
        <Input value={stock} onChange={(e) => setStock(e.target.value)} inputMode="numeric" />
      </Field>

      <Field label={t("inv_change_image")}>
        <div className="flex items-center gap-3">
          {image ? (
            <img src={image} alt="preview" className="h-16 w-16 rounded-xl object-cover border border-border" />
          ) : (
            <div className="grid h-16 w-16 place-items-center rounded-xl bg-muted text-muted-foreground border border-border">
              <ImagePlus className="h-5 w-5" />
            </div>
          )}
          <div className="flex flex-1 flex-col gap-1.5">
            <label className="cursor-pointer rounded-xl bg-primary/10 px-3 py-2.5 text-center text-xs font-black text-primary active:scale-95">
              {readingImage ? t("inv_preparing_image") : image ? t("inv_choose_new_image") : t("inv_choose_image")}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            {image && (
              <button
                type="button"
                onClick={() => setImage(null)}
                className="text-xs font-bold text-destructive underline underline-offset-2 active:scale-95"
              >
                {t("inv_remove_image")}
              </button>
            )}
          </div>
        </div>
      </Field>

      <PrimaryBtn disabled={!name.trim() || saving || readingImage} onClick={submit}>
        {saving ? (
          <span className="inline-flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("inv_saving")}
          </span>
        ) : (
          t("save")
        )}
      </PrimaryBtn>
    </div>
  );
}


// re-export for index
export { Boxes, TrendingUp };
