import { jsPDF } from 'jspdf';
import { DailySalesReport, Invoice, StoreSettings } from '../types';

function formatMoney(amount: number, currency: string): string {
  return `${Number(amount || 0).toFixed(2)} ${currency}`;
}

async function ensureArabicFontReady() {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function addCanvasPagesToPdf(canvas: HTMLCanvasElement, filename: string) {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();
  const marginMm = 10;
  const printableWidthMm = pageWidthMm - marginMm * 2;
  const printableHeightMm = pageHeightMm - marginMm * 2;

  const pxPerMm = canvas.width / printableWidthMm;
  const pageSliceHeightPx = Math.floor(printableHeightMm * pxPerMm);

  let renderedHeight = 0;
  let pageIndex = 0;

  while (renderedHeight < canvas.height) {
    const sliceHeight = Math.min(pageSliceHeightPx, canvas.height - renderedHeight);
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvas.width;
    pageCanvas.height = sliceHeight;
    const pageCtx = pageCanvas.getContext('2d');
    if (pageCtx) {
      pageCtx.fillStyle = '#ffffff';
      pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      pageCtx.drawImage(
        canvas,
        0,
        renderedHeight,
        canvas.width,
        sliceHeight,
        0,
        0,
        canvas.width,
        sliceHeight
      );
      const imgData = pageCanvas.toDataURL('image/png');
      const sliceHeightMm = sliceHeight / pxPerMm;
      if (pageIndex > 0) pdf.addPage();
      pdf.addImage(imgData, 'PNG', marginMm, marginMm, printableWidthMm, sliceHeightMm, undefined, 'FAST');
    }
    renderedHeight += sliceHeight;
    pageIndex += 1;
  }

  pdf.save(filename);
}

/**
 * Exports a single invoice to a crisp Arabic RTL PDF document via high-DPI Canvas + jsPDF.
 */
export async function exportInvoiceToPdf(invoice: Invoice, settings: StoreSettings): Promise<void> {
  await ensureArabicFontReady();

  const width = 1240;
  const rowHeight = 56;
  const hasReturns = (invoice.returnedAmount || 0) > 0;
  const extraDiscountLines =
    (invoice.discount > 0 ? 1 : 0) +
    (invoice.couponCode && (invoice.couponDiscount || 0) > 0 ? 1 : 0) +
    ((invoice.loyaltyPointsUsed || 0) > 0 ? 1 : 0) +
    ((invoice.loyaltyPointsEarned || 0) > 0 ? 1 : 0) +
    (hasReturns ? 2 : 0);

  const height = Math.max(1050, 560 + invoice.items.length * rowHeight + extraDiscountLines * 36);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';

  const pad = 64;

  // Header Banner
  drawRoundedRect(ctx, pad, 44, width - pad * 2, 132, 20);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px Cairo, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(settings.storeName || 'مودانا', width - pad - 32, 92);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 22px Cairo, sans-serif';
  ctx.fillText('فاتورة مبيعات رسمية', width - pad - 32, 138);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px Cairo, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(invoice.invoiceNumber, pad + 32, 94);

  ctx.fillStyle = '#fda4af';
  ctx.font = '700 20px Cairo, sans-serif';
  ctx.fillText(invoice.saleDate, pad + 32, 138);

  // Metadata Box
  let y = 204;
  drawRoundedRect(ctx, pad, y, width - pad * 2, 118, 16);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px Cairo, sans-serif';
  ctx.fillText('العميل:', width - pad - 28, y + 38);
  ctx.fillText('طريقة الدفع:', width - pad - 28, y + 82);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 22px Cairo, sans-serif';
  ctx.fillText(
    `${invoice.customerName}${invoice.customerPhone ? ` (${invoice.customerPhone})` : ''}`,
    width - pad - 140,
    y + 38
  );
  ctx.fillText(invoice.paymentMethod, width - pad - 140, y + 82);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px Cairo, sans-serif';
  ctx.fillText('الفرع / القناة:', pad + 420, y + 38);
  ctx.fillText('عدد الأصناف:', pad + 420, y + 82);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 22px Cairo, sans-serif';
  const branchChannelLabel = invoice.branchName
    ? `${invoice.branchName}${invoice.posTerminalName ? ` · ${invoice.posTerminalName}` : ''}`
    : invoice.source === 'online'
      ? 'طلب موقع وتوصيل'
      : 'نقطة البيع (المحل)';
  ctx.fillText(branchChannelLabel.slice(0, 32), pad + 24, y + 38);
  ctx.fillText(
    `${invoice.items.reduce((s, i) => s + i.qty, 0)} قطعة`,
    pad + 24,
    y + 82
  );

  // Table Header
  y = 352;
  drawRoundedRect(ctx, pad, y, width - pad * 2, 52, 12);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.font = '800 20px Cairo, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('المنتج والمواصفات', width - pad - 24, y + 26);
  ctx.textAlign = 'center';
  ctx.fillText('الكمية', pad + 410, y + 26);
  ctx.fillText('السعر', pad + 250, y + 26);
  ctx.textAlign = 'left';
  ctx.fillText('الإجمالي', pad + 24, y + 26);

  // Table Rows
  y += 60;
  invoice.items.forEach((item, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = '#fafafa';
      ctx.fillRect(pad, y, width - pad * 2, rowHeight);
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 21px Cairo, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(item.name.slice(0, 44), width - pad - 24, y + 20);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 17px Cairo, sans-serif';
    ctx.fillText(`${item.code} • ${item.size} • ${item.color}`, width - pad - 24, y + 43);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 20px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(item.qty), pad + 410, y + 28);
    ctx.fillText(formatMoney(item.price, settings.currency), pad + 250, y + 28);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#be123c';
    ctx.font = '800 21px Cairo, sans-serif';
    ctx.fillText(formatMoney(item.price * item.qty, settings.currency), pad + 24, y + 28);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, y + rowHeight);
    ctx.lineTo(width - pad, y + rowHeight);
    ctx.stroke();

    y += rowHeight;
  });

  // Totals Summary Card
  y += 28;
  const summaryLines: Array<{ label: string; value: string; color?: string }> = [
    { label: 'المجموع الفرعي:', value: formatMoney(invoice.subtotal, settings.currency) },
  ];
  if (invoice.discount > 0) {
    summaryLines.push({
      label: 'إجمالي الخصومات:',
      value: `-${formatMoney(invoice.discount, settings.currency)}`,
      color: '#be123c',
    });
  }
  if (invoice.couponCode && (invoice.couponDiscount || 0) > 0) {
    summaryLines.push({
      label: `خصم كوبون (${invoice.couponCode}):`,
      value: `-${formatMoney(invoice.couponDiscount || 0, settings.currency)}`,
      color: '#059669',
    });
  }
  if ((invoice.loyaltyPointsUsed || 0) > 0) {
    summaryLines.push({
      label: `استبدال ${invoice.loyaltyPointsUsed} نقطة ولاء:`,
      value: `-${formatMoney(invoice.loyaltyDiscount || 0, settings.currency)}`,
      color: '#b45309',
    });
  }
  if ((invoice.loyaltyPointsEarned || 0) > 0) {
    summaryLines.push({
      label: 'نقاط الولاء المكتسبة:',
      value: `+${invoice.loyaltyPointsEarned} نقطة`,
      color: '#047857',
    });
  }
  if ((invoice.returnedAmount || 0) > 0) {
    summaryLines.push({
      label: 'الإجمالي الأصلي:',
      value: formatMoney(invoice.total, settings.currency),
      color: '#334155',
    });
    summaryLines.push({
      label: 'إجمالي المرتجعات:',
      value: `-${formatMoney(invoice.returnedAmount || 0, settings.currency)}`,
      color: '#be123c',
    });
  }

  const boxHeight = summaryLines.length * 38 + 86;
  drawRoundedRect(ctx, pad, y, 520, boxHeight, 16);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.stroke();

  let sy = y + 32;
  for (const line of summaryLines) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '600 20px Cairo, sans-serif';
    ctx.fillText(line.label, pad + 492, sy);

    ctx.textAlign = 'left';
    ctx.fillStyle = line.color || '#0f172a';
    ctx.font = '700 21px Cairo, sans-serif';
    ctx.fillText(line.value, pad + 28, sy);
    sy += 38;
  }

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad + 24, sy - 10);
  ctx.lineTo(pad + 496, sy - 10);
  ctx.stroke();

  const netInvoiceTotal = Math.max(0, invoice.total - (invoice.returnedAmount || 0));
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 26px Cairo, sans-serif';
  ctx.fillText(
    (invoice.returnedAmount || 0) > 0 ? 'الصافي بعد الإرجاع:' : 'الإجمالي الصافي:',
    pad + 492,
    sy + 28
  );

  ctx.textAlign = 'left';
  ctx.fillStyle = '#e11d48';
  ctx.font = '900 30px Cairo, sans-serif';
  ctx.fillText(formatMoney(netInvoiceTotal, settings.currency), pad + 28, sy + 28);

  // Footer Policy
  const footerY = Math.max(y + boxHeight + 52, height - 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 19px Cairo, sans-serif';
  ctx.fillText(settings.receiptFooter || 'شكراً لتسوقكم من متجر مودانا!', width / 2, footerY);

  addCanvasPagesToPdf(canvas, `${invoice.invoiceNumber}.pdf`);
}

