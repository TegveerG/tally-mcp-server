function bucketFor(overdueDays) {
    if (overdueDays <= 0)
        return 'current';
    if (overdueDays <= 30)
        return 'days_1_30';
    if (overdueDays <= 60)
        return 'days_31_60';
    if (overdueDays <= 90)
        return 'days_61_90';
    return 'days_over_90';
}
function rupees(paise) {
    return paise / 100;
}
export function summarizeReceivables(bills) {
    const bucketPaise = {
        current: { bill_count: 0, paise: 0 },
        days_1_30: { bill_count: 0, paise: 0 },
        days_31_60: { bill_count: 0, paise: 0 },
        days_61_90: { bill_count: 0, paise: 0 },
        days_over_90: { bill_count: 0, paise: 0 }
    };
    const customers = new Set();
    let creditPaise = 0;
    for (const bill of bills) {
        if (!bill.Name || !bill.Parent || !Number.isFinite(bill.ClosingBalance) || !Number.isSafeInteger(bill._OverDueDays)) {
            throw new Error('Tally returned an invalid outstanding bill');
        }
        const balancePaise = Math.round(bill.ClosingBalance * 100);
        if (!Number.isSafeInteger(balancePaise))
            throw new Error('Tally bill balance is outside the supported range');
        if (balancePaise > 0) {
            creditPaise += balancePaise;
            if (!Number.isSafeInteger(creditPaise))
                throw new Error('Tally credit balances are outside the supported range');
            continue;
        }
        if (balancePaise === 0)
            continue;
        customers.add(bill.Parent);
        const bucket = bucketPaise[bucketFor(bill._OverDueDays)];
        bucket.bill_count += 1;
        bucket.paise -= balancePaise; // Tally records receivables as debit (negative).
        if (!Number.isSafeInteger(bucket.paise))
            throw new Error('Tally receivables are outside the supported range');
    }
    const buckets = Object.fromEntries(Object.entries(bucketPaise).map(([name, value]) => [
        name, { bill_count: value.bill_count, amount: rupees(value.paise) }
    ]));
    const totalPaise = Object.values(bucketPaise).reduce((sum, bucket) => sum + bucket.paise, 0);
    if (!Number.isSafeInteger(totalPaise))
        throw new Error('Tally receivables are outside the supported range');
    const pastDuePaise = totalPaise - bucketPaise.current.paise;
    return {
        bill_count: Object.values(bucketPaise).reduce((sum, bucket) => sum + bucket.bill_count, 0),
        customer_count: customers.size,
        total_receivable: rupees(totalPaise),
        past_due_total: rupees(pastDuePaise),
        credit_balance: rupees(creditPaise),
        buckets
    };
}
//# sourceMappingURL=receivables.mjs.map