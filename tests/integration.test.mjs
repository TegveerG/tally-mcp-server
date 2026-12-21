import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { HttpTallyClient } from '../dist/tally-client.mjs';
import { getWriteMode, prepareVoucherImport, requireApprovedWrite } from '../dist/write-policy.mjs';
import { queryCollection } from '../dist/tally.mjs';
import { registerMcpServer } from '../dist/mcp.mjs';
import { createSimulator } from '../simulator/server.mjs';

async function withServer(server, run) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await run(server.address().port);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

function client(port, overrides = {}) {
  return new HttpTallyClient({ host: '127.0.0.1', port, timeoutMs: 2000, maxResponseBytes: 1024, ...overrides });
}

test('writes are disabled by default and drafts are forced optional', () => {
  assert.equal(getWriteMode({}), 'read_only');
  assert.equal(getWriteMode({ TALLY_WRITE_MODE: 'approved_write', BLOCK_WRITE: '1' }), 'read_only');
  assert.throws(() => prepareVoucherImport([], 'read_only'));
  assert.deepEqual(prepareVoucherImport([{ isoptional: false }], 'draft_only'), [{ isoptional: true }]);
  assert.throws(() => requireApprovedWrite('draft_only'));
  assert.throws(() => getWriteMode({ TALLY_WRITE_MODE: 'invalid' }));
});

test('HTTP connector sends UTF-16 and receives XML', async () => {
  await withServer(http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString('utf16le'), '<ENVELOPE/>');
    res.writeHead(200, { 'Content-Type': 'text/xml;charset=utf-16' }).end(Buffer.from('<DATA/>', 'utf16le'));
  }), async port => assert.equal(await client(port).send('<ENVELOPE/>'), '<DATA/>'));
});

test('HTTP connector rejects bad status and malformed XML', async () => {
  await withServer(http.createServer((req, res) => res.writeHead(503).end()),
    async port => assert.rejects(client(port).send('<ENVELOPE/>'), /HTTP 503/));
  await withServer(http.createServer((req, res) => res.writeHead(200).end(Buffer.from('<DATA>', 'utf16le'))),
    async port => assert.rejects(client(port).send('<ENVELOPE/>'), /malformed XML/));
});

test('HTTP connector bounds response size and duration', async () => {
  await withServer(http.createServer((req, res) => res.writeHead(200).end(Buffer.from('<DATA>oversize</DATA>', 'utf16le'))),
    async port => assert.rejects(client(port, { maxResponseBytes: 10 }).send('<ENVELOPE/>'), /exceeded/));
  await withServer(http.createServer(() => {}),
    async port => assert.rejects(client(port, { timeoutMs: 20 }).send('<ENVELOPE/>'), /timed out/));
});

test('synthetic Tally serves a collection through the real connector', async () => {
  await withServer(createSimulator(), async port => {
    process.env.TALLY_HOST = '127.0.0.1';
    process.env.TALLY_PORT = String(port);
    const ledgers = await queryCollection('Ledger', ['Name', 'ClosingBalance'], new Map());
    assert.equal(ledgers.length, 2);
    assert.deepEqual(ledgers[0], { Name: 'Asha Fabricators', ClosingBalance: -125000 });
  });
});

test('unexpected Tally XML is not mistaken for an empty collection', async () => {
  await withServer(http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/xml;charset=utf-16' })
      .end(Buffer.from('<RESPONSE><LINEERROR>Invalid collection</LINEERROR></RESPONSE>', 'utf16le'));
  }), async port => {
    process.env.TALLY_HOST = '127.0.0.1';
    process.env.TALLY_PORT = String(port);
    await assert.rejects(queryCollection('Ledger', ['Name'], new Map()), /unexpected collection response/);
  });
});

test('MCP exposes read tools and hides write tools by default', async () => {
  const server = await registerMcpServer();
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  const mcpClient = new Client({ name: 'test-client', version: '1.0.0' });
  try {
    await server.connect(serverTransport);
    await mcpClient.connect(clientTransport);
    const { tools } = await mcpClient.listTools();
    assert.ok(tools.some(tool => tool.name === 'list-master'));
    assert.ok(!tools.some(tool => tool.name === 'delete-master'));
    assert.ok(!tools.some(tool => tool.name === 'voucher-journal'));
    assert.ok(!tools.some(tool => tool.name === 'set-company'));
  } finally {
    await mcpClient.close();
    await server.close();
  }
});

test('MCP list-master reads synthetic ledgers end to end', async () => {
  await withServer(createSimulator(), async port => {
    process.env.TALLY_HOST = '127.0.0.1';
    process.env.TALLY_PORT = String(port);
    const server = await registerMcpServer();
    const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
    const mcpClient = new Client({ name: 'test-client', version: '1.0.0' });
    try {
      await server.connect(serverTransport);
      await mcpClient.connect(clientTransport);
      const result = await mcpClient.callTool({ name: 'list-master', arguments: { collection: 'ledger' } });
      assert.equal(result.isError, undefined);
      assert.match(result.content[0].text, /Asha Fabricators/);
    } finally {
      await mcpClient.close();
      await server.close();
    }
  });
});
