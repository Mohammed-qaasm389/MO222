import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";

import { exportExpensesExcel } from "../lib/exportExcel";

import {
  CATEGORIES,
  deleteExpense,
  listExpenses,
  PAGE_SIZE,
} from "../services/expenseService";
import { queryKeys } from "../lib/queryKeys";
import { formatDate, formatFils, formatInvoiceNumber } from "../lib/money";
import { ErrorBox, Loading } from "../ui";

const action = "btn-2 px-1! text-center text-sm md:px-4! md:text-base";

export default function Expenses({ userId }) {
  const client = useQueryClient();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(text);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [text]);

  const list = useQuery({
    queryKey: queryKeys.expenses(userId, page, search, from, to, category),
    queryFn: () => listExpenses({ page, search, from, to, category }),
    staleTime: 300000,
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: deleteExpense,
    onSuccess: (_d, id) => {
      toast.success("تم حذف سند المصروف");
      client.removeQueries({ queryKey: queryKeys.expense(userId, String(id)) });
      client.invalidateQueries({ queryKey: ["profit-report", userId] });
      return client.invalidateQueries({ queryKey: ["expenses", userId] });
    },
  });

  const exportExcel = useMutation({
    mutationFn: () => exportExpensesExcel({ search, from, to, category }),
    onSuccess: () => toast.success("تم تصدير ملف Excel"),
    onError: (err) => toast.error(err.message || "تعذر تصدير ملف Excel"),
  });

  const clearFilters = () => {
    setText("");
    setSearch("");
    setFrom("");
    setTo("");
    setCategory("");
    setPage(1);
  };
  const hasFilters = Boolean(search || from || to || category);
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">المصروفات (سند صرف)</h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-2"
            disabled={exportExcel.isPending}
            onClick={() => exportExcel.mutate()}>
            {exportExcel.isPending ? "جارٍ التصدير…" : "تصدير Excel"}
          </button>
          <Link className="btn shrink-0" to="/expenses/new">
            + سند جديد
          </Link>
        </div>
      </div>

      <div className="card grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <input
          type="search"
          className="input"
          aria-label="بحث في المصروفات"
          placeholder="🔍 بيان، تصنيف، أو رقم"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <label className="block">
          <span className="mb-1 block text-sm text-slate-400">من تاريخ</span>
          <input
            type="date"
            className="input"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-slate-400">إلى تاريخ</span>
          <input
            type="date"
            className="input"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm text-slate-400">التصنيف</span>
          <select
            className="input"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}>
            <option value="">كل التصنيفات</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn-2 self-end"
          disabled={!hasFilters}
          onClick={clearFilters}>
          مسح الفلاتر
        </button>
      </div>

      <ErrorBox error={list.error} retry={list.refetch} />
      <ErrorBox error={remove.error} />
      {list.isPending && <Loading />}
      {list.data?.total === 0 && (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
          {hasFilters ? "ما في نتائج لهذه الفلاتر." : "لا توجد مصروفات."}
        </p>
      )}

      <ul className="space-y-3">
        {list.data?.expenses.map((e) => (
          <li
            key={e.id}
            className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[110px_1fr_140px_auto]">
            <b className="justify-self-start rounded-full bg-[#466bb0]/10 px-3 py-1 text-sm text-[#466bb0]">
              {formatInvoiceNumber(e.expense_number)}
            </b>
            <b className="text-lg md:order-3">{formatFils(e.amount_fils)}</b>
            <div className="col-span-2 min-w-0 md:order-2 md:col-span-1">
              <div className="truncate font-bold">{e.description}</div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                  {e.category}
                </span>
                <span>{formatDate(e.expense_date)}</span>
              </div>
            </div>
            <div className="col-span-2 grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 md:order-4 md:col-span-1 md:flex md:border-0 md:pt-0">
              <Link className={action} to={`/expenses/print/${e.id}`}>
                طباعة
              </Link>
              <Link className={action} to={`/expenses/edit/${e.id}`}>
                تعديل
              </Link>
              <button
                type="button"
                className={`${action} text-red-500!`}
                disabled={remove.isPending}
                onClick={() =>
                  confirm(`حذف سند المصروف ${formatInvoiceNumber(e.expense_number)}؟`) &&
                  remove.mutate(e.id)
                }>
                حذف
              </button>
            </div>
          </li>
        ))}
      </ul>

      {list.data?.total > 0 && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            className="btn-2"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}>
            السابق
          </button>
          <span>
            {page} من {pages}
          </span>
          <button
            type="button"
            className="btn-2"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}>
            التالي
          </button>
        </div>
      )}
    </div>
  );
}
