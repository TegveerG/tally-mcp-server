export type TallyWriteMode = 'read_only' | 'draft_only' | 'approved_write';

export function getWriteMode(env: NodeJS.ProcessEnv = process.env): TallyWriteMode {
    if (env.BLOCK_WRITE === '1') return 'read_only';
    const mode = env.TALLY_WRITE_MODE || 'read_only';
    if (mode !== 'read_only' && mode !== 'draft_only' && mode !== 'approved_write') {
        throw new Error('TALLY_WRITE_MODE must be read_only, draft_only, or approved_write');
    }
    return mode;
}

export function prepareVoucherImport(vouchers: unknown, mode: TallyWriteMode): unknown[] {
    if (mode === 'read_only') throw new Error('Voucher imports are disabled in read_only mode');
    if (!Array.isArray(vouchers)) throw new Error('Voucher import requires an array');
    return mode === 'draft_only'
        ? vouchers.map(voucher => ({ ...voucher, isoptional: true }))
        : vouchers;
}

export function requireApprovedWrite(mode: TallyWriteMode): void {
    if (mode !== 'approved_write') {
        throw new Error('Master changes require TALLY_WRITE_MODE=approved_write');
    }
}
