import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";

import { CATEGORIES, getExpense, saveExpense } from "../services/expenseService";
import { queryKeys } from "../lib/queryKeys";
import { milliToInput, parseDecimalMilli, todayInputValue } from "../lib/money";
import { ErrorBox, Field, Loading } from "../ui";

const toEnglishDigits = (value) =>
  String(value ?? "")
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/٫/g, ".");
const onlyDecimal = (v) => {
  const clean = toEnglishDigits(v)
    .replace(/[^\d.]/g, "")
    .replace(/(\..*)\./g, "$1");
  const [whole, fraction] = clean.split(".");
  return fraction === undefined ? clean : `${whole}.${fraction.slice(0, 3)}`;
};

export default function ExpenseForm({ userId }) {
  const { id } = useParams();
  const existing = useQuery({
    queryKey: queryKeys.expense(userId, id),
    queryFn: () => getExpense(id),
    enabled: !!id,
    staleTime: 300000,
  });

  if (id && existing.error)
    return <ErrorBox error={existing.error} retry={existing.refetch} />;
  if (id && existing.isPending) return <Loading />;
  if (id && !existing.data) return <ErrorBox error="سند المصروف غير موجود" />;
  return (
    <Editor
      key={id ?? "new"}
      userId={userId}
      old={existing.data}
    />
  );
}

function Editor({ userId, old }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [f, setF] = useState(() => ({
    date: old?.expense_date ?? todayInputValue(),
    category: old?.category ?? CATEGORIES[0],
    description: old?.description ?? "",
    amount: old ? milliToInput(old.amount_fils) : "",
  }));

  const amountFils = parseDecimalMilli(f.amount);
  const save = useMutation({
    mutationFn: saveExpense,
    onSuccess: (data, sent) => {
      toast.success(sent.expenseId ? "تم تعديل سند الصرف" : "تم إضافة سند الصرف");
      client.invalidateQueries({ queryKey: ["expenses", userId] });
      client.invalidateQueries({ queryKey: ["profit-report", userId] });
      client.invalidateQueries({
        queryKey: queryKeys.expense(userId, String(data?.id ?? sent.expenseId)),
      });
      navigate("/expenses");
    },
  });

  const set = (k) => (e) => setF((now) => ({ ...now, [k]: e.target.value }));

  function submit(e) {
    e.preventDefault();
    const errors = [];
    if (!f.date) errors.push("التاريخ مطلوب");
    if (!CATEGORIES.includes(f.category)) errors.push("اختر التصنيف");
    if (!f.description.trim()) errors.push("البيان مطلوب");
    if (f.description.trim().length > 500) errors.push("البيان طويل جداً");
    if (amountFils === null || amountFils <= 0 || amountFils > 1000000000000)
      errors.push("المبلغ يجب أن يكون أكبر من صفر بـ 3 خانات عشرية");
    if (errors.length) return toast.warning(errors[0], { className: "toast-field" });
    save.mutate({
      userId,
      expenseId: old?.id ?? null,
      expenseDate: f.date,
      category: f.category,
      description: f.description.trim(),
      amountFils,
    });
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {old ? "تعديل سند الصرف" : "سند صرف جديد"}
        </h1>
        <Link className="btn-2" to="/expenses">
          رجوع
        </Link>
      </div>

      <div className="card space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="التاريخ" type="date" value={f.date} onChange={set("date")} required />
          <label className="block">
            <span className="mb-1 block text-sm text-slate-400">التصنيف</span>
            <select className="input" value={f.category} onChange={set("category")}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Field
          label="البيان"
          value={f.description}
          onChange={set("description")}
          placeholder="مثال: إيجار المحل لشهر ديسمبر"
          maxLength={500}
          required
        />
        <Field
          label="المبلغ (د.ك)"
          inputMode="decimal"
          value={f.amount}
          onChange={(e) => setF((now) => ({ ...now, amount: onlyDecimal(e.target.value) }))}
          placeholder="0.000"
          required
        />
        <ErrorBox error={save.error} />
        <button className="btn h-12 w-full text-lg" disabled={save.isPending}>
          {save.isPending ? "جارٍ الحفظ…" : "حفظ سند الصرف"}
        </button>
      </div>
    </form>
  );
}
