/**
 * CSV download, shared by every screen that offers one.
 *
 * Lifted out of SurveyRecords.jsx when the restoration export became a third
 * caller. The escaping and the BOM are the parts worth having in one place: a
 * second copy that quotes differently produces files that open correctly in
 * one screen's export and corrupt in another's, which is exactly the sort of
 * drift nobody notices until an admin opens the wrong one.
 */

/** Quote a value only when it needs it, doubling any quotes inside. */
export function escapeCsv(v) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Build a CSV from headers + rows and hand it to the browser as a download.
 *
 * The leading BOM is deliberate: without it Excel reads the file as the local
 * codepage and every ₹ and Assamese name opens as garbled text.
 */
export function downloadCsv(filename, headers, rows) {
  const lines = [headers.map(escapeCsv).join(','), ...rows.map((row) => row.map(escapeCsv).join(','))];
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
