import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";

import {
  findCustomerByPhone,
  getInvoice,
  listInvoices,
  saveInvoice,
  suggestItems,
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
  cost: "",
});

// يحوّل الأرقام العربية إلى إنجليزية حتى تُحسب صح
const toEnglishDigits = (value) =>
  value.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/٫/g, ".");

// تمنع كتابة أي شي غير المطلوب في الحقل (3 خانات عشرية كحد أقصى)
const onlyPhone = (v) => toEnglishDigits(v).replace(/(?!^\+)\D/g, "");
const onlyDecimal = (v) => {
  const clean = toEnglishDigits(v)
    .replace(/[^\d.]/g, "")
    .replace(/(\..*)\./g, "$1");
  const [whole, fraction] = clean.split(".");
  return fraction === undefined ? clean : `${whole}.${fraction.slice(0, 3)}`;
};
const onlyLetters = (v) => v.replace(/[^\p{L}\p{M}\s]/gu, "");
const hasLetter = (v) => /\p{L}/u.test(v);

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
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <h2 className="mb-4 rounded-xl bg-[#466bb0] px-4 py-3 text-lg font-bold text-white">
        {title}
      </h2>
      {children}
    </section>
  );
}

// حقل مع قائمة اقتراحات تحته (حالة تحميل / خطأ / فراغ / نتائج)
function Suggest({
  options,
  onPick,
  loading = false,
  error = null,
  emptyMessage = "",
  ...p
}) {
  const [open, setOpen] = useState(false);
  const showList =
    open && (loading || error || options.length > 0 || emptyMessage);
  return (
    <div className="relative">
      <Field
        {...p}
        autoComplete="off"
        onFocus={(e) => {
          setOpen(true);
          p.onFocus?.(e);
        }}
        onBlur={(e) => {
          setOpen(false);
          p.onBlur?.(e);
        }}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        onInput={() => setOpen(true)}
      />
      {showList && (
        <ul className="absolute inset-x-0 z-20 mt-1 max-h-60 overflow-auto rounded-xl border border-slate-200 bg-white shadow-lg">
          {loading && (
            <li className="px-3 py-2.5 text-sm text-slate-500">
              جارٍ البحث…
            </li>
          )}
          {!loading && error && (
            <li className="px-3 py-2.5 text-sm text-red-600">
              تعذر جلب الاقتراحات
            </li>
          )}
          {!loading && !error && options.length === 0 && emptyMessage && (
            <li className="px-3 py-2.5 text-sm text-slate-500">
              {emptyMessage}
            </li>
          )}
          {!loading &&
            !error &&
            options.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer justify-between gap-3 px-3 py-2.5 text-start text-slate-800 hover:bg-[#466bb0]/10"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onPick(o);
                    setOpen(false);
                  }}>
                  <span>{o.label}</span>
                  <span className="text-slate-500">{o.hint}</span>
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

// يبحث عن العملاء من الفواتير السابقة
function useCustomers(userId, text) {
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const { data } = useQuery({
    queryKey: ["invoices", userId, "suggest", term],
    queryFn: () => listInvoices({ page: 1, search: term }),
    enabled: term.length >= 2,
    staleTime: 300000,
  });
  const unique = new Map();
  data?.invoices.forEach((i) => {
    if (!unique.has(i.customer_phone))
      unique.set(i.customer_phone, {
        id: i.customer_phone,
        name: i.customer_name,
        phone: i.customer_phone,
      });
  });
  return [...unique.values()];
}

// أقتراح الأصناف المباعة سابقاً من القاعدة (بحث جزئي بدون تكرار)
function useItemSuggestions(userId, text) {
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);
  const query = useQuery({
    queryKey: queryKeys.itemSuggestions(userId, term),
    queryFn: () => suggestItems(term),
    enabled: term.length >= 1,
    staleTime: 300000,
    retry: false,
  });
  const options = (query.data ?? []).map((item) => {
    const price = milliToInput(item.unit_price_fils);
    const cost =
      item.unit_cost_fils == null ? "" : milliToInput(item.unit_cost_fils);
    const hint = [
      price ? `بيع ${price}` : "",
      cost ? `تكلفة ${cost}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      id: `${item.description}::${item.unit_price_fils}::${item.unit_cost_fils}`,
      description: item.description,
      price,
      cost,
      label: item.description,
      hint,
    };
  });
  return {
    options,
    loading: query.isFetching,
    error: query.error,
    showEmpty:
      term.length >= 1 && query.isSuccess && !query.isFetching && !options.length,
  };
}

function ItemRow({ row, userId, canRemove, onChange, onRemove }) {
  const suggestions = useItemSuggestions(userId, row.description);
  return (
    <div className="grid grid-cols-2 items-end gap-3 border-b border-slate-200 pb-4 sm:grid-cols-[3fr_1fr_1fr_1fr_1fr_auto]">
      <div className="col-span-2 sm:col-span-1">
        <Suggest
          label="🔍 الوصف"
          value={row.description}
          placeholder="الخدمة أو القطعة"
          onChange={(e) => onChange({ description: e.target.value })}
          options={suggestions.options}
          loading={suggestions.loading}
          error={suggestions.error}
          emptyMessage={suggestions.showEmpty ? "لا توجد أصناف سابقة مطابقة" : ""}
          onPick={(p) =>
            onChange({ description: p.description, price: p.price, cost: p.cost })
          }
        />
      </div>
      <Field
        label="الكمية"
        inputMode="decimal"
        value={row.quantity}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange({ quantity: onlyDecimal(e.target.value) })}
      />
      <Field
        label="السعر (د.ك)"
        inputMode="decimal"
        value={row.price}
        placeholder="0.000"
        onChange={(e) => onChange({ price: onlyDecimal(e.target.value) })}
      />
      <Field
        label="التكلفة (د.ك)"
        inputMode="decimal"
        value={row.cost}
        placeholder="اختياري"
        onChange={(e) => onChange({ cost: onlyDecimal(e.target.value) })}
      />
      <div>
        <span className="mb-1 block text-sm text-slate-400">الإجمالي</span>
        <div className="flex h-11 items-center font-bold">
          {formatFils(row.total ?? 0)}
        </div>
      </div>
      <button
        type="button"
        className="h-11 cursor-pointer rounded-xl px-4 text-red-500 hover:bg-red-500/10 disabled:opacity-30"
        disabled={!canRemove}
        onClick={onRemove}>
        حذف
      </button>
    </div>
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
        cost: i.unit_cost_fils == null ? "" : milliToInput(i.unit_cost_fils),
      })) ?? [emptyItem()],
  );
  const [typing, setTyping] = useState("");
  const customers = useCustomers(userId, typing);

  const rows = items.map((i) => {
    const q = parseDecimalMilli(i.quantity);
    const p = parseDecimalMilli(i.price);
    const c = parseDecimalMilli(i.cost);
    return { ...i, q, p, c, total: lineTotalFils(q, p) };
  });
  const subtotal = rows.reduce((s, r) => s + (r.total ?? 0), 0);
  const taxMilli = parseDecimalMilli(f.tax);
  const taxFils = taxAmountFils(subtotal, taxMilli) ?? 0;

  const save = useMutation({
    mutationFn: saveInvoice,
    onSuccess: (data, sent) => {
      toast.success(sent.invoiceId ? "تم تعديل الفاتورة" : "تم إضافة الفاتورة");
      if (data.costWarning)
        toast.warning(data.costWarning, { autoClose: 8000 });
      client.invalidateQueries({ queryKey: ["invoices", userId] });
      client.invalidateQueries({ queryKey: ["customer", userId] });
      client.invalidateQueries({ queryKey: ["item-suggestions", userId] });
      client.invalidateQueries({ queryKey: ["profit-report", userId] });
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
  const setItem = (key, patch) =>
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const customerOptions = (field) =>
    customers
      .filter((c) =>
        String(c[field]).toLowerCase().includes(f[field].trim().toLowerCase()),
      )
      .map((c) => ({ ...c, label: c.name, hint: c.phone }));
  const pickCustomer = (c) =>
    setF((now) => ({ ...now, name: c.name, phone: c.phone }));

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
        setF((now) =>
          now.name || now.phone.trim() !== phone
            ? now
            : { ...now, name: found.customer_name },
        );
    } catch {
      // التعبئة التلقائية اختيارية
    }
  }

  // يرجّع الحقول الناقصة أو الغلط
  function validate() {
    const errors = [];
    const add = (field, message) => errors.push({ field, message });

    if (!/\d/.test(f.phone)) add("رقم العميل", "رقم العميل مطلوب");
    if (!hasLetter(f.name)) add("اسم العميل", "اسم العميل مطلوب");
    if (!f.date) add("التاريخ", "التاريخ مطلوب");

    rows.forEach((r, index) => {
      const n = rows.length > 1 ? ` (صنف ${index + 1})` : "";
      if (!hasLetter(r.description)) add(`الوصف${n}`, `اكتب الوصف${n}`);
      if (!(r.q > 0)) add(`الكمية${n}`, `الكمية لازم أكبر من صفر${n}`);
      if (!r.price.trim() || r.p === null) add(`السعر${n}`, `اكتب السعر${n}`);
      if (r.cost.trim() && (r.c === null || r.c > 1000000000000))
        add(`التكلفة${n}`, `التكلفة اختيارية بـ 3 خانات عشرية${n}`);
    });

    if (!f.tax.trim() || taxMilli === null || taxMilli > 100000)
      add("الضريبة", "الضريبة لازم بين 0 و 100");

    return errors;
  }

  // تنبيه واحد فقط، ويتحدّث إذا كان ظاهر
  function warn(errors) {
    const message =
      errors.length === 1
        ? errors[0].message
        : `أكمل الحقول: ${errors.map((e) => e.field).join("، ")}`;
    const options = { className: "toast-field" };
    if (toast.isActive("form"))
      toast.update("form", { ...options, render: message });
    else toast.warning(message, { ...options, toastId: "form" });
  }

  function submit(e) {
    e.preventDefault();
    const errors = validate();
    if (errors.length) return warn(errors);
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
        unit_cost_fils: r.cost.trim() ? r.c : null,
      })),
    });
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      <h1 className="text-2xl font-bold">
        {old ? `تعديل الفاتورة ${old.invoice_number_text}` : "فاتورة جديدة"}
      </h1>

      <Section title="بيانات العميل">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Suggest
            label=" 📞 رقم العميل (الهاتف)"
            value={f.phone}
            onChange={(e) => {
              set("phone", onlyPhone)(e);
              setTyping(onlyPhone(e.target.value));
            }}
            onBlur={autofill}
            options={customerOptions("phone")}
            onPick={pickCustomer}
            type="tel"
            placeholder="الرقم ، مثال: 96512345678"
            maxLength={30}
            required
          />
          <Suggest
            label="👤 اسم العميل"
            value={f.name}
            onChange={(e) => {
              set("name", onlyLetters)(e);
              setTyping(onlyLetters(e.target.value));
            }}
            options={customerOptions("name")}
            onPick={pickCustomer}
            placeholder="الاسم ، مثال: أحمد محمد"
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

      <Section title="الأصناف">
        <div className="space-y-4">
          {rows.map((r) => (
            <ItemRow
              key={r.key}
              row={r}
              userId={userId}
              canRemove={items.length > 1}
              onChange={(patch) => setItem(r.key, patch)}
              onRemove={() =>
                setItems((all) => all.filter((i) => i.key !== r.key))
              }
            />
          ))}
        </div>
        <button
          type="button"
          aria-label="أضف صنف"
          className="mx-auto mt-4 block cursor-pointer px-10 py-3 text-[#466bb0] hover:bg-[#466bb0]/10 hover:rounded-xl"
          onClick={() => setItems([...items, emptyItem()])}>
          <CircleFadingPlus aria-hidden="true" />
        </button>
      </Section>

      <Section title="الملخص">
        <div className="ms-auto max-w-sm space-y-3">
          <Field
            label="الضريبة %"
            inputMode="decimal"
            value={f.tax}
            onChange={set("tax", onlyDecimal)}
          />
          <p className="flex justify-between text-slate-500">
            <span>المجموع</span>
            <span>{formatFils(subtotal)}</span>
          </p>
          <p className="flex justify-between text-slate-500">
            <span>الضريبة</span>
            <span>{formatFils(taxFils)}</span>
          </p>
          <p className="flex justify-between border-t border-slate-200 pt-3 text-2xl font-bold text-[#466bb0]">
            <span>الإجمالي</span>
            <span>{formatFils(subtotal + taxFils)}</span>
          </p>
        </div>
      </Section>

      <ErrorBox error={save.error} />
      <button className="btn h-12 w-full text-lg" disabled={save.isPending}>
        {save.isPending ? "جارٍ الحفظ…" : "حفظ الفاتورة"}
      </button>
    </form>
  );
}
