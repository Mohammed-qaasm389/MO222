import { useEffect, useRef } from "react";
import ShareButtons, { isMobile } from "../components/ShareButtons";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { getInvoice } from "../services/invoiceService";
import { getSettings } from "../services/settingsService";
import { queryKeys } from "../lib/queryKeys";
import { formatDate, formatFils } from "../lib/money";
import { ErrorBox, Loading } from "../ui";

// عدّل الاسم والعنوان الإنجليزي هنا
const EN_NAME = "Al-Jameel Company";
const EN_ADDRESS = ["Shuwaikh Industrial, Block 1 ,Street 12"];

const amount = (fils) => formatFils(fils).replace(" د.ك", "");

const ONES = [
  "",
  "واحد",
  "اثنان",
  "ثلاثة",
  "أربعة",
  "خمسة",
  "ستة",
  "سبعة",
  "ثمانية",
  "تسعة",
  "عشرة",
  "أحد عشر",
  "اثنا عشر",
  "ثلاثة عشر",
  "أربعة عشر",
  "خمسة عشر",
  "ستة عشر",
  "سبعة عشر",
  "ثمانية عشر",
  "تسعة عشر",
];
const TENS = [
  "",
  "",
  "عشرون",
  "ثلاثون",
  "أربعون",
  "خمسون",
  "ستون",
  "سبعون",
  "ثمانون",
  "تسعون",
];
const HUNDREDS = [
  "",
  "مئة",
  "مئتان",
  "ثلاثمئة",
  "أربعمئة",
  "خمسمئة",
  "ستمئة",
  "سبعمئة",
  "ثمانمئة",
  "تسعمئة",
];

function words(n) {
  const parts = [];
  const group = (value, one, two, few) => {
    if (!value) return;
    if (value === 1) parts.push(one);
    else if (value === 2) parts.push(two);
    else
      parts.push(
        `${words(value)} ${value % 100 >= 3 && value % 100 <= 10 ? few : one}`,
      );
  };
  group(Math.floor(n / 1000000), "مليون", "مليونان", "ملايين");
  group(Math.floor(n / 1000) % 1000, "ألف", "ألفان", "آلاف");
  const rest = n % 1000;
  if (rest >= 100) parts.push(HUNDREDS[Math.floor(rest / 100)]);
  const t = rest % 100;
  if (t && t < 20) parts.push(ONES[t]);
  if (t >= 20)
    parts.push(
      [ONES[t % 10], TENS[Math.floor(t / 10)]].filter(Boolean).join(" و "),
    );
  return parts.join(" و ");
}

function inWords(fils) {
  const dinar = Math.floor(fils / 1000);
  const rest = fils % 1000;
  const text = [
    dinar && `${words(dinar)} دينار كويتي`,
    rest && `${words(rest)} فلس`,
  ]
    .filter(Boolean)
    .join(" و ");
  return text || "صفر دينار كويتي";
}

export default function InvoiceView({ userId }) {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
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

  return (
    <>
      <div className="no-print mb-3 flex flex-wrap gap-2">
        {!isMobile && (
          <button className="btn" onClick={() => window.print()}>
            طباعة
          </button>
        )}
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
        <header className="grid grid-cols-3 items-start gap-3 font-bold">
          <div className="space-y-6">
            <h1 className="text-lg">{s.shop_name}</h1>
            <p>هاتف المحل : {s.shop_phone}</p>
          </div>
          <div className="flex justify-center">
            {s.logo_url && (
              <img
                src={s.logo_url}
                alt="شعار المحل"
                className="h-24 object-contain"
              />
            )}
          </div>
          <div dir="ltr" className="text-left">
            <p className="mb-4 text-lg">{EN_NAME}</p>
            {EN_ADDRESS.map((line) => (
              <p key={line}>{line}</p>
            ))}
            <p>Phone: {s.shop_phone}</p>
          </div>
        </header>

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
