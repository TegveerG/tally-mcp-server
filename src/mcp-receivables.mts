import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { summarizeReceivables } from './receivables.mjs';
import { fetchBillsReceivable } from './receivables-report.mjs';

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
                const bills = await fetchBillsReceivable(asOfDate, targetCompany);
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
