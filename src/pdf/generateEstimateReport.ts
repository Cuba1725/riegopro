import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDisplayDate } from '../constants/checklist';
import { calculateEstimate, parsePriceToMinor } from '../services/estimateCalculations';
import { resolveEstimateLaborItems } from '../services/estimateCompatibility';
import { formatArsMinor } from '../services/currencyFormatting';
import { ESTIMATE_STATUS_LABELS, resolveEstimateStatus } from '../services/estimateStatus';
import type { EstimateItem, ServiceRecord } from '../types/domain';
import type { GeneratedPdf } from './generateServiceReport';
import {
  PDF_COLORS,
  PDF_LAYOUT,
  PDF_TABLE_HEAD,
  drawContinuationHeader,
  drawMainHeader,
  drawPdfFooter,
  drawSectionHeading,
  ensurePdfSpace,
  getLastTableY,
  registerPdfFonts,
} from './pdfTheme';

const BRAND_ORANGE = PDF_COLORS.orange;
const BRAND_DARK = PDF_COLORS.dark;
const BRAND_GRAY = PDF_COLORS.surface;
const BORDER_GRAY = PDF_COLORS.border;
const TEXT_MUTED = PDF_COLORS.muted;
const ORANGE_DARK = PDF_COLORS.orangeDark;
const ORANGE_INK = PDF_COLORS.orangeInk;
const ORANGE_SOFT = PDF_COLORS.orangeSoft;
const ROW_ALT = PDF_COLORS.rowAlt;

const PAGE_W = PDF_LAYOUT.PAGE_W;
const MARGIN_X = PDF_LAYOUT.MARGIN_X;
const CONTENT_W = PDF_LAYOUT.CONTENT_W;
const HEADER_CONTINUATION_Y = PDF_LAYOUT.HEADER_CONTINUATION_Y;
const FOOTER_SAFE_Y = PDF_LAYOUT.FOOTER_SAFE_Y;

function drawParagraph(doc: jsPDF, y: number, title: string, body: string): number {
  const trimmed = body.trim();
  if (!trimmed) return y;
  let cursorY = ensurePdfSpace(doc, y, 18);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND_DARK);
  doc.text(title.toUpperCase(), MARGIN_X, cursorY + 3);
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9);
  const lines = doc.splitTextToSize(trimmed, CONTENT_W) as string[];
  const lineHeight = 4.5;
  let lineIndex = 0;
  while (lineIndex < lines.length) {
    const remainingHeight = FOOTER_SAFE_Y - cursorY - 6;
    const maxLines = Math.max(1, Math.floor(remainingHeight / lineHeight));
    const pageLines = lines.slice(lineIndex, lineIndex + maxLines);
    doc.text(pageLines, MARGIN_X, cursorY + 8);
    lineIndex += pageLines.length;
    cursorY += 8 + pageLines.length * lineHeight;
    if (lineIndex < lines.length) {
      doc.addPage();
      cursorY = HEADER_CONTINUATION_Y;
    }
  }
  return cursorY + 2;
}

function unitPriceFor(item: EstimateItem): number {
  if (item.unitPriceInput !== undefined) {
    const parsed = parsePriceToMinor(item.unitPriceInput);
    if (parsed.ok) return parsed.value;
  }
  return item.unitPriceMinor;
}

export function buildEstimatePdfFileName(service: ServiceRecord): string {
  const clientPart = (service.clientName || 'Cliente')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `RiegoPro_Presupuesto_${service.code}_${clientPart}_${service.date}.pdf`;
}

