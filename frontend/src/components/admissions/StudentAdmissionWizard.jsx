import React, { useState, useEffect, useMemo } from 'react'
import { apiService } from '../../services/api'
import {
  WIZARD_STEPS,
  BLOOD_GROUPS,
  INDIAN_STATES,
  PROFESSIONAL_STATUS_OPTIONS,
  QUALIFICATION_OPTIONS,
  DEFAULT_EDUCATION_ROWS,
  BATCH_TIME_PREFERENCES,
  LEARNING_MODES,
  PRIOR_KNOWLEDGE_OPTIONS,
  COURSE_PURPOSE_OPTIONS,
  HEAR_ABOUT_OPTIONS,
  PAYMENT_MODES,
  RELATIONSHIP_OPTIONS,
  DEFAULT_DOCUMENT_CHECKLIST,
  TERMS_AND_CONDITIONS_23,
} from './admissionConstants'
import { SignatureField } from './SignatureField'
import { AdmissionPrintableA4 } from './AdmissionPrintableA4'
import { QuickAddStudentModal } from './QuickAddStudentModal'
import {
  validatePhoneNumber,
  validateEmailAddress,
  validateAadhaarNumber,
  validatePincodeValue,
  validateDateOfBirth,
} from './admissionValidation'

const todayISO = () => new Date().toISOString().slice(0, 10)

const getLessonVisualMeta = (lesson) => {
  const typeStr = String(lesson?.type || '').toLowerCase()
  const formatStr = String(lesson?.format || '').toLowerCase()

  if (typeStr === 'test' || formatStr.includes('exam') || formatStr.includes('assessment')) {
    return {
      kind: 'test',
      label: 'Test',
      icon: 'fact_check',
      dotCls: 'bg-rose-500',
      badgeCls: 'bg-rose-100 text-rose-800 border-rose-200',
      cardCls: 'border-rose-200/80 bg-rose-50/35 hover:bg-rose-50/70',
      iconCls: 'text-rose-600',
    }
  }
  if (typeStr === 'quiz') {
    return {
      kind: 'quiz',
      label: 'Quiz',
      icon: 'quiz',
      dotCls: 'bg-amber-500',
      badgeCls: 'bg-amber-100 text-amber-800 border-amber-200',
      cardCls: 'border-amber-200/80 bg-amber-50/35 hover:bg-amber-50/70',
      iconCls: 'text-amber-600',
    }
  }
  if (
    typeStr === 'task' ||
    formatStr.includes('lab') ||
    formatStr.includes('practicum') ||
    formatStr.includes('workshop') ||
    formatStr.includes('assignment')
  ) {
    const isLab = formatStr.includes('lab') || formatStr.includes('practicum')
    return {
      kind: 'lab',
      label: isLab ? 'Lab' : 'Task',
      icon: isLab ? 'science' : 'assignment',
      dotCls: 'bg-violet-500',
      badgeCls: 'bg-violet-100 text-violet-800 border-violet-200',
      cardCls: 'border-violet-200/80 bg-violet-50/35 hover:bg-violet-50/70',
      iconCls: 'text-violet-600',
    }
  }
  return {
    kind: 'lesson',
    label: 'Lesson',
    icon: 'menu_book',
    dotCls: 'bg-sky-500',
    badgeCls: 'bg-sky-100 text-sky-800 border-sky-200',
    cardCls: 'border-sky-200/80 bg-sky-50/35 hover:bg-sky-50/70',
    iconCls: 'text-sky-600',
  }
}

const createInitialForm = (nextAdmNo = '') => ({
  id: null,
  admission_no: nextAdmNo,
  admission_date: todayISO(),
  status: 'Draft',
  existing_student_id: null,
  student_code: '',
  // Step 1
  photo: '',
  full_name: '',
  dob: '',
  gender: 'Male',
  guardian_name: '',
  contact_number: '',
  alternate_number: '',
  email: '',
  aadhaar_number: '',
  permanent_address: '',
  blood_group: '',
  state: 'Tamil Nadu',
  pincode: '',
  // Step 2
  professional_status: [],
  educations: DEFAULT_EDUCATION_ROWS.map((r) => ({ ...r })),
  // Step 3
  course_mode: 'standard',
  course_id: '',
  course_name: '',
  custom_modules: [],
  preferred_batch_time: 'Morning',
  learning_mode: 'Offline',
  expected_start_date: todayISO(),
  prior_knowledge: 'Basic',
  course_purpose: 'For Job Placement',
  passion: '',
  desire: '',
  // Step 4
  has_previous_cert: 'No',
  certifications: [{ course_name: '', institute_name: '', duration: '', fees: '', course_mode: 'Offline' }],
  hear_about_us: '',
  other_reference_desc: '',
  referred_by: '',
  walkin_done_by: '',
  admission_taken_by: '',
  demo_class_done_by: '',
  // Step 5
  course_start_date: todayISO(),
  course_end_date: '',
  course_duration: '',
  daily_duration: '2 Hours / Day',
  batch_timing: '',
  batch_id: '',
  batch_code: '',
  // Step 6
  course_fee: 0,
  discount_type: 'amount',
  discount_value: 0,
  final_course_fee: 0,
  paid_amount: 0,
  due_amount: 0,
  due_date: '',
  authorised_adjustment: false,
  payment_records: [{ amount: '', method: 'UPI', date: todayISO(), reference: '', notes: '' }],
  fee_schedule: [],
  // Step 7
  emergency_name: '',
  emergency_relationship: 'Father',
  emergency_contact: '',
  documents: DEFAULT_DOCUMENT_CHECKLIST.map((d) => ({ ...d })),
  terms_accepted: false,
  student_signature: '',
  declaration_date: todayISO(),
  counsellor_signature: '',
})

