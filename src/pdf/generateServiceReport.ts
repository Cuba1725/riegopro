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
import { selectIncludedReportContent } from '../services/documentInclusion';
import type { CheckStatus, ServicePhoto, ServiceRecord } from '../types/domain';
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

// Paleta oficial RiegoPro
const BRAND_ORANGE = PDF_COLORS.orange;
const BRAND_DARK = PDF_COLORS.dark;
const BRAND_GRAY = PDF_COLORS.surface;
const BORDER_GRAY = PDF_COLORS.border;
const TEXT_MUTED = PDF_COLORS.muted;
const ORANGE_DARK = PDF_COLORS.orangeDark;
const ORANGE_SOFT = PDF_COLORS.orangeSoft;
const ORANGE_BORDER = PDF_COLORS.orangeBorder;
const ROW_ALT = PDF_COLORS.rowAlt;

const PAGE_W = PDF_LAYOUT.PAGE_W;
const MARGIN_X = PDF_LAYOUT.MARGIN_X;
const CONTENT_W = PDF_LAYOUT.CONTENT_W;
const HEADER_CONTINUATION_Y = PDF_LAYOUT.HEADER_CONTINUATION_Y;
const FOOTER_SAFE_Y = PDF_LAYOUT.FOOTER_SAFE_Y;
const LINE_HEIGHT = 4.5;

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

function drawTextBlock(doc: jsPDF, y: number, heading: string, body: string): number {
  let cursorY = y;
  const trimmedBody = body.trim();
  if (!trimmedBody) return cursorY;

  doc.setFont('Roboto', 'normal');
  doc.setFontSize(9);
  const lines = doc.splitTextToSize(trimmedBody, CONTENT_W - 8) as string[];
  let lineIndex = 0;
  let isFirstPage = true;
  do {
    const headingH = 9;
    if (cursorY + headingH + LINE_HEIGHT + 2 > FOOTER_SAFE_Y) {
      doc.addPage();
      cursorY = HEADER_CONTINUATION_Y;
    }
    const availableLines = Math.max(
      1,
      Math.floor((FOOTER_SAFE_Y - cursorY - headingH - 2) / LINE_HEIGHT)
    );
    const pageLines = lines.slice(lineIndex, lineIndex + availableLines);
    const blockH = Math.max(12, headingH + pageLines.length * LINE_HEIGHT + 2);

    doc.setFillColor(...BRAND_GRAY);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, blockH, 1, 1, 'FD');
    doc.setTextColor(...BRAND_DARK);
    doc.setFont('Roboto', 'bold');
    doc.setFontSize(8);
    doc.text(`${heading.toUpperCase()}${isFirstPage ? '' : ' (CONTINUACIÓN)'}`, MARGIN_X + 4, cursorY + 4.8);
    doc.setTextColor(...BRAND_DARK);
    doc.setFont('Roboto', 'normal');
    doc.setFontSize(9);
    doc.text(pageLines, MARGIN_X + 4, cursorY + 9.5);

    lineIndex += pageLines.length;
    cursorY += blockH + 4;
    isFirstPage = false;
    if (lineIndex < lines.length) {
      doc.addPage();
      cursorY = HEADER_CONTINUATION_Y;
    }
  } while (lineIndex < lines.length);

  return cursorY;
}

