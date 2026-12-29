import { jsPDF } from 'jspdf';
import logoPngDataUrl from '../../public/assets/logo-riegopro-pdf.png?inline';
import oswaldBoldDataUrl from '../assets/pdf-fonts/Oswald-Bold.ttf?inline';
import robotoBoldDataUrl from '../assets/pdf-fonts/Roboto-Bold.ttf?inline';
import robotoRegularDataUrl from '../assets/pdf-fonts/Roboto-Regular.ttf?inline';

export type PdfRgb = [number, number, number];

export const PDF_COLORS = {
  orange: [255, 140, 0] as PdfRgb,
  orangeInk: [178, 94, 0] as PdfRgb,
  orangeDark: [138, 75, 0] as PdfRgb,
  orangeSoft: [255, 241, 223] as PdfRgb,
  orangeBorder: [255, 210, 166] as PdfRgb,
  dark: [38, 38, 38] as PdfRgb,
  surface: [244, 244, 244] as PdfRgb,
  surfaceAlt: [234, 234, 234] as PdfRgb,
  border: [218, 218, 218] as PdfRgb,
  borderStrong: [212, 212, 212] as PdfRgb,
  muted: [92, 92, 92] as PdfRgb,
  rowAlt: [250, 250, 250] as PdfRgb,
  greenSoft: [223, 247, 235] as PdfRgb,
  greenInk: [6, 95, 70] as PdfRgb,
  greenBorder: [167, 243, 208] as PdfRgb,
  redSoft: [254, 226, 226] as PdfRgb,
  redInk: [153, 27, 27] as PdfRgb,
  redBorder: [254, 202, 202] as PdfRgb,
};

export const PDF_LAYOUT = {
  PAGE_W: 210,
  PAGE_H: 297,
  MARGIN_X: 14,
  CONTENT_W: 182,
  HEADER_CONTINUATION_Y: 22,
  FOOTER_SAFE_Y: 279,
} as const;

export const PDF_TABLE_HEAD = {
  fillColor: PDF_COLORS.surface,
  textColor: PDF_COLORS.dark,
  lineColor: PDF_COLORS.border,
  lineWidth: 0.2,
  font: 'Oswald' as const,
  fontStyle: 'bold' as const,
};

export type PdfBadgeTone = 'orange' | 'green' | 'red' | 'neutral';

const BADGE_TONES: Record<PdfBadgeTone, { fill: PdfRgb; text: PdfRgb; border: PdfRgb }> = {
  orange: { fill: PDF_COLORS.orangeSoft, text: PDF_COLORS.orangeDark, border: PDF_COLORS.orangeBorder },
  green: { fill: PDF_COLORS.greenSoft, text: PDF_COLORS.greenInk, border: PDF_COLORS.greenBorder },
  red: { fill: PDF_COLORS.redSoft, text: PDF_COLORS.redInk, border: PDF_COLORS.redBorder },
  neutral: { fill: PDF_COLORS.surfaceAlt, text: PDF_COLORS.dark, border: PDF_COLORS.borderStrong },
};

function dataUrlBase64(dataUrl: string): string {
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

export function registerPdfFonts(doc: jsPDF): void {
  doc.addFileToVFS('Roboto-Regular.ttf', dataUrlBase64(robotoRegularDataUrl));
  doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
  doc.addFileToVFS('Roboto-Bold.ttf', dataUrlBase64(robotoBoldDataUrl));
  doc.addFont('Roboto-Bold.ttf', 'Roboto', 'bold');
  doc.addFileToVFS('Oswald-Bold.ttf', dataUrlBase64(oswaldBoldDataUrl));
  doc.addFont('Oswald-Bold.ttf', 'Oswald', 'bold');
}

export function getLastTableY(doc: jsPDF, fallback: number): number {
  const withAuto = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return withAuto.lastAutoTable?.finalY ?? fallback;
}

export function ensurePdfSpace(doc: jsPDF, y: number, height: number): number {
  if (y + height <= PDF_LAYOUT.FOOTER_SAFE_Y) return y;
  doc.addPage();
  return PDF_LAYOUT.HEADER_CONTINUATION_Y;
}

export interface MainHeaderOptions {
  code: string;
  dateLabel: string;
  badgeLabel: string;
  badgeTone?: PdfBadgeTone;
}

export function drawMainHeader(doc: jsPDF, options: MainHeaderOptions): void {
  const { PAGE_W, MARGIN_X } = PDF_LAYOUT;
  const { code, dateLabel, badgeLabel, badgeTone = 'neutral' } = options;

  // Encabezado claro con borde sutil y un acento naranja fino.
  doc.setFillColor(...PDF_COLORS.surface);
  doc.rect(0, 0, PAGE_W, 34, 'F');
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(0, 34, PAGE_W, 34);
  doc.setFillColor(...PDF_COLORS.orange);
  doc.rect(MARGIN_X, 33.4, 30, 0.8, 'F');

  // El WEBP original se conserva; este PNG RGBA evita la conversión WEBP→JPEG de jsPDF.
  doc.addImage(logoPngDataUrl, 'PNG', MARGIN_X, 9, 15.5, 15.5, 'riegopro-logo');

  doc.setTextColor(...PDF_COLORS.dark);
  doc.setFont('Oswald', 'bold');
  doc.setFontSize(20);
  doc.text('RIEGO', MARGIN_X + 20, 18.5);
  const riegoW = doc.getTextWidth('RIEGO');
  doc.setTextColor(...PDF_COLORS.orangeInk);
  doc.text('PRO', MARGIN_X + 20 + riegoW, 18.5);

  doc.setTextColor(...PDF_COLORS.muted);
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(7.6);
  doc.text('SISTEMAS DE RIEGO · SERVICIO TÉCNICO ESPECIALIZADO', MARGIN_X + 20, 25);

  doc.setTextColor(...PDF_COLORS.dark);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(11.5);
  doc.text(code, PAGE_W - MARGIN_X, 13.5, { align: 'right' });
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.muted);
  doc.text(dateLabel, PAGE_W - MARGIN_X, 19.5, { align: 'right' });

  doc.setFont('Roboto', 'bold');
  doc.setFontSize(6.8);
  const badgeW = Math.max(24, doc.getTextWidth(badgeLabel) + 9);
  const badgeX = PAGE_W - MARGIN_X - badgeW;
  const tone = BADGE_TONES[badgeTone];
  doc.setFillColor(...tone.fill);
  doc.setDrawColor(...tone.border);
  doc.setLineWidth(0.2);
  doc.roundedRect(badgeX, 23, badgeW, 5.5, 1, 1, 'FD');
  doc.setTextColor(...tone.text);
  doc.text(badgeLabel, badgeX + badgeW / 2, 26.7, { align: 'center' });
}

