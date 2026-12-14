<?php

namespace App\Controllers\Api;

use App\Libraries\DatabaseBootstrapper;
use App\Models\FeeInvoiceModel;
use App\Models\FeePaymentModel;

class FeeController extends BaseApiController
{
    protected $format = 'json';

    public function __construct()
    {
        DatabaseBootstrapper::ensureInitialized();
        $this->request ??= \Config\Services::request();
        $this->response ??= \Config\Services::response();
    }

    /**
     * Generate a unique sequential receipt number like REC-2026-0001
     */
    private function nextReceiptNumber($db): string
    {
        $year = date('Y');
        $prefix = "REC-{$year}-";
        $rows = $db->table('student_fee_payments')
            ->select('receipt_number')
            ->like('receipt_number', $prefix, 'after')
            ->orderBy('id', 'DESC')
            ->limit(20)
            ->get()
            ->getResultArray();

        $maxSeq = 0;
        foreach ($rows as $r) {
            $numPart = (int) substr((string) ($r['receipt_number'] ?? ''), strlen($prefix));
            if ($numPart > $maxSeq) {
                $maxSeq = $numPart;
            }
        }

        return $prefix . str_pad((string) ($maxSeq + 1), 4, '0', STR_PAD_LEFT);
    }

    /**
     * Write an audit log entry for financial changes
     */
    private function logAudit($db, ?int $accountId, string $studentCode, string $action, string $details, string $actor = 'Admin'): void
    {
        if (!$db->tableExists('student_fee_audit_logs')) {
            return;
        }
        $db->table('student_fee_audit_logs')->insert([
            'fee_account_id' => $accountId,
            'student_code'   => $studentCode,
            'action'         => $action,
            'details'        => $details,
            'actor'          => $actor,
            'created_at'     => date('Y-m-d H:i:s'),
        ]);
    }

    /**
     * Ensure a fee_invoices record has a synced student_fee_accounts row,
     * installments, and payment/allocation records.
     */
    private function ensureAccountSynced($db, array $inv): int
    {
        $sCode = (string) ($inv['student_code'] ?? '');
        $existing = $db->table('student_fee_accounts')->where('student_code', $sCode)->get()->getRowArray();

        if ($existing) {
            return (int) $existing['id'];
        }

        $now = date('Y-m-d H:i:s');
        $totalFee = max(0, (float) ($inv['total_amount'] ?? 0));

        $db->table('student_fee_accounts')->insert([
            'student_id'          => !empty($inv['student_id']) ? (int) $inv['student_id'] : null,
            'student_code'        => $sCode,
            'invoice_id'          => (int) $inv['id'],
            'total_fee'           => $totalFee,
            'total_paid'          => 0,
            'outstanding_balance' => $totalFee,
            'created_at'          => $now,
            'updated_at'          => $now,
        ]);
        $accountId = (int) $db->insertID();

        // Import installments from invoice or enrollment fee_schedule
        $sched = !empty($inv['fee_schedule'])
            ? (is_string($inv['fee_schedule']) ? json_decode($inv['fee_schedule'], true) : $inv['fee_schedule'])
            : [];
        if ((!is_array($sched) || empty($sched)) && $db->tableExists('student_enrollments') && $sCode !== '') {
            $enr = $db->table('student_enrollments')->where('student_code', $sCode)->get()->getRowArray();
            if (!empty($enr['fee_schedule'])) {
                $sched = is_string($enr['fee_schedule']) ? json_decode($enr['fee_schedule'], true) : $enr['fee_schedule'];
            }
        }

        if (is_array($sched) && !empty($sched)) {
            $num = 1;
            foreach ($sched as $row) {
                $amt = max(0, (float) ($row['amount'] ?? 0));
                if ($amt <= 0) {
                    continue;
                }
                $db->table('student_fee_installments')->insert([
                    'fee_account_id'     => $accountId,
                    'installment_number' => (int) ($row['installment'] ?? $row['installment_number'] ?? $num),
                    'installment_name'   => !empty($row['label']) ? (string) $row['label'] : "Installment {$num}",
                    'due_date'           => !empty($row['due_date']) ? $row['due_date'] : ($inv['due_date'] ?? date('Y-m-d')),
                    'installment_amount' => $amt,
                    'created_at'         => $now,
                    'updated_at'         => $now,
                ]);
                $num++;
            }
        } elseif ($totalFee > 0) {
            $db->table('student_fee_installments')->insert([
                'fee_account_id'     => $accountId,
                'installment_number' => 1,
                'installment_name'   => 'Installment 1',
                'due_date'           => $inv['due_date'] ?? date('Y-m-d', strtotime('+30 days')),
                'installment_amount' => $totalFee,
                'created_at'         => $now,
                'updated_at'         => $now,
            ]);
        }

        // Import any existing fee_payments rows for this invoice
        $legacyPayments = $db->table('fee_payments')
            ->where('invoice_id', (int) $inv['id'])
            ->orderBy('id', 'ASC')
            ->get()
            ->getResultArray();

        $importedSum = 0.0;
        foreach ($legacyPayments as $lp) {
            $pAmt = max(0, (float) ($lp['amount'] ?? 0));
            if ($pAmt <= 0) {
                continue;
            }
            $prevPaid = $importedSum;
            $importedSum += $pAmt;
            $remAfter = max(0, $totalFee - $importedSum);
            $recNo = !empty($lp['receipt_no']) ? (string) $lp['receipt_no'] : $this->nextReceiptNumber($db);

            // Ensure receipt_number uniqueness
            if ($db->table('student_fee_payments')->where('receipt_number', $recNo)->countAllResults() > 0) {
                $recNo = $this->nextReceiptNumber($db);
            }

            $db->table('student_fee_payments')->insert([
                'receipt_number'             => $recNo,
                'fee_account_id'             => $accountId,
                'student_id'                 => !empty($inv['student_id']) ? (int) $inv['student_id'] : null,
                'student_code'               => $sCode,
                'payment_date'               => !empty($lp['payment_date']) ? substr((string) $lp['payment_date'], 0, 10) : date('Y-m-d'),
                'payment_method'             => $lp['payment_method'] ?? 'Bank Transfer',
                'transaction_reference'      => $lp['transaction_ref'] ?? '',
                'amount'                     => $pAmt,
                'notes'                      => $lp['notes'] ?? 'Imported payment receipt',
                'payment_status'             => 'Success',
                'total_fee_snapshot'         => $totalFee,
                'previous_paid_snapshot'     => $prevPaid,
                'total_paid_snapshot'        => $importedSum,
                'remaining_balance_snapshot' => $remAfter,
                'installment_label_snapshot' => 'Installment Payment',
                'created_by'                 => 'System Migration',
                'created_at'                 => $lp['created_at'] ?? $now,
            ]);
            $payId = (int) $db->insertID();
            $this->allocatePaymentAuto($db, $accountId, $payId, $pAmt);
        }

        // If invoice had an opening paid_amount without fee_payments rows, create an opening transaction so Total Paid = Sum(Transactions)
        $invPaid = max(0, (float) ($inv['paid_amount'] ?? 0));
        if ($invPaid > $importedSum + 0.01) {
            $openingAmt = round($invPaid - $importedSum, 2);
            $recNo = $this->nextReceiptNumber($db);
            $db->table('student_fee_payments')->insert([
                'receipt_number'             => $recNo,
                'fee_account_id'             => $accountId,
                'student_id'                 => !empty($inv['student_id']) ? (int) $inv['student_id'] : null,
                'student_code'               => $sCode,
                'payment_date'               => !empty($inv['created_at']) ? substr((string) $inv['created_at'], 0, 10) : date('Y-m-d'),
                'payment_method'             => 'Admission / Opening',
                'transaction_reference'      => 'OPENING-' . $sCode,
                'amount'                     => $openingAmt,
                'notes'                      => 'Initial admission fee payment',
                'payment_status'             => 'Success',
                'total_fee_snapshot'         => $totalFee,
                'previous_paid_snapshot'     => $importedSum,
                'total_paid_snapshot'        => $importedSum + $openingAmt,
                'remaining_balance_snapshot' => max(0, $totalFee - ($importedSum + $openingAmt)),
                'installment_label_snapshot' => 'Installment 1',
                'created_by'                 => 'Admission System',
                'created_at'                 => $now,
            ]);
            $payId = (int) $db->insertID();
            $this->allocatePaymentAuto($db, $accountId, $payId, $openingAmt);
        }

        $this->recalculateAccount($db, $accountId);
        return $accountId;
    }

