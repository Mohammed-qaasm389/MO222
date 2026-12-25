import { useEffect, useRef, useState } from "react";
import ShareButtons, { isMobile } from "../components/ShareButtons";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { exportInvoiceExcel } from "../lib/exportExcel";
import { getInvoice } from "../services/invoiceService";
import { getSettings } from "../services/settingsService";
import { queryKeys } from "../lib/queryKeys";
import { formatDate, formatFils } from "../lib/money";
import { inWords } from "../lib/arabicWords";
import ShopPrintHeader from "../components/ShopPrintHeader";
import { ErrorBox, Loading } from "../ui";

const amount = (fils) => formatFils(fils).replace(" د.ك", "");

export default function InvoiceView({ userId }) {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const [exporting, setExporting] = useState(false);
  const articleRef = useRef(null);
  const invoice = useQuery({
    queryKey: queryKeys.invoice(userId, id),
    queryFn: () => getInvoice(id),
    staleTime: 300000,
  });
  const shop = useQuery({
    queryKey: queryKeys.settings(userId),
    queryFn: () => getSettings(userId),
    staleTime: 1800000,
  });
  const i = invoice.data;
  const s = shop.data;
  const autoPrint = !isMobile && params.get("print") === "1" && !!i && !!s;

  useEffect(() => {
    if (!autoPrint) return;
    const t = setTimeout(() => {
      window.print();
      setParams({}, { replace: true });
    }, 800);
    return () => clearTimeout(t);
  }, [autoPrint, setParams]);

  const error = invoice.error || shop.error;
  if (error)
    return (
      <ErrorBox
        error={error}
        retry={() => {
          invoice.refetch();
          shop.refetch();
        }}
      />
    );
  if (invoice.isPending || shop.isPending) return <Loading />;
  if (!i) return <ErrorBox error="الفاتورة غير موجودة" />;

  const totalQuantity = i.items.reduce(
    (sum, r) => sum + Math.round(Number(r.quantity) * 1000),
    0,
  );
  const box = "rounded-lg border border-black p-3";

  async function downloadExcel() {
    setExporting(true);
    try {
      exportInvoiceExcel(i);
      toast.success("تم تصدير ملف Excel");
    } catch (err) {
      toast.error(err.message || "تعذر تصدير ملف Excel");
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <div className="no-print mb-3 flex flex-wrap gap-2">
        {!isMobile && (
          <button className="btn" onClick={() => window.print()}>
            طباعة / حفظ PDF
          </button>
        )}
        <button
          type="button"
          className="btn-2"
          disabled={exporting}
          onClick={downloadExcel}>
          {exporting ? "جارٍ التصدير…" : "تصدير Excel"}
        </button>
        <ShareButtons
          targetRef={articleRef}
          invoice={i}
          shopName={s.shop_name}
        />
        <Link className="btn-2" to={`/edit/${i.id}`}>
          تعديل
        </Link>
      </div>

      <article
        ref={articleRef}
        className="bg-white p-6 text-sm text-black print:p-0">
        <ShopPrintHeader settings={s} />

        <div className={`${box} mt-6 flex justify-between text-base font-bold`}>
          <span>فاتورة مبيعات</span>
          <span>رقم الفاتورة: {i.invoice_number_text}</span>
        </div>

        <div className="my-4 grid grid-cols-[3fr_2fr] gap-4 font-bold">
          <div className={box}>
            <p>الاسم : {i.customer_name}</p>
            <p>موبايل : {i.customer_phone}</p>
          </div>
          <div className={box}>
            <p>العملة : دينار كويتي</p>
            <p>التاريخ : {formatDate(i.invoice_date)}</p>
          </div>
        </div>

        <table className="w-full border-collapse text-center [&_td]:border [&_td]:border-black [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-black [&_th]:p-2">
          <thead className="bg-gray-100 [print-color-adjust:exact]">
            <tr>
              <th>#</th>
              <th className="w-1/2">الاسم</th>
              <th>الكمية</th>
              <th>السعر</th>
              <th>المجموع</th>
            </tr>
          </thead>
          <tbody>
            {i.items.map((r, index) => (
              <tr key={r.id} className="break-inside-avoid">
                <td>{index + 1}</td>
                <td className="text-right">{r.description}</td>
                <td>{Number(r.quantity).toFixed(3)}</td>
                <td>{amount(r.unit_price_fils)}</td>
                <td>{amount(r.line_total_fils)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="mr-auto border-collapse font-bold [&_td]:border [&_td]:border-black [&_td]:px-3 [&_td]:py-1">
          <tbody>
            <tr>
              <td>المجموع</td>
              <td>{amount(i.subtotal_fils)}</td>
            </tr>
            {i.tax_fils > 0 && (
              <tr>
                <td>الضريبة ({Number(i.tax_percent)}%)</td>
                <td>{amount(i.tax_fils)}</td>
              </tr>
            )}
            <tr>
              <td>المجموع الكلي</td>
              <td>{amount(i.total_fils)}</td>
            </tr>
          </tbody>
        </table>

        <p className="mt-3">كتابة : {inWords(i.total_fils)}</p>

        <div className={`${box} mt-6 w-1/2 font-bold`}>
          مجموع الكميات : {(totalQuantity / 1000).toFixed(3)}
        </div>

        <p className="mt-10 text-left font-bold">
          اسم وتوقيع المستلم : ..............................
        </p>
      </article>
    </>
  );
}
