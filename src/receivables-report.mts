import { XMLParser } from 'fast-xml-parser';
import { postTallyXML } from './tally-client.mjs';
import type { OutstandingBill } from './receivables.mjs';

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parser = new XMLParser({ preserveOrder: true, parseTagValue: false });

function xmlEscape(value: string): string {
    return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);
}

function tallyDate(iso: string): string {
    const date = new Date(`${iso}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== iso) {
        throw new Error('Invalid asOfDate');
    }
    return `${date.getUTCDate()}-${months[date.getUTCMonth()]}-${date.getUTCFullYear()}`;
}

type XmlNode = Record<string, unknown>;

function children(node: XmlNode, name: string): XmlNode[] {
    const value = node[name];
    return Array.isArray(value) ? value as XmlNode[] : [];
}

function textOf(nodes: XmlNode[], name: string): string | undefined {
    const node = nodes.find(item => Object.prototype.hasOwnProperty.call(item, name));
    if (!node) return undefined;
    const content = children(node, name);
    return content.map(item => typeof item['#text'] === 'string' ? item['#text'] : '').join('').trim();
}

function parseAmount(value: string | undefined): number {
    if (!value || !/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(value)) {
        throw new Error('Tally returned an invalid receivable amount');
    }
    const amount = Number(value.replaceAll(',', ''));
    if (!Number.isFinite(amount)) throw new Error('Tally returned an invalid receivable amount');
    return amount;
}

export function parseBillsReceivableXml(xml: string): OutstandingBill[] {
    const document = parser.parse(xml) as XmlNode[];
    const envelope = document.find(node => Object.prototype.hasOwnProperty.call(node, 'ENVELOPE'));
    if (!envelope) throw new Error('Tally returned an unexpected receivables response');
    const rows = children(envelope, 'ENVELOPE');
    const errorMessage = textOf(rows, 'ERRORMSG') || textOf(rows, 'LINEERROR');
    if (errorMessage || rows.some(node => Object.prototype.hasOwnProperty.call(node, 'HEADER'))) {
        throw new Error(errorMessage || 'Tally did not return the Bills Receivable report');
    }
    const bills: OutstandingBill[] = [];
    let pending: { Name: string; Parent: string } | undefined;
    let amount: number | undefined;
    let overdueDays: number | undefined;
    function finish() {
        if (!pending) return;
        if (amount === undefined || overdueDays === undefined) throw new Error('Tally returned an incomplete receivable bill');
        bills.push({ ...pending, ClosingBalance: amount, _OverDueDays: overdueDays });
    }
    for (const node of rows) {
        if (Object.prototype.hasOwnProperty.call(node, 'BILLFIXED')) {
            finish();
            const fixed = children(node, 'BILLFIXED');
            const name = textOf(fixed, 'BILLREF');
            const parent = textOf(fixed, 'BILLPARTY');
            if (!name || !parent) throw new Error('Tally returned a bill without a reference or party');
            pending = { Name: name, Parent: parent };
            amount = undefined;
            overdueDays = undefined;
        } else if (Object.prototype.hasOwnProperty.call(node, 'BILLCL')) {
            if (!pending) throw new Error('Tally returned a receivable amount without a bill');
            amount = parseAmount(textOf([node], 'BILLCL'));
        } else if (Object.prototype.hasOwnProperty.call(node, 'BILLOVERDUE')) {
            if (!pending) throw new Error('Tally returned overdue days without a bill');
            const value = textOf([node], 'BILLOVERDUE');
            if (!value) overdueDays = 0;
            else if (/^\d+$/.test(value)) overdueDays = Number(value);
            else throw new Error('Tally returned invalid overdue days');
        }
    }
    finish();
    return bills;
}

export async function fetchBillsReceivable(asOfDate: string, targetCompany?: string): Promise<OutstandingBill[]> {
    const date = tallyDate(asOfDate);
    const company = targetCompany ? `<SVCURRENTCOMPANY>${xmlEscape(targetCompany)}</SVCURRENTCOMPANY>` : '';
    const request = `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Data</TYPE><ID>Bills Receivable</ID></HEADER><BODY><DESC><STATICVARIABLES><SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT><SVTODATE>${date}</SVTODATE>${company}</STATICVARIABLES></DESC></BODY></ENVELOPE>`;
    return parseBillsReceivableXml(await postTallyXML(request));
}