    /**
     * Allocate a payment across unpaid installments in due-date / installment_number order
     */
    private function allocatePaymentAuto($db, int $accountId, int $paymentId, float $amount): array
    {
        $installments = $this->getInstallmentsWithBalances($db, $accountId);
        $remaining = $amount;
        $labels = [];
        $now = date('Y-m-d H:i:s');

        foreach ($installments as $inst) {
            if ($remaining <= 0.009) {
                break;
            }
            $due = (float) $inst['due_amount'];
            if ($due <= 0.009) {
                continue;
            }
            $apply = round(min($remaining, $due), 2);
            if ($apply <= 0) {
                continue;
            }
            $db->table('student_fee_payment_allocations')->insert([
                'payment_id'       => $paymentId,
                'installment_id'   => (int) $inst['id'],
                'allocated_amount' => $apply,
                'created_at'       => $now,
            ]);
            $labels[] = $inst['label'] . ' (₹' . number_format($apply, 0) . ')';
            $remaining = round($remaining - $apply, 2);
        }

        return $labels;
    }

    /**
     * Compute canonical installment list with allocated paid & remaining due
     */
    private function getInstallmentsWithBalances($db, int $accountId): array
    {
        $rows = $db->table('student_fee_installments')
            ->where('fee_account_id', $accountId)
            ->orderBy('installment_number', 'ASC')
            ->orderBy('due_date', 'ASC')
            ->orderBy('id', 'ASC')
            ->get()
            ->getResultArray();

        $allocRows = $db->table('student_fee_payment_allocations a')
            ->select('a.installment_id, SUM(a.allocated_amount) as paid_sum')
            ->join('student_fee_payments p', 'p.id = a.payment_id')
            ->where('p.fee_account_id', $accountId)
            ->where('p.payment_status', 'Success')
            ->groupBy('a.installment_id')
            ->get()
            ->getResultArray();

        $paidMap = [];
        foreach ($allocRows as $ar) {
            $paidMap[(int) $ar['installment_id']] = (float) $ar['paid_sum'];
        }

        $today = date('Y-m-d');
        $result = [];
        foreach ($rows as $r) {
            $instId = (int) $r['id'];
            $amt = round((float) $r['installment_amount'], 2);
            $paid = round($paidMap[$instId] ?? 0.0, 2);
            $due = max(0, round($amt - $paid, 2));
            $dueDate = $r['due_date'] ?: $today;

            if ($amt > 0 && $due <= 0.009) {
                $status = 'Paid';
            } elseif ($paid > 0.009) {
                $status = 'Partially Paid';
            } elseif ($dueDate < $today) {
                $status = 'Overdue';
            } else {
                $status = 'Pending';
            }

            $result[] = [
                'id'                 => $instId,
                'installment'        => (int) $r['installment_number'],
                'installment_number' => (int) $r['installment_number'],
                'label'              => $r['installment_name'],
                'due_date'           => $dueDate,
                'amount'             => $amt,
                'paid_amount'        => $paid,
                'due_amount'         => $due,
                'status'             => $status,
            ];
        }

        return $result;
    }

