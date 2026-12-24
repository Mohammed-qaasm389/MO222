import { useState } from "react";
import { toast } from "react-toastify";
import { formatDate, formatFils } from "../lib/money";

export const isMobile =
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

// رقم كويتي من 8 خانات نضيف له مفتاح الدولة
function whatsappNumber(phone) {
  const digits = String(phone).replace(/\D/g, "").replace(/^00/, "");
  return digits.length === 8 ? `965${digits}` : digits;
}

// يحوّل الفاتورة إلى PDF بمقاس A4، حتى لو الشاشة صغيرة
async function makePdf(element, fileName) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);
  await document.fonts.ready;
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    windowWidth: 800,
    onclone: (_doc, copy) => {
      copy.style.width = "760px";
    },
  });

  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const margin = 8;
  const width = 210 - margin * 2;
  const pageHeight = 297 - margin * 2;
  // نقطّع الصورة صفحات إذا الفاتورة طويلة
  const slice = Math.floor((canvas.width * pageHeight) / width);

  for (let y = 0; y < canvas.height; y += slice) {
    const page = document.createElement("canvas");
    page.width = canvas.width;
    page.height = Math.min(slice, canvas.height - y);
    page.getContext("2d").drawImage(canvas, 0, -y);
    if (y > 0) pdf.addPage();
    pdf.addImage(
      page.toDataURL("image/jpeg", 0.92),
      "JPEG",
      margin,
      margin,
      width,
      (page.height * width) / page.width,
    );
  }

  return new File([pdf.output("blob")], fileName, { type: "application/pdf" });
}

export default function ShareButtons({ targetRef, invoice, shopName }) {
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);

  if (!isMobile) return null;

  const fileName = `invoice-${invoice.invoice_number_text}.pdf`;
  const message = [
    shopName,
    `فاتورة رقم: ${invoice.invoice_number_text}`,
    `العميل: ${invoice.customer_name}`,
    `التاريخ: ${formatDate(invoice.invoice_date)}`,
    ...invoice.items.map(
      (r) =>
        `• ${r.description} × ${Number(r.quantity)} = ${formatFils(r.line_total_fils)}`,
    ),
    `الإجمالي: ${formatFils(invoice.total_fils)}`,
  ].join("\n");

  function download(pdf) {
    const url = URL.createObjectURL(pdf);
    const a = document.createElement("a");
    a.href = url;
    a.download = pdf.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function sharePdf() {
    setBusy(true);
    try {
      const pdf =
        file?.name === fileName
          ? file
          : await makePdf(targetRef.current, fileName);
      setFile(pdf);
      if (!navigator.canShare?.({ files: [pdf] })) return download(pdf);
      await navigator.share({ files: [pdf], title: fileName });
    } catch (error) {
      if (error.name === "AbortError") return;
      // بعض الأجهزة تطلب ضغطة ثانية بعد تجهيز الملف
      if (error.name === "NotAllowedError")
        toast.info("الملف جاهز، اضغط مشاركة مرة ثانية");
      else toast.error("ما قدرنا نجهز الملف");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn" disabled={busy} onClick={sharePdf}>
        {busy ? "جارٍ التجهيز…" : "مشاركة PDF"}
      </button>
      <a
        className="rounded-lg bg-[#25d366] px-4 py-2 font-bold text-white"
        href={`https://wa.me/${whatsappNumber(invoice.customer_phone)}?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noreferrer">
        واتساب للعميل
      </a>
    </>
  );
}
