import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "react-toastify";

import { getProfitReport } from "../services/reportService";
import { exportProfitReportExcel } from "../lib/exportExcel";
import { getSettings } from "../services/settingsService";
import { queryKeys } from "../lib/queryKeys";
import {
  formatDate,
  formatFils,
  formatInvoiceNumber,
  monthBounds,
} from "../lib/money";
import ShopPrintHeader from "../components/ShopPrintHeader";
import { ErrorBox, Field, Loading } from "../ui";

const num = (value) => Number(value).toLocaleString("en-US");

export default function ProfitReport({ userId }) {
  const [range, setRange] = useState(() => monthBounds());
  const valid = Boolean(range.from && range.to && range.from <= range.to);
  const invalidRange = range.from && range.to && range.from > range.to;

  const shop = useQuery({
    queryKey: queryKeys.settings(userId),
    queryFn: () => getSettings(userId),
    staleTime: 1800000,
  });
  const report = useQuery({
    queryKey: queryKeys.profitReport(userId, range.from, range.to),
    queryFn: () => getProfitReport(range),
    enabled: valid,
    staleTime: 0,
    refetchOnMount: "always",
    placeholderData: keepPreviousData,
  });

  const setDate = (key) => (e) =>
    setRange((now) => ({ ...now, [key]: e.target.value }));
  const resetMonth = () => setRange(monthBounds());

  const exportExcel = useMutation({
    mutationFn: () => exportProfitReportExcel(range, report.data),
    onSuccess: () => toast.success("تم تصدير ملف Excel"),
    onError: (err) => toast.error(err.message || "تعذر تصدير ملف Excel"),
  });

  const data = report.data;
  const t = data?.totals;
  const headers = "bg-[#466bb0] text-white";

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">تقرير الأرباح</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-2" onClick={resetMonth}>
            الشهر الحالي
          </button>
          <button
            type="button"
            className="btn-2"
            disabled={!report.isSuccess || exportExcel.isPending}
            onClick={() => exportExcel.mutate()}>
            {exportExcel.isPending ? "جارٍ التصدير…" : "تصدير Excel"}
          </button>
          <button
            type="button"
            className="btn"
            disabled={!report.isSuccess}
            onClick={() => window.print()}>
            طباعة / حفظ PDF
          </button>
        </div>
      </div>

      <div className="card no-print grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field
          label="من تاريخ"
          type="date"
          value={range.from}
          onChange={setDate("from")}
        />
        <Field
          label="إلى تاريخ"
          type="date"
          value={range.to}
          onChange={setDate("to")}
        />
        <div className="flex items-end">
          <p className="text-sm text-slate-500">
            الفترة: {formatDate(range.from)} — {formatDate(range.to)}
          </p>
        </div>
      </div>

      <ErrorBox
        error={
          invalidRange
            ? "من تاريخ يجب أن يكون قبل إلى تاريخ"
            : report.error || shop.error
        }
        retry={() => {
          report.refetch();
          shop.refetch();
        }}
      />

      {report.isPending && <Loading />}

      {report.isSuccess && data && (
        <div id="report-print" className="space-y-5">
          <div className="hidden bg-white p-6 text-black print:block print:p-0">
            <ShopPrintHeader settings={shop.data} />
            <h2 className="mt-5 text-center text-xl font-bold">
              تقرير الأرباح من {formatDate(range.from)} إلى {formatDate(range.to)}
            </h2>
          </div>

          {t.undefinedCount > 0 && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-bold text-amber-900">
              تنبيه: {t.undefinedCount}{" "}
              {t.undefinedCount === 1 ? "فاتورة فيها" : "فواتير فيها"} صنف بلا
              تكلفة بمبلغ {formatFils(t.undefinedSalesFils)} تظهر «غير محددة» ولم
              تدخل في مجموع التكلفة والربح.
            </div>
          )}

          <section className="card space-y-3">
            <h2 className="text-xl font-bold">الملخص</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Summary label="المبيعات" value={formatFils(t.salesFils)} />
              <Summary label="التكلفة" value={formatFils(t.costFils)} />
              <Summary label="إجمالي الربح" value={formatFils(t.profitFils)} />
              <Summary label="المصروفات" value={formatFils(t.expensesFils)} />
              <Summary
                label="صافي الربح"
                value={formatFils(t.netFils)}
                danger={t.netFils < 0}
              />
            </div>
            {t.undefinedCount > 0 && (
              <p className="text-xs text-slate-500">
                المبيعات شاملة الفواتير غير محددة التكلفة، بينما التكلفة والربح
                محسوبان على {data.invoices.length - t.undefinedCount} فاتورة محددة
                التكلفة بمبيعات {formatFils(t.definedSalesFils)}.
              </p>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="text-xl font-bold">الفواتير ({num(data.invoices.length)})</h2>
            {data.invoices.length === 0 ? (
              <p className="rounded-xl border border-slate-200 p-6 text-center">
                لا توجد فواتير في هذه الفترة.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className={headers}>
                    <tr>
                      <th>#</th>
                      <th>التاريخ</th>
                      <th>العميل</th>
                      <th>البيع بلا ضريبة</th>
                      <th>التكلفة</th>
                      <th>الربح</th>
                      <th>نسبة الربح من التكلفة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.invoices.map((inv) => (
                      <tr key={inv.id} className="break-inside-avoid">
                        <td className="font-bold text-[#466bb0]">
                          {formatInvoiceNumber(inv.invoice_number)}
                        </td>
                        <td>{formatDate(inv.invoice_date)}</td>
                        <td className="text-right font-bold">{inv.customer_name}</td>
                        <td>{formatFils(inv.salesFils)}</td>
                        {inv.defined ? (
                          <>
                            <td>{formatFils(inv.costFils)}</td>
                            <td className={inv.profitFils < 0 ? "font-bold text-red-600" : "font-bold"}>
                              {formatFils(inv.profitFils)}
                            </td>
                            <td>
                              {inv.marginPercent === null
                                ? "—"
                                : `${inv.marginPercent.toFixed(1)}%`}
                            </td>
                          </>
                        ) : (
                          <td colSpan={3} className="text-center font-bold text-amber-700">
                            غير محددة
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="text-xl font-bold">المصروفات ({num(data.expenses.length)})</h2>
            {data.expenses.length === 0 ? (
              <p className="rounded-xl border border-slate-200 p-6 text-center">
                لا توجد مصروفات في هذه الفترة.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-sm">
                  <thead className={headers}>
                    <tr>
                      <th>#</th>
                      <th>التاريخ</th>
                      <th>التصنيف</th>
                      <th>البيان</th>
                      <th>المبلغ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.expenses.map((e) => (
                      <tr key={e.id} className="break-inside-avoid">
                        <td className="font-bold text-[#466bb0]">
                          {formatInvoiceNumber(e.expense_number)}
                        </td>
                        <td>{formatDate(e.expense_date)}</td>
                        <td>{e.category}</td>
                        <td className="text-right">{e.description}</td>
                        <td>{formatFils(e.amountFils)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Summary({ label, value, danger = false }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${danger ? "text-red-600" : ""}`}>
        {value}
      </p>
    </div>
  );
}