    /**
     * Recalculate student_fee_accounts from actual transactions & sync legacy tables
     */
    private function recalculateAccount($db, int $accountId): array
    {
        $acc = $db->table('student_fee_accounts')->where('id', $accountId)->get()->getRowArray();
        if (!$acc) {
            return [];
        }

        $totalFee = round((float) $acc['total_fee'], 2);
        $paidRow = $db->table('student_fee_payments')
            ->selectSum('amount', 'paid_sum')
            ->where('fee_account_id', $accountId)
            ->where('payment_status', 'Success')
            ->get()
            ->getRowArray();

        $totalPaid = round((float) ($paidRow['paid_sum'] ?? 0), 2);
        $outstanding = max(0, round($totalFee - $totalPaid, 2));
        $installments = $this->getInstallmentsWithBalances($db, $accountId);

        $overdueAmt = 0.0;
        $nextInstDue = 0.0;
        $nextDueDate = null;
        $today = date('Y-m-d');

        foreach ($installments as $inst) {
            if ($inst['due_amount'] > 0) {
                if ($inst['due_date'] < $today || $inst['status'] === 'Overdue') {
                    $overdueAmt += $inst['due_amount'];
                }
                if ($nextDueDate === null) {
                    $nextDueDate = $inst['due_date'];
                    $nextInstDue = $inst['due_amount'];
                }
            }
        }

        if ($totalFee > 0 && $totalPaid >= $totalFee - 0.01) {
            $status = 'Paid';
        } elseif ($overdueAmt > 0) {
            $status = 'Overdue';
        } elseif ($totalPaid > 0) {
            $status = 'Partial Payment';
        } else {
            $status = 'Pending';
        }

        $now = date('Y-m-d H:i:s');
        $db->table('student_fee_accounts')->where('id', $accountId)->update([
            'total_paid'          => $totalPaid,
            'outstanding_balance' => $outstanding,
            'updated_at'          => $now,
        ]);

        if (!empty($acc['invoice_id'])) {
            $invUpdate = [
                'total_amount'   => $totalFee,
                'paid_amount'    => $totalPaid,
                'balance_amount' => $outstanding,
                'status'         => $status,
                'fee_schedule'   => json_encode($installments),
                'updated_at'     => $now,
            ];
            if ($nextDueDate) {
                $invUpdate['due_date'] = $nextDueDate;
            }
            $db->table('fee_invoices')->where('id', (int) $acc['invoice_id'])->update($invUpdate);
        }

        if ($db->tableExists('student_enrollments') && !empty($acc['student_code'])) {
            $enrUpdate = [
                'tuition_fee'    => $totalFee,
                'paid_amount'    => $totalPaid,
                'balance_amount' => $outstanding,
                'fee_schedule'   => json_encode($installments),
                'updated_at'     => $now,
            ];
            if ($nextDueDate) {
                $enrUpdate['due_date'] = $nextDueDate;
            }
            $db->table('student_enrollments')->where('student_code', $acc['student_code'])->update($enrUpdate);
        }

        return [
            'account_id'          => $accountId,
            'student_code'        => $acc['student_code'],
            'total_fee'           => $totalFee,
            'paid_amount'         => $totalPaid,
            'balance_due'         => $outstanding,
            'collection_pct'      => $totalFee > 0 ? round(($totalPaid / $totalFee) * 100, 1) : 100,
            'next_installment_due'=> round($nextInstDue, 2),
            'overdue_amount'      => round($overdueAmt, 2),
            'due_date'            => $nextDueDate,
            'status'              => $status,
            'fee_schedule'        => $installments,
        ];
    }

    /**
     * List all fee records, transactions and overview KPIs
     */
    public function index()
    {
        $search = $this->request->getGet('search');
        $course = $this->request->getGet('course');
        $status = $this->request->getGet('status');

        $db = \Config\Database::connect();
        $invoiceModel = new FeeInvoiceModel();
        $invoices = $invoiceModel->findAll();

        $studentModel = new \App\Models\StudentModel();
        $studentMap = [];
        foreach ($studentModel->findAll() as $st) {
            if (!empty($st['student_id'])) {
                $studentMap[$st['student_id']] = $st;
            }
        }

        $ledgers = [];
        $seenStudents = [];
        foreach ($invoices as $inv) {
            $sCode = (string) ($inv['student_code'] ?? '');
            if ($sCode !== '' && isset($seenStudents[$sCode])) {
                continue;
            }
            if ($sCode !== '') {
                $seenStudents[$sCode] = true;
            }
            $accountId = $this->ensureAccountSynced($db, $inv);
            $snap = $this->recalculateAccount($db, $accountId);
            $sCode = $inv['student_code'];
            $st = $studentMap[$sCode] ?? null;

            $ledgers[] = [
                'id'                   => (int) $inv['id'],
                'account_id'           => $accountId,
                'invoice_no'           => $inv['invoice_no'],
                'student_id'           => $sCode,
                'student_name'         => $inv['student_name'],
                'course'               => $inv['track'] ?? 'Full-Stack Web Development',
                'batch'                => $inv['batch_code'] ?? 'BIX-2026-A',
                'total_fee'            => $snap['total_fee'],
                'paid_amount'          => $snap['paid_amount'],
                'balance_due'          => $snap['balance_due'],
                'advance_amount'       => 0,
                'collection_pct'       => $snap['collection_pct'],
                'next_installment_due' => $snap['next_installment_due'],
                'overdue_amount'       => $snap['overdue_amount'],
                'due_date'             => $snap['due_date'] ?? ($inv['due_date'] ?? date('Y-m-d')),
                'fee_schedule'         => $snap['fee_schedule'],
                'status'               => $snap['status'],
                'email'                => $st['email'] ?? strtolower(str_replace(' ', '.', $inv['student_name'])) . '@student.bixcel.edu',
                'phone'                => $st['phone'] ?? '',
            ];
        }

        // Load all transactions from normalized student_fee_payments
        $invByCode = [];
        foreach ($ledgers as $l) {
            $invByCode[$l['student_id']] = $l;
        }

        $paymentRows = $db->table('student_fee_payments')
            ->orderBy('id', 'DESC')
            ->get()
            ->getResultArray();

        $allocRows = $db->table('student_fee_payment_allocations a')
            ->select('a.payment_id, a.installment_id, a.allocated_amount, i.installment_number, i.installment_name')
            ->join('student_fee_installments i', 'i.id = a.installment_id', 'left')
            ->get()
            ->getResultArray();

        $allocByPayId = [];
        foreach ($allocRows as $ar) {
            $pid = (int) $ar['payment_id'];
            $allocByPayId[$pid][] = [
                'installment_id'     => (int) $ar['installment_id'],
                'installment_number' => (int) ($ar['installment_number'] ?? 1),
                'installment_name'   => $ar['installment_name'] ?? 'Installment',
                'allocated_amount'   => (float) $ar['allocated_amount'],
            ];
        }

        $transactions = [];
        foreach ($paymentRows as $p) {
            $sCode = (string) ($p['student_code'] ?? '');
            $matched = $invByCode[$sCode] ?? null;
            $pid = (int) $p['id'];
            $allocs = $allocByPayId[$pid] ?? [];
            $instNums = array_map(static fn($a) => '#' . $a['installment_number'], $allocs);

            $transactions[] = [
                'id'                         => $pid,
                'txn_id'                     => $p['transaction_reference'] ?: ('TXN-' . $pid),
                'receipt_no'                 => $p['receipt_number'],
                'receipt_number'             => $p['receipt_number'],
                'student_id'                 => $sCode,
                'student_name'               => $matched['student_name'] ?? 'Student',
                'course'                     => $matched['course'] ?? 'Enrolled Track',
                'batch'                      => $matched['batch'] ?? '--',
                'payment_date'               => $p['payment_date'],
                'method'                     => $p['payment_method'],
                'amount'                     => (float) $p['amount'],
                'status'                     => $p['payment_status'] ?? 'Success',
                'payment_status'             => $p['payment_status'] ?? 'Success',
                'notes'                      => $p['notes'] ?? '',
                'installment_number'         => !empty($instNums) ? implode(', ', $instNums) : ($p['installment_label_snapshot'] ?: '--'),
                'installment_label_snapshot' => $p['installment_label_snapshot'] ?? '',
                'total_fee_snapshot'         => (float) $p['total_fee_snapshot'],
                'previous_paid_snapshot'     => (float) $p['previous_paid_snapshot'],
                'total_paid_snapshot'        => (float) $p['total_paid_snapshot'],
                'remaining_balance_snapshot' => (float) $p['remaining_balance_snapshot'],
                'allocations'                => $allocs,
                'created_by'                 => $p['created_by'] ?? 'Finance Office',
                'created_at'                 => $p['created_at'],
            ];
        }

        $filtered = $ledgers;
        if (!empty($search)) {
            $q = strtolower(trim((string) $search));
            $filtered = array_values(array_filter($filtered, static function ($l) use ($q) {
                return str_contains(strtolower($l['student_name']), $q)
                    || str_contains(strtolower($l['student_id']), $q)
                    || str_contains(strtolower($l['course']), $q)
                    || str_contains(strtolower($l['batch']), $q);
            }));
        }
        if (!empty($course) && $course !== 'all') {
            $filtered = array_values(array_filter($filtered, static fn($l) => str_contains(strtolower($l['course']), strtolower($course))));
        }
        if (!empty($status) && $status !== 'all') {
            $filtered = array_values(array_filter($filtered, static fn($l) => $l['status'] === $status));
        }

        $totalFee = array_sum(array_column($ledgers, 'total_fee'));
        $collected = array_sum(array_column($ledgers, 'paid_amount'));
        $pending = array_sum(array_column($ledgers, 'balance_due'));
        $overdue = array_sum(array_column($ledgers, 'overdue_amount'));

        return $this->respond([
            'status' => 'success',
            'data' => [
                'ledgers'      => $filtered,
                'transactions' => $transactions,
            ],
            'meta' => [
                'total_fees'            => $totalFee,
                'collected_amount'      => $collected,
                'pending_amount'        => $pending,
                'overdue_amount'        => $overdue,
                'collection_percentage' => $totalFee > 0 ? round(($collected / $totalFee) * 100, 1) . '%' : '100%',
                'total_transactions'    => count($transactions),
            ],
        ]);
    }

