import { BRAND } from './brand.js';
import { fmtDate } from './format.js';

/** Builds the A4 medical certificate. Always marked SAMPLE while cert.demo is true. */
export async function certificatePdf(c) {
  const { jsPDF, GState } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const navy = [11, 35, 71], grey = [81, 99, 125], line = [200, 214, 229];
  const L = 20, R = 190;
  // The built-in PDF fonts cover Latin characters only.
  const t = (s) => String(s ?? '').normalize('NFKD').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\xff\n]/g, '');

  // Header with logo placeholder
  doc.setFillColor(...navy).rect(0, 0, 210, 38, 'F');
  doc.setDrawColor(255).setLineDashPattern([1.2, 1.2], 0).setLineWidth(0.3).roundedRect(L, 9, 20, 20, 2, 2, 'S').setLineDashPattern([], 0);
  doc.setTextColor(255).setFontSize(7).text(['HOSPITAL', 'LOGO'], L + 10, 18, { align: 'center' });
  doc.setFont('helvetica', 'bold').setFontSize(18).text(doc.splitTextToSize(t(c.hospital), 140).slice(0, 1), L + 27, 18);
  doc.setFont('helvetica', 'normal').setFontSize(9.5).text(`Issued through ${BRAND.name}. ${BRAND.tagline}`, L + 27, 25);

  doc.setTextColor(...navy).setFont('helvetica', 'bold').setFontSize(17).text('Medical Certificate', 105, 53, { align: 'center' });
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(...grey);
  doc.text(`Certificate no. ${c.id}`, L, 63).text(`Date of issue: ${fmtDate(c.issuedAt)}`, R, 63, { align: 'right' });
  doc.setDrawColor(...line).line(L, 67, R, 67);

  let y = 76;
  const row = (label, value) => {
    const lines = doc.splitTextToSize(t(value) || '-', 112);
    doc.setFontSize(10.5).setTextColor(...grey).text(label, L, y);
    doc.setTextColor(20).text(lines, 76, y);
    y += Math.max(1, lines.length) * 5.2 + 3.6;
  };
  row('Patient name', c.patientName);
  row('Patient ID', c.patientId);
  row('Date of birth / Gender', `${fmtDate(c.patientDob)} / ${c.patientGender}`);
  row('Date of examination', fmtDate(c.examinationDate));
  row('Diagnosis / findings', c.findings);
  row('Recommended rest', `${c.restDays} day${c.restDays > 1 ? 's' : ''}, from ${fmtDate(c.restFrom)} to ${fmtDate(c.restTo)}`);
  if (c.remarks) row('Remarks', c.remarks);
  y += 2;
  const body = doc.splitTextToSize(t(`This is to certify that ${c.patientName} (${c.patientId}) was examined on ${fmtDate(c.examinationDate)} and is advised rest for the period stated above.`), 170);
  doc.setTextColor(20).text(body, L, y);
  y = Math.max(y + body.length * 5.2 + 14, 205);
  if (y > 235) { doc.addPage(); y = 40; }

  // Signature and stamp areas
  doc.setDrawColor(...line).setLineDashPattern([1.5, 1.5], 0).roundedRect(L, y, 50, 32, 2, 2, 'S').setLineDashPattern([], 0);
  doc.setFontSize(8.5).setTextColor(...grey).text('Hospital stamp', L + 25, y + 17, { align: 'center' });
  doc.setDrawColor(...navy).line(120, y + 14, R, y + 14);
  doc.text("Doctor's signature", 120, y + 18.5);
  doc.setTextColor(20).setFont('helvetica', 'bold').setFontSize(11).text(t(c.doctorName), 120, y + 25);
  doc.setFont('helvetica', 'normal').setFontSize(9.5).text([t(c.specialization), `Reg. no. ${t(c.registrationNo)}`], 120, y + 30);

  if (c.demo) {
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p).saveGraphicsState().setGState(new GState({ opacity: 0.13 }));
      doc.setFont('helvetica', 'bold').setFontSize(110).setTextColor(211, 38, 28).text('SAMPLE', 48, 205, { angle: 48 });
      doc.restoreGraphicsState();
      doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(211, 38, 28).text('SAMPLE / DEMO CERTIFICATE. Not valid for medical, legal or employment use.', 105, 288, { align: 'center' });
    }
  }
  return doc;
}

export async function downloadCertificate(c) { (await certificatePdf(c)).save(`${c.id}-SAMPLE.pdf`); }

/** Opens the PDF in a new tab with the print window. */
export async function printCertificate(c) {
  const tab = window.open('', '_blank');
  const doc = await certificatePdf(c);
  doc.autoPrint();
  if (!tab) throw new Error('Allow pop-ups for this site to print, or download the PDF.');
  tab.location = doc.output('bloburl');
}
