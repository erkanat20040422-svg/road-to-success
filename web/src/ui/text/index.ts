// Текст в окнах игры: ширины глифов, перенос, страницы, подсчёт слов.
export { FALLBACK_WIDTH, LINE_H, glyphWidth, glyphWidths, hasGlyph, measure } from './measure';
export { layoutText, paginate, wrapText, type TextLine } from './wrap';
export { words } from './words';
export { useZoneWidth, zoneWidth } from './zoneWidth';
export { MarkDown, MarkRight } from './markers';