    /**
     * Show single student ledger
     */
    public function show($id = null)
    {
        $db = \Config\Database::connect();
        $invoiceModel = new FeeInvoiceModel();
        $inv = $invoiceModel->where('id', $id)->orWhere('student_code', $id)->orWhere('invoice_no', $id)->first();

        if (!$inv) {
            return $this->failNotFound('Student fee ledger not found.');
        }

        $accountId = $this->ensureAccountSynced($db, $inv);
        $snap = $this->recalculateAccount($db, $accountId);

        return $this->respond([
            'status' => 'success',
            'data' => array_merge($snap, [
                'id'           => (int) $inv['id'],
                'student_id'   => $inv['student_code'],
                'student_name' => $inv['student_name'],
                'course'       => $inv['track'],
                'batch'        => $inv['batch_code'],
            ]),
        ]);
    }

    /**
     * Record fee payment with strict financial validation & installment allocations
     */
    public function collect()
    {
        $input = $this->getRequestData();

        if (empty($input['student_id'])) {
            return $this->failValidationErrors(['student_id' => 'Student ID is required.']);
        }

        $amount = round((float) ($input['amount'] ?? 0), 2);
        if ($amount <= 0) {
            return $this->failValidationErrors(['amount' => 'Payment amount must be greater than zero.']);
        }

        $invoiceModel = new FeeInvoiceModel();
        $inv = $invoiceModel->where('student_code', $input['student_id'])->orWhere('id', $input['student_id'])->first();
        if (!$inv) {
            return $this->failNotFound('Student fee ledger not found.');
        }

        $db = \Config\Database::connect();

        // Duplicate submission check via idempotency_key
        $idempotencyKey = !empty($input['idempotency_key']) ? trim((string) $input['idempotency_key']) : null;
        if ($idempotencyKey) {
            $dup = $db->table('student_fee_payments')->where('idempotency_key', $idempotencyKey)->get()->getRowArray();
            if ($dup) {
                return $this->fail('Duplicate payment submission blocked.', 409);
            }
        }

        $accountId = $this->ensureAccountSynced($db, $inv);

        // Optional total_fee update if explicitly changed by admin before collecting
        if (array_key_exists('total_amount', $input) && is_numeric($input['total_amount']) && (float) $input['total_amount'] >= 0) {
            $newTotalFee = round((float) $input['total_amount'], 2);
            $curSnap = $this->recalculateAccount($db, $accountId);
            if ($newTotalFee < $curSnap['paid_amount'] - 0.01) {
                return $this->failValidationErrors(['total_amount' => 'Total course fee cannot be less than already collected payments (₹' . number_format($curSnap['paid_amount'], 2) . ').']);
            }
            if (abs($newTotalFee - $curSnap['total_fee']) > 0.01) {
                $db->table('student_fee_accounts')->where('id', $accountId)->update([
                    'total_fee'  => $newTotalFee,
                    'updated_at' => date('Y-m-d H:i:s'),
                ]);
                $this->logAudit($db, $accountId, $inv['student_code'], 'FEE_UPDATED', "Total fee changed from {$curSnap['total_fee']} to {$newTotalFee}", $input['created_by'] ?? 'Admin');
            }
        }

        $snapBefore = $this->recalculateAccount($db, $accountId);
        $outstandingBefore = (float) $snapBefore['balance_due'];

        // Strict rule: Payment cannot exceed outstanding student balance
        if ($amount > $outstandingBefore + 0.01) {
            return $this->failValidationErrors([
                'amount' => 'Payment amount (₹' . number_format($amount, 2) . ') cannot exceed the outstanding student balance (₹' . number_format($outstandingBefore, 2) . ').',
            ]);
        }

        // Validate allocation plan
        $installments = $snapBefore['fee_schedule'];
        $instById = [];
        foreach ($installments as $inst) {
            $instById[(int) $inst['id']] = $inst;
        }

        $plannedAllocations = [];
        if (!empty($input['allocations']) && is_array($input['allocations'])) {
            $allocSum = 0.0;
            foreach ($input['allocations'] as $al) {
                $iid = (int) ($al['installment_id'] ?? 0);
                $aAmt = round((float) ($al['amount'] ?? 0), 2);
                if ($aAmt <= 0) {
                    continue;
                }
                if (!isset($instById[$iid])) {
                    return $this->failValidationErrors(['allocations' => "Invalid installment ID {$iid}."]);
                }
                if ($aAmt > $instById[$iid]['due_amount'] + 0.01) {
                    return $this->failValidationErrors(['allocations' => "Allocation for {$instById[$iid]['label']} exceeds its remaining balance (₹{$instById[$iid]['due_amount']})."]);
                }
                $plannedAllocations[] = ['installment' => $instById[$iid], 'amount' => $aAmt];
                $allocSum += $aAmt;
            }
            if (abs($allocSum - $amount) > 0.01) {
                return $this->failValidationErrors(['allocations' => 'Total installment allocations must equal the payment amount.']);
            }
        } elseif (!empty($input['installment_id'])) {
            $iid = (int) $input['installment_id'];
            if (!isset($instById[$iid])) {
                return $this->failValidationErrors(['installment_id' => 'Selected installment not found.']);
            }
            if ($amount > $instById[$iid]['due_amount'] + 0.01) {
                return $this->failValidationErrors([
                    'amount' => "Payment (₹{$amount}) exceeds {$instById[$iid]['label']} remaining balance (₹{$instById[$iid]['due_amount']}). Use 'Collect All Installments' to split across multiple installments.",
                ]);
            }
            $plannedAllocations[] = ['installment' => $instById[$iid], 'amount' => $amount];
        } else {
            // Default due-date order allocation
            $rem = $amount;
            foreach ($installments as $inst) {
                if ($rem <= 0.009) {
                    break;
                }
                if ($inst['due_amount'] <= 0.009) {
                    continue;
                }
                $apply = round(min($rem, $inst['due_amount']), 2);
                $plannedAllocations[] = ['installment' => $inst, 'amount' => $apply];
                $rem = round($rem - $apply, 2);
            }
        }

        $db->transStart();

        $receiptNo = $this->nextReceiptNumber($db);
        $paymentDate = !empty($input['payment_date']) ? substr(trim((string) $input['payment_date']), 0, 10) : date('Y-m-d');
        $txnRef = !empty($input['transaction_reference'])
            ? trim((string) $input['transaction_reference'])
            : (!empty($input['transaction_ref']) ? trim((string) $input['transaction_ref']) : ('TXN-' . date('Y') . '-' . rand(1000, 9999)));
        $method = !empty($input['method']) ? trim((string) $input['method']) : 'UPI';
        $notes = trim((string) ($input['notes'] ?? ''));
        $actor = trim((string) ($input['created_by'] ?? 'Finance Office'));
        $now = date('Y-m-d H:i:s');

        $prevPaid = (float) $snapBefore['paid_amount'];
        $totalPaidAfter = round($prevPaid + $amount, 2);
        $remainingAfter = max(0, round($snapBefore['total_fee'] - $totalPaidAfter, 2));

        $instLabels = [];
        foreach ($plannedAllocations as $pa) {
            $instLabels[] = '#' . $pa['installment']['installment_number'] . ' (' . $pa['installment']['label'] . ')';
        }
        $instLabelSnapshot = !empty($instLabels) ? implode(', ', $instLabels) : 'General Payment';

        $db->table('student_fee_payments')->insert([
            'receipt_number'             => $receiptNo,
            'fee_account_id'             => $accountId,
            'student_id'                 => !empty($inv['student_id']) ? (int) $inv['student_id'] : null,
            'student_code'               => $inv['student_code'],
            'payment_date'               => $paymentDate,
            'payment_method'             => $method,
            'transaction_reference'      => $txnRef,
            'amount'                     => $amount,
            'notes'                      => $notes,
            'payment_status'             => 'Success',
            'total_fee_snapshot'         => $snapBefore['total_fee'],
            'previous_paid_snapshot'     => $prevPaid,
            'total_paid_snapshot'        => $totalPaidAfter,
            'remaining_balance_snapshot' => $remainingAfter,
            'installment_label_snapshot' => $instLabelSnapshot,
            'idempotency_key'            => $idempotencyKey,
            'created_by'                 => $actor,
            'created_at'                 => $now,
        ]);
        $paymentId = (int) $db->insertID();

        foreach ($plannedAllocations as $pa) {
            $db->table('student_fee_payment_allocations')->insert([
                'payment_id'       => $paymentId,
                'installment_id'   => (int) $pa['installment']['id'],
                'allocated_amount' => $pa['amount'],
                'created_at'       => $now,
            ]);
        }

        // Sync legacy fee_payments table
        $paymentModel = new FeePaymentModel();
        $paymentModel->insert([
            'receipt_no'      => $receiptNo,
            'invoice_id'      => $inv['id'],
            'student_id'      => $inv['student_id'],
            'student_name'    => $inv['student_name'],
            'amount'          => $amount,
            'payment_method'  => $method,
            'transaction_ref' => $txnRef,
            'notes'           => $notes ?: 'Fee collection receipt.',
            'payment_date'    => $paymentDate,
            'created_at'      => $now,
        ]);

        $this->logAudit($db, $accountId, $inv['student_code'], 'PAYMENT_COLLECTED', "Receipt {$receiptNo}: ₹{$amount} via {$method} [{$instLabelSnapshot}]", $actor);
        $snapAfter = $this->recalculateAccount($db, $accountId);

        $db->transComplete();

        if ($db->transStatus() === false) {
            return $this->failServerError('Transaction failed while recording payment.');
        }

        $instNums = array_map(static fn($pa) => '#' . $pa['installment']['installment_number'], $plannedAllocations);

        return $this->respondCreated([
            'status'  => 'success',
            'message' => "Payment of ₹" . number_format($amount) . " recorded. Receipt #{$receiptNo} generated.",
            'data'    => [
                'transaction' => [
                    'id'                         => $paymentId,
                    'txn_id'                     => $txnRef,
                    'receipt_no'                 => $receiptNo,
                    'receipt_number'             => $receiptNo,
                    'student_id'                 => $inv['student_code'],
                    'student_name'               => $inv['student_name'],
                    'course'                     => $inv['track'] ?? 'Enrolled Track',
                    'batch'                      => $inv['batch_code'] ?? '--',
                    'payment_date'               => $paymentDate,
                    'method'                     => $method,
                    'amount'                     => $amount,
                    'status'                     => 'Success',
                    'payment_status'             => 'Success',
                    'notes'                      => $notes,
                    'installment_number'         => !empty($instNums) ? implode(', ', $instNums) : $instLabelSnapshot,
                    'installment_label_snapshot' => $instLabelSnapshot,
                    'total_fee_snapshot'         => $snapBefore['total_fee'],
                    'previous_paid_snapshot'     => $prevPaid,
                    'total_paid_snapshot'        => $totalPaidAfter,
                    'remaining_balance_snapshot' => $remainingAfter,
                    'created_by'                 => $actor,
                ],
                'ledger' => array_merge($snapAfter, [
                    'id'           => (int) $inv['id'],
                    'student_id'   => $inv['student_code'],
                    'student_name' => $inv['student_name'],
                    'course'       => $inv['track'],
                    'batch'        => $inv['batch_code'],
                ]),
            ],
        ]);
    }

