import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

export interface PrintableReportDocument {
  filenameBase: string;
  libraryName: string;
  libraryCode: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  reportTitle: string;
  subtitle: string;
  generatedDate: string;
  kpis: { label: string; value: string }[];
  headers: string[];
  rows: string[][];
  emptyMessage?: string;
}

export interface PrintableMemberCardDocument {
  filenameBase: string;
  libraryName: string;
  libraryCode: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  memberCode: string;
  fullName: string;
  department: string;
  semester?: string;
  currentSession?: string;
  email: string;
  phone: string;
  registrationDate: string;
  status: string;
  activeBorrowed: number;
  maxBooks: number;
  totalBorrowed: number;
  outstandingDues: string;
  borrowingDurationDays: number;
  fineRateDisplay: string;
  generatedDate: string;
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * jsPDF built-in Helvetica does not include the Unicode Taka glyph (৳).
 * Replace ৳ with "BDT " in PDF exports so every amount prints cleanly.
 */
function pdfSafeText(text: string): string {
  return String(text ?? '')
    .replace(/৳\s*/g, 'BDT ')
    .replace(/—/g, '-')
    .replace(/·/g, '|')
    .replace(/•/g, '*');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function mountAndPrintHtml(innerHtml: string): void {
  const existing = document.getElementById('pub-print-sheet');
  if (existing) existing.remove();

  const sheet = document.createElement('div');
  sheet.id = 'pub-print-sheet';
  sheet.innerHTML = innerHtml;
  document.body.appendChild(sheet);
  document.body.classList.add('pub-printing-sheet');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove('pub-printing-sheet');
    const el = document.getElementById('pub-print-sheet');
    if (el) el.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  // Allow layout to settle before opening the print dialog
  setTimeout(() => {
    try {
      window.print();
    } finally {
      // Fallback cleanup in environments where afterprint does not fire
      setTimeout(cleanup, 1200);
    }
  }, 60);
}

export function printReportDocument(docData: PrintableReportDocument): void {
  const kpiCardsHtml = docData.kpis
    .map(
      (kpi) => `
      <div class="pub-print-kpi">
        <div class="pub-print-kpi-label">${escapeHtml(kpi.label)}</div>
        <div class="pub-print-kpi-value">${escapeHtml(kpi.value)}</div>
      </div>`
    )
    .join('');

  const tableHtml =
    docData.rows.length === 0
      ? `<div class="pub-print-empty">${escapeHtml(
          docData.emptyMessage || 'No records found for the selected criteria.'
        )}</div>`
      : `
      <table class="pub-print-table">
        <thead>
          <tr>
            ${docData.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${docData.rows
            .map(
              (row) =>
                `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
            )
            .join('')}
        </tbody>
      </table>`;

  const html = `
    <div class="pub-print-page">
      <header class="pub-print-header">
        <div>
          <div class="pub-print-brand">${escapeHtml(docData.libraryName)}</div>
          <div class="pub-print-submeta">${escapeHtml(docData.address)}</div>
          <div class="pub-print-submeta">Phone: ${escapeHtml(docData.contactPhone)} &nbsp;|&nbsp; Email: ${escapeHtml(docData.contactEmail)}</div>
        </div>
        <div class="pub-print-badge-col">
          <div class="pub-print-code">${escapeHtml(docData.libraryCode)}</div>
          <div class="pub-print-date">Generated: ${escapeHtml(docData.generatedDate)}</div>
        </div>
      </header>

      <section class="pub-print-title-band">
        <h1>${escapeHtml(docData.reportTitle)}</h1>
        <p>${escapeHtml(docData.subtitle)}</p>
      </section>

      ${
        docData.kpis.length > 0
          ? `<section class="pub-print-kpis">${kpiCardsHtml}</section>`
          : ''
      }

      <section class="pub-print-body">
        ${tableHtml}
      </section>

