import { useEffect, useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  deleteInvoice,
  listInvoices,
  PAGE_SIZE,
} from "../services/invoiceService";
import { queryKeys } from "../lib/queryKeys";
import { formatDate, formatFils } from "../lib/money";
import { ErrorBox, Loading } from "../ui";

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
      client.removeQueries({ queryKey: queryKeys.invoice(userId, String(id)) });
      client.invalidateQueries({ queryKey: ["customer", userId] });
      setPage(1);
      return client.invalidateQueries({ queryKey: ["invoices", userId] });
    },
  });
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE));
  return (
    <>
      <input
        className="input mb-4"
        placeholder="ابحث باسم العميل أو رقمه أو رقم الفاتورة"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <ErrorBox error={list.error} retry={list.refetch} />
      <ErrorBox error={remove.error} />
      {list.isPending && <Loading />}
      {list.data?.total === 0 && (
        <p className="card text-center">
          لا توجد فواتير.{" "}
          <Link className="text-amber-400 underline" to="/new">
            أنشئ فاتورة
          </Link>
        </p>
      )}
      <ul className="space-y-2">
        {list.data?.invoices.map((i) => (
          <li key={i.id} className="card flex flex-wrap items-center gap-3">
            <b className="text-amber-400">{i.invoice_number_text}</b>
            <div className="me-auto">
              <div>{i.customer_name}</div>
              <div className="text-sm text-slate-400">
                {i.customer_phone}، {formatDate(i.invoice_date)}
              </div>
            </div>
            <b>{formatFils(i.total_fils)}</b>
            <Link className="btn-2" to={`/invoice/${i.id}`}>
              عرض
            </Link>
            <Link className="btn-2" to={`/edit/${i.id}`}>
              تعديل
            </Link>
            <Link className="btn-2" to={`/invoice/${i.id}?print=1`}>
              طباعة
            </Link>
            <button
              className="btn-2 text-red-500"
              disabled={remove.isPending}
              onClick={() =>
                confirm(`حذف الفاتورة ${i.invoice_number_text}؟`) &&
                remove.mutate(i.id)
              }>
              حذف
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-center gap-3">
        <button
          className="btn-2"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}>
          السابق
        </button>
        <span>
          {page} من {pages}
        </span>
        <button
          className="btn-2"
          disabled={page >= pages}
          onClick={() => setPage(page + 1)}>
          التالي
        </button>
        <p></p>
      </div>
    </>
  );
}
