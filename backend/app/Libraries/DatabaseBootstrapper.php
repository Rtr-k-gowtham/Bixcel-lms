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
            }
            self::$bootstrapped = true;
        } catch (\Throwable $e) {
            log_message('error', 'DatabaseBootstrapper error: ' . $e->getMessage());
        }
    }
}
