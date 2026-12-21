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
        const bills = '<ENVELOPE><BILLFIXED><BILLDATE>1-Nov-2025</BILLDATE><BILLREF>INV-1001</BILLREF><BILLPARTY>Asha Fabricators</BILLPARTY></BILLFIXED><BILLCL>-75000.00</BILLCL><BILLDUE>1-Nov-2025</BILLDUE><BILLOVERDUE>35</BILLOVERDUE><BILLFIXED><BILLDATE>1-Dec-2025</BILLDATE><BILLREF>INV-1002</BILLREF><BILLPARTY>Asha Fabricators</BILLPARTY></BILLFIXED><BILLCL>-50000.00</BILLCL><BILLDUE>1-Dec-2025</BILLDUE><BILLOVERDUE>5</BILLOVERDUE></ENVELOPE>';
        const payload = Buffer.from(bills, 'utf16le');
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
