<?php

namespace App\Controllers\Api;

use App\Libraries\DatabaseBootstrapper;
use App\Models\AuditLogModel;
use App\Models\CourseModel;
use App\Models\FeeInvoiceModel;
use App\Models\FeePaymentModel;
use App\Models\ProgressModel;
use App\Models\StudentEnrollmentModel;
use App\Models\StudentModel;
use App\Models\UserModel;

class AdmissionController extends BaseApiController
{
    protected $format = 'json';

    public function __construct()
    {
        DatabaseBootstrapper::ensureInitialized();
        $this->request ??= \Config\Services::request();
        $this->response ??= \Config\Services::response();
    }

    /**
     * List all student admissions (Drafts & Submitted) with child records
     */
    public function index()
    {
        $db = \Config\Database::connect();
        $rows = $db->table('student_admissions')
            ->orderBy('id', 'DESC')
            ->get()
            ->getResultArray();

        $formatted = [];
        foreach ($rows as $r) {
            $formatted[] = $this->hydrateAdmission($db, $r);
        }

        $draftCount = count(array_filter($formatted, static fn($a) => ($a['status'] ?? '') === 'Draft'));
        $submittedCount = count(array_filter($formatted, static fn($a) => ($a['status'] ?? '') === 'Submitted'));

        return $this->respond([
            'status' => 'success',
            'data'   => $formatted,
            'meta'   => [
                'total'     => count($formatted),
                'drafts'    => $draftCount,
                'submitted' => $submittedCount,
            ],
        ]);
    }

    /**
     * Show single admission record
     */
    public function show($id = null)
    {
        $db = \Config\Database::connect();
        $row = $db->table('student_admissions')
            ->groupStart()
                ->where('id', $id)
                ->orWhere('admission_no', $id)
            ->groupEnd()
            ->get()
            ->getRowArray();

        if (!$row) {
            return $this->failNotFound('Admission record not found.');
        }

        return $this->respond([
            'status' => 'success',
            'data'   => $this->hydrateAdmission($db, $row),
        ]);
    }

    /**
     * Generate next unique admission number
     */
    public function nextNumber()
    {
        $db = \Config\Database::connect();
        $year = date('Y');
        $prefix = "ADM-{$year}-";

        $last = $db->table('student_admissions')
            ->like('admission_no', $prefix, 'after')
            ->orderBy('id', 'DESC')
            ->get()
            ->getRowArray();

        $nextSeq = 1;
        if ($last && !empty($last['admission_no'])) {
            $parts = explode('-', $last['admission_no']);
            $lastNum = (int) end($parts);
            $nextSeq = $lastNum + 1;
        } else {
            $count = $db->table('student_admissions')->countAllResults();
            $nextSeq = $count + 1;
        }

        $candidate = $prefix . str_pad((string) $nextSeq, 4, '0', STR_PAD_LEFT);
        while ($db->table('student_admissions')->where('admission_no', $candidate)->countAllResults() > 0) {
            $nextSeq++;
            $candidate = $prefix . str_pad((string) $nextSeq, 4, '0', STR_PAD_LEFT);
        }

        return $this->respond([
            'status'       => 'success',
            'admission_no' => $candidate,
        ]);
    }

    /**
     * Check duplicate student by phone or email
     */
    public function checkDuplicate()
    {
        $phone = trim((string) ($this->request->getGet('phone') ?? ''));
        $email = trim((string) ($this->request->getGet('email') ?? ''));
        $excludeAdmissionId = (int) ($this->request->getGet('exclude_id') ?? 0);

        $db = \Config\Database::connect();
        $matches = [];

        if ($phone !== '') {
            $cleanPhone = preg_replace('/\D+/', '', $phone);
            $students = $db->table('students')->get()->getResultArray();
            foreach ($students as $s) {
                $sp = preg_replace('/\D+/', '', (string) ($s['phone'] ?? ''));
                if ($cleanPhone !== '' && ($sp === $cleanPhone || str_ends_with($sp, $cleanPhone) || str_ends_with($cleanPhone, $sp))) {
                    $matches[] = [
                        'source'     => 'Student Master',
                        'student_id' => $s['student_id'],
                        'full_name'  => $s['full_name'],
                        'phone'      => $s['phone'],
                        'email'      => $s['email'] ?? '',
                    ];
                }
            }

            $admQuery = $db->table('student_admissions');
            if ($excludeAdmissionId > 0) {
                $admQuery->where('id !=', $excludeAdmissionId);
            }
            $admissions = $admQuery->get()->getResultArray();
            foreach ($admissions as $a) {
                $ap = preg_replace('/\D+/', '', (string) ($a['contact_number'] ?? ''));
                if ($cleanPhone !== '' && $ap === $cleanPhone) {
                    $matches[] = [
                        'source'       => 'Admission (' . ($a['status'] ?? 'Draft') . ')',
                        'admission_no' => $a['admission_no'],
                        'full_name'    => $a['full_name'] ?? '',
                        'phone'        => $a['contact_number'],
                        'email'        => $a['email'] ?? '',
                    ];
                }
            }
        }

        if ($email !== '' && empty($matches)) {
            $studentByEmail = $db->table('students')->where('LOWER(email)', strtolower($email))->get()->getRowArray();
            if ($studentByEmail) {
                $matches[] = [
                    'source'     => 'Student Master',
                    'student_id' => $studentByEmail['student_id'],
                    'full_name'  => $studentByEmail['full_name'],
                    'phone'      => $studentByEmail['phone'],
                    'email'      => $studentByEmail['email'],
                ];
            }
        }

        return $this->respond([
            'status'    => 'success',
            'duplicate' => count($matches) > 0,
            'matches'   => $matches,
        ]);
    }