      <footer class="pub-print-footer">
        <div>
          <div class="pub-print-sig-line"></div>
          <div class="pub-print-sig-label">Authorized Librarian Signature</div>
        </div>
        <div class="pub-print-footer-note">
          ${escapeHtml(docData.libraryName)} · Official System Report · Total Records: ${docData.rows.length}
        </div>
      </footer>
    </div>
  `;

  mountAndPrintHtml(html);
}

export function exportReportToPDF(docData: PrintableReportDocument): void {
  const isWide = docData.headers.length >= 7;
  const pdf = new jsPDF({
    orientation: isWide ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;

  // Branded Header Bar
  pdf.setFillColor(79, 70, 229);
  pdf.rect(0, 0, pageWidth, 28, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.text(pdfSafeText(docData.libraryName), margin, 12);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(pdfSafeText(docData.address), margin, 18);
  pdf.text(
    pdfSafeText(`Phone: ${docData.contactPhone}  |  Email: ${docData.contactEmail}`),
    margin,
    23
  );

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text(pdfSafeText(docData.libraryCode), pageWidth - margin, 12, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(
    pdfSafeText(`Generated: ${docData.generatedDate}`),
    pageWidth - margin,
    18,
    { align: 'right' }
  );

  // Report Title Section
  let cursorY = 38;
  pdf.setTextColor(30, 41, 59);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(pdfSafeText(docData.reportTitle), margin, cursorY);

  cursorY += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(pdfSafeText(docData.subtitle), margin, cursorY);

  // KPI Strip
  if (docData.kpis.length > 0) {
    cursorY += 6;
    const gap = 3;
    const usableW = pageWidth - margin * 2;
    const boxW = (usableW - gap * (docData.kpis.length - 1)) / docData.kpis.length;
    const boxH = 16;

    docData.kpis.forEach((kpi, idx) => {
      const x = margin + idx * (boxW + gap);
      pdf.setFillColor(248, 250, 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.roundedRect(x, cursorY, boxW, boxH, 2, 2, 'FD');

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(pdfSafeText(kpi.label), x + 3, cursorY + 5.5);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(11);
      pdf.setTextColor(30, 41, 59);
      pdf.text(pdfSafeText(kpi.value), x + 3, cursorY + 12.5);
    });
    cursorY += boxH + 6;
  } else {
    cursorY += 6;
  }

  // Data Table
  if (docData.rows.length === 0) {
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(10);
    pdf.setTextColor(100, 116, 139);
    pdf.text(
      pdfSafeText(docData.emptyMessage || 'No records found for this report.'),
      margin,
      cursorY + 6
    );
  } else {
    autoTable(pdf, {
      startY: cursorY,
      margin: { left: margin, right: margin, bottom: 22 },
      head: [docData.headers.map(pdfSafeText)],
      body: docData.rows.map((r) => r.map(pdfSafeText)),
      theme: 'grid',
      headStyles: {
        fillColor: [79, 70, 229],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
        cellPadding: 3,
      },
      bodyStyles: {
        textColor: [30, 41, 59],
        fontSize: 8,
        cellPadding: 2.8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      styles: {
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        overflow: 'linebreak',
      },
      didDrawPage: () => {
        const pageNumber = pdf.getCurrentPageInfo().pageNumber;
        pdf.setDrawColor(226, 232, 240);
        pdf.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text(
          pdfSafeText(`${docData.libraryName} (${docData.libraryCode}) - Official Report`),
          margin,
          pageHeight - 9
        );
        pdf.text(`Page ${pageNumber}`, pageWidth - margin, pageHeight - 9, {
          align: 'right',
        });
      },
    });
  }

  // Signature block on final page if space permits
  const finalY =
    (pdf as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ??
    cursorY + 14;
  if (finalY + 24 < pageHeight - 16) {
    const sigY = finalY + 18;
    pdf.setDrawColor(148, 163, 184);
    pdf.line(margin, sigY, margin + 52, sigY);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    pdf.text('Authorized Librarian Signature', margin, sigY + 4.5);
  }

  pdf.save(`${docData.filenameBase}.pdf`);
}

const DOCX_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: 'CBD5E1',
};

export async function exportReportToDOCX(docData: PrintableReportDocument): Promise<void> {
  const children: (Paragraph | Table)[] = [
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: docData.libraryName,
          bold: true,
          size: 32,
          color: '4F46E5',
          font: 'Calibri',
        }),
        new TextRun({
          text: `   (${docData.libraryCode})`,
          size: 20,
          color: '64748B',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: `${docData.address}  |  Phone: ${docData.contactPhone}  |  Email: ${docData.contactEmail}`,
          size: 18,
          color: '475569',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 140, after: 40 },
      border: {
        top: { style: BorderStyle.SINGLE, size: 10, color: '4F46E5' },
      },
      children: [
        new TextRun({
          text: docData.reportTitle,
          bold: true,
          size: 28,
          color: '1E293B',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: `${docData.subtitle}   ·   Generated: ${docData.generatedDate}`,
          size: 19,
          color: '64748B',
          font: 'Calibri',
        }),
      ],
    }),
  ];

  // KPI Summary Table
  if (docData.kpis.length > 0) {
    const kpiRow = new TableRow({
      children: docData.kpis.map(
        (kpi) =>
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: 'F1F5F9', color: 'auto' },
            margins: { top: 100, bottom: 100, left: 120, right: 120 },
            borders: {
              top: DOCX_BORDER,
              bottom: DOCX_BORDER,
              left: DOCX_BORDER,
              right: DOCX_BORDER,
            },
            children: [
              new Paragraph({
                spacing: { after: 30 },
                children: [
                  new TextRun({
                    text: kpi.label,
                    size: 17,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: kpi.value,
                    bold: true,
                    size: 24,
                    color: '1E293B',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          })
      ),
    });

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [kpiRow],
      }),
      new Paragraph({ spacing: { after: 180 }, children: [] })
    );
  }

  // Data Table
  if (docData.rows.length === 0) {
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 200 },
        children: [
          new TextRun({
            text: docData.emptyMessage || 'No records found for this report.',
            italics: true,
            size: 20,
            color: '64748B',
            font: 'Calibri',
          }),
        ],
      })
    );
  } else {
    const headerRow = new TableRow({
      tableHeader: true,
      children: docData.headers.map(
        (h) =>
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: '4F46E5', color: 'auto' },
            margins: { top: 90, bottom: 90, left: 100, right: 100 },
            borders: {
              top: DOCX_BORDER,
              bottom: DOCX_BORDER,
              left: DOCX_BORDER,
              right: DOCX_BORDER,
            },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: h,
                    bold: true,
                    size: 18,
                    color: 'FFFFFF',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          })
      ),
    });

    const dataRows = docData.rows.map(
      (row, rIdx) =>
        new TableRow({
          children: row.map(
            (cell) =>
              new TableCell({
                shading:
                  rIdx % 2 === 1
                    ? { type: ShadingType.CLEAR, fill: 'F8FAFC', color: 'auto' }
                    : undefined,
                margins: { top: 80, bottom: 80, left: 100, right: 100 },
                borders: {
                  top: DOCX_BORDER,
                  bottom: DOCX_BORDER,
                  left: DOCX_BORDER,
                  right: DOCX_BORDER,
                },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: cell,
                        size: 18,
                        color: '1E293B',
                        font: 'Calibri',
                      }),
                    ],
                  }),
                ],
              })
          ),
        })
    );

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [headerRow, ...dataRows],
      })
    );
  }

  // Signature & Footer
  children.push(
    new Paragraph({
      spacing: { before: 420, after: 40 },
      children: [
        new TextRun({
          text: '____________________________________',
          color: '94A3B8',
          size: 18,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: `Authorized Librarian Signature  |  ${docData.libraryName}  |  Total Records: ${docData.rows.length}`,
          size: 17,
          color: '64748B',
          font: 'Calibri',
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `${docData.filenameBase}.docx`);
}

export function printMemberCardDocument(card: PrintableMemberCardDocument): void {
  const html = `
    <div class="pub-print-page">
      <header class="pub-print-header">
        <div>
          <div class="pub-print-brand">${escapeHtml(card.libraryName)}</div>
          <div class="pub-print-submeta">${escapeHtml(card.address)}</div>
          <div class="pub-print-submeta">Phone: ${escapeHtml(card.contactPhone)} &nbsp;|&nbsp; Email: ${escapeHtml(card.contactEmail)}</div>
        </div>
        <div class="pub-print-badge-col">
          <div class="pub-print-code">${escapeHtml(card.libraryCode)}</div>
          <div class="pub-print-date">Issued: ${escapeHtml(card.generatedDate)}</div>
        </div>
      </header>

