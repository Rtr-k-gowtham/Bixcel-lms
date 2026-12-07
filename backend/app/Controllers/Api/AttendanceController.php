<?php

namespace App\Controllers\Api;

use App\Controllers\BaseController;
use App\Libraries\DatabaseBootstrapper;
use App\Models\AttendanceModel;
use App\Models\StudentModel;
use App\Models\ProgressModel;
use CodeIgniter\HTTP\ResponseInterface;

class AttendanceController extends BaseController
{
    public function __construct()
    {
        DatabaseBootstrapper::ensureInitialized();
    }

    /**
     * GET /api/attendance
     * Returns filtered attendance ledger records + summary KPIs.
     */
    public function index()
    {
        $db = \Config\Database::connect();
        $date = trim((string) ($this->request->getGet('date') ?? ''));
        $fromDate = trim((string) ($this->request->getGet('from_date') ?? ''));
        $toDate = trim((string) ($this->request->getGet('to_date') ?? ''));
        $batchCode = trim((string) ($this->request->getGet('batch_code') ?? ''));
        $status = trim((string) ($this->request->getGet('status') ?? ''));
        $studentId = trim((string) ($this->request->getGet('student_id') ?? ''));
        $search = strtolower(trim((string) ($this->request->getGet('search') ?? '')));

        $builder = $db->table('student_attendance a')
            ->select('a.*, s.full_name, s.phone, s.email, s.avatar as photo')
            ->join('students s', 's.id = a.student_id', 'left');

        if ($date !== '') {
            $builder->where('a.date', $date);
        }
        if ($fromDate !== '') {
            $builder->where('a.date >=', $fromDate);
        }
        if ($toDate !== '') {
            $builder->where('a.date <=', $toDate);
        }
        if ($status !== '' && strtolower($status) !== 'all') {
            $builder->where('a.status', $status);
        }
        if ($studentId !== '') {
            $builder->where('a.student_id', (int) $studentId);
        }

        $rows = $builder->orderBy('a.date', 'DESC')->orderBy('a.id', 'DESC')->get()->getResultArray();

        // Enrich with batch & track from student_enrollments
        $enrollMap = [];
        if ($db->tableExists('student_enrollments')) {
            foreach ($db->table('student_enrollments')->orderBy('id', 'DESC')->get()->getResultArray() as $enr) {
                $eid = (int) ($enr['student_id'] ?? 0);
                if ($eid > 0 && !isset($enrollMap[$eid])) {
                    $enrollMap[$eid] = $enr;
                }
            }
        }
        foreach ($rows as &$r) {
            $enr = $enrollMap[(int) ($r['student_id'] ?? 0)] ?? null;
            $r['student_batch'] = $enr['batch_id'] ?? '';
            $r['track'] = $enr['track'] ?? '';
        }
        unset($r);

        if ($batchCode !== '' && strtolower($batchCode) !== 'all') {
            $rows = array_values(array_filter($rows, static function ($r) use ($batchCode) {
                return strcasecmp((string) ($r['batch_code'] ?? ''), $batchCode) === 0
                    || strcasecmp((string) ($r['student_batch'] ?? ''), $batchCode) === 0;
            }));
        }

        if ($search !== '') {
            $rows = array_values(array_filter($rows, static function ($r) use ($search) {
                return str_contains(strtolower((string) ($r['full_name'] ?? '')), $search)
                    || str_contains(strtolower((string) ($r['student_code'] ?? '')), $search)
                    || str_contains(strtolower((string) ($r['session_title'] ?? '')), $search)
                    || str_contains(strtolower((string) ($r['batch_code'] ?? $r['student_batch'] ?? '')), $search);
            }));
        }

        $summary = $this->computeSummary($rows);

        return $this->response->setJSON([
            'status'  => 'success',
            'data'    => $rows,
            'summary' => $summary,
        ]);
    }