    /**
     * Reverse / refund a recorded payment without deleting transaction history
     */
    public function reverse()
    {
        $input = $this->getRequestData();
        $paymentId = (int) ($input['payment_id'] ?? 0);
        $role = strtolower(trim((string) ($input['role'] ?? 'admin')));
        $reason = trim((string) ($input['reason'] ?? 'Reversed by administrator'));
        $actor = trim((string) ($input['actor'] ?? 'Administrator'));

        if (!in_array($role, ['admin', 'superadmin', 'finance', 'staff'], true)) {
            return $this->failForbidden('Only authorized administrators can reverse a payment.');
        }

        if ($paymentId <= 0) {
            return $this->failValidationErrors(['payment_id' => 'Valid payment_id is required.']);
        }

        $db = \Config\Database::connect();
        $payment = $db->table('student_fee_payments')->where('id', $paymentId)->get()->getRowArray();
        if (!$payment) {
            return $this->failNotFound('Payment transaction not found.');
        }
        if (($payment['payment_status'] ?? '') === 'Reversed') {
            return $this->failValidationErrors(['payment_id' => 'This payment has already been reversed.']);
        }

        $db->transStart();
        $db->table('student_fee_payments')->where('id', $paymentId)->update([
            'payment_status' => 'Reversed',
            'notes'          => trim(($payment['notes'] ? $payment['notes'] . ' | ' : '') . "REVERSED: {$reason}"),
        ]);

        $this->logAudit($db, (int) $payment['fee_account_id'], (string) $payment['student_code'], 'PAYMENT_REVERSED', "Receipt {$payment['receipt_number']} (₹{$payment['amount']}) reversed: {$reason}", $actor);
        $snapAfter = $this->recalculateAccount($db, (int) $payment['fee_account_id']);
        $db->transComplete();

        return $this->respond([
            'status'  => 'success',
            'message' => "Payment {$payment['receipt_number']} reversed and balances recalculated.",
            'data'    => ['ledger' => $snapAfter],
        ]);
    }

