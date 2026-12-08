<?php

namespace App\Controllers\Api;

use App\Libraries\DatabaseBootstrapper;
use App\Models\BatchModel;
use CodeIgniter\RESTful\ResourceController;

class BatchController extends BaseApiController
{
    protected $format = 'json';

    public function __construct()
    {
        DatabaseBootstrapper::ensureInitialized();
        $this->request ??= \Config\Services::request();
        $this->response ??= \Config\Services::response();
    }

    private static array $classrooms = [
        ['name' => 'Design Room 302', 'capacity' => 28, 'campus' => 'North Wing'],
        ['name' => 'Studio Lab 204', 'capacity' => 30, 'campus' => 'Creative Arts Campus'],
        ['name' => 'Lab 101', 'capacity' => 28, 'campus' => 'Main Engineering Block'],
        ['name' => 'Lab 102', 'capacity' => 25, 'campus' => 'Main Engineering Block'],
        ['name' => 'Analytics Hub 105', 'capacity' => 20, 'campus' => 'Data Science Center'],
        ['name' => 'Cybersecurity Lab 401', 'capacity' => 24, 'campus' => 'Security Operations'],
    ];

    /**
     * List batches with metrics
     */
    public function index()
    {
        $search = $this->request->getGet('search');
        $course = $this->request->getGet('course');
        $department = $this->request->getGet('department');
        $type = $this->request->getGet('type');
        $status = $this->request->getGet('status');

        $batchModel = new BatchModel();
        $dbBatches = $batchModel->findAll();

        $enrollmentModel = new \App\Models\StudentEnrollmentModel();
        $allEnrollments = $enrollmentModel->findAll();
        $studentCounts = [];
        foreach ($allEnrollments as $enr) {
            $bCode = $enr['batch_id'] ?? '';
            if (!empty($bCode)) {
                $studentCounts[$bCode] = ($studentCounts[$bCode] ?? 0) + 1;
            }
        }

        $batches = [];
        foreach ($dbBatches as $b) {
            $bCode = $b['batch_code'];
            $enrolled = isset($studentCounts[$bCode]) ? $studentCounts[$bCode] : (int) ($b['enrolled_count'] ?? 0);
            $dept = !empty($b['department']) ? $b['department'] : ($b['track'] ?? '');
            $bName = !empty($b['batch_name']) ? $b['batch_name'] : ($b['track'] . ' (' . $bCode . ')');
            $bType = !empty($b['batch_type']) ? $b['batch_type'] : 'Offline';
            $batches[] = [
                'id' => (int) $b['id'],
                'code' => $bCode,
                'name' => $bName,
                'department' => $dept,
                'course' => $b['track'] ?: $dept,
                'type' => $bType,
                'start' => $b['start_date'] ?? date('Y-m-d'),
                'end' => $b['end_date'] ?? date('Y-m-d', strtotime('+3 months')),
                'enrolled' => $enrolled,
                'capacity' => (int) ($b['capacity'] ?? 30),
                'primary_tutor' => $b['tutor_name'] ?? 'Unassigned',
                'co_tutor' => 'Unassigned',
                'room' => $b['classroom'] ?? 'Lab 101',
                'status' => $b['status'] ?? 'Active',
                'created_at' => $b['created_at'],
            ];
        }

        $filtered = $batches;

        if (!empty($search)) {
            $q = strtolower(trim((string) $search));
            $filtered = array_values(array_filter($filtered, static function ($b) use ($q) {
                return str_contains(strtolower($b['code']), $q)
                    || str_contains(strtolower($b['name']), $q)
                    || str_contains(strtolower($b['department']), $q)
                    || str_contains(strtolower($b['type']), $q)
                    || str_contains(strtolower($b['course']), $q)
                    || str_contains(strtolower($b['primary_tutor']), $q)
                    || str_contains(strtolower($b['room']), $q);
            }));
        }

        if (!empty($course) && $course !== 'all') {
            $filtered = array_values(array_filter($filtered, static fn($b) => $b['course'] === $course));
        }

        if (!empty($department) && $department !== 'all') {
            $filtered = array_values(array_filter($filtered, static fn($b) => $b['department'] === $department));
        }

        if (!empty($type) && $type !== 'all') {
            $filtered = array_values(array_filter($filtered, static fn($b) => strtolower($b['type']) === strtolower((string) $type)));
        }

        if (!empty($status) && $status !== 'all') {
            $filtered = array_values(array_filter($filtered, static fn($b) => $b['status'] === $status));
        }

        $totalBatches = count($batches);
        $activeBatches = count(array_filter($batches, static fn($b) => $b['status'] === 'Active'));
        $totalEnrolled = array_sum(array_column($batches, 'enrolled'));
        $totalCapacity = array_sum(array_column($batches, 'capacity'));
        $seatUtilization = $totalCapacity > 0 ? round(($totalEnrolled / $totalCapacity) * 100, 1) : 0;

        return $this->respond([
            'status' => 'success',
            'data' => $filtered,
            'meta' => [
                'total_batches' => $totalBatches,
                'active_batches' => $activeBatches,
                'enrolling_batches' => count(array_filter($batches, static fn($b) => $b['status'] === 'Enrolling')),
                'upcoming_batches' => count(array_filter($batches, static fn($b) => $b['status'] === 'Upcoming')),
                'total_enrolled' => $totalEnrolled,
                'total_capacity' => $totalCapacity,
                'remaining_seats' => max(0, $totalCapacity - $totalEnrolled),
                'seat_utilization' => $seatUtilization . '%',
                'schedule_alerts' => 2,
            ],
            'classrooms' => self::$classrooms,
        ]);
    }

