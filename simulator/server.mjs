import http from 'node:http';
import { pathToFileURL } from 'node:url';

// Synthetic, read-only Tally XML endpoint for local development.
const rows = {
  Company: [{ Name: 'Synthetic Steel Traders', BooksFrom: '2025-04-01', IsActiveCompany: 'Yes' }],
  Ledger: [
    { Name: 'Asha Fabricators', Parent: 'Sundry Debtors', ClosingBalance: '-125000' },
    { Name: 'Ravi Steel Supply', Parent: 'Sundry Creditors', ClosingBalance: '85000' }
  ],
  StockItem: [
    { Name: 'MS Pipe 2 inch', Parent: 'MS Pipes', ClosingBalance: '750', Unit: 'kg' },
    { Name: 'SS Sheet 304', Parent: 'SS Sheets', ClosingBalance: '120', Unit: 'kg' }
  ],
  Bill: [
    { BillDate: '2025-11-01', Name: 'INV-1001', ClosingBalance: '-75000', Parent: 'Asha Fabricators', _OverDueDays: '32' },
    { BillDate: '2025-12-01', Name: 'INV-1002', ClosingBalance: '-50000', Parent: 'Asha Fabricators', _OverDueDays: '2' }
  ],
  Voucher: []
};

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
}

// This report fixture is separate from the static generic Bill collection.
// A positive row models how the MCP tool handles a credit if Tally reports one;
// it does not assert how ERP 9 encodes (or includes) actual on-account receipts.
const invoices = [
  { reference: 'AR-1001', party: 'Asha Fabricators', posted: '2026-12-01', due: '2026-12-02', amount: 75000,
    receipt: { posted: '2026-12-31', amount: 25000 } },
  { reference: 'AR-1002', party: 'Beacon Fabrication', posted: '2026-12-02', due: '2027-01-01', amount: 50000 }
];
const credit = { reference: 'SYNTH-CREDIT-1', party: 'Asha Fabricators', posted: '2027-01-01', amount: 10000 };
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toReportDate(iso) {
  const [year, month, day] = iso.split('-');
  return Number(day) + '-' + months[Number(month) - 1] + '-' + year;
}

function reportCutoff(xml) {
  const match = xml.match(/<SVTODATE>(\d{1,2})-([A-Z][a-z]{2})-(\d{4})<\/SVTODATE>/);
  if (!match) return null;
  const [, day, month, year] = match;
  const monthIndex = months.indexOf(month);
  if (monthIndex < 0) return null;
  const iso = year + '-' + String(monthIndex + 1).padStart(2, '0') + '-' + day.padStart(2, '0');
  const instant = new Date(iso);
  return Number.isFinite(instant.valueOf()) && instant.toISOString().slice(0, 10) === iso ? iso : null;
}

function billsReceivableXml(cutoff) {
  function row({ reference, party, posted, due }, balance, overdueDays) {
    return '<BILLFIXED><BILLDATE>' + toReportDate(posted) + '</BILLDATE><BILLREF>' + escapeXml(reference)
      + '</BILLREF><BILLPARTY>' + escapeXml(party) + '</BILLPARTY></BILLFIXED><BILLCL>' + balance.toFixed(2)
      + '</BILLCL><BILLDUE>' + (due ? toReportDate(due) : '') + '</BILLDUE><BILLOVERDUE>' + overdueDays + '</BILLOVERDUE>';
  }
  const bills = invoices.filter(invoice => invoice.posted <= cutoff).map(invoice => {
    const applied = invoice.receipt && invoice.receipt.posted <= cutoff ? invoice.receipt.amount : 0;
    const days = (Date.parse(cutoff) - Date.parse(invoice.due)) / 86400000;
    return row(invoice, -(invoice.amount - applied), days > 0 ? days : '');
  });
  if (credit.posted <= cutoff) bills.push(row(credit, credit.amount, ''));
  return '<ENVELOPE>' + bills.join('') + '</ENVELOPE>';
}

export function createSimulator() {
  return http.createServer((req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405).end();
      return;
    }
    const chunks = [];
    let bytes = 0;
    req.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > 1024 * 1024) req.destroy();
      else chunks.push(chunk);
    });
    req.on('end', () => {
      const xml = Buffer.concat(chunks).toString('utf16le');
      if (xml.includes('<ID>Bills Receivable</ID>') && xml.includes('<TALLYREQUEST>Export</TALLYREQUEST>')) {
        const cutoff = reportCutoff(xml);
        if (!cutoff) {
          res.writeHead(400).end();
          return;
        }
        const payload = Buffer.from(billsReceivableXml(cutoff), 'utf16le');
        res.writeHead(200, { 'Content-Type': 'text/xml;charset=utf-16', 'Content-Length': payload.length }).end(payload);
        return;
      }
      const collection = xml.match(/<COLLECTION NAME="MyCollection"><TYPE>([^<]+)<\/TYPE>/)?.[1];
      if (!collection || !Object.hasOwn(rows, collection) || !xml.includes('<TALLYREQUEST>Export</TALLYREQUEST>')) {
        res.writeHead(400).end();
        return;
      }
      const fields = [...xml.matchAll(/<FIELD NAME="fld_([^"]+)">/g)].map(match => match[1]);
      const body = `<DATA>${rows[collection].map(row => `<ROW>${fields.map(field => `<${field.toUpperCase()}>${escapeXml(row[field] ?? '')}</${field.toUpperCase()}>`).join('')}</ROW>`).join('')}</DATA>`;
      const payload = Buffer.from(body, 'utf16le');
      res.writeHead(200, { 'Content-Type': 'text/xml;charset=utf-16', 'Content-Length': payload.length }).end(payload);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.TALLY_PORT || 9000);
  createSimulator().listen(port, '127.0.0.1', () => {
    console.log(`Synthetic Tally simulator listening on 127.0.0.1:${port}`);
  });
}