export function StudentAdmissionWizard({ currentUser, initialMode = 'list', preselectedStudentId = null }) {
  const [viewMode, setViewMode] = useState(initialMode) // 'list' | 'wizard' | 'print'
  const [admissions, setAdmissions] = useState([])
  const [courses, setCourses] = useState([])
  const [modulesList, setModulesList] = useState([])
  const [batches, setBatches] = useState([])
  const [employees, setEmployees] = useState([])
  const [existingStudents, setExistingStudents] = useState([])
  const [loading, setLoading] = useState(true)

  const [currentStep, setCurrentStep] = useState(1)
  const [completedSteps, setCompletedSteps] = useState([])
  const [form, setForm] = useState(() => createInitialForm())
  const [errors, setErrors] = useState({})
  const [toast, setToast] = useState('')
  const [errorBanner, setErrorBanner] = useState('')
  const [saving, setSaving] = useState(false)

  // Duplicate check state
  const [duplicateMatches, setDuplicateMatches] = useState([])
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false)

  // Course & Student search helpers
  const [courseSearch, setCourseSearch] = useState('')
  const [moduleSearch, setModuleSearch] = useState('')
  const [expandedModuleIds, setExpandedModuleIds] = useState({})
  const [expandedLessonKeys, setExpandedLessonKeys] = useState({})
  const [studentRefSearch, setStudentRefSearch] = useState('')
  const [printableRecord, setPrintableRecord] = useState(null)
  const [showQuickAddModal, setShowQuickAddModal] = useState(false)

  const handleSelectExistingStudent = (studentId) => {
    if (!studentId) {
      setForm((prev) => ({
        ...prev,
        existing_student_id: null,
        student_code: '',
      }))
      setDuplicateMatches([])
      return
    }
    const stu = existingStudents.find((s) => String(s.id) === String(studentId) || s.student_id === studentId)
    if (!stu) return
    setDuplicateMatches([])
    setDuplicateConfirmed(true)
    setErrors((prev) => ({ ...prev, full_name: '', contact_number: '', email: '', dob: '', permanent_address: '', guardian_name: '' }))
    setForm((prev) => ({
      ...prev,
      existing_student_id: stu.id,
      student_code: stu.student_id || '',
      full_name: stu.full_name || prev.full_name,
      contact_number: stu.phone || prev.contact_number,
      alternate_number: stu.alternate_number || (stu.guardian_phone && stu.guardian_phone !== stu.phone ? stu.guardian_phone : prev.alternate_number),
      email: stu.email || prev.email,
      aadhaar_number: stu.aadhaar_number || prev.aadhaar_number,
      dob: stu.dob || prev.dob,
      gender: stu.gender && stu.gender !== 'Not Specified' ? stu.gender : prev.gender,
      blood_group: stu.blood_group || prev.blood_group,
      guardian_name: stu.guardian_name || prev.guardian_name,
      permanent_address: stu.address || prev.permanent_address,
      state: stu.state || prev.state,
      pincode: stu.pincode || prev.pincode,
      photo: stu.avatar || prev.photo,
      professional_status: Array.isArray(stu.professional_status) && stu.professional_status.length > 0 ? stu.professional_status : prev.professional_status,
      educations: Array.isArray(stu.educations) && stu.educations.length > 0 ? stu.educations : prev.educations,
    }))
    showToast(`Selected student ${stu.full_name} (${stu.student_id}) from Student Master.`)
  }

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 4000)
  }

  const loadMasterData = async () => {
    setLoading(true)
    try {
      const [admRes, crsRes, batRes, stuRes, usrRes, tutRes, modRes] = await Promise.allSettled([
        apiService.getAdmissions(),
        apiService.getCourses(),
        apiService.getBatches(),
        apiService.getStudents(),
        apiService.getUsers(),
        apiService.getTutors(),
        apiService.getModules(),
      ])

      if (admRes.status === 'fulfilled' && Array.isArray(admRes.value?.data)) {
        setAdmissions(admRes.value.data)
      }
      if (crsRes.status === 'fulfilled' && Array.isArray(crsRes.value?.data)) {
        setCourses(crsRes.value.data)
      }
      if (batRes.status === 'fulfilled' && Array.isArray(batRes.value?.data)) {
        setBatches(batRes.value.data)
      }
      if (stuRes.status === 'fulfilled' && Array.isArray(stuRes.value?.data)) {
        setExistingStudents(stuRes.value.data)
      }
      if (modRes.status === 'fulfilled' && Array.isArray(modRes.value?.data)) {
        setModulesList(modRes.value.data)
      }

      const staffNames = new Set()
      if (usrRes.status === 'fulfilled' && Array.isArray(usrRes.value?.data)) {
        usrRes.value.data.forEach((u) => {
          if (u.role_code !== 'ROLE_STUDENT' && u.name) staffNames.add(u.name)
        })
      }
      if (tutRes.status === 'fulfilled' && Array.isArray(tutRes.value?.data)) {
        tutRes.value.data.forEach((t) => {
          if (t.name) staffNames.add(t.name)
        })
      }
      if (currentUser?.name) staffNames.add(currentUser.name)
      setEmployees(Array.from(staffNames))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMasterData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Auto-open wizard & auto-fetch student details when launched from Student Master "Onboard" button
  useEffect(() => {
    if (!preselectedStudentId || existingStudents.length === 0) return
    const stu = existingStudents.find((s) => String(s.id) === String(preselectedStudentId) || s.student_id === preselectedStudentId)
    if (!stu) return
    const initFromStudent = async () => {
      let nextNo = `ADM-${new Date().getFullYear()}-0001`
      try {
        const res = await apiService.getNextAdmissionNumber()
        if (res?.admission_no) nextNo = res.admission_no
      } catch {
        // fallback
      }
      setForm({
        ...createInitialForm(nextNo),
        existing_student_id: stu.id,
        student_code: stu.student_id || '',
        full_name: stu.full_name || '',
        contact_number: stu.phone || '',
        alternate_number: stu.alternate_number || (stu.guardian_phone && stu.guardian_phone !== stu.phone ? stu.guardian_phone : ''),
        email: stu.email || '',
        aadhaar_number: stu.aadhaar_number || '',
        dob: stu.dob || '',
        gender: stu.gender && stu.gender !== 'Not Specified' ? stu.gender : 'Male',
        blood_group: stu.blood_group || '',
        guardian_name: stu.guardian_name || '',
        permanent_address: stu.address || '',
        state: stu.state || 'Tamil Nadu',
        pincode: stu.pincode || '',
        photo: stu.avatar || '',
        professional_status: Array.isArray(stu.professional_status) ? stu.professional_status : [],
        educations: Array.isArray(stu.educations) && stu.educations.length > 0 ? stu.educations : DEFAULT_EDUCATION_ROWS.map((r) => ({ ...r })),
      })
      setCurrentStep(1)
      setCompletedSteps([])
      setDuplicateMatches([])
      setDuplicateConfirmed(true)
      setViewMode('wizard')
    }
    initFromStudent()
  }, [preselectedStudentId, existingStudents])

  // Auto-calculate Fee Totals
  useEffect(() => {
    const baseFee = Number(form.course_fee) || 0
    const discVal = Number(form.discount_value) || 0
    const discountAmt =
      form.discount_type === 'percent' ? Math.round((baseFee * discVal) / 100) : discVal
    const finalFee = Math.max(0, baseFee - discountAmt)

    const sumPayments = (form.payment_records || []).reduce(
      (sum, p) => sum + (Number(p.amount) || 0),
      0
    )
    const effectivePaid = sumPayments > 0 ? sumPayments : Number(form.paid_amount) || 0
    const dueAmt = Math.max(0, finalFee - effectivePaid)

    setForm((prev) => {
      if (
        prev.final_course_fee === finalFee &&
        prev.paid_amount === effectivePaid &&
        prev.due_amount === dueAmt
      ) {
        return prev
      }
      return {
        ...prev,
        final_course_fee: finalFee,
        paid_amount: effectivePaid,
        due_amount: dueAmt,
      }
    })
  }, [form.course_fee, form.discount_type, form.discount_value, form.payment_records, form.paid_amount])

  // Start New Admission
  const handleStartNew = async () => {
    setErrorBanner('')
    setErrors({})
    setDuplicateMatches([])
    setDuplicateConfirmed(false)
    let nextNo = `ADM-${new Date().getFullYear()}-0001`
    try {
      const res = await apiService.getNextAdmissionNumber()
      if (res?.admission_no) nextNo = res.admission_no
    } catch {
      // fallback
    }
    setForm(createInitialForm(nextNo))
    setCurrentStep(1)
    setCompletedSteps([])
    setViewMode('wizard')
  }

  // Resume Draft
  const handleResumeDraft = (adm) => {
    setErrorBanner('')
    setErrors({})
    setDuplicateMatches([])
    setDuplicateConfirmed(false)
    setForm({
      ...createInitialForm(adm.admission_no),
      ...adm,
      educations:
        Array.isArray(adm.educations) && adm.educations.length > 0
          ? adm.educations
          : DEFAULT_EDUCATION_ROWS.map((r) => ({ ...r })),
      certifications:
        Array.isArray(adm.certifications) && adm.certifications.length > 0
          ? adm.certifications
          : [{ course_name: '', institute_name: '', duration: '', fees: '', course_mode: 'Offline' }],
      documents:
        Array.isArray(adm.documents) && adm.documents.length > 0
          ? adm.documents
          : DEFAULT_DOCUMENT_CHECKLIST.map((d) => ({ ...d })),
      payment_records:
        Array.isArray(adm.payment_records) && adm.payment_records.length > 0
          ? adm.payment_records
          : [{ amount: adm.paid_amount || '', method: 'UPI', date: todayISO(), reference: '', notes: '' }],
    })
    setCurrentStep(adm.current_step || 1)
    setViewMode('wizard')
  }

  const handleViewPrint = (adm) => {
    setPrintableRecord(adm)
    setViewMode('print')
  }

  const handleDeleteDraft = async (id) => {
    if (!window.confirm('Delete this admission draft?')) return
    try {
      await apiService.deleteAdmission(id)
      setAdmissions((prev) => prev.filter((a) => a.id !== id))
      showToast('Draft deleted.')
    } catch {
      setErrorBanner('Failed to delete draft.')
    }
  }

  // Duplicate contact check on phone/email blur
  const handleCheckDuplicate = async (phoneVal, emailVal) => {
    if (!phoneVal && !emailVal) return
    try {
      const res = await apiService.checkAdmissionDuplicate({
        phone: phoneVal || '',
        email: emailVal || '',
        exclude_id: form.id || 0,
      })
      if (res?.duplicate && Array.isArray(res.matches) && res.matches.length > 0) {
        setDuplicateMatches(res.matches)
        setDuplicateConfirmed(false)
      } else {
        setDuplicateMatches([])
      }
    } catch {
      // ignore
    }
  }

  // Photo upload handler
  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setErrors((prev) => ({ ...prev, photo: 'Please select a valid image file.' }))
      return
    }
    const reader = new FileReader()
    reader.onload = (ev) => {
      if (ev.target?.result) {
        setForm((prev) => ({ ...prev, photo: String(ev.target.result) }))
        setErrors((prev) => ({ ...prev, photo: '' }))
      }
    }
    reader.readAsDataURL(file)
  }

  // Course selection handler (prefills fee & duration)
  const handleSelectCourse = (courseId) => {
    const crs = courses.find((c) => String(c.id) === String(courseId))
    if (!crs) {
      setForm((prev) => ({ ...prev, course_id: '', course_name: '' }))
      return
    }
    const days = Number(crs.days) || 0
    let computedEnd = form.course_end_date
    if (days > 0 && form.course_start_date) {
      const d = new Date(form.course_start_date)
      d.setDate(d.getDate() + days)
      computedEnd = d.toISOString().slice(0, 10)
    }
    setForm((prev) => ({
      ...prev,
      course_mode: 'standard',
      course_id: crs.id,
      course_name: crs.title,
      course_fee: Number(crs.price) > 0 ? Number(crs.price) : prev.course_fee,
      course_duration: days > 0 ? `${days} Days` : crs.duration || prev.course_duration,
      course_end_date: computedEnd,
    }))
  }

  // Custom Course helpers (Module Master + customizable days/lessons)
  const computeCustomTotals = (customModules) => {
    let totalDays = 0
    let totalLessons = 0
    const updatedModules = (customModules || []).map((mod) => {
      const daysArr = Array.isArray(mod.curriculum_lessons) ? mod.curriculum_lessons : []
      if (daysArr.length > 0) {
        let modTotalLessons = 0
        let modSelectedLessons = 0
        let activeDayCount = 0
        daysArr.forEach((dayObj) => {
          const lessons = Array.isArray(dayObj.lessons) ? dayObj.lessons : []
          modTotalLessons += lessons.length
          const selCount = lessons.filter((l) => l.selected !== false).length
          modSelectedLessons += selCount
          if (selCount > 0) activeDayCount += 1
        })
        const baseDays = Number(mod.duration_days) || daysArr.length
        const activeDays =
          modSelectedLessons === 0
            ? 0
            : baseDays > 0
              ? Math.max(1, Math.round((activeDayCount / daysArr.length) * baseDays))
              : activeDayCount
        totalDays += activeDays
        totalLessons += modSelectedLessons
        return {
          ...mod,
          active_days: activeDays,
          selected_lessons_count: modSelectedLessons,
          total_lessons_count: modTotalLessons,
        }
      }
      const fallbackDays = Number(mod.duration_days) || 0
      totalDays += fallbackDays
      return {
        ...mod,
        active_days: fallbackDays,
        selected_lessons_count: 0,
        total_lessons_count: 0,
      }
    })
    return { totalDays, totalLessons, updatedModules }
  }

  const syncCustomCourseMetrics = (nextCustomModules, prevForm) => {
    const { totalDays, updatedModules } = computeCustomTotals(nextCustomModules)
    let computedEnd = prevForm.course_end_date
    if (totalDays > 0 && prevForm.course_start_date) {
      const d = new Date(prevForm.course_start_date)
      d.setDate(d.getDate() + totalDays)
      computedEnd = d.toISOString().slice(0, 10)
    }
    return {
      ...prevForm,
      custom_modules: updatedModules,
      course_duration: totalDays > 0 ? `${totalDays} Days` : '',
      course_end_date: computedEnd,
    }
  }

  const handleSwitchCourseMode = (mode) => {
    if (mode === 'standard') {
      setForm((prev) => ({ ...prev, course_mode: 'standard' }))
      return
    }
    setForm((prev) => {
      const base = { ...prev, course_mode: 'custom', course_id: '' }
      return prev.custom_modules?.length > 0 ? syncCustomCourseMetrics(prev.custom_modules, base) : base
    })
  }

  const handleToggleCustomModule = (mod) => {
    const modKey = String(mod.id ?? mod.code)
    const exists = (form.custom_modules || []).some((m) => String(m.id ?? m.code) === modKey)
    if (exists) {
      setForm((prev) =>
        syncCustomCourseMetrics(
          (prev.custom_modules || []).filter((m) => String(m.id ?? m.code) !== modKey),
          prev
        )
      )
      return
    }
    const clonedCurriculum = Array.isArray(mod.curriculum_lessons)
      ? mod.curriculum_lessons.map((dayObj) => ({
          ...dayObj,
          lessons: Array.isArray(dayObj.lessons)
            ? dayObj.lessons.map((l) => ({ ...l, selected: true }))
            : [],
        }))
      : []
    const newMod = {
      id: mod.id,
      code: mod.code || '',
      title: mod.title || '',
      category: mod.category || '',
      duration_days: Number(mod.duration_days) || clonedCurriculum.length || 0,
      curriculum_lessons: clonedCurriculum,
    }
    setExpandedModuleIds((prev) => ({ ...prev, [modKey]: true }))
    setForm((prev) => syncCustomCourseMetrics([...(prev.custom_modules || []), newMod], prev))
  }

  const handleToggleModuleExpand = (modKey) => {
    setExpandedModuleIds((prev) => ({ ...prev, [modKey]: !prev[modKey] }))
  }

  const handleToggleCustomLesson = (modKey, dayIdx, lessonIdx) => {
    setForm((prev) => {
      const nextMods = (prev.custom_modules || []).map((m) => {
        if (String(m.id ?? m.code) !== String(modKey)) return m
        const nextDays = (m.curriculum_lessons || []).map((d, dIdx) => {
          if (dIdx !== dayIdx) return d
          return {
            ...d,
            lessons: (d.lessons || []).map((l, lIdx) =>
              lIdx === lessonIdx ? { ...l, selected: l.selected === false } : l
            ),
          }
        })
        return { ...m, curriculum_lessons: nextDays }
      })
      return syncCustomCourseMetrics(nextMods, prev)
    })
  }

  const handleToggleCustomDay = (modKey, dayIdx, selectAll) => {
    setForm((prev) => {
      const nextMods = (prev.custom_modules || []).map((m) => {
        if (String(m.id ?? m.code) !== String(modKey)) return m
        const nextDays = (m.curriculum_lessons || []).map((d, dIdx) => {
          if (dIdx !== dayIdx) return d
          return {
            ...d,
            lessons: (d.lessons || []).map((l) => ({ ...l, selected: selectAll })),
          }
        })
        return { ...m, curriculum_lessons: nextDays }
      })
      return syncCustomCourseMetrics(nextMods, prev)
    })
  }

  const handleToggleAllModuleLessons = (modKey, selectAll) => {
    setForm((prev) => {
      const nextMods = (prev.custom_modules || []).map((m) => {
        if (String(m.id ?? m.code) !== String(modKey)) return m
        const nextDays = (m.curriculum_lessons || []).map((d) => ({
          ...d,
          lessons: (d.lessons || []).map((l) => ({ ...l, selected: selectAll })),
        }))
        return { ...m, curriculum_lessons: nextDays }
      })
      return syncCustomCourseMetrics(nextMods, prev)
    })
  }

  // Batch selection handler (prefills schedule)
  const handleSelectBatch = (batchId) => {
    const bat = batches.find((b) => String(b.id) === String(batchId))
    if (!bat) {
      setForm((prev) => ({ ...prev, batch_id: '', batch_code: '' }))
      return
    }
    const start = bat.start || bat.start_date || form.course_start_date
    const end = bat.end || bat.end_date || form.course_end_date
    let durationStr = form.course_duration
    if (start && end) {
      const diff = Math.max(1, Math.round((new Date(end) - new Date(start)) / (1000 * 3600 * 24)))
      durationStr = `${diff} Days`
    }
    setForm((prev) => ({
      ...prev,
      batch_id: bat.id,
      batch_code: bat.code || bat.batch_code || '',
      course_start_date: start || prev.course_start_date,
      course_end_date: end || prev.course_end_date,
      batch_timing: bat.timing || prev.batch_timing,
      course_duration: durationStr,
    }))
  }

  // Auto-calculate Course Duration when start/end dates change
  const handleScheduleDateChange = (field, val) => {
    setForm((prev) => {
      const next = { ...prev, [field]: val }
      if (next.course_start_date && next.course_end_date) {
        const s = new Date(next.course_start_date)
        const e = new Date(next.course_end_date)
        const diff = Math.round((e - s) / (1000 * 3600 * 24))
        if (diff >= 0) {
          next.course_duration = `${diff} Days`
        }
      }
      return next
    })
  }

  // Validation per step
  const validateStep = (step) => {
    const errs = {}
    if (step === 1) {
      if (!form.admission_date) errs.admission_date = 'Admission Date is required.'
      if (!form.admission_no?.trim()) errs.admission_no = 'Admission Number is required.'
      if (!form.photo) errs.photo = 'Student Photo is required.'
      if (!form.full_name?.trim() || form.full_name.trim().length < 2) {
        errs.full_name = 'Full Name is required (at least 2 characters).'
      }
      const dobErr = validateDateOfBirth(form.dob)
      if (dobErr) errs.dob = dobErr
      if (!form.gender) errs.gender = 'Gender is required.'
      if (!form.guardian_name?.trim()) errs.guardian_name = "Father's / Spouse's / Guardian's Name is required."

      const phoneErr = validatePhoneNumber(form.contact_number, { required: true, label: 'Contact Number' })
      if (phoneErr) errs.contact_number = phoneErr

      const altPhoneErr = validatePhoneNumber(form.alternate_number, { required: false, label: 'Alternate Number' })
      if (altPhoneErr) errs.alternate_number = altPhoneErr

      const emailErr = validateEmailAddress(form.email, { required: false, label: 'Email ID' })
      if (emailErr) errs.email = emailErr

      const aadhaarErr = validateAadhaarNumber(form.aadhaar_number)
      if (aadhaarErr) errs.aadhaar_number = aadhaarErr

      if (!form.permanent_address?.trim() || form.permanent_address.trim().length < 5) {
        errs.permanent_address = 'Permanent Address is required (at least 5 characters).'
      }

      const pinErr = validatePincodeValue(form.pincode)
      if (pinErr) errs.pincode = pinErr

      if (duplicateMatches.length > 0 && !duplicateConfirmed && !form.existing_student_id) {
        errs.contact_number = 'Duplicate student contact detected. Confirm below or select the existing student from the dropdown.'
      }
    } else if (step === 2) {
      const currentYear = new Date().getFullYear() + 1
      ;(form.educations || []).forEach((edu, idx) => {
        const hasDetails = edu.institution_name?.trim() || edu.year_of_passing || edu.percentage
        if (hasDetails) {
          if (edu.qualification === 'Other' && !edu.custom_qualification?.trim()) {
            errs[`edu_custom_${idx}`] = 'Specify custom qualification name.'
          }
          if (edu.year_of_passing && (Number(edu.year_of_passing) < 1950 || Number(edu.year_of_passing) > currentYear)) {
            errs[`edu_year_${idx}`] = `Year must be between 1950 and ${currentYear}.`
          }
          if (edu.percentage !== '' && edu.percentage !== null && (Number(edu.percentage) < 0 || Number(edu.percentage) > 100)) {
            errs[`edu_pct_${idx}`] = 'Percentage must be between 0 and 100.'
          }
        }
      })
    } else if (step === 3) {
      if (form.course_mode === 'custom') {
        if (!form.course_name?.trim()) {
          errs.course_name = 'Please enter a Custom Course Title.'
        }
        if (!form.custom_modules || form.custom_modules.length === 0) {
          errs.custom_modules = 'Please select at least one module from Module Master.'
        } else if (customCourseSummary.totalDays <= 0 && customCourseSummary.totalLessons <= 0) {
          errs.custom_modules = 'Please select at least one lesson or active module.'
        }
      } else {
        if (!form.course_name?.trim()) errs.course_name = 'Please select a course from Course Master.'
      }
    } else if (step === 4) {
      if (form.has_previous_cert === 'Yes') {
        const validCerts = (form.certifications || []).filter((c) => c.course_name?.trim() && c.institute_name?.trim())
        if (validCerts.length === 0) {
          errs.certifications = 'Please enter at least one previous certification (Course Name & Institute Name).'
        }
      }
      if (form.hear_about_us === 'Other Reference' && !form.other_reference_desc?.trim()) {
        errs.other_reference_desc = 'Please describe the Other Reference source.'
      }
      if (form.hear_about_us === 'Student Reference' && !form.referred_by?.trim()) {
        errs.referred_by = 'Please search and select the referring student.'
      }
    } else if (step === 5) {
      if (!form.course_start_date) errs.course_start_date = 'Course Start Date is required.'
      if (
        form.course_start_date &&
        form.course_end_date &&
        new Date(form.course_end_date) < new Date(form.course_start_date)
      ) {
        errs.course_end_date = 'Course End Date cannot precede Course Start Date.'
      }
    } else if (step === 6) {
      const baseFee = Number(form.course_fee) || 0
      const discVal = Number(form.discount_value) || 0
      if (baseFee < 0) errs.course_fee = 'Course Fee cannot be negative.'
      if (discVal < 0) errs.discount_value = 'Discount cannot be negative.'
      if (form.discount_type === 'percent' && discVal > 100) {
        errs.discount_value = 'Discount percentage cannot exceed 100%.'
      }
      if (form.discount_type === 'amount' && discVal > baseFee) {
        errs.discount_value = 'Discount amount cannot exceed Course Fee.'
      }
      if (Number(form.paid_amount) < 0) {
        errs.paid_amount = 'Paid Amount cannot be negative.'
      }
      if (
        Number(form.paid_amount) > Number(form.final_course_fee) &&
        !form.authorised_adjustment &&
        Number(form.final_course_fee) > 0
      ) {
        errs.paid_amount = 'Paid Amount exceeds Final Course Fee. Check Authorised Adjustment to allow.'
      }
      if (Number(form.due_amount) > 0 && !form.due_date) {
        errs.due_date = 'Due Date is required when Due Amount is greater than ₹0.'
      }
    } else if (step === 7) {
      if (!form.emergency_name?.trim()) errs.emergency_name = 'Emergency Contact Name is required.'
      const ePhoneErr = validatePhoneNumber(form.emergency_contact, { required: true, label: 'Emergency Contact Number' })
      if (ePhoneErr) errs.emergency_contact = ePhoneErr
    }

    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleNext = () => {
    setErrorBanner('')
    if (!validateStep(currentStep)) {
      setErrorBanner('Please fix the highlighted fields before continuing.')
      return
    }
    setCompletedSteps((prev) => (prev.includes(currentStep) ? prev : [...prev, currentStep]))
    setCurrentStep((prev) => Math.min(8, prev + 1))
  }

  const handleBack = () => {
    setErrorBanner('')
    setErrors({})
    setCurrentStep((prev) => Math.max(1, prev - 1))
  }

  const handleSaveDraft = async () => {
    setSaving(true)
    setErrorBanner('')
    try {
      const res = await apiService.saveAdmissionDraft({
        ...form,
        current_step: currentStep,
        actor_name: currentUser?.name || 'Admin Staff',
      })
      if (res?.data) {
        setForm((prev) => ({ ...prev, id: res.data.id, admission_no: res.data.admission_no }))
        await loadMasterData()
        showToast(res.message || 'Admission saved as Draft.')
      }
    } catch (err) {
      setErrorBanner(err?.response?.data?.messages?.admission_no || err.message || 'Failed to save draft.')
    } finally {
      setSaving(false)
    }
  }

  const handleFinalSubmit = async () => {
    setErrorBanner('')
    for (let s = 1; s <= 7; s++) {
      if (!validateStep(s)) {
        setCurrentStep(s)
        setErrorBanner(`Please complete required fields in Step ${s} before submitting.`)
        return
      }
    }
    setSaving(true)
    try {
      const res = await apiService.submitAdmission({
        ...form,
        actor_name: currentUser?.name || 'Admin Staff',
        actor_role: currentUser?.role || 'Admin',
      })
      if (res?.data) {
        await loadMasterData()
        setPrintableRecord(res.data)
        setViewMode('print')
        showToast(res.message || 'Student Admission submitted successfully!')
      }
    } catch (err) {
      const msgs = err?.response?.data?.messages
      const msgText = msgs ? Object.values(msgs).join(' ') : err?.response?.data?.message || err.message
      setErrorBanner(msgText || 'Failed to submit admission.')
    } finally {
      setSaving(false)
    }
  }

  const completionPct = useMemo(() => {
    const done = completedSteps.length
    return Math.min(100, Math.round((done / 7) * 100))
  }, [completedSteps])

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase()
    if (!q) return courses
    return courses.filter(
      (c) =>
        (c.title || '').toLowerCase().includes(q) ||
        (c.code || '').toLowerCase().includes(q) ||
        (c.category || '').toLowerCase().includes(q)
    )
  }, [courses, courseSearch])

  const filteredModules = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase()
    if (!q) return modulesList
    return modulesList.filter(
      (m) =>
        (m.title || '').toLowerCase().includes(q) ||
        (m.code || '').toLowerCase().includes(q) ||
        (m.category || '').toLowerCase().includes(q)
    )
  }, [modulesList, moduleSearch])

  const customCourseSummary = useMemo(() => {
    const mods = form.custom_modules || []
    const { totalDays, totalLessons } = computeCustomTotals(mods)
    return {
      moduleCount: mods.length,
      totalDays,
      totalLessons,
    }
  }, [form.custom_modules])

  const filteredStudentRefs = useMemo(() => {
    const q = studentRefSearch.trim().toLowerCase()
    if (!q) return existingStudents.slice(0, 8)
    return existingStudents
      .filter(
        (s) =>
          (s.full_name || '').toLowerCase().includes(q) ||
          (s.student_id || '').toLowerCase().includes(q) ||
          (s.phone || '').includes(q)
      )
      .slice(0, 8)
  }, [existingStudents, studentRefSearch])

  // Render Printable A4 View
  if (viewMode === 'print' && printableRecord) {
    return (
      <div className="flex flex-col gap-3 w-full">
        {toast && (
          <div className="print:hidden p-3 rounded bg-emerald-600 text-white text-xs font-semibold flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
              <span>{toast}</span>
            </div>
            <button type="button" onClick={() => setToast('')} className="cursor-pointer">
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        )}
        <AdmissionPrintableA4
          data={printableRecord}
          onBack={() => {
            setPrintableRecord(null)
            setViewMode('list')
          }}
        />
      </div>
    )
  }

  // Render Admissions Directory & Drafts View
  if (viewMode === 'list') {
    const draftsCount = admissions.filter((a) => a.status === 'Draft').length
    const submittedCount = admissions.filter((a) => a.status === 'Submitted').length

    return (
      <div className="flex flex-col gap-4 w-full animate-in fade-in duration-200">
        {toast && (
          <div className="p-2.5 rounded bg-success text-white font-label text-xs font-semibold flex items-center justify-between shadow-sm">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast('')} className="cursor-pointer">
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          </div>
        )}

        {/* Header */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant p-3.5 rounded-md shadow-xs">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-light-primary text-[20px]">how_to_reg</span>
              <h1 className="font-title text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
                Student Admissions
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-light-primary-tint dark:bg-dark-primary-tint text-light-on-primary-tint font-mono text-[10px] font-bold">
                {admissions.length} Total
              </span>
            </div>
            <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              7-Step Student Admission Wizard, saved drafts, fee &amp; batch onboarding, and printable A4 admission forms.
            </p>
          </div>

          <button
            type="button"
            onClick={handleStartNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-xs font-semibold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">add_circle</span>
            <span>+ New Student Admission</span>
          </button>
        </section>

        {/* Summary KPIs */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant rounded p-3 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] text-light-on-surface-variant font-medium block">Total Applications</span>
              <span className="font-headline text-xl font-bold text-light-on-surface dark:text-dark-on-surface">{admissions.length}</span>
            </div>
            <span className="w-8 h-8 rounded bg-light-primary-tint text-light-primary inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">assignment</span>
            </span>
          </article>
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant rounded p-3 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] text-light-on-surface-variant font-medium block">Submitted Admissions</span>
              <span className="font-headline text-xl font-bold text-emerald-600">{submittedCount}</span>
            </div>
            <span className="w-8 h-8 rounded bg-emerald-100 text-emerald-700 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">verified</span>
            </span>
          </article>
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant rounded p-3 shadow-xs flex items-center justify-between">
            <div>
              <span className="text-[11px] text-light-on-surface-variant font-medium block">Saved Drafts</span>
              <span className="font-headline text-xl font-bold text-amber-600">{draftsCount}</span>
            </div>
            <span className="w-8 h-8 rounded bg-amber-100 text-amber-700 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">edit_note</span>
            </span>
          </article>
        </section>

        {/* Admissions Table */}
        <section className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low/60 dark:bg-dark-surface-container/60 text-[11px] font-bold uppercase text-light-on-surface-variant">
                  <th className="py-2.5 px-3">Admission No</th>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Contact</th>
                  <th className="py-2.5 px-3">Course &amp; Batch</th>
                  <th className="py-2.5 px-3 text-right">Fee / Paid</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-light-on-surface-variant">
                      Loading admission records...
                    </td>
                  </tr>
                ) : admissions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-light-on-surface-variant">
                      No admissions found. Click <strong>+ New Student Admission</strong> to start the 7-step wizard.
                    </td>
                  </tr>
                ) : (
                  admissions.map((adm) => (
                    <tr key={adm.id} className="hover:bg-light-surface-container-low/40 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-semibold text-light-primary">
                        {adm.admission_no}
                        <div className="text-[10px] text-light-on-surface-variant font-normal">{adm.admission_date}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          {adm.photo ? (
                            <img src={adm.photo} alt={adm.full_name} className="w-8 h-8 rounded-full object-cover border" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-light-primary-tint text-light-primary flex items-center justify-center font-bold text-xs">
                              {(adm.full_name || 'S')[0].toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                              {adm.full_name || 'Unnamed Draft'}
                            </div>
                            <div className="text-[10px] text-light-on-surface-variant font-mono">
                              {adm.student_code || 'Pending ID'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {adm.contact_number || '—'}
                        <div className="text-[10px] text-light-on-surface-variant font-sans">{adm.email || ''}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium">{adm.course_name || 'Not Selected'}</div>
                        <div className="text-[10px] font-mono text-light-on-surface-variant">{adm.batch_code || '—'}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        <div className="font-bold">₹{Number(adm.final_course_fee || 0).toLocaleString('en-IN')}</div>
                        <div className="text-[10px] text-emerald-600">Paid: ₹{Number(adm.paid_amount || 0).toLocaleString('en-IN')}</div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            adm.status === 'Submitted'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {adm.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {adm.status === 'Draft' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleResumeDraft(adm)}
                                className="px-2 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-semibold hover:bg-light-primary-container cursor-pointer"
                              >
                                Resume
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDraft(adm.id)}
                                className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Delete Draft"
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleViewPrint(adm)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-light-outline-variant text-[11px] font-semibold hover:bg-light-surface-container-low cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[14px]">print</span>
                              <span>A4 Form / PDF</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    )
  }

  // Render Multi-Step Wizard
  return (
    <div className="flex flex-col gap-4 w-full animate-in fade-in duration-200">
      {/* Top Wizard Header */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant p-3.5 rounded-md shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="p-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container-low cursor-pointer"
            title="Back to Admissions List"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-title text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Student Admission Form • <span className="font-mono text-light-primary">{form.admission_no}</span>
            </h1>
            <p className="text-xs text-light-on-surface-variant">
              Step {currentStep} of 8 — {WIZARD_STEPS.find((s) => s.id === currentStep)?.title}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Completion Percentage */}
          <div className="flex items-center gap-2">
            <div className="w-28 h-2 bg-light-surface-container-low rounded-full overflow-hidden border border-light-outline-variant/60">
              <div
                className="h-full bg-light-primary transition-all duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>
            <span className="font-mono text-xs font-bold text-light-primary">{completionPct}%</span>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[15px]">save</span>
            <span>{saving ? 'Saving...' : 'Save as Draft'}</span>
          </button>
        </div>
      </section>

      {/* Horizontal Step Progress Indicator */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant p-3 rounded-md shadow-xs overflow-x-auto">
        <div className="flex items-center justify-between min-w-[680px] gap-1">
          {WIZARD_STEPS.map((step, idx) => {
            const isCurrent = currentStep === step.id
            const isCompleted = completedSteps.includes(step.id) && !isCurrent
            return (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (step.id < currentStep || completedSteps.includes(step.id)) {
                      setErrors({})
                      setErrorBanner('')
                      setCurrentStep(step.id)
                    }
                  }}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-light-primary text-light-on-primary shadow-xs'
                      : isCompleted
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      isCurrent
                        ? 'bg-white text-light-primary'
                        : isCompleted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-light-surface-container-low border border-light-outline-variant'
                    }`}
                  >
                    {isCompleted ? (
                      <span className="material-symbols-outlined text-[14px]">check</span>
                    ) : (
                      step.id
                    )}
                  </span>
                  <span className="text-[11px] font-semibold whitespace-nowrap">{step.shortTitle}</span>
                </button>
                {idx < WIZARD_STEPS.length - 1 && (
                  <div className={`h-[2px] flex-1 ${isCompleted ? 'bg-emerald-400' : 'bg-light-outline-variant/60'}`} />
                )}
              </React.Fragment>
            )
          })}
        </div>
      </section>

      {/* Alerts */}
      {toast && (
        <div className="p-2.5 rounded bg-emerald-600 text-white text-xs font-semibold flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')} className="cursor-pointer">
            <span className="material-symbols-outlined text-[14px]">close</span>
          </button>
        </div>
      )}
      {errorBanner && (
        <div className="p-2.5 rounded bg-red-50 border border-red-300 text-red-800 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px]">error</span>
            <span>{errorBanner}</span>
          </div>
          <button type="button" onClick={() => setErrorBanner('')} className="cursor-pointer">
            <span className="material-symbols-outlined text-[14px]">close</span>
          </button>
        </div>
      )}

      {/* Main White Card Container */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant p-5 rounded-md shadow-xs">
        {/* STEP 1 – Personal Information */}
        {currentStep === 1 && (
          <div className="flex flex-col gap-4">
            <div className="border-b border-light-outline-variant pb-2">
              <h2 className="font-title text-sm font-bold">Step 1 — Personal Information</h2>
              <p className="text-xs text-light-on-surface-variant">
                Select an existing student from the dropdown, Quick Add a new student, or fill in the details below.
              </p>
            </div>

            {/* Student Dropdown + Quick Add Student */}
            <div className="p-3 rounded border border-light-primary/30 bg-light-primary-tint/30 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex-1">
                <label className="block text-xs font-bold text-light-on-surface mb-1">
                  Select Existing Student (Optional Dropdown)
                </label>
                <select
                  value={form.existing_student_id || ''}
                  onChange={(e) => handleSelectExistingStudent(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                >
                  <option value="">-- Enter New Student Manually or Select from Student Master --</option>
                  {existingStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.student_id}) • {s.phone}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {form.existing_student_id && (
                  <button
                    type="button"
                    onClick={() => handleSelectExistingStudent('')}
                    className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-white text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowQuickAddModal(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">person_add</span>
                  <span>+ Quick Add Student</span>
                </button>
              </div>
            </div>

            {duplicateMatches.length > 0 && (
              <div className="p-3 rounded bg-amber-50 border border-amber-300 text-amber-900 text-xs flex flex-col gap-2">
                <div className="font-bold flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">warning</span>
                  <span>Duplicate Contact Detected</span>
                </div>
                <ul className="list-disc pl-5 text-[11px]">
                  {duplicateMatches.map((m, i) => (
                    <li key={i}>
                      {m.source}: <strong>{m.full_name}</strong> ({m.phone} {m.student_id || m.admission_no || ''})
                    </li>
                  ))}
                </ul>
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={duplicateConfirmed}
                    onChange={(e) => setDuplicateConfirmed(e.target.checked)}
                  />
                  <span>I confirm this is a new or valid re-admission and want to continue.</span>
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Admission Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={form.admission_date}
                  onChange={(e) => setForm({ ...form, admission_date: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
                {errors.admission_date && <span className="text-[11px] text-red-600">{errors.admission_date}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Admission Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.admission_no}
                  onChange={(e) => setForm({ ...form, admission_no: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant font-mono bg-white dark:bg-dark-surface"
                />
                {errors.admission_no && <span className="text-[11px] text-red-600">{errors.admission_no}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Student Photo <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-3">
                  {form.photo ? (
                    <img src={form.photo} alt="Preview" className="w-11 h-11 rounded object-cover border" />
                  ) : (
                    <div className="w-11 h-11 rounded border border-dashed border-slate-300 flex items-center justify-center text-slate-400">
                      <span className="material-symbols-outlined text-[18px]">photo_camera</span>
                    </div>
                  )}
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="text-[11px] w-full" />
                </div>
                {errors.photo && <span className="text-[11px] text-red-600">{errors.photo}</span>}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter student's full name"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
                {errors.full_name && <span className="text-[11px] text-red-600">{errors.full_name}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Father&apos;s / Spouse&apos;s / Guardian&apos;s Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Enter guardian full name"
                  value={form.guardian_name}
                  onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
                {errors.guardian_name && <span className="text-[11px] text-red-600">{errors.guardian_name}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Date of Birth <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={form.dob}
                  onChange={(e) => setForm({ ...form, dob: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
                {errors.dob && <span className="text-[11px] text-red-600">{errors.dob}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Gender <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-4 pt-1.5">
                  {['Male', 'Female', 'Other'].map((g) => (
                    <label key={g} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="radio"
                        name="gender"
                        checked={form.gender === g}
                        onChange={() => setForm({ ...form, gender: g })}
                      />
                      <span>{g}</span>
                    </label>
                  ))}
                </div>
                {errors.gender && <span className="text-[11px] text-red-600">{errors.gender}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Contact Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  placeholder="10-digit mobile number"
                  value={form.contact_number}
                  onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                  onBlur={() => handleCheckDuplicate(form.contact_number, form.email)}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
                {errors.contact_number && <span className="text-[11px] text-red-600">{errors.contact_number}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Alternate Number</label>
                <input
                  type="tel"
                  placeholder="Optional alternate phone"
                  value={form.alternate_number}
                  onChange={(e) => setForm({ ...form, alternate_number: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
                {errors.alternate_number && <span className="text-[11px] text-red-600">{errors.alternate_number}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Email ID</label>
                <input
                  type="email"
                  placeholder="student@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  onBlur={() => handleCheckDuplicate(form.contact_number, form.email)}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
                {errors.email && <span className="text-[11px] text-red-600">{errors.email}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Aadhaar Number</label>
                <input
                  type="text"
                  placeholder="12-digit Aadhaar (optional)"
                  value={form.aadhaar_number}
                  onChange={(e) => setForm({ ...form, aadhaar_number: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant font-mono bg-white dark:bg-dark-surface"
                />
                {errors.aadhaar_number && <span className="text-[11px] text-red-600">{errors.aadhaar_number}</span>}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Permanent Address <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={2}
                placeholder="Door No, Street, Area, City"
                value={form.permanent_address}
                onChange={(e) => setForm({ ...form, permanent_address: e.target.value })}
                className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
              />
              {errors.permanent_address && <span className="text-[11px] text-red-600">{errors.permanent_address}</span>}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Blood Group</label>
                <select
                  value={form.blood_group}
                  onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                >
                  <option value="">Select Blood Group</option>
                  {BLOOD_GROUPS.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">State</label>
                <select
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                >
                  <option value="">Select State</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Pincode</label>
                <input
                  type="number"
                  placeholder="6-digit pincode"
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
                {errors.pincode && <span className="text-[11px] text-red-600">{errors.pincode}</span>}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 – Professional & Educational Details */}
        {currentStep === 2 && (
          <div className="flex flex-col gap-5">
            <div className="border-b border-light-outline-variant pb-2">
              <h2 className="font-title text-sm font-bold">Step 2 — Professional &amp; Educational Details</h2>
              <p className="text-xs text-light-on-surface-variant">
                Select current professional status and fill in academic qualification history.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold mb-2">A. Professional / Personal Status (Multi-select)</label>
              <div className="flex flex-wrap gap-2">
                {PROFESSIONAL_STATUS_OPTIONS.map((opt) => {
                  const checked = (form.professional_status || []).includes(opt)
                  return (
                    <label
                      key={opt}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium cursor-pointer transition-colors ${
                        checked
                          ? 'bg-light-primary-tint border-light-primary text-light-primary font-bold'
                          : 'border-light-outline-variant bg-white dark:bg-dark-surface'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setForm((prev) => ({
                            ...prev,
                            professional_status: checked
                              ? prev.professional_status.filter((s) => s !== opt)
                              : [...prev.professional_status, opt],
                          }))
                        }}
                      />
                      <span>{opt}</span>
                    </label>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold">B. Educational Qualification</label>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      educations: [
                        ...prev.educations,
                        { qualification: 'Other', custom_qualification: '', institution_name: '', year_of_passing: '', percentage: '' },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-semibold cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">add</span>
                  <span>Add Qualification Row</span>
                </button>
              </div>

              <div className="overflow-x-auto border border-light-outline-variant rounded">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-[11px] font-bold">
                      <th className="py-2 px-2.5">Qualification</th>
                      <th className="py-2 px-2.5">Institution Name</th>
                      <th className="py-2 px-2.5 w-28">Year of Passing</th>
                      <th className="py-2 px-2.5 w-28">Percentage (%)</th>
                      <th className="py-2 px-2.5 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant/60">
                    {form.educations.map((row, idx) => (
                      <tr key={idx}>
                        <td className="p-2 align-top">
                          <select
                            value={row.qualification}
                            onChange={(e) => {
                              const next = [...form.educations]
                              next[idx] = { ...next[idx], qualification: e.target.value }
                              setForm({ ...form, educations: next })
                            }}
                            className="w-full px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                          >
                            {QUALIFICATION_OPTIONS.map((q) => (
                              <option key={q} value={q}>{q}</option>
                            ))}
                          </select>
                          {row.qualification === 'Other' && (
                            <input
                              type="text"
                              placeholder="Specify qualification..."
                              value={row.custom_qualification || ''}
                              onChange={(e) => {
                                const next = [...form.educations]
                                next[idx] = { ...next[idx], custom_qualification: e.target.value }
                                setForm({ ...form, educations: next })
                              }}
                              className="mt-1 w-full px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                            />
                          )}
                        </td>
                        <td className="p-2 align-top">
                          <input
                            type="text"
                            placeholder="School / College / University"
                            value={row.institution_name}
                            onChange={(e) => {
                              const next = [...form.educations]
                              next[idx] = { ...next[idx], institution_name: e.target.value }
                              setForm({ ...form, educations: next })
                            }}
                            className="w-full px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                          />
                        </td>
                        <td className="p-2 align-top">
                          <input
                            type="number"
                            placeholder="YYYY"
                            value={row.year_of_passing}
                            onChange={(e) => {
                              const next = [...form.educations]
                              next[idx] = { ...next[idx], year_of_passing: e.target.value }
                              setForm({ ...form, educations: next })
                            }}
                            className="w-full px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                          />
                        </td>
                        <td className="p-2 align-top">
                          <input
                            type="number"
                            step="0.01"
                            placeholder="%"
                            value={row.percentage}
                            onChange={(e) => {
                              const next = [...form.educations]
                              next[idx] = { ...next[idx], percentage: e.target.value }
                              setForm({ ...form, educations: next })
                            }}
                            className="w-full px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                          />
                        </td>
                        <td className="p-2 align-top text-center">
                          {form.educations.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setForm({
                                  ...form,
                                  educations: form.educations.filter((_, i) => i !== idx),
                                })
                              }
                              className="text-red-500 hover:text-red-700 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3 – Course Selection & Background */}
        {currentStep === 3 && (
          <div className="flex flex-col gap-4">
            <div className="border-b border-light-outline-variant pb-2">
              <h2 className="font-title text-sm font-bold">Step 3 — Course Selection &amp; Background</h2>
              <p className="text-xs text-light-on-surface-variant">
                Choose a Standard Course from Course Master or build a Custom Course by selecting modules and individual lessons.
              </p>
            </div>

            {/* Course Mode Toggle: Standard Course vs Custom Course */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleSwitchCourseMode('standard')}
                className={`p-3 rounded-lg border text-left transition-all flex items-start gap-2.5 ${
                  form.course_mode !== 'custom'
                    ? 'border-light-primary bg-light-primary-container/20 ring-1 ring-light-primary/40'
                    : 'border-light-outline-variant bg-white dark:bg-dark-surface hover:bg-light-surface-container-low/50'
                }`}
              >
                <span className="material-symbols-outlined text-[20px] text-light-primary mt-0.5">menu_book</span>
                <div>
                  <div className="text-xs font-bold text-light-on-surface">Option A: Standard Course</div>
                  <div className="text-[11px] text-light-on-surface-variant">
                    Select a pre-defined course program from Course Master.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchCourseMode('custom')}
                className={`p-3 rounded-lg border text-left transition-all flex items-start gap-2.5 ${
                  form.course_mode === 'custom'
                    ? 'border-light-primary bg-light-primary-container/20 ring-1 ring-light-primary/40'
                    : 'border-light-outline-variant bg-white dark:bg-dark-surface hover:bg-light-surface-container-low/50'
                }`}
              >
                <span className="material-symbols-outlined text-[20px] text-light-primary mt-0.5">view_quilt</span>
                <div>
                  <div className="text-xs font-bold text-light-on-surface">Option B: Custom Course (Modular)</div>
                  <div className="text-[11px] text-light-on-surface-variant">
                    Pick modules from Module Master &amp; customize individual days/lessons with live duration.
                  </div>
                </div>
              </button>
            </div>

            {form.course_mode !== 'custom' ? (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Course Name (Course Master) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Search courses..."
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  className="w-full px-3 py-1 text-xs rounded-t border border-b-0 border-light-outline-variant bg-light-surface-container-low/40"
                />
                <select
                  value={form.course_id}
                  onChange={(e) => handleSelectCourse(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-b border border-light-outline-variant bg-white dark:bg-dark-surface"
                >
                  <option value="">-- Select Course --</option>
                  {filteredCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} {c.code ? `(${c.code})` : ''} {Number(c.price) > 0 ? `• ₹${c.price}` : ''}
                    </option>
                  ))}
                </select>
                {errors.course_name && <span className="text-[11px] text-red-600">{errors.course_name}</span>}
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Custom Course Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Full Stack + UI/UX Custom Track"
                      value={form.course_name}
                      onChange={(e) => setForm({ ...form, course_name: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                    />
                    {errors.course_name && <span className="text-[11px] text-red-600">{errors.course_name}</span>}
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                        Calculated Course Duration
                      </div>
                      <div className="text-sm font-bold text-emerald-900">
                        {customCourseSummary.totalDays} Days{' '}
                        <span className="text-xs font-medium text-emerald-700">
                          ({customCourseSummary.moduleCount} Modules • {customCourseSummary.totalLessons} Lessons)
                        </span>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-emerald-600 text-[22px]">schedule</span>
                  </div>
                </div>

                {/* Module Master Picker */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="text-xs font-semibold">
                      Select Modules from Module Master <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Search modules by name, code, category..."
                      value={moduleSearch}
                      onChange={(e) => setModuleSearch(e.target.value)}
                      className="w-full sm:w-64 px-2.5 py-1 text-xs rounded border border-light-outline-variant bg-white dark:bg-dark-surface"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {filteredModules.length === 0 ? (
                      <div className="col-span-full text-xs text-light-on-surface-variant py-3 text-center">
                        No modules found in Module Master.
                      </div>
                    ) : (
                      filteredModules.map((mod) => {
                        const modKey = String(mod.id ?? mod.code)
                        const isSelected = (form.custom_modules || []).some(
                          (m) => String(m.id ?? m.code) === modKey
                        )
                        const lessonCount = Array.isArray(mod.curriculum_lessons)
                          ? mod.curriculum_lessons.reduce(
                              (sum, d) => sum + (Array.isArray(d.lessons) ? d.lessons.length : 0),
                              0
                            )
                          : 0
                        const modDays =
                          Number(mod.duration_days || mod.days) ||
                          (Array.isArray(mod.curriculum_lessons) ? mod.curriculum_lessons.length : 0)
                        return (
                          <button
                            key={modKey}
                            type="button"
                            onClick={() => handleToggleCustomModule(mod)}
                            className={`p-2 rounded border text-left transition-all flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'border-light-primary bg-light-primary-container/25'
                                : 'border-light-outline-variant hover:bg-light-surface-container-low/50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{mod.title}</div>
                              <div className="text-[10px] text-light-on-surface-variant">
                                {mod.code} • {modDays} Days
                                {lessonCount > 0 ? ` • ${lessonCount} Lessons` : ''}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold ${
                                isSelected
                                  ? 'bg-light-primary text-white'
                                  : 'bg-light-surface-container-high text-light-on-surface'
                              }`}
                            >
                              {isSelected ? 'Added' : '+ Add'}
                            </span>
                          </button>
                        )
                      })
                    )}
                  </div>
                  {errors.custom_modules && (
                    <span className="text-[11px] text-red-600">{errors.custom_modules}</span>
                  )}
                </div>

                {/* Collapsible Selected Modules & Lesson Customization */}
                {(form.custom_modules || []).length > 0 && (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-light-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-light-primary">tune</span>
                        Customize Modules &amp; Curriculum Items
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                          <span className="material-symbols-outlined text-[12px]">menu_book</span> Lesson
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 border border-violet-200">
                          <span className="material-symbols-outlined text-[12px]">science</span> Lab / Task
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                          <span className="material-symbols-outlined text-[12px]">quiz</span> Quiz
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                          <span className="material-symbols-outlined text-[12px]">fact_check</span> Test
                        </span>
                      </div>
                    </div>

                    {(form.custom_modules || []).map((mod) => {
                      const modKey = String(mod.id ?? mod.code)
                      const isExpanded = !!expandedModuleIds[modKey]
                      const daysArr = Array.isArray(mod.curriculum_lessons) ? mod.curriculum_lessons : []

                      // Count selected items by type for header badges
                      const typeCounts = { lesson: 0, lab: 0, quiz: 0, test: 0 }
                      daysArr.forEach((d) => {
                        ;(d.lessons || []).forEach((l) => {
                          if (l.selected !== false) {
                            const meta = getLessonVisualMeta(l)
                            typeCounts[meta.kind] = (typeCounts[meta.kind] || 0) + 1
                          }
                        })
                      })

                      return (
                        <div
                          key={modKey}
                          className={`rounded-xl border transition-all overflow-hidden ${
                            isExpanded
                              ? 'border-light-primary/50 shadow-sm bg-white dark:bg-dark-surface'
                              : 'border-light-outline-variant bg-white dark:bg-dark-surface hover:border-light-outline'
                          }`}
                        >
                          {/* Collapsible Header */}
                          <div
                            className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 transition-colors ${
                              isExpanded
                                ? 'bg-light-primary-container/15 border-b border-light-outline-variant/80'
                                : 'bg-light-surface-container-low/50 hover:bg-light-surface-container-low'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleModuleExpand(modKey)}
                              className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                            >
                              <span
                                className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-transform ${
                                  isExpanded
                                    ? 'bg-light-primary text-white border-light-primary rotate-0'
                                    : 'bg-white text-light-on-surface-variant border-light-outline-variant'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  {isExpanded ? 'expand_more' : 'chevron_right'}
                                </span>
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {mod.code && (
                                    <span className="px-1.5 py-0.5 rounded bg-light-primary/10 text-light-primary font-mono text-[10px] font-bold">
                                      {mod.code}
                                    </span>
                                  )}
                                  <span className="text-xs font-bold text-light-on-surface truncate">
                                    {mod.title}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                                    {mod.active_days ?? mod.duration_days ?? 0} / {mod.duration_days || 0} Days
                                  </span>
                                  {typeCounts.lesson > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-medium">
                                      {typeCounts.lesson} Lessons
                                    </span>
                                  )}
                                  {typeCounts.lab > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200 font-medium">
                                      {typeCounts.lab} Labs/Tasks
                                    </span>
                                  )}
                                  {typeCounts.quiz > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                                      {typeCounts.quiz} Quizzes
                                    </span>
                                  )}
                                  {typeCounts.test > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 font-medium">
                                      {typeCounts.test} Tests
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {daysArr.length > 0 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleAllModuleLessons(modKey, true)}
                                    className="px-2.5 py-1 text-[10px] font-semibold rounded-md border border-light-outline-variant bg-white hover:bg-light-surface-container-high transition-colors"
                                  >
                                    Select All
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleAllModuleLessons(modKey, false)}
                                    className="px-2.5 py-1 text-[10px] font-semibold rounded-md border border-light-outline-variant bg-white hover:bg-light-surface-container-high transition-colors"
                                  >
                                    Clear
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleToggleCustomModule(mod)}
                                className="inline-flex items-center gap-0.5 px-2.5 py-1 text-[10px] font-semibold rounded-md text-red-600 bg-white border border-red-200 hover:bg-red-50 transition-colors"
                              >
                                <span className="material-symbols-outlined text-[13px]">delete</span>
                                Remove
                              </button>
                            </div>
                          </div>

                          {/* Collapsible Body (Full-width, no internal scroll or nested day boxes) */}
                          {isExpanded && (
                            <div className="divide-y divide-light-outline-variant/60 bg-white dark:bg-dark-surface">
                              {daysArr.length === 0 ? (
                                <div className="text-xs text-light-on-surface-variant italic py-4 text-center">
                                  No day-wise lessons defined for this module ({mod.duration_days || 0} Days).
                                </div>
                              ) : (
                                daysArr.map((dayObj, dayIdx) => {
                                  const lessons = Array.isArray(dayObj.lessons) ? dayObj.lessons : []
                                  const selectedInDay = lessons.filter((l) => l.selected !== false).length
                                  const allDaySelected = lessons.length > 0 && selectedInDay === lessons.length
                                  return (
                                    <div key={dayIdx} className="px-4 py-3">
                                      <div className="flex items-center justify-between gap-2 mb-2.5">
                                        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer text-light-on-surface">
                                          <input
                                            type="checkbox"
                                            className="rounded"
                                            checked={allDaySelected}
                                            onChange={(e) =>
                                              handleToggleCustomDay(modKey, dayIdx, e.target.checked)
                                            }
                                          />
                                          <span className="px-2 py-0.5 rounded-md bg-light-primary/10 text-light-primary text-[10px] font-mono font-bold">
                                            Day {dayObj.day ?? dayIdx + 1}
                                          </span>
                                          <span>{dayObj.day_title || 'Daily Curriculum'}</span>
                                        </label>
                                        <span className="text-[10px] font-semibold text-light-on-surface-variant">
                                          {selectedInDay} / {lessons.length} selected
                                        </span>
                                      </div>

                                      <div className="flex flex-col gap-2 w-full">
                                        {lessons.map((lesson, lessonIdx) => {
                                          const isChecked = lesson.selected !== false
                                          const meta = getLessonVisualMeta(lesson)
                                          const lessonKey = `${modKey}-${dayIdx}-${lessonIdx}`
                                          const isLessonOpen = !!expandedLessonKeys[lessonKey]
                                          return (
                                            <div
                                              key={lessonIdx}
                                              className={`rounded-lg border transition-all ${
                                                isChecked
                                                  ? meta.cardCls
                                                  : 'border-light-outline-variant/60 bg-light-surface-container-low/40 opacity-55 hover:opacity-80'
                                              }`}
                                            >
                                              <div className="flex items-center gap-2 px-2.5 py-2">
                                                <input
                                                  type="checkbox"
                                                  className="shrink-0 cursor-pointer"
                                                  checked={isChecked}
                                                  onChange={() =>
                                                    handleToggleCustomLesson(modKey, dayIdx, lessonIdx)
                                                  }
                                                />
                                                <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotCls}`} />
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setExpandedLessonKeys((prev) => ({
                                                      ...prev,
                                                      [lessonKey]: !prev[lessonKey],
                                                    }))
                                                  }
                                                  className="flex items-center justify-between gap-1.5 flex-1 min-w-0 text-left"
                                                >
                                                  <span className="text-xs font-medium text-light-on-surface truncate">
                                                    {lesson.title || `Lesson ${lessonIdx + 1}`}
                                                  </span>
                                                  <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant shrink-0">
                                                    {isLessonOpen ? 'expand_less' : 'expand_more'}
                                                  </span>
                                                </button>
                                              </div>

                                              {isLessonOpen && (
                                                <div className="px-3 pb-2.5 pt-1.5 border-t border-light-outline-variant/40 text-[11px] flex flex-col gap-1.5">
                                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                                    <span
                                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide border ${meta.badgeCls}`}
                                                    >
                                                      <span
                                                        className={`material-symbols-outlined text-[11px] ${meta.iconCls}`}
                                                      >
                                                        {meta.icon}
                                                      </span>
                                                      {meta.label}
                                                    </span>
                                                    <div className="flex items-center gap-2 text-[10px] text-light-on-surface-variant">
                                                      {lesson.format && <span>{lesson.format}</span>}
                                                      {lesson.duration && (
                                                        <span className="font-semibold">{lesson.duration}</span>
                                                      )}
                                                    </div>
                                                  </div>
                                                  {lesson.description ? (
                                                    <p className="text-[11px] text-light-on-surface-variant leading-relaxed">
                                                      {lesson.description}
                                                    </p>
                                                  ) : (
                                                    <p className="text-[10px] italic text-light-on-surface-variant">
                                                      No additional description provided.
                                                    </p>
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          )
                                        })}
                                      </div>
                                    </div>
                                  )
                                })
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

              <div>
                <label className="block text-xs font-semibold mb-1">Expected Start Date</label>
                <input
                  type="date"
                  value={form.expected_start_date}
                  onChange={(e) => setForm({ ...form, expected_start_date: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Preferred Batch Time</label>
                <div className="flex flex-wrap gap-3 pt-1">
                  {BATCH_TIME_PREFERENCES.map((t) => (
                    <label key={t} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="radio"
                        name="preferred_batch_time"
                        checked={form.preferred_batch_time === t}
                        onChange={() => setForm({ ...form, preferred_batch_time: t })}
                      />
                      <span>{t}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Mode of Learning</label>
                <div className="flex flex-wrap gap-3 pt-1">
                  {LEARNING_MODES.map((m) => (
                    <label key={m} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="radio"
                        name="learning_mode"
                        checked={form.learning_mode === m}
                        onChange={() => setForm({ ...form, learning_mode: m })}
                      />
                      <span>{m}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Prior Knowledge</label>
                <select
                  value={form.prior_knowledge}
                  onChange={(e) => setForm({ ...form, prior_knowledge: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                >
                  {PRIOR_KNOWLEDGE_OPTIONS.map((pk) => (
                    <option key={pk} value={pk}>{pk}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Purpose for Doing this Course</label>
                <select
                  value={form.course_purpose}
                  onChange={(e) => setForm({ ...form, course_purpose: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                >
                  {COURSE_PURPOSE_OPTIONS.map((cp) => (
                    <option key={cp} value={cp}>{cp}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Passion</label>
                <textarea
                  rows={2}
                  placeholder="Student's areas of passion & interest..."
                  value={form.passion}
                  onChange={(e) => setForm({ ...form, passion: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Desire</label>
                <textarea
                  rows={2}
                  placeholder="What the student desires to achieve from this course..."
                  value={form.desire}
                  onChange={(e) => setForm({ ...form, desire: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 4 – Previous Certifications & Reference Details */}
        {currentStep === 4 && (
          <div className="flex flex-col gap-5">
            <div className="border-b border-light-outline-variant pb-2">
              <h2 className="font-title text-sm font-bold">Step 4 — Previous Certifications &amp; Reference Details</h2>
              <p className="text-xs text-light-on-surface-variant">
                Prior certifications and marketing/counsellor attribution details.
              </p>
            </div>

            {/* A. Previous Certifications */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold">A. Already Done Any Certification Course?</label>
                <div className="flex items-center gap-4">
                  {['Yes', 'No'].map((opt) => (
                    <label key={opt} className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                      <input
                        type="radio"
                        name="has_previous_cert"
                        checked={form.has_previous_cert === opt}
                        onChange={() => setForm({ ...form, has_previous_cert: opt })}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              </div>

              {form.has_previous_cert === 'Yes' && (
                <div className="border border-light-outline-variant rounded p-3 bg-light-surface-container-low/30 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Certification Entries</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          certifications: [
                            ...prev.certifications,
                            { course_name: '', institute_name: '', duration: '', fees: '', course_mode: 'Offline' },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-semibold cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">add</span>
                      <span>Add Certification</span>
                    </button>
                  </div>

                  {form.certifications.map((cert, idx) => (
                    <div key={idx} className="grid grid-cols-1 md:grid-cols-5 gap-2.5 p-2.5 rounded border border-light-outline-variant bg-white relative">
                      <input
                        type="text"
                        placeholder="Course Name"
                        value={cert.course_name}
                        onChange={(e) => {
                          const next = [...form.certifications]
                          next[idx] = { ...next[idx], course_name: e.target.value }
                          setForm({ ...form, certifications: next })
                        }}
                        className="px-2 py-1 text-xs rounded border border-light-outline-variant"
                      />
                      <input
                        type="text"
                        placeholder="Institute Name"
                        value={cert.institute_name}
                        onChange={(e) => {
                          const next = [...form.certifications]
                          next[idx] = { ...next[idx], institute_name: e.target.value }
                          setForm({ ...form, certifications: next })
                        }}
                        className="px-2 py-1 text-xs rounded border border-light-outline-variant"
                      />
                      <input
                        type="text"
                        placeholder="Duration (e.g. 3 Months)"
                        value={cert.duration}
                        onChange={(e) => {
                          const next = [...form.certifications]
                          next[idx] = { ...next[idx], duration: e.target.value }
                          setForm({ ...form, certifications: next })
                        }}
                        className="px-2 py-1 text-xs rounded border border-light-outline-variant"
                      />
                      <input
                        type="number"
                        placeholder="Fees (₹)"
                        value={cert.fees}
                        onChange={(e) => {
                          const next = [...form.certifications]
                          next[idx] = { ...next[idx], fees: e.target.value }
                          setForm({ ...form, certifications: next })
                        }}
                        className="px-2 py-1 text-xs rounded border border-light-outline-variant"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <select
                          value={cert.course_mode}
                          onChange={(e) => {
                            const next = [...form.certifications]
                            next[idx] = { ...next[idx], course_mode: e.target.value }
                            setForm({ ...form, certifications: next })
                          }}
                          className="px-2 py-1 text-xs rounded border border-light-outline-variant w-full"
                        >
                          {LEARNING_MODES.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                        {form.certifications.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                certifications: form.certifications.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-red-500 hover:text-red-700 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* B. How Did You Hear About Us? */}
            <div className="flex flex-col gap-3">
              <label className="text-xs font-bold">B. How Did You Hear About Us?</label>
              <div className="flex flex-wrap gap-2">
                {HEAR_ABOUT_OPTIONS.map((opt) => (
                  <label
                    key={opt}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs cursor-pointer ${
                      form.hear_about_us === opt
                        ? 'bg-light-primary-tint border-light-primary text-light-primary font-bold'
                        : 'border-light-outline-variant bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="hear_about_us"
                      checked={form.hear_about_us === opt}
                      onChange={() => setForm({ ...form, hear_about_us: opt })}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>

              {form.hear_about_us === 'Other Reference' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Other Reference Description</label>
                  <input
                    type="text"
                    placeholder="Describe the reference source..."
                    value={form.other_reference_desc}
                    onChange={(e) => setForm({ ...form, other_reference_desc: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                  />
                </div>
              )}

              {form.hear_about_us === 'Student Reference' && (
                <div className="p-3 rounded border border-light-outline-variant bg-light-surface-container-low/40">
                  <label className="block text-xs font-semibold mb-1">Search Existing Student</label>
                  <input
                    type="text"
                    placeholder="Type student name, ID or phone..."
                    value={studentRefSearch}
                    onChange={(e) => setStudentRefSearch(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white mb-2"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {filteredStudentRefs.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setForm({ ...form, referred_by: `${s.full_name} (${s.student_id})` })}
                        className="px-2 py-1 rounded border border-light-outline-variant bg-white text-[11px] hover:border-light-primary cursor-pointer"
                      >
                        {s.full_name} ({s.student_id})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Referred By</label>
                  <input
                    type="text"
                    placeholder="Name or Student ID"
                    value={form.referred_by}
                    onChange={(e) => setForm({ ...form, referred_by: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Walk-in Done By (Employee)</label>
                  <select
                    value={form.walkin_done_by}
                    onChange={(e) => setForm({ ...form, walkin_done_by: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                  >
                    <option value="">Select Employee</option>
                    {employees.map((emp) => (
                      <option key={emp} value={emp}>{emp}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Admission Taken By (Employee)</label>
                  <select
                    value={form.admission_taken_by}
                    onChange={(e) => setForm({ ...form, admission_taken_by: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                  >
                    <option value="">Select Employee</option>
                    {employees.map((emp) => (
                      <option key={emp} value={emp}>{emp}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Demo Class Done By (Employee)</label>
                  <select
                    value={form.demo_class_done_by}
                    onChange={(e) => setForm({ ...form, demo_class_done_by: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                  >
                    <option value="">Select Employee</option>
                    {employees.map((emp) => (
                      <option key={emp} value={emp}>{emp}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 5 – Course Schedule Details */}
        {currentStep === 5 && (
          <div className="flex flex-col gap-4">
            <div className="border-b border-light-outline-variant pb-2">
              <h2 className="font-title text-sm font-bold">Step 5 — Course Schedule Details</h2>
              <p className="text-xs text-light-on-surface-variant">
                Select an existing batch to prefill schedule timings, or customize dates as authorised staff.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Batch (Existing Batch Master)</label>
                <select
                  value={form.batch_id}
                  onChange={(e) => handleSelectBatch(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                >
                  <option value="">-- Select Batch --</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code || b.batch_code} — {b.course || b.track} ({b.timing || 'Flexible'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Batch Timing</label>
                <input
                  type="text"
                  placeholder="e.g. 09:30 AM - 12:30 PM"
                  value={form.batch_timing}
                  onChange={(e) => setForm({ ...form, batch_timing: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Course Start Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={form.course_start_date}
                  onChange={(e) => handleScheduleDateChange('course_start_date', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
                {errors.course_start_date && <span className="text-[11px] text-red-600">{errors.course_start_date}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Course End Date</label>
                <input
                  type="date"
                  value={form.course_end_date}
                  onChange={(e) => handleScheduleDateChange('course_end_date', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
                {errors.course_end_date && <span className="text-[11px] text-red-600">{errors.course_end_date}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Course Duration (Auto-calculated / Editable)</label>
                <input
                  type="text"
                  placeholder="e.g. 30 Days"
                  value={form.course_duration}
                  onChange={(e) => setForm({ ...form, course_duration: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Daily Duration</label>
                <input
                  type="text"
                  placeholder="e.g. 2 Hours / Day"
                  value={form.daily_duration}
                  onChange={(e) => setForm({ ...form, daily_duration: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 6 – Fee & Payment Details */}
        {currentStep === 6 && (
          <div className="flex flex-col gap-5">
            <div className="border-b border-light-outline-variant pb-2">
              <h2 className="font-title text-sm font-bold">Step 6 — Fee &amp; Payment Details</h2>
              <p className="text-xs text-light-on-surface-variant">
                Configure course fee, discount, partial/full payment records, and due date. Integrated with Fee &amp; Receipt Ledger.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Course Fee (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={form.course_fee}
                  onChange={(e) => setForm({ ...form, course_fee: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant font-mono bg-white"
                />
                {errors.course_fee && <span className="text-[11px] text-red-600">{errors.course_fee}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Discount</label>
                <div className="flex gap-1.5">
                  <select
                    value={form.discount_type}
                    onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
                    className="px-2 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                  >
                    <option value="amount">₹</option>
                    <option value="percent">%</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    value={form.discount_value}
                    onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant font-mono bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Final Course Fee (Auto-calculated)</label>
                <div className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-light-surface-container-low font-mono font-bold">
                  ₹{Number(form.final_course_fee || 0).toLocaleString('en-IN')}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Paid Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={form.paid_amount}
                  onChange={(e) => setForm({ ...form, paid_amount: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant font-mono bg-white"
                />
                {errors.paid_amount && <span className="text-[11px] text-red-600">{errors.paid_amount}</span>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Due Amount (Auto-calculated)</label>
                <div className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-amber-50 text-amber-900 font-mono font-bold">
                  ₹{Number(form.due_amount || 0).toLocaleString('en-IN')}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Due Date</label>
                <input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                />
              </div>
            </div>

            {Number(form.paid_amount) > Number(form.final_course_fee) && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.authorised_adjustment}
                  onChange={(e) => setForm({ ...form, authorised_adjustment: e.target.checked })}
                />
                <span>Authorised Fee Adjustment (allow payment exceeding payable fee)</span>
              </label>
            )}

            {/* Payment Records */}
            <div className="border border-light-outline-variant rounded p-3 bg-light-surface-container-low/30 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">B. Payment Records (Partial / Multiple Modes)</span>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      payment_records: [
                        ...prev.payment_records,
                        { amount: '', method: 'Cash', date: todayISO(), reference: '', notes: '' },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-semibold cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">add</span>
                  <span>Add Payment Entry</span>
                </button>
              </div>

              {form.payment_records.map((pr, idx) => (
                <div key={idx} className="grid grid-cols-1 md:grid-cols-5 gap-2 p-2 rounded border border-light-outline-variant bg-white">
                  <input
                    type="number"
                    min="0"
                    placeholder="Amount (₹)"
                    value={pr.amount}
                    onChange={(e) => {
                      const next = [...form.payment_records]
                      next[idx] = { ...next[idx], amount: e.target.value }
                      setForm({ ...form, payment_records: next })
                    }}
                    className="px-2 py-1 text-xs rounded border border-light-outline-variant font-mono"
                  />
                  <select
                    value={pr.method}
                    onChange={(e) => {
                      const next = [...form.payment_records]
                      next[idx] = { ...next[idx], method: e.target.value }
                      setForm({ ...form, payment_records: next })
                    }}
                    className="px-2 py-1 text-xs rounded border border-light-outline-variant"
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={pr.date}
                    onChange={(e) => {
                      const next = [...form.payment_records]
                      next[idx] = { ...next[idx], date: e.target.value }
                      setForm({ ...form, payment_records: next })
                    }}
                    className="px-2 py-1 text-xs rounded border border-light-outline-variant"
                  />
                  <input
                    type="text"
                    placeholder="Txn Ref / Cheque No"
                    value={pr.reference}
                    onChange={(e) => {
                      const next = [...form.payment_records]
                      next[idx] = { ...next[idx], reference: e.target.value }
                      setForm({ ...form, payment_records: next })
                    }}
                    className="px-2 py-1 text-xs rounded border border-light-outline-variant"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      placeholder="Remarks"
                      value={pr.notes}
                      onChange={(e) => {
                        const next = [...form.payment_records]
                        next[idx] = { ...next[idx], notes: e.target.value }
                        setForm({ ...form, payment_records: next })
                      }}
                      className="px-2 py-1 text-xs rounded border border-light-outline-variant w-full"
                    />
                    {form.payment_records.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            payment_records: form.payment_records.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-red-500 hover:text-red-700 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Multi-Date Fee Scheduler for Remaining Due */}
            {Number(form.due_amount) > 0 && (() => {
              const dueBal = Number(form.due_amount) || 0
              const sched = Array.isArray(form.fee_schedule) ? form.fee_schedule : []
              const schedTotal = sched.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
              const diff = dueBal - schedTotal
              const addDays = (days) => {
                const d = new Date()
                d.setDate(d.getDate() + days)
                return d.toISOString().slice(0, 10)
              }
              const applySplits = (count) => {
                const each = Math.floor(dueBal / count)
                const rem = dueBal - each * count
                const next = Array.from({ length: count }, (_, idx) => ({
                  label: count === 1 ? 'Balance Due' : `Installment ${idx + 1}`,
                  due_date: addDays(30 * (idx + 1)),
                  amount: idx === count - 1 ? each + rem : each,
                  status: 'Pending',
                }))
                setForm((prev) => ({
                  ...prev,
                  fee_schedule: next,
                  due_date: next[0]?.due_date || prev.due_date,
                }))
              }

              return (
                <div className="border border-light-outline-variant rounded-lg p-3.5 bg-light-surface-container-low/30 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[18px] text-light-primary">event_repeat</span>
                      <div>
                        <h3 className="text-xs font-bold text-light-on-surface">
                          Multi-Date Installment Fee Scheduler
                        </h3>
                        <p className="text-[10px] text-light-on-surface-variant">
                          Split remaining balance (₹{dueBal.toLocaleString('en-IN')}) across scheduled due dates in DB
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      {[1, 2, 3, 4].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => applySplits(cnt)}
                          className="px-2 py-1 rounded border border-light-outline-variant bg-white font-semibold hover:bg-light-surface-container-high cursor-pointer"
                        >
                          {cnt === 1 ? 'Single Due' : `${cnt} Splits`}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const next = [
                            ...sched,
                            {
                              label: `Installment ${sched.length + 1}`,
                              due_date: addDays(30 * (sched.length + 1)),
                              amount: Math.max(0, diff),
                              status: 'Pending',
                            },
                          ]
                          setForm((prev) => ({ ...prev, fee_schedule: next }))
                        }}
                        className="px-2.5 py-1 rounded bg-light-primary text-white font-bold hover:bg-light-primary-container cursor-pointer"
                      >
                        + Add Due Date
                      </button>
                    </div>
                  </div>

                  {sched.length > 0 && (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span>
                          Total Balance: <strong>₹{dueBal.toLocaleString('en-IN')}</strong> • Total Scheduled:{' '}
                          <strong className="font-mono">₹{schedTotal.toLocaleString('en-IN')}</strong>
                        </span>
                        {diff === 0 ? (
                          <span className="text-emerald-700 font-bold flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">check_circle</span>
                            100% Scheduled &amp; Reconciled
                          </span>
                        ) : (
                          <span className="text-amber-700 font-bold">
                            Unallocated: ₹{diff.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-2">
                        {sched.map((item, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded border border-light-outline-variant">
                            <span className="col-span-1 text-center font-mono text-[11px] text-light-on-surface-variant">
                              {idx + 1}
                            </span>
                            <input
                              type="text"
                              value={item.label || ''}
                              onChange={(e) => {
                                const next = sched.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r))
                                setForm({ ...form, fee_schedule: next })
                              }}
                              placeholder="Installment label"
                              className="col-span-4 px-2 py-1 text-xs rounded border border-light-outline-variant"
                            />
                            <input
                              type="date"
                              value={item.due_date || ''}
                              onChange={(e) => {
                                const next = sched.map((r, i) => (i === idx ? { ...r, due_date: e.target.value } : r))
                                setForm({ ...form, fee_schedule: next, due_date: next[0]?.due_date || form.due_date })
                              }}
                              className="col-span-3 px-2 py-1 text-xs rounded border border-light-outline-variant"
                            />
                            <input
                              type="number"
                              min="0"
                              value={item.amount ?? 0}
                              onChange={(e) => {
                                const next = sched.map((r, i) =>
                                  i === idx ? { ...r, amount: Number(e.target.value) || 0 } : r
                                )
                                setForm({ ...form, fee_schedule: next })
                              }}
                              className="col-span-3 px-2 py-1 text-xs font-mono font-bold rounded border border-light-outline-variant"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setForm({ ...form, fee_schedule: sched.filter((_, i) => i !== idx) })
                              }
                              className="col-span-1 text-rose-600 hover:text-rose-800 flex justify-center cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">delete</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )
            })()}
          </div>
        )}

        {/* STEP 7 – Emergency Contact, Documents & Declaration */}
        {currentStep === 7 && (
          <div className="flex flex-col gap-5">
            <div className="border-b border-light-outline-variant pb-2">
              <h2 className="font-title text-sm font-bold">Step 7 — Emergency Contact, Documents &amp; Declaration</h2>
              <p className="text-xs text-light-on-surface-variant">
                Add emergency contact, upload verification documents, accept all 23 Terms &amp; Conditions, and capture signatures.
              </p>
            </div>

            {/* A. Emergency Contact */}
            <div>
              <h3 className="text-xs font-bold mb-2">A. Emergency Contact</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.emergency_name}
                    onChange={(e) => setForm({ ...form, emergency_name: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                  />
                  {errors.emergency_name && <span className="text-[11px] text-red-600">{errors.emergency_name}</span>}
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Relationship</label>
                  <select
                    value={form.emergency_relationship}
                    onChange={(e) => setForm({ ...form, emergency_relationship: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                  >
                    {RELATIONSHIP_OPTIONS.map((rel) => (
                      <option key={rel} value={rel}>{rel}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Contact Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={form.emergency_contact}
                    onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs rounded border border-light-outline-variant bg-white"
                  />
                  {errors.emergency_contact && <span className="text-[11px] text-red-600">{errors.emergency_contact}</span>}
                </div>
              </div>
            </div>

            {/* B. Document Attachments */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold">B. Document Attachments Checklist</h3>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      documents: [
                        ...prev.documents,
                        { document_type: 'Additional Document', file_name: '', file_data: '', upload_date: '', verification_status: 'Pending', remarks: '' },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-semibold cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]">add</span>
                  <span>Add Document</span>
                </button>
              </div>

              <div className="overflow-x-auto border border-light-outline-variant rounded">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-light-surface-container-low border-b border-light-outline-variant text-[11px] font-bold">
                      <th className="py-2 px-2.5">Document Type</th>
                      <th className="py-2 px-2.5">File Upload</th>
                      <th className="py-2 px-2.5">Upload Date</th>
                      <th className="py-2 px-2.5">Verification</th>
                      <th className="py-2 px-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant/60">
                    {form.documents.map((doc, idx) => (
                      <tr key={idx}>
                        <td className="p-2">
                          <input
                            type="text"
                            value={doc.document_type}
                            onChange={(e) => {
                              const next = [...form.documents]
                              next[idx] = { ...next[idx], document_type: e.target.value }
                              setForm({ ...form, documents: next })
                            }}
                            className="w-full px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="file"
                            onChange={(e) => {
                              const file = e.target.files?.[0]
                              if (!file) return
                              const reader = new FileReader()
                              reader.onload = (ev) => {
                                const next = [...form.documents]
                                next[idx] = {
                                  ...next[idx],
                                  file_name: file.name,
                                  file_data: String(ev.target?.result || ''),
                                  upload_date: todayISO(),
                                }
                                setForm({ ...form, documents: next })
                              }
                              reader.readAsDataURL(file)
                            }}
                            className="text-[11px] max-w-[180px]"
                          />
                          {doc.file_name && (
                            <div className="text-[10px] text-emerald-700 font-semibold mt-0.5 truncate max-w-[180px]">
                              {doc.file_name}
                            </div>
                          )}
                        </td>
                        <td className="p-2 font-mono text-[11px]">{doc.upload_date || '—'}</td>
                        <td className="p-2">
                          <select
                            value={doc.verification_status}
                            onChange={(e) => {
                              const next = [...form.documents]
                              next[idx] = { ...next[idx], verification_status: e.target.value }
                              setForm({ ...form, documents: next })
                            }}
                            className="px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Verified">Verified</option>
                            <option value="Rejected">Rejected</option>
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            placeholder="Remarks"
                            value={doc.remarks}
                            onChange={(e) => {
                              const next = [...form.documents]
                              next[idx] = { ...next[idx], remarks: e.target.value }
                              setForm({ ...form, documents: next })
                            }}
                            className="w-full px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* STEP 8 – Pre-Submission Admission Summary */}
        {currentStep === 8 && (
          <div className="flex flex-col gap-4">
            <div className="border-b border-light-outline-variant pb-2">
              <h2 className="font-title text-sm font-bold">Admission Summary &amp; Final Verification</h2>
              <p className="text-xs text-light-on-surface-variant">
                Review all sections below. Click <strong>Edit</strong> on any section to modify before final submission.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {/* 1. Student Info */}
              <div className="border border-light-outline-variant rounded p-3 flex flex-col gap-1">
                <div className="flex items-center justify-between border-b pb-1 mb-1">
                  <strong className="text-light-primary">1. Student Information</strong>
                  <button type="button" onClick={() => setCurrentStep(1)} className="text-light-primary hover:underline text-[11px] font-bold cursor-pointer">Edit</button>
                </div>
                <span><strong>Name:</strong> {form.full_name} ({form.gender})</span>
                <span><strong>Contact:</strong> {form.contact_number} • {form.email || 'No email'}</span>
                <span><strong>Guardian:</strong> {form.guardian_name}</span>
                <span><strong>Address:</strong> {form.permanent_address}</span>
              </div>

              {/* 2. Education */}
              <div className="border border-light-outline-variant rounded p-3 flex flex-col gap-1">
                <div className="flex items-center justify-between border-b pb-1 mb-1">
                  <strong className="text-light-primary">2. Professional &amp; Education</strong>
                  <button type="button" onClick={() => setCurrentStep(2)} className="text-light-primary hover:underline text-[11px] font-bold cursor-pointer">Edit</button>
                </div>
                <span><strong>Status:</strong> {(form.professional_status || []).join(', ') || '—'}</span>
                <span>
                  <strong>Qualifications:</strong>{' '}
                  {form.educations.filter((e) => e.institution_name).map((e) => e.qualification).join(', ') || 'None entered'}
                </span>
              </div>

              {/* 3. Selected Course */}
              <div className="border border-light-outline-variant rounded p-3 flex flex-col gap-1">
                <div className="flex items-center justify-between border-b pb-1 mb-1">
                  <strong className="text-light-primary">3. Selected Course &amp; Background</strong>
                  <button type="button" onClick={() => setCurrentStep(3)} className="text-light-primary hover:underline text-[11px] font-bold cursor-pointer">Edit</button>
                </div>
                <span><strong>Course:</strong> {form.course_name}</span>
                <span><strong>Mode / Time:</strong> {form.learning_mode} • {form.preferred_batch_time}</span>
                <span><strong>Prior Knowledge:</strong> {form.prior_knowledge}</span>
              </div>

              {/* 4. Schedule & Batch */}
              <div className="border border-light-outline-variant rounded p-3 flex flex-col gap-1">
                <div className="flex items-center justify-between border-b pb-1 mb-1">
                  <strong className="text-light-primary">4. Batch &amp; Schedule</strong>
                  <button type="button" onClick={() => setCurrentStep(5)} className="text-light-primary hover:underline text-[11px] font-bold cursor-pointer">Edit</button>
                </div>
                <span><strong>Batch:</strong> {form.batch_code || 'Unassigned'} ({form.batch_timing || '—'})</span>
                <span><strong>Dates:</strong> {form.course_start_date} to {form.course_end_date || '—'}</span>
                <span><strong>Duration:</strong> {form.course_duration || '—'}</span>
              </div>

              {/* 5. Fee & Payments */}
              <div className="border border-light-outline-variant rounded p-3 flex flex-col gap-1">
                <div className="flex items-center justify-between border-b pb-1 mb-1">
                  <strong className="text-light-primary">5. Fee &amp; Payment Details</strong>
                  <button type="button" onClick={() => setCurrentStep(6)} className="text-light-primary hover:underline text-[11px] font-bold cursor-pointer">Edit</button>
                </div>
                <span><strong>Final Course Fee:</strong> ₹{Number(form.final_course_fee || 0).toLocaleString('en-IN')}</span>
                <span><strong>Paid Amount:</strong> ₹{Number(form.paid_amount || 0).toLocaleString('en-IN')}</span>
                <span><strong>Due Amount:</strong> ₹{Number(form.due_amount || 0).toLocaleString('en-IN')} (Due: {form.due_date || '—'})</span>
              </div>

              {/* 6. Emergency, Documents & Terms */}
              <div className="border border-light-outline-variant rounded p-3 flex flex-col gap-1">
                <div className="flex items-center justify-between border-b pb-1 mb-1">
                  <strong className="text-light-primary">6. Emergency &amp; Documents</strong>
                  <button type="button" onClick={() => setCurrentStep(7)} className="text-light-primary hover:underline text-[11px] font-bold cursor-pointer">Edit</button>
                </div>
                <span><strong>Emergency:</strong> {form.emergency_name} ({form.emergency_contact})</span>
                <span><strong>Documents Uploaded:</strong> {form.documents.filter((d) => d.file_name).length} / {form.documents.length}</span>
              </div>
            </div>
          </div>
        )}

        {/* Footer Navigation Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-light-outline-variant pt-4 mt-6">
          <button
            type="button"
            onClick={handleBack}
            disabled={currentStep === 1}
            className="inline-flex items-center gap-1 px-4 py-2 rounded border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container-low disabled:opacity-40 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">arrow_back</span>
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[15px]">save</span>
              <span>Save as Draft</span>
            </button>

            {currentStep < 8 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container text-xs font-semibold shadow-xs cursor-pointer"
              >
                <span>{currentStep === 7 ? 'Review Summary' : 'Continue'}</span>
                <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleFinalSubmit}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[16px]">check_circle</span>
                <span>{saving ? 'Submitting...' : 'Save & Submit Admission'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {showQuickAddModal && (
        <QuickAddStudentModal
          onClose={() => setShowQuickAddModal(false)}
          onCreated={(newStu) => {
            setExistingStudents((prev) => [newStu, ...prev])
            setShowQuickAddModal(false)
            setDuplicateMatches([])
            setDuplicateConfirmed(true)
            setForm((prev) => ({
              ...prev,
              existing_student_id: newStu.id,
              student_code: newStu.student_id || '',
              full_name: newStu.full_name || prev.full_name,
              contact_number: newStu.phone || prev.contact_number,
              email: newStu.email || prev.email,
              dob: newStu.dob || prev.dob,
              gender: newStu.gender && newStu.gender !== 'Not Specified' ? newStu.gender : prev.gender,
              guardian_name: newStu.guardian_name || prev.guardian_name,
              permanent_address: newStu.address || prev.permanent_address,
            }))
            showToast(`Quick-added and selected ${newStu.full_name} (${newStu.student_id})!`)
          }}
        />
      )}
    </div>
  )
}
