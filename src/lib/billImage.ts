import type { Bill, ShopProfile } from '../types';
import { formatDateTime, formatMoney, paymentMethodLabel, paymentStatusLabel } from './format';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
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

export async function renderBillToPngBlob(bill: Bill, shop: ShopProfile): Promise<Blob> {
  const width = 920;
  const padX = 56;
  const contentW = width - padX * 2;
  const dpr = 2;

  // Measure pass using scratch canvas
  const scratch = document.createElement('canvas');
  scratch.width = 100;
  scratch.height = 100;
  const mctx = scratch.getContext('2d');
  if (!mctx) throw new Error('Canvas not available.');

  mctx.font = '600 22px "DM Sans", system-ui, sans-serif';
  const itemRowHeights = bill.items.map((item) => {
    const lines = wrapText(mctx, item.name, 420);
    return Math.max(58, lines.length * 28 + 30);
  });
  const totalItemsHeight = itemRowHeights.reduce((s, h) => s + h, 0);

  let totalsHeight = 148;
  if (bill.discountAmount > 0) totalsHeight += 36;
  if (bill.taxAmount > 0 || bill.taxRate > 0) totalsHeight += 36;
  if (bill.dueAmount > 0) totalsHeight += 42;

  const extraFooterHeight =
    (bill.dueAmount > 0 && shop.upiId ? 44 : 0) +
    (bill.notes ? 40 : 0) +
    (shop.receiptFooter ? 48 : 0);

  const height = 220 + 136 + 52 + totalItemsHeight + 48 + totalsHeight + extraFooterHeight + 68;

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.scale(dpr, dpr);

  // Outer soft background
  ctx.fillStyle = '#F3F5F4';
  ctx.fillRect(0, 0, width, height);

  // White receipt paper card
  const cardX = 24;
  const cardY = 24;
  const cardW = width - 48;
  const cardH = height - 48;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fill();
  ctx.strokeStyle = '#DCE2E0';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Dark forest-emerald top header banner
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, 186, 24);
  ctx.clip();
  ctx.fillStyle = '#0F1D19';
  ctx.fillRect(cardX, cardY, cardW, 186);
  ctx.fillStyle = '#0F1D19';
  ctx.fillRect(cardX, cardY + 150, cardW, 40);
  ctx.restore();

  // Shop identity on left
  ctx.fillStyle = '#6EE7B7';
  ctx.font = '600 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText('TAX INVOICE', padX, 74);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(shop.name.slice(0, 28), padX, 118);

  const subParts = [shop.address, shop.phone && `Tel: ${shop.phone}`, shop.taxId && `Tax ID: ${shop.taxId}`]
    .filter(Boolean)
    .join('  ·  ');
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '400 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText(subParts.slice(0, 62), padX, 152);
  if (shop.tagline) {
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.font = '400 15px "DM Sans", system-ui, sans-serif';
    ctx.fillText(shop.tagline.slice(0, 64), padX, 178);
  }

  // Invoice number & payment status on right
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = '500 15px "DM Sans", system-ui, sans-serif';
  ctx.fillText('INVOICE NO.', width - padX, 74);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(bill.invoiceNumber, width - padX, 112);

  const statusText = paymentStatusLabel(bill.paymentStatus).toUpperCase();
  const statusColor =
    bill.paymentStatus === 'paid'
      ? '#6EE7B7'
      : bill.paymentStatus === 'partial'
        ? '#FCD34D'
        : '#FCA5A5';
  ctx.fillStyle = statusColor;
  ctx.font = '700 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText(statusText, width - padX, 152);
  ctx.textAlign = 'left';

  // Customer & Date metadata row
  let y = 248;
  ctx.fillStyle = '#6B7A75';
  ctx.font = '500 15px "DM Sans", system-ui, sans-serif';
  ctx.fillText('BILLED TO', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText('DATE & METHOD', width - padX, y);
  ctx.textAlign = 'left';

  y += 30;
  ctx.fillStyle = '#0F1D19';
  ctx.font = '700 23px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(bill.customerName.slice(0, 34), padX, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F1D19';
  ctx.font = '600 18px "DM Sans", system-ui, sans-serif';
  ctx.fillText(formatDateTime(bill.createdAt), width - padX, y);
  ctx.textAlign = 'left';

  y += 26;
  ctx.fillStyle = '#52625D';
  ctx.font = '500 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(bill.customerPhone || 'Walk-in Customer', padX, y);

  ctx.textAlign = 'right';
  ctx.font = '500 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`Paid via ${paymentMethodLabel(bill.paymentMethod)}`, width - padX, y);
  ctx.textAlign = 'left';

  // Items table header
  y += 48;
  ctx.fillStyle = '#F3F6F5';
  drawRoundedRect(ctx, padX - 12, y - 28, contentW + 24, 42, 10);
  ctx.fill();

  ctx.fillStyle = '#52625D';
  ctx.font = '600 15px "DM Sans", system-ui, sans-serif';
  ctx.fillText('ITEM', padX, y);
  ctx.textAlign = 'right';
  ctx.fillText('QTY', width - padX - 245, y);
  ctx.fillText('RATE', width - padX - 130, y);
  ctx.fillText('AMOUNT', width - padX, y);
  ctx.textAlign = 'left';

  y += 32;

  // Items rows
  bill.items.forEach((item, idx) => {
    const rowH = itemRowHeights[idx];
    ctx.font = '600 20px "DM Sans", system-ui, sans-serif';
    const lines = wrapText(ctx, item.name, 420);

    ctx.fillStyle = '#0F1D19';
    lines.forEach((line, lineIdx) => {
      ctx.fillText(line, padX, y + 18 + lineIdx * 28);
    });

    ctx.textAlign = 'right';
    ctx.fillStyle = '#33443F';
    ctx.font = '500 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`${item.qty} ${item.unit}`, width - padX - 245, y + 18);
    ctx.fillText(formatMoney(item.price, shop.currency), width - padX - 130, y + 18);

    ctx.fillStyle = '#0F1D19';
    ctx.font = '600 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(formatMoney(item.lineTotal, shop.currency), width - padX, y + 18);
    ctx.textAlign = 'left';

    y += rowH;
    if (idx < bill.items.length - 1) {
      ctx.strokeStyle = '#EBF0EE';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, y - 6);
      ctx.lineTo(width - padX, y - 6);
      ctx.stroke();
    }
  });

  // Divider above totals
  y += 14;
  ctx.strokeStyle = '#CFD8D5';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  y += 38;
  const drawSummaryLine = (label: string, val: string, color = '#52625D', bold = false) => {
    ctx.fillStyle = color;
    ctx.font = `${bold ? '700' : '500'} ${bold ? 24 : 18}px "DM Sans", system-ui, sans-serif`;
    ctx.fillText(label, padX + 260, y);
    ctx.textAlign = 'right';
    ctx.font = `${bold ? '700' : '600'} ${bold ? 26 : 18}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText(val, width - padX, y);
    ctx.textAlign = 'left';
    y += bold ? 46 : 36;
  };

  drawSummaryLine(`Subtotal (${bill.itemCount} items)`, formatMoney(bill.subtotal, shop.currency));
  if (bill.discountAmount > 0) {
    const label =
      bill.discountType === 'percent' ? `Discount (${bill.discountValue}%)` : 'Discount';
    drawSummaryLine(label, `-${formatMoney(bill.discountAmount, shop.currency)}`, '#15803D');
  }
  if (bill.taxAmount > 0 || bill.taxRate > 0) {
    drawSummaryLine(`Tax (${bill.taxRate}%)`, formatMoney(bill.taxAmount, shop.currency));
  }

  // Highlighted Grand Total row
  ctx.fillStyle = '#ECFDF5';
  drawRoundedRect(ctx, padX + 240, y - 28, width - padX - (padX + 240) + 12, 54, 12);
  ctx.fill();
  ctx.fillStyle = '#0F1D19';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Grand Total', padX + 260, y + 6);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0E5A46';
  ctx.font = '700 26px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(formatMoney(bill.total, shop.currency), width - padX, y + 8);
  ctx.textAlign = 'left';
  y += 58;

  drawSummaryLine('Amount Paid', formatMoney(bill.paidAmount, shop.currency), '#15803D');
  if (bill.dueAmount > 0) {
    drawSummaryLine('Balance Due', formatMoney(bill.dueAmount, shop.currency), '#B91C1C', true);
  }

  // Extra UPI / Notes / Footer
  y += 10;
  ctx.strokeStyle = '#E6ECEA';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();
  y += 32;

  if (bill.dueAmount > 0 && shop.upiId) {
    ctx.fillStyle = '#0F1D19';
    ctx.font = '600 17px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`Pay balance via UPI: ${shop.upiId}`, padX, y);
    y += 34;
  }

  if (bill.notes) {
    ctx.fillStyle = '#52625D';
    ctx.font = '400 16px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`Note: ${bill.notes.slice(0, 72)}`, padX, y);
    y += 34;
  }

  if (shop.receiptFooter) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6B7A75';
    ctx.font = '500 16px "DM Sans", system-ui, sans-serif';
    ctx.fillText(shop.receiptFooter.slice(0, 80), width / 2, y + 6);
    ctx.textAlign = 'left';
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not generate bill PNG image.'));
      },
      'image/png',
      1,
    );
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