/**
 * Exports a filtered list of invoices into a consolidated Arabic RTL PDF report.
 */
export async function exportInvoicesReportToPdf(
  invoices: Invoice[],
  settings: StoreSettings
): Promise<void> {
  await ensureArabicFontReady();

  const width = 1240;
  const rowHeight = 52;
  const maxRows = Math.min(invoices.length, 60);
  const rowsToDraw = invoices.slice(0, maxRows);
  const height = Math.max(920, 420 + rowsToDraw.length * rowHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';

  const pad = 56;
  const totalRevenue = rowsToDraw.reduce((s, inv) => s + inv.total, 0);
  const totalDiscount = rowsToDraw.reduce((s, inv) => s + (inv.discount || 0), 0);
  const today = new Date().toISOString().split('T')[0];

  // Top Header
  drawRoundedRect(ctx, pad, 40, width - pad * 2, 120, 18);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px Cairo, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`تقرير سجل الفواتير — ${settings.storeName || 'مودانا'}`, width - pad - 28, 84);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 19px Cairo, sans-serif';
  ctx.fillText(
    `عدد الفواتير: ${rowsToDraw.length}  •  إجمالي المبيعات: ${formatMoney(totalRevenue, settings.currency)}  •  إجمالي الخصومات: ${formatMoney(totalDiscount, settings.currency)}`,
    width - pad - 28,
    126
  );

  ctx.fillStyle = '#fda4af';
  ctx.font = '700 19px Cairo, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`تاريخ التصدير: ${today}`, pad + 28, 100);

  // Table Header
  let y = 192;
  drawRoundedRect(ctx, pad, y, width - pad * 2, 48, 10);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.font = '800 18px Cairo, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('رقم الفاتورة', width - pad - 18, y + 24);
  ctx.fillText('التاريخ', width - pad - 190, y + 24);
  ctx.fillText('العميل', width - pad - 340, y + 24);
  ctx.fillText('الدفع', width - pad - 620, y + 24);
  ctx.textAlign = 'center';
  ctx.fillText('الخصم', pad + 230, y + 24);
  ctx.textAlign = 'left';
  ctx.fillText('الإجمالي', pad + 22, y + 24);

  y += 54;
  rowsToDraw.forEach((inv, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(pad, y, width - pad * 2, rowHeight);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 18px Cairo, sans-serif';
    ctx.fillText(inv.invoiceNumber, width - pad - 18, y + 26);

    ctx.fillStyle = '#475569';
    ctx.font = '600 17px Cairo, sans-serif';
    ctx.fillText(inv.saleDate, width - pad - 190, y + 26);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 18px Cairo, sans-serif';
    ctx.fillText(inv.customerName.slice(0, 24), width - pad - 340, y + 26);

    ctx.fillStyle = '#475569';
    ctx.font = '600 16px Cairo, sans-serif';
    ctx.fillText(inv.paymentMethod.slice(0, 22), width - pad - 620, y + 26);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#be123c';
    ctx.font = '700 18px Cairo, sans-serif';
    ctx.fillText(formatMoney(inv.discount || 0, settings.currency), pad + 230, y + 26);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#047857';
    ctx.font = '800 19px Cairo, sans-serif';
    ctx.fillText(formatMoney(inv.total, settings.currency), pad + 22, y + 26);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, y + rowHeight);
    ctx.lineTo(width - pad, y + rowHeight);
    ctx.stroke();

    y += rowHeight;
  });

  addCanvasPagesToPdf(canvas, `modana-invoices-report-${today}.pdf`);
}

