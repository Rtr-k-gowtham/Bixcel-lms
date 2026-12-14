import React, { useEffect, useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { apiService } from '../../services/api'

const todayISO = () => new Date().toISOString().slice(0, 10)
const currentMonthYYYYMM = () => new Date().toISOString().slice(0, 7)

const nowHHMM = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const formatDuration = (mins) => {
  const m = Number(mins) || 0
  if (m <= 0) return '--'
  const h = Math.floor(m / 60)
  const rem = m % 60
  return h > 0 ? `${h}h ${String(rem).padStart(2, '0')}m` : `${rem}m`
}

const calcMinutesBetween = (inTime, outTime) => {
  if (!inTime || !outTime) return 0
  const [ih, im] = inTime.split(':').map(Number)
  const [oh, om] = outTime.split(':').map(Number)
  if ([ih, im, oh, om].some((n) => Number.isNaN(n))) return 0
  const diff = oh * 60 + om - (ih * 60 + im)
  return diff > 0 ? diff : 0
}

const STATUS_OPTIONS = [
  { value: 'Present', label: 'Present', pillCls: 'bg-emerald-600 text-white border-emerald-600', badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'Late', label: 'Late', pillCls: 'bg-amber-500 text-white border-amber-500', badgeCls: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'Absent', label: 'Absent', pillCls: 'bg-rose-600 text-white border-rose-600', badgeCls: 'bg-rose-50 text-rose-700 border-rose-200' },
  { value: 'No Class Today', label: 'No Class Today', pillCls: 'bg-slate-600 text-white border-slate-600', badgeCls: 'bg-slate-100 text-slate-700 border-slate-300' },
]

const getStatusBadgeCls = (status) => {
  const found = STATUS_OPTIONS.find((s) => s.value.toLowerCase() === String(status || '').toLowerCase())
  return found ? found.badgeCls : 'bg-slate-100 text-slate-700 border-slate-200'
}

export default function AttendanceLedger({ currentUser }) {
  const [activeTab, setActiveTab] = useState('mark') // 'mark' | 'ledger'
  const [batches, setBatches] = useState([])
  const [toast, setToast] = useState('')
  const [errorBanner, setErrorBanner] = useState('')

  // Tab 1: Mark Daily Attendance state
  const [markDate, setMarkDate] = useState(todayISO())
  const [markBatch, setMarkBatch] = useState('all')
  const [sessionTitle, setSessionTitle] = useState('Morning Session')
  const [sessionType, setSessionType] = useState('Lecture')
  const [defaultInTime, setDefaultInTime] = useState('09:30')
  const [defaultOutTime, setDefaultOutTime] = useState('13:30')
  const [rosterSearch, setRosterSearch] = useState('')
  const [roster, setRoster] = useState([])
  const [loadingRoster, setLoadingRoster] = useState(false)
  const [savingRoster, setSavingRoster] = useState(false)

  // Tab 2: Attendance Ledger state
  const [ledgerRows, setLedgerRows] = useState([])
  const [ledgerSummary, setLedgerSummary] = useState({
    total: 0,
    present: 0,
    late: 0,
    absent: 0,
    no_class: 0,
    attendance_rate: 0,
  })
  const [loadingLedger, setLoadingLedger] = useState(false)
  const [ledgerFromDate, setLedgerFromDate] = useState('')
  const [ledgerToDate, setLedgerToDate] = useState('')
  const [ledgerBatch, setLedgerBatch] = useState('all')
  const [ledgerStatus, setLedgerStatus] = useState('all')
  const [ledgerSearch, setLedgerSearch] = useState('')

  // Tab 3: Student-wise Calendar state
  const [calStudentId, setCalStudentId] = useState('')
  const [calMonth, setCalMonth] = useState(currentMonthYYYYMM())
  const [calRecords, setCalRecords] = useState([])
  const [loadingCal, setLoadingCal] = useState(false)

  // Inline Edit Modal state for Ledger
  const [editingRow, setEditingRow] = useState(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }

  useEffect(() => {
    apiService
      .getBatches()
      .then((res) => {
        if (Array.isArray(res?.data)) setBatches(res.data)
      })
      .catch(() => {})
  }, [])

  const fetchRoster = async () => {
    setLoadingRoster(true)
    setErrorBanner('')
    try {
      const res = await apiService.getAttendanceRoster({
        date: markDate,
        batch_code: markBatch !== 'all' ? markBatch : '',
      })
      const rows = Array.isArray(res?.data) ? res.data : []
      setRoster(rows)
      if (!calStudentId && rows.length > 0) {
        setCalStudentId(String(rows[0].student_id))
      }
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load student roster.')
    } finally {
      setLoadingRoster(false)
    }
  }

  const fetchLedger = async () => {
    setLoadingLedger(true)
    setErrorBanner('')
    try {
      const res = await apiService.getAttendance({
        from_date: ledgerFromDate,
        to_date: ledgerToDate,
        batch_code: ledgerBatch !== 'all' ? ledgerBatch : '',
        status: ledgerStatus !== 'all' ? ledgerStatus : '',
        search: ledgerSearch,
      })
      setLedgerRows(Array.isArray(res?.data) ? res.data : [])
      if (res?.summary) setLedgerSummary(res.summary)
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to load attendance ledger.')
    } finally {
      setLoadingLedger(false)
    }
  }

  const fetchStudentCalendar = async () => {
    if (!calStudentId || !calMonth) {
      setCalRecords([])
      return
    }
    setLoadingCal(true)
    try {
      const [yr, mo] = calMonth.split('-').map(Number)
      const lastDay = new Date(yr, mo, 0).getDate()
      const fromDate = `${calMonth}-01`
      const toDate = `${calMonth}-${String(lastDay).padStart(2, '0')}`
      const res = await apiService.getAttendance({
        student_id: calStudentId,
        from_date: fromDate,
        to_date: toDate,
      })
      setCalRecords(Array.isArray(res?.data) ? res.data : [])
    } catch {
      setCalRecords([])
    } finally {
      setLoadingCal(false)
    }
  }

  useEffect(() => {
    fetchRoster()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markDate, markBatch])

  useEffect(() => {
    fetchLedger()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ledgerFromDate, ledgerToDate, ledgerBatch, ledgerStatus])

  useEffect(() => {
    fetchStudentCalendar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calStudentId, calMonth])

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase()
    if (!q) return roster
    return roster.filter(
      (r) =>
        (r.full_name || '').toLowerCase().includes(q) ||
        (r.student_code || '').toLowerCase().includes(q) ||
        (r.batch_code || '').toLowerCase().includes(q) ||
        (r.track || '').toLowerCase().includes(q)
    )
  }, [roster, rosterSearch])

  const rosterKpis = useMemo(() => {
    const total = roster.length
    let present = 0
    let late = 0
    let absent = 0
    let noClass = 0
    let markedCount = 0
    roster.forEach((r) => {
      if (r.is_marked) markedCount++
      if (r.status === 'Present') present++
      else if (r.status === 'Late') late++
      else if (r.status === 'No Class Today') noClass++
      else absent++
    })
    const classDays = Math.max(0, total - noClass)
    const rate = classDays > 0 ? Math.round(((present + late) / classDays) * 100) : 0
    return { total, present, late, absent, noClass, markedCount, rate }
  }, [roster])

  const updateRosterRow = (studentId, patch) => {
    setRoster((prev) =>
      prev.map((row) => {
        if (row.student_id !== studentId) return row
        const next = { ...row, ...patch }
        if (next.status === 'Absent' || next.status === 'No Class Today') {
          if (patch.status) {
            next.in_time = ''
            next.out_time = ''
          }
        }
        next.duration_minutes = calcMinutesBetween(next.in_time, next.out_time)
        return next
      })
    )
  }

  const handleBulkStatus = (statusVal) => {
    const visibleIds = new Set(filteredRoster.map((r) => r.student_id))
    setRoster((prev) =>
      prev.map((row) => {
        if (!visibleIds.has(row.student_id)) return row
        const clearTimes = statusVal === 'Absent' || statusVal === 'No Class Today'
        const inT = clearTimes ? '' : row.in_time || defaultInTime
        const outT = clearTimes ? '' : row.out_time || defaultOutTime
        return {
          ...row,
          status: statusVal,
          in_time: inT,
          out_time: outT,
          duration_minutes: calcMinutesBetween(inT, outT),
        }
      })
    )
  }

  const handleApplyDefaultTimes = () => {
    const visibleIds = new Set(filteredRoster.map((r) => r.student_id))
    setRoster((prev) =>
      prev.map((row) => {
        if (!visibleIds.has(row.student_id)) return row
        if (row.status === 'Absent' || row.status === 'No Class Today') return row
        return {
          ...row,
          in_time: defaultInTime,
          out_time: defaultOutTime,
          duration_minutes: calcMinutesBetween(defaultInTime, defaultOutTime),
        }
      })
    )
    showToast(`Applied ${defaultInTime} – ${defaultOutTime} to visible Present/Late students.`)
  }

  const handleSaveRegister = async () => {
    if (roster.length === 0) return
    setSavingRoster(true)
    setErrorBanner('')
    try {
      const payload = {
        date: markDate,
        batch_code: markBatch !== 'all' ? markBatch : '',
        session_title: sessionTitle.trim() || 'Daily Session',
        type: sessionType,
        marked_by: currentUser?.name || 'Admin',
        records: roster.map((r) => ({
          attendance_id: r.attendance_id,
          student_id: r.student_id,
          student_code: r.student_code,
          batch_code: r.batch_code,
          status: r.status,
          in_time: r.in_time,
          out_time: r.out_time,
          remarks: r.remarks,
        })),
      }
      const res = await apiService.markAttendance(payload)
      showToast(res?.message || 'Attendance register saved successfully.')
      await fetchRoster()
      await fetchLedger()
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to save attendance register.')
    } finally {
      setSavingRoster(false)
    }
  }

  const handleSaveSingleRow = async (row) => {
    try {
      await apiService.markAttendance({
        date: markDate,
        batch_code: row.batch_code,
        session_title: sessionTitle.trim() || 'Daily Session',
        type: sessionType,
        marked_by: currentUser?.name || 'Admin',
        records: [
          {
            attendance_id: row.attendance_id,
            student_id: row.student_id,
            student_code: row.student_code,
            batch_code: row.batch_code,
            status: row.status,
            in_time: row.in_time,
            out_time: row.out_time,
            remarks: row.remarks,
          },
        ],
      })
      showToast(`Saved attendance for ${row.full_name}.`)
      await fetchRoster()
      await fetchLedger()
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to save student attendance.')
    }
  }

  const handleSaveEditModal = async (e) => {
    e.preventDefault()
    if (!editingRow) return
    setSavingEdit(true)
    try {
      await apiService.updateAttendance(editingRow.id, {
        status: editingRow.status,
        in_time: editingRow.in_time || '',
        out_time: editingRow.out_time || '',
        session_title: editingRow.session_title,
        type: editingRow.type,
        remarks: editingRow.remarks,
      })
      showToast('Attendance ledger entry updated.')
      setEditingRow(null)
      await fetchLedger()
      await fetchRoster()
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to update attendance entry.')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDeleteLedgerRow = async (id) => {
    if (!window.confirm('Delete this attendance record from the ledger?')) return
    try {
      await apiService.deleteAttendance(id)
      showToast('Attendance entry deleted.')
      await fetchLedger()
      await fetchRoster()
    } catch (err) {
      setErrorBanner(err?.response?.data?.message || 'Failed to delete entry.')
    }
  }

  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Student Code',
      'Student Name',
      'Batch',
      'Session',
      'Type',
      'Status',
      'In Time',
      'Out Time',
      'Duration',
      'Marked By',
      'Remarks',
    ]
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`
    const lines = [
      headers.join(','),
      ...ledgerRows.map((r) =>
        [
          r.date,
          r.student_code,
          r.full_name,
          r.batch_code || r.student_batch,
          r.session_title,
          r.type,
          r.status,
          r.in_time || '',
          r.out_time || '',
          formatDuration(r.duration_minutes),
          r.marked_by || '',
          r.remarks || '',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `attendance-ledger-${todayISO()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const exportToExcel = (rows, filename, sheetName = 'Attendance') => {
    const data = rows.map((r, i) => ({
      '#': i + 1,
      Date: r.date || '',
      'Student Code': r.student_code || '',
      'Student Name': r.full_name || '',
      Batch: r.batch_code || r.student_batch || '',
      Session: r.session_title || 'Daily Session',
      Type: r.type || 'Lecture',
      Status: r.status || '',
      'In Time': r.in_time || '--',
      'Out Time': r.out_time || '--',
      Duration: formatDuration(r.duration_minutes),
      'Marked By': r.marked_by || 'System',
      Remarks: r.remarks || '',
    }))
    const ws = XLSX.utils.json_to_sheet(data)
    ws['!cols'] = [
      { wch: 5 },
      { wch: 12 },
      { wch: 15 },
      { wch: 22 },
      { wch: 14 },
      { wch: 20 },
      { wch: 12 },
      { wch: 12 },
      { wch: 10 },
      { wch: 10 },
      { wch: 11 },
      { wch: 16 },
      { wch: 24 },
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
    XLSX.writeFile(wb, filename)
  }

  const exportToPdf = ({ title, subtitle, summaryLine, rows, filename }) => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
    doc.setFontSize(15)
    doc.setTextColor(15, 23, 42)
    doc.text(title, 40, 40)
    doc.setFontSize(9.5)
    doc.setTextColor(71, 85, 105)
    doc.text(subtitle, 40, 56)
    if (summaryLine) {
      doc.setFontSize(9.5)
      doc.setTextColor(0, 55, 176)
      doc.text(summaryLine, 40, 72)
    }
    autoTable(doc, {
      startY: summaryLine ? 86 : 70,
      head: [['#', 'Date', 'Code', 'Student', 'Batch', 'Session', 'Status', 'In Time', 'Out Time', 'Duration', 'Remarks']],
      body: rows.map((r, i) => [
        i + 1,
        r.date || '',
        r.student_code || '',
        r.full_name || '',
        r.batch_code || r.student_batch || '--',
        r.session_title || 'Daily Session',
        r.status || '',
        r.in_time || '--',
        r.out_time || '--',
        formatDuration(r.duration_minutes),
        r.remarks || '--',
      ]),
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [0, 55, 176], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    })
    doc.save(filename)
  }

  const selectedCalendarStudent = useMemo(
    () => roster.find((s) => String(s.student_id) === String(calStudentId)) || null,
    [roster, calStudentId]
  )

  const calByDate = useMemo(() => {
    const map = {}
    calRecords.forEach((r) => {
      if (r.date && !map[r.date]) map[r.date] = r
    })
    return map
  }, [calRecords])

  const calSummary = useMemo(() => {
    let present = 0
    let late = 0
    let absent = 0
    let noClass = 0
    let totalMins = 0
    calRecords.forEach((r) => {
      totalMins += Number(r.duration_minutes) || 0
      if (r.status === 'Present') present++
      else if (r.status === 'Late') late++
      else if (r.status === 'No Class Today') noClass++
      else absent++
    })
    const total = calRecords.length
    const classDays = Math.max(0, total - noClass)
    const rate = classDays > 0 ? Math.round(((present + late) / classDays) * 100) : 0
    return { total, present, late, absent, noClass, totalMins, rate }
  }, [calRecords])

  const calendarCells = useMemo(() => {
    if (!calMonth) return []
    const [yr, mo] = calMonth.split('-').map(Number)
    const firstDow = new Date(yr, mo - 1, 1).getDay()
    const daysInMonth = new Date(yr, mo, 0).getDate()
    const cells = []
    for (let i = 0; i < firstDow; i++) cells.push({ empty: true, key: `e-${i}` })
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calMonth}-${String(d).padStart(2, '0')}`
      cells.push({ empty: false, day: d, dateStr, record: calByDate[dateStr] || null, key: dateStr })
    }
    return cells
  }, [calMonth, calByDate])

  const shiftCalMonth = (delta) => {
    const [yr, mo] = calMonth.split('-').map(Number)
    const dt = new Date(yr, mo - 1 + delta, 1)
    setCalMonth(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Toast & Error */}
      {toast && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 px-3.5 py-2 text-xs font-semibold flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          <span>{toast}</span>
        </div>
      )}
      {errorBanner && (
        <div className="rounded-lg border border-red-200 bg-red-50 text-red-800 px-3.5 py-2 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span>{errorBanner}</span>
          </div>
          <button type="button" onClick={() => setErrorBanner('')} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Header Banner + Tab Switcher */}
      <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-title text-base font-bold text-light-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-light-primary text-[22px]">fact_check</span>
            Attendance Management &amp; Time Ledger
          </h1>
          <p className="text-xs text-light-on-surface-variant mt-0.5">
            Mark daily student attendance with exact In Time, Out Time, auto-calculated hours, and full audit ledger.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-light-surface-container-low p-1 rounded-lg border border-light-outline-variant">
          <button
            type="button"
            onClick={() => setActiveTab('mark')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'mark'
                ? 'bg-light-primary text-white shadow-xs'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">edit_calendar</span>
            Mark Attendance
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('ledger')
              fetchLedger()
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'ledger'
                ? 'bg-light-primary text-white shadow-xs'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">receipt_long</span>
            Attendance Ledger ({ledgerSummary.total})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('calendar')
              fetchStudentCalendar()
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'calendar'
                ? 'bg-light-primary text-white shadow-xs'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">calendar_month</span>
            Student Calendar
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface p-3.5">
          <div className="text-[11px] font-semibold text-light-on-surface-variant">
            {activeTab === 'mark'
              ? 'Roster Students'
              : activeTab === 'calendar'
                ? 'Sessions Logged (Month)'
                : 'Total Ledger Entries'}
          </div>
          <div className="text-xl font-bold text-light-on-surface mt-1 tabular-nums">
            {activeTab === 'mark'
              ? rosterKpis.total
              : activeTab === 'calendar'
                ? calSummary.total
                : ledgerSummary.total}
          </div>
          <div className="text-[10px] text-light-on-surface-variant mt-0.5">
            {activeTab === 'mark'
              ? `${rosterKpis.markedCount} already saved for ${markDate}`
              : activeTab === 'calendar'
                ? `Total Time: ${formatDuration(calSummary.totalMins)}`
                : 'Filtered records'}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-800">Present</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
            {activeTab === 'mark'
              ? rosterKpis.present
              : activeTab === 'calendar'
                ? calSummary.present
                : ledgerSummary.present}
          </div>
          <div className="text-[10px] text-emerald-700 mt-0.5">On-time check-ins</div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
          <div className="text-[11px] font-semibold text-amber-800">Late</div>
          <div className="text-xl font-bold text-amber-700 mt-1 tabular-nums">
            {activeTab === 'mark'
              ? rosterKpis.late
              : activeTab === 'calendar'
                ? calSummary.late
                : ledgerSummary.late}
          </div>
          <div className="text-[10px] text-amber-700 mt-0.5">Delayed check-ins</div>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5">
          <div className="text-[11px] font-semibold text-rose-800">Absent</div>
          <div className="text-xl font-bold text-rose-700 mt-1 tabular-nums">
            {activeTab === 'mark'
              ? rosterKpis.absent
              : activeTab === 'calendar'
                ? calSummary.absent
                : ledgerSummary.absent}
          </div>
          <div className="text-[10px] text-rose-700 mt-0.5">
            Rate:{' '}
            {activeTab === 'mark'
              ? rosterKpis.rate
              : activeTab === 'calendar'
                ? calSummary.rate
                : ledgerSummary.attendance_rate}
            %
          </div>
        </div>
      </div>

      {/* TAB 1: MARK DAILY ATTENDANCE */}
      {activeTab === 'mark' && (
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface overflow-hidden">
          {/* Controls Bar */}
          <div className="p-4 border-b border-light-outline-variant flex flex-col gap-3 bg-light-surface-container-low/40">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Attendance Date</label>
                <input
                  type="date"
                  value={markDate}
                  onChange={(e) => setMarkDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Filter by Batch</label>
                <select
                  value={markBatch}
                  onChange={(e) => setMarkBatch(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white dark:bg-dark-surface"
                >
                  <option value="all">All Batches</option>
                  {batches.map((b) => {
                    const code = b.code || b.batch_code || b.name
                    return (
                      <option key={b.id} value={code}>
                        {code} {b.track ? `• ${b.track}` : ''}
                      </option>
                    )
                  })}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Session Title</label>
                <input
                  type="text"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  placeholder="e.g. Morning Lecture"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Session Type</label>
                <select
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white dark:bg-dark-surface"
                >
                  <option value="Lecture">Lecture</option>
                  <option value="Lab">Lab / Practical</option>
                  <option value="Workshop">Workshop</option>
                  <option value="Exam">Exam / Assessment</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Search Student</label>
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Name, ID, batch..."
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-light-outline-variant bg-white dark:bg-dark-surface"
                />
              </div>
            </div>

            {/* Bulk Time & Status Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleBulkStatus('Present')}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                >
                  Mark All Present
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkStatus('Absent')}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
                >
                  Mark All Absent
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkStatus('No Class Today')}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200"
                >
                  No Class Today
                </button>
                <div className="flex items-center gap-1.5 pl-2 border-l border-light-outline-variant">
                  <span className="text-[11px] font-semibold text-light-on-surface-variant">Default Time:</span>
                  <input
                    type="time"
                    value={defaultInTime}
                    onChange={(e) => setDefaultInTime(e.target.value)}
                    className="px-2 py-1 text-xs rounded-md border border-light-outline-variant bg-white"
                  />
                  <span className="text-xs text-light-on-surface-variant">to</span>
                  <input
                    type="time"
                    value={defaultOutTime}
                    onChange={(e) => setDefaultOutTime(e.target.value)}
                    className="px-2 py-1 text-xs rounded-md border border-light-outline-variant bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleApplyDefaultTimes}
                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-light-outline-variant bg-white hover:bg-light-surface-container-high"
                  >
                    Apply to Roster
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={savingRoster || roster.length === 0}
                onClick={handleSaveRegister}
                className="px-4 py-1.5 rounded-lg bg-light-primary text-white text-xs font-bold shadow-xs hover:bg-light-primary-container disabled:opacity-50 flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">save</span>
                {savingRoster ? 'Saving Register...' : `Save Attendance (${roster.length})`}
              </button>
            </div>
          </div>

          {/* Roster Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-[11px] font-bold text-light-on-surface-variant uppercase tracking-wider divide-x divide-light-outline-variant/50">
                  <th className="px-3 py-2.5 w-10 text-center">#</th>
                  <th className="px-3.5 py-2.5">Student</th>
                  <th className="px-3 py-2.5">Batch / Course</th>
                  <th className="px-3 py-2.5 w-40">Status</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">In Time</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Out Time</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Duration</th>
                  <th className="px-3 py-2.5">Remarks</th>
                  <th className="px-3 py-2.5 text-right whitespace-nowrap">Quick Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 text-xs">
                {loadingRoster ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-light-on-surface-variant">
                      Loading student roster...
                    </td>
                  </tr>
                ) : filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-light-on-surface-variant">
                      No students found for the selected filter.
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((row, idx) => {
                    const isAbsentLike = row.status === 'Absent' || row.status === 'No Class Today'
                    return (
                      <tr
                        key={row.student_id}
                        className="even:bg-light-surface-container-low/25 hover:bg-light-primary/5 divide-x divide-light-outline-variant/40 transition-colors"
                      >
                        <td className="px-3 py-2.5 text-center font-mono text-[11px] text-light-on-surface-variant">
                          {idx + 1}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-light-primary/10 text-light-primary font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                              {row.photo ? (
                                <img src={row.photo} alt={row.full_name} className="w-full h-full object-cover" />
                              ) : (
                                (row.full_name || 'S').slice(0, 2).toUpperCase()
                              )}
                            </div>
                            <div>
                              <div className="font-semibold text-light-on-surface flex items-center gap-1.5">
                                {row.full_name}
                                {row.is_marked && (
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700">
                                    Saved
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-light-on-surface-variant font-mono">
                                {row.student_code}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="font-medium text-light-on-surface whitespace-nowrap">
                            {row.batch_code || '--'}
                          </div>
                          <div className="text-[10px] text-light-on-surface-variant truncate max-w-[160px]">
                            {row.track || 'General'}
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <select
                            value={row.status}
                            onChange={(e) => updateRosterRow(row.student_id, { status: e.target.value })}
                            className={`w-full min-w-[130px] px-2.5 py-1.5 text-xs font-bold border ${getStatusBadgeCls(
                              row.status
                            )}`}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value} className="bg-white text-slate-900 font-medium">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1">
                            <input
                              type="time"
                              disabled={isAbsentLike}
                              value={row.in_time || ''}
                              onChange={(e) => updateRosterRow(row.student_id, { in_time: e.target.value })}
                              className="px-2 py-1 text-xs rounded-md border border-light-outline-variant bg-white disabled:opacity-45"
                            />
                            {!isAbsentLike && (
                              <button
                                type="button"
                                title="Set In Time to Now"
                                onClick={() => updateRosterRow(row.student_id, { in_time: nowHHMM() })}
                                className="px-1.5 py-1 text-[10px] font-semibold rounded border border-light-outline-variant hover:bg-light-surface-container-high"
                              >
                                Now
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1">
                            <input
                              type="time"
                              disabled={isAbsentLike}
                              value={row.out_time || ''}
                              onChange={(e) => updateRosterRow(row.student_id, { out_time: e.target.value })}
                              className="px-2 py-1 text-xs rounded-md border border-light-outline-variant bg-white disabled:opacity-45"
                            />
                            {!isAbsentLike && (
                              <button
                                type="button"
                                title="Set Out Time to Now"
                                onClick={() => updateRosterRow(row.student_id, { out_time: nowHHMM() })}
                                className="px-1.5 py-1 text-[10px] font-semibold rounded border border-light-outline-variant hover:bg-light-surface-container-high"
                              >
                                Now
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-2.5 font-mono text-xs font-semibold text-light-on-surface">
                          {isAbsentLike ? '--' : formatDuration(row.duration_minutes)}
                        </td>

                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={row.remarks || ''}
                            onChange={(e) => updateRosterRow(row.student_id, { remarks: e.target.value })}
                            placeholder="Optional note..."
                            className="w-32 px-2 py-1 text-xs rounded-md border border-light-outline-variant bg-white"
                          />
                        </td>

                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSaveSingleRow(row)}
                            className="px-2.5 py-1 rounded-md text-[11px] font-semibold border border-light-primary/40 text-light-primary hover:bg-light-primary/10"
                          >
                            Save
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDANCE LEDGER */}
      {activeTab === 'ledger' && (
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low/40 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold mb-1">From Date</label>
                <input
                  type="date"
                  value={ledgerFromDate}
                  onChange={(e) => setLedgerFromDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">To Date</label>
                <input
                  type="date"
                  value={ledgerToDate}
                  onChange={(e) => setLedgerToDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Batch</label>
                <select
                  value={ledgerBatch}
                  onChange={(e) => setLedgerBatch(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white"
                >
                  <option value="all">All Batches</option>
                  {batches.map((b) => {
                    const code = b.code || b.batch_code || b.name
                    return (
                      <option key={b.id} value={code}>
                        {code}
                      </option>
                    )
                  })}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Status</label>
                <select
                  value={ledgerStatus}
                  onChange={(e) => setLedgerStatus(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white"
                >
                  <option value="all">All Statuses</option>
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Search</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && fetchLedger()}
                    placeholder="Student, code, session..."
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-light-outline-variant bg-white"
                  />
                  <button
                    type="button"
                    onClick={fetchLedger}
                    className="px-3 py-1.5 rounded-lg bg-light-primary text-white text-xs font-semibold"
                  >
                    Go
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 justify-end">
                <button
                  type="button"
                  onClick={() =>
                    exportToExcel(ledgerRows, `attendance-ledger-${todayISO()}.xlsx`, 'Attendance Ledger')
                  }
                  disabled={ledgerRows.length === 0}
                  className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50 flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">table_view</span>
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToPdf({
                      title: 'Bixcel LMS — Attendance Ledger Report',
                      subtitle: `Generated on ${todayISO()} • Filter: ${ledgerFromDate || 'All'} to ${ledgerToDate || 'All'} • Batch: ${ledgerBatch}`,
                      summaryLine: `Total: ${ledgerSummary.total}   |   Present: ${ledgerSummary.present}   |   Late: ${ledgerSummary.late}   |   Absent: ${ledgerSummary.absent}   |   No Class: ${ledgerSummary.no_class || 0}   |   Rate: ${ledgerSummary.attendance_rate}%`,
                      rows: ledgerRows,
                      filename: `attendance-ledger-${todayISO()}.pdf`,
                    })
                  }
                  disabled={ledgerRows.length === 0}
                  className="px-2.5 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100 disabled:opacity-50 flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">picture_as_pdf</span>
                  PDF
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={ledgerRows.length === 0}
                  className="px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold hover:bg-light-surface-container-high disabled:opacity-50 flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">download</span>
                  CSV
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-[11px] font-bold text-light-on-surface-variant uppercase tracking-wider divide-x divide-light-outline-variant/50">
                  <th className="px-3 py-2.5 w-10 text-center">#</th>
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Student</th>
                  <th className="px-3 py-2.5">Batch</th>
                  <th className="px-3 py-2.5">Session</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">In Time</th>
                  <th className="px-3 py-2.5">Out Time</th>
                  <th className="px-3 py-2.5">Duration</th>
                  <th className="px-3 py-2.5">Marked By</th>
                  <th className="px-3 py-2.5">Remarks</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 text-xs">
                {loadingLedger ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-8 text-center text-light-on-surface-variant">
                      Loading attendance ledger...
                    </td>
                  </tr>
                ) : ledgerRows.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-8 text-center text-light-on-surface-variant">
                      No attendance ledger entries found. Mark attendance in the &ldquo;Mark Attendance&rdquo; tab.
                    </td>
                  </tr>
                ) : (
                  ledgerRows.map((row, idx) => (
                    <tr
                      key={row.id}
                      className="even:bg-light-surface-container-low/25 hover:bg-light-primary/5 divide-x divide-light-outline-variant/40 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-center font-mono text-[11px] text-light-on-surface-variant">
                        {idx + 1}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-xs font-semibold whitespace-nowrap">{row.date}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-light-on-surface">{row.full_name || 'Student'}</div>
                        <div className="text-[10px] text-light-on-surface-variant font-mono">{row.student_code}</div>
                      </td>
                      <td className="px-3 py-2.5 text-xs">{row.batch_code || row.student_batch || '--'}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium">{row.session_title || 'Daily Session'}</div>
                        <div className="text-[10px] text-light-on-surface-variant">{row.type || 'Lecture'}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeCls(
                            row.status
                          )}`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs">{row.in_time || '--'}</td>
                      <td className="px-3 py-2.5 font-mono text-xs">{row.out_time || '--'}</td>
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold">
                        {formatDuration(row.duration_minutes)}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-light-on-surface-variant">{row.marked_by || 'System'}</td>
                      <td className="px-3 py-2.5 text-xs text-light-on-surface-variant max-w-[160px] truncate">
                        {row.remarks || '--'}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingRow({ ...row })}
                          className="px-2 py-1 text-[11px] font-semibold text-light-primary hover:underline mr-1"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLedgerRow(row.id)}
                          className="px-2 py-1 text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: STUDENT-WISE ATTENDANCE CALENDAR */}
      {activeTab === 'calendar' && (
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface overflow-hidden">
          <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low/40 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3 flex-1">
              <div className="min-w-[240px] flex-1 max-w-sm">
                <label className="block text-[11px] font-semibold mb-1">Select Student</label>
                <select
                  value={calStudentId}
                  onChange={(e) => setCalStudentId(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white dark:bg-dark-surface font-semibold"
                >
                  <option value="">-- Choose Student --</option>
                  {roster.map((s) => (
                    <option key={s.student_id} value={s.student_id}>
                      [{s.student_code}] {s.full_name} {s.batch_code ? `• ${s.batch_code}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">Month</label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => shiftCalMonth(-1)}
                    className="px-2 py-1.5 rounded-lg border border-light-outline-variant bg-white hover:bg-light-surface-container-high text-xs"
                    title="Previous Month"
                  >
                    <span className="material-symbols-outlined text-[16px] align-middle">chevron_left</span>
                  </button>
                  <input
                    type="month"
                    value={calMonth}
                    onChange={(e) => setCalMonth(e.target.value)}
                    className="px-3 py-1.5 text-xs rounded-lg border border-light-outline-variant bg-white dark:bg-dark-surface font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => shiftCalMonth(1)}
                    className="px-2 py-1.5 rounded-lg border border-light-outline-variant bg-white hover:bg-light-surface-container-high text-xs"
                    title="Next Month"
                  >
                    <span className="material-symbols-outlined text-[16px] align-middle">chevron_right</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={calRecords.length === 0}
                onClick={() =>
                  exportToExcel(
                    calRecords,
                    `attendance-${selectedCalendarStudent?.student_code || 'student'}-${calMonth}.xlsx`,
                    'Student Attendance'
                  )
                }
                className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50 flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">table_view</span>
                Download Excel
              </button>
              <button
                type="button"
                disabled={calRecords.length === 0}
                onClick={() =>
                  exportToPdf({
                    title: `Student Attendance Report — ${selectedCalendarStudent?.full_name || 'Student'} (${selectedCalendarStudent?.student_code || ''})`,
                    subtitle: `Month: ${calMonth} • Batch: ${selectedCalendarStudent?.batch_code || '--'} • Track: ${selectedCalendarStudent?.track || 'General'}`,
                    summaryLine: `Sessions: ${calSummary.total}   |   Present: ${calSummary.present}   |   Late: ${calSummary.late}   |   Absent: ${calSummary.absent}   |   No Class: ${calSummary.noClass}   |   Total Time: ${formatDuration(calSummary.totalMins)}   |   Rate: ${calSummary.rate}%`,
                    rows: calRecords,
                    filename: `attendance-${selectedCalendarStudent?.student_code || 'student'}-${calMonth}.pdf`,
                  })
                }
                className="px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100 disabled:opacity-50 flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
                Download PDF
              </button>
            </div>
          </div>

          {/* Calendar Legend */}
          <div className="px-4 py-2.5 border-b border-light-outline-variant/60 flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white dark:bg-dark-surface">
            <div className="font-semibold text-light-on-surface">
              {selectedCalendarStudent
                ? `${selectedCalendarStudent.full_name} (${selectedCalendarStudent.student_code})`
                : 'Select a student to view monthly attendance'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {STATUS_OPTIONS.map((s) => (
                <span key={s.value} className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${s.badgeCls}`}>
                  {s.label}
                </span>
              ))}
              <span className="text-[10px] text-light-on-surface-variant ml-1">
                (Click any day to edit or mark)
              </span>
            </div>
          </div>

          {/* 7-Column Calendar Grid */}
          <div className="p-4">
            {loadingCal ? (
              <div className="py-12 text-center text-xs text-light-on-surface-variant">
                Loading student calendar...
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dow) => (
                  <div
                    key={dow}
                    className="text-center text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant py-1.5 border-b border-light-outline-variant"
                  >
                    {dow}
                  </div>
                ))}

                {calendarCells.map((cell) => {
                  if (cell.empty) {
                    return <div key={cell.key} className="min-h-[86px] rounded-lg bg-light-surface-container-low/25" />
                  }
                  const rec = cell.record
                  const isToday = cell.dateStr === todayISO()
                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => {
                        if (rec) {
                          setEditingRow({ ...rec })
                        } else {
                          setMarkDate(cell.dateStr)
                          setActiveTab('mark')
                        }
                      }}
                      className={`min-h-[86px] rounded-lg border p-2 text-left flex flex-col justify-between transition-all hover:shadow-xs ${
                        rec
                          ? getStatusBadgeCls(rec.status)
                          : isToday
                            ? 'border-light-primary bg-light-primary/5'
                            : 'border-light-outline-variant/70 bg-white dark:bg-dark-surface hover:bg-light-surface-container-low/40'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            isToday ? 'text-light-primary underline' : ''
                          }`}
                        >
                          {cell.day}
                        </span>
                        {rec && (
                          <span className="text-[9px] font-extrabold uppercase tracking-wide">
                            {rec.status}
                          </span>
                        )}
                      </div>

                      {rec ? (
                        <div className="mt-1 space-y-0.5">
                          {(rec.in_time || rec.out_time) && (
                            <div className="text-[10px] font-mono font-semibold leading-tight">
                              {rec.in_time || '--'} – {rec.out_time || '--'}
                            </div>
                          )}
                          {Number(rec.duration_minutes) > 0 && (
                            <div className="text-[9px] font-mono opacity-80">
                              {formatDuration(rec.duration_minutes)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-[10px] text-light-on-surface-variant/60 mt-auto">
                          Not marked
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Ledger Entry Modal */}
      {editingRow && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditModal}
            className="w-full max-w-md rounded-xl border border-light-outline-variant bg-white dark:bg-dark-surface p-4 shadow-xl flex flex-col gap-3"
          >
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-2">
              <h3 className="font-title text-sm font-bold">
                Edit Attendance — {editingRow.full_name} ({editingRow.date})
              </h3>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="text-light-on-surface-variant hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold mb-1">Status</label>
                <select
                  value={editingRow.status}
                  onChange={(e) => setEditingRow({ ...editingRow, status: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">In Time</label>
                <input
                  type="time"
                  value={editingRow.in_time || ''}
                  onChange={(e) => setEditingRow({ ...editingRow, in_time: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Out Time</label>
                <input
                  type="time"
                  value={editingRow.out_time || ''}
                  onChange={(e) => setEditingRow({ ...editingRow, out_time: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-light-outline-variant bg-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold mb-1">Session Title</label>
                <input
                  type="text"
                  value={editingRow.session_title || ''}
                  onChange={(e) => setEditingRow({ ...editingRow, session_title: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-light-outline-variant bg-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold mb-1">Remarks</label>
                <input
                  type="text"
                  value={editingRow.remarks || ''}
                  onChange={(e) => setEditingRow({ ...editingRow, remarks: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-light-outline-variant bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="px-3 py-1.5 rounded-lg border border-light-outline-variant text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-1.5 rounded-lg bg-light-primary text-white text-xs font-bold disabled:opacity-50"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
