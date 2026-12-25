import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { getExpense } from "../services/expenseService";
import { getSettings } from "../services/settingsService";
import { queryKeys } from "../lib/queryKeys";
import { formatDate, formatFils, formatInvoiceNumber } from "../lib/money";
import { inWords } from "../lib/arabicWords";
import ShopPrintHeader from "../components/ShopPrintHeader";
import { isMobile } from "../components/ShareButtons";
import { ErrorBox, Loading } from "../ui";

export default function ExpensePrint({ userId }) {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const expense = useQuery({
    queryKey: queryKeys.expense(userId, id),
    queryFn: () => getExpense(id),
    staleTime: 300000,
  });
  const shop = useQuery({
    queryKey: queryKeys.settings(userId),
    queryFn: () => getSettings(userId),
    staleTime: 1800000,
  });

  const error = expense.error || shop.error;
  if (error)
    return (
      <ErrorBox
        error={error}
        retry={() => {
          expense.refetch();
          shop.refetch();
        }}
      />
    );
  if (expense.isPending || shop.isPending) return <Loading />;
  const e = expense.data;
  if (!e) return <ErrorBox error="سند المصروف غير موجود" />;

  const autoPrint = !isMobile && params.get("print") === "1";
  useEffect(() => {
    if (!autoPrint) return;
    const t = setTimeout(() => {
      window.print();
      setParams({}, { replace: true });
    }, 600);
    return () => clearTimeout(t);
  }, [autoPrint, setParams]);

  const box = "rounded-lg border border-black p-3";

  return (
    <>
      <div className="no-print mb-3 flex flex-wrap gap-2">
        {!isMobile && (
          <button className="btn" onClick={() => window.print()}>
            طباعة / حفظ PDF
          </button>
        )}
        <Link className="btn-2" to={`/expenses/edit/${e.id}`}>
          تعديل
        </Link>
        <Link className="btn-2" to="/expenses">
          رجوع
        </Link>
      </div>

      <article className="bg-white p-6 text-sm text-black print:p-0">
        <ShopPrintHeader settings={shop.data} />

        <div className={`${box} mt-6 flex justify-between text-base font-bold`}>
          <span>سند صرف</span>
          <span>رقم السند: {formatInvoiceNumber(e.expense_number)}</span>
        </div>

        <div className="my-4 grid grid-cols-2 gap-4 font-bold">
          <div className={box}>
            <p>التصنيف : {e.category}</p>
            <p>التاريخ : {formatDate(e.expense_date)}</p>
          </div>
          <div className={box}>
            <p>العملة : دينار كويتي</p>
            <p>البيان : {e.description}</p>
          </div>
        </div>

        <table className="w-full border-collapse text-center [&_td]:border [&_td]:border-black [&_td]:px-2 [&_td]:py-2 [&_th]:border [&_th]:border-black [&_th]:p-2">
          <thead className="bg-gray-100 [print-color-adjust:exact]">
            <tr>
              <th>البيان</th>
              <th>التصنيف</th>
              <th>المبلغ</th>
            </tr>
          </thead>
          <tbody>
            <tr className="break-inside-avoid">
              <td className="text-right">{e.description}</td>
              <td>{e.category}</td>
              <td>{formatFils(e.amount_fils)}</td>
            </tr>
          </tbody>
        </table>

        <table className="mr-auto mt-4 border-collapse font-bold [&_td]:border [&_td]:border-black [&_td]:px-3 [&_td]:py-1">
          <tbody>
            <tr>
              <td>المبلغ الإجمالي</td>
              <td>{formatFils(e.amount_fils)}</td>
            </tr>
          </tbody>
        </table>

        <p className="mt-3">كتابة : {inWords(e.amount_fils)}</p>

        <p className="mt-14 text-left font-bold">
          اسم وتوقيع المستلم : ..............................
        </p>
      </article>
    </>
  );
}