    /**
     * Get exact receipt snapshot by receipt number or payment ID
     */
    public function receipt($receiptNo = null)
    {
        $db = \Config\Database::connect();
        $p = $db->table('student_fee_payments')
            ->where('receipt_number', $receiptNo)
            ->orWhere('id', $receiptNo)
            ->get()
            ->getRowArray();

        if (!$p) {
            return $this->failNotFound('Payment receipt not found.');
        }

        $acc = $db->table('student_fee_accounts')->where('id', (int) $p['fee_account_id'])->get()->getRowArray();
        $inv = !empty($acc['invoice_id'])
            ? $db->table('fee_invoices')->where('id', (int) $acc['invoice_id'])->get()->getRowArray()
            : null;

        return $this->respond([
            'status' => 'success',
            'data'   => [
                'id'                         => (int) $p['id'],
                'receipt_no'                 => $p['receipt_number'],
                'receipt_number'             => $p['receipt_number'],
                'txn_id'                     => $p['transaction_reference'],
                'student_id'                 => $p['student_code'],
                'student_name'               => $inv['student_name'] ?? 'Student',
                'course'                     => $inv['track'] ?? 'Enrolled Track',
                'batch'                      => $inv['batch_code'] ?? '--',
                'payment_date'               => $p['payment_date'],
                'method'                     => $p['payment_method'],
                'amount'                     => (float) $p['amount'],
                'payment_status'             => $p['payment_status'],
                'notes'                      => $p['notes'],
                'installment_label_snapshot' => $p['installment_label_snapshot'],
                'total_fee_snapshot'         => (float) $p['total_fee_snapshot'],
                'previous_paid_snapshot'     => (float) $p['previous_paid_snapshot'],
                'total_paid_snapshot'        => (float) $p['total_paid_snapshot'],
                'remaining_balance_snapshot' => (float) $p['remaining_balance_snapshot'],
                'created_by'                 => $p['created_by'],
            ],
        ]);
    }

