#!/usr/bin/env node
// Synthetic ERP 9 accounting fixture. Run "generate" before "import" or "verify".
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { XMLParser } from 'fast-xml-parser';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'private', 'fixtures', 'receivables-v1');
const sourcePath = path.join(output, 'source.json');
const targetCompany = 'Bakshi Dummy ERP 9';
// The first of the month is accepted by Tally.ERP 9 educational mode.
const asOfDate = '2026-12-01';
const creditDays = 60;
const prefix = 'POC-AR1';

function addDays(date, days) {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

function tallyJulianDay(date) {
  return daysBetween('1900-01-01', date) + 1;
}

function makeFixture() {
  const customers = [
    { name: 'POC-AR1 Aster Metals', label: 'old and current bills' },
    { name: 'POC-AR1 Beacon Fabrication', label: '61-90 days overdue' },
    { name: 'POC-AR1 Crest Works', label: 'part payment' },
    { name: 'POC-AR1 Delta Projects', label: '1-30 days overdue' }
  ];
  const salesLedger = 'POC-AR1 Sales';
  const bankLedger = 'POC-AR1 Bank';
  const invoices = [
    { reference: 'POC-AR1-S001', customer: customers[0].name, date: '2026-07-01', amountInr: 11800 },
    { reference: 'POC-AR1-S002', customer: customers[1].name, date: '2026-08-01', amountInr: 5900 },
    { reference: 'POC-AR1-S003', customer: customers[2].name, date: '2026-09-01', amountInr: 23600 },
    { reference: 'POC-AR1-S004', customer: customers[3].name, date: '2026-10-01', amountInr: 35400 },
    { reference: 'POC-AR1-S005', customer: customers[0].name, date: '2026-11-01', amountInr: 47200 }
  ].map(invoice => ({ ...invoice, dueDate: addDays(invoice.date, creditDays) }));
  const receipts = [
    { reference: 'POC-AR1-R001', customer: customers[2].name, against: invoices[2].reference, date: '2026-12-01', amountInr: 11800 }
  ];
  const receiptByBill = new Map();
  for (const receipt of receipts) {
    receiptByBill.set(receipt.against, (receiptByBill.get(receipt.against) || 0) + receipt.amountInr);
  }
  const bills = invoices.map(invoice => ({
    reference: invoice.reference,
    customer: invoice.customer,
    invoiceDate: invoice.date,
    dueDate: invoice.dueDate,
    outstandingInr: invoice.amountInr - (receiptByBill.get(invoice.reference) || 0),
    overdueDays: daysBetween(invoice.dueDate, asOfDate)
  }));
  const bucket = days => days <= 0 ? 'current' : days <= 30 ? 'days_1_30' : days <= 60 ? 'days_31_60' : days <= 90 ? 'days_61_90' : 'days_over_90';
  const buckets = Object.fromEntries(['current', 'days_1_30', 'days_31_60', 'days_61_90', 'days_over_90'].map(key => [key, { bill_count: 0, amount: 0 }]));
  for (const bill of bills) {
    const entry = buckets[bucket(bill.overdueDays)];
    entry.bill_count++;
    entry.amount += bill.outstandingInr;
  }
  const total = bills.reduce((sum, bill) => sum + bill.outstandingInr, 0);
  return {
    schemaVersion: 1,
    synthetic: true,
    company: targetCompany,
    asOfDate,
    standardCreditDays: creditDays,
    note: 'Accounting-only POC. These synthetic sales vouchers omit GST and inventory; they are not tax invoices or customer quotes.',
    customers, salesLedger, bankLedger, invoices, receipts,
    expected: {
      bills,
      aging: {
        bill_count: bills.length,
        customer_count: new Set(bills.map(bill => bill.customer)).size,
        total_receivable: total,
        past_due_total: total - buckets.current.amount,
        credit_balance: 0,
        buckets
      }
    }
  };
}

const escapeXml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const tallyDate = iso => iso.replaceAll('-', '');

function wrapImport(report, messages) {
  return `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>${report}</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${escapeXml(targetCompany)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${messages.join('')}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
}

function ledgerXml(name, parent, billWise = false) {
  return `<TALLYMESSAGE><LEDGER NAME="${escapeXml(name)}" ACTION="Create"><NAME>${escapeXml(name)}</NAME><PARENT>${escapeXml(parent)}</PARENT>${billWise ? `<ISBILLWISEON>Yes</ISBILLWISEON><BILLCREDITPERIOD>${creditDays} Days</BILLCREDITPERIOD>` : ''}</LEDGER></TALLYMESSAGE>`;
}

function entryXml(name, amount, bill = null) {
  const allocation = bill ? `<BILLALLOCATIONS.LIST><NAME>${escapeXml(bill.reference)}</NAME><BILLTYPE>${bill.type}</BILLTYPE><AMOUNT>${amount}</AMOUNT>${bill.type === 'New Ref' ? `<BILLCREDITPERIOD JD="${tallyJulianDay(bill.dueDate)}" P="${creditDays} Days">${creditDays} Days</BILLCREDITPERIOD>` : ''}</BILLALLOCATIONS.LIST>` : '';
  return `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${escapeXml(name)}</LEDGERNAME><ISDEEMEDPOSITIVE>${amount < 0 ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE><AMOUNT>${amount}</AMOUNT>${allocation}</ALLLEDGERENTRIES.LIST>`;
}

function voucherXml(type, date, number, entries) {
  return `<TALLYMESSAGE><VOUCHER VCHTYPE="${type}" ACTION="Create" OBJVIEW="Accounting Voucher View"><DATE>${tallyDate(date)}</DATE><VOUCHERTYPENAME>${type}</VOUCHERTYPENAME><VOUCHERNUMBER>${escapeXml(number)}</VOUCHERNUMBER><NARRATION>Synthetic receivables fixture ${prefix}</NARRATION><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>${entries.join('')}</VOUCHER></TALLYMESSAGE>`;
}

function xmlDocuments(fixture) {
  const masters = [
    ...fixture.customers.map(customer => ledgerXml(customer.name, 'Sundry Debtors', true)),
    ledgerXml(fixture.salesLedger, 'Sales Accounts'),
    ledgerXml(fixture.bankLedger, 'Bank Accounts')
  ];
  const sales = fixture.invoices.map(invoice => voucherXml('Sales', invoice.date, invoice.reference, [
    entryXml(invoice.customer, -invoice.amountInr, { reference: invoice.reference, type: 'New Ref', dueDate: invoice.dueDate }),
    entryXml(fixture.salesLedger, invoice.amountInr)
  ]));
  const receipts = fixture.receipts.map(receipt => voucherXml('Receipt', receipt.date, receipt.reference, [
    entryXml(fixture.bankLedger, -receipt.amountInr),
    entryXml(receipt.customer, receipt.amountInr, { reference: receipt.against, type: 'Agst Ref' })
  ]));
  return {
    '01-masters.xml': wrapImport('All Masters', masters),
    '02-sales.xml': wrapImport('Vouchers', sales),
    '03-receipts.xml': wrapImport('Vouchers', receipts)
  };
}

async function generate() {
  const fixture = makeFixture();
  await fs.mkdir(output, { recursive: true });
  await fs.writeFile(sourcePath, JSON.stringify(fixture, null, 2) + '\n');
  for (const [filename, xml] of Object.entries(xmlDocuments(fixture))) {
    await fs.writeFile(path.join(output, filename), xml + '\n');
  }
  console.log(JSON.stringify({ output, expected: fixture.expected.aging }, null, 2));
}

async function readFixture() {
  const fixture = JSON.parse(await fs.readFile(sourcePath, 'utf8'));
  assert.equal(fixture.schemaVersion, 1);
  assert.equal(fixture.synthetic, true);
  assert.equal(fixture.company, targetCompany);
  return fixture;
}

async function importFixture() {
  const fixture = await readFixture();
  const { queryCollection } = await import('../dist/tally.mjs');
  const { postTallyXML } = await import('../dist/tally-client.mjs');
  const companies = await queryCollection('Company', ['Name'], new Map());
  assert(companies.some(company => company.Name === targetCompany), `Dummy company ${targetCompany} is not loaded in Tally`);
  const ledgers = await queryCollection('Ledger', ['Name'], new Map(), targetCompany);
  assert(!ledgers.some(ledger => ledger.Name.startsWith(prefix)), 'Fixture ledgers already exist. Restore the dummy-company snapshot before importing again.');
  const parser = new XMLParser();
  for (const [filename, expectedCreated] of [['01-masters.xml', fixture.customers.length + 2], ['02-sales.xml', fixture.invoices.length], ['03-receipts.xml', fixture.receipts.length]]) {
    const result = parser.parse(await postTallyXML(await fs.readFile(path.join(output, filename), 'utf8')));
    await fs.writeFile(path.join(output, `${filename}.response.json`), JSON.stringify(result, null, 2) + '\n');
    const response = result.RESPONSE;
    console.log(filename, JSON.stringify(response ?? result));
    assert(response && Number(response.CREATED) === expectedCreated && Number(response.ERRORS ?? 0) === 0 && Number(response.EXCEPTIONS ?? 0) === 0,
      `Tally did not import all ${filename} records; inspect the saved response before retrying`);
  }
}

async function verify() {
  const fixture = await readFixture();
  const { fetchBillsReceivable } = await import('../dist/receivables-report.mjs');
  const rawBills = await fetchBillsReceivable(asOfDate, targetCompany);
  const fixtureBills = rawBills.filter(bill => bill.Name.startsWith(prefix));
  await fs.writeFile(path.join(output, 'observed-bills.json'), JSON.stringify(fixtureBills, null, 2) + '\n');
  for (const expected of fixture.expected.bills) {
    const observed = fixtureBills.find(bill => bill.Name === expected.reference && bill.Parent === expected.customer);
    assert(observed, `Missing Tally bill ${expected.reference}`);
    assert.equal(observed.ClosingBalance, -expected.outstandingInr, `Outstanding mismatch for ${expected.reference}`);
    assert.equal(observed._OverDueDays, Math.max(0, expected.overdueDays), `Overdue days mismatch for ${expected.reference}`);
  }
  assert.equal(fixtureBills.length, fixture.expected.bills.length);
  const beforeReceipt = await fetchBillsReceivable('2026-11-01', targetCompany);
  assert.equal(beforeReceipt.find(bill => bill.Name === 'POC-AR1-S003')?.ClosingBalance, -23600,
    'The dated report must show the full invoice balance before its December receipt');
  const { queryCollection } = await import('../dist/tally.mjs');
  const ledgers = await queryCollection('Ledger', ['Name', 'ClosingBalance'], new Map(), targetCompany, undefined, new Date(`${asOfDate}T00:00:00Z`));
  const fixtureLedgers = ledgers.filter(ledger => ledger.Name.startsWith(prefix));
  await fs.writeFile(path.join(output, 'observed-ledgers.json'), JSON.stringify(fixtureLedgers, null, 2) + '\n');
  const balance = name => fixtureLedgers.find(ledger => ledger.Name === name)?.ClosingBalance;
  assert.equal(balance(fixture.salesLedger), fixture.invoices.reduce((sum, invoice) => sum + invoice.amountInr, 0));
  assert.equal(balance(fixture.bankLedger), -fixture.receipts.reduce((sum, receipt) => sum + receipt.amountInr, 0));
  for (const customer of fixture.customers) {
    assert.equal(balance(customer.name), -fixture.expected.bills.filter(bill => bill.customer === customer.name).reduce((sum, bill) => sum + bill.outstandingInr, 0));
  }
  assert.equal(fixtureLedgers.reduce((sum, ledger) => sum + ledger.ClosingBalance, 0), 0, 'Fixture ledger balances must reconcile');

  const { registerMcpServer } = await import('../dist/mcp.mjs');
  const server = await registerMcpServer();
  const client = new Client({ name: 'receivables-fixture-verifier', version: '1.0.0' });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const result = await client.callTool({ name: 'receivables-aging', arguments: { targetCompany, asOfDate } });
    assert(!result.isError, JSON.stringify(result.content));
    const actual = JSON.parse(result.content[0].text);
    await fs.writeFile(path.join(output, 'observed-aging.json'), JSON.stringify(actual, null, 2) + '\n');
    assert.deepEqual(actual, { as_of_date: asOfDate, ...fixture.expected.aging });
    console.log(JSON.stringify({ verified: true, company: targetCompany, aging: actual }, null, 2));
  } finally {
    await client.close();
    await server.close();
  }
}

const command = process.argv[2];
try {
  if (command === 'generate') await generate();
  else if (command === 'import') await importFixture();
  else if (command === 'verify') await verify();
  else throw new Error('Usage: node scripts/receivables-fixture.mjs generate|import|verify');
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