    /**
     * GET /api/attendance/roster?date=YYYY-MM-DD&batch_code=...
     * Returns active students merged with existing attendance for that date.
     */
    public function roster()
    {
        $date = trim((string) ($this->request->getGet('date') ?? date('Y-m-d')));
        if ($date === '') {
            $date = date('Y-m-d');
        }
        $batchCode = trim((string) ($this->request->getGet('batch_code') ?? ''));

        $studentModel = new StudentModel();
        $students = $studentModel->orderBy('full_name', 'ASC')->findAll();

        $db = \Config\Database::connect();
        $enrollMap = [];
        if ($db->tableExists('student_enrollments')) {
            foreach ($db->table('student_enrollments')->orderBy('id', 'DESC')->get()->getResultArray() as $enr) {
                $eid = (int) ($enr['student_id'] ?? 0);
                if ($eid > 0 && !isset($enrollMap[$eid])) {
                    $enrollMap[$eid] = $enr;
                }
            }
        }

        foreach ($students as &$stuRef) {
            $enr = $enrollMap[(int) $stuRef['id']] ?? null;
            $stuRef['batch'] = $enr['batch_id'] ?? '';
            $stuRef['track'] = $enr['track'] ?? '';
            $stuRef['photo'] = $stuRef['avatar'] ?? '';
        }
        unset($stuRef);

        if ($batchCode !== '' && strtolower($batchCode) !== 'all') {
            $students = array_values(array_filter($students, static function ($s) use ($batchCode) {
                return strcasecmp((string) ($s['batch'] ?? ''), $batchCode) === 0;
            }));
        }

        $attendanceModel = new AttendanceModel();
        $existingRows = $attendanceModel->where('date', $date)->findAll();
        $byStudentId = [];
        $byStudentCode = [];
        foreach ($existingRows as $row) {
            if (!empty($row['student_id'])) {
                $byStudentId[(int) $row['student_id']] = $row;
            }
            if (!empty($row['student_code'])) {
                $byStudentCode[(string) $row['student_code']] = $row;
            }
        }

        $roster = [];
        foreach ($students as $stu) {
            $sid = (int) $stu['id'];
            $scode = (string) ($stu['student_id'] ?? '');
            $att = $byStudentId[$sid] ?? ($byStudentCode[$scode] ?? null);

            $roster[] = [
                'student_id'       => $sid,
                'student_code'     => $scode,
                'full_name'        => $stu['full_name'] ?? '',
                'batch_code'       => $att['batch_code'] ?? ($stu['batch'] ?? ''),
                'track'            => $stu['track'] ?? '',
                'phone'            => $stu['phone'] ?? '',
                'photo'            => $stu['photo'] ?? '',
                'attendance_id'    => $att['id'] ?? null,
                'date'             => $date,
                'status'           => $att['status'] ?? 'Present',
                'in_time'          => $att['in_time'] ?? '',
                'out_time'         => $att['out_time'] ?? '',
                'duration_minutes' => (int) ($att['duration_minutes'] ?? 0),
                'session_title'    => $att['session_title'] ?? '',
                'type'             => $att['type'] ?? 'Lecture',
                'remarks'          => $att['remarks'] ?? '',
                'marked_by'        => $att['marked_by'] ?? '',
                'is_marked'        => $att !== null,
            ];
        }

        return $this->response->setJSON([
            'status' => 'success',
            'date'   => $date,
            'data'   => $roster,
        ]);
    }

