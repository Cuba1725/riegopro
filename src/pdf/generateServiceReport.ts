import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CHECK_STATUS_META,
  PHOTO_STAGE_LABELS,
  PHOTO_STAGES,
  WORK_TYPE_LABELS,
  computeChecklistSummary,
  formatDisplayDate,
} from '../constants/checklist';
import { blobToDataUrl } from '../services/imageUtils';
import type { CheckStatus, ServicePhoto, ServiceRecord } from '../types/domain';

// Paleta oficial RiegoPro
const BRAND_ORANGE: [number, number, number] = [255, 140, 0];
const BRAND_DARK: [number, number, number] = [38, 38, 38];
const BRAND_GRAY: [number, number, number] = [244, 244, 244];
const BORDER_GRAY: [number, number, number] = [212, 212, 212];
const TEXT_MUTED: [number, number, number] = [92, 92, 92];
const WHITE: [number, number, number] = [255, 255, 255];

const PAGE_W = 210; // A4 portrait mm
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const HEADER_CONTINUATION_Y = 22;
const FOOTER_SAFE_Y = PAGE_H - 18;

export interface GeneratedPdf {
  blob: Blob;
  fileName: string;
}

function sanitizeFilePart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

export function buildPdfFileName(service: ServiceRecord): string {
  const clientPart = sanitizeFilePart(service.clientName || 'Cliente');
  return `RiegoPro_${service.code}_${clientPart}_${service.date}.pdf`;
}

function drawBrandMark(doc: jsPDF, x: number, y: number, size: number) {
  // Marco cuadrado industrial
  doc.setFillColor(...BRAND_ORANGE);
  doc.roundedRect(x, y, size, size, size * 0.16, size * 0.16, 'F');

  // Gota técnica estilizada en gris oscuro
  const cx = x + size * 0.5;
  const topY = y + size * 0.2;
  const midY = y + size * 0.58;
  const r = size * 0.22;

  doc.setFillColor(...BRAND_DARK);
  doc.triangle(cx, topY, cx - r * 0.96, midY, cx + r * 0.96, midY, 'F');
  doc.circle(cx, midY, r * 0.96, 'F');

  // Línea de base de aspersión
  doc.setDrawColor(...BRAND_DARK);
  doc.setLineWidth(size * 0.08);
  doc.line(x + size * 0.2, y + size * 0.85, x + size * 0.8, y + size * 0.85);
}

function drawMainHeader(doc: jsPDF, service: ServiceRecord) {
  // Bloque principal oscuro
  doc.setFillColor(...BRAND_DARK);
  doc.rect(0, 0, PAGE_W, 34, 'F');

  // Barra inferior naranja de identidad
  doc.setFillColor(...BRAND_ORANGE);
  doc.rect(0, 34, PAGE_W, 2.5, 'F');

  // Emblema vectorial + wordmark
  drawBrandMark(doc, MARGIN_X, 7.5, 19);

  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('RIEGO', MARGIN_X + 23, 17);
  const riegoW = doc.getTextWidth('RIEGO');
  doc.setTextColor(...BRAND_ORANGE);
  doc.text('PRO', MARGIN_X + 23 + riegoW, 17);

  doc.setTextColor(215, 215, 215);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text('SISTEMAS DE RIEGO · SERVICIO TÉCNICO ESPECIALIZADO', MARGIN_X + 23, 22.8);

  // Bloque derecho: código y estado
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(service.code, PAGE_W - MARGIN_X, 14, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(220, 220, 220);
  doc.text(`Fecha: ${formatDisplayDate(service.date)}`, PAGE_W - MARGIN_X, 20, { align: 'right' });

  const badgeLabel = service.status === 'finalizado' ? 'FINALIZADO' : 'BORRADOR';
  const badgeW = 28;
  const badgeX = PAGE_W - MARGIN_X - badgeW;
  const badgeColor: [number, number, number] =
    service.status === 'finalizado' ? BRAND_ORANGE : [92, 92, 92];
  doc.setFillColor(...badgeColor);
  doc.roundedRect(badgeX, 23.2, badgeW, 5.8, 1, 1, 'F');
  doc.setTextColor(...(service.status === 'finalizado' ? BRAND_DARK : WHITE));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text(badgeLabel, badgeX + badgeW / 2, 27.1, { align: 'center' });
}

function drawContinuationHeader(doc: jsPDF, service: ServiceRecord) {
  doc.setFillColor(...BRAND_DARK);
  doc.rect(0, 0, PAGE_W, 12, 'F');
  doc.setFillColor(...BRAND_ORANGE);
  doc.rect(0, 12, PAGE_W, 1.5, 'F');

  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('RIEGO', MARGIN_X, 8);
  const w = doc.getTextWidth('RIEGO');
  doc.setTextColor(...BRAND_ORANGE);
  doc.text('PRO', MARGIN_X + w, 8);

  doc.setTextColor(215, 215, 215);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `INFORME TÉCNICO DE SERVICIO · ${service.code} · ${service.clientName || 'Sin cliente'}`,
    PAGE_W - MARGIN_X,
    8,
    { align: 'right' }
  );
}

