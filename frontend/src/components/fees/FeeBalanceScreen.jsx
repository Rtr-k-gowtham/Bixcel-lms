import React, { useState, useEffect, useMemo } from 'react'
import { apiService } from '../../services/api'
import FeeReceiptModal from './FeeReceiptModal'

// Helper: 1st and last day of current month (YYYY-MM-DD)
const getCurrentMonthRange = () => {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  const first = `${y}-${String(m + 1).padStart(2, '0')}-01`
  const lastDay = new Date(y, m + 1, 0).getDate()
  const last = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { first, last }
}

// Helper: 100% crash-proof currency formatter
const formatCurrency = (val) => {
  const num = Number(val)
  return isNaN(num) ? '0' : num.toLocaleString('en-IN')
}

// Helper: safe phone cleaner for WhatsApp link
const getCleanPhone = (phone) => {
  if (!phone || typeof phone !== 'string') return ''
  return phone.replace(/[^0-9]/g, '')
}

// Helper: safe avatar initials
const getInitials = (name) => {
  if (!name || typeof name !== 'string') return 'ST'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'ST'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function FeeBalanceScreen({ onNavigate }) {
  const [ledgers, setLedgers] = useState([])
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [bucketFilter, setBucketFilter] = useState('all')
  const [trackFilter, setTrackFilter] = useState('all')
  const [batchFilter, setBatchFilter] = useState('all')
  const [statusTab, setStatusTab] = useState('all') // 'all' | 'overdue' | 'partial' | 'promised' | 'cleared'
  const [fromDate, setFromDate] = useState(() => getCurrentMonthRange().first)
  const [toDate, setToDate] = useState(() => getCurrentMonthRange().last)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })

  const handleMonthChange = (monthStr) => {
    setSelectedMonth(monthStr)
    if (!monthStr) {
      setFromDate('')
      setToDate('')
      return
    }
    const [yr, mo] = monthStr.split('-').map(Number)
    if (!yr || !mo) return
    const first = `${yr}-${String(mo).padStart(2, '0')}-01`
    const lastDay = new Date(yr, mo, 0).getDate()
    const last = `${yr}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
    setFromDate(first)
    setToDate(last)
  }

  // View Mode: 'tasks' (Task Queue) | 'calendar' (Calendar View) | 'ledger' (Full Table Ledger)
  const [viewMode, setViewMode] = useState('tasks')

  // Task Category Filter: 'today' | 'overdue' | 'upcoming' | 'all' | 'cleared'
  const [taskCategoryFilter, setTaskCategoryFilter] = useState('all')

  // Task Layout: 'list' (Table Listing) | 'cards' (Grid Cards) - Default to Listing
  const [taskLayout, setTaskLayout] = useState('list')

  // Calendar State
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear())
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth()) // 0-indexed
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(null)
  const [calendarFilter, setCalendarFilter] = useState('all') // 'all' | 'overdue' | 'today' | 'upcoming'

  // Modal States
  const [collectTarget, setCollectTarget] = useState(null)
  const [remindTarget, setRemindTarget] = useState(null)
  const [commitmentTarget, setCommitmentTarget] = useState(null)
  const [demandNoticeTarget, setDemandNoticeTarget] = useState(null)
  const [receiptTarget, setReceiptTarget] = useState(null)

  // Collect Modal Form State (Student Fees Profile)
  const [collectMode, setCollectMode] = useState('due') // 'due' | 'custom'
  const [collectTotalFee, setCollectTotalFee] = useState(0)
  const [collectAmount, setCollectAmount] = useState(0)
  const [collectMethod, setCollectMethod] = useState('Bank Transfer')
  const [collectDate, setCollectDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [collectRef, setCollectRef] = useState('')
  const [collectNotes, setCollectNotes] = useState('Tuition balance settlement')
  const [selectedInstallment, setSelectedInstallment] = useState(null)
  const [collectAllMode, setCollectAllMode] = useState(false)
  const [manualAllocationMode, setManualAllocationMode] = useState(false)
  const [manualAllocations, setManualAllocations] = useState({})
  const [showInstallmentEditor, setShowInstallmentEditor] = useState(false)
  const [editableInstallments, setEditableInstallments] = useState([])
  const [historySearch, setHistorySearch] = useState('')
  const [historyMethod, setHistoryMethod] = useState('all')
  const [historyDate, setHistoryDate] = useState('')
  const [historyInstallment, setHistoryInstallment] = useState('all')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Reminder Modal Form State
  const [reminderChannel, setReminderChannel] = useState('whatsapp') // 'whatsapp' | 'sms' | 'email'
  const [customReminderMsg, setCustomReminderMsg] = useState('')

  // Commitment Modal Form State
  const [promiseDate, setPromiseDate] = useState('')
  const [promiseAmount, setPromiseAmount] = useState(0)
  const [promiseNotes, setPromiseNotes] = useState('')

  // Toast State
  const [toastMessage, setToastMessage] = useState('')

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 3500)
  }

  // Consistent local device date (YYYY-MM-DD)
  const todayDateStr = useMemo(() => {
    const d = new Date()
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }, [])

  const loadBalanceData = async () => {
    setLoading(true)
    try {
      const [balRes, feesRes] = await Promise.allSettled([
        apiService.getBalanceReport(),
        apiService.getFees(),
      ])
      if (balRes.status === 'fulfilled' && balRes.value?.data?.ledgers?.length > 0) {
        setLedgers(balRes.value.data.ledgers)
      }
      if (feesRes.status === 'fulfilled' && Array.isArray(feesRes.value?.data?.transactions)) {
        setTransactions(feesRes.value.data.transactions)
      }
    } catch {
      // Fallback kept
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadBalanceData()
  }, [])

  // Derived KPIs
  const totalOutstanding = useMemo(() => {
    return ledgers.reduce((acc, curr) => acc + (Number(curr?.balance_due) || 0), 0)
  }, [ledgers])

  const totalBilled = useMemo(() => {
    return ledgers.reduce((acc, curr) => acc + (Number(curr?.total_amount) || 0), 0)
  }, [ledgers])

  const collectionRate = totalBilled > 0 ? Math.round(((totalBilled - totalOutstanding) / totalBilled) * 100) : 100

  // Aging distribution counts and amounts
  const agingStats = useMemo(() => {
    const buckets = {
      current: { label: 'Current (< Due)', count: 0, amount: 0, color: 'bg-emerald-500' },
      days_1_15: { label: '1-15d Overdue', count: 0, amount: 0, color: 'bg-amber-400' },
      days_16_30: { label: '16-30d Overdue', count: 0, amount: 0, color: 'bg-orange-500' },
      days_31_60: { label: '31-60d Warning', count: 0, amount: 0, color: 'bg-rose-500' },
      days_60_plus: { label: '60d+ Critical', count: 0, amount: 0, color: 'bg-purple-600' },
    }

    ledgers.forEach((l) => {
      if (!l) return
      const bal = Number(l.balance_due) || 0
      if (bal > 0) {
        const bKey =
          l.aging_bucket ||
          (l.is_overdue
            ? l.days_overdue > 60
              ? 'days_60_plus'
              : l.days_overdue > 30
              ? 'days_31_60'
              : 'days_1_15'
            : 'current')
        if (buckets[bKey]) {
          buckets[bKey].count += 1
          buckets[bKey].amount += bal
        }
      }
    })

    return buckets
  }, [ledgers])

  // Extract unique tracks & batches
  const tracksList = useMemo(() => {
    return Array.from(new Set(ledgers.map((l) => l?.track).filter(Boolean)))
  }, [ledgers])

  const batchesList = useMemo(() => {
    return Array.from(new Set(ledgers.map((l) => l?.batch_code).filter(Boolean)))
  }, [ledgers])

  // ==========================================
  // UNPACK SCHEDULED INSTALLMENTS INTO TASKS
  // ==========================================
  const collectionTasks = useMemo(() => {
    const tasks = []

    ledgers.forEach((l) => {
      if (!l) return
      const hasSchedule = Array.isArray(l.fee_schedule) && l.fee_schedule.length > 0

      if (hasSchedule) {
        l.fee_schedule.forEach((inst, idx) => {
          if (!inst) return
          const dueDate = inst.due_date || l.due_date || todayDateStr
          const instTotal = Number(inst.amount) || 0
          const instPaid = Number(inst.paid_amount) || (inst.status === 'Paid' ? instTotal : 0)
          const instDue =
            inst.due_amount !== undefined ? Number(inst.due_amount) : Math.max(0, instTotal - instPaid)
          const isCleared = inst.status === 'Paid' || instDue <= 0 || Number(l.balance_due) <= 0
          const isPartial = !isCleared && instPaid > 0

          let category = 'upcoming'
          const dDue = new Date(dueDate + (dueDate.includes('T') ? '' : 'T00:00:00'))
          const dToday = new Date(todayDateStr + 'T00:00:00')
          const diffDays = isNaN(dDue.getTime()) ? 0 : Math.round((dToday.getTime() - dDue.getTime()) / (1000 * 3600 * 24))

          if (isCleared) {
            category = 'cleared'
          } else if (dueDate === todayDateStr) {
            category = 'today'
          } else if (diffDays > 0) {
            category = 'overdue'
          } else {
            category = 'upcoming'
          }

          tasks.push({
            id: `${l.id || 0}-inst-${inst.id || idx}`,
            ledgerId: l.id,
            student_id: l.student_id || 'STU',
            student_name: l.student_name || 'Student',
            track: l.track || 'Track',
            batch_code: l.batch_code || 'Cohort',
            guardian_name: l.guardian_name || (l.student_name ? `${l.student_name} Guardian` : 'Guardian'),
            guardian_relation: l.guardian_relation || 'Parent',
            guardian_phone: l.guardian_phone || '',
            guardian_email: l.guardian_email || '',
            installment_no: inst.installment || idx + 1,
            title: inst.label || `Installment ${idx + 1}`,
            due_date: dueDate,
            amount: isCleared ? instTotal : instDue,
            total_amount: instTotal,
            paid_amount: instPaid,
            is_partial: isPartial,
            category: category,
            days_overdue: Math.max(0, diffDays),
            days_until: Math.max(0, -diffDays),
            status: isPartial
              ? 'Partial'
              : inst.status || (isCleared ? 'Paid' : category === 'today' ? 'Due Today' : category === 'overdue' ? 'Overdue' : 'Scheduled'),
            commitment: l.commitment || null,
            rawLedger: l,
          })
        })
      } else {
        // Fallback when no custom fee_schedule exists on ledger
        const dueDate = l.due_date || todayDateStr
        const totalAmt = Number(l.total_amount) || 0
        const paidAmt = Number(l.paid_amount) || 0
        const balDue = Number(l.balance_due) || 0
        const isCleared = balDue <= 0
        const isPartial = !isCleared && paidAmt > 0

        let category = 'upcoming'
        const dDue = new Date(dueDate + (dueDate.includes('T') ? '' : 'T00:00:00'))
        const dToday = new Date(todayDateStr + 'T00:00:00')
        const diffDays = isNaN(dDue.getTime()) ? 0 : Math.round((dToday.getTime() - dDue.getTime()) / (1000 * 3600 * 24))

        if (isCleared) {
          category = 'cleared'
        } else if (dueDate === todayDateStr) {
          category = 'today'
        } else if (diffDays > 0) {
          category = 'overdue'
        } else {
          category = 'upcoming'
        }

        tasks.push({
          id: `${l.id || 0}-ledger-due`,
          ledgerId: l.id,
          student_id: l.student_id || 'STU',
          student_name: l.student_name || 'Student',
          track: l.track || 'Track',
          batch_code: l.batch_code || 'Cohort',
          guardian_name: l.guardian_name || (l.student_name ? `${l.student_name} Guardian` : 'Guardian'),
          guardian_relation: l.guardian_relation || 'Parent',
          guardian_phone: l.guardian_phone || '',
          guardian_email: l.guardian_email || '',
          installment_no: 1,
          title: 'Balance Due',
          due_date: dueDate,
          amount: isCleared ? totalAmt : balDue,
          total_amount: totalAmt,
          paid_amount: paidAmt,
          is_partial: isPartial,
          category: category,
          days_overdue: Math.max(0, diffDays),
          days_until: Math.max(0, -diffDays),
          status: isPartial
            ? 'Partial'
            : isCleared
            ? 'Paid'
            : category === 'today'
            ? 'Due Today'
            : category === 'overdue'
            ? 'Overdue'
            : 'Scheduled',
          commitment: l.commitment || null,
          rawLedger: l,
        })
      }
    })

    // Sort: overdue first, then today, then upcoming
    return tasks.sort((a, b) => {
      const order = { overdue: 1, today: 2, upcoming: 3, cleared: 4 }
      if (order[a.category] !== order[b.category]) {
        return (order[a.category] || 99) - (order[b.category] || 99)
      }
      const tA = new Date(a.due_date).getTime() || 0
      const tB = new Date(b.due_date).getTime() || 0
      return tA - tB
    })
  }, [ledgers, todayDateStr])

  // Filter collectionTasks by From Date -> To Date (default: current month 1st to last day)
  const dateFilteredTasks = useMemo(() => {
    return collectionTasks.filter((t) => {
      if (!t) return false
      const d = (t.due_date || '').slice(0, 10)
      if (fromDate && d && d < fromDate) return false
      if (toDate && d && d > toDate) return false
      return true
    })
  }, [collectionTasks, fromDate, toDate])

  // Task KPI Summaries (scoped to selected date range)
  const todayTasks = useMemo(() => dateFilteredTasks.filter((t) => t.category === 'today'), [dateFilteredTasks])
  const overdueTasks = useMemo(() => dateFilteredTasks.filter((t) => t.category === 'overdue'), [dateFilteredTasks])
  const upcomingTasks = useMemo(() => dateFilteredTasks.filter((t) => t.category === 'upcoming'), [dateFilteredTasks])
  const clearedTasks = useMemo(() => dateFilteredTasks.filter((t) => t.category === 'cleared'), [dateFilteredTasks])

  const todayTotalAmount = useMemo(() => todayTasks.reduce((sum, t) => sum + (Number(t.amount) || 0), 0), [todayTasks])
  const overdueTotalAmount = useMemo(() => overdueTasks.reduce((sum, t) => sum + (Number(t.amount) || 0), 0), [overdueTasks])
  const upcomingTotalAmount = useMemo(() => upcomingTasks.reduce((sum, t) => sum + (Number(t.amount) || 0), 0), [upcomingTasks])
  const rangeOutstandingAmount = useMemo(
    () =>
      dateFilteredTasks
        .filter((t) => t.category !== 'cleared')
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0),
    [dateFilteredTasks]
  )

  // Filtered Tasks for Task Queue
  const filteredTasks = useMemo(() => {
    return dateFilteredTasks.filter((task) => {
      if (!task) return false

      // Search
      if (search.trim()) {
        const q = search.toLowerCase()
        const match =
          (task.student_name || '').toLowerCase().includes(q) ||
          (task.student_id || '').toLowerCase().includes(q) ||
          (task.guardian_name || '').toLowerCase().includes(q) ||
          (task.guardian_phone || '').includes(q) ||
          (task.batch_code || '').toLowerCase().includes(q) ||
          (task.title || '').toLowerCase().includes(q)
        if (!match) return false
      }

      // Track Filter
      if (trackFilter !== 'all' && task.track !== trackFilter) return false

      // Batch Filter
      if (batchFilter !== 'all' && task.batch_code !== batchFilter) return false

      // Category tab
      if (taskCategoryFilter === 'today' && task.category !== 'today') return false
      if (taskCategoryFilter === 'overdue' && task.category !== 'overdue') return false
      if (taskCategoryFilter === 'upcoming' && task.category !== 'upcoming') return false
      if (taskCategoryFilter === 'cleared' && task.category !== 'cleared') return false
      if (taskCategoryFilter === 'all' && task.category === 'cleared') return false

      return true
    })
  }, [dateFilteredTasks, search, trackFilter, batchFilter, taskCategoryFilter])

  // Filtered Ledgers for Full Table View
  const filteredLedgers = useMemo(() => {
    return ledgers.filter((item) => {
      if (!item) return false

      // Search
      if (search.trim()) {
        const q = search.toLowerCase()
        const match =
          (item.student_name || '').toLowerCase().includes(q) ||
          (item.student_id || '').toLowerCase().includes(q) ||
          (item.guardian_name || '').toLowerCase().includes(q) ||
          (item.guardian_phone || '').includes(q) ||
          (item.batch_code || '').toLowerCase().includes(q)
        if (!match) return false
      }

      // Status Tab
      if (statusTab === 'overdue' && !item.is_overdue) return false
      if (statusTab === 'partial' && (Number(item.balance_due) <= 0 || Number(item.paid_amount) <= 0)) return false
      if (statusTab === 'promised' && !item.commitment) return false
      if (statusTab === 'cleared' && Number(item.balance_due) > 0) return false

      // Aging Bucket Filter
      if (bucketFilter !== 'all' && item.aging_bucket !== bucketFilter) return false

      // Track Filter
      if (trackFilter !== 'all' && item.track !== trackFilter) return false

      // Batch Filter
      if (batchFilter !== 'all' && item.batch_code !== batchFilter) return false

      return true
    })
  }, [ledgers, search, statusTab, bucketFilter, trackFilter, batchFilter])

  // ==========================================
  // CALENDAR COMPUTATION LOGIC
  // ==========================================
  const calendarDays = useMemo(() => {
    const safeYear = Number(calendarYear) || new Date().getFullYear()
    const safeMonth = Number(calendarMonth) || 0
    const firstDay = new Date(safeYear, safeMonth, 1).getDay() // 0 = Sunday
    const daysInMonth = new Date(safeYear, safeMonth + 1, 0).getDate()

    const days = []
    // Leading empty days
    for (let i = 0; i < firstDay; i++) {
      days.push({ dayNumber: null, dateStr: null, isCurrentMonth: false, tasks: [], totalAmount: 0 })
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      const monthStr = String(safeMonth + 1).padStart(2, '0')
      const dayStr = String(d).padStart(2, '0')
      const dateStr = `${safeYear}-${monthStr}-${dayStr}`

      const dayTasks = collectionTasks.filter((t) => {
        if (!t || t.due_date !== dateStr) return false
        if (calendarFilter === 'overdue' && t.category !== 'overdue') return false
        if (calendarFilter === 'today' && t.category !== 'today') return false
        if (calendarFilter === 'upcoming' && t.category !== 'upcoming') return false
        return true
      })

      const dayTotalAmount = dayTasks.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)

      days.push({
        dayNumber: d,
        dateStr: dateStr,
        isCurrentMonth: true,
        isToday: dateStr === todayDateStr,
        tasks: dayTasks,
        totalAmount: dayTotalAmount,
      })
    }

    return days
  }, [calendarYear, calendarMonth, collectionTasks, calendarFilter, todayDateStr])

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]

  const prevMonth = () => {
    if (calendarMonth === 0) {
      setCalendarMonth(11)
      setCalendarYear((y) => y - 1)
    } else {
      setCalendarMonth((m) => m - 1)
    }
  }

  const nextMonth = () => {
    if (calendarMonth === 11) {
      setCalendarMonth(0)
      setCalendarYear((y) => y + 1)
    } else {
      setCalendarMonth((m) => m + 1)
    }
  }

  const jumpToToday = () => {
    const now = new Date()
    setCalendarYear(now.getFullYear())
    setCalendarMonth(now.getMonth())
    setSelectedCalendarDate(todayDateStr)
  }

  // Selected Date Tasks for Calendar Detail
  const selectedDateTasks = useMemo(() => {
    if (!selectedCalendarDate) return []
    return collectionTasks.filter((t) => t?.due_date === selectedCalendarDate)
  }, [collectionTasks, selectedCalendarDate])

  // Open Student Fees Profile & Collect Modal
  const handleOpenCollect = (item, customAmount = null) => {
    if (!item) return
    setCollectTarget(item)
    setSelectedInstallment(null)
    setCollectAllMode(false)
    setManualAllocationMode(false)
    setManualAllocations({})
    setShowInstallmentEditor(false)
    setEditableInstallments(Array.isArray(item.fee_schedule) ? item.fee_schedule : [])
    const tot = Number(item.total_amount) || 0
    const bal = Number(item.balance_due) || 0
    setCollectTotalFee(tot)
    if (customAmount !== null && Number(customAmount) !== bal) {
      setCollectMode('custom')
      setCollectAmount(Number(customAmount))
    } else {
      setCollectMode(bal > 0 ? 'due' : 'custom')
      setCollectAmount(bal > 0 ? bal : 0)
    }
    setCollectMethod('UPI')
    setCollectDate(new Date().toISOString().slice(0, 10))
    setCollectRef('')
    setCollectNotes(`Settlement for invoice ${item.invoice_no || item.student_id || ''}`)
  }

  // Handle Payment Submit
  const handleConfirmCollect = async (e) => {
    e.preventDefault()
    if (!collectTarget || isSubmitting) return
    const amt = Math.round((Number(collectAmount) || 0) * 100) / 100
    const totAmt = Math.max(0, Number(collectTotalFee) || 0)
    const dueNowCheck = Math.max(0, totAmt - (Number(collectTarget.paid_amount) || 0))

    if (amt <= 0) {
      alert('Payment amount must be greater than zero.')
      return
    }
    if (amt > dueNowCheck + 0.01) {
      alert(`Payment amount (₹${formatCurrency(amt)}) cannot exceed the outstanding student balance (₹${formatCurrency(dueNowCheck)}).`)
      return
    }

    let allocationsPayload = undefined
    if (collectAllMode && manualAllocationMode) {
      const entries = Object.entries(manualAllocations)
        .map(([instId, val]) => ({ installment_id: Number(instId), amount: Math.round((Number(val) || 0) * 100) / 100 }))
        .filter((x) => x.amount > 0)
      const allocSum = entries.reduce((s, x) => s + x.amount, 0)
      if (Math.abs(allocSum - amt) > 0.01) {
        alert(`Total manual allocations (₹${formatCurrency(allocSum)}) must equal the payment amount (₹${formatCurrency(amt)}).`)
        return
      }
      allocationsPayload = entries
    } else if (selectedInstallment) {
      const instDue = Number(selectedInstallment.due_amount ?? Math.max(0, Number(selectedInstallment.amount) - Number(selectedInstallment.paid_amount || 0)))
      if (amt > instDue + 0.01) {
        alert(`Payment (₹${formatCurrency(amt)}) exceeds ${selectedInstallment.label} remaining due (₹${formatCurrency(instDue)}). Use 'Collect All Installments' to pay across multiple installments.`)
        return
      }
    }

    setIsSubmitting(true)
    try {
      const res = await apiService.collectFeePayment({
        student_id: collectTarget.student_id,
        total_amount: totAmt,
        amount: amt,
        method: collectMethod,
        payment_date: collectDate,
        transaction_ref: collectRef.trim(),
        notes: collectNotes,
        idempotency_key: `${collectTarget.student_id}-${Date.now()}-${amt}`,
        ...(selectedInstallment?.id ? { installment_id: selectedInstallment.id } : {}),
        ...(allocationsPayload ? { allocations: allocationsPayload } : {}),
      })

      const srvLedger = res?.data?.ledger || {}
      const newPaid = srvLedger.paid_amount ?? (Number(collectTarget.paid_amount || 0) + amt)
      const newBal = srvLedger.balance_due ?? Math.max(0, totAmt - newPaid)
      const advAmt = srvLedger.advance_amount ?? Math.max(0, newPaid - totAmt)
      const updatedItem = {
        ...collectTarget,
        total_amount: srvLedger.total_fee ?? totAmt,
        paid_amount: newPaid,
        balance_due: newBal,
        advance_amount: advAmt,
        due_date: srvLedger.due_date ?? collectTarget.due_date,
        fee_schedule: Array.isArray(srvLedger.fee_schedule) ? srvLedger.fee_schedule : collectTarget.fee_schedule,
        paid_pct: totAmt > 0 ? Math.round((newPaid / totAmt) * 100) : 100,
        status: srvLedger.status || (advAmt > 0 ? 'Advance Paid' : (newBal <= 0 ? 'Paid' : 'Partial Payment')),
        is_overdue: newBal > 0 && collectTarget.is_overdue,
      }

      // Update local ledger & keep full-page profile live
      setLedgers((prev) =>
        prev.map((l) => (l?.student_id === collectTarget.student_id ? { ...l, ...updatedItem } : l))
      )
      setCollectTarget(updatedItem)
      setCollectMode(newBal > 0 ? 'due' : 'custom')
      setCollectAmount(newBal > 0 ? newBal : 0)
      setCollectRef('')

      const createdTxn = res?.data?.transaction
      if (createdTxn) {
        setTransactions((prev) => [createdTxn, ...prev])
        setReceiptTarget({ ...createdTxn, phone: collectTarget.phone || '' })
      }
      setSelectedInstallment(null)
      setCollectAllMode(false)
      setManualAllocationMode(false)
      setManualAllocations({})

      showToast(`Payment of ₹${formatCurrency(amt)} recorded in ledger for ${collectTarget.student_name}.`)
    } catch (err) {
      alert(err?.response?.data?.messages ? Object.values(err.response.data.messages).join('\n') : (err?.response?.data?.message || err.message || 'Payment collection failed.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSaveInstallmentPlan = async () => {
    if (!collectTarget) return
    const totAmt = Math.max(0, Number(collectTotalFee) || 0)
    setIsSubmitting(true)
    try {
      const res = await apiService.saveFeeSchedule({
        student_id: collectTarget.student_id,
        total_amount: totAmt,
        fee_schedule: editableInstallments,
        actor: 'Admin',
      })
      const snap = res?.data || {}
      const updatedItem = {
        ...collectTarget,
        total_amount: snap.total_fee ?? totAmt,
        paid_amount: snap.paid_amount ?? collectTarget.paid_amount,
        balance_due: snap.balance_due ?? Math.max(0, totAmt - (Number(collectTarget.paid_amount) || 0)),
        fee_schedule: Array.isArray(snap.fee_schedule) ? snap.fee_schedule : editableInstallments,
        due_date: snap.due_date ?? collectTarget.due_date,
        status: snap.status ?? collectTarget.status,
      }
      setLedgers((prev) => prev.map((l) => (l?.student_id === collectTarget.student_id ? { ...l, ...updatedItem } : l)))
      setCollectTarget(updatedItem)
      setEditableInstallments(updatedItem.fee_schedule || [])
      setShowInstallmentEditor(false)
      showToast('Fee & installment schedule updated safely.')
    } catch (err) {
      alert(err?.response?.data?.messages ? Object.values(err.response.data.messages).join('\n') : (err?.response?.data?.message || err.message || 'Failed to update schedule.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleReversePayment = async (txn) => {
    if (!txn?.id) return
    const reason = window.prompt(`Reverse receipt ${txn.receipt_no || txn.receipt_number} (₹${formatCurrency(txn.amount)})?\nEnter reversal reason:`, 'Incorrect entry / Refund')
    if (reason === null) return
    setIsSubmitting(true)
    try {
      const res = await apiService.reverseFeePayment({
        payment_id: txn.id,
        reason: reason.trim() || 'Reversed by administrator',
        role: 'admin',
        actor: 'Admin',
      })
      const snap = res?.data?.ledger || {}
      setTransactions((prev) =>
        prev.map((t) => (t.id === txn.id ? { ...t, payment_status: 'Reversed', status: 'Reversed', notes: `${t.notes ? t.notes + ' | ' : ''}REVERSED: ${reason}` } : t))
      )
      if (collectTarget) {
        const updatedItem = {
          ...collectTarget,
          total_amount: snap.total_fee ?? collectTarget.total_amount,
          paid_amount: snap.paid_amount ?? collectTarget.paid_amount,
          balance_due: snap.balance_due ?? collectTarget.balance_due,
          fee_schedule: Array.isArray(snap.fee_schedule) ? snap.fee_schedule : collectTarget.fee_schedule,
          status: snap.status ?? collectTarget.status,
        }
        setCollectTarget(updatedItem)
        setLedgers((prev) => prev.map((l) => (l?.student_id === collectTarget.student_id ? { ...l, ...updatedItem } : l)))
      }
      showToast(`Receipt ${txn.receipt_no || txn.receipt_number} reversed.`)
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Failed to reverse payment.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Open Reminder Modal
  const handleOpenRemind = (item, installmentTitle = '', instAmount = 0) => {
    if (!item) return
    setRemindTarget(item)
    setReminderChannel('whatsapp')
    const dueAmt = instAmount > 0 ? Number(instAmount) : (Number(item.balance_due) || 0)
    const instText = installmentTitle ? ` for ${installmentTitle}` : ''
    setCustomReminderMsg(
      `Dear ${item.guardian_name || 'Parent'}, this is an official fee reminder from Bixcel Institute of Technologies. Tuition installment${instText} of ₹${formatCurrency(dueAmt)} for student ${item.student_name || 'Student'} (${item.student_id || ''}) in ${item.track || 'Track'} was due on ${item.due_date || 'scheduled date'}. Please clear the balance via UPI/Netbanking or contact the finance office at accounts@bixcel.edu.`
    )
  }

  // Submit Reminder
  const handleSendReminder = async () => {
    if (!remindTarget) return
    setIsSubmitting(true)
    try {
      await apiService.sendFeeReminder({
        student_id: remindTarget.student_id,
        channel: reminderChannel,
        amount: Number(remindTarget.balance_due) || 0,
      })
      showToast(`Dues notice dispatched via ${reminderChannel.toUpperCase()} to ${remindTarget.guardian_name}.`)
      setRemindTarget(null)
    } catch {
      showToast(`Reminder logged for ${remindTarget.guardian_name}.`)
      setRemindTarget(null)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Open Commitment Modal
  const handleOpenCommitment = (item, instAmount = 0) => {
    if (!item) return
    setCommitmentTarget(item)
    setPromiseDate(item.commitment?.promised_date || todayDateStr)
    setPromiseAmount(instAmount > 0 ? Number(instAmount) : (Number(item.commitment?.amount) || Number(item.balance_due) || 0))
    setPromiseNotes(item.commitment?.notes || 'Promised installment payment.')
  }

  // Save Commitment
  const handleSaveCommitment = async (e) => {
    e.preventDefault()
    if (!commitmentTarget) return
    setIsSubmitting(true)
    try {
      await apiService.saveFeeCommitment({
        student_id: commitmentTarget.student_id,
        promised_date: promiseDate,
        amount: Number(promiseAmount),
        notes: promiseNotes,
      })

      setLedgers((prev) =>
        prev.map((l) => {
          if (l?.student_id === commitmentTarget.student_id) {
            return {
              ...l,
              commitment: {
                promised_date: promiseDate,
                amount: Number(promiseAmount),
                notes: promiseNotes,
              },
            }
          }
          return l
        })
      )

      showToast(`Payment commitment logged for ${commitmentTarget.student_name} (Due: ${promiseDate}).`)
      setCommitmentTarget(null)
    } catch {
      showToast(`Commitment noted for ${commitmentTarget.student_name}.`)
      setCommitmentTarget(null)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 max-w-[1440px] w-full mx-auto">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white shadow-lg font-label text-label-md animate-fade-in">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ========================================================= */}
      {/* FULL-PAGE STUDENT FEES PROFILE & COLLECTION VIEW          */}
      {/* ========================================================= */}
      {collectTarget ? (() => {
        const totalFee = Math.max(0, Number(collectTotalFee) || 0)
        const paidSoFar = Number(collectTarget.paid_amount) || 0
        const dueNow = Math.max(0, totalFee - paidSoFar)
        const payNow = Math.max(0, Number(collectAmount) || 0)
        const newRemaining = Math.max(0, dueNow - payNow)
        const pctPaid = totalFee > 0 ? Math.min(100, Math.round((paidSoFar / totalFee) * 100)) : 100
        const scheduleList = Array.isArray(collectTarget.fee_schedule) ? collectTarget.fee_schedule : []
        const totalScheduledDue = scheduleList.reduce((s, x) => s + (Number(x.due_amount ?? Math.max(0, Number(x.amount || 0) - Number(x.paid_amount || 0))) || 0), 0)
        const studentTxnsAll = transactions.filter(
          (t) =>
            (t.student_id && collectTarget.student_id && t.student_id === collectTarget.student_id) ||
            (t.student_name && collectTarget.student_name && t.student_name.toLowerCase() === collectTarget.student_name.toLowerCase())
        )
        const studentTxns = studentTxnsAll.filter((t) => {
          const q = historySearch.trim().toLowerCase()
          if (q && !(t.receipt_no || t.receipt_number || '').toLowerCase().includes(q) && !(t.txn_id || '').toLowerCase().includes(q)) return false
          if (historyMethod !== 'all' && (t.method || '').toLowerCase() !== historyMethod.toLowerCase()) return false
          if (historyDate && String(t.payment_date || '').slice(0, 10) !== historyDate) return false
          if (historyInstallment !== 'all' && !String(t.installment_number || t.installment_label_snapshot || '').includes(`#${historyInstallment}`)) return false
          return true
        })

        return (
          <div className="flex flex-col gap-4 animate-fadeIn">
            {/* Top Navigation Header */}
            <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCollectTarget(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                  <span>Back to Fee Balance</span>
                </button>
                <div>
                  <h1 className="font-title text-base font-bold text-light-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-light-primary text-[20px]">
                      account_balance_wallet
                    </span>
                    Student Fees Profile — {collectTarget.student_name}
                  </h1>
                  <p className="text-xs text-light-on-surface-variant">
                    {collectTarget.student_id} • Invoice: {collectTarget.invoice_no || '--'} • Due Date: {collectTarget.due_date || '--'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDemandNoticeTarget(collectTarget)}
                  className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold hover:bg-light-surface-container-low inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">receipt_long</span>
                  Demand Notice
                </button>
                {dueNow > 0 && (
                  <button
                    type="button"
                    onClick={() => handleOpenRemind(collectTarget)}
                    className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold hover:bg-light-surface-container-low inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">send</span>
                    Send Reminder
                  </button>
                )}
              </div>
            </div>

            {/* 2-Column Full Page Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* LEFT 7 COLS: Student Details + Total Fee Breakdown + Installments + Payment History */}
              <div className="lg:col-span-7 flex flex-col gap-4">
                {/* 1. Student Details Card */}
                <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-light-primary/15 text-light-primary font-bold text-base flex items-center justify-center shrink-0">
                        {getInitials(collectTarget.student_name || 'ST')}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-light-on-surface">{collectTarget.student_name}</div>
                        <div className="font-mono text-xs text-light-on-surface-variant">
                          {collectTarget.student_id} • {collectTarget.batch_code || '--'}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        dueNow <= 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {dueNow <= 0 ? 'Fully Paid' : collectTarget.status || 'Partial / Pending'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-light-outline-variant/60 text-xs">
                    <div>
                      <span className="text-[10px] text-light-on-surface-variant block uppercase font-semibold">Course / Track</span>
                      <span className="font-semibold text-light-on-surface">{collectTarget.track || 'General'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-light-on-surface-variant block uppercase font-semibold">Phone</span>
                      <span className="font-mono">{collectTarget.phone || '--'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-light-on-surface-variant block uppercase font-semibold">Email</span>
                      <span className="truncate block">{collectTarget.email || '--'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-light-on-surface-variant block uppercase font-semibold">Next Due Date</span>
                      <span className="font-mono font-semibold">{collectTarget.due_date || '--'}</span>
                    </div>
                  </div>
                </div>

                {/* 2. Total Fee Breakdown Card */}
                <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-title text-sm font-bold text-light-on-surface">Total Fee Breakdown</h2>
                    <span className="text-xs font-bold text-light-primary">{pctPaid}% Collected</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${pctPaid}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-2.5 rounded-lg bg-light-surface-container-low/60 border border-light-outline-variant">
                      <div className="text-[10px] font-semibold text-light-on-surface-variant uppercase mb-1">
                        Total Fee (Editable ₹)
                      </div>
                      <input
                        type="number"
                        min="0"
                        value={collectTotalFee}
                        onChange={(e) => setCollectTotalFee(e.target.value)}
                        className="w-full px-2 py-1 text-xs font-mono font-bold rounded border border-light-outline-variant bg-white"
                      />
                    </div>
                    <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200">
                      <div className="text-[10px] font-semibold text-emerald-800 uppercase">Paid So Far</div>
                      <div className="font-mono font-bold text-sm text-emerald-700 mt-1">
                        ₹{formatCurrency(paidSoFar)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-rose-50/50 border border-rose-200">
                      <div className="text-[10px] font-semibold text-rose-800 uppercase">Current Due</div>
                      <div className="font-mono font-bold text-sm text-rose-600 mt-1">
                        ₹{formatCurrency(dueNow)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-sky-50/50 border border-sky-200">
                      <div className="text-[10px] font-semibold text-sky-900 uppercase">Balance After Pay</div>
                      <div className="font-mono font-bold text-sm text-sky-800 mt-1">
                        ₹{formatCurrency(newRemaining)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Installment Breakdown Card */}
                <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface overflow-hidden">
                  <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low/40 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-title text-sm font-bold text-light-on-surface">
                      Installment Breakdown ({scheduleList.length})
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditableInstallments(scheduleList.map((x) => ({ ...x })))
                          setShowInstallmentEditor((s) => !s)
                        }}
                        className="px-2.5 py-1 rounded border border-light-outline-variant bg-white text-[11px] font-semibold hover:bg-light-surface-container-low cursor-pointer"
                      >
                        {showInstallmentEditor ? 'Close Editor' : 'Manage Installments'}
                      </button>
                      {scheduleList.length > 0 && dueNow > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedInstallment(null)
                            setCollectAllMode(true)
                            setCollectMode('due')
                            setCollectAmount(totalScheduledDue || dueNow)
                          }}
                          className="px-2.5 py-1 rounded bg-light-primary text-white text-[11px] font-bold hover:bg-light-primary-container cursor-pointer"
                        >
                          Collect All Installments (₹{formatCurrency(totalScheduledDue || dueNow)})
                        </button>
                      )}
                    </div>
                  </div>

                  {showInstallmentEditor && (
                    <div className="p-4 border-b border-light-outline-variant bg-light-surface-container-low/30 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold">Edit / Divide Installments (Preserves Paid History)</span>
                        <div className="flex flex-wrap items-center gap-1">
                          {[2, 3, 4].map((cnt) => (
                            <button
                              key={cnt}
                              type="button"
                              onClick={() => {
                                const paidRows = editableInstallments.filter((r) => (Number(r.paid_amount) || 0) > 0)
                                const paidSum = paidRows.reduce((s, r) => s + Number(r.amount || 0), 0)
                                const rem = Math.max(0, totalFee - paidSum)
                                const base = Math.floor(rem / cnt)
                                const extra = rem - base * cnt
                                const newRows = Array.from({ length: cnt }, (_, i) => {
                                  const d = new Date()
                                  d.setDate(d.getDate() + 30 * (i + 1))
                                  return {
                                    label: `Installment ${paidRows.length + i + 1}`,
                                    due_date: d.toISOString().slice(0, 10),
                                    amount: i === 0 ? base + extra : base,
                                    paid_amount: 0,
                                  }
                                })
                                setEditableInstallments([...paidRows, ...newRows])
                              }}
                              className="px-2 py-0.5 rounded border border-light-outline-variant bg-white text-[10px] font-semibold"
                            >
                              Divide Remaining ÷ {cnt}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              const d = new Date()
                              d.setDate(d.getDate() + 30 * (editableInstallments.length + 1))
                              setEditableInstallments((prev) => [
                                ...prev,
                                { label: `Installment ${prev.length + 1}`, due_date: d.toISOString().slice(0, 10), amount: 0, paid_amount: 0 },
                              ])
                            }}
                            className="px-2 py-0.5 rounded bg-light-primary/10 text-light-primary text-[10px] font-bold"
                          >
                            + Add
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {editableInstallments.map((row, i) => {
                          const hasPaid = (Number(row.paid_amount) || 0) > 0
                          return (
                            <div key={row.id || i} className="grid grid-cols-12 gap-2 items-center">
                              <input
                                type="text"
                                value={row.label || ''}
                                onChange={(e) => setEditableInstallments((prev) => prev.map((r, idx) => (idx === i ? { ...r, label: e.target.value } : r)))}
                                className="col-span-4 px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                              />
                              <input
                                type="date"
                                value={row.due_date || ''}
                                onChange={(e) => setEditableInstallments((prev) => prev.map((r, idx) => (idx === i ? { ...r, due_date: e.target.value } : r)))}
                                className="col-span-4 px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                              />
                              <input
                                type="number"
                                min={hasPaid ? Number(row.paid_amount) : 0}
                                value={row.amount ?? 0}
                                onChange={(e) => setEditableInstallments((prev) => prev.map((r, idx) => (idx === i ? { ...r, amount: Number(e.target.value) || 0 } : r)))}
                                className="col-span-3 px-2 py-1 text-xs font-mono rounded border border-light-outline-variant bg-white"
                              />
                              <button
                                type="button"
                                disabled={hasPaid}
                                onClick={() => setEditableInstallments((prev) => prev.filter((_, idx) => idx !== i))}
                                className="col-span-1 text-rose-600 disabled:opacity-30 flex justify-center"
                                title={hasPaid ? 'Cannot remove installment with recorded payments' : 'Remove'}
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                              </button>
                            </div>
                          )
                        })}
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleSaveInstallmentPlan}
                          disabled={isSubmitting}
                          className="px-3 py-1 rounded bg-light-primary text-white text-xs font-bold hover:bg-light-primary-container"
                        >
                          {isSubmitting ? 'Saving...' : 'Save Fee & Installments'}
                        </button>
                      </div>
                    </div>
                  )}

                  {scheduleList.length === 0 ? (
                    <div className="p-4 text-xs text-light-on-surface-variant">
                      No installments configured. Click <strong>Manage Installments</strong> to create or split installments.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-light-outline-variant bg-light-surface-container-low/60 text-[10px] font-bold uppercase text-light-on-surface-variant">
                          <th className="px-3.5 py-2">#</th>
                          <th className="px-3 py-2">Installment</th>
                          <th className="px-3 py-2">Due Date</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                          <th className="px-3 py-2 text-right">Paid</th>
                          <th className="px-3 py-2 text-right">Due</th>
                          <th className="px-3 py-2 text-center">Status</th>
                          <th className="px-3.5 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant/60">
                        {scheduleList.map((inst, idx) => {
                          const iAmt = Number(inst.amount || 0)
                          const iPaid = Number(inst.paid_amount ?? 0)
                          const iDue = Number(inst.due_amount ?? Math.max(0, iAmt - iPaid))
                          const iStatus = inst.status || (iDue <= 0 ? 'Paid' : iPaid > 0 ? 'Partially Paid' : 'Pending')
                          const iPct = iAmt > 0 ? Math.min(100, Math.round((iPaid / iAmt) * 100)) : 100
                          return (
                            <tr key={inst.id || idx} className="hover:bg-light-surface-container-low/30">
                              <td className="px-3.5 py-2 font-mono text-light-on-surface-variant">{inst.installment_number || idx + 1}</td>
                              <td className="px-3 py-2">
                                <div className="font-semibold">{inst.label || `Installment ${idx + 1}`}</div>
                                <div className="w-24 h-1 rounded-full bg-slate-200 overflow-hidden mt-1">
                                  <div className="h-full bg-emerald-600" style={{ width: `${iPct}%` }} />
                                </div>
                              </td>
                              <td className="px-3 py-2 font-mono">{inst.due_date || '--'}</td>
                              <td className="px-3 py-2 font-mono text-right">₹{formatCurrency(iAmt)}</td>
                              <td className="px-3 py-2 font-mono text-emerald-700 text-right">₹{formatCurrency(iPaid)}</td>
                              <td className="px-3 py-2 font-mono font-bold text-right">₹{formatCurrency(iDue)}</td>
                              <td className="px-3 py-2 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    iStatus === 'Paid'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : iStatus === 'Partially Paid' || iStatus === 'Partial'
                                        ? 'bg-amber-100 text-amber-800'
                                        : iStatus === 'Overdue'
                                          ? 'bg-rose-100 text-rose-800'
                                          : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {iStatus}
                                </span>
                              </td>
                              <td className="px-3.5 py-2 text-right">
                                {iDue > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedInstallment(inst)
                                      setCollectAllMode(false)
                                      setCollectMode('custom')
                                      setCollectAmount(iDue)
                                    }}
                                    className="px-2.5 py-1 rounded border border-light-primary/40 text-light-primary text-[11px] font-semibold hover:bg-light-primary/10 cursor-pointer"
                                  >
                                    Collect
                                  </button>
                                ) : (
                                  <span className="text-[10px] font-bold text-emerald-700">✓ Settled</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* 4. All Student Payment History Card */}
                <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface overflow-hidden">
                  <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low/40 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-title text-sm font-bold text-light-on-surface">
                      Student Payment History ({studentTxns.length})
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="search"
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        placeholder="Search REC-#..."
                        className="px-2 py-1 text-[11px] rounded border border-light-outline-variant bg-white w-28"
                      />
                      <input
                        type="date"
                        value={historyDate}
                        onChange={(e) => setHistoryDate(e.target.value)}
                        className="px-2 py-1 text-[11px] rounded border border-light-outline-variant bg-white"
                      />
                      <select
                        value={historyMethod}
                        onChange={(e) => setHistoryMethod(e.target.value)}
                        className="px-2 py-1 text-[11px] rounded border border-light-outline-variant bg-white"
                      >
                        <option value="all">All Methods</option>
                        <option value="Cash">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Card">Card</option>
                        <option value="Other">Other</option>
                      </select>
                      <select
                        value={historyInstallment}
                        onChange={(e) => setHistoryInstallment(e.target.value)}
                        className="px-2 py-1 text-[11px] rounded border border-light-outline-variant bg-white"
                      >
                        <option value="all">All Inst.</option>
                        {scheduleList.map((inst, idx) => (
                          <option key={inst.id || idx} value={inst.installment_number || idx + 1}>
                            Inst #{inst.installment_number || idx + 1}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-light-outline-variant bg-light-surface-container-low/60 text-[10px] font-bold uppercase text-light-on-surface-variant">
                          <th className="px-3 py-2">Date</th>
                          <th className="px-3 py-2">Receipt / Ref</th>
                          <th className="px-3 py-2">Inst. #</th>
                          <th className="px-3 py-2">Method</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                          <th className="px-3 py-2 text-center">Status</th>
                          <th className="px-3 py-2">Notes</th>
                          <th className="px-3 py-2 text-right">Receipt Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant/60">
                        {studentTxns.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-6 text-center text-light-on-surface-variant">
                              No payment receipts recorded yet for this student.
                            </td>
                          </tr>
                        ) : (
                          studentTxns.map((t, idx) => {
                            const isRev = (t.payment_status || t.status) === 'Reversed'
                            return (
                              <tr key={t.id || idx} className={`hover:bg-light-surface-container-low/30 ${isRev ? 'opacity-60' : ''}`}>
                                <td className="px-3 py-2 font-mono whitespace-nowrap">
                                  {String(t.payment_date || '').slice(0, 10) || '--'}
                                </td>
                                <td className="px-3 py-2 font-mono">
                                  <div className="font-bold text-light-primary">{t.receipt_number || t.receipt_no || '--'}</div>
                                  <div className="text-[10px] text-light-on-surface-variant">{t.txn_id || ''}</div>
                                </td>
                                <td className="px-3 py-2 font-mono">{t.installment_number || '--'}</td>
                                <td className="px-3 py-2">{t.method || 'UPI'}</td>
                                <td className="px-3 py-2 font-mono font-bold text-emerald-700 text-right">
                                  ₹{formatCurrency(t.amount)}
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isRev ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                                    {t.payment_status || t.status || 'Success'}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-light-on-surface-variant truncate max-w-[140px]">
                                  {t.notes || '--'}
                                </td>
                                <td className="px-3 py-2 text-right whitespace-nowrap space-x-1">
                                  <button
                                    type="button"
                                    onClick={() => setReceiptTarget({ ...t, phone: collectTarget.phone || '' })}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-primary/30 text-light-primary hover:bg-light-primary/10 text-[11px] font-semibold cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[14px]">receipt_long</span>
                                    <span>Receipt</span>
                                  </button>
                                  {!isRev && (
                                    <button
                                      type="button"
                                      onClick={() => handleReversePayment(t)}
                                      className="inline-flex items-center px-1.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 text-[10px] font-semibold cursor-pointer"
                                      title="Reverse / Refund Payment"
                                    >
                                      Reverse
                                    </button>
                                  )}
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* RIGHT 5 COLS: Collect Amount Panel */}
              <div className="lg:col-span-5 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 bg-sidebar text-white flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-light-primary">payments</span>
                  <div>
                    <h3 className="font-title text-sm font-bold">Collect Payment</h3>
                    <p className="text-[11px] text-white/75">Choose Due Amount or Custom Amount</p>
                  </div>
                </div>

                <form onSubmit={handleConfirmCollect} className="p-5 flex flex-col gap-4">
                  {/* Selected Installment Context */}
                  {selectedInstallment && (
                    <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-900">
                          Collecting Installment #{selectedInstallment.installment_number || 1}: {selectedInstallment.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedInstallment(null)}
                          className="text-[11px] font-semibold text-amber-800 hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
                        <div>Total: <strong className="font-mono">₹{formatCurrency(selectedInstallment.amount)}</strong></div>
                        <div>Paid: <strong className="font-mono text-emerald-700">₹{formatCurrency(selectedInstallment.paid_amount)}</strong></div>
                        <div>Due: <strong className="font-mono text-rose-700">₹{formatCurrency(selectedInstallment.due_amount)}</strong></div>
                      </div>
                    </div>
                  )}

                  {/* Collect All Installments Allocation Mode */}
                  {collectAllMode && scheduleList.some((x) => (Number(x.due_amount) || 0) > 0) && (
                    <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sky-900">Collect All Installments</span>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={manualAllocationMode}
                            onChange={(e) => setManualAllocationMode(e.target.checked)}
                          />
                          <span>Manual Allocation</span>
                        </label>
                      </div>
                      {!manualAllocationMode ? (
                        <p className="text-[11px] text-sky-800">
                          Payment will be automatically allocated across unpaid installments in due-date order.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {scheduleList
                            .filter((x) => (Number(x.due_amount) || 0) > 0)
                            .map((inst) => (
                              <div key={inst.id} className="flex items-center justify-between gap-2">
                                <span className="text-[11px] truncate">
                                  #{inst.installment_number} {inst.label} (Due ₹{formatCurrency(inst.due_amount)})
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  max={inst.due_amount}
                                  step="any"
                                  value={manualAllocations[inst.id] ?? ''}
                                  onChange={(e) => {
                                    const nextMap = { ...manualAllocations, [inst.id]: e.target.value }
                                    setManualAllocations(nextMap)
                                    const sum = Object.values(nextMap).reduce((s, v) => s + (Number(v) || 0), 0)
                                    if (sum > 0) {
                                      setCollectMode('custom')
                                      setCollectAmount(sum)
                                    }
                                  }}
                                  placeholder="0"
                                  className="w-24 px-2 py-1 text-xs font-mono rounded border border-sky-300 bg-white text-right"
                                />
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Two Payment Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCollectMode('due')
                        setCollectAmount(dueNow > 0 ? dueNow : 0)
                      }}
                      className={`p-3 rounded-lg border text-left transition-all ${
                        collectMode === 'due'
                          ? 'border-light-primary bg-light-primary/10 ring-1 ring-light-primary/40'
                          : 'border-light-outline-variant bg-white hover:bg-light-surface-container-low/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-light-on-surface">1. Pay Due Amount</span>
                        <span className="material-symbols-outlined text-[16px] text-light-primary">
                          {collectMode === 'due' ? 'radio_button_checked' : 'radio_button_unchecked'}
                        </span>
                      </div>
                      <div className="font-mono text-sm font-extrabold text-light-primary mt-1">
                        ₹{formatCurrency(dueNow)}
                      </div>
                      <div className="text-[10px] text-light-on-surface-variant">Full outstanding balance</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCollectMode('custom')}
                      className={`p-3 rounded-lg border text-left transition-all ${
                        collectMode === 'custom'
                          ? 'border-light-primary bg-light-primary/10 ring-1 ring-light-primary/40'
                          : 'border-light-outline-variant bg-white hover:bg-light-surface-container-low/50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-light-on-surface">2. Custom Amount</span>
                        <span className="material-symbols-outlined text-[16px] text-light-primary">
                          {collectMode === 'custom' ? 'radio_button_checked' : 'radio_button_unchecked'}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-light-on-surface mt-1">Partial or Extra</div>
                      <div className="text-[10px] text-light-on-surface-variant">Any custom ₹ amount</div>
                    </button>
                  </div>

                  {/* Amount Input + Chips */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                      <label className="font-label text-label-xs font-semibold text-light-on-surface">
                        Collection Amount (₹) *
                      </label>
                      <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        {dueNow > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setCollectMode('custom')
                                setCollectAmount(Math.round(dueNow * 0.5))
                              }}
                              className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                            >
                              50%
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCollectMode('custom')
                                setCollectAmount(Math.round(dueNow * 0.25))
                              }}
                              className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                            >
                              25%
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCollectMode('custom')
                            setCollectAmount(5000)
                          }}
                          className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                        >
                          ₹5,000
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCollectMode('custom')
                            setCollectAmount(10000)
                          }}
                          className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                        >
                          ₹10,000
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCollectMode('custom')
                            setCollectAmount(20000)
                          }}
                          className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                        >
                          ₹20,000
                        </button>
                      </div>
                    </div>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      value={collectAmount}
                      onChange={(e) => {
                        setCollectMode('custom')
                        setCollectAmount(e.target.value)
                      }}
                      className="w-full px-3 py-2 rounded-lg font-mono text-base font-bold border border-light-outline-variant text-light-on-surface bg-white dark:bg-dark-surface-container focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </div>

                  {/* Method, Date, Ref, Notes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-label text-label-xs font-semibold mb-1">Payment Method *</label>
                      <select
                        value={collectMethod}
                        onChange={(e) => setCollectMethod(e.target.value)}
                        className="w-full px-3 py-1.5 rounded text-xs bg-white border border-light-outline-variant"
                      >
                        <option value="Bank Transfer">Bank Transfer / NEFT / IMPS</option>
                        <option value="UPI">UPI (Google Pay, PhonePe, Paytm)</option>
                        <option value="Credit Card">Credit Card / Debit Card</option>
                        <option value="Cash">Cash Receipt</option>
                        <option value="Cheque">Demand Draft / Cheque</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-label text-label-xs font-semibold mb-1">Payment Date</label>
                      <input
                        type="date"
                        value={collectDate}
                        onChange={(e) => setCollectDate(e.target.value)}
                        className="w-full px-3 py-1.5 rounded text-xs bg-white border border-light-outline-variant"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-xs font-semibold mb-1">Transaction Ref / Cheque #</label>
                      <input
                        type="text"
                        value={collectRef}
                        onChange={(e) => setCollectRef(e.target.value)}
                        placeholder="Optional UTR / Ref #"
                        className="w-full px-3 py-1.5 rounded-lg text-xs bg-white border border-light-outline-variant"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-label-xs font-semibold mb-1">Notes / Remarks</label>
                      <input
                        type="text"
                        value={collectNotes}
                        onChange={(e) => setCollectNotes(e.target.value)}
                        placeholder="e.g. Partial settlement"
                        className="w-full px-3 py-1.5 rounded-lg text-xs bg-white border border-light-outline-variant"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || payNow <= 0}
                    className="w-full py-2.5 rounded-lg bg-light-primary text-white text-xs font-bold hover:bg-light-primary-container shadow-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[18px]">check_circle</span>
                    <span>
                      {isSubmitting ? 'Saving to Ledger...' : `Collect ₹${formatCurrency(payNow)} & Store in Ledger`}
                    </span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        )
      })() : (
      <>
      {/* Screen Header */}
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded bg-light-primary-tint dark:bg-dark-primary-tint text-light-primary dark:text-dark-primary inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[17px]">account_balance_wallet</span>
            </span>
            <h1 className="font-title text-[18px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Fee Balance &amp; Scheduled Dues
            </h1>
          </div>
          <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Track multi-date scheduled installments, actionable collection tasks, today's recovery targets, and calendar schedules.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-bright text-light-on-surface dark:text-dark-on-surface font-label text-xs font-semibold hover:bg-light-surface-container-low transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">payments</span>
              <span>All Invoices</span>
            </button>
          )}

          <button
            type="button"
            onClick={loadBalanceData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-bright text-light-on-surface dark:text-dark-on-surface font-label text-xs font-semibold hover:bg-light-surface-container-low transition-colors cursor-pointer"
          >
            <span className={`material-symbols-outlined text-[15px] ${loading ? 'animate-spin' : ''}`}>sync</span>
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const count = overdueTasks.length
              if (window.confirm(`Broadcast dues reminders to ${count} students with overdue scheduled installments?`)) {
                showToast(`Payment notices queued for ${count} students.`)
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-600 text-white hover:bg-amber-700 font-label text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">campaign</span>
            <span>Broadcast Overdue Notices ({overdueTasks.length})</span>
          </button>
        </div>
      </section>

      {/* Date Range Filter Bar (Defaults to Current Month 1st - Last Day) */}
      <section className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
            <span className="material-symbols-outlined text-[16px] text-light-primary">date_range</span>
            <span>Dues Period:</span>
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs">
            <span className="text-light-on-surface-variant font-medium">Month</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="px-2 py-1 text-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs">
            <span className="text-light-on-surface-variant font-medium">From</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setSelectedMonth('')
                setFromDate(e.target.value)
              }}
              className="px-2 py-1 text-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs">
            <span className="text-light-on-surface-variant font-medium">To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setSelectedMonth('')
                setToDate(e.target.value)
              }}
              className="px-2 py-1 text-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
            />
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const now = new Date()
              handleMonthChange(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
            }}
            className="px-2.5 py-1 rounded text-xs font-semibold bg-light-primary/10 text-light-primary hover:bg-light-primary/20 transition-colors"
          >
            Current Month
          </button>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setSelectedMonth('')
                setFromDate('')
                setToDate('')
              }}
              className="px-2.5 py-1 rounded text-xs font-semibold border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low transition-colors"
            >
              All Dates
            </button>
          )}
        </div>
      </section>

      {/* 5 Real-Time KPI Cards */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {/* Metric 1: Today's Collection */}
        <article
          onClick={() => {
            setViewMode('tasks')
            setTaskCategoryFilter('today')
          }}
          className={`bg-light-surface-container-lowest dark:bg-dark-surface-bright border rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5 cursor-pointer transition-all ${
            taskCategoryFilter === 'today' && viewMode === 'tasks'
              ? 'border-blue-500 ring-2 ring-blue-500/20'
              : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] text-blue-700 dark:text-blue-300 font-bold uppercase tracking-wider">
              Today's Collection
            </span>
            <span className="w-6 h-6 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]">today</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-[17px] font-bold tabular-nums text-blue-700 dark:text-blue-300">
              ₹{formatCurrency(todayTotalAmount)}
            </span>
            <span className="font-label text-[10px] px-1.5 py-0.2 rounded font-bold bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-200">
              {todayTasks.length} Due Today
            </span>
          </div>
        </article>

        {/* Metric 2: Overdue Dues */}
        <article
          onClick={() => {
            setViewMode('tasks')
            setTaskCategoryFilter('overdue')
          }}
          className={`bg-light-surface-container-lowest dark:bg-dark-surface-bright border rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5 cursor-pointer transition-all ${
            taskCategoryFilter === 'overdue' && viewMode === 'tasks'
              ? 'border-rose-500 ring-2 ring-rose-500/20'
              : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] text-rose-700 dark:text-rose-400 font-bold uppercase tracking-wider">
              Overdue Dues
            </span>
            <span className="w-6 h-6 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]">warning</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-[17px] font-bold tabular-nums text-rose-600 dark:text-rose-400">
              ₹{formatCurrency(overdueTotalAmount)}
            </span>
            <span className="font-label text-[10px] px-1.5 py-0.2 rounded font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-200">
              {overdueTasks.length} Overdue
            </span>
          </div>
        </article>

        {/* Metric 3: Upcoming Scheduled */}
        <article
          onClick={() => {
            setViewMode('tasks')
            setTaskCategoryFilter('upcoming')
          }}
          className={`bg-light-surface-container-lowest dark:bg-dark-surface-bright border rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5 cursor-pointer transition-all ${
            taskCategoryFilter === 'upcoming' && viewMode === 'tasks'
              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
              : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] text-emerald-700 dark:text-emerald-300 font-bold uppercase tracking-wider">
              Upcoming Dues
            </span>
            <span className="w-6 h-6 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]">schedule</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-[17px] font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
              ₹{formatCurrency(upcomingTotalAmount)}
            </span>
            <span className="font-label text-[10px] px-1.5 py-0.2 rounded font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-200">
              {upcomingTasks.length} Scheduled
            </span>
          </div>
        </article>

        {/* Metric 4: Total Outstanding Balance */}
        <article
          onClick={() => {
            setViewMode('ledger')
          }}
          className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5 cursor-pointer hover:border-light-primary"
        >
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium">
              {fromDate || toDate ? 'Outstanding (Selected Range)' : 'Total Outstanding'}
            </span>
            <span className="w-6 h-6 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]">pending_actions</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-[17px] font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface">
              ₹{formatCurrency(fromDate || toDate ? rangeOutstandingAmount : totalOutstanding)}
            </span>
            <span className="font-label text-[10px] text-light-outline">
              All-Time: ₹{formatCurrency(totalOutstanding)}
            </span>
          </div>
        </article>

        {/* Metric 5: Collection Efficiency */}
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium">
              Recovery Efficiency
            </span>
            <span className="w-6 h-6 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]">trending_up</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-headline text-[17px] font-bold tabular-nums text-purple-600 dark:text-purple-400">
              {collectionRate}%
            </span>
            <span className="font-label text-[10px] text-light-outline">
              Billed: ₹{formatCurrency(totalBilled)}
            </span>
          </div>
        </article>
      </section>

      {/* VIEW MODE TABS NAVIGATION */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/60">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('tasks')}
            className={`px-3 py-1.5 rounded-md font-label text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === 'tasks'
                ? 'bg-light-primary text-light-on-primary shadow-xs'
                : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">task_alt</span>
            <span>Collection Task Queue</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {dateFilteredTasks.filter((t) => t.category !== 'cleared').length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`px-3 py-1.5 rounded-md font-label text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === 'calendar'
                ? 'bg-light-primary text-light-on-primary shadow-xs'
                : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">calendar_month</span>
            <span>Collection Calendar</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {monthNames[calendarMonth]?.slice(0, 3)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('ledger')}
            className={`px-3 py-1.5 rounded-md font-label text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === 'ledger'
                ? 'bg-light-primary text-light-on-primary shadow-xs'
                : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">table_chart</span>
            <span>Student Balance Ledger</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {ledgers.length}
            </span>
          </button>
        </div>

        {/* Global Search & Filters Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <span className="material-symbols-outlined text-[16px] text-light-outline absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, installment, phone..."
              className="pl-7 pr-3 py-1 text-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-bright text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary w-56"
            />
          </div>

          <select
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value)}
            className="px-2 py-1 text-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-bright text-light-on-surface dark:text-dark-on-surface focus:outline-none"
          >
            <option value="all">All Tracks</option>
            {tracksList.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* ========================================================= */}
      {/* VIEW 1: COLLECTION TASK QUEUE (Today, Overdue, Upcoming) */}
      {/* ========================================================= */}
      {viewMode === 'tasks' && (
        <section className="flex flex-col gap-3">
          {/* Subcategory Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant pb-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  id: 'today',
                  label: "🔥 Today's Collection",
                  count: todayTasks.length,
                  amount: todayTotalAmount,
                  color: 'border-blue-400 text-blue-700 dark:text-blue-300',
                  activeBg: 'bg-blue-600 text-white',
                },
                {
                  id: 'overdue',
                  label: '⚠️ Overdue Dues',
                  count: overdueTasks.length,
                  amount: overdueTotalAmount,
                  color: 'border-rose-400 text-rose-700 dark:text-rose-300',
                  activeBg: 'bg-rose-600 text-white',
                },
                {
                  id: 'upcoming',
                  label: '⏳ Upcoming Scheduled',
                  count: upcomingTasks.length,
                  amount: upcomingTotalAmount,
                  color: 'border-emerald-400 text-emerald-700 dark:text-emerald-300',
                  activeBg: 'bg-emerald-600 text-white',
                },
                {
                  id: 'all',
                  label: '📋 All Active Dues',
                  count: dateFilteredTasks.filter((t) => t.category !== 'cleared').length,
                  amount: rangeOutstandingAmount,
                  color: 'border-slate-400 text-slate-700 dark:text-slate-300',
                  activeBg: 'bg-light-primary text-light-on-primary',
                },
                {
                  id: 'cleared',
                  label: '✓ Settled / Paid',
                  count: clearedTasks.length,
                  amount: 0,
                  color: 'border-gray-400 text-gray-500',
                  activeBg: 'bg-gray-600 text-white',
                },
              ].map((tab) => {
                const isActive = taskCategoryFilter === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTaskCategoryFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-md font-label text-xs font-bold inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                      isActive
                        ? `${tab.activeBg} border-transparent shadow-xs`
                        : `bg-light-surface-container-lowest dark:bg-dark-surface-bright ${tab.color} hover:bg-light-surface-container-low`
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                        isActive ? 'bg-white/25 text-white' : 'bg-light-surface-container text-light-on-surface'
                      }`}
                    >
                      {tab.count}
                    </span>
                    {tab.amount > 0 && (
                      <span className="text-[10px] font-mono font-normal opacity-90">
                        (₹{formatCurrency(tab.amount)})
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="text-xs text-light-on-surface-variant font-mono">
                Showing <strong>{filteredTasks.length}</strong> scheduled dues
              </div>

              {/* Layout Switcher: Listing vs Cards */}
              <div className="flex items-center bg-light-surface-container-low dark:bg-dark-surface-container p-0.5 rounded border border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setTaskLayout('list')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    taskLayout === 'list'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-bright text-light-on-surface shadow-2xs'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                  title="List View (Table Listing)"
                >
                  <span className="material-symbols-outlined text-[14px]">format_list_bulleted</span>
                  <span>Listing</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTaskLayout('cards')}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    taskLayout === 'cards'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-bright text-light-on-surface shadow-2xs'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                  title="Cards View"
                >
                  <span className="material-symbols-outlined text-[14px]">grid_view</span>
                  <span>Cards</span>
                </button>
              </div>
            </div>
          </div>

          {/* Scheduled Dues Content */}
          {filteredTasks.length === 0 ? (
            <div className="p-12 text-center rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-bright">
              <span className="material-symbols-outlined text-[36px] text-light-outline">checklist_rtl</span>
              <h3 className="font-bold text-sm text-light-on-surface mt-2">No Scheduled Dues in this Queue</h3>
              <p className="text-xs text-light-on-surface-variant mt-1">
                All scheduled installments for this category are settled or no records match your filter criteria.
              </p>
            </div>
          ) : taskLayout === 'list' ? (
            /* LISTING VIEW (Table Listing) */
            <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-bright shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant bg-light-surface-container-low/70 dark:bg-dark-surface-container/70 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant">
                      <th className="py-2.5 px-3 w-12 text-center">#</th>
                      <th className="py-2.5 px-3">Milestone / Installment</th>
                      <th className="py-2.5 px-3">Student &amp; Cohort</th>
                      <th className="py-2.5 px-3">Scheduled Due Date</th>
                      <th className="py-2.5 px-3">Guardian Contact</th>
                      <th className="py-2.5 px-3 text-right">Scheduled Due</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Collection Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant/60 text-xs font-body text-light-on-surface dark:text-dark-on-surface">
                    {filteredTasks.map((task) => {
                      const isOverdue = task.category === 'overdue'
                      const isToday = task.category === 'today'
                      const isCleared = task.category === 'cleared'
                      return (
                        <tr
                          key={task.id}
                          className={`hover:bg-light-surface-container-low/50 transition-colors ${
                            isToday
                              ? 'bg-blue-50/30 dark:bg-blue-950/20'
                              : isOverdue
                              ? 'bg-rose-50/25 dark:bg-rose-950/15'
                              : isCleared
                              ? 'opacity-70'
                              : ''
                          }`}
                        >
                          {/* # Installment Badge */}
                          <td className="py-2.5 px-3 text-center align-middle">
                            <span className="w-6 h-6 rounded-full bg-light-primary-tint text-light-primary font-bold font-mono text-[10px] inline-flex items-center justify-center">
                              #{task.installment_no}
                            </span>
                          </td>

                          {/* Milestone Title */}
                          <td className="py-2.5 px-3 align-middle">
                            <div className="font-bold text-light-on-surface dark:text-dark-on-surface text-[12px]">
                              {task.title}
                            </div>
                            <div className="text-[10px] font-mono text-light-on-surface-variant">
                              Ref: {task.rawLedger?.invoice_no || 'Pending'}
                            </div>
                          </td>

                          {/* Student & Cohort */}
                          <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="w-7 h-7 rounded-full bg-light-primary-tint text-light-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                                {getInitials(task.student_name)}
                              </span>
                              <div>
                                <div className="font-semibold text-light-on-surface text-xs">
                                  {task.student_name}
                                </div>
                                <div className="text-[10px] font-mono text-light-on-surface-variant">
                                  {task.student_id} • {task.batch_code}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Scheduled Due Date & Urgency */}
                          <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                            <div className="font-mono font-bold text-xs text-light-on-surface">
                              {task.due_date}
                            </div>
                            {isToday ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.2 rounded font-bold bg-blue-600 text-white animate-pulse">
                                <span className="material-symbols-outlined text-[11px]">alarm</span>
                                <span>Due Today</span>
                              </span>
                            ) : isOverdue ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.2 rounded font-bold bg-rose-600 text-white">
                                <span className="material-symbols-outlined text-[11px]">error</span>
                                <span>{task.days_overdue}d Overdue</span>
                              </span>
                            ) : isCleared ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.2 rounded font-bold bg-emerald-600 text-white">
                                <span className="material-symbols-outlined text-[11px]">check</span>
                                <span>Settled</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.2 rounded font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                <span>In {task.days_until}d</span>
                              </span>
                            )}
                          </td>

                          {/* Guardian Contact */}
                          <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                            <div className="text-xs font-medium text-light-on-surface">
                              {task.guardian_name || '—'}
                            </div>
                            <div className="flex items-center gap-1.5 font-mono text-[11px] text-light-on-surface-variant">
                              <span>{task.guardian_phone || '—'}</span>
                              {task.guardian_phone && (
                                <a
                                  href={`https://wa.me/${getCleanPhone(task.guardian_phone)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-emerald-600 hover:text-emerald-700"
                                  title="Chat on WhatsApp"
                                >
                                  <span className="material-symbols-outlined text-[13px]">chat</span>
                                </a>
                              )}
                            </div>
                          </td>

                          {/* Scheduled Due Amount */}
                          <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap font-mono font-bold text-sm text-light-on-surface dark:text-dark-on-surface">
                            ₹{formatCurrency(task.amount)}
                            {task.is_partial && (
                              <span className="block text-[10px] font-semibold text-amber-700">
                                Paid ₹{formatCurrency(task.paid_amount)} / ₹{formatCurrency(task.total_amount)}
                              </span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isToday
                                ? 'bg-blue-100 text-blue-800 border border-blue-300'
                                : isOverdue
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : isCleared
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-slate-100 text-slate-800 border border-slate-300'
                            }`}>
                              {task.status}
                            </span>
                            {task.commitment && (
                              <div className="text-[10px] text-blue-600 font-mono mt-0.5 truncate max-w-[130px]" title={task.commitment.notes}>
                                Promised: {task.commitment.promised_date}
                              </div>
                            )}
                          </td>

                          {/* Action Buttons */}
                          <td className="py-2.5 px-3 align-middle text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenRemind(task.rawLedger, task.title, task.amount)}
                                className="p-1 rounded border border-light-outline-variant hover:bg-light-surface-container text-light-on-surface cursor-pointer"
                                title="Send Reminder Notice via WhatsApp / SMS"
                              >
                                <span className="material-symbols-outlined text-[15px] text-amber-600">send</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenCommitment(task.rawLedger, task.amount)}
                                className="p-1 rounded border border-light-outline-variant hover:bg-light-surface-container text-light-on-surface cursor-pointer"
                                title="Log Payment Commitment"
                              >
                                <span className="material-symbols-outlined text-[15px] text-blue-600">handshake</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenCollect(task.rawLedger, task.amount)}
                                className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-bold hover:bg-light-primary-container shadow-2xs inline-flex items-center gap-1 cursor-pointer"
                                title="Collect this installment amount"
                              >
                                <span className="material-symbols-outlined text-[13px]">payments</span>
                                <span>Collect</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* CARDS GRID VIEW */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredTasks.map((task) => {
                const isOverdue = task.category === 'overdue'
                const isToday = task.category === 'today'
                const isCleared = task.category === 'cleared'

                return (
                  <article
                    key={task.id}
                    className={`relative rounded-lg border p-3.5 flex flex-col justify-between gap-3 shadow-2xs transition-all ${
                      isToday
                        ? 'border-blue-400 bg-blue-50/40 dark:bg-blue-950/20 ring-1 ring-blue-400/50'
                        : isOverdue
                        ? 'border-rose-300 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/15'
                        : isCleared
                        ? 'border-light-outline-variant/60 bg-light-surface-container-low/40 opacity-75'
                        : 'border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-bright hover:border-light-primary/60'
                    }`}
                  >
                    {/* Top Row: Milestone Title & Status Pill */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-light-primary-tint text-light-primary text-[10px] font-bold font-mono inline-flex items-center justify-center">
                            #{task.installment_no}
                          </span>
                          <h4 className="font-bold text-xs text-light-on-surface dark:text-dark-on-surface">
                            {task.title}
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono text-light-on-surface-variant block mt-0.5">
                          Invoice Ref: {task.rawLedger?.invoice_no || 'Pending'}
                        </span>
                      </div>

                      {/* Urgency Badge */}
                      {isToday ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-600 text-white animate-pulse shadow-xs">
                          <span className="material-symbols-outlined text-[12px]">alarm</span>
                          DUE TODAY
                        </span>
                      ) : isOverdue ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white shadow-xs">
                          <span className="material-symbols-outlined text-[12px]">error</span>
                          {task.days_overdue}d OVERDUE
                        </span>
                      ) : isCleared ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white">
                          <span className="material-symbols-outlined text-[12px]">check</span>
                          SETTLED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <span className="material-symbols-outlined text-[12px]">calendar_today</span>
                          In {task.days_until} days
                        </span>
                      )}
                    </div>

                    {/* Student Info Box */}
                    <div className="p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-light-primary-tint text-light-primary font-bold text-[11px] flex items-center justify-center shrink-0">
                          {getInitials(task.student_name)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-xs text-light-on-surface truncate">
                            {task.student_name}
                          </div>
                          <div className="text-[10px] font-mono text-light-on-surface-variant truncate">
                            {task.student_id} • {task.batch_code}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-[10px] text-light-outline block uppercase font-medium">Due Amount</span>
                        <span className="font-mono font-bold text-sm text-light-on-surface dark:text-dark-on-surface">
                          ₹{formatCurrency(task.amount)}
                        </span>
                      </div>
                    </div>

                    {/* Due Date & Contact Details */}
                    <div className="flex flex-col gap-1 text-[11px] text-light-on-surface-variant">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px] text-light-outline">event</span>
                          <span>Scheduled Date:</span>
                        </span>
                        <strong className="font-mono text-light-on-surface">{task.due_date}</strong>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px] text-light-outline">contact_phone</span>
                          <span>Guardian:</span>
                        </span>
                        <div className="flex items-center gap-1.5 font-mono">
                          <span>{task.guardian_phone || '—'}</span>
                          {task.guardian_phone && (
                            <a
                              href={`https://wa.me/${getCleanPhone(task.guardian_phone)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-emerald-600 hover:text-emerald-700 inline-flex items-center"
                              title="Chat on WhatsApp"
                            >
                              <span className="material-symbols-outlined text-[13px]">chat</span>
                            </a>
                          )}
                        </div>
                      </div>

                      {task.commitment && (
                        <div className="mt-1 p-1.5 rounded bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-[10px] text-blue-800 dark:text-blue-300 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[13px]">handshake</span>
                          <span>Promise: Pay on {task.commitment.promised_date}</span>
                        </div>
                      )}
                    </div>

                    {/* Quick Action Footer */}
                    <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-light-outline-variant/60">
                      <button
                        type="button"
                        onClick={() => handleOpenRemind(task.rawLedger, task.title, task.amount)}
                        className="px-2 py-1 rounded border border-light-outline-variant text-[11px] font-semibold text-light-on-surface hover:bg-light-surface-container inline-flex items-center gap-1 cursor-pointer"
                        title="Send Reminder via WhatsApp / SMS"
                      >
                        <span className="material-symbols-outlined text-[13px] text-amber-600">send</span>
                        <span>Remind</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenCommitment(task.rawLedger, task.amount)}
                        className="px-2 py-1 rounded border border-light-outline-variant text-[11px] font-semibold text-light-on-surface hover:bg-light-surface-container inline-flex items-center gap-1 cursor-pointer"
                        title="Log Promise to Pay"
                      >
                        <span className="material-symbols-outlined text-[13px] text-blue-600">handshake</span>
                        <span>Promise</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenCollect(task.rawLedger, task.amount)}
                        className="px-3 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-bold hover:bg-light-primary-container shadow-2xs inline-flex items-center gap-1 cursor-pointer"
                        title="Collect this installment amount"
                      >
                        <span className="material-symbols-outlined text-[13px]">payments</span>
                        <span>Collect</span>
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* ========================================================= */}
      {/* VIEW 2: COLLECTION CALENDAR VIEW ("calnder wilw")        */}
      {/* ========================================================= */}
      {viewMode === 'calendar' && (
        <section className="flex flex-col gap-3">
          {/* Calendar Header Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant">
            {/* Month & Navigation */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={prevMonth}
                className="p-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container text-light-on-surface cursor-pointer"
                title="Previous Month"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_left</span>
              </button>

              <h2 className="font-title text-sm sm:text-base font-bold text-light-on-surface dark:text-dark-on-surface min-w-[150px] text-center">
                {monthNames[calendarMonth]} {calendarYear}
              </h2>

              <button
                type="button"
                onClick={nextMonth}
                className="p-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container text-light-on-surface cursor-pointer"
                title="Next Month"
              >
                <span className="material-symbols-outlined text-[18px]">chevron_right</span>
              </button>

              <button
                type="button"
                onClick={jumpToToday}
                className="px-2.5 py-1 rounded border border-light-outline-variant hover:bg-light-surface-container text-xs font-semibold text-light-on-surface cursor-pointer ml-1"
              >
                Today
              </button>
            </div>

            {/* Calendar Filters & Legend */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-light-on-surface-variant font-medium">Filter Days:</span>
              {[
                { id: 'all', label: 'All Dues' },
                { id: 'today', label: 'Due Today' },
                { id: 'overdue', label: 'Overdue Only' },
                { id: 'upcoming', label: 'Upcoming Only' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCalendarFilter(f.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                    calendarFilter === f.id
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 7-Day Month Grid */}
          <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-bright shadow-sm overflow-hidden">
            {/* Weekday headers */}
            <div className="grid grid-cols-7 border-b border-light-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-[11px] font-bold text-light-on-surface-variant uppercase text-center py-2">
              <span>Sun</span>
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat</span>
            </div>

            {/* Day Cells Grid */}
            <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-light-outline-variant/60">
              {calendarDays.map((cDay, idx) => {
                if (!cDay.isCurrentMonth) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[95px] p-1.5 bg-light-surface-container-low/20 dark:bg-dark-surface-container/20"
                    />
                  )
                }

                const isSelected = selectedCalendarDate === cDay.dateStr
                const hasTasks = cDay.tasks.length > 0
                const hasOverdue = cDay.tasks.some((t) => t.category === 'overdue')
                const hasToday = cDay.tasks.some((t) => t.category === 'today')

                return (
                  <div
                    key={cDay.dateStr}
                    onClick={() => setSelectedCalendarDate(cDay.dateStr)}
                    className={`min-h-[95px] p-1.5 flex flex-col justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-light-primary-tint/25 dark:bg-dark-primary-tint/25 ring-2 ring-light-primary ring-inset'
                        : cDay.isToday
                        ? 'bg-blue-50/40 dark:bg-blue-950/20'
                        : 'hover:bg-light-surface-container-low/50'
                    }`}
                  >
                    {/* Day Number Header */}
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-bold inline-flex items-center justify-center font-mono ${
                          cDay.isToday
                            ? 'bg-blue-600 text-white'
                            : isSelected
                            ? 'bg-light-primary text-light-on-primary'
                            : 'text-light-on-surface'
                        }`}
                      >
                        {cDay.dayNumber}
                      </span>

                      {hasTasks && (
                        <span
                          className={`text-[9px] font-mono font-bold px-1 py-0.2 rounded ${
                            hasToday
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-200'
                              : hasOverdue
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-200'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-200'
                          }`}
                        >
                          ₹{formatCurrency(cDay.totalAmount)}
                        </span>
                      )}
                    </div>

                    {/* Chips for Scheduled Installments */}
                    <div className="flex flex-col gap-1 overflow-y-auto max-h-[60px]">
                      {cDay.tasks.slice(0, 2).map((task) => (
                        <div
                          key={task.id}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-medium truncate flex items-center justify-between ${
                            task.category === 'today'
                              ? 'bg-blue-100 text-blue-900 border border-blue-300'
                              : task.category === 'overdue'
                              ? 'bg-rose-100 text-rose-900 border border-rose-300'
                              : 'bg-emerald-50 text-emerald-900 border border-emerald-300'
                          }`}
                          title={`${task.student_name}: ₹${formatCurrency(task.amount)}`}
                        >
                          <span className="truncate">{task.student_name}</span>
                          <span className="font-mono font-bold ml-1">₹{formatCurrency(task.amount)}</span>
                        </div>
                      ))}

                      {cDay.tasks.length > 2 && (
                        <span className="text-[9px] text-light-outline font-bold">
                          +{cDay.tasks.length - 2} more dues
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Selected Date Agenda Drawer */}
          {selectedCalendarDate && (
            <div className="p-4 rounded-lg border border-light-primary/40 bg-light-surface-container-lowest dark:bg-dark-surface-bright shadow-sm flex flex-col gap-3 animate-fade-in">
              <div className="flex items-center justify-between border-b border-light-outline-variant pb-2">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-bold text-xs font-mono">
                    📅
                  </span>
                  <div>
                    <h3 className="font-bold text-xs text-light-on-surface">
                      Scheduled Collections on {selectedCalendarDate}
                    </h3>
                    <span className="text-[10px] text-light-on-surface-variant">
                      {selectedDateTasks.length} installment dues scheduled
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedCalendarDate(null)}
                  className="text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              {selectedDateTasks.length === 0 ? (
                <p className="text-xs text-light-on-surface-variant py-2">
                  No installment payments scheduled for this specific date. Click another day on the calendar to inspect.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {selectedDateTasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-3 rounded border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-light-on-surface">{task.student_name}</div>
                        <div className="text-[10px] text-light-on-surface-variant font-mono">
                          {task.student_id} • {task.title}
                        </div>
                        <div className="font-mono font-bold text-pending mt-0.5">
                          ₹{formatCurrency(task.amount)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenRemind(task.rawLedger, task.title, task.amount)}
                          className="px-2 py-1 rounded border border-light-outline-variant hover:bg-light-surface-container text-[11px] font-semibold cursor-pointer"
                        >
                          Remind
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenCollect(task.rawLedger, task.amount)}
                          className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary text-[11px] font-bold hover:bg-light-primary-container shadow-2xs cursor-pointer"
                        >
                          Collect
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ========================================================= */}
      {/* VIEW 3: FULL STUDENT BALANCE LEDGER TABLE                 */}
      {/* ========================================================= */}
      {viewMode === 'ledger' && (
        <section className="flex flex-col gap-3">
          {/* Visual Aging Exposure Bar */}
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3.5 shadow-sm flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                Accounts Receivable Aging Distribution
              </span>
              <span className="font-label text-label-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Live Status ({todayDateStr})
              </span>
            </div>

            {/* Stacked Progress Bar */}
            <div className="h-3.5 w-full bg-light-surface-container-low dark:bg-dark-surface-container rounded-full overflow-hidden flex">
              {Object.entries(agingStats).map(([key, item]) => {
                if (!item || item.amount <= 0) return null
                const pct = totalOutstanding > 0 ? (item.amount / totalOutstanding) * 100 : 0
                return (
                  <div
                    key={key}
                    style={{ width: `${pct}%` }}
                    className={`${item.color} h-full transition-all duration-300 relative group`}
                    title={`${item.label}: ₹${formatCurrency(item.amount)} (${pct.toFixed(1)}%)`}
                  />
                )
              })}
            </div>

            {/* Aging Legend Pills */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {Object.entries(agingStats).map(([key, item]) => {
                if (!item) return null
                const pct = totalOutstanding > 0 ? ((item.amount / totalOutstanding) * 100).toFixed(1) : 0
                return (
                  <div
                    key={key}
                    className="inline-flex items-center gap-1.5 font-label text-label-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${item.color}`} />
                    <span className="font-medium text-light-on-surface dark:text-dark-on-surface">{item.label}:</span>
                    <span className="tabular-nums font-semibold">₹{formatCurrency(item.amount)}</span>
                    <span className="text-[10px] text-light-outline">({pct}%)</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Ledger Table Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'All Accounts' },
                { id: 'overdue', label: 'Overdue Dues' },
                { id: 'partial', label: 'Partial Balance' },
                { id: 'promised', label: 'Promised' },
                { id: 'cleared', label: 'Fully Paid' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusTab(st.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                    statusTab === st.id
                      ? 'bg-light-primary text-light-on-primary border-light-primary'
                      : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bucketFilter}
                onChange={(e) => setBucketFilter(e.target.value)}
                className="px-2 py-1 text-xs rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface"
              >
                <option value="all">All Aging Buckets</option>
                <option value="current">Current (&lt; Due Date)</option>
                <option value="days_1_15">1-15 Days Overdue</option>
                <option value="days_16_30">16-30 Days Overdue</option>
                <option value="days_31_60">31-60 Days Overdue</option>
                <option value="days_60_plus">60+ Days Critical</option>
              </select>

              <select
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="px-2 py-1 text-xs rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface"
              >
                <option value="all">All Batches</option>
                {batchesList.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Ledger Table Section */}
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/60 dark:bg-dark-surface-container/60 font-label text-label-xs text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                    <th className="py-2.5 px-3">Student &amp; ID</th>
                    <th className="py-2.5 px-3">Guardian &amp; Contact</th>
                    <th className="py-2.5 px-3">Track &amp; Cohort</th>
                    <th className="py-2.5 px-3 text-right">Tuition</th>
                    <th className="py-2.5 px-3 text-right">Paid</th>
                    <th className="py-2.5 px-3 text-right">Outstanding Due</th>
                    <th className="py-2.5 px-3">Due Date &amp; Aging</th>
                    <th className="py-2.5 px-3">Commitment Status</th>
                    <th className="py-2.5 px-3 text-right">Recovery Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  {filteredLedgers.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span className="material-symbols-outlined text-[32px] text-light-outline">search_off</span>
                        <p className="mt-1 font-body text-body-sm">No student fee records match current filters.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredLedgers.map((item) => {
                      const balDue = Number(item?.balance_due) || 0
                      const isCleared = balDue <= 0
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-light-surface-container-low/40 dark:hover:bg-dark-surface-container/40 transition-colors"
                        >
                          {/* Student & ID */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="w-7 h-7 rounded-full bg-light-primary-tint dark:bg-dark-primary-tint text-light-primary dark:text-dark-primary font-label text-[11px] font-bold flex items-center justify-center shrink-0">
                                {getInitials(item.student_name)}
                              </span>
                              <div>
                                <div className="font-semibold text-light-on-surface dark:text-dark-on-surface text-[12px]">
                                  {item.student_name}
                                </div>
                                <div className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  {item.student_id}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Guardian & Contact */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface">
                              {item.guardian_name || '—'}
                              {item.guardian_relation && (
                                <span className="text-[10px] text-light-outline ml-1">({item.guardian_relation})</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              <span className="font-mono">{item.guardian_phone || '—'}</span>
                              {item.guardian_phone && (
                                <a
                                  href={`https://wa.me/${getCleanPhone(item.guardian_phone)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-emerald-600 hover:text-emerald-700 inline-flex items-center"
                                  title="Chat on WhatsApp"
                                >
                                  <span className="material-symbols-outlined text-[13px]">chat</span>
                                </a>
                              )}
                            </div>
                          </td>

                          {/* Track & Cohort */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="text-[12px] text-light-on-surface dark:text-dark-on-surface truncate max-w-[150px]">
                              {item.track}
                            </div>
                            <span className="inline-block px-1.5 py-0.2 rounded font-mono text-[10px] bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant font-medium">
                              {item.batch_code}
                            </span>
                          </td>

                          {/* Total Tuition */}
                          <td className="py-2.5 px-3 text-right font-mono text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                            ₹{formatCurrency(item.total_amount)}
                          </td>

                          {/* Paid Amount */}
                          <td className="py-2.5 px-3 text-right font-mono text-[12px] text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                            <div>₹{formatCurrency(item.paid_amount)}</div>
                            <div className="text-[10px] text-light-outline font-normal">
                              {item.paid_pct || 0}%
                            </div>
                          </td>

                          {/* Outstanding Due */}
                          <td className="py-2.5 px-3 text-right font-mono text-[13px] font-bold whitespace-nowrap">
                            <span
                              className={
                                isCleared
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : item.is_overdue
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              ₹{formatCurrency(item.balance_due)}
                            </span>
                          </td>

                          {/* Due Date & Aging Category */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="text-[11px] font-mono text-light-on-surface dark:text-dark-on-surface">
                              {item.due_date}
                            </div>
                            {isCleared ? (
                              <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.2 rounded font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                <span className="material-symbols-outlined text-[11px]">check</span>
                                <span>Cleared</span>
                              </span>
                            ) : item.is_overdue ? (
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.2 rounded font-semibold ${
                                  Number(item.days_overdue) > 60
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[11px]">schedule</span>
                                <span>{item.days_overdue}d Overdue</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.2 rounded font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                                <span>Current Due</span>
                              </span>
                            )}
                          </td>

                          {/* Commitment Status */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {item.commitment ? (
                              <div className="flex flex-col">
                                <span className="inline-flex items-center gap-1 font-label text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-900">
                                  <span className="material-symbols-outlined text-[12px]">calendar_clock</span>
                                  <span>Promised: {item.commitment.promised_date}</span>
                                </span>
                                <span className="text-[10px] text-light-on-surface-variant truncate max-w-[140px] mt-0.5">
                                  {item.commitment.notes}
                                </span>
                              </div>
                            ) : isCleared ? (
                              <span className="text-[11px] text-light-outline">—</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenCommitment(item)}
                                className="font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[13px]">add_circle</span>
                                <span>Log Promise</span>
                              </button>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenCollect(item)}
                                className={`px-2 py-1 rounded font-label text-[11px] font-semibold shadow-xs inline-flex items-center gap-1 cursor-pointer ${
                                  isCleared
                                    ? 'border border-light-outline-variant bg-white text-light-on-surface hover:bg-light-surface-container-low'
                                    : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                                }`}
                                title="Open Student Fees Profile & Collect Payment"
                              >
                                <span className="material-symbols-outlined text-[13px]">
                                  {isCleared ? 'account_balance_wallet' : 'payments'}
                                </span>
                                <span>{isCleared ? 'Fee Profile' : 'Collect'}</span>
                              </button>

                              {!isCleared && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRemind(item)}
                                  className="p-1 rounded border border-light-outline-variant hover:bg-light-surface-container-low text-light-on-surface cursor-pointer"
                                  title="Send Reminder"
                                >
                                  <span className="material-symbols-outlined text-[15px]">send</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setDemandNoticeTarget(item)}
                                className="p-1 rounded border border-light-outline-variant hover:bg-light-surface-container-low text-light-on-surface cursor-pointer"
                                title="Generate Formal Fee Demand Notice"
                              >
                                <span className="material-symbols-outlined text-[15px]">receipt_long</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      </>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: Send Dues Reminder Modal                         */}
      {/* ========================================================= */}
      {remindTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-light-surface dark:bg-dark-surface rounded-lg shadow-xl max-w-lg w-full border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden animate-fade-in">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-amber-600">
                  notifications_active
                </span>
                <h3 className="font-headline text-headline-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Dispatch Payment Reminder Notice
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRemindTarget(null)}
                className="text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3.5">
              <div>
                <label className="block font-label text-label-xs font-semibold text-light-on-surface dark:text-dark-on-surface mb-1.5">
                  Notification Dispatch Channel
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'whatsapp', label: 'WhatsApp', icon: 'chat', color: 'text-emerald-600' },
                    { id: 'sms', label: 'SMS Notice', icon: 'sms', color: 'text-blue-600' },
                    { id: 'email', label: 'Formal Email', icon: 'mail', color: 'text-purple-600' },
                  ].map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setReminderChannel(ch.id)}
                      className={`p-2 rounded border font-label text-label-sm inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        reminderChannel === ch.id
                          ? 'border-light-primary bg-light-primary-tint/30 text-light-primary font-semibold'
                          : 'border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                      }`}
                    >
                      <span className={`material-symbols-outlined text-[16px] ${ch.color}`}>{ch.icon}</span>
                      <span>{ch.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Recipient Details */}
              <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-xs flex justify-between">
                <div>
                  <span className="text-light-outline">Recipient: </span>
                  <strong className="text-light-on-surface dark:text-dark-on-surface">
                    {remindTarget.guardian_name} ({remindTarget.guardian_relation})
                  </strong>
                </div>
                <div className="font-mono text-light-on-surface dark:text-dark-on-surface">
                  {reminderChannel === 'email' ? remindTarget.guardian_email : remindTarget.guardian_phone}
                </div>
              </div>

              {/* Message Preview */}
              <div>
                <label className="block font-label text-label-xs font-semibold text-light-on-surface dark:text-dark-on-surface mb-1">
                  Message Content Preview (Editable)
                </label>
                <textarea
                  rows={4}
                  value={customReminderMsg}
                  onChange={(e) => setCustomReminderMsg(e.target.value)}
                  className="w-full px-3 py-2 rounded font-body text-body-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  onClick={() => setRemindTarget(null)}
                  className="px-3 py-1.5 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSendReminder}
                  disabled={isSubmitting}
                  className="px-4 py-1.5 rounded bg-emerald-600 text-white font-label text-label-sm font-semibold hover:bg-emerald-700 shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">send</span>
                  <span>{isSubmitting ? 'Sending...' : 'Dispatch Reminder'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: Log Payment Commitment Modal                     */}
      {/* ========================================================= */}
      {commitmentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-light-surface dark:bg-dark-surface rounded-lg shadow-xl max-w-md w-full border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden animate-fade-in">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-blue-600">handshake</span>
                <h3 className="font-headline text-headline-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Log Payment Commitment
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCommitmentTarget(null)}
                className="text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveCommitment} className="p-5 flex flex-col gap-3.5">
              <div className="p-2.5 rounded bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 text-xs">
                Log an agreement from the student or guardian committing to settle the due amount by a specific date.
              </div>

              <div>
                <label className="block font-label text-label-xs font-semibold text-light-on-surface dark:text-dark-on-surface mb-1">
                  Promised Settlement Date *
                </label>
                <input
                  type="date"
                  required
                  value={promiseDate}
                  onChange={(e) => setPromiseDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded font-mono text-[13px] bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </div>

              <div>
                <label className="block font-label text-label-xs font-semibold text-light-on-surface dark:text-dark-on-surface mb-1">
                  Promised Amount (₹)
                </label>
                <input
                  type="number"
                  value={promiseAmount}
                  onChange={(e) => setPromiseAmount(e.target.value)}
                  className="w-full px-3 py-1.5 rounded font-mono text-[13px] bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </div>

              <div>
                <label className="block font-label text-label-xs font-semibold text-light-on-surface dark:text-dark-on-surface mb-1">
                  Follow-up Notes / Spoken With
                </label>
                <input
                  type="text"
                  value={promiseNotes}
                  onChange={(e) => setPromiseNotes(e.target.value)}
                  placeholder="e.g. Spoke with guardian; promised after bank clearance"
                  className="w-full px-3 py-1.5 rounded font-body text-body-sm bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <button
                  type="button"
                  onClick={() => setCommitmentTarget(null)}
                  className="px-3 py-1.5 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 rounded bg-blue-600 text-white font-label text-label-sm font-semibold hover:bg-blue-700 shadow-sm cursor-pointer"
                >
                  {isSubmitting ? 'Saving...' : 'Save Commitment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: Formal Institutional Demand Notice Modal         */}
      {/* ========================================================= */}
      {demandNoticeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-lg shadow-2xl max-w-2xl w-full p-8 my-8 border border-slate-200">
            {/* Header with Brand */}
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="bg-[#2B1B54] text-white px-3 py-1.5 rounded font-headline text-lg font-black tracking-wide">
                  BIXCEL
                </div>
                <div>
                  <h2 className="font-bold text-base leading-tight">BIXCEL INSTITUTE OF TECHNOLOGIES</h2>
                  <p className="text-xs text-slate-500">Accounts &amp; Treasury Administration • Official Financial Notice</p>
                </div>
              </div>
              <div className="text-right text-xs">
                <div>Ref: <strong>{demandNoticeTarget.invoice_no || demandNoticeTarget.student_id}</strong></div>
                <div className="text-slate-500">Date: {todayDateStr}</div>
              </div>
            </div>

            <div className="text-center my-4">
              <h3 className="font-bold text-lg uppercase tracking-wider text-rose-700 underline underline-offset-4">
                FORMAL FEE BALANCE DEMAND NOTICE
              </h3>
            </div>

            {/* Recipient Details */}
            <div className="bg-slate-50 border border-slate-200 rounded p-4 text-xs mb-6 grid grid-cols-2 gap-4">
              <div>
                <div className="text-slate-500 uppercase font-semibold text-[10px]">Student Details</div>
                <div className="font-bold text-sm text-slate-900">{demandNoticeTarget.student_name}</div>
                <div>ID: {demandNoticeTarget.student_id}</div>
                <div>Track: {demandNoticeTarget.track}</div>
                <div>Batch: {demandNoticeTarget.batch_code}</div>
              </div>
              <div>
                <div className="text-slate-500 uppercase font-semibold text-[10px]">Guardian &amp; Address</div>
                <div className="font-bold text-slate-900">{demandNoticeTarget.guardian_name}</div>
                <div>Relation: {demandNoticeTarget.guardian_relation}</div>
                <div>Phone: {demandNoticeTarget.guardian_phone || '—'}</div>
                <div>Email: {demandNoticeTarget.guardian_email || '—'}</div>
              </div>
            </div>

            {/* Statement Table */}
            <table className="w-full text-xs border border-slate-300 mb-6">
              <thead className="bg-slate-100 border-b border-slate-300 font-bold">
                <tr>
                  <th className="p-2 text-left">Description</th>
                  <th className="p-2 text-right">Total Billed</th>
                  <th className="p-2 text-right">Paid To Date</th>
                  <th className="p-2 text-right text-rose-700">Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono">
                <tr>
                  <td className="p-2 font-sans">
                    Academic Tuition &amp; Curriculum Infrastructure Fee ({demandNoticeTarget.track})
                  </td>
                  <td className="p-2 text-right">₹{formatCurrency(demandNoticeTarget.total_amount)}</td>
                  <td className="p-2 text-right text-emerald-600">₹{formatCurrency(demandNoticeTarget.paid_amount)}</td>
                  <td className="p-2 text-right font-bold text-rose-700">
                    ₹{formatCurrency(demandNoticeTarget.balance_due)}
                  </td>
                </tr>
              </tbody>
              <tfoot className="bg-slate-50 font-bold border-t-2 border-slate-900">
                <tr>
                  <td colSpan={3} className="p-2 text-right font-sans uppercase">Total Demanded Balance Payable:</td>
                  <td className="p-2 text-right font-mono text-base text-rose-700">
                    ₹{formatCurrency(demandNoticeTarget.balance_due)}
                  </td>
                </tr>
              </tfoot>
            </table>

            <div className="text-xs text-slate-600 mb-6 space-y-2">
              <p>
                <strong>Notice:</strong> As per institutional credit policy, the aforementioned balance was scheduled for clearance on or before <strong>{demandNoticeTarget.due_date}</strong>.
              </p>
              <p>
                Failure to settle the outstanding dues within 7 business days may lead to temporary suspension of LMS laboratory environments, examination hall tickets, and capstone milestone defenses.
              </p>
            </div>

            {/* Signatures */}
            <div className="flex justify-between items-end pt-8 border-t border-slate-200 text-xs">
              <div>
                <div className="font-semibold text-slate-800">Finance &amp; Accounts Officer</div>
                <div className="text-slate-500">Bixcel Institute of Technologies</div>
              </div>
              <div className="text-right">
                <div className="font-semibold text-slate-800">Academic Registrar</div>
                <div className="text-slate-500">Seal &amp; Signature</div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 mt-8 print:hidden">
              <button
                type="button"
                onClick={() => setDemandNoticeTarget(null)}
                className="px-4 py-1.5 rounded border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 rounded bg-[#2B1B54] text-white text-xs font-semibold hover:bg-[#3d2777] inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">print</span>
                <span>Print Notice</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ========================================================= */}
      {/* MODAL 5: OFFICIAL PAYMENT RECEIPT (PRINT, PDF, WHATSAPP)  */}
      {/* ========================================================= */}
      <FeeReceiptModal receipt={receiptTarget} onClose={() => setReceiptTarget(null)} />
    </div>
  )
}

export default FeeBalanceScreen