export async function generateEstimateReport(service: ServiceRecord): Promise<GeneratedPdf> {
  const estimate = service.estimate ?? { currency: 'ARS' as const, items: [] };
  const calculation = calculateEstimate(estimate);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  registerPdfFonts(doc);

  const estimateStatus = resolveEstimateStatus(service);
  drawMainHeader(doc, {
    code: service.code,
    dateLabel: `Fecha: ${formatDisplayDate(service.date)}`,
    badgeLabel: ESTIMATE_STATUS_LABELS[estimateStatus].toUpperCase(),
    badgeTone:
      estimateStatus === 'aprobado'
        ? 'green'
        : estimateStatus === 'rechazado'
          ? 'red'
          : estimateStatus === 'enviado'
            ? 'orange'
            : 'neutral',
  });

  // Título
  let y = 45;
  doc.setTextColor(...BRAND_DARK);
  doc.setFont('Oswald', 'bold');
  doc.setFontSize(16);
  doc.text('PRESUPUESTO DE TRABAJO', MARGIN_X, y);
  doc.setFillColor(...BRAND_ORANGE);
  doc.rect(MARGIN_X, y + 2.2, 42, 1.2, 'F');
  y += 8;

  // Datos del cliente
  const infoRows: Array<[string, string]> = [
    ['Cliente', service.clientName || 'No especificado'],
    ['Teléfono', service.phone || '—'],
    ['Dirección', `${service.address || 'No especificada'}${service.locality ? `, ${service.locality}` : ''}`],
    ['Técnico', service.technician || '—'],
    ['Validez', estimate.validityDays ? `${estimate.validityDays} días` : 'Sin límite indicado'],
    ['Estado', ESTIMATE_STATUS_LABELS[resolveEstimateStatus(service)]],
  ];
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
    rowPageBreak: 'auto',
    head: [[{ content: 'DATOS DEL CLIENTE Y DE LA PROPUESTA', colSpan: 2 }]],
    body: infoRows,
    styles: {
      font: 'Roboto',
      fontSize: 8.7,
      cellPadding: { top: 2.5, bottom: 2.5, left: 3, right: 3 },
      lineColor: BORDER_GRAY,
      lineWidth: 0.2,
      textColor: BRAND_DARK,
      overflow: 'linebreak',
      valign: 'top',
    },
    headStyles: { ...PDF_TABLE_HEAD, fontSize: 8 },
    columnStyles: { 0: { cellWidth: 34, fontStyle: 'bold', textColor: TEXT_MUTED }, 1: { cellWidth: CONTENT_W - 34 } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 0) {
        data.cell.styles.fillColor = BRAND_GRAY;
      }
    },
  });
  y = getLastTableY(doc, y) + 6;

  if (estimate.workDescription?.trim()) {
    y = drawSectionHeading(doc, y, 'Descripción del trabajo');
    y = drawParagraph(doc, y, 'Alcance', estimate.workDescription) + 3;
  }

  const includedItems = estimate.items.filter((item) => item.includedInDocument ?? true);
  if (includedItems.length > 0) {
    y = drawSectionHeading(doc, y, 'Materiales y trabajos');
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
      rowPageBreak: 'auto',
      head: [['TIPO', 'DESCRIPCIÓN', 'CANT.', 'UNIDAD', 'P. UNIT.', 'SUBTOTAL']],
      body: includedItems.map((item) => {
        const line = calculation.lineSubtotals.find((entry) => entry.itemId === item.id);
        return [
          item.kind === 'material' ? 'Material' : 'Trabajo',
          item.description.trim() || '—',
          item.quantity || '—',
          item.unit || '—',
          formatArsMinor(unitPriceFor(item)),
          line?.subtotalMinor !== null && line?.subtotalMinor !== undefined
            ? formatArsMinor(line.subtotalMinor)
            : '—',
        ];
      }),
      styles: {
        font: 'Roboto',
        fontSize: 8.4,
        cellPadding: { top: 2.8, bottom: 2.8, left: 2.5, right: 2.5 },
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: BRAND_DARK,
        valign: 'middle',
      },
      headStyles: { ...PDF_TABLE_HEAD, fontSize: 7.6 },
      alternateRowStyles: { fillColor: ROW_ALT },
      columnStyles: {
        0: { cellWidth: 18, textColor: ORANGE_INK, fontStyle: 'bold' },
        1: { cellWidth: 66 },
        2: { cellWidth: 16, halign: 'right' },
        3: { cellWidth: 16, halign: 'center' },
        4: { cellWidth: 30, halign: 'right' },
        5: { cellWidth: CONTENT_W - 146, halign: 'right', fontStyle: 'bold' },
      },
    });
    y = getLastTableY(doc, y) + 5;
  }

  const laborItems = resolveEstimateLaborItems(estimate).filter((item) => item.includedInDocument ?? true);
  if (laborItems.length > 0) {
    y = drawSectionHeading(doc, y, 'Mano de obra');
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
      rowPageBreak: 'auto',
      head: [['DESCRIPCIÓN', 'IMPORTE']],
      body: laborItems.map((item) => {
        const line = calculation.lineSubtotals.find((entry) => entry.itemId === item.id);
        return [
          item.description.trim() || '—',
          line?.subtotalMinor !== null && line?.subtotalMinor !== undefined
            ? formatArsMinor(line.subtotalMinor)
            : '—',
        ];
      }),
      styles: {
        font: 'Roboto',
        fontSize: 8.6,
        cellPadding: { top: 2.8, bottom: 2.8, left: 3, right: 3 },
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: BRAND_DARK,
      },
      headStyles: { ...PDF_TABLE_HEAD, fontSize: 7.8 },
      alternateRowStyles: { fillColor: ROW_ALT },
      columnStyles: {
        0: { cellWidth: CONTENT_W - 40 },
        1: { cellWidth: 40, halign: 'right', fontStyle: 'bold' },
      },
    });
    y = getLastTableY(doc, y) + 6;
  }

  // Resumen económico
  const summaryRows: Array<[string, string]> = [
    ['Subtotal general', formatArsMinor(calculation.subtotalMinor)],
    ['Descuento', `− ${formatArsMinor(calculation.discountMinor)}`],
  ];
  if (calculation.taxPercentBasisPoints > 0 || calculation.taxMinor > 0) {
    const taxPercent = (calculation.taxPercentBasisPoints / 100).toLocaleString('es-AR', {
      maximumFractionDigits: 2,
    });
    const taxLabel = estimate.taxLabel?.trim() || 'Impuestos';
    summaryRows.push([`${taxLabel} (${taxPercent} %)`, formatArsMinor(calculation.taxMinor)]);
  }
  summaryRows.push(['TOTAL', formatArsMinor(calculation.totalMinor)]);
  if (calculation.advanceMinor > 0) {
    summaryRows.push(['Seña / anticipo', `− ${formatArsMinor(calculation.advanceMinor)}`]);
    summaryRows.push(['Saldo a abonar', formatArsMinor(calculation.balanceMinor)]);
  }

  const summaryTableWidth = 96;
  const summaryStartX = PAGE_W - MARGIN_X - summaryTableWidth;
  y = ensurePdfSpace(doc, y, summaryRows.length * 7 + 8);
  autoTable(doc, {
    startY: y,
    margin: { left: summaryStartX, right: MARGIN_X, bottom: 18 },
    tableWidth: summaryTableWidth,
    body: summaryRows,
    theme: 'plain',
    styles: {
      font: 'Roboto',
      fontSize: 8.8,
      cellPadding: { top: 2.2, bottom: 2.2, left: 3, right: 3 },
      textColor: BRAND_DARK,
    },
    columnStyles: {
      0: { cellWidth: 50 },
      1: { cellWidth: 46, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      const label = summaryRows[data.row.index]?.[0] ?? '';
      if (label === 'TOTAL') {
        data.cell.styles.font = 'Oswald';
        data.cell.styles.fontSize = 10.5;
        data.cell.styles.fillColor = BRAND_ORANGE;
        data.cell.styles.textColor = BRAND_DARK;
      } else if (label === 'Saldo a abonar') {
        data.cell.styles.fillColor = ORANGE_SOFT;
        data.cell.styles.textColor = ORANGE_DARK;
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });
  y = getLastTableY(doc, y) + 7;

  // Condiciones comerciales
  const hasConditions =
    Boolean(estimate.paymentTerms?.trim()) || Boolean(estimate.commercialObservations?.trim());
  if (hasConditions) {
    y = drawSectionHeading(doc, y, 'Condiciones comerciales');
    if (estimate.paymentTerms?.trim()) {
      y = drawParagraph(doc, y, 'Forma de pago', estimate.paymentTerms);
    }
    if (estimate.commercialObservations?.trim()) {
      y = drawParagraph(doc, y, 'Observaciones', estimate.commercialObservations);
    }
    y += 4;
  }

  // Conformidad del cliente
  y = ensurePdfSpace(doc, y, 48);
  y = drawSectionHeading(doc, y, 'Aceptación del cliente');
  const signature = service.clientSignature;
  const signatureBoxY = y + 1;
  doc.setFillColor(...BRAND_GRAY);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, signatureBoxY, CONTENT_W, 34, 1.5, 1.5, 'FD');

  if (signature?.dataUrl) {
    try {
      const format = signature.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(signature.dataUrl, format, MARGIN_X + 4, signatureBoxY + 2.5, 62, 20, undefined, 'FAST');
    } catch {
      // Si la firma no puede decodificarse, se muestra el bloque con nombre y fecha.
    }
  }
  doc.setTextColor(...BRAND_DARK);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(8.6);
  doc.text(
    signature?.signerName ? `Aceptado por: ${signature.signerName}` : 'Aceptado por: ______________________________',
    MARGIN_X + 72,
    signatureBoxY + 9
  );
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(8);
  doc.text(
    signature?.signedAt
      ? `Fecha: ${formatDisplayDate(signature.signedAt.slice(0, 10))}`
      : 'Fecha: ____ / ____ / ________',
    MARGIN_X + 72,
    signatureBoxY + 15.5
  );
  doc.setTextColor(...TEXT_MUTED);
  doc.setFontSize(7.2);
  doc.text('Firma del cliente', MARGIN_X + 4, signatureBoxY + 30.5);
  doc.text(
    'La firma implica la aceptación de las condiciones indicadas en este presupuesto.',
    MARGIN_X + 72,
    signatureBoxY + 25
  );
  y = signatureBoxY + 36;

  // Encabezado de continuación y pie de página
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    if (page > 1) {
      drawContinuationHeader(doc, 'PRESUPUESTO DE TRABAJO', service.code);
    }
    drawPdfFooter(
      doc,
      `RiegoPro · Presupuesto ${service.code} · Técnico: ${service.technician}`,
      page,
      totalPages
    );
  }

  void y;
  return {
    blob: doc.output('blob'),
    fileName: buildEstimatePdfFileName(service),
  };
}
