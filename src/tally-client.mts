import http from 'node:http';
import { XMLValidator } from 'fast-xml-parser';

export interface TallyClient {
    send(xml: string): Promise<string>;
}

export interface TallyClientOptions {
    host: string;
    port: number;
    timeoutMs: number;
    maxResponseBytes: number;
}

function positiveInteger(value: string | undefined, fallback: number, name: string): number {
    const parsed = value === undefined ? fallback : Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        throw new Error(`${name} must be a positive integer`);
    }
    return parsed;
}

export function tallyClientOptionsFromEnvironment(): TallyClientOptions {
    return {
        host: process.env.TALLY_HOST || 'localhost',
        port: positiveInteger(process.env.TALLY_PORT, 9000, 'TALLY_PORT'),
        timeoutMs: positiveInteger(process.env.TALLY_TIMEOUT_MS, 10000, 'TALLY_TIMEOUT_MS'),
        maxResponseBytes: positiveInteger(process.env.TALLY_MAX_RESPONSE_BYTES, 10 * 1024 * 1024, 'TALLY_MAX_RESPONSE_BYTES')
    };
}

export class HttpTallyClient implements TallyClient {
    constructor(private readonly options: TallyClientOptions) { }

    send(xml: string): Promise<string> {
        let deadline: NodeJS.Timeout | undefined;
        return new Promise<string>((resolve, reject) => {
            const payload = Buffer.from(xml, 'utf16le');
            const req = http.request({
                hostname: this.options.host,
                port: this.options.port,
                path: '/',
                method: 'POST',
                headers: {
                    'Content-Length': payload.length,
                    'Content-Type': 'text/xml;charset=utf-16'
                }
            }, (res) => {
                if ((res.statusCode ?? 0) < 200 || (res.statusCode ?? 0) >= 300) {
                    res.resume();
                    reject(new Error(`Tally returned HTTP ${res.statusCode}`));
                    return;
                }

                const chunks: Buffer[] = [];
                let size = 0;
                res.on('data', (chunk: Buffer) => {
                    size += chunk.length;
                    if (size > this.options.maxResponseBytes) {
                        res.destroy(new Error('Tally response exceeded TALLY_MAX_RESPONSE_BYTES'));
                        return;
                    }
                    chunks.push(chunk);
                });
                res.on('end', () => {
                    const charset = String(res.headers['content-type'] || '').toLowerCase();
                    const encoding: BufferEncoding = charset.includes('utf-8') ? 'utf8' : 'utf16le';
                    const body = Buffer.concat(chunks).toString(encoding).replace(/^\uFEFF/, '');
                    if (XMLValidator.validate(body) !== true) {
                        reject(new Error('Tally returned malformed XML'));
                        return;
                    }
                    resolve(body);
                });
                res.on('error', reject);
            });

            deadline = setTimeout(() => {
                req.destroy(new Error(`Tally request timed out after ${this.options.timeoutMs} ms`));
            }, this.options.timeoutMs);
            req.on('error', (error: NodeJS.ErrnoException) => {
                if (error.code === 'ECONNREFUSED') {
                    reject(new Error(`Cannot connect to Tally at ${this.options.host}:${this.options.port}; check that its XML server is enabled`));
                } else {
                    reject(error);
                }
            });
            req.end(payload);
        }).finally(() => {
            if (deadline) clearTimeout(deadline);
        });
    }
}

// Resolve environment settings at call time, after dotenv has loaded them.
export function postTallyXML(xml: string): Promise<string> {
    return new HttpTallyClient(tallyClientOptionsFromEnvironment()).send(xml);
}
