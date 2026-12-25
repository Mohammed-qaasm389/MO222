// ترويسة موحّدة للطباعة (شعار واسم المحل) تُستخدم في الفاتورة وسند الصرف والتقرير
export const EN_NAME = "Al-Jameel Company";
export const EN_ADDRESS = ["Shuwaikh Industrial, Block 1 ,Street 12"];

export default function ShopPrintHeader({ settings }) {
  const logoUrl = settings?.logo_url;
  const phone = settings?.shop_phone || "";
  return (
    <header className="grid grid-cols-3 items-start gap-3 font-bold">
      <div className="space-y-6">
        <h1 className="text-lg">{settings?.shop_name || "شركة الجميل"}</h1>
        <p>هاتف المحل : {phone || "—"}</p>
      </div>
      <div className="flex justify-center">
        {logoUrl && (
          <img
            src={logoUrl}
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
        <p>Phone: {phone}</p>
      </div>
    </header>
  );
}