function paintStatusBadge(doc: jsPDF, status: CheckStatus, x: number, y: number, w: number, h: number) {
  const meta = CHECK_STATUS_META[status];
  const padX = 1.5;
  const pillW = Math.max(12, w - padX * 2);
  const pillH = Math.min(7.5, Math.max(4.5, h - 2.8));
  const pillY = y + (h - pillH) / 2;

  doc.setFillColor(...meta.pdfFill);
  doc.roundedRect(x + padX, pillY, pillW, pillH, 1, 1, 'F');

  doc.setTextColor(...meta.pdfText);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(7.2);
  doc.text(meta.label.toUpperCase(), x + padX + pillW / 2, pillY + pillH / 2 + 1.0, {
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
  // Aplicar la política en el generador para cubrir todos los puntos de entrada al PDF.
  ({ service, photos } = selectIncludedReportContent(service, photos));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  registerPdfFonts(doc);

  // 1. Encabezado principal
  drawMainHeader(doc, {
    code: service.code,
    dateLabel: `Fecha: ${formatDisplayDate(service.date)}`,
    badgeLabel: service.status === 'finalizado' ? 'FINALIZADO' : 'BORRADOR',
    badgeTone: service.status === 'finalizado' ? 'orange' : 'neutral',
  });

  // 2. Título oficial
  let y = 45;
  doc.setTextColor(...BRAND_DARK);
  doc.setFont('Oswald', 'bold');
  doc.setFontSize(16);
  doc.text('INFORME TÉCNICO DE SERVICIO', MARGIN_X, y);

  doc.setFillColor(...BRAND_ORANGE);
  doc.rect(MARGIN_X, y + 2.2, 42, 1.2, 'F');

  // 6. Tipo de intervención (badge destacado a la derecha del título)
  const workTypeLabel = WORK_TYPE_LABELS[service.workType] ?? service.workType;
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(8.2);
  const wtWidth = doc.getTextWidth(workTypeLabel.toUpperCase()) + 8;
  doc.setFillColor(...ORANGE_SOFT);
  doc.setDrawColor(...ORANGE_BORDER);
  doc.setLineWidth(0.2);
  doc.roundedRect(PAGE_W - MARGIN_X - wtWidth, y - 5.2, wtWidth, 7, 1, 1, 'FD');
  doc.setTextColor(...ORANGE_DARK);
  doc.text(workTypeLabel.toUpperCase(), PAGE_W - MARGIN_X - wtWidth / 2, y - 0.6, {
    align: 'center',
  });

  y += 8;

  // Las filas se dimensionan con su contenido y AutoTable las lleva a otra página si hace falta.
  const infoRows: Array<[string, string]> = [
    ['Cliente', service.clientName || 'No especificado'],
    ['Teléfono', service.phone || '—'],
    ['Dirección', service.address || 'No especificada'],
    ['Localidad', service.locality || 'No especificada'],
    ['Tipo de trabajo', workTypeLabel],
    ['Técnico y fecha', `${service.technician} · ${formatDisplayDate(service.date)}`],
  ];
  if (service.nextMaintenanceDate) {
    infoRows.push(['Próximo mantenimiento', formatDisplayDate(service.nextMaintenanceDate)]);
  }
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
    rowPageBreak: 'auto',
    head: [[{ content: 'DATOS DEL CLIENTE Y DEL SERVICIO', colSpan: 2 }]],
    body: infoRows.map(([label, value]) => [label, value]),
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
      if (data.section !== 'body') return;
      if (data.column.index === 0) {
        data.cell.styles.fillColor = BRAND_GRAY;
      }
      if (data.column.index !== 1) return;
      if (data.row.index === 0) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fontSize = 9.5;
      } else if (data.row.index === 2 || data.row.index === 3) {
        data.cell.styles.fontSize = 9;
      }
    },
  });
  y = getLastTableY(doc, y) + 5;

  // El resumen y las secciones técnicas solo aparecen cuando tienen contenido incluido.
  const hasChecklist = service.checklist.length > 0;
  const hasSectors = service.sectors.length > 0;
  let sectionNumber = 0;
  const nextSectionNumber = () => String(++sectionNumber).padStart(2, '0');

  if (hasChecklist || hasSectors) {
    const summary = computeChecklistSummary(service.checklist, service.sectors);
    const metricW = CONTENT_W / 6;
    const metricItems: Array<{ label: string; value: number; color: [number, number, number] }> = [
      { label: 'CORRECTOS', value: summary.correct, color: [21, 128, 61] },
      { label: 'AJUSTE', value: summary.needsAdjustment, color: BRAND_ORANGE },
      { label: 'REPARACIÓN', value: summary.needsRepair, color: [185, 28, 28] },
      { label: 'CORREGIDOS', value: summary.corrected, color: BRAND_DARK },
      { label: 'NO REVISADOS', value: summary.notReviewed, color: [107, 114, 128] },
      { label: 'NO APLICA', value: summary.notApplicable, color: [156, 163, 175] },
    ];

    y = ensurePdfSpace(doc, y, 32);
    metricItems.forEach((m, i) => {
      const mx = MARGIN_X + i * metricW;
      doc.setFillColor(...BRAND_GRAY);
      doc.setDrawColor(...BORDER_GRAY);
      doc.rect(mx, y, metricW, 13, 'FD');
      doc.setFillColor(...m.color);
      doc.rect(mx, y, metricW, 1.8, 'F');
      doc.setTextColor(...BRAND_DARK);
      doc.setFont('Roboto', 'bold');
      doc.setFontSize(12);
      doc.text(String(m.value), mx + metricW / 2, y + 7.5, { align: 'center' });
      doc.setTextColor(...TEXT_MUTED);
      doc.setFont('Roboto', 'bold');
      doc.setFontSize(5.6);
      doc.text(m.label, mx + metricW / 2, y + 11.2, { align: 'center' });
    });
    y += 18;

    y = drawSectionHeading(doc, y, 'Checklist técnico de revisión', {
      numberLabel: nextSectionNumber(),
      spaceAfter: 48,
    });
  }

  const categoriesBeforeE = service.checklist.filter((c) => ['A', 'B', 'C', 'D'].includes(c.key));
  const categoriesAfterE = service.checklist.filter((c) => ['F', 'G', 'H'].includes(c.key));

  const renderCategoryTable = (cat: (typeof service.checklist)[number]) => {
    if (y + 26 > FOOTER_SAFE_Y) {
      doc.addPage();
      y = HEADER_CONTINUATION_Y;
    }

    const rowStatuses: CheckStatus[] = cat.items.map((item) => item.status);
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
      rowPageBreak: 'auto',
      head: [[`${cat.key}. ${cat.title.toUpperCase()}`, 'ESTADO', 'OBSERVACIONES']],
      body: cat.items.map((item) => [item.label, '', item.observation.trim() || '—']),
      styles: {
        font: 'Roboto',
        fontSize: 8.6,
        cellPadding: { top: 2.8, bottom: 2.8, left: 3, right: 3 },
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: BRAND_DARK,
        valign: 'middle',
      },
      headStyles: { ...PDF_TABLE_HEAD, fontSize: 8.2 },
      alternateRowStyles: {
        fillColor: ROW_ALT,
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
  if (hasSectors) {
    if (y + 26 > FOOTER_SAFE_Y) {
      doc.addPage();
      y = HEADER_CONTINUATION_Y;
    }
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
      rowPageBreak: 'auto',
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
        font: 'Roboto',
        fontSize: 7.8,
        cellPadding: { top: 2.6, bottom: 2.6, left: 2.2, right: 2.2 },
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: BRAND_DARK,
        valign: 'middle',
      },
      headStyles: { ...PDF_TABLE_HEAD, fontSize: 7.1 },
      alternateRowStyles: {
        fillColor: ROW_ALT,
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

  // Diagnóstico: renderizar solo los bloques incluidos y con texto.
  const diagnosisBlocks = [
    ['Diagnóstico general', service.diagnosis.general],
    ['Problemas detectados', service.diagnosis.problemsDetected],
    ['Reparaciones realizadas', service.diagnosis.repairsPerformed],
  ].filter(([, body]) => Boolean(body.trim())) as Array<[string, string]>;
  if (diagnosisBlocks.length > 0) {
    y += 2;
    y = drawSectionHeading(doc, y, 'Diagnóstico y reparaciones', {
      numberLabel: nextSectionNumber(),
      spaceAfter: 58,
    });
    for (const [heading, body] of diagnosisBlocks) y = drawTextBlock(doc, y, heading, body);
  }

  // 12. Materiales utilizados
  if (service.materials.length > 0) {
    y += 2;
    y = drawSectionHeading(doc, y, 'Materiales utilizados', {
      numberLabel: nextSectionNumber(),
    });
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN_X, right: MARGIN_X, top: HEADER_CONTINUATION_Y, bottom: 18 },
      rowPageBreak: 'auto',
      head: [['DESCRIPCIÓN', 'CANTIDAD', 'UNIDAD', 'OBSERVACIÓN']],
      body: service.materials.map((m) => [
        m.description || '—',
        m.quantity || '—',
        m.unit || 'u',
        m.observation?.trim() || '—',
      ]),
      styles: {
        font: 'Roboto',
        fontSize: 8.8,
        cellPadding: { top: 3, bottom: 3, left: 3, right: 3 },
        lineColor: BORDER_GRAY,
        lineWidth: 0.2,
        textColor: BRAND_DARK,
      },
      headStyles: { ...PDF_TABLE_HEAD, fontSize: 8 },
      alternateRowStyles: {
        fillColor: ROW_ALT,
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
    // Preparar las fotos de a una reduce el pico de memoria en informes con muchas imágenes.
    const prepared: Array<NonNullable<Awaited<ReturnType<typeof preparePhotoData>>>> = [];
    for (const photo of photos) {
      const item = await preparePhotoData(photo);
      if (item) prepared.push(item);
    }

    if (prepared.length > 0) {
      y += 2;
      y = drawSectionHeading(doc, y, 'Registro fotográfico', {
        numberLabel: nextSectionNumber(),
        spaceAfter: 82,
      });

      const imgMaxW = CONTENT_W - 8;
      const imgMaxH = 66;
      let photoNumber = 0;

      for (const stageDef of PHOTO_STAGES) {
        const group = prepared.filter((p) => p.stage === stageDef.value);
        if (group.length === 0) continue;

        if (y + 76 > FOOTER_SAFE_Y) {
          doc.addPage();
          y = HEADER_CONTINUATION_Y;
        }

        doc.setTextColor(...BRAND_DARK);
        doc.setFont('Oswald', 'bold');
        doc.setFontSize(8.8);
        doc.text(PHOTO_STAGE_LABELS[stageDef.value].toUpperCase(), MARGIN_X, y + 3.5);
        doc.setDrawColor(...BRAND_ORANGE);
        doc.setLineWidth(0.6);
        doc.line(MARGIN_X, y + 4.8, MARGIN_X + 38, y + 4.8);
        y += 8;

        for (const item of group) {
          if (y + imgMaxH + 10 > FOOTER_SAFE_Y) {
            doc.addPage();
            y = HEADER_CONTINUATION_Y;
          }
          photoNumber += 1;
          doc.setFillColor(...BRAND_GRAY);
          doc.setDrawColor(...BORDER_GRAY);
          doc.setLineWidth(0.3);
          doc.roundedRect(MARGIN_X, y, CONTENT_W, imgMaxH + 4, 1, 1, 'FD');

          const ratio = Math.min(imgMaxW / item.width, imgMaxH / item.height);
          const drawW = item.width * ratio;
          const drawH = item.height * ratio;
          const imgX = MARGIN_X + (CONTENT_W - drawW) / 2;
          const imgY = y + 2 + (imgMaxH - drawH) / 2;
          const imageFormat = item.dataUrl.startsWith('data:image/png')
            ? 'PNG'
            : item.dataUrl.startsWith('data:image/webp')
              ? 'WEBP'
              : 'JPEG';
          doc.addImage(item.dataUrl, imageFormat, imgX, imgY, drawW, drawH, undefined, 'FAST');

          y = drawTextBlock(
            doc,
            y + imgMaxH + 7,
            `Fotografía ${photoNumber}`,
            item.caption?.trim() || PHOTO_STAGE_LABELS[item.stage]
          );
        }
      }
    }
  }

  // 14 & 15. Recomendaciones técnicas y trabajos pendientes
  const followUpBlocks = [
    ['Recomendaciones técnicas', service.diagnosis.recommendations],
    ['Trabajos pendientes', service.diagnosis.pendingWork],
  ].filter(([, body]) => Boolean(body.trim())) as Array<[string, string]>;
  if (followUpBlocks.length > 0) {
    y += 2;
    y = drawSectionHeading(doc, y, 'Recomendaciones y trabajos pendientes', {
      numberLabel: nextSectionNumber(),
      spaceAfter: 58,
    });
    for (const [heading, body] of followUpBlocks) y = drawTextBlock(doc, y, heading, body);
  }

  // Conformidad del cliente (actas firmadas)
  if (service.clientSignature?.dataUrl) {
    y += 2;
    y = drawSectionHeading(doc, y, 'Conformidad del cliente', {
      numberLabel: nextSectionNumber(),
    });
    y = ensurePdfSpace(doc, y, 42);
    doc.setFillColor(...BRAND_GRAY);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 34, 1.5, 1.5, 'FD');
    try {
      const format = service.clientSignature.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(service.clientSignature.dataUrl, format, MARGIN_X + 4, y + 2.5, 62, 20, undefined, 'FAST');
    } catch {
      // Firma ilegible: se conservan nombre y fecha.
    }
    doc.setTextColor(...BRAND_DARK);
    doc.setFont('Roboto', 'bold');
    doc.setFontSize(8.6);
    doc.text(
      service.clientSignature.signerName
        ? `Aceptado por: ${service.clientSignature.signerName}`
        : 'Aceptado por: ______________________________',
      MARGIN_X + 72,
      y + 10
    );
    doc.setFont('Roboto', 'normal');
    doc.setFontSize(8);
    doc.text(
      `Fecha: ${formatDisplayDate(service.clientSignature.signedAt.slice(0, 10))}`,
      MARGIN_X + 72,
      y + 16.5
    );
    doc.setTextColor(...TEXT_MUTED);
    doc.setFontSize(7.2);
    doc.text('Firma del cliente', MARGIN_X + 4, y + 30.5);
    y += 40;
  }

  // Encabezado de continuación (páginas 2+) y numeración consistente (todas las páginas)
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    if (p > 1) {
      drawContinuationHeader(doc, 'INFORME TÉCNICO DE SERVICIO', service.code);
    }
    drawPdfFooter(
      doc,
      `RiegoPro · Informe técnico ${service.code} · Técnico: ${service.technician}`,
      p,
      totalPages
    );
  }

  return {
    blob: doc.output('blob'),
    fileName: buildPdfFileName(service),
  };
}