    /**
     * Get single batch
     */
    public function show($id = null)
    {
        $batchModel = new BatchModel();
        $b = $batchModel->where('id', $id)->orWhere('batch_code', $id)->first();

        if (!$b) {
            return $this->failNotFound('Batch not found.');
        }

        $dept = !empty($b['department']) ? $b['department'] : ($b['track'] ?? '');
        $batch = [
            'id' => (int) $b['id'],
            'code' => $b['batch_code'],
            'name' => !empty($b['batch_name']) ? $b['batch_name'] : ($b['track'] . ' (' . $b['batch_code'] . ')'),
            'department' => $dept,
            'course' => $b['track'] ?: $dept,
            'type' => !empty($b['batch_type']) ? $b['batch_type'] : 'Offline',
            'start' => $b['start_date'],
            'end' => $b['end_date'],
            'enrolled' => (int) $b['enrolled_count'],
            'capacity' => (int) $b['capacity'],
            'primary_tutor' => $b['tutor_name'],
            'co_tutor' => 'Unassigned',
            'room' => $b['classroom'],
            'status' => $b['status'],
            'created_at' => $b['created_at'],
        ];

        return $this->respond([
            'status' => 'success',
            'data' => $batch,
        ]);
    }

    /**
     * Create batch
     */
    public function create()
    {
        $input = $this->getRequestData();

        $department = !empty($input['department']) ? trim((string) $input['department']) : (!empty($input['course']) ? trim((string) $input['course']) : 'General');
        $batchName = !empty($input['name']) ? trim((string) $input['name']) : ($department . ' Batch');
        $code = !empty($input['code']) ? trim((string) $input['code']) : 'BIX-' . strtoupper(substr(preg_replace('/[^A-Za-z]/', '', $batchName), 0, 3)) . '-' . rand(10, 99);
        $batchType = !empty($input['type']) ? trim((string) $input['type']) : 'Offline';

        $now = date('Y-m-d H:i:s');
        $batchData = [
            'batch_code' => $code,
            'batch_name' => $batchName,
            'department' => $department,
            'batch_type' => $batchType,
            'track' => !empty($input['course']) ? trim((string) $input['course']) : $department,
            'tutor_id' => 'TUT-' . rand(101, 109),
            'tutor_name' => !empty($input['primary_tutor']) ? trim((string) $input['primary_tutor']) : 'Unassigned',
            'start_date' => !empty($input['start']) ? $input['start'] : date('Y-m-d'),
            'end_date' => !empty($input['end']) ? $input['end'] : date('Y-m-d', strtotime('+3 months')),
            'timing' => '09:00 AM - 01:00 PM',
            'classroom' => !empty($input['room']) ? trim((string) $input['room']) : 'Lab 101',
            'capacity' => (int) ($input['capacity'] ?? 30),
            'enrolled_count' => (int) ($input['enrolled'] ?? 0),
            'status' => $input['status'] ?? 'Active',
            'created_at' => $now,
            'updated_at' => $now,
        ];

        $batchModel = new BatchModel();
        $id = $batchModel->insert($batchData);

        $responseData = [
            'id' => (int) $id,
            'code' => $code,
            'name' => $batchName,
            'department' => $department,
            'course' => $batchData['track'],
            'type' => $batchType,
            'start' => $batchData['start_date'],
            'end' => $batchData['end_date'],
            'enrolled' => $batchData['enrolled_count'],
            'capacity' => $batchData['capacity'],
            'primary_tutor' => $batchData['tutor_name'],
            'co_tutor' => 'Unassigned',
            'room' => $batchData['classroom'],
            'status' => $batchData['status'],
            'created_at' => $now,
        ];

        return $this->respondCreated([
            'status' => 'success',
            'message' => "Batch {$responseData['name']} created successfully in database.",
            'data' => $responseData,
        ]);
    }

