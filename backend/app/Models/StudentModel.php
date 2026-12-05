<?php

namespace App\Models;

use CodeIgniter\Model;

class StudentModel extends Model
{
    protected $table = 'students';
    protected $primaryKey = 'id';
    protected $useAutoIncrement = true;
    protected $returnType = 'array';
    protected $useSoftDeletes = true;
    protected $allowedFields = [
        'student_id',
        'full_name',
        'username',
        'email',
        'password',
        'raw_password',
        'avatar',
        'phone',
        'alternate_number',
        'dob',
        'gender',
        'blood_group',
        'address',
        'state',
        'pincode',
        'aadhaar_number',
        'professional_status',
        'educations',
        'guardian_name',
        'guardian_relation',
        'guardian_phone',
        'guardian_email',
        'status',
    ];
    protected $useTimestamps = true;
    protected $createdField = 'created_at';
    protected $updatedField = 'updated_at';
    protected $deletedField = 'deleted_at';
}