export function drawContinuationHeader(doc: jsPDF, documentLabel: string, code: string): void {
  const { PAGE_W, MARGIN_X } = PDF_LAYOUT;

  doc.setFillColor(...PDF_COLORS.surface);
  doc.rect(0, 0, PAGE_W, 12, 'F');
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(0, 12, PAGE_W, 12);
  doc.setFillColor(...PDF_COLORS.orange);
  doc.rect(MARGIN_X, 11.4, 22, 0.8, 'F');

  doc.addImage(logoPngDataUrl, 'PNG', MARGIN_X, 2.5, 7.5, 7.5, 'riegopro-logo');
  doc.setFont('Oswald', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...PDF_COLORS.dark);
  doc.text('RIEGO', MARGIN_X + 9.5, 8);
  const riegoW = doc.getTextWidth('RIEGO');
  doc.setTextColor(...PDF_COLORS.orangeInk);
  doc.text('PRO', MARGIN_X + 9.5 + riegoW, 8);

  doc.setTextColor(...PDF_COLORS.muted);
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(7.6);
  doc.text(`${documentLabel} · ${code}`, PAGE_W - MARGIN_X, 8, { align: 'right' });
}

export interface SectionHeadingOptions {
  numberLabel?: string;
  spaceAfter?: number;
}

export function drawSectionHeading(
  doc: jsPDF,
  y: number,
  title: string,
  options: SectionHeadingOptions = {}
): number {
  const { MARGIN_X, CONTENT_W } = PDF_LAYOUT;
  const { numberLabel, spaceAfter = 16 } = options;
  const cursorY = ensurePdfSpace(doc, y, spaceAfter);

  doc.setFillColor(...PDF_COLORS.surface);
  doc.rect(MARGIN_X, cursorY, CONTENT_W, 6.2, 'F');
  doc.setFillColor(...PDF_COLORS.orange);
  doc.rect(MARGIN_X, cursorY, 2.4, 6.2, 'F');
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.2);
  doc.line(MARGIN_X, cursorY + 6.2, MARGIN_X + CONTENT_W, cursorY + 6.2);

  doc.setTextColor(...PDF_COLORS.dark);
  doc.setFont('Oswald', 'bold');
  doc.setFontSize(9.5);
  const fullTitle = numberLabel ? `${numberLabel}  ${title.toUpperCase()}` : title.toUpperCase();
  doc.text(fullTitle, MARGIN_X + 5.5, cursorY + 4.3);

  return cursorY + 9;
}

export function drawPdfFooter(
  doc: jsPDF,
  leftText: string,
  page: number,
  totalPages: number
): void {
  const { PAGE_W, PAGE_H, MARGIN_X } = PDF_LAYOUT;

  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X, PAGE_H - 12, PAGE_W - MARGIN_X, PAGE_H - 12);

  doc.setTextColor(...PDF_COLORS.muted);
  doc.setFont('Roboto', 'normal');
  doc.setFontSize(8);
  doc.text(leftText, MARGIN_X, PAGE_H - 7.5);

  doc.setTextColor(...PDF_COLORS.dark);
  doc.setFont('Roboto', 'bold');
  doc.setFontSize(8);
  doc.text(`Página ${page} de ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 7.5, {
    align: 'right',
  });
}
