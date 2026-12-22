import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";

import {
  findCustomerByPhone,
  getInvoice,
  saveInvoice,
} from "../services/invoiceService";
import { getSettings } from "../services/settingsService";
import { queryKeys } from "../lib/queryKeys";
import {
  formatFils,
  lineTotalFils,
  milliToInput,
  parseDecimalMilli,
  taxAmountFils,
  todayInputValue,
} from "../lib/money";
import { ErrorBox, Field, Loading } from "../ui";
import { CircleFadingPlus } from "lucide-react";

const emptyItem = () => ({
  key: crypto.randomUUID(),
  description: "",
  quantity: "1",
  price: "",
});

// يحوّل الأرقام العربية إلى إنجليزية حتى تُحسب صح
const toEnglishDigits = (value) =>
  value.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/٫/g, ".");

export default function InvoiceForm({ userId }) {
  const { id } = useParams();
  const invoice = useQuery({
    queryKey: queryKeys.invoice(userId, id),
    queryFn: () => getInvoice(id),
    enabled: !!id,
    staleTime: 300000,
  });
  const settings = useQuery({
    queryKey: queryKeys.settings(userId),
    queryFn: () => getSettings(userId),
    staleTime: 1800000,
  });
  const error = invoice.error || settings.error;
  if (error)
    return (
      <ErrorBox
        error={error}
        retry={() => {
          settings.refetch();
          if (id) invoice.refetch();
        }}
      />
    );
  if (settings.isPending || (id && invoice.isPending)) return <Loading />;
  if (id && !invoice.data) return <ErrorBox error="الفاتورة غير موجودة" />;
  return (
    <Editor
      key={id ?? "new"}
      userId={userId}
      old={invoice.data}
      tax={settings.data.default_tax_percent}
    />
  );
}