function drawSectionHeading(doc: jsPDF, y: number, title: string, numberLabel?: string): number {
  let cursorY = y;
  if (cursorY > FOOTER_SAFE_Y - 18) {
    doc.addPage();
    cursorY = HEADER_CONTINUATION_Y;
  }

  doc.setFillColor(...BRAND_ORANGE);
  doc.rect(MARGIN_X, cursorY, 3, 6.2, 'F');

  doc.setFillColor(...BRAND_GRAY);
  doc.rect(MARGIN_X + 3, cursorY, CONTENT_W - 3, 6.2, 'F');

  doc.setTextColor(...BRAND_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const fullTitle = numberLabel ? `${numberLabel}  ${title.toUpperCase()}` : title.toUpperCase();
  doc.text(fullTitle, MARGIN_X + 5.5, cursorY + 4.3);

  return cursorY + 9;
}

function drawTextBlock(doc: jsPDF, y: number, heading: string, body: string): number {
  let cursorY = y;
  const content = body.trim() || 'Sin observaciones registradas.';
  const isPlaceholder = !body.trim();

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const lines = doc.splitTextToSize(content, CONTENT_W - 8) as string[];
  const blockH = Math.max(12, lines.length * 4.5 + 8.5);

  if (cursorY + blockH > FOOTER_SAFE_Y) {
    doc.addPage();
    cursorY = HEADER_CONTINUATION_Y;
  }

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, blockH, 1, 1, 'FD');

  doc.setTextColor(...BRAND_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(heading.toUpperCase(), MARGIN_X + 4, cursorY + 4.8);

  doc.setTextColor(...(isPlaceholder ? TEXT_MUTED : BRAND_DARK));
  doc.setFont('helvetica', isPlaceholder ? 'italic' : 'normal');
  doc.setFontSize(9);
  doc.text(lines, MARGIN_X + 4, cursorY + 9.5);

  return cursorY + blockH + 4;
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const withAuto = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return withAuto.lastAutoTable?.finalY ?? fallback;
}

function paintStatusBadge(doc: jsPDF, status: CheckStatus, x: number, y: number, w: number, h: number) {
  const meta = CHECK_STATUS_META[status];
  const padX = 1.5;
  const padY = 1.4;
  const pillW = Math.max(12, w - padX * 2);
  const pillH = Math.max(4.5, h - padY * 2);

  doc.setFillColor(...meta.pdfFill);
  doc.roundedRect(x + padX, y + padY, pillW, pillH, 1, 1, 'F');

  doc.setTextColor(...meta.pdfText);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text(meta.label.toUpperCase(), x + padX + pillW / 2, y + padY + pillH / 2 + 1.0, {
    align: 'center',
  });
}

async function preparePhotoData(photo: ServicePhoto): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  stage: ServicePhoto['stage'];
  caption?: string;
} | null> {
  try {
    const dataUrl = await blobToDataUrl(photo.blob);
    return {
      dataUrl,
      width: photo.width || 4,
      height: photo.height || 3,
      stage: photo.stage,
      caption: photo.caption,
    };
  } catch {
    return null;
  }
}

