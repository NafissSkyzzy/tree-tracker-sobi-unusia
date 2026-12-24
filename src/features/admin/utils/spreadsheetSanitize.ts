// Spreadsheet & RFC 4180 CSV sanitization helpers for admin exports.
// Contains cell-level utilities only; CSV/Excel file generation belongs to Stage 2.

export const CSV_UTF8_BOM = '\uFEFF'

export type CsvCellValue = string | number | boolean | null | undefined

export interface EscapeCsvFieldOptions {
  /** Wrap the field in double quotes even when it has no comma, quote, or newline (useful for NIM/tracking codes). */
  forceQuote?: boolean | undefined
  /** Prefix spreadsheet formula triggers (=, +, -, @, tab, CR) with a single quote. Defaults to true. */
  sanitizeFormula?: boolean | undefined
}

export interface SpreadsheetTextCell {
  value: string
  /** Excel text number format code so leading zeros remain intact without formula wrappers. */
  numberFormat: '@'
  isText: true
}

// Neutralizes values that spreadsheet apps (Excel, Calc, Sheets) may evaluate as formulas.
// Matches leading =, +, -, @, tab, CR, or ASCII/Unicode whitespace followed by =, +, -, @.
const FORMULA_TRIGGER_PATTERN = /^(?:[=+\-@\t\r]|\s+[=+\-@])/
const CSV_NEEDS_QUOTE_PATTERN = /[",\r\n]/

export function isFormulaInjectionRisk(value: string): boolean {
  return FORMULA_TRIGGER_PATTERN.test(value)
}

/**
 * Neutralizes potential CSV/Excel formula injection on string values.
 * Non-trigger text (including Indonesian Unicode characters and leading-zero codes like "0012345")
 * is returned unchanged.
 */
export function neutralizeFormulaInjection(value: string): string {
  if (value.length === 0) return value
  return isFormulaInjectionRisk(value) ? `'${value}` : value
}

/**
 * Sanitizes a text value for spreadsheet cells (e.g., fullName, notes, NIM, trackingCode).
 * Null/undefined become an empty string; formula triggers are neutralized with a leading apostrophe.
 */
export function sanitizeSpreadsheetText(value: string | null | undefined): string {
  if (value === null || value === undefined) return ''
  return neutralizeFormulaInjection(String(value))
}

/**
 * Prepares text identifiers such as NIM or tracking code for ExcelJS-style cells.
 * Keeps leading zeros verbatim using text format '@' instead of formula wrappers like ="0123".
 */
export function formatSpreadsheetTextCell(
  value: string | null | undefined,
): SpreadsheetTextCell {
  return {
    value: sanitizeSpreadsheetText(value),
    numberFormat: '@',
    isText: true,
  }
}

/**
 * Escapes a single cell value according to RFC 4180.
 * - Finite numbers (including negative GPS coordinates like -6.208763) stay unprefixed numbers.
 * - Booleans emit TRUE/FALSE.
 * - null/undefined/NaN/Infinity emit an empty string.
 * - Strings undergo formula-injection neutralization by default, with quotes doubled and
 *   values containing comma, double-quote, CR, or LF wrapped in double quotes.
 */
export function escapeCsvField(
  value: CsvCellValue,
  options: EscapeCsvFieldOptions = {},
): string {
  if (value === null || value === undefined) {
    return ''
  }

  let serialized: string
  if (typeof value === 'boolean') {
    serialized = value ? 'TRUE' : 'FALSE'
  } else if (typeof value === 'number') {
    serialized = Number.isFinite(value) ? String(value) : ''
  } else {
    const sanitizeFormula = options.sanitizeFormula !== false
    serialized = sanitizeFormula ? neutralizeFormulaInjection(value) : value
  }

  if (serialized.length === 0) {
    return options.forceQuote ? '""' : ''
  }

  const mustQuote = Boolean(options.forceQuote) || CSV_NEEDS_QUOTE_PATTERN.test(serialized)
  if (!mustQuote) {
    return serialized
  }

  return `"${serialized.replaceAll('"', '""')}"`
}

/**
 * Formats a string identifier (such as NIM with leading zeros or tracking code) as a
 * quoted RFC 4180 CSV text field without introducing spreadsheet formulas.
 */
export function escapeCsvTextIdentifier(value: string | null | undefined): string {
  if (value === null || value === undefined || value.length === 0) {
    return ''
  }
  return escapeCsvField(value, { forceQuote: true, sanitizeFormula: true })
}

/** Prepends the UTF-8 BOM idempotently so Excel renders Indonesian/Unicode text correctly. */
export function withUtf8Bom(csvContent: string): string {
  return csvContent.startsWith(CSV_UTF8_BOM) ? csvContent : `${CSV_UTF8_BOM}${csvContent}`
}
