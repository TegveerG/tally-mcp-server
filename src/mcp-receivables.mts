import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { queryCollection } from './tally.mjs';
import { summarizeReceivables } from './receivables.mjs';

export function registerReceivablesTools(server: McpServer): void {
    server.registerTool(
        'receivables-aging',
        {
            title: 'Receivables Aging',
            description: 'Summarizes customer outstanding bills by overdue days as of a date. Returns total receivables, past-due amount, customer and bill counts, aging buckets, and credit balances. Amounts are positive INR values.',
            inputSchema: {
                targetCompany: z.string().optional().describe('Company name; omit to use the active company'),
                asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('As-of date in YYYY-MM-DD format')
            },
            annotations: {
                readOnlyHint: true,
                openWorldHint: false
            }
        },
        async ({ targetCompany, asOfDate }) => {
            try {
                const date = new Date(`${asOfDate}T00:00:00Z`);
                if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== asOfDate) {
                    throw new Error('Invalid asOfDate');
                }
                const filters = new Map([[
                    'Nature', '$$IsEqual:($_PrimaryGroup:Group:($Parent:Ledger:$Parent)):"Sundry Debtors"'
                ]]);
                const bills = await queryCollection('Bill', ['Name', 'Parent', 'ClosingBalance', '_OverDueDays'], filters, targetCompany, undefined, date);
                const summary = summarizeReceivables(bills);
                return { content: [{ type: 'text', text: JSON.stringify({ as_of_date: asOfDate, ...summary }) }] };
            } catch (error) {
                return {
                    isError: true,
                    content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }]
                };
            }
        }
    );
}