    /**
     * POST /api/attendance/mark
     * Saves single or bulk attendance records with In Time & Out Time.
     */
    public function mark()
    {
        $input = $this->request->getJSON(true) ?? [];
        $date = trim((string) ($input['date'] ?? date('Y-m-d')));
        if ($date === '') {
            $date = date('Y-m-d');
        }
        $defaultBatch = trim((string) ($input['batch_code'] ?? ''));
        $defaultSession = trim((string) ($input['session_title'] ?? 'Daily Session'));
        $defaultType = trim((string) ($input['type'] ?? 'Lecture'));
        $actor = trim((string) ($input['marked_by'] ?? ($this->request->getHeaderLine('X-User-Name') ?: 'Admin')));

        $records = [];
        if (!empty($input['records']) && is_array($input['records'])) {
            $records = $input['records'];
        } elseif (!empty($input['student_id']) || !empty($input['student_code'])) {
            $records = [$input];
        }

        if (empty($records)) {
            return $this->response->setStatusCode(ResponseInterface::HTTP_BAD_REQUEST)->setJSON([
                'status'  => 'error',
                'message' => 'No attendance records provided.',
            ]);
        }

        $attendanceModel = new AttendanceModel();
        $now = date('Y-m-d H:i:s');
        $savedIds = [];

        foreach ($records as $rec) {
            $studentId = !empty($rec['student_id']) ? (int) $rec['student_id'] : null;
            $studentCode = trim((string) ($rec['student_code'] ?? ''));
            if (!$studentId && $studentCode === '') {
                continue;
            }

            $recDate = trim((string) ($rec['date'] ?? $date));
            $status = trim((string) ($rec['status'] ?? 'Present'));
            $inTime = trim((string) ($rec['in_time'] ?? ''));
            $outTime = trim((string) ($rec['out_time'] ?? ''));
            $durationMins = $this->calculateDurationMinutes($inTime, $outTime);

            $payload = [
                'student_id'       => $studentId,
                'student_code'     => $studentCode,
                'batch_code'       => trim((string) ($rec['batch_code'] ?? $defaultBatch)),
                'date'             => $recDate,
                'session_title'    => trim((string) ($rec['session_title'] ?? $defaultSession)) ?: 'Daily Session',
                'type'             => trim((string) ($rec['type'] ?? $defaultType)) ?: 'Lecture',
                'status'           => $status,
                'in_time'          => $inTime !== '' ? $inTime : null,
                'out_time'         => $outTime !== '' ? $outTime : null,
                'duration_minutes' => $durationMins,
                'remarks'          => trim((string) ($rec['remarks'] ?? '')),
                'marked_by'        => $actor,
                'updated_at'       => $now,
            ];

            // Upsert by student_id + date (or student_code + date)
            $existing = null;
            if (!empty($rec['attendance_id'])) {
                $existing = $attendanceModel->find((int) $rec['attendance_id']);
            }
            if (!$existing && $studentId) {
                $existing = $attendanceModel->where('student_id', $studentId)->where('date', $recDate)->first();
            }
            if (!$existing && $studentCode !== '') {
                $existing = $attendanceModel->where('student_code', $studentCode)->where('date', $recDate)->first();
            }

            if ($existing) {
                $attendanceModel->update($existing['id'], $payload);
                $savedIds[] = (int) $existing['id'];
            } else {
                $payload['created_at'] = $now;
                $savedIds[] = (int) $attendanceModel->insert($payload);
            }

            $this->syncStudentAttendanceRate($studentId, $studentCode);
        }

        return $this->response->setJSON([
            'status'    => 'success',
            'message'   => count($savedIds) . ' attendance record(s) saved.',
            'saved_ids' => $savedIds,
        ]);
    }

