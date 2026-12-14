<?php

namespace App\Libraries;

class DatabaseBootstrapper
{
    private static bool $bootstrapped = false;

    public static function ensureInitialized(): void
    {
        if (self::$bootstrapped) {
            return;
        }

        try {
            $db = \Config\Database::connect();
            if (!$db->tableExists('students')) {
                $migrations = \Config\Services::migrations();
                $migrations->latest();
            }

            if (!$db->tableExists('departments')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'           => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'code'         => ['type' => 'VARCHAR', 'constraint' => 50, 'unique' => true],
                    'name'         => ['type' => 'VARCHAR', 'constraint' => 150],
                    'description'  => ['type' => 'TEXT', 'null' => true],
                    'head_of_dept' => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'email'        => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'phone'        => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true],
                    'status'       => ['type' => 'VARCHAR', 'constraint' => 30, 'default' => 'Active'],
                    'created_at'   => ['type' => 'DATETIME', 'null' => true],
                    'updated_at'   => ['type' => 'DATETIME', 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->createTable('departments', true);
            }

            if ($db->tableExists('modules') && !$db->fieldExists('department_id', 'modules')) {
                $forge = \Config\Database::forge();
                $forge->addColumn('modules', [
                    'department_id' => ['type' => 'INT', 'constraint' => 11, 'null' => true],
                ]);
            }

            if ($db->tableExists('students')) {
                $forge = \Config\Database::forge();
                if (!$db->fieldExists('username', 'students')) {
                    $forge->addColumn('students', ['username' => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true]]);
                }
                if (!$db->fieldExists('password', 'students')) {
                    $forge->addColumn('students', ['password' => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true]]);
                }
                if (!$db->fieldExists('raw_password', 'students')) {
                    $forge->addColumn('students', ['raw_password' => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true]]);
                }
                if (!$db->fieldExists('avatar', 'students')) {
                    $forge->addColumn('students', ['avatar' => ['type' => 'TEXT', 'null' => true]]);
                }
                if (!$db->fieldExists('alternate_number', 'students')) {
                    $forge->addColumn('students', ['alternate_number' => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true]]);
                }
                if (!$db->fieldExists('aadhaar_number', 'students')) {
                    $forge->addColumn('students', ['aadhaar_number' => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true]]);
                }
                if (!$db->fieldExists('state', 'students')) {
                    $forge->addColumn('students', ['state' => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true]]);
                }
                if (!$db->fieldExists('pincode', 'students')) {
                    $forge->addColumn('students', ['pincode' => ['type' => 'VARCHAR', 'constraint' => 15, 'null' => true]]);
                }
                if (!$db->fieldExists('professional_status', 'students')) {
                    $forge->addColumn('students', ['professional_status' => ['type' => 'TEXT', 'null' => true]]);
                }
                if (!$db->fieldExists('educations', 'students')) {
                    $forge->addColumn('students', ['educations' => ['type' => 'LONGTEXT', 'null' => true]]);
                }
            }

            if ($db->tableExists('users')) {
                $forge = \Config\Database::forge();
                if (!$db->fieldExists('username', 'users')) {
                    $forge->addColumn('users', ['username' => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true]]);
                }
                if (!$db->fieldExists('password', 'users')) {
                    $forge->addColumn('users', ['password' => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true]]);
                }
            }

            if ($db->tableExists('student_enrollments')) {
                $forge = \Config\Database::forge();
                if (!$db->fieldExists('paid_amount', 'student_enrollments')) {
                    $forge->addColumn('student_enrollments', ['paid_amount' => ['type' => 'DECIMAL', 'constraint' => '10,2', 'default' => 0]]);
                }
                if (!$db->fieldExists('balance_amount', 'student_enrollments')) {
                    $forge->addColumn('student_enrollments', ['balance_amount' => ['type' => 'DECIMAL', 'constraint' => '10,2', 'default' => 0]]);
                }
                if (!$db->fieldExists('due_date', 'student_enrollments')) {
                    $forge->addColumn('student_enrollments', ['due_date' => ['type' => 'DATE', 'null' => true]]);
                }
                if (!$db->fieldExists('fee_schedule', 'student_enrollments')) {
                    $forge->addColumn('student_enrollments', ['fee_schedule' => ['type' => 'LONGTEXT', 'null' => true]]);
                }
            }

            // Student Attendance Ledger columns (In Time, Out Time, Duration, Batch, Marked By)
            if ($db->tableExists('student_attendance')) {
                $forge = \Config\Database::forge();
                if (!$db->fieldExists('batch_code', 'student_attendance')) {
                    $forge->addColumn('student_attendance', ['batch_code' => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true]]);
                }
                if (!$db->fieldExists('in_time', 'student_attendance')) {
                    $forge->addColumn('student_attendance', ['in_time' => ['type' => 'VARCHAR', 'constraint' => 20, 'null' => true]]);
                }
                if (!$db->fieldExists('out_time', 'student_attendance')) {
                    $forge->addColumn('student_attendance', ['out_time' => ['type' => 'VARCHAR', 'constraint' => 20, 'null' => true]]);
                }
                if (!$db->fieldExists('duration_minutes', 'student_attendance')) {
                    $forge->addColumn('student_attendance', ['duration_minutes' => ['type' => 'INT', 'constraint' => 11, 'default' => 0]]);
                }
                if (!$db->fieldExists('marked_by', 'student_attendance')) {
                    $forge->addColumn('student_attendance', ['marked_by' => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true]]);
                }
                if (!$db->fieldExists('updated_at', 'student_attendance')) {
                    $forge->addColumn('student_attendance', ['updated_at' => ['type' => 'DATETIME', 'null' => true]]);
                }
            }

            if ($db->tableExists('tutors')) {
                $forge = \Config\Database::forge();
                if (!$db->fieldExists('department', 'tutors')) {
                    $forge->addColumn('tutors', ['department' => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true]]);
                }
                if (!$db->fieldExists('skills', 'tutors')) {
                    $forge->addColumn('tutors', ['skills' => ['type' => 'TEXT', 'null' => true]]);
                }
                if (!$db->fieldExists('joining_date', 'tutors')) {
                    $forge->addColumn('tutors', ['joining_date' => ['type' => 'DATE', 'null' => true]]);
                }
            }

            // Batches: batch_name, department, batch_type (Online / Offline / Hybrid)
            if ($db->tableExists('batches')) {
                $forge = \Config\Database::forge();
                if (!$db->fieldExists('batch_name', 'batches')) {
                    $forge->addColumn('batches', ['batch_name' => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true]]);
                }
                if (!$db->fieldExists('department', 'batches')) {
                    $forge->addColumn('batches', ['department' => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true]]);
                }
                if (!$db->fieldExists('batch_type', 'batches')) {
                    $forge->addColumn('batches', ['batch_type' => ['type' => 'VARCHAR', 'constraint' => 30, 'default' => 'Offline']]);
                }
            }

            // Normalized Student Fee Management Tables
            if (!$db->tableExists('student_fee_accounts')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'                  => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'student_id'          => ['type' => 'INT', 'constraint' => 11, 'null' => true],
                    'student_code'        => ['type' => 'VARCHAR', 'constraint' => 50],
                    'invoice_id'          => ['type' => 'INT', 'constraint' => 11, 'null' => true],
                    'total_fee'           => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'total_paid'          => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'outstanding_balance' => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'created_at'          => ['type' => 'DATETIME', 'null' => true],
                    'updated_at'          => ['type' => 'DATETIME', 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->addUniqueKey('student_code');
                $forge->createTable('student_fee_accounts', true);
            }

            if (!$db->tableExists('student_fee_installments')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'                 => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'fee_account_id'     => ['type' => 'INT', 'constraint' => 11],
                    'installment_number' => ['type' => 'INT', 'constraint' => 11, 'default' => 1],
                    'installment_name'   => ['type' => 'VARCHAR', 'constraint' => 150],
                    'due_date'           => ['type' => 'DATE', 'null' => true],
                    'installment_amount' => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'created_at'         => ['type' => 'DATETIME', 'null' => true],
                    'updated_at'         => ['type' => 'DATETIME', 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->addKey('fee_account_id');
                $forge->createTable('student_fee_installments', true);
            }

            if (!$db->tableExists('student_fee_payments')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'                         => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'receipt_number'             => ['type' => 'VARCHAR', 'constraint' => 50],
                    'fee_account_id'             => ['type' => 'INT', 'constraint' => 11],
                    'student_id'                 => ['type' => 'INT', 'constraint' => 11, 'null' => true],
                    'student_code'               => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true],
                    'payment_date'               => ['type' => 'DATE', 'null' => true],
                    'payment_method'             => ['type' => 'VARCHAR', 'constraint' => 50, 'default' => 'UPI'],
                    'transaction_reference'      => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'amount'                     => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'notes'                      => ['type' => 'TEXT', 'null' => true],
                    'payment_status'             => ['type' => 'VARCHAR', 'constraint' => 30, 'default' => 'Success'],
                    'total_fee_snapshot'         => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'previous_paid_snapshot'     => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'total_paid_snapshot'        => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'remaining_balance_snapshot' => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'installment_label_snapshot' => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
                    'idempotency_key'            => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'reversed_payment_id'        => ['type' => 'INT', 'constraint' => 11, 'null' => true],
                    'created_by'                 => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'created_at'                 => ['type' => 'DATETIME', 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->addUniqueKey('receipt_number');
                $forge->addKey('fee_account_id');
                $forge->createTable('student_fee_payments', true);
            }

            if (!$db->tableExists('student_fee_payment_allocations')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'               => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'payment_id'       => ['type' => 'INT', 'constraint' => 11],
                    'installment_id'   => ['type' => 'INT', 'constraint' => 11],
                    'allocated_amount' => ['type' => 'DECIMAL', 'constraint' => '12,2', 'default' => 0],
                    'created_at'       => ['type' => 'DATETIME', 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->addKey('payment_id');
                $forge->addKey('installment_id');
                $forge->createTable('student_fee_payment_allocations', true);
            }

            if (!$db->tableExists('student_fee_audit_logs')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'             => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'fee_account_id' => ['type' => 'INT', 'constraint' => 11, 'null' => true],
                    'student_code'   => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true],
                    'action'         => ['type' => 'VARCHAR', 'constraint' => 60],
                    'details'        => ['type' => 'TEXT', 'null' => true],
                    'actor'          => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'created_at'     => ['type' => 'DATETIME', 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->createTable('student_fee_audit_logs', true);
            }

            // Student Admissions Wizard tables
            if (!$db->tableExists('student_admissions')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'                       => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'admission_no'             => ['type' => 'VARCHAR', 'constraint' => 50, 'unique' => true],
                    'admission_date'           => ['type' => 'DATE', 'null' => true],
                    'student_id'               => ['type' => 'INT', 'constraint' => 11, 'null' => true],
                    'student_code'             => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true],
                    'status'                   => ['type' => 'VARCHAR', 'constraint' => 30, 'default' => 'Draft'],
                    // Step 1
                    'photo'                    => ['type' => 'LONGTEXT', 'null' => true],
                    'full_name'                => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'dob'                      => ['type' => 'DATE', 'null' => true],
                    'gender'                   => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
                    'guardian_name'            => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'contact_number'           => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
                    'alternate_number'         => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
                    'email'                    => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'aadhaar_number'           => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
                    'permanent_address'        => ['type' => 'TEXT', 'null' => true],
                    'blood_group'              => ['type' => 'VARCHAR', 'constraint' => 15, 'null' => true],
                    'state'                    => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'pincode'                  => ['type' => 'VARCHAR', 'constraint' => 15, 'null' => true],
                    // Step 2
                    'professional_status'      => ['type' => 'TEXT', 'null' => true],
                    // Step 3
                    'course_mode'              => ['type' => 'VARCHAR', 'constraint' => 20, 'default' => 'standard'],
                    'course_id'                => ['type' => 'INT', 'constraint' => 11, 'null' => true],
                    'course_name'              => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
                    'custom_modules'           => ['type' => 'LONGTEXT', 'null' => true],
                    'preferred_batch_time'     => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true],
                    'learning_mode'            => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true],
                    'expected_start_date'      => ['type' => 'DATE', 'null' => true],
                    'prior_knowledge'          => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true],
                    'course_purpose'           => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'passion'                  => ['type' => 'TEXT', 'null' => true],
                    'desire'                   => ['type' => 'TEXT', 'null' => true],
                    // Step 4
                    'has_previous_cert'        => ['type' => 'VARCHAR', 'constraint' => 10, 'default' => 'No'],
                    'hear_about_us'            => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'other_reference_desc'     => ['type' => 'TEXT', 'null' => true],
                    'referred_by'              => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'walkin_done_by'           => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'admission_taken_by'       => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'demo_class_done_by'       => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    // Step 5
                    'course_start_date'        => ['type' => 'DATE', 'null' => true],
                    'course_end_date'          => ['type' => 'DATE', 'null' => true],
                    'course_duration'          => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'daily_duration'           => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'batch_timing'             => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'batch_id'                 => ['type' => 'INT', 'constraint' => 11, 'null' => true],
                    'batch_code'               => ['type' => 'VARCHAR', 'constraint' => 50, 'null' => true],
                    // Step 6
                    'course_fee'               => ['type' => 'DECIMAL', 'constraint' => '10,2', 'default' => 0],
                    'discount_type'            => ['type' => 'VARCHAR', 'constraint' => 20, 'default' => 'amount'],
                    'discount_value'           => ['type' => 'DECIMAL', 'constraint' => '10,2', 'default' => 0],
                    'final_course_fee'         => ['type' => 'DECIMAL', 'constraint' => '10,2', 'default' => 0],
                    'paid_amount'              => ['type' => 'DECIMAL', 'constraint' => '10,2', 'default' => 0],
                    'due_amount'               => ['type' => 'DECIMAL', 'constraint' => '10,2', 'default' => 0],
                    'due_date'                 => ['type' => 'DATE', 'null' => true],
                    'authorised_adjustment'    => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 0],
                    'payment_records'          => ['type' => 'LONGTEXT', 'null' => true],
                    // Step 7
                    'emergency_name'           => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'emergency_relationship'   => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'emergency_contact'        => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
                    'terms_accepted'           => ['type' => 'TINYINT', 'constraint' => 1, 'default' => 0],
                    'terms_accepted_at'        => ['type' => 'DATETIME', 'null' => true],
                    'student_signature'        => ['type' => 'LONGTEXT', 'null' => true],
                    'declaration_date'         => ['type' => 'DATE', 'null' => true],
                    'counsellor_signature'     => ['type' => 'LONGTEXT', 'null' => true],
                    'current_step'             => ['type' => 'INT', 'constraint' => 11, 'default' => 1],
                    'created_by'               => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'updated_by'               => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'created_at'               => ['type' => 'DATETIME', 'null' => true],
                    'updated_at'               => ['type' => 'DATETIME', 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->createTable('student_admissions', true);
            } else {
                $forge = \Config\Database::forge();
                if (!$db->fieldExists('course_mode', 'student_admissions')) {
                    $forge->addColumn('student_admissions', ['course_mode' => ['type' => 'VARCHAR', 'constraint' => 20, 'default' => 'standard']]);
                }
                if (!$db->fieldExists('custom_modules', 'student_admissions')) {
                    $forge->addColumn('student_admissions', ['custom_modules' => ['type' => 'LONGTEXT', 'null' => true]]);
                }
            }

            if (!$db->tableExists('student_admission_educations')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'                   => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'admission_id'         => ['type' => 'INT', 'constraint' => 11],
                    'qualification'        => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'custom_qualification' => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'institution_name'     => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
                    'year_of_passing'      => ['type' => 'VARCHAR', 'constraint' => 20, 'null' => true],
                    'percentage'           => ['type' => 'VARCHAR', 'constraint' => 20, 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->createTable('student_admission_educations', true);
            }

            if (!$db->tableExists('student_admission_certifications')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'             => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'admission_id'   => ['type' => 'INT', 'constraint' => 11],
                    'course_name'    => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
                    'institute_name' => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
                    'duration'       => ['type' => 'VARCHAR', 'constraint' => 100, 'null' => true],
                    'fees'           => ['type' => 'DECIMAL', 'constraint' => '10,2', 'default' => 0],
                    'course_mode'    => ['type' => 'VARCHAR', 'constraint' => 30, 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->createTable('student_admission_certifications', true);
            }

            if (!$db->tableExists('student_admission_documents')) {
                $forge = \Config\Database::forge();
                $forge->addField([
                    'id'                  => ['type' => 'INT', 'constraint' => 11, 'unsigned' => false, 'auto_increment' => true],
                    'admission_id'        => ['type' => 'INT', 'constraint' => 11],
                    'document_type'       => ['type' => 'VARCHAR', 'constraint' => 150, 'null' => true],
                    'file_name'           => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
                    'file_data'           => ['type' => 'LONGTEXT', 'null' => true],
                    'upload_date'         => ['type' => 'DATE', 'null' => true],
                    'verification_status' => ['type' => 'VARCHAR', 'constraint' => 50, 'default' => 'Pending'],
                    'remarks'             => ['type' => 'TEXT', 'null' => true],
                ]);
                $forge->addKey('id', true);
                $forge->createTable('student_admission_documents', true);
            }
            self::$bootstrapped = true;
        } catch (\Throwable $e) {
            log_message('error', 'DatabaseBootstrapper error: ' . $e->getMessage());
        }
    }
}