    /**
     * Update batch
     */
    public function update($id = null)
    {
        $input = $this->getRequestData();

        $batchModel = new BatchModel();
        $batch = $batchModel->where('id', $id)->orWhere('batch_code', $id)->first();

        if (!$batch) {
            return $this->failNotFound('Batch not found.');
        }

        $update = [];
        if (isset($input['name'])) $update['batch_name'] = trim((string) $input['name']);
        if (isset($input['code'])) $update['batch_code'] = trim((string) $input['code']);
        if (isset($input['department'])) {
            $update['department'] = trim((string) $input['department']);
            $update['track'] = $update['department'];
        }
        if (isset($input['type'])) $update['batch_type'] = trim((string) $input['type']);
        if (isset($input['course']) && !isset($input['department'])) $update['track'] = trim((string) $input['course']);
        if (isset($input['primary_tutor'])) $update['tutor_name'] = trim((string) $input['primary_tutor']);
        if (isset($input['start'])) $update['start_date'] = $input['start'];
        if (isset($input['end'])) $update['end_date'] = $input['end'];
        if (isset($input['capacity'])) $update['capacity'] = (int) $input['capacity'];
        if (isset($input['enrolled'])) $update['enrolled_count'] = (int) $input['enrolled'];
        if (isset($input['room'])) $update['classroom'] = trim((string) $input['room']);
        if (isset($input['status'])) $update['status'] = $input['status'];
        $update['updated_at'] = date('Y-m-d H:i:s');

        $batchModel->update($batch['id'], $update);

        $merged = array_merge($batch, $update);
        $dept = !empty($merged['department']) ? $merged['department'] : ($merged['track'] ?? '');
        return $this->respond([
            'status' => 'success',
            'message' => "Batch updated successfully.",
            'data' => [
                'id' => (int) $merged['id'],
                'code' => $merged['batch_code'],
                'name' => !empty($merged['batch_name']) ? $merged['batch_name'] : ($merged['track'] . ' (' . $merged['batch_code'] . ')'),
                'department' => $dept,
                'course' => $merged['track'] ?: $dept,
                'type' => !empty($merged['batch_type']) ? $merged['batch_type'] : 'Offline',
                'start' => $merged['start_date'],
                'end' => $merged['end_date'],
                'enrolled' => (int) $merged['enrolled_count'],
                'capacity' => (int) $merged['capacity'],
                'primary_tutor' => $merged['tutor_name'],
                'co_tutor' => 'Unassigned',
                'room' => $merged['classroom'],
                'status' => $merged['status'],
            ],
        ]);
    }

    /**
     * Delete batch
     */
    public function delete($id = null)
    {
        $batchModel = new BatchModel();
        $batch = $batchModel->where('id', $id)->orWhere('batch_code', $id)->first();

        if (!$batch) {
            return $this->failNotFound('Batch not found.');
        }

        $batchModel->delete($batch['id']);

        return $this->respondDeleted([
            'status' => 'success',
            'message' => 'Batch removed successfully from database.',
        ]);
    }

    /**
     * Assign onboarded students to batch
     */
    public function assignStudents()
    {
        $input = $this->getRequestData();
        $batchCode = $input['batch_code'] ?? null;
        $studentCodes = $input['student_codes'] ?? [];

        if (empty($batchCode) || empty($studentCodes) || !is_array($studentCodes)) {
            return $this->failValidationErrors(['error' => 'Batch code and student codes are required.']);
        }

        $enrollmentModel = new \App\Models\StudentEnrollmentModel();
        $updatedCount = 0;
        foreach ($studentCodes as $code) {
            $enr = $enrollmentModel->where('student_code', $code)->first();
            if ($enr) {
                $enrollmentModel->update($enr['id'], [
                    'batch_id' => $batchCode,
                    'updated_at' => date('Y-m-d H:i:s'),
                ]);
                $updatedCount++;
            }
        }

        // Synchronize batch enrolled_count
        $batchModel = new BatchModel();
        $batch = $batchModel->where('batch_code', $batchCode)->first();
        if ($batch) {
            $currentEnrolled = $enrollmentModel->where('batch_id', $batchCode)->countAllResults();
            $batchModel->update($batch['id'], ['enrolled_count' => $currentEnrolled]);
        }

        return $this->respond([
            'status' => 'success',
            'message' => "Successfully allocated {$updatedCount} students to batch {$batchCode}.",
            'batch_code' => $batchCode,
            'assigned_count' => $updatedCount,
        ]);
    }

    /**
     * Remove student from batch
     */
    public function removeStudent()
    {
        $input = $this->getRequestData();
        $batchCode = $input['batch_code'] ?? null;
        $studentCode = $input['student_code'] ?? null;

        if (empty($studentCode)) {
            return $this->failValidationErrors(['error' => 'Student code is required.']);
        }

        $enrollmentModel = new \App\Models\StudentEnrollmentModel();
        $enr = $enrollmentModel->where('student_code', $studentCode)->first();
        if ($enr) {
            $enrollmentModel->update($enr['id'], [
                'batch_id' => 'Unassigned',
                'updated_at' => date('Y-m-d H:i:s'),
            ]);
        }

        if ($batchCode) {
            $batchModel = new BatchModel();
            $batch = $batchModel->where('batch_code', $batchCode)->first();
            if ($batch) {
                $currentEnrolled = $enrollmentModel->where('batch_id', $batchCode)->countAllResults();
                $batchModel->update($batch['id'], ['enrolled_count' => $currentEnrolled]);
            }
        }

        return $this->respond([
            'status' => 'success',
            'message' => "Student {$studentCode} unassigned from batch.",
        ]);
    }
}