export async function generateServiceReport(
  service: ServiceRecord,
  photos: ServicePhoto[] = []
): Promise<GeneratedPdf> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // 1. Encabezado principal
  drawMainHeader(doc, service);

  // 2. Título oficial
  let y = 45;
  doc.setTextColor(...BRAND_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('INFORME TÉCNICO DE SERVICIO', MARGIN_X, y);

  doc.setFillColor(...BRAND_ORANGE);
  doc.rect(MARGIN_X, y + 2.2, 42, 1.2, 'F');

  // 6. Tipo de intervención (badge destacado a la derecha del título)
  const workTypeLabel = WORK_TYPE_LABELS[service.workType] ?? service.workType;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  const wtWidth = doc.getTextWidth(workTypeLabel.toUpperCase()) + 8;
  doc.setFillColor(...BRAND_DARK);
  doc.roundedRect(PAGE_W - MARGIN_X - wtWidth, y - 5.2, wtWidth, 7, 1, 1, 'F');
  doc.setTextColor(...BRAND_ORANGE);
  doc.text(workTypeLabel.toUpperCase(), PAGE_W - MARGIN_X - wtWidth / 2, y - 0.6, {
    align: 'center',
  });

  y += 8;

  // 3, 4, 5. Datos del cliente, propiedad, fecha y técnico
  const boxGap = 4;
  const halfW = (CONTENT_W - boxGap) / 2;
  const infoBoxH = 27;

  // Caja izquierda: Cliente
  doc.setFillColor(...BRAND_GRAY);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, y, halfW, infoBoxH, 1.2, 1.2, 'FD');

  doc.setTextColor(...BRAND_ORANGE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('DATOS DEL CLIENTE', MARGIN_X + 4, y + 5.2);

  doc.setTextColor(...BRAND_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(doc.splitTextToSize(service.clientName || 'No especificado', halfW - 8)[0], MARGIN_X + 4, y + 11.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(`Teléfono: ${service.phone || '—'}`, MARGIN_X + 4, y + 16.8);
  doc.text(`Tipo: ${workTypeLabel}`, MARGIN_X + 4, y + 22);

  // Caja derecha: Propiedad y técnico
  const rx = MARGIN_X + halfW + boxGap;
  doc.setFillColor(...BRAND_GRAY);
  doc.setDrawColor(...BORDER_GRAY);
  doc.roundedRect(rx, y, halfW, infoBoxH, 1.2, 1.2, 'FD');

  doc.setTextColor(...BRAND_ORANGE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('PROPIEDAD Y SERVICIO', rx + 4, y + 5.2);

  doc.setTextColor(...BRAND_DARK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const propLine = service.address
    ? `${service.address}${service.locality ? `, ${service.locality}` : ''}`
    : service.locality || 'No especificada';
  const propSplit = doc.splitTextToSize(propLine, halfW - 8) as string[];
  doc.text(propSplit.slice(0, 2), rx + 4, y + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...TEXT_MUTED);
  const techY = propSplit.length > 1 ? y + 19.6 : y + 16.8;
  doc.text(`Técnico: ${service.technician}`, rx + 4, techY);
  doc.text(`Fecha: ${formatDisplayDate(service.date)}`, rx + 4, techY + 5);

  y += infoBoxH + 5;

  // Resumen rápido del checklist (barra de métricas)
  const summary = computeChecklistSummary(service.checklist, service.sectors);
  const metricW = CONTENT_W / 5;
  const metricItems: Array<{ label: string; value: number; color: [number, number, number] }> = [
    { label: 'CORRECTOS', value: summary.correct, color: [21, 128, 61] },
    { label: 'AJUSTE', value: summary.needsAdjustment, color: BRAND_ORANGE },
    { label: 'REPARACIÓN', value: summary.needsRepair, color: [185, 28, 28] },
    { label: 'NO REVISADOS', value: summary.notReviewed, color: [107, 114, 128] },
    { label: 'NO APLICA', value: summary.notApplicable, color: [156, 163, 175] },
  ];

  metricItems.forEach((m, i) => {
    const mx = MARGIN_X + i * metricW;
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...BORDER_GRAY);
    doc.rect(mx, y, metricW, 13, 'FD');
    doc.setFillColor(...m.color);
    doc.rect(mx, y, metricW, 1.8, 'F');
    doc.setTextColor(...BRAND_DARK);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(String(m.value), mx + metricW / 2, y + 7.5, { align: 'center' });
    doc.setTextColor(...TEXT_MUTED);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.text(m.label, mx + metricW / 2, y + 11.2, { align: 'center' });
  });

  y += 18;

  // 7, 8, 9. Checklist técnico completo (A-D, E Sectores, F-H)
  y = drawSectionHeading(doc, y, 'Checklist técnico de revisión', '01');

  const categoriesBeforeE = service.checklist.filter((c) => ['A', 'B', 'C', 'D'].includes(c.key));
  const categoriesAfterE = service.checklist.filter((c) => ['F', 'G', 'H'].includes(c.key));

  const renderCategoryTable = (cat: (typeof service.checklist)[number]) => {
    if (y > FOOTER_SAFE_Y - 26) {
      doc.addPage();
      y = HEADER_CONTINUATION_Y;
    }

    const rowStatuses: CheckStatus[] = cat.items.map((item) => item.status);
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
      rowPageBreak: 'avoid',
      head: [[`${cat.key}. ${cat.title.toUpperCase()}`, 'ESTADO', 'OBSERVACIONES']],
      body: cat.items.map((item) => [item.label, '', item.observation.trim() || '—']),
      styles: {
        font: 'helvetica',
        fontSize: 8.2,
        cellPadding: { top: 2.3, bottom: 2.3, left: 2.8, right: 2.8 },
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: BRAND_DARK,
        valign: 'middle',
      },
      headStyles: {
        fillColor: BRAND_DARK,
        textColor: WHITE,
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [250, 250, 250],
      },
      columnStyles: {
        0: { cellWidth: 64 },
        1: { cellWidth: 36, halign: 'center' },
        2: { cellWidth: CONTENT_W - 100 },
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index === 1) {
          const status = rowStatuses[data.row.index];
          if (status) {
            paintStatusBadge(doc, status, data.cell.x, data.cell.y, data.cell.width, data.cell.height);
          }
        }
      },
    });

    y = getLastTableY(doc, y) + 4;
  };

  for (const cat of categoriesBeforeE) {
    renderCategoryTable(cat);
  }

  // Categoría E. Sectores dinámicos
  if (y > FOOTER_SAFE_Y - 26) {
    doc.addPage();
    y = HEADER_CONTINUATION_Y;
  }

  if (service.sectors.length === 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
      head: [['E. SECTORES']],
      body: [['Sin sectores individuales registrados en esta intervención.']],
      styles: { fontSize: 8.2, textColor: TEXT_MUTED, fontStyle: 'italic', cellPadding: 3 },
      headStyles: { fillColor: BRAND_DARK, textColor: WHITE, fontStyle: 'bold', fontSize: 8 },
    });
    y = getLastTableY(doc, y) + 4;
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
      rowPageBreak: 'avoid',
      head: [['E. SECTOR', 'ACTIVACIÓN', 'FUNCIONAMIENTO', 'PRESIÓN', 'CAUDAL', 'UNIFORMIDAD', 'OBSERVACIONES']],
      body: service.sectors.map((s) => [
        s.nameOrNumber || 'Sector',
        '',
        '',
        s.pressure || '—',
        s.flow || '—',
        '',
        s.observations.trim() || '—',
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 },
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: BRAND_DARK,
        valign: 'middle',
      },
      headStyles: {
        fillColor: BRAND_DARK,
        textColor: WHITE,
        fontStyle: 'bold',
        fontSize: 6.8,
      },
      alternateRowStyles: {
        fillColor: [250, 250, 250],
      },
      columnStyles: {
        0: { cellWidth: 28, fontStyle: 'bold' },
        1: { cellWidth: 25 },
        2: { cellWidth: 25 },
        3: { cellWidth: 16, halign: 'center' },
        4: { cellWidth: 16, halign: 'center' },
        5: { cellWidth: 25 },
        6: { cellWidth: CONTENT_W - 135 },
      },
      didDrawCell: (data) => {
        if (data.section === 'body') {
          const sector = service.sectors[data.row.index];
          if (!sector) return;
          if (data.column.index === 1) {
            paintStatusBadge(doc, sector.activation, data.cell.x, data.cell.y, data.cell.width, data.cell.height);
          } else if (data.column.index === 2) {
            paintStatusBadge(doc, sector.operation, data.cell.x, data.cell.y, data.cell.width, data.cell.height);
          } else if (data.column.index === 5) {
            paintStatusBadge(doc, sector.uniformity, data.cell.x, data.cell.y, data.cell.width, data.cell.height);
          }
        }
      },
    });
    y = getLastTableY(doc, y) + 4;
  }

  for (const cat of categoriesAfterE) {
    renderCategoryTable(cat);
  }

  // 10 & 11. Diagnóstico general, problemas y reparaciones
  y += 2;
  y = drawSectionHeading(doc, y, 'Diagnóstico y reparaciones', '02');
  y = drawTextBlock(doc, y, 'Diagnóstico general', service.diagnosis.general);
  y = drawTextBlock(doc, y, 'Problemas detectados', service.diagnosis.problemsDetected);
  y = drawTextBlock(doc, y, 'Reparaciones realizadas', service.diagnosis.repairsPerformed);

  // 12. Materiales utilizados
  y += 2;
  y = drawSectionHeading(doc, y, 'Materiales utilizados', '03');
  if (service.materials.length === 0) {
    doc.setTextColor(...TEXT_MUTED);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.8);
    doc.text('No se registraron materiales utilizados en esta intervención.', MARGIN_X, y + 3);
    y += 9;
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
      rowPageBreak: 'avoid',
      head: [['DESCRIPCIÓN', 'CANTIDAD', 'UNIDAD', 'OBSERVACIÓN']],
      body: service.materials.map((m) => [
        m.description || '—',
        m.quantity || '—',
        m.unit || 'u',
        m.observation?.trim() || '—',
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 8.4,
        cellPadding: 2.6,
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: BRAND_DARK,
      },
      headStyles: {
        fillColor: BRAND_DARK,
        textColor: WHITE,
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: BRAND_GRAY,
      },
      columnStyles: {
        0: { cellWidth: 74, fontStyle: 'bold' },
        1: { cellWidth: 22, halign: 'right' },
        2: { cellWidth: 22, halign: 'center' },
        3: { cellWidth: CONTENT_W - 118 },
      },
    });
    y = getLastTableY(doc, y) + 6;
  }

  // 13. Fotografías
  if (photos.length > 0) {
    const prepared = (await Promise.all(photos.map(preparePhotoData))).filter(
      (p): p is NonNullable<typeof p> => p !== null
    );

    if (prepared.length > 0) {
      y += 2;
      y = drawSectionHeading(doc, y, 'Registro fotográfico', '04');

      const colGap = 5;
      const cellW = (CONTENT_W - colGap) / 2;
      const imgMaxH = 58;

      for (const stageDef of PHOTO_STAGES) {
        const group = prepared.filter((p) => p.stage === stageDef.value);
        if (group.length === 0) continue;

        if (y + 72 > FOOTER_SAFE_Y) {
          doc.addPage();
          y = HEADER_CONTINUATION_Y;
        }

        doc.setTextColor(...BRAND_DARK);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.8);
        doc.text(PHOTO_STAGE_LABELS[stageDef.value].toUpperCase(), MARGIN_X, y + 3.5);
        doc.setDrawColor(...BRAND_ORANGE);
        doc.setLineWidth(0.6);
        doc.line(MARGIN_X, y + 4.8, MARGIN_X + 38, y + 4.8);
        y += 8;

        for (let i = 0; i < group.length; i += 2) {
          const rowItems = group.slice(i, i + 2);
          const rowBoxH = imgMaxH + 10;

          if (y + rowBoxH > FOOTER_SAFE_Y) {
            doc.addPage();
            y = HEADER_CONTINUATION_Y;
          }

          rowItems.forEach((item, colIdx) => {
            const x = MARGIN_X + colIdx * (cellW + colGap);
            doc.setFillColor(...WHITE);
            doc.setDrawColor(...BORDER_GRAY);
            doc.setLineWidth(0.3);
            doc.rect(x, y, cellW, rowBoxH, 'FD');

            const pad = 2;
            const maxW = cellW - pad * 2;
            const ratio = Math.min(maxW / item.width, imgMaxH / item.height);
            const drawW = item.width * ratio;
            const drawH = item.height * ratio;
            const imgX = x + pad + (maxW - drawW) / 2;
            const imgY = y + pad + (imgMaxH - drawH) / 2;

            doc.addImage(item.dataUrl, 'JPEG', imgX, imgY, drawW, drawH, undefined, 'FAST');

            doc.setTextColor(...TEXT_MUTED);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.4);
            const captionText = item.caption || PHOTO_STAGE_LABELS[item.stage];
            doc.text(doc.splitTextToSize(captionText, cellW - 4)[0], x + 2.2, y + imgMaxH + 6.5);
          });

          y += rowBoxH + 4;
        }
      }
    }
  }

  // 14 & 15. Recomendaciones técnicas y trabajos pendientes
  y += 2;
  y = drawSectionHeading(doc, y, 'Recomendaciones y trabajos pendientes', photos.length > 0 ? '05' : '04');
  y = drawTextBlock(doc, y, 'Recomendaciones técnicas', service.diagnosis.recommendations);
  y = drawTextBlock(doc, y, 'Trabajos pendientes', service.diagnosis.pendingWork);

  // Encabezado de continuación (páginas 2+) y numeración consistente (todas las páginas)
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    if (p > 1) {
      drawContinuationHeader(doc, service);
    }

    // Pie de página
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.line(MARGIN_X, PAGE_H - 12, PAGE_W - MARGIN_X, PAGE_H - 12);

    doc.setTextColor(...TEXT_MUTED);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(
      `RiegoPro · Informe técnico ${service.code} · Técnico: ${service.technician}`,
      MARGIN_X,
      PAGE_H - 7.5
    );

    doc.setTextColor(...BRAND_DARK);
    doc.setFont('helvetica', 'bold');
    doc.text(`Página ${p} de ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 7.5, {
      align: 'right',
    });
  }

  return {
    blob: doc.output('blob'),
    fileName: buildPdfFileName(service),
  };
}
