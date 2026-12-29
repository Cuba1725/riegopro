import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import logoPngDataUrl from '../../public/assets/logo-riegopro-pdf.png?inline';
import oswaldBoldDataUrl from '../assets/pdf-fonts/Oswald-Bold.ttf?inline';
import robotoBoldDataUrl from '../assets/pdf-fonts/Roboto-Bold.ttf?inline';
import robotoRegularDataUrl from '../assets/pdf-fonts/Roboto-Regular.ttf?inline';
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
const LINE_HEIGHT = 4.5;

function ensurePageSpace(doc: jsPDF, y: number, height: number): number {
  if (y + height <= FOOTER_SAFE_Y) return y;
  doc.addPage();
  return HEADER_CONTINUATION_Y;
}

function dataUrlBase64(dataUrl: string): string {
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

function registerPdfFonts(doc: jsPDF) {
  doc.addFileToVFS('Roboto-Regular.ttf', dataUrlBase64(robotoRegularDataUrl));
  doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
  doc.addFileToVFS('Roboto-Bold.ttf', dataUrlBase64(robotoBoldDataUrl));
  doc.addFont('Roboto-Bold.ttf', 'Roboto', 'bold');
  doc.addFileToVFS('Oswald-Bold.ttf', dataUrlBase64(oswaldBoldDataUrl));
  doc.addFont('Oswald-Bold.ttf', 'Oswald', 'bold');
}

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

function drawMainHeader(doc: jsPDF, service: ServiceRecord) {
  // Bloque principal oscuro
  doc.setFillColor(...BRAND_DARK);
  doc.rect(0, 0, PAGE_W, 34, 'F');

  // Barra inferior naranja de identidad
  doc.setFillColor(...BRAND_ORANGE);
  doc.rect(0, 34, PAGE_W, 2.5, 'F');

  // El WEBP original se conserva; este PNG RGBA evita la conversión WEBP→JPEG de jsPDF.
  doc.addImage(logoPngDataUrl, 'PNG', MARGIN_X, 9, 15.5, 15.5, 'riegopro-logo');

  doc.setTextColor(...WHITE);
  doc.setFont('Oswald', 'bold');
  doc.setFontSize(20);
  doc.text('RIEGO', MARGIN_X + 20, 18.5);
  const riegoW = doc.getTextWidth('RIEGO');
  doc.setTextColor(...BRAND_ORANGE);
  doc.text('PRO', MARGIN_X + 20 + riegoW, 18.5);

  doc.setTextColor(215, 215, 215);
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(7.6);
  doc.text('SISTEMAS DE RIEGO · SERVICIO TÉCNICO ESPECIALIZADO', MARGIN_X + 20, 25);

  // Bloque derecho: código y estado
  doc.setTextColor(...WHITE);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(11.5);
  doc.text(service.code, PAGE_W - MARGIN_X, 13.5, { align: 'right' });

  doc.setFont('Roboto', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(220, 220, 220);
  doc.text(`Fecha: ${formatDisplayDate(service.date)}`, PAGE_W - MARGIN_X, 19.5, { align: 'right' });

  const badgeLabel = service.status === 'finalizado' ? 'FINALIZADO' : 'BORRADOR';
  const badgeW = 28;
  const badgeX = PAGE_W - MARGIN_X - badgeW;
  const badgeColor: [number, number, number] =
    service.status === 'finalizado' ? BRAND_ORANGE : [92, 92, 92];
  doc.setFillColor(...badgeColor);
  doc.roundedRect(badgeX, 23, badgeW, 5.5, 1, 1, 'F');
  doc.setTextColor(...(service.status === 'finalizado' ? BRAND_DARK : WHITE));
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(6.8);
  doc.text(badgeLabel, badgeX + badgeW / 2, 26.7, { align: 'center' });
}

function drawContinuationHeader(doc: jsPDF, service: ServiceRecord) {
  doc.setFillColor(...BRAND_DARK);
  doc.rect(0, 0, PAGE_W, 12, 'F');
  doc.setFillColor(...BRAND_ORANGE);
  doc.rect(0, 12, PAGE_W, 1.5, 'F');

  doc.setTextColor(...WHITE);
  doc.setFont('Oswald', 'bold');
  doc.setFontSize(8.8);
  doc.addImage(logoPngDataUrl, 'PNG', MARGIN_X, 2.5, 7.5, 7.5, 'riegopro-logo');
  doc.setFont('Oswald', 'bold');
  doc.text('RIEGOPRO', MARGIN_X + 9.5, 8);

  doc.setTextColor(215, 215, 215);
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(7.6);
  doc.text(
    `INFORME TÉCNICO DE SERVICIO · ${service.code}`,
    PAGE_W - MARGIN_X,
    8,
    { align: 'right' }
  );
}

function drawSectionHeading(
  doc: jsPDF,
  y: number,
  title: string,
  numberLabel?: string,
  spaceAfter = 38
): number {
  let cursorY = y;
  if (cursorY + spaceAfter > FOOTER_SAFE_Y) {
    doc.addPage();
    cursorY = HEADER_CONTINUATION_Y;
  }

  doc.setFillColor(...BRAND_ORANGE);
  doc.rect(MARGIN_X, cursorY, 3, 6.2, 'F');

  doc.setFillColor(...BRAND_GRAY);
  doc.rect(MARGIN_X + 3, cursorY, CONTENT_W - 3, 6.2, 'F');

  doc.setTextColor(...BRAND_DARK);
  doc.setFont('Oswald', 'bold');
  doc.setFontSize(9.5);
  const fullTitle = numberLabel ? `${numberLabel}  ${title.toUpperCase()}` : title.toUpperCase();
  doc.text(fullTitle, MARGIN_X + 5.5, cursorY + 4.3);

  return cursorY + 9;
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

    doc.setFillColor(...WHITE);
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

function getLastTableY(doc: jsPDF, fallback: number): number {
  const withAuto = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return withAuto.lastAutoTable?.finalY ?? fallback;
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
  drawMainHeader(doc, service);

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
  doc.setFillColor(...BRAND_DARK);
  doc.roundedRect(PAGE_W - MARGIN_X - wtWidth, y - 5.2, wtWidth, 7, 1, 1, 'F');
  doc.setTextColor(...BRAND_ORANGE);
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
    headStyles: { fillColor: BRAND_DARK, textColor: WHITE, font: 'Oswald', fontStyle: 'bold', fontSize: 8 },
    columnStyles: { 0: { cellWidth: 34, fontStyle: 'bold', textColor: BRAND_ORANGE }, 1: { cellWidth: CONTENT_W - 34 } },
    didParseCell: (data) => {
      if (data.section !== 'body' || data.column.index !== 1) return;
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

    y = ensurePageSpace(doc, y, 32);
    metricItems.forEach((m, i) => {
      const mx = MARGIN_X + i * metricW;
      doc.setFillColor(...WHITE);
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

    y = drawSectionHeading(doc, y, 'Checklist técnico de revisión', nextSectionNumber(), 48);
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
      headStyles: {
        fillColor: BRAND_DARK,
        textColor: WHITE,
        font: 'Oswald',
        fontStyle: 'bold',
        fontSize: 8.2,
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
      headStyles: {
        fillColor: BRAND_DARK,
        textColor: WHITE,
        font: 'Oswald',
        fontStyle: 'bold',
        fontSize: 7.1,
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

  // Diagnóstico: renderizar solo los bloques incluidos y con texto.
  const diagnosisBlocks = [
    ['Diagnóstico general', service.diagnosis.general],
    ['Problemas detectados', service.diagnosis.problemsDetected],
    ['Reparaciones realizadas', service.diagnosis.repairsPerformed],
  ].filter(([, body]) => Boolean(body.trim())) as Array<[string, string]>;
  if (diagnosisBlocks.length > 0) {
    y += 2;
    y = drawSectionHeading(doc, y, 'Diagnóstico y reparaciones', nextSectionNumber(), 58);
    for (const [heading, body] of diagnosisBlocks) y = drawTextBlock(doc, y, heading, body);
  }

  // 12. Materiales utilizados
  if (service.materials.length > 0) {
    y += 2;
    y = drawSectionHeading(doc, y, 'Materiales utilizados', nextSectionNumber());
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
      headStyles: {
        fillColor: BRAND_DARK,
        textColor: WHITE,
        font: 'Oswald',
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
    // Preparar las fotos de a una reduce el pico de memoria en informes con muchas imágenes.
    const prepared: Array<NonNullable<Awaited<ReturnType<typeof preparePhotoData>>>> = [];
    for (const photo of photos) {
      const item = await preparePhotoData(photo);
      if (item) prepared.push(item);
    }

    if (prepared.length > 0) {
      y += 2;
      y = drawSectionHeading(doc, y, 'Registro fotográfico', nextSectionNumber(), 82);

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
          doc.setFillColor(...WHITE);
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
    y = drawSectionHeading(
      doc,
      y,
      'Recomendaciones y trabajos pendientes',
      nextSectionNumber(),
      58
    );
    for (const [heading, body] of followUpBlocks) y = drawTextBlock(doc, y, heading, body);
  }

  // Conformidad del cliente (actas firmadas)
  if (service.clientSignature?.dataUrl) {
    y += 2;
    y = drawSectionHeading(doc, y, 'Conformidad del cliente', nextSectionNumber());
    y = ensurePageSpace(doc, y, 42);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 34, 1.5, 1.5, 'S');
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
      drawContinuationHeader(doc, service);
    }

    // Pie de página
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.line(MARGIN_X, PAGE_H - 12, PAGE_W - MARGIN_X, PAGE_H - 12);

    doc.setTextColor(...TEXT_MUTED);
    doc.setFont('Roboto', 'normal');
    doc.setFontSize(8);
    doc.text(
      `RiegoPro · Informe técnico ${service.code} · Técnico: ${service.technician}`,
      MARGIN_X,
      PAGE_H - 7.5
    );

    doc.setTextColor(...BRAND_DARK);
    doc.setFont('Roboto', 'bold');
    doc.setFontSize(8);
    doc.text(`Página ${p} de ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 7.5, {
      align: 'right',
    });
  }

  return {
    blob: doc.output('blob'),
    fileName: buildPdfFileName(service),
  };
}