    /**
     * Save or update a Draft admission (preserves all entered data without strict required checks)
     */
    public function saveDraft()
    {
        $input = $this->getRequestData();
        $db = \Config\Database::connect();
        $now = date('Y-m-d H:i:s');
        $actor = $this->resolveActor($input);

        $admissionId = (int) ($input['id'] ?? 0);
        $admissionNo = trim((string) ($input['admission_no'] ?? ''));

        if ($admissionNo === '') {
            $admissionNo = 'ADM-' . date('Y') . '-' . str_pad((string) rand(1000, 9999), 4, '0', STR_PAD_LEFT);
        }

        // Check admission_no uniqueness across other records
        $existingByNo = $db->table('student_admissions')->where('admission_no', $admissionNo)->get()->getRowArray();
        if ($existingByNo && (int) $existingByNo['id'] !== $admissionId) {
            return $this->failValidationErrors(['admission_no' => "Admission Number {$admissionNo} already exists."]);
        }

        $record = $this->extractAdmissionRow($input, 'Draft', $actor, $now, $admissionNo);

        if ($admissionId > 0) {
            unset($record['created_by'], $record['created_at']);
            $db->table('student_admissions')->where('id', $admissionId)->update($record);
        } else {
            $db->table('student_admissions')->insert($record);
            $admissionId = (int) $db->insertID();
        }

        $this->syncChildRecords($db, $admissionId, $input);

        $saved = $db->table('student_admissions')->where('id', $admissionId)->get()->getRowArray();

        return $this->respond([
            'status'  => 'success',
            'message' => "Admission draft {$admissionNo} saved.",
            'data'    => $this->hydrateAdmission($db, $saved),
        ]);
    }

