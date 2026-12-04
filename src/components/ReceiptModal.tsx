import { useState } from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import { Invoice, StoreSettings } from '../types';
import { ProductImage } from './ProductImage';
import { exportInvoiceToPdf } from '../lib/invoicePdf';

interface ReceiptModalProps {
  invoice: Invoice | null;
  settings: StoreSettings;
  onClose: () => void;
}

export function ReceiptModal({ invoice, settings, onClose }: ReceiptModalProps) {
  const [exporting, setExporting] = useState(false);

  if (!invoice) return null;

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportInvoiceToPdf(invoice, settings);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between no-print">
          <h3 className="font-bold text-slate-900 text-sm">معاينة وطباعة الفاتورة</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 transition cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div id="printable-receipt" className="p-6 overflow-y-auto space-y-4 text-sm bg-white">
          <div className="text-center border-b border-dashed border-slate-300 pb-4">
            <h2 className="text-2xl font-extrabold text-slate-900">{settings.storeName}</h2>
            <p className="text-xs text-slate-500 mt-1">فاتورة مبيعات معتمدة</p>
          </div>

          <div className="text-xs space-y-1.5 text-slate-600 border-b border-dashed border-slate-300 pb-3">
            <div className="flex justify-between">
              <span>رقم الفاتورة</span>
              <span className="font-mono font-bold text-slate-900">{invoice.invoiceNumber}</span>
            </div>
            <div className="flex justify-between">
              <span>التاريخ</span>
              <span className="font-mono tabular-nums">{invoice.saleDate}</span>
            </div>
            <div className="flex justify-between">
              <span>العميل</span>
              <span className="font-semibold text-slate-900">{invoice.customerName}</span>
            </div>
            {invoice.branchName && (
              <div className="flex justify-between">
                <span>الفرع</span>
                <span className="font-semibold text-slate-900">{invoice.branchName}</span>
              </div>
            )}
            {invoice.posTerminalName && (
              <div className="flex justify-between">
                <span>نقطة البيع</span>
                <span className="font-semibold text-slate-900">{invoice.posTerminalName}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>طريقة الدفع</span>
              <span>{invoice.paymentMethod}</span>
            </div>
          </div>

          <div className="divide-y divide-slate-100 border-b border-dashed border-slate-300 pb-3">
            {invoice.items.map((item, idx) => (
              <div key={`${item.id}-${idx}`} className="py-2 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg overflow-hidden border border-slate-200 shrink-0 no-print">
                    <ProductImage src={item.imageUrl} alt={item.name} />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 text-xs truncate">{item.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.size} · {item.color} · {item.qty} × {item.price.toFixed(2)} {settings.currency}
                    </p>
                  </div>
                </div>
                <span className="font-mono tabular-nums font-bold text-slate-900 text-xs shrink-0">
                  {(item.price * item.qty).toFixed(2)} {settings.currency}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-xs pt-1">
            <div className="flex justify-between text-slate-600">
              <span>المجموع الفرعي</span>
              <span className="font-mono tabular-nums">
                {invoice.subtotal.toFixed(2)} {settings.currency}
              </span>
            </div>
            {(invoice.couponDiscount || 0) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>كوبون خصم ({invoice.couponCode})</span>
                <span className="font-mono tabular-nums">
                  -{(invoice.couponDiscount || 0).toFixed(2)} {settings.currency}
                </span>
              </div>
            )}
            {(invoice.loyaltyDiscount || 0) > 0 && (
              <div className="flex justify-between text-amber-700">
                <span>استبدال نقاط الولاء ({invoice.loyaltyPointsUsed} نقطة)</span>
                <span className="font-mono tabular-nums">
                  -{(invoice.loyaltyDiscount || 0).toFixed(2)} {settings.currency}
                </span>
              </div>
            )}
            {invoice.discount > 0 && (
              <div className="flex justify-between text-rose-600">
                <span>
                  إجمالي الخصم
                  {invoice.discountType === 'percent' && (invoice.discountValue || 0) > 0
                    ? ` (شامل ${invoice.discountValue}%)`
                    : ''}
                </span>
                <span className="font-mono tabular-nums">
                  -{invoice.discount.toFixed(2)} {settings.currency}
                </span>
              </div>
            )}
            <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
              <span>الإجمالي المدفوع</span>
              <span className="font-mono tabular-nums text-rose-700">
                {invoice.total.toFixed(2)} {settings.currency}
              </span>
            </div>
            {(invoice.returnedAmount || 0) > 0 && (
              <>
                <div className="flex justify-between text-rose-700 font-bold">
                  <span>إجمالي المرتجعات</span>
                  <span className="font-mono tabular-nums">
                    -{(invoice.returnedAmount || 0).toFixed(2)} {settings.currency}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-emerald-700 pt-1.5 border-t border-dashed border-slate-200">
                  <span>الصافي بعد الإرجاع</span>
                  <span className="font-mono tabular-nums">
                    {Math.max(0, invoice.total - (invoice.returnedAmount || 0)).toFixed(2)}{' '}
                    {settings.currency}
                  </span>
                </div>
              </>
            )}
            {(invoice.loyaltyPointsEarned || 0) > 0 && (
              <div className="flex justify-between text-[11px] font-bold text-amber-700 pt-1">
                <span>نقاط الولاء المكتسبة</span>
                <span className="font-mono tabular-nums">+{invoice.loyaltyPointsEarned} نقطة</span>
              </div>
            )}
          </div>

          {invoice.returns && invoice.returns.length > 0 && (
            <div className="pt-3 border-t border-dashed border-slate-300 space-y-1.5 text-[11px]">
              <p className="font-extrabold text-slate-800">سجل المرتجعات على الفاتورة:</p>
              {invoice.returns.map((ret) => (
                <div key={ret.id} className="text-slate-600 flex justify-between gap-2">
                  <span>
                    {ret.returnNumber} · {ret.items.map((it) => `${it.name} ×${it.returnedQty}`).join('، ')}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-rose-700 shrink-0">
                    -{ret.refundAmount.toFixed(2)} {settings.currency}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="text-center pt-4 border-t border-dashed border-slate-300 text-[11px] text-slate-500 space-y-1">
            <p className="font-bold text-slate-800">شكراً لتسوقكم من {settings.storeName}</p>
            <p>{settings.receiptFooter}</p>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex gap-2.5 no-print">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            className="flex-1 py-2.5 px-3 bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            {exporting ? 'جارٍ التصدير...' : 'تصدير PDF'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            طباعة
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs transition whitespace-nowrap cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
