import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import { XMLParser } from 'fast-xml-parser';

const run = promisify(execFile);
const folder = new URL('../private/fixtures/receivables-v1/', import.meta.url);
const parser = new XMLParser({ ignoreAttributes: false });

test('generated ERP 9 fixture has balanced vouchers and matching bill references', async () => {
  await run(process.execPath, ['scripts/receivables-fixture.mjs', 'generate']);
  const fixture = JSON.parse(await fs.readFile(new URL('source.json', folder), 'utf8'));
  assert.equal(fixture.expected.aging.total_receivable, 112100);
  assert.equal(fixture.expected.aging.past_due_total, 64900);
  assert.equal(fixture.expected.aging.bill_count, 5);
  assert.deepEqual(Object.values(fixture.expected.aging.buckets).map(bucket => bucket.bill_count), [1, 1, 1, 1, 1]);
  assert(fixture.invoices.every(invoice => invoice.dueDate && invoice.dueDate > invoice.date));

  const sales = parser.parse(await fs.readFile(new URL('02-sales.xml', folder), 'utf8'));
  const receipts = parser.parse(await fs.readFile(new URL('03-receipts.xml', folder), 'utf8'));
  const messages = document => {
    const value = document.ENVELOPE.BODY.IMPORTDATA.REQUESTDATA.TALLYMESSAGE;
    return Array.isArray(value) ? value : [value];
  };
  assert.equal(messages(sales).length, fixture.invoices.length);
  assert.equal(messages(receipts).length, fixture.receipts.length);
  for (const message of [...messages(sales), ...messages(receipts)]) {
    const entries = message.VOUCHER['ALLLEDGERENTRIES.LIST'];
    assert.equal(entries.length, 2);
    assert.equal(entries.reduce((sum, entry) => sum + Number(entry.AMOUNT), 0), 0);
    const allocation = entries.find(entry => entry['BILLALLOCATIONS.LIST'])?.['BILLALLOCATIONS.LIST'];
    assert(allocation);
    assert(fixture.invoices.some(invoice => invoice.reference === allocation.NAME));
  }
});
