import React, { useEffect, useMemo, useState } from 'react'
import { apiService } from '../../services/api'

const todayISO = () => new Date().toISOString().slice(0, 10)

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
  { value: 'Half Day', label: 'Half Day', pillCls: 'bg-sky-600 text-white border-sky-600', badgeCls: 'bg-sky-50 text-sky-700 border-sky-200' },
  { value: 'Absent', label: 'Absent', pillCls: 'bg-rose-600 text-white border-rose-600', badgeCls: 'bg-rose-50 text-rose-700 border-rose-200' },
  { value: 'Excused', label: 'Excused', pillCls: 'bg-slate-600 text-white border-slate-600', badgeCls: 'bg-slate-100 text-slate-700 border-slate-300' },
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
    half_day: 0,
    absent: 0,
    excused: 0,
    attendance_rate: 0,
  })
  const [loadingLedger, setLoadingLedger] = useState(false)
  const [ledgerFromDate, setLedgerFromDate] = useState('')
  const [ledgerToDate, setLedgerToDate] = useState('')
  const [ledgerBatch, setLedgerBatch] = useState('all')
  const [ledgerStatus, setLedgerStatus] = useState('all')
  const [ledgerSearch, setLedgerSearch] = useState('')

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

  useEffect(() => {
    fetchRoster()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markDate, markBatch])

  useEffect(() => {
    fetchLedger()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ledgerFromDate, ledgerToDate, ledgerBatch, ledgerStatus])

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
    let lateOrHalf = 0
    let absentOrExcused = 0
    let markedCount = 0
    roster.forEach((r) => {
      if (r.is_marked) markedCount++
      if (r.status === 'Present') present++
      else if (r.status === 'Late' || r.status === 'Half Day') lateOrHalf++
      else absentOrExcused++
    })
    const rate = total > 0 ? Math.round(((present + lateOrHalf) / total) * 100) : 0
    return { total, present, lateOrHalf, absentOrExcused, markedCount, rate }
  }, [roster])

  const updateRosterRow = (studentId, patch) => {
    setRoster((prev) =>
      prev.map((row) => {
        if (row.student_id !== studentId) return row
        const next = { ...row, ...patch }
        if (next.status === 'Absent' || next.status === 'Excused') {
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
        const clearTimes = statusVal === 'Absent' || statusVal === 'Excused'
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
        if (row.status === 'Absent' || row.status === 'Excused') return row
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
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface p-3.5">
          <div className="text-[11px] font-semibold text-light-on-surface-variant">
            {activeTab === 'mark' ? 'Roster Students' : 'Total Ledger Entries'}
          </div>
          <div className="text-xl font-bold text-light-on-surface mt-1 tabular-nums">
            {activeTab === 'mark' ? rosterKpis.total : ledgerSummary.total}
          </div>
          <div className="text-[10px] text-light-on-surface-variant mt-0.5">
            {activeTab === 'mark' ? `${rosterKpis.markedCount} already saved for ${markDate}` : 'Filtered records'}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
          <div className="text-[11px] font-semibold text-emerald-800">Present</div>
          <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
            {activeTab === 'mark' ? rosterKpis.present : ledgerSummary.present}
          </div>
          <div className="text-[10px] text-emerald-700 mt-0.5">On-time check-ins</div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
          <div className="text-[11px] font-semibold text-amber-800">Late / Half Day</div>
          <div className="text-xl font-bold text-amber-700 mt-1 tabular-nums">
            {activeTab === 'mark' ? rosterKpis.lateOrHalf : ledgerSummary.late + ledgerSummary.half_day}
          </div>
          <div className="text-[10px] text-amber-700 mt-0.5">Partial or delayed</div>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5">
          <div className="text-[11px] font-semibold text-rose-800">Absent / Excused</div>
          <div className="text-xl font-bold text-rose-700 mt-1 tabular-nums">
            {activeTab === 'mark' ? rosterKpis.absentOrExcused : ledgerSummary.absent + ledgerSummary.excused}
          </div>
          <div className="text-[10px] text-rose-700 mt-0.5">
            Rate: {activeTab === 'mark' ? rosterKpis.rate : ledgerSummary.attendance_rate}%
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
                    const isAbsentLike = row.status === 'Absent' || row.status === 'Excused'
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
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={ledgerRows.length === 0}
                  className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold hover:bg-light-surface-container-high disabled:opacity-50 flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  Export CSV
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