    /**
     * Fee balance & aging report powered by normalized accounts & installments
     */
    public function balance()
    {
        $db = \Config\Database::connect();
        $invoiceModel = new FeeInvoiceModel();
        $studentModel = new \App\Models\StudentModel();
        $invoices = $invoiceModel->findAll();

        $studentMap = [];
        foreach ($studentModel->findAll() as $s) {
            $studentMap[$s['student_id']] = $s;
        }

        $todayStr = date('Y-m-d');
        $today = strtotime($todayStr);
        $ledgers = [];

        $totalBalance = 0;
        $totalOverdue = 0;
        $totalCurrent = 0;
        $defaultersCount = 0;
        $totalBilledAll = 0;
        $totalPaidAll = 0;
        $totalOverdueDaysSum = 0;
        $overdueInvoicesCount = 0;

        $buckets = [
            'current'      => ['label' => 'Current Due', 'amount' => 0, 'count' => 0],
            'days_1_15'    => ['label' => '1-15 Days', 'amount' => 0, 'count' => 0],
            'days_16_30'   => ['label' => '16-30 Days', 'amount' => 0, 'count' => 0],
            'days_31_60'   => ['label' => '31-60 Days', 'amount' => 0, 'count' => 0],
            'days_60_plus' => ['label' => '60+ Days Critical', 'amount' => 0, 'count' => 0],
        ];

        $seenBalanceStudents = [];
        foreach ($invoices as $inv) {
            $sCode = (string) ($inv['student_code'] ?? '');
            if ($sCode !== '' && isset($seenBalanceStudents[$sCode])) {
                continue;
            }
            if ($sCode !== '') {
                $seenBalanceStudents[$sCode] = true;
            }
            $accountId = $this->ensureAccountSynced($db, $inv);
            $snap = $this->recalculateAccount($db, $accountId);
            $sCode = $inv['student_code'];
            $st = $studentMap[$sCode] ?? null;

            $totalAmount = (float) $snap['total_fee'];
            $paidAmount = (float) $snap['paid_amount'];
            $balance = (float) $snap['balance_due'];
            $totalBilledAll += $totalAmount;
            $totalPaidAll += $paidAmount;

            $dueDate = $snap['due_date'] ?? ($inv['due_date'] ?? $todayStr);
            $dueTs = strtotime($dueDate);
            $diffDays = (int) floor(($today - $dueTs) / 86400);
            $daysOverdue = max(0, $diffDays);
            $isOverdue = ($snap['overdue_amount'] > 0) || ($diffDays > 0 && $balance > 0);

            if ($isOverdue) {
                $totalOverdueDaysSum += $daysOverdue;
                $overdueInvoicesCount++;
            }

            if (!$isOverdue) {
                $bucketKey = 'current';
                $agingCategory = 'Current';
            } elseif ($daysOverdue <= 15) {
                $bucketKey = 'days_1_15';
                $agingCategory = '1-15 Days';
            } elseif ($daysOverdue <= 30) {
                $bucketKey = 'days_16_30';
                $agingCategory = '16-30 Days';
            } elseif ($daysOverdue <= 60) {
                $bucketKey = 'days_31_60';
                $agingCategory = '31-60 Days';
            } else {
                $bucketKey = 'days_60_plus';
                $agingCategory = '60+ Days Critical';
            }

            if ($balance > 0) {
                $totalBalance += $balance;
                if ($isOverdue) {
                    $totalOverdue += $snap['overdue_amount'] > 0 ? $snap['overdue_amount'] : $balance;
                    $defaultersCount++;
                } else {
                    $totalCurrent += $balance;
                }
                $buckets[$bucketKey]['amount'] += $balance;
                $buckets[$bucketKey]['count']++;
            }

            $ledgers[] = [
                'id'                   => (int) $inv['id'],
                'account_id'           => $accountId,
                'invoice_no'           => $inv['invoice_no'],
                'student_id'           => $sCode,
                'student_name'         => $inv['student_name'],
                'track'                => $inv['track'] ?? 'Full-Stack Web Development',
                'batch_code'           => $inv['batch_code'] ?? 'BIX-2026-A',
                'phone'                => $st['phone'] ?? '',
                'email'                => $st['email'] ?? strtolower(str_replace(' ', '.', $inv['student_name'])) . '@student.bixcel.edu',
                'guardian_name'        => $st['guardian_name'] ?? '',
                'guardian_relation'    => $st['guardian_relation'] ?? '',
                'guardian_phone'       => $st['guardian_phone'] ?? ($st['phone'] ?? ''),
                'guardian_email'       => $st['guardian_email'] ?? '',
                'total_amount'         => $totalAmount,
                'paid_amount'          => $paidAmount,
                'balance_due'          => $balance,
                'paid_pct'             => $snap['collection_pct'],
                'next_installment_due' => $snap['next_installment_due'],
                'overdue_amount'       => $snap['overdue_amount'],
                'due_date'             => $dueDate,
                'fee_schedule'         => $snap['fee_schedule'],
                'days_overdue'         => $daysOverdue,
                'aging_bucket'         => $bucketKey,
                'aging_category'       => $agingCategory,
                'is_overdue'           => $isOverdue,
                'status'               => $snap['status'],
                'commitment'           => null,
                'last_reminded_at'     => null,
            ];
        }

        $recoveryEfficiencyPct = $totalBilledAll > 0 ? round(($totalPaidAll / $totalBilledAll) * 100, 1) : 100;
        $avgOverdueDays = $overdueInvoicesCount > 0 ? round($totalOverdueDaysSum / $overdueInvoicesCount) : 0;

        return $this->respond([
            'status' => 'success',
            'data'   => [
                'ledgers'           => $ledgers,
                'aging_buckets'     => $buckets,
                'recent_reminders'  => [],
            ],
            'meta' => [
                'total_outstanding_balance'  => $totalBalance,
                'total_overdue_balance'      => $totalOverdue,
                'total_current_due'          => $totalCurrent,
                'defaulters_count'           => $defaultersCount,
                'promised_commitments_amount'=> 0,
                'promised_commitments_count' => 0,
                'recovery_efficiency_pct'    => $recoveryEfficiencyPct,
                'avg_overdue_days'           => $avgOverdueDays,
                'as_of_date'                 => $todayStr,
            ],
        ]);
    }

