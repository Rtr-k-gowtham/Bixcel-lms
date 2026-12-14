<?php

use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */
$routes->get('/', 'Home::index');

// Catch-all options route for CORS preflight
$routes->options('(:any)', static function () {
    return service('response')->setStatusCode(200);
});

// API Routes definition function (supports both /api/path and /path)
$defineApiRoutes = static function ($routes) {
    // Auth Routes
    $routes->post('auth/login', 'Api\AuthController::login');
    $routes->get('auth/me', 'Api\AuthController::me');
    $routes->post('auth/logout', 'Api\AuthController::logout');

    $routes->get('health', 'Api\HealthController::index');
    $routes->resource('departments', ['controller' => 'Api\DepartmentController']);
    $routes->resource('courses', ['controller' => 'Api\CourseController']);
    $routes->resource('modules', ['controller' => 'Api\ModuleController']);
    $routes->post('batches/assign-students', 'Api\BatchController::assignStudents');
    $routes->post('batches/remove-student', 'Api\BatchController::removeStudent');
    $routes->resource('batches', ['controller' => 'Api\BatchController']);
    $routes->post('tutors/assign', 'Api\TutorController::assign');
    $routes->resource('tutors', ['controller' => 'Api\TutorController']);
    $routes->get('fees/balance', 'Api\FeeController::balance');
    $routes->post('fees/remind', 'Api\FeeController::sendReminder');
    $routes->post('fees/commitment', 'Api\FeeController::saveCommitment');
    $routes->post('fees/schedule', 'Api\FeeController::saveSchedule');
    $routes->post('fees/collect', 'Api\FeeController::collect');
    $routes->post('fees/reverse', 'Api\FeeController::reverse');
    $routes->get('fees/receipt/(:segment)', 'Api\FeeController::receipt/$1');
    $routes->resource('fees', ['controller' => 'Api\FeeController']);
    $routes->resource('assignments', ['controller' => 'Api\AssignmentController']);
    $routes->resource('exams', ['controller' => 'Api\ExamController']);
    $routes->resource('milestones', ['controller' => 'Api\MilestoneController']);
    $routes->get('calendar/today', 'Api\CalendarController::today');
    $routes->resource('calendar', ['controller' => 'Api\CalendarController']);
    $routes->post('progress/remark', 'Api\ProgressController::remark');
    $routes->resource('progress', ['controller' => 'Api\ProgressController']);
    $routes->get('students/tracks', 'Api\StudentController::tracks');
    $routes->post('students/credentials', 'Api\StudentController::credentials');
    $routes->resource('students', ['controller' => 'Api\StudentController']);
    $routes->get('admissions/next-number', 'Api\AdmissionController::nextNumber');
    $routes->get('admissions/check-duplicate', 'Api\AdmissionController::checkDuplicate');
    $routes->post('admissions/draft', 'Api\AdmissionController::saveDraft');
    $routes->post('admissions/submit', 'Api\AdmissionController::submit');
    $routes->resource('admissions', ['controller' => 'Api\AdmissionController']);
    $routes->get('attendance/roster', 'Api\AttendanceController::roster');
    $routes->post('attendance/mark', 'Api\AttendanceController::mark');
    $routes->resource('attendance', ['controller' => 'Api\AttendanceController']);
    $routes->resource('enrollments', ['controller' => 'Api\EnrollmentController']);
    $routes->resource('users', ['controller' => 'Api\UserController']);
    $routes->resource('roles', ['controller' => 'Api\RoleController']);
    $routes->get('permissions', 'Api\PermissionController::index');
    $routes->post('permissions', 'Api\PermissionController::update');
    $routes->get('audit-logs', 'Api\AuditController::index');
    $routes->get('audit-logs/(:segment)', 'Api\AuditController::show/$1');
    $routes->get('notifications', 'Api\NotificationController::index');
    $routes->post('notifications/read-all', 'Api\NotificationController::readAll');
    $routes->put('notifications/(:segment)', 'Api\NotificationController::update/$1');
    $routes->delete('notifications/(:segment)', 'Api\NotificationController::delete/$1');
    $routes->get('profile', 'Api\ProfileController::index');
    $routes->put('profile', 'Api\ProfileController::update');
    $routes->delete('profile/sessions/(:segment)', 'Api\ProfileController::revokeSession/$1');
};

// Route group under /api
$routes->group('api', $defineApiRoutes);

// Direct routes for when dispatched from api/ front controller
$defineApiRoutes($routes);
