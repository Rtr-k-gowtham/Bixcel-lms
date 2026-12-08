<?php

namespace App\Models;

use CodeIgniter\Model;

class TutorModel extends Model
{
    protected $table = 'tutors';
    protected $primaryKey = 'id';
    protected $useAutoIncrement = true;
    protected $returnType = 'array';
    protected $allowedFields = [
        'tutor_id',
        'full_name',
        'email',
        'phone',
        'specialization',
        'assigned_track',
        'department',
        'skills',
        'joining_date',
        'status',
        'rating',
        'total_hours',
    ];
    protected $useTimestamps = true;
    protected $createdField = 'created_at';
    protected $updatedField = 'updated_at';
}