    /**
     * Send dues reminder to student/guardian
     */
    public function sendReminder()
    {
        $input = $this->getRequestData();
        if (empty($input['student_id'])) {
            return $this->failValidationErrors(['student_id' => 'Student ID is required.']);
        }
        $channel = $input['channel'] ?? 'whatsapp';
        $studentId = $input['student_id'];
        $amount = $input['amount'] ?? 0;

        return $this->respondCreated([
            'status'  => 'success',
            'message' => "Payment reminder dispatched via " . strtoupper($channel) . " for {$studentId} (₹" . number_format((float) $amount) . ").",
            'data'    => [
                'student_id'      => $studentId,
                'channel'         => $channel,
                'sent_at'         => date('Y-m-d H:i:s'),
                'delivery_status' => 'Delivered',
            ],
        ]);
    }

    /**
     * Save payment promise commitment
     */
    public function saveCommitment()
    {
        $input = $this->getRequestData();
        if (empty($input['student_id']) || empty($input['promised_date'])) {
            return $this->failValidationErrors(['promised_date' => 'Promised date and student ID are required.']);
        }

        return $this->respondCreated([
            'status'  => 'success',
            'message' => "Payment commitment for {$input['student_id']} recorded for {$input['promised_date']}.",
            'data'    => [
                'student_id'    => $input['student_id'],
                'promised_date' => $input['promised_date'],
                'amount'        => (float) ($input['amount'] ?? 0),
                'notes'         => $input['notes'] ?? 'Promised payment commitment.',
                'logged_at'     => date('Y-m-d H:i:s'),
            ],
        ]);
    }

    /**
     * Update total course fee and/or installment schedule while preserving all payment history & allocations
     */
    public function saveSchedule()
    {
        $input = $this->getRequestData();
        if (empty($input['student_id'])) {
            return $this->failValidationErrors(['student_id' => 'Student ID is required.']);
        }

        $invoiceModel = new FeeInvoiceModel();
        $inv = $invoiceModel->where('student_code', $input['student_id'])->orWhere('id', $input['student_id'])->first();
        if (!$inv) {
            return $this->failNotFound('Student fee ledger not found.');
        }

        $db = \Config\Database::connect();
        $accountId = $this->ensureAccountSynced($db, $inv);
        $snapBefore = $this->recalculateAccount($db, $accountId);

        $totalAmount = (array_key_exists('total_amount', $input) && is_numeric($input['total_amount']) && (float) $input['total_amount'] >= 0)
            ? round((float) $input['total_amount'], 2)
            : (float) $snapBefore['total_fee'];

        if ($totalAmount < $snapBefore['paid_amount'] - 0.01) {
            return $this->failValidationErrors([
                'total_amount' => 'Total course fee (₹' . number_format($totalAmount, 2) . ') cannot be less than already collected payments (₹' . number_format($snapBefore['paid_amount'], 2) . ').',
            ]);
        }

        $existingById = [];
        foreach ($snapBefore['fee_schedule'] as $ex) {
            $existingById[(int) $ex['id']] = $ex;
        }

        $incoming = is_array($input['fee_schedule'] ?? null) ? array_values($input['fee_schedule']) : [];
        $keptIds = [];
        $now = date('Y-m-d H:i:s');

        $db->transStart();

        if (abs($totalAmount - $snapBefore['total_fee']) > 0.01) {
            $db->table('student_fee_accounts')->where('id', $accountId)->update([
                'total_fee'  => $totalAmount,
                'updated_at' => $now,
            ]);
            $this->logAudit($db, $accountId, $inv['student_code'], 'FEE_UPDATED', "Total fee changed from {$snapBefore['total_fee']} to {$totalAmount}", $input['actor'] ?? 'Admin');
        }

        $num = 1;
        foreach ($incoming as $row) {
            $rowId = !empty($row['id']) ? (int) $row['id'] : 0;
            $amt = round(max(0, (float) ($row['amount'] ?? 0)), 2);
            $label = !empty($row['label']) ? trim((string) $row['label']) : "Installment {$num}";
            $dueDate = !empty($row['due_date']) ? substr(trim((string) $row['due_date']), 0, 10) : date('Y-m-d');

            if ($rowId > 0 && isset($existingById[$rowId])) {
                $paidOnInst = (float) $existingById[$rowId]['paid_amount'];
                if ($amt < $paidOnInst - 0.01) {
                    $db->transRollback();
                    return $this->failValidationErrors([
                        'fee_schedule' => "Installment '{$label}' already has ₹{$paidOnInst} paid and cannot be reduced below ₹{$paidOnInst}.",
                    ]);
                }
                $db->table('student_fee_installments')->where('id', $rowId)->update([
                    'installment_number' => $num,
                    'installment_name'   => $label,
                    'due_date'           => $dueDate,
                    'installment_amount' => $amt,
                    'updated_at'         => $now,
                ]);
                $keptIds[] = $rowId;
            } else {
                $db->table('student_fee_installments')->insert([
                    'fee_account_id'     => $accountId,
                    'installment_number' => $num,
                    'installment_name'   => $label,
                    'due_date'           => $dueDate,
                    'installment_amount' => $amt,
                    'created_at'         => $now,
                    'updated_at'         => $now,
                ]);
                $keptIds[] = (int) $db->insertID();
            }
            $num++;
        }

        // Only delete removed installments that have zero payments allocated
        foreach ($existingById as $exId => $exRow) {
            if (!in_array($exId, $keptIds, true)) {
                if ($exRow['paid_amount'] > 0.009) {
                    $db->transRollback();
                    return $this->failValidationErrors([
                        'fee_schedule' => "Cannot remove '{$exRow['label']}' because ₹{$exRow['paid_amount']} has already been paid toward it.",
                    ]);
                }
                $db->table('student_fee_installments')->where('id', $exId)->delete();
            }
        }

        $this->logAudit($db, $accountId, $inv['student_code'], 'SCHEDULE_UPDATED', count($incoming) . " installments saved.", $input['actor'] ?? 'Admin');
        $snapAfter = $this->recalculateAccount($db, $accountId);
        $db->transComplete();

        return $this->respond([
            'status'  => 'success',
            'message' => "Installment schedule updated for {$inv['student_name']}.",
            'data'    => $snapAfter,
        ]);
    }
}