    /**
     * Final Admission Submission with full validation and DB transaction
     */
    public function submit()
    {
        $input = $this->getRequestData();
        $db = \Config\Database::connect();
        $now = date('Y-m-d H:i:s');
        $actor = $this->resolveActor($input);

        // Server-side validation
        $errors = [];
        if (empty(trim((string) ($input['admission_date'] ?? '')))) {
            $errors['admission_date'] = 'Admission Date is required.';
        }
        $admissionNo = trim((string) ($input['admission_no'] ?? ''));
        if ($admissionNo === '') {
            $errors['admission_no'] = 'Admission Number is required.';
        }
        if (empty(trim((string) ($input['full_name'] ?? '')))) {
            $errors['full_name'] = 'Full Name is required.';
        }
        if (empty(trim((string) ($input['dob'] ?? '')))) {
            $errors['dob'] = 'Date of Birth is required.';
        }
        if (empty(trim((string) ($input['gender'] ?? '')))) {
            $errors['gender'] = 'Gender is required.';
        }
        if (empty(trim((string) ($input['guardian_name'] ?? '')))) {
            $errors['guardian_name'] = "Father's / Spouse's / Guardian's Name is required.";
        }
        $contactDigits = preg_replace('/\D+/', '', (string) ($input['contact_number'] ?? ''));
        if (strlen($contactDigits) === 12 && str_starts_with($contactDigits, '91')) {
            $contactDigits = substr($contactDigits, 2);
        } elseif (strlen($contactDigits) === 11 && str_starts_with($contactDigits, '0')) {
            $contactDigits = substr($contactDigits, 1);
        }
        if ($contactDigits === '') {
            $errors['contact_number'] = 'Contact Number is required.';
        } elseif (strlen($contactDigits) !== 10 || !preg_match('/^[6-9]\d{9}$/', $contactDigits)) {
            $errors['contact_number'] = 'Contact Number must be a valid 10-digit mobile number.';
        }
        if (!empty($input['email']) && !filter_var(trim((string) $input['email']), FILTER_VALIDATE_EMAIL)) {
            $errors['email'] = 'Enter a valid Email ID.';
        }
        if (!empty($input['aadhaar_number'])) {
            $aadhaarDigits = preg_replace('/[\s-]+/', '', (string) $input['aadhaar_number']);
            if (!preg_match('/^\d{12}$/', $aadhaarDigits)) {
                $errors['aadhaar_number'] = 'Aadhaar Number must be 12 digits.';
            }
        }
        if (!empty($input['pincode']) && !preg_match('/^[1-9]\d{5}$/', trim((string) $input['pincode']))) {
            $errors['pincode'] = 'Pincode must be a valid 6-digit code.';
        }
        if (empty(trim((string) ($input['permanent_address'] ?? '')))) {
            $errors['permanent_address'] = 'Permanent Address is required.';
        }
        if (empty(trim((string) ($input['course_name'] ?? '')))) {
            $errors['course_name'] = 'Course selection is required.';
        }
        if (($input['hear_about_us'] ?? '') === 'Other Reference' && empty(trim((string) ($input['other_reference_desc'] ?? '')))) {
            $errors['other_reference_desc'] = 'Other Reference description is required.';
        }
        if (($input['hear_about_us'] ?? '') === 'Student Reference' && empty(trim((string) ($input['referred_by'] ?? '')))) {
            $errors['referred_by'] = 'Referring student is required.';
        }
        if (!empty($input['course_start_date']) && !empty($input['course_end_date'])) {
            if (strtotime((string) $input['course_end_date']) < strtotime((string) $input['course_start_date'])) {
                $errors['course_end_date'] = 'Course End Date cannot precede Course Start Date.';
            }
        }
        $finalFee = (float) ($input['final_course_fee'] ?? 0);
        $paidAmount = (float) ($input['paid_amount'] ?? 0);
        $authorisedAdjustment = !empty($input['authorised_adjustment']);
        if ($paidAmount > $finalFee && !$authorisedAdjustment && $finalFee > 0) {
            $errors['paid_amount'] = 'Paid Amount cannot exceed Final Course Fee without authorised adjustment.';
        }

        $admissionId = (int) ($input['id'] ?? 0);
        if ($admissionNo !== '') {
            $existingByNo = $db->table('student_admissions')->where('admission_no', $admissionNo)->get()->getRowArray();
            if ($existingByNo && (int) $existingByNo['id'] !== $admissionId) {
                $errors['admission_no'] = "Admission Number {$admissionNo} is already in use.";
            }
        }

        if (!empty($errors)) {
            return $this->failValidationErrors($errors);
        }

        $db->transStart();

        // 1. Create or reuse Student Master record
        $studentModel = new StudentModel();
        $studentId = !empty($input['existing_student_id']) ? (int) $input['existing_student_id'] : 0;
        $studentCode = trim((string) ($input['student_code'] ?? ''));

        $existingStudent = null;
        if ($studentId > 0) {
            $existingStudent = $studentModel->find($studentId);
        } elseif ($studentCode !== '') {
            $existingStudent = $studentModel->where('student_id', $studentCode)->first();
        }

        $fullName = trim((string) $input['full_name']);
        $phone = trim((string) $input['contact_number']);
        $email = !empty($input['email'])
            ? trim((string) $input['email'])
            : strtolower(preg_replace('/[^a-zA-Z0-9]+/', '.', $fullName)) . '@student.bixcel.edu';
        $username = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '.', $fullName));
        $rawPassword = 'Student@123';
        $hashedPassword = password_hash($rawPassword, PASSWORD_DEFAULT);

        if ($existingStudent) {
            $studentId = (int) $existingStudent['id'];
            $studentCode = $existingStudent['student_id'];
            $studentModel->update($studentId, [
                'full_name'      => $fullName,
                'phone'          => $phone,
                'email'          => $email,
                'dob'            => $input['dob'],
                'gender'         => $input['gender'],
                'blood_group'    => $input['blood_group'] ?? 'O+',
                'address'        => $input['permanent_address'],
                'guardian_name'  => trim((string) $input['guardian_name']),
                'guardian_phone' => !empty($input['alternate_number']) ? trim((string) $input['alternate_number']) : $phone,
                'avatar'         => !empty($input['photo']) ? $input['photo'] : ($existingStudent['avatar'] ?? null),
                'status'         => 'Active',
                'updated_at'     => $now,
            ]);
        } else {
            $totalStudents = $studentModel->countAllResults();
            $nextNum = 845 + $totalStudents;
            $studentCode = 'STU-' . date('Y') . '-' . str_pad((string) $nextNum, 4, '0', STR_PAD_LEFT);
            while ($studentModel->where('student_id', $studentCode)->countAllResults() > 0) {
                $nextNum++;
                $studentCode = 'STU-' . date('Y') . '-' . str_pad((string) $nextNum, 4, '0', STR_PAD_LEFT);
            }

            $studentId = (int) $studentModel->insert([
                'student_id'        => $studentCode,
                'full_name'         => $fullName,
                'username'          => $username,
                'password'          => $hashedPassword,
                'raw_password'      => $rawPassword,
                'avatar'            => $input['photo'] ?? null,
                'guardian_name'     => trim((string) $input['guardian_name']),
                'guardian_relation' => 'Guardian',
                'guardian_phone'    => !empty($input['alternate_number']) ? trim((string) $input['alternate_number']) : $phone,
                'guardian_email'    => '',
                'phone'             => $phone,
                'email'             => $email,
                'dob'               => $input['dob'],
                'gender'            => $input['gender'],
                'blood_group'       => $input['blood_group'] ?? 'O+',
                'address'           => $input['permanent_address'],
                'status'            => 'Active',
                'created_at'        => $now,
                'updated_at'        => $now,
            ]);

            // Sync portal user account
            try {
                $userModel = new UserModel();
                $existingUser = $userModel->where('emp_id', $studentCode)->orWhere('email', $email)->first();
                $userData = [
                    'name'       => $fullName,
                    'username'   => $username,
                    'email'      => $email,
                    'password'   => $hashedPassword,
                    'emp_id'     => $studentCode,
                    'role'       => 'Student',
                    'role_code'  => 'ROLE_STUDENT',
                    'department' => trim((string) $input['course_name']),
                    'phone'      => $phone,
                    'status'     => 'Active',
                    'avatar'     => $input['photo'] ?? '',
                ];
                if ($existingUser) {
                    $userModel->update($existingUser['id'], $userData);
                } else {
                    $userModel->insert($userData);
                }
            } catch (\Throwable $e) {
                log_message('error', 'Admission user sync error: ' . $e->getMessage());
            }
        }

        // 2. Create Student Enrollment
        $courseName = trim((string) $input['course_name']);
        $courseModel = new CourseModel();
        $courseRow = !empty($input['course_id'])
            ? $courseModel->find((int) $input['course_id'])
            : $courseModel->where('title', $courseName)->first();

        $batchCode = trim((string) ($input['batch_code'] ?? ''));
        $startDate = !empty($input['course_start_date']) ? $input['course_start_date'] : date('Y-m-d');
        $endDate = !empty($input['course_end_date']) ? $input['course_end_date'] : date('Y-m-d', strtotime('+3 months'));
        $dueAmount = max(0, $finalFee - $paidAmount);
        $dueDate = !empty($input['due_date']) ? $input['due_date'] : date('Y-m-d', strtotime('+30 days'));
        $paymentRecords = is_array($input['payment_records'] ?? null) ? $input['payment_records'] : [];
        $primaryMethod = !empty($paymentRecords[0]['method']) ? $paymentRecords[0]['method'] : 'UPI';

        $durationDays = 0;
        if (!empty($input['course_duration']) && preg_match('/(\d+)/', (string) $input['course_duration'], $m)) {
            $durationDays = (int) $m[1];
        } elseif ($courseRow && !empty($courseRow['days'])) {
            $durationDays = (int) $courseRow['days'];
        }

        $courseMode = ($input['course_mode'] ?? 'standard') === 'custom' ? 'custom' : 'standard';
        $customModules = is_array($input['custom_modules'] ?? null) ? array_values($input['custom_modules']) : [];
        $totalModules = 0;
        if ($courseMode === 'custom' && !empty($customModules)) {
            $totalModules = count($customModules);
            if ($durationDays <= 0) {
                foreach ($customModules as $cm) {
                    $durationDays += (int) ($cm['active_days'] ?? $cm['duration_days'] ?? 0);
                }
            }
        } elseif ($courseRow && !empty($courseRow['modules'])) {
            $decodedMods = is_string($courseRow['modules']) ? json_decode($courseRow['modules'], true) : $courseRow['modules'];
            if (is_array($decodedMods)) {
                $totalModules = count($decodedMods);
            }
        }

        $feeSchedule = is_array($input['fee_schedule'] ?? null) ? array_values($input['fee_schedule']) : [];
        if (empty($input['due_date']) && !empty($feeSchedule[0]['due_date'])) {
            $dueDate = $feeSchedule[0]['due_date'];
        }
        $feeScheduleJson = !empty($feeSchedule) ? json_encode($feeSchedule) : null;

        $enrollmentModel = new StudentEnrollmentModel();
        $enrollmentModel->insert([
            'student_id'     => $studentId,
            'student_code'   => $studentCode,
            'track'          => $courseName,
            'category'       => $courseMode === 'custom' ? 'Custom Modular' : ($courseRow['category'] ?? 'General'),
            'batch_id'       => $batchCode,
            'start_date'     => $startDate,
            'end_date'       => $endDate,
            'total_days'     => $durationDays,
            'total_modules'  => $totalModules,
            'status'         => 'Active',
            'tuition_fee'    => $finalFee,
            'paid_amount'    => $paidAmount,
            'balance_amount' => $dueAmount,
            'due_date'       => $dueDate,
            'fee_schedule'   => $feeScheduleJson,
            'plan'           => $dueAmount > 0 ? 'Installments' : 'Full Payment',
            'payment_method' => $primaryMethod,
            'created_at'     => $now,
            'updated_at'     => $now,
        ]);

        if ($courseMode === 'custom' && !empty($customModules) && $db->tableExists('student_enrolled_modules')) {
            foreach ($customModules as $cm) {
                $db->table('student_enrolled_modules')->insert([
                    'student_id'     => $studentId,
                    'student_code'   => $studentCode,
                    'module_code'    => (string) ($cm['code'] ?? ''),
                    'title'          => (string) ($cm['title'] ?? ''),
                    'days'           => (int) ($cm['active_days'] ?? $cm['duration_days'] ?? 0),
                    'is_core'        => 1,
                    'status'         => 'In Progress',
                    'completion_pct' => 0,
                    'created_at'     => $now,
                    'updated_at'     => $now,
                ]);
            }
        }

        // 3. Create Fee Invoice & Payment Records
        $invoiceModel = new FeeInvoiceModel();
        $invoiceNo = 'INV-' . date('Y') . '-' . str_pad((string) rand(100, 999), 3, '0', STR_PAD_LEFT);
        $invoiceStatus = $dueAmount <= 0 ? 'Paid' : ($paidAmount > 0 ? 'Partial Payment' : 'Pending');

        $invoiceId = (int) $invoiceModel->insert([
            'invoice_no'     => $invoiceNo,
            'student_id'     => $studentId,
            'student_code'   => $studentCode,
            'student_name'   => $fullName,
            'track'          => $courseName,
            'batch_code'     => $batchCode,
            'total_amount'   => $finalFee,
            'paid_amount'    => $paidAmount,
            'balance_amount' => $dueAmount,
            'due_date'       => $dueDate,
            'fee_schedule'   => $feeScheduleJson,
            'status'         => $invoiceStatus,
            'created_at'     => $now,
            'updated_at'     => $now,
        ]);

        if ($paidAmount > 0) {
            if (!empty($paymentRecords)) {
                foreach ($paymentRecords as $pr) {
                    $pAmt = (float) ($pr['amount'] ?? 0);
                    if ($pAmt <= 0) {
                        continue;
                    }
                    $totalPayments = $db->table('fee_payments')->countAllResults();
                    $receiptNo = 'RCP-' . date('Y') . '-0' . (450 + $totalPayments + 1);
                    $db->table('fee_payments')->insert([
                        'receipt_no'      => $receiptNo,
                        'invoice_id'      => $invoiceId,
                        'student_id'      => $studentId,
                        'student_name'    => $fullName,
                        'amount'          => $pAmt,
                        'payment_method'  => $pr['method'] ?? 'Cash',
                        'transaction_ref' => !empty($pr['reference']) ? $pr['reference'] : ('TXN-' . date('Y') . '-' . rand(1000, 9999)),
                        'notes'           => !empty($pr['notes']) ? $pr['notes'] : "Admission fee payment ({$admissionNo})",
                        'payment_date'    => !empty($pr['date']) ? $pr['date'] : date('Y-m-d'),
                        'created_at'      => $now,
                    ]);
                }
            } else {
                $totalPayments = $db->table('fee_payments')->countAllResults();
                $receiptNo = 'RCP-' . date('Y') . '-0' . (450 + $totalPayments + 1);
                $db->table('fee_payments')->insert([
                    'receipt_no'      => $receiptNo,
                    'invoice_id'      => $invoiceId,
                    'student_id'      => $studentId,
                    'student_name'    => $fullName,
                    'amount'          => $paidAmount,
                    'payment_method'  => $primaryMethod,
                    'transaction_ref' => 'TXN-' . date('Y') . '-' . rand(1000, 9999),
                    'notes'           => "Admission fee payment ({$admissionNo})",
                    'payment_date'    => date('Y-m-d'),
                    'created_at'      => $now,
                ]);
            }
        }

        // 4. Initialize Student Progress
        $progressModel = new ProgressModel();
        $existingProgress = $progressModel->where('student_code', $studentCode)->first();
        if (!$existingProgress) {
            $progressModel->insert([
                'student_id'                 => $studentId,
                'student_code'               => $studentCode,
                'track'                      => $courseName,
                'batch_code'                 => $batchCode,
                'cumulative_gpa'             => 4.00,
                'percentile'                 => 'Top 10%',
                'syllabus_completed_credits' => 0,
                'syllabus_total_credits'     => $durationDays,
                'average_score'              => 100,
                'attendance_rate'            => 100,
                'cleared_milestones'         => 0,
                'total_milestones'           => 5,
                'created_at'                 => $now,
                'updated_at'                 => $now,
            ]);
        }

        // 5. Save Admission Record + Child Tables
        $input['student_id'] = $studentId;
        $input['student_code'] = $studentCode;
        $record = $this->extractAdmissionRow($input, 'Submitted', $actor, $now, $admissionNo);
        $record['terms_accepted_at'] = $now;

        if ($admissionId > 0) {
            unset($record['created_by'], $record['created_at']);
            $db->table('student_admissions')->where('id', $admissionId)->update($record);
        } else {
            $db->table('student_admissions')->insert($record);
            $admissionId = (int) $db->insertID();
        }

        $this->syncChildRecords($db, $admissionId, $input);

        // 6. Audit Log
        try {
            $db->table('audit_logs')->insert([
                'log_code'    => 'AUD-' . date('YmdHis') . '-' . rand(10, 99),
                'actor_name'  => $actor,
                'actor_role'  => $input['actor_role'] ?? 'Admin',
                'module'      => 'Admissions',
                'action'      => 'ADMISSION_SUBMITTED',
                'action_type' => 'CREATE',
                'summary'     => "Admitted {$fullName} ({$studentCode}) to {$courseName} [Fee: ₹{$finalFee}, Paid: ₹{$paidAmount}]",
                'severity'    => 'Info',
                'status'      => 'Success',
                'created_at'  => $now,
            ]);
        } catch (\Throwable $e) {
            log_message('error', 'Admission audit log error: ' . $e->getMessage());
        }

        $db->transComplete();

        if ($db->transStatus() === false) {
            return $this->failServerError('Failed to submit student admission due to a database transaction error.');
        }

        $saved = $db->table('student_admissions')->where('id', $admissionId)->get()->getRowArray();

        return $this->respondCreated([
            'status'  => 'success',
            'message' => "Student Admission {$admissionNo} submitted successfully! Student ID: {$studentCode}.",
            'data'    => $this->hydrateAdmission($db, $saved),
        ]);
    }

    /**
     * Delete a draft admission
     */
    public function delete($id = null)
    {
        $db = \Config\Database::connect();
        $row = $db->table('student_admissions')->where('id', $id)->get()->getRowArray();
        if (!$row) {
            return $this->failNotFound('Admission record not found.');
        }

        $db->table('student_admission_educations')->where('admission_id', $id)->delete();
        $db->table('student_admission_certifications')->where('admission_id', $id)->delete();
        $db->table('student_admission_documents')->where('admission_id', $id)->delete();
        $db->table('student_admissions')->where('id', $id)->delete();

        return $this->respond([
            'status'  => 'success',
            'message' => 'Admission record deleted.',
        ]);
    }

    private function resolveActor(array $input): string
    {
        if (!empty($input['actor_name'])) {
            return trim((string) $input['actor_name']);
        }
        return 'Admin Staff';
    }

    private function extractAdmissionRow(array $input, string $status, string $actor, string $now, string $admissionNo): array
    {
        $profStatus = $input['professional_status'] ?? [];
        if (is_array($profStatus)) {
            $profStatus = json_encode(array_values($profStatus));
        }

        $payRecords = $input['payment_records'] ?? [];
        if (is_array($payRecords)) {
            $payRecords = json_encode(array_values($payRecords));
        }

        return [
            'admission_no'           => $admissionNo,
            'admission_date'         => !empty($input['admission_date']) ? $input['admission_date'] : date('Y-m-d'),
            'student_id'             => !empty($input['student_id']) ? (int) $input['student_id'] : null,
            'student_code'           => !empty($input['student_code']) ? trim((string) $input['student_code']) : null,
            'status'                 => $status,
            'photo'                  => $input['photo'] ?? null,
            'full_name'              => trim((string) ($input['full_name'] ?? '')),
            'dob'                    => !empty($input['dob']) ? $input['dob'] : null,
            'gender'                 => $input['gender'] ?? '',
            'guardian_name'          => trim((string) ($input['guardian_name'] ?? '')),
            'contact_number'         => trim((string) ($input['contact_number'] ?? '')),
            'alternate_number'       => trim((string) ($input['alternate_number'] ?? '')),
            'email'                  => trim((string) ($input['email'] ?? '')),
            'aadhaar_number'         => trim((string) ($input['aadhaar_number'] ?? '')),
            'permanent_address'      => trim((string) ($input['permanent_address'] ?? '')),
            'blood_group'            => $input['blood_group'] ?? '',
            'state'                  => $input['state'] ?? '',
            'pincode'                => trim((string) ($input['pincode'] ?? '')),
            'professional_status'    => $profStatus,
            'course_mode'            => ($input['course_mode'] ?? 'standard') === 'custom' ? 'custom' : 'standard',
            'course_id'              => !empty($input['course_id']) ? (int) $input['course_id'] : null,
            'course_name'            => trim((string) ($input['course_name'] ?? '')),
            'custom_modules'         => json_encode(is_array($input['custom_modules'] ?? null) ? array_values($input['custom_modules']) : []),
            'preferred_batch_time'   => $input['preferred_batch_time'] ?? '',
            'learning_mode'          => $input['learning_mode'] ?? '',
            'expected_start_date'    => !empty($input['expected_start_date']) ? $input['expected_start_date'] : null,
            'prior_knowledge'        => $input['prior_knowledge'] ?? '',
            'course_purpose'         => $input['course_purpose'] ?? '',
            'passion'                => trim((string) ($input['passion'] ?? '')),
            'desire'                 => trim((string) ($input['desire'] ?? '')),
            'has_previous_cert'      => $input['has_previous_cert'] ?? 'No',
            'hear_about_us'          => is_array($input['hear_about_us'] ?? null) ? implode(', ', $input['hear_about_us']) : ($input['hear_about_us'] ?? ''),
            'other_reference_desc'   => trim((string) ($input['other_reference_desc'] ?? '')),
            'referred_by'            => trim((string) ($input['referred_by'] ?? '')),
            'walkin_done_by'         => $input['walkin_done_by'] ?? '',
            'admission_taken_by'     => $input['admission_taken_by'] ?? '',
            'demo_class_done_by'     => $input['demo_class_done_by'] ?? '',
            'course_start_date'      => !empty($input['course_start_date']) ? $input['course_start_date'] : null,
            'course_end_date'        => !empty($input['course_end_date']) ? $input['course_end_date'] : null,
            'course_duration'        => trim((string) ($input['course_duration'] ?? '')),
            'daily_duration'         => trim((string) ($input['daily_duration'] ?? '')),
            'batch_timing'           => trim((string) ($input['batch_timing'] ?? '')),
            'batch_id'               => !empty($input['batch_id']) ? (int) $input['batch_id'] : null,
            'batch_code'             => trim((string) ($input['batch_code'] ?? '')),
            'course_fee'             => (float) ($input['course_fee'] ?? 0),
            'discount_type'          => $input['discount_type'] ?? 'amount',
            'discount_value'         => (float) ($input['discount_value'] ?? 0),
            'final_course_fee'       => (float) ($input['final_course_fee'] ?? 0),
            'paid_amount'            => (float) ($input['paid_amount'] ?? 0),
            'due_amount'             => (float) ($input['due_amount'] ?? 0),
            'due_date'               => !empty($input['due_date']) ? $input['due_date'] : null,
            'authorised_adjustment'  => !empty($input['authorised_adjustment']) ? 1 : 0,
            'payment_records'        => $payRecords,
            'emergency_name'         => trim((string) ($input['emergency_name'] ?? '')),
            'emergency_relationship' => trim((string) ($input['emergency_relationship'] ?? '')),
            'emergency_contact'      => trim((string) ($input['emergency_contact'] ?? '')),
            'terms_accepted'         => !empty($input['terms_accepted']) ? 1 : 0,
            'student_signature'      => $input['student_signature'] ?? null,
            'declaration_date'       => !empty($input['declaration_date']) ? $input['declaration_date'] : null,
            'counsellor_signature'   => $input['counsellor_signature'] ?? null,
            'current_step'           => (int) ($input['current_step'] ?? 1),
            'created_by'             => $actor,
            'updated_by'             => $actor,
            'created_at'             => $now,
            'updated_at'             => $now,
        ];
    }

    private function syncChildRecords($db, int $admissionId, array $input): void
    {
        // Educations
        $db->table('student_admission_educations')->where('admission_id', $admissionId)->delete();
        $educations = is_array($input['educations'] ?? null) ? $input['educations'] : [];
        foreach ($educations as $edu) {
            $db->table('student_admission_educations')->insert([
                'admission_id'         => $admissionId,
                'qualification'        => $edu['qualification'] ?? '',
                'custom_qualification' => $edu['custom_qualification'] ?? '',
                'institution_name'     => $edu['institution_name'] ?? '',
                'year_of_passing'      => $edu['year_of_passing'] ?? '',
                'percentage'           => $edu['percentage'] ?? '',
            ]);
        }

        // Certifications
        $db->table('student_admission_certifications')->where('admission_id', $admissionId)->delete();
        if (($input['has_previous_cert'] ?? 'No') === 'Yes') {
            $certs = is_array($input['certifications'] ?? null) ? $input['certifications'] : [];
            foreach ($certs as $c) {
                if (empty($c['course_name']) && empty($c['institute_name'])) {
                    continue;
                }
                $db->table('student_admission_certifications')->insert([
                    'admission_id'   => $admissionId,
                    'course_name'    => $c['course_name'] ?? '',
                    'institute_name' => $c['institute_name'] ?? '',
                    'duration'       => $c['duration'] ?? '',
                    'fees'           => (float) ($c['fees'] ?? 0),
                    'course_mode'    => $c['course_mode'] ?? 'Offline',
                ]);
            }
        }

        // Documents
        $db->table('student_admission_documents')->where('admission_id', $admissionId)->delete();
        $docs = is_array($input['documents'] ?? null) ? $input['documents'] : [];
        foreach ($docs as $d) {
            $db->table('student_admission_documents')->insert([
                'admission_id'        => $admissionId,
                'document_type'       => $d['document_type'] ?? '',
                'file_name'           => $d['file_name'] ?? '',
                'file_data'           => $d['file_data'] ?? null,
                'upload_date'         => !empty($d['upload_date']) ? $d['upload_date'] : null,
                'verification_status' => $d['verification_status'] ?? 'Pending',
                'remarks'             => $d['remarks'] ?? '',
            ]);
        }
    }

    private function hydrateAdmission($db, array $row): array
    {
        $id = (int) $row['id'];
        $educations = $db->table('student_admission_educations')->where('admission_id', $id)->get()->getResultArray();
        $certs = $db->table('student_admission_certifications')->where('admission_id', $id)->get()->getResultArray();
        $docs = $db->table('student_admission_documents')->where('admission_id', $id)->get()->getResultArray();

        $profStatus = json_decode((string) ($row['professional_status'] ?? '[]'), true);
        if (!is_array($profStatus)) {
            $profStatus = [];
        }

        $payRecords = json_decode((string) ($row['payment_records'] ?? '[]'), true);
        if (!is_array($payRecords)) {
            $payRecords = [];
        }

        $customModules = json_decode((string) ($row['custom_modules'] ?? '[]'), true);
        if (!is_array($customModules)) {
            $customModules = [];
        }

        $row['id'] = $id;
        $row['course_mode'] = $row['course_mode'] ?? 'standard';
        $row['custom_modules'] = $customModules;
        $row['professional_status'] = $profStatus;
        $row['payment_records'] = $payRecords;
        $row['terms_accepted'] = (bool) ($row['terms_accepted'] ?? false);
        $row['authorised_adjustment'] = (bool) ($row['authorised_adjustment'] ?? false);
        $row['course_fee'] = (float) ($row['course_fee'] ?? 0);
        $row['discount_value'] = (float) ($row['discount_value'] ?? 0);
        $row['final_course_fee'] = (float) ($row['final_course_fee'] ?? 0);
        $row['paid_amount'] = (float) ($row['paid_amount'] ?? 0);
        $row['due_amount'] = (float) ($row['due_amount'] ?? 0);
        $row['educations'] = $educations;
        $row['certifications'] = $certs;
        $row['documents'] = $docs;

        return $row;
    }
}
