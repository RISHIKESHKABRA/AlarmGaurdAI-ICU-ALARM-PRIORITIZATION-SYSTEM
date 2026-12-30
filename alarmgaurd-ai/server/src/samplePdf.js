/** Builds a tiny one-page PDF from text lines. Used only for the fictional sample reports. */
export function samplePdf(title, lines) {
  const esc = (s) => s.replace(/[\\()]/g, '\\$&');
  const text = [
    'BT /F1 18 Tf 50 780 Td', `(${esc(title)}) Tj`, '/F1 11 Tf 0 -30 Td',
    ...lines.map((l) => `(${esc(l)}) Tj 0 -18 Td`),
    '/F1 10 Tf 0 -20 Td (SAMPLE - fictional data for demonstration only) Tj ET',
  ].join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