    /**
     * PUT /api/attendance/{id}
     */
    public function update($id = null)
    {
        $attendanceModel = new AttendanceModel();
        $existing = $attendanceModel->find((int) $id);
        if (!$existing) {
            return $this->response->setStatusCode(ResponseInterface::HTTP_NOT_FOUND)->setJSON([
                'status'  => 'error',
                'message' => 'Attendance record not found.',
            ]);
        }

        $input = $this->request->getJSON(true) ?? [];
        $inTime = array_key_exists('in_time', $input) ? trim((string) $input['in_time']) : (string) ($existing['in_time'] ?? '');
        $outTime = array_key_exists('out_time', $input) ? trim((string) $input['out_time']) : (string) ($existing['out_time'] ?? '');
        $durationMins = $this->calculateDurationMinutes($inTime, $outTime);

        $updateData = [
            'status'           => trim((string) ($input['status'] ?? $existing['status'])),
            'in_time'          => $inTime !== '' ? $inTime : null,
            'out_time'         => $outTime !== '' ? $outTime : null,
            'duration_minutes' => $durationMins,
            'session_title'    => trim((string) ($input['session_title'] ?? $existing['session_title'])),
            'type'             => trim((string) ($input['type'] ?? $existing['type'])),
            'remarks'          => trim((string) ($input['remarks'] ?? ($existing['remarks'] ?? ''))),
            'updated_at'       => date('Y-m-d H:i:s'),
        ];

        $attendanceModel->update((int) $id, $updateData);
        $this->syncStudentAttendanceRate((int) ($existing['student_id'] ?? 0), (string) ($existing['student_code'] ?? ''));

        return $this->response->setJSON([
            'status'  => 'success',
            'message' => 'Attendance record updated.',
            'data'    => $attendanceModel->find((int) $id),
        ]);
    }

    /**
     * DELETE /api/attendance/{id}
     */
    public function delete($id = null)
    {
        $attendanceModel = new AttendanceModel();
        $existing = $attendanceModel->find((int) $id);
        if (!$existing) {
            return $this->response->setStatusCode(ResponseInterface::HTTP_NOT_FOUND)->setJSON([
                'status'  => 'error',
                'message' => 'Attendance record not found.',
            ]);
        }

        $attendanceModel->delete((int) $id);
        $this->syncStudentAttendanceRate((int) ($existing['student_id'] ?? 0), (string) ($existing['student_code'] ?? ''));

        return $this->response->setJSON([
            'status'  => 'success',
            'message' => 'Attendance record deleted.',
        ]);
    }

    private function calculateDurationMinutes(string $inTime, string $outTime): int
    {
        if ($inTime === '' || $outTime === '') {
            return 0;
        }
        $inTs = strtotime('1970-01-01 ' . $inTime);
        $outTs = strtotime('1970-01-01 ' . $outTime);
        if ($inTs === false || $outTs === false || $outTs <= $inTs) {
            return 0;
        }
        return (int) round(($outTs - $inTs) / 60);
    }

    private function computeSummary(array $rows): array
    {
        $total = count($rows);
        $present = 0;
        $absent = 0;
        $late = 0;
        $halfDay = 0;
        $excused = 0;

        foreach ($rows as $r) {
            $st = strtolower((string) ($r['status'] ?? ''));
            if ($st === 'present') {
                $present++;
            } elseif ($st === 'late') {
                $late++;
            } elseif ($st === 'half day' || $st === 'half_day') {
                $halfDay++;
            } elseif ($st === 'excused') {
                $excused++;
            } else {
                $absent++;
            }
        }

        $effectivePresent = $present + $late + ($halfDay * 0.5);
        $rate = $total > 0 ? round(($effectivePresent / $total) * 100, 1) : 0;

        return [
            'total'           => $total,
            'present'         => $present,
            'late'            => $late,
            'half_day'        => $halfDay,
            'absent'          => $absent,
            'excused'         => $excused,
            'attendance_rate' => $rate,
        ];
    }

    private function syncStudentAttendanceRate(?int $studentId, string $studentCode): void
    {
        try {
            $attendanceModel = new AttendanceModel();
            $rows = $studentId
                ? $attendanceModel->where('student_id', $studentId)->findAll()
                : $attendanceModel->where('student_code', $studentCode)->findAll();

            if (empty($rows)) {
                return;
            }
            $summary = $this->computeSummary($rows);
            $progressModel = new ProgressModel();
            $prog = $studentId
                ? $progressModel->where('student_id', $studentId)->first()
                : $progressModel->where('student_code', $studentCode)->first();
            if ($prog) {
                $progressModel->update($prog['id'], ['attendance_rate' => (int) round($summary['attendance_rate'])]);
            }
        } catch (\Throwable $e) {
            log_message('error', 'Attendance rate sync error: ' . $e->getMessage());
        }
    }
}
