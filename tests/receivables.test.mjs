import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { summarizeReceivables } from '../dist/receivables.mjs';
import { parseBillsReceivableXml } from '../dist/receivables-report.mjs';
import { registerMcpServer } from '../dist/mcp.mjs';
import { createSimulator } from '../simulator/server.mjs';

test('ages debit bills at bucket boundaries and keeps credits separate', () => {
  const bill = (name, parent, balance, days) => ({ Name: name, Parent: parent, ClosingBalance: balance, _OverDueDays: days });
  const result = summarizeReceivables([
    bill('A', 'Customer 1', -10.01, 0),
    bill('B', 'Customer 1', -20.02, 30),
    bill('C', 'Customer 2', -30.03, 31),
    bill('D', 'Customer 2', -40.04, 90),
    bill('E', 'Customer 2', -50.05, 91),
    bill('Credit', 'Customer 2', 5, 5)
  ]);
  assert.equal(result.total_receivable, 150.15);
  assert.equal(result.past_due_total, 140.14);
  assert.equal(result.credit_balance, 5);
  assert.equal(result.bill_count, 5);
  assert.equal(result.customer_count, 2);
  assert.equal(result.buckets.current.amount, 10.01);
  assert.equal(result.buckets.days_1_30.amount, 20.02);
  assert.equal(result.buckets.days_31_60.amount, 30.03);
  assert.equal(result.buckets.days_61_90.amount, 40.04);
  assert.equal(result.buckets.days_over_90.amount, 50.05);
});

test('rejects invalid bill amounts instead of producing misleading totals', () => {
  assert.throws(() => summarizeReceivables([{ Name: 'A', Parent: 'Customer', ClosingBalance: NaN, _OverDueDays: 3 }]));
});

test('parses ERP 9 dated bills report and treats a blank overdue field as current', () => {
  const bills = parseBillsReceivableXml('<ENVELOPE><BILLFIXED><BILLREF>INV-1</BILLREF><BILLPARTY>Aster</BILLPARTY></BILLFIXED><BILLCL>-1,200.50</BILLCL><BILLDUE>31-Dec-2026</BILLDUE><BILLOVERDUE></BILLOVERDUE></ENVELOPE>');
  assert.deepEqual(bills, [{ Name: 'INV-1', Parent: 'Aster', ClosingBalance: -1200.5, _OverDueDays: 0 }]);
  assert.throws(() => parseBillsReceivableXml('<ENVELOPE><HEADER><STATUS>0</STATUS></HEADER><BODY><DATA><LINEERROR>Bad report</LINEERROR></DATA></BODY></ENVELOPE>'));
});

test('receivables-aging applies the reporting cutoff and keeps unallocated credit out of overdue invoices', async t => {
  const simulator = createSimulator();
  simulator.listen(0, '127.0.0.1');
  await once(simulator, 'listening');
  const env = Object.fromEntries(['TALLY_HOST', 'TALLY_PORT', 'TALLY_WRITE_MODE'].map(key => [key, process.env[key]]));
  t.after(async () => {
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await new Promise((resolve, reject) => simulator.close(error => error ? reject(error) : resolve()));
  });
  process.env.TALLY_HOST = '127.0.0.1';
  process.env.TALLY_WRITE_MODE = 'read_only';
  process.env.TALLY_PORT = String(simulator.address().port);
  const server = await registerMcpServer();
  const client = new Client({ name: 'receivables-test', version: '1.0.0' });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    async function aging(asOfDate) {
      const result = await client.callTool({ name: 'receivables-aging', arguments: { targetCompany: 'Synthetic Steel Traders', asOfDate } });
      assert.notEqual(result.isError, true, result.content[0].text);
      const { as_of_date, ...summary } = JSON.parse(result.content[0].text);
      assert.equal(as_of_date, asOfDate);
      return summary;
    }

    const beforePayment = await aging('2026-12-02');
    assert.equal(beforePayment.total_receivable, 125000);
    assert.equal(beforePayment.past_due_total, 0); // Due today isn't overdue.
    assert.equal(beforePayment.credit_balance, 0);
    assert.deepEqual(beforePayment.buckets.current, { bill_count: 2, amount: 125000 });

    const paymentDay = await aging('2026-12-31');
    assert.equal(paymentDay.total_receivable, 100000); // The ₹25,000 receipt counts on its posting date.
    assert.equal(paymentDay.past_due_total, 50000);
    assert.equal(paymentDay.credit_balance, 0);
    assert.deepEqual(paymentDay.buckets.days_1_30, { bill_count: 1, amount: 50000 });

    const afterCredit = await aging('2027-01-02');
    assert.deepEqual(afterCredit, {
      bill_count: 2,
      customer_count: 2,
      total_receivable: 100000,
      past_due_total: 100000,
      credit_balance: 10000,
      buckets: {
        current: { bill_count: 0, amount: 0 },
        days_1_30: { bill_count: 1, amount: 50000 },
        days_31_60: { bill_count: 1, amount: 50000 },
        days_61_90: { bill_count: 0, amount: 0 },
        days_over_90: { bill_count: 0, amount: 0 }
      }
    });

    const noBills = await aging('2026-11-30');
    assert.equal(noBills.bill_count, 0);
    assert.equal(noBills.total_receivable, 0);
  } finally {
    await client.close();
    await server.close();
  }
});
