import { useEffect, useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";

import { exportInvoicesExcel } from "../lib/exportExcel";
import {
  deleteInvoice,
  listInvoices,
  PAGE_SIZE,
} from "../services/invoiceService";
import { queryKeys } from "../lib/queryKeys";
import { formatDate, formatFils } from "../lib/money";
import { ErrorBox, Loading } from "../ui";

// أزرار متساوية على الجوال، وبحجمها الطبيعي على الكمبيوتر
const action = "btn-2 px-1! text-center text-sm md:px-4! md:text-base";

export default function Invoices({ userId }) {
  const client = useQueryClient();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(text);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [text]);
  const list = useQuery({
    queryKey: queryKeys.invoices(userId, page, search),
    queryFn: () => listInvoices({ page, search }),
    staleTime: 300000,
    placeholderData: keepPreviousData,
  });
  const remove = useMutation({
    mutationFn: deleteInvoice,
    onSuccess: (_d, id) => {
      toast.success("تم حذف الفاتورة");
      client.removeQueries({ queryKey: queryKeys.invoice(userId, String(id)) });
      client.invalidateQueries({ queryKey: ["customer", userId] });
      client.invalidateQueries({ queryKey: ["item-suggestions", userId] });
      client.invalidateQueries({ queryKey: ["profit-report", userId] });
      setPage(1);
      return client.invalidateQueries({ queryKey: ["invoices", userId] });
    },
  });
  const exportExcel = useMutation({
    mutationFn: () => exportInvoicesExcel({ search }),
    onSuccess: () => toast.success("تم تصدير ملف Excel"),
    onError: (err) => toast.error(err.message || "تعذر تصدير ملف Excel"),
  });
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">الفواتير</h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-2"
            disabled={exportExcel.isPending}
            onClick={() => exportExcel.mutate()}>
            {exportExcel.isPending ? "جارٍ التصدير…" : "تصدير Excel"}
          </button>
          <Link className="btn shrink-0" to="/new">
            + فاتورة جديدة
          </Link>
        </div>
      </div>
      <input
        type="search"
        className="input"
        aria-label="بحث في الفواتير"
        placeholder="🔍 اسم، رقم، أو رقم فاتورة"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <ErrorBox error={list.error} retry={list.refetch} />
      <ErrorBox error={remove.error} />
      {list.isPending && <Loading />}
      {list.data?.total === 0 && (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
          {search ? "ما في نتائج لهذا البحث." : "لا توجد فواتير."}
        </p>
      )}
      <ul className="space-y-3">
        {list.data?.invoices.map((i) => (
          <li
            key={i.id}
            className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[110px_1fr_140px_auto]">
            <b className="justify-self-start rounded-full bg-[#466bb0]/10 px-3 py-1 text-sm text-[#466bb0]">
              {i.invoice_number_text}
            </b>
            <b className="text-lg md:order-3">{formatFils(i.total_fils)}</b>
            <div className="col-span-2 min-w-0 md:order-2 md:col-span-1">
              <div className="truncate font-bold">{i.customer_name}</div>
              <div className="flex flex-wrap justify-between gap-x-3 text-sm text-slate-500 md:justify-start">
                <span dir="ltr">{i.customer_phone}</span>
                <span>{formatDate(i.invoice_date)}</span>
              </div>
            </div>
            <div className="col-span-2 grid grid-cols-4 gap-2 border-t border-slate-200 pt-3 md:order-4 md:col-span-1 md:flex md:border-0 md:pt-0">
              <Link className={action} to={`/invoice/${i.id}`}>
                عرض
              </Link>
              <Link className={action} to={`/edit/${i.id}`}>
                تعديل
              </Link>
              <Link
                className={`${action} hidden md:block`}
                to={`/invoice/${i.id}?print=1`}>
                طباعة
              </Link>
              <Link className={`${action} md:hidden`} to={`/invoice/${i.id}`}>
                مشاركة
              </Link>
              <button
                type="button"
                className={`${action} text-red-500!`}
                disabled={remove.isPending}
                onClick={() =>
                  confirm(`حذف الفاتورة ${i.invoice_number_text}؟`) &&
                  remove.mutate(i.id)
                }>
                حذف
              </button>
            </div>
          </li>
        ))}
      </ul>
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
    </div>
  );
}