/**
 * Exports a comprehensive daily sales report (total revenue, POS invoices count & revenue,
 * payment breakdown, and daily POS/store invoices) into an Arabic RTL PDF document.
 */
export async function exportDailySalesReportToPdf(
  report: DailySalesReport,
  settings: StoreSettings,
  sourceFilter: 'all' | 'pos' | 'online' = 'all'
): Promise<void> {
  await ensureArabicFontReady();

  const width = 1240;
  const rows =
    sourceFilter === 'pos'
      ? report.posInvoices
      : sourceFilter === 'online'
        ? report.allInvoices.filter((inv) => inv.source === 'online')
        : report.allInvoices;

  const maxRows = Math.min(rows.length, 60);
  const rowsToDraw = rows.slice(0, maxRows);
  const rowHeight = 52;
  const paymentRowsHeight = Math.max(1, report.paymentBreakdown.length) * 38 + 56;
  const height = Math.max(980, 520 + paymentRowsHeight + rowsToDraw.length * rowHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';

  const pad = 56;

  // Top Header Banner
  drawRoundedRect(ctx, pad, 40, width - pad * 2, 128, 18);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px Cairo, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`التقرير اليومي للمبيعات — ${settings.storeName || 'مودانا'}`, width - pad - 28, 86);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 19px Cairo, sans-serif';
  const scopeParts = [
    `تقرير مبيعات يوم ${report.date}`,
    report.branchName ? `الفرع: ${report.branchName}` : 'جميع الفروع',
    report.posTerminalName ? `نقطة البيع: ${report.posTerminalName}` : null,
  ].filter(Boolean);
  ctx.fillText(scopeParts.join('  •  '), width - pad - 28, 128);

  ctx.fillStyle = '#fda4af';
  ctx.font = '800 22px Cairo, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(report.date, pad + 28, 102);

  // 4 Summary KPI Boxes
  const cardGap = 18;
  const cardWidth = (width - pad * 2 - cardGap * 3) / 4;
  let y = 196;

  const kpiCards = [
    {
      title: 'إجمالي الإيرادات',
      value: formatMoney(report.totalRevenue, settings.currency),
      sub: `${report.totalInvoicesCount} فاتورة إجمالاً`,
      accent: '#be123c',
    },
    {
      title: 'فواتير نقطة البيع (POS)',
      value: `${report.posInvoicesCount} فاتورة`,
      sub: `إيرادات: ${formatMoney(report.posRevenue, settings.currency)}`,
      accent: '#0f172a',
    },
    {
      title: 'متوسط فاتورة POS',
      value: formatMoney(report.averagePosInvoiceValue, settings.currency),
      sub: `${report.posItemsSold} قطعة عبر الكاشير`,
      accent: '#047857',
    },
    {
      title: 'طلبات الموقع / الخصومات',
      value: `${report.onlineInvoicesCount} فاتورة`,
      sub: `خصومات اليوم: ${formatMoney(report.totalDiscounts, settings.currency)}`,
      accent: '#b45309',
    },
  ];

  kpiCards.forEach((card, idx) => {
    const x = width - pad - (idx + 1) * cardWidth - idx * cardGap;
    drawRoundedRect(ctx, x, y, cardWidth, 114, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748b';
    ctx.font = '700 16px Cairo, sans-serif';
    ctx.fillText(card.title, x + cardWidth - 18, y + 28);

    ctx.fillStyle = card.accent;
    ctx.font = '800 23px Cairo, sans-serif';
    ctx.fillText(card.value, x + cardWidth - 18, y + 62);

    ctx.fillStyle = '#475569';
    ctx.font = '600 14px Cairo, sans-serif';
    ctx.fillText(card.sub, x + cardWidth - 18, y + 92);
  });

  // Payment Method Breakdown Box
  y += 140;
  drawRoundedRect(ctx, pad, y, width - pad * 2, paymentRowsHeight, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 19px Cairo, sans-serif';
  ctx.fillText('توزيع الإيرادات حسب طريقة الدفع', width - pad - 24, y + 28);

  let py = y + 64;
  if (report.paymentBreakdown.length === 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 16px Cairo, sans-serif';
    ctx.fillText('لا توجد عمليات بيع مسجلة لهذا التاريخ.', width - pad - 24, py);
  } else {
    for (const row of report.paymentBreakdown) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.font = '700 17px Cairo, sans-serif';
      ctx.fillText(`${row.method} (${row.count} فاتورة)`, width - pad - 24, py);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#047857';
      ctx.font = '800 18px Cairo, sans-serif';
      ctx.fillText(formatMoney(row.revenue, settings.currency), pad + 24, py);
      py += 38;
    }
  }

  // Invoices Table Header
  y += paymentRowsHeight + 28;
  drawRoundedRect(ctx, pad, y, width - pad * 2, 48, 10);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.font = '800 17px Cairo, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('رقم الفاتورة', width - pad - 18, y + 24);
  ctx.fillText('القناة', width - pad - 180, y + 24);
  ctx.fillText('العميل', width - pad - 340, y + 24);
  ctx.fillText('الدفع', width - pad - 630, y + 24);
  ctx.textAlign = 'center';
  ctx.fillText('القطع', pad + 210, y + 24);
  ctx.textAlign = 'left';
  ctx.fillText('الإجمالي', pad + 22, y + 24);

  y += 54;
  if (rowsToDraw.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px Cairo, sans-serif';
    ctx.fillText('لا توجد فواتير في هذا اليوم وفق الفلتر المحدد.', width / 2, y + 32);
  } else {
    rowsToDraw.forEach((inv, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(pad, y, width - pad * 2, rowHeight);
      }
      const itemsCount = inv.items.reduce((s, it) => s + it.qty, 0);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 17px Cairo, sans-serif';
      ctx.fillText(inv.invoiceNumber, width - pad - 18, y + 26);

      ctx.fillStyle = inv.source === 'online' ? '#0284c7' : '#be123c';
      ctx.font = '700 16px Cairo, sans-serif';
      ctx.fillText(inv.source === 'online' ? 'المتجر' : 'نقطة البيع POS', width - pad - 180, y + 26);

      ctx.fillStyle = '#0f172a';
      ctx.font = '700 17px Cairo, sans-serif';
      ctx.fillText(inv.customerName.slice(0, 24), width - pad - 340, y + 26);

      ctx.fillStyle = '#475569';
      ctx.font = '600 15px Cairo, sans-serif';
      ctx.fillText(inv.paymentMethod.slice(0, 22), width - pad - 630, y + 26);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#334155';
      ctx.font = '700 17px Cairo, sans-serif';
      ctx.fillText(String(itemsCount), pad + 210, y + 26);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#047857';
      ctx.font = '800 18px Cairo, sans-serif';
      ctx.fillText(formatMoney(inv.total, settings.currency), pad + 22, y + 26);

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, y + rowHeight);
      ctx.lineTo(width - pad, y + rowHeight);
      ctx.stroke();

      y += rowHeight;
    });
  }

  addCanvasPagesToPdf(canvas, `modana-daily-sales-report-${report.date}.pdf`);
}