function Section({ title, children }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-6">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Editor({ userId, old, tax }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [f, setF] = useState(() => ({
    date: old?.invoice_date ?? todayInputValue(),
    name: old?.customer_name ?? "",
    phone: old?.customer_phone ?? "",
    tax: String(old?.tax_percent ?? tax),
  }));
  const [items, setItems] = useState(
    () =>
      old?.items.map((i) => ({
        key: i.id,
        description: i.description,
        quantity: String(i.quantity),
        price: milliToInput(i.unit_price_fils),
      })) ?? [emptyItem()],
  );
  const [invalid, setInvalid] = useState("");

  const rows = items.map((i) => {
    const q = parseDecimalMilli(i.quantity);
    const p = parseDecimalMilli(i.price);
    return { ...i, q, p, total: lineTotalFils(q, p) };
  });
  const subtotal = rows.reduce((s, r) => s + (r.total ?? 0), 0);
  const taxMilli = parseDecimalMilli(f.tax);
  const taxFils = taxAmountFils(subtotal, taxMilli) ?? 0;

  const save = useMutation({
    mutationFn: saveInvoice,
    onSuccess: (data) => {
      client.invalidateQueries({ queryKey: ["invoices", userId] });
      client.invalidateQueries({ queryKey: ["customer", userId] });
      client.invalidateQueries({
        queryKey: queryKeys.invoice(userId, String(data.id)),
      });
      navigate(`/invoice/${data.id}`);
    },
  });

  const set =
    (k, clean = (v) => v) =>
    (e) =>
      setF({ ...f, [k]: clean(e.target.value) });
  const setItem = (key, k, v) =>
    setItems(items.map((i) => (i.key === key ? { ...i, [k]: v } : i)));

  async function autofill() {
    const phone = f.phone.trim();
    if (!phone) return;
    try {
      const found = await client.fetchQuery({
        queryKey: queryKeys.customer(userId, phone),
        queryFn: () => findCustomerByPhone(phone),
        staleTime: 300000,
      });
      if (found)
        setF((now) => (now.name ? now : { ...now, name: found.customer_name }));
    } catch {
      // التعبئة التلقائية اختيارية
    }
  }

  function submit(e) {
    e.preventDefault();
    if (!f.name.trim() || !f.phone.trim())
      return setInvalid("اسم العميل ورقمه مطلوبان");
    if (rows.some((r) => !r.description.trim() || !(r.q > 0) || r.p === null))
      return setInvalid("أكمل كل بند: وصف، كمية أكبر من صفر، وسعر صحيح");
    if (taxMilli === null || taxMilli > 100000)
      return setInvalid("نسبة الضريبة يجب أن تكون بين 0 و 100");
    setInvalid("");
    save.mutate({
      invoiceId: old?.id,
      invoiceDate: f.date,
      customerName: f.name,
      customerPhone: f.phone.trim(),
      taxPercent: taxMilli / 1000,
      items: rows.map((r) => ({
        description: r.description,
        quantity: milliToInput(r.q),
        unit_price_fils: r.p,
      })),
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <h1 className="text-2xl font-bold">
        {old ? `تعديل الفاتورة ${old.invoice_number_text}` : "فاتورة جديدة"}
      </h1>

      <Section title="بيانات العميل">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="رقم العميل (الهاتف)"
            value={f.phone}
            onChange={set("phone", toEnglishDigits)}
            onBlur={autofill}
            type="tel"
            placeholder="مثال: 50000000"
            maxLength={30}
            required
          />
          <Field
            label="اسم العميل"
            value={f.name}
            onChange={set("name")}
            placeholder="الاسم الكامل"
            maxLength={200}
            required
          />
          <Field
            label="التاريخ"
            type="date"
            value={f.date}
            onChange={set("date")}
            required
          />
        </div>
      </Section>

      <Section title="الاصناف">
        <div className="space-y-4">
          {rows.map((r) => (
            <div
              key={r.key}
              className="grid grid-cols-2 items-end gap-3 border-b border-slate-800 pb-4 sm:grid-cols-[3fr_1fr_1fr_1fr_auto]">
              <div className="col-span-2 sm:col-span-1">
                <Field
                  label="الوصف"
                  value={r.description}
                  placeholder="الخدمة أو القطعة"
                  onChange={(e) =>
                    setItem(r.key, "description", e.target.value)
                  }
                />
              </div>
              <Field
                label="الكمية"
                inputMode="decimal"
                value={r.quantity}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setItem(r.key, "quantity", toEnglishDigits(e.target.value))
                }
              />
              <Field
                label="السعر (د.ك)"
                inputMode="decimal"
                value={r.price}
                placeholder="0.000"
                onChange={(e) =>
                  setItem(r.key, "price", toEnglishDigits(e.target.value))
                }
              />
              <div>
                <span className="mb-1 block text-sm text-slate-400">
                  الإجمالي
                </span>
                <div className="flex h-11 items-center font-bold">
                  {formatFils(r.total ?? 0)}
                </div>
              </div>
              <button
                type="button"
                className="h-11 cursor-pointer rounded-xl px-4 text-red-400 hover:bg-red-500/10 disabled:opacity-30"
                disabled={items.length === 1}
                onClick={() => setItems(items.filter((i) => i.key !== r.key))}>
                حذف
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          aria-label="أضف بنداً"
          className="mt-4 mx-auto block cursor-pointer rounded-xl  px-10 py-3 text-amber-400 hover:border-amber-400 hover:bg-amber-100"
          onClick={() => setItems([...items, emptyItem()])}>
          <CircleFadingPlus />
        </button>
      </Section>

      <Section title="الملخص">
        <div className="mr-auto max-w-sm space-y-3">
          <Field
            label="الضريبة %"
            inputMode="decimal"
            value={f.tax}
            onChange={set("tax", toEnglishDigits)}
          />
          <p className="flex justify-between text-slate-400">
            <span>المجموع</span>
            <span>{formatFils(subtotal)}</span>
          </p>
          <p className="flex justify-between text-slate-400">
            <span>الضريبة</span>
            <span>{formatFils(taxFils)}</span>
          </p>
          <p className="flex justify-between border-t border-slate-700 pt-3 text-2xl font-bold text-amber-400">
            <span>الإجمالي</span>
            <span>{formatFils(subtotal + taxFils)}</span>
          </p>
        </div>
      </Section>

      <ErrorBox error={invalid || save.error} />
      <button className="btn h-12 w-full text-lg" disabled={save.isPending}>
        {save.isPending ? "جارٍ الحفظ…" : "حفظ الفاتورة"}
      </button>
    </form>
  );
}
