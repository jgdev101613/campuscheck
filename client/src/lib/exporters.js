export const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
export const downloadJson = (obj, name) => download(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }), name);

export function downloadCsv(rows, cols, name) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.map(([, h]) => esc(h)).join(','), ...rows.map((r) => cols.map(([k]) => esc(r[k])).join(','))].join('\n');
  download(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), name);
}

export async function downloadPdf(title, rows, cols, name) {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(18); doc.text(`CampusCheck: ${title}`, 40, 42);
  doc.setFontSize(9); doc.setTextColor(110); doc.text(`Exported ${new Date().toLocaleString()} · ${rows.length} rows`, 40, 58);
  autoTable(doc, { startY: 72, head: [cols.map(([, h]) => h)], body: rows.map((r) => cols.map(([k]) => r[k] ?? '')), styles: { fontSize: 8, cellPadding: 4 }, headStyles: { fillColor: [13, 53, 38] }, alternateRowStyles: { fillColor: [244, 247, 243] }, margin: { left: 40, right: 40 } });
  doc.save(name);
}

export const USER_COLS = [['schoolId', 'School ID'], ['fullName', 'Name'], ['role', 'Role'], ['status', 'Status'], ['level', 'Level'], ['department', 'Department'], ['semester', 'Term'], ['email', 'Email'], ['phone', 'Phone'], ['birthdate', 'Birthdate'], ['guardianName', 'Guardian'], ['guardianPhone', 'Guardian phone'], ['motherName', 'Mother'], ['fatherName', 'Father'], ['address', 'Address']];
export const USER_PDF_COLS = USER_COLS.slice(0, 9);
export const ATT_COLS = [['schoolId', 'School ID'], ['fullName', 'Name'], ['type', 'Type'], ['date', 'Date'], ['time', 'Time']];
export const flatAtt = (rows) => rows.map((a) => ({ ...a, date: new Date(a.timestamp).toLocaleDateString(), time: new Date(a.timestamp).toLocaleTimeString() }));
export const flatUsers = (rows) => rows.map((u) => ({ ...u, birthdate: u.birthdate ? String(u.birthdate).slice(0, 10) : '' }));