      <div class="pub-print-card-wrap">
        <div class="pub-print-id-card">
          <div class="pub-print-id-top">
            <div>
              <div class="pub-print-id-org">${escapeHtml(card.libraryName)}</div>
              <div class="pub-print-id-sub">OFFICIAL DIGITAL LIBRARY MEMBER CARD</div>
            </div>
            <div class="pub-print-id-code">${escapeHtml(card.libraryCode)}</div>
          </div>

          <div class="pub-print-id-mid">
            <div class="pub-print-id-label">Member ID</div>
            <div class="pub-print-id-number">${escapeHtml(card.memberCode)}</div>
            <div class="pub-print-id-name">${escapeHtml(card.fullName)}</div>
            <div class="pub-print-id-dept">${escapeHtml(
              [
                card.department,
                card.semester ? `Semester: ${card.semester}` : null,
                card.currentSession ? `Session: ${card.currentSession}` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            )}</div>
          </div>

          <div class="pub-print-id-bottom">
            <div>
              <div class="pub-print-id-label">Member Since</div>
              <div class="pub-print-id-val">${escapeHtml(card.registrationDate)}</div>
            </div>
            <div>
              <div class="pub-print-id-label">Phone</div>
              <div class="pub-print-id-val">${escapeHtml(card.phone)}</div>
            </div>
            <div style="text-align:right">
              <div class="pub-print-id-label">Card Status</div>
              <div class="pub-print-id-val">${escapeHtml(card.status)} · Verified</div>
            </div>
          </div>
        </div>
      </div>

      <table class="pub-print-table">
        <thead>
          <tr>
            <th>Membership Detail</th>
            <th>Verified Information</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Full Name</td><td>${escapeHtml(card.fullName)}</td></tr>
          <tr><td>Official Member ID</td><td>${escapeHtml(card.memberCode)}</td></tr>
          <tr><td>Department</td><td>${escapeHtml(card.department)}</td></tr>
          ${card.semester ? `<tr><td>Semester</td><td>${escapeHtml(card.semester)}</td></tr>` : ''}
          ${card.currentSession ? `<tr><td>Current Session</td><td>${escapeHtml(card.currentSession)}</td></tr>` : ''}
          <tr><td>Email Address</td><td>${escapeHtml(card.email)}</td></tr>
          <tr><td>Phone Number</td><td>${escapeHtml(card.phone)}</td></tr>
          <tr><td>Active Borrowed / Quota</td><td>${card.activeBorrowed} / ${card.maxBooks} books</td></tr>
          <tr><td>Total Borrowing History</td><td>${card.totalBorrowed} book(s)</td></tr>
          <tr><td>Outstanding Dues</td><td>${escapeHtml(card.outstandingDues)}</td></tr>
          <tr><td>Borrowing Policy</td><td>${card.borrowingDurationDays} days loan · Late fine ${escapeHtml(card.fineRateDisplay)}/day</td></tr>
        </tbody>
      </table>

      <footer class="pub-print-footer">
        <div>
          <div class="pub-print-sig-line"></div>
          <div class="pub-print-sig-label">Chief Librarian Verification</div>
        </div>
        <div class="pub-print-footer-note">
          Present this card at ${escapeHtml(card.libraryName)} circulation desk.
        </div>
      </footer>
    </div>
  `;

  mountAndPrintHtml(html);
}

export function exportMemberCardToPDF(card: PrintableMemberCardDocument): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 16;

  // Header
  pdf.setFillColor(15, 118, 110);
  pdf.rect(0, 0, pageWidth, 26, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text(pdfSafeText(card.libraryName), margin, 11);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(pdfSafeText(card.address), margin, 17);
  pdf.text(
    pdfSafeText(`Phone: ${card.contactPhone}  |  Email: ${card.contactEmail}`),
    margin,
    22
  );

  // Digital ID Card Graphic
  const cardX = margin;
  const cardY = 36;
  const cardW = pageWidth - margin * 2;
  const cardH = 54;
  pdf.setFillColor(13, 148, 136);
  pdf.roundedRect(cardX, cardY, cardW, cardH, 4, 4, 'F');

  pdf.setTextColor(204, 251, 241);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text('OFFICIAL DIGITAL LIBRARY MEMBER CARD', cardX + 8, cardY + 10);
  pdf.text(pdfSafeText(card.libraryCode), cardX + cardW - 8, cardY + 10, { align: 'right' });

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.text(pdfSafeText(card.memberCode), cardX + 8, cardY + 25);

  pdf.setFontSize(12);
  pdf.text(pdfSafeText(card.fullName), cardX + 8, cardY + 34);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.text(
    pdfSafeText(
      [
        card.department,
        card.semester ? `Semester: ${card.semester}` : null,
        card.currentSession ? `Session: ${card.currentSession}` : null,
      ]
        .filter(Boolean)
        .join('  |  ')
    ),
    cardX + 8,
    cardY + 40
  );

  pdf.setDrawColor(153, 246, 228);
  pdf.line(cardX + 8, cardY + 44, cardX + cardW - 8, cardY + 44);
  pdf.setFontSize(8.5);
  pdf.text(pdfSafeText(`Member Since: ${card.registrationDate}`), cardX + 8, cardY + 50);
  pdf.text(pdfSafeText(`Status: ${card.status} (Verified)`), cardX + cardW - 8, cardY + 50, {
    align: 'right',
  });

  // Details Table
  autoTable(pdf, {
    startY: cardY + cardH + 10,
    margin: { left: margin, right: margin },
    head: [['Membership Field', 'Verified Record']],
    body: [
      ['Full Name', pdfSafeText(card.fullName)],
      ['Official Member ID', pdfSafeText(card.memberCode)],
      ['Department', pdfSafeText(card.department)],
      ...(card.semester ? [['Semester', pdfSafeText(card.semester)]] : []),
      ...(card.currentSession ? [['Current Session', pdfSafeText(card.currentSession)]] : []),
      ['Email Address', pdfSafeText(card.email)],
      ['Phone Number', pdfSafeText(card.phone)],
      ['Active Borrowed / Quota', `${card.activeBorrowed} / ${card.maxBooks} books`],
      ['Total Borrowed', `${card.totalBorrowed} book(s)`],
      ['Outstanding Dues', pdfSafeText(card.outstandingDues)],
      [
        'Borrowing Policy',
        pdfSafeText(
          `${card.borrowingDurationDays} days loan period | Late fine ${card.fineRateDisplay}/day`
        ),
      ],
    ],
    theme: 'grid',
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 9,
      textColor: [30, 41, 59],
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  pdf.save(`${card.filenameBase}.pdf`);
}

export async function exportMemberCardToDOCX(card: PrintableMemberCardDocument): Promise<void> {
  const detailRows: [string, string][] = [
    ['Full Name', card.fullName],
    ['Official Member ID', card.memberCode],
    ['Department', card.department],
    ...(card.semester ? ([['Semester', card.semester]] as [string, string][]) : []),
    ...(card.currentSession ? ([['Current Session', card.currentSession]] as [string, string][]) : []),
    ['Email Address', card.email],
    ['Phone Number', card.phone],
    ['Member Since', card.registrationDate],
    ['Card Status', `${card.status} · Verified`],
    ['Active Borrowed / Quota', `${card.activeBorrowed} / ${card.maxBooks} books`],
    ['Total Borrowed', `${card.totalBorrowed} book(s)`],
    ['Outstanding Dues', card.outstandingDues],
    [
      'Borrowing Policy',
      `${card.borrowingDurationDays} days loan · Late fine ${card.fineRateDisplay}/day`,
    ],
  ];

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children: [
          new Paragraph({
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: card.libraryName,
                bold: true,
                size: 32,
                color: '0F766E',
                font: 'Calibri',
              }),
              new TextRun({
                text: `   (${card.libraryCode})`,
                size: 20,
                color: '64748B',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: `${card.address}  |  Phone: ${card.contactPhone}  |  Email: ${card.contactEmail}`,
                size: 18,
                color: '475569',
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 100, after: 140 },
            border: {
              top: { style: BorderStyle.SINGLE, size: 10, color: '0F766E' },
            },
            children: [
              new TextRun({
                text: 'OFFICIAL DIGITAL LIBRARY MEMBER CARD',
                bold: true,
                size: 26,
                color: '1E293B',
                font: 'Calibri',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                tableHeader: true,
                children: ['Membership Field', 'Verified Information'].map(
                  (label) =>
                    new TableCell({
                      shading: { type: ShadingType.CLEAR, fill: '0F766E', color: 'auto' },
                      margins: { top: 90, bottom: 90, left: 120, right: 120 },
                      borders: {
                        top: DOCX_BORDER,
                        bottom: DOCX_BORDER,
                        left: DOCX_BORDER,
                        right: DOCX_BORDER,
                      },
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({
                              text: label,
                              bold: true,
                              size: 19,
                              color: 'FFFFFF',
                              font: 'Calibri',
                            }),
                          ],
                        }),
                      ],
                    })
                ),
              }),
              ...detailRows.map(
                ([field, value], idx) =>
                  new TableRow({
                    children: [field, value].map(
                      (val, colIdx) =>
                        new TableCell({
                          shading:
                            idx % 2 === 1
                              ? { type: ShadingType.CLEAR, fill: 'F8FAFC', color: 'auto' }
                              : undefined,
                          margins: { top: 85, bottom: 85, left: 120, right: 120 },
                          borders: {
                            top: DOCX_BORDER,
                            bottom: DOCX_BORDER,
                            left: DOCX_BORDER,
                            right: DOCX_BORDER,
                          },
                          children: [
                            new Paragraph({
                              children: [
                                new TextRun({
                                  text: val,
                                  bold: colIdx === 0,
                                  size: 19,
                                  color: '1E293B',
                                  font: 'Calibri',
                                }),
                              ],
                            }),
                          ],
                        })
                    ),
                  })
              ),
            ],
          }),
          new Paragraph({
            spacing: { before: 380, after: 40 },
            children: [
              new TextRun({
                text: '____________________________________',
                color: '94A3B8',
                size: 18,
                font: 'Calibri',
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `Chief Librarian Verification  |  Generated: ${card.generatedDate}`,
                size: 17,
                color: '64748B',
                font: 'Calibri',
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `${card.filenameBase}.docx`);
}
