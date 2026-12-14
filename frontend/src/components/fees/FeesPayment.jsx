import React, { useState, useEffect } from 'react'
import { apiService } from '../../services/api'

const DEFAULT_LEDGERS = []

const DEFAULT_TRANSACTIONS = []

export function FeesPayment({ onNavigate }) {
  const [ledgers, setLedgers] = useState([])
  const [transactions, setTransactions] = useState([])
  const [activeTab, setActiveTab] = useState('ledger') // 'ledger' | 'history'
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState('all')
  const [batchFilter, setBatchFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState('all')
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })

  // Collect Payment & Flexible Scheduler Modal State
  const [showCollectModal, setShowCollectModal] = useState(false)
  const [collectingStudentId, setCollectingStudentId] = useState('')
  const [editableTotalFee, setEditableTotalFee] = useState(0)
  const [payAmount, setPayAmount] = useState(10000)
  const [paymentMethod, setPaymentMethod] = useState('UPI')
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [transactionRef, setTransactionRef] = useState('')
  const [paymentNotes, setPaymentNotes] = useState('Tuition fee collection')
  const [feeSchedule, setFeeSchedule] = useState([])
  const [scheduleEdited, setScheduleEdited] = useState(false)
  const [showScheduler, setShowScheduler] = useState(true)
  const [savingSchedule, setSavingSchedule] = useState(false)

  // Receipt Modal State
  const [viewingReceipt, setViewingReceipt] = useState(null)
  const [successToast, setSuccessToast] = useState('')

  const addDaysISO = (days) => {
    const d = new Date()
    d.setDate(d.getDate() + days)
    return d.toISOString().slice(0, 10)
  }

  const buildSplitSchedule = (balanceAmt, count = 1) => {
    const bal = Math.max(0, Math.round(Number(balanceAmt) || 0))
    if (bal <= 0) return []
    const each = Math.floor(bal / count)
    const remainder = bal - each * count
    return Array.from({ length: count }, (_, idx) => ({
      label: count === 1 ? 'Balance Due' : `Installment ${idx + 1}`,
      due_date: addDaysISO(30 * (idx + 1)),
      amount: idx === count - 1 ? each + remainder : each,
      status: 'Pending',
    }))
  }

  useEffect(() => {
    fetchFees()
  }, [])

  const fetchFees = async () => {
    setLoading(true)
    try {
      const res = await apiService.getFees()
      if (res && res.data) {
        if (Array.isArray(res.data.ledgers)) setLedgers(res.data.ledgers)
        if (Array.isArray(res.data.transactions)) setTransactions(res.data.transactions)
      }
    } catch {
      // Keep defaults
    } finally {
      setLoading(false)
    }
  }

  // Open Collect / Schedule Modal
  const handleOpenCollect = (studentId = '', scheduleOnly = false) => {
    const sId = studentId || ledgers[0]?.student_id || ''
    setCollectingStudentId(sId)
    const current = ledgers.find((l) => l.student_id === sId)
    const totalFeeVal = current ? Number(current.total_fee) || 0 : 0
    const due = current ? Number(current.balance_due) || 0 : 0
    const initialPay = scheduleOnly ? 0 : due
    setEditableTotalFee(totalFeeVal)
    setPayAmount(initialPay)
    setPaymentMethod('UPI')
    setPaymentDate(new Date().toISOString().slice(0, 10))
    setTransactionRef('')
    setPaymentNotes(scheduleOnly ? 'Updated installment schedule' : 'Tuition installment payment')
    setShowScheduler(true)
    setScheduleEdited(false)

    const remaining = Math.max(0, due - initialPay)
    if (current?.fee_schedule?.length > 0) {
      setFeeSchedule(current.fee_schedule)
    } else {
      setFeeSchedule(buildSplitSchedule(remaining, 1))
    }
    setShowCollectModal(true)
  }

  // Student change in modal
  const handleStudentSelectChange = (sId) => {
    setCollectingStudentId(sId)
    setScheduleEdited(false)
    const current = ledgers.find((l) => l.student_id === sId)
    if (current) {
      const totalFeeVal = Number(current.total_fee) || 0
      const due = Number(current.balance_due) || 0
      setEditableTotalFee(totalFeeVal)
      setPayAmount(due)
      setFeeSchedule(current.fee_schedule?.length > 0 ? current.fee_schedule : [])
    }
  }

  const handleTotalFeeChange = (val) => {
    setEditableTotalFee(val)
    const target = ledgers.find((l) => l.student_id === collectingStudentId)
    if (target) {
      const newTotal = Math.max(0, Number(val) || 0)
      const dueBefore = Math.max(0, newTotal - (Number(target.paid_amount) || 0))
      const remaining = Math.max(0, dueBefore - (Number(payAmount) || 0))
      if (remaining <= 0) {
        setFeeSchedule([])
      } else if (feeSchedule.length <= 1) {
        setFeeSchedule(buildSplitSchedule(remaining, 1))
      }
    }
  }

  const handlePayAmountChange = (val) => {
    const num = Math.max(0, Number(val) || 0)
    setPayAmount(val)
    const target = ledgers.find((l) => l.student_id === collectingStudentId)
    if (target) {
      const hasExisting = Array.isArray(target.fee_schedule) && target.fee_schedule.length > 0
      if (hasExisting && !scheduleEdited) return
      const totalAmt = Math.max(0, Number(editableTotalFee) || 0)
      const dueBefore = Math.max(0, totalAmt - (Number(target.paid_amount) || 0))
      const remaining = Math.max(0, dueBefore - num)
      if (remaining <= 0) {
        setFeeSchedule([])
      } else if (feeSchedule.length <= 1) {
        setFeeSchedule(buildSplitSchedule(remaining, 1))
      }
    }
  }

  const handleSaveScheduleOnly = async () => {
    const targetStudent = ledgers.find((l) => l.student_id === collectingStudentId)
    if (!targetStudent) return
    setSavingSchedule(true)
    try {
      const totalAmt = Math.max(0, Number(editableTotalFee) || 0)
      const res = await apiService.saveFeeSchedule({
        student_id: collectingStudentId,
        total_amount: totalAmt,
        fee_schedule: feeSchedule,
        due_date: feeSchedule[0]?.due_date || targetStudent.due_date,
      })
      const nextDue = res?.data?.due_date || feeSchedule[0]?.due_date || targetStudent.due_date
      const nextBal = res?.data?.balance_due ?? Math.max(0, totalAmt - (Number(targetStudent.paid_amount) || 0))
      const nextStatus = res?.data?.status || (nextBal <= 0 ? 'Paid' : 'Partial Payment')
      setLedgers((prev) =>
        prev.map((l) =>
          l.student_id === collectingStudentId
            ? { ...l, total_fee: totalAmt, balance_due: nextBal, status: nextStatus, due_date: nextDue, fee_schedule: feeSchedule }
            : l
        )
      )
      setShowCollectModal(false)
      setSuccessToast(`Flexible fee & schedule saved for ${targetStudent.student_name}!`)
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Failed to save fee schedule.')
    } finally {
      setSavingSchedule(false)
    }
  }

  // Submit Collect Payment
  const handleSubmitPayment = async (e) => {
    e.preventDefault()
    const targetStudent = ledgers.find((l) => l.student_id === collectingStudentId)
    if (!targetStudent) return

    const amount = Number(payAmount) || 0
    if (amount <= 0) {
      await handleSaveScheduleOnly()
      return
    }

    const totalAmt = Math.max(0, Number(editableTotalFee) || 0)
    const dueBefore = Math.max(0, totalAmt - (Number(targetStudent.paid_amount) || 0))
    const remainingAfter = Math.max(0, dueBefore - amount)
    const hasExistingSchedule = Array.isArray(targetStudent.fee_schedule) && targetStudent.fee_schedule.length > 0
    const schedulePayload =
      remainingAfter > 0 && (scheduleEdited || !hasExistingSchedule) && Array.isArray(feeSchedule) && feeSchedule.length > 0
        ? feeSchedule
        : undefined

    try {
      const res = await apiService.collectFeePayment({
        student_id: collectingStudentId,
        total_amount: totalAmt,
        amount,
        method: paymentMethod,
        payment_date: paymentDate,
        transaction_ref: transactionRef.trim(),
        notes: paymentNotes,
        ...(schedulePayload ? { fee_schedule: schedulePayload, due_date: schedulePayload[0]?.due_date || targetStudent.due_date } : {}),
      }).catch(() => null)

      let receiptObj = null
      if (res && res.data && res.data.transaction) {
        setLedgers((prev) =>
          prev.map((l) => (l.student_id === collectingStudentId ? res.data.ledger : l))
        )
        setTransactions((prev) => [res.data.transaction, ...prev])
        receiptObj = {
          ...res.data.transaction,
          total_fee: res.data.ledger?.total_fee ?? totalAmt,
          prev_paid: targetStudent.paid_amount,
          balance: res.data.ledger.balance_due,
          advance: res.data.ledger?.advance_amount ?? Math.max(0, (Number(targetStudent.paid_amount) || 0) + amount - totalAmt),
          fee_schedule: res.data.ledger?.fee_schedule,
        }
      } else {
        // Local simulation
        const newPaid = targetStudent.paid_amount + amount
        const newBalance = Math.max(0, targetStudent.total_fee - newPaid)
        const updatedLedger = {
          ...targetStudent,
          paid_amount: newPaid,
          balance_due: newBalance,
          status: newBalance <= 0 ? 'Paid' : 'Partial Payment',
        }
        setLedgers((prev) =>
          prev.map((l) => (l.student_id === collectingStudentId ? updatedLedger : l))
        )

        const receiptNo = `RCP-2026-0${450 + transactions.length}`
        const txnId = `TXN-2026-${Math.floor(8850 + Math.random() * 1000)}`
        const newTxn = {
          id: Date.now(),
          txn_id: txnId,
          receipt_no: receiptNo,
          student_id: targetStudent.student_id,
          student_name: targetStudent.student_name,
          course: targetStudent.course,
          batch: targetStudent.batch,
          payment_date: new Date().toISOString().replace('T', ' ').substring(0, 16),
          method: paymentMethod,
          amount,
          status: 'Success',
          total_fee: targetStudent.total_fee,
          prev_paid: targetStudent.paid_amount,
          balance: newBalance,
        }
        setTransactions((prev) => [newTxn, ...prev])
        receiptObj = newTxn
      }

      setShowCollectModal(false)
      setViewingReceipt(receiptObj)
      setSuccessToast(`Payment of ₹${amount.toLocaleString()} recorded for ${targetStudent.student_name}!`)
    } catch (err) {
      alert(err.message || 'Payment collection failed.')
    }
  }

  // Current selected student details in modal
  const selectedStudent = ledgers.find((l) => l.student_id === collectingStudentId) || ledgers[0]

  const todayStr = new Date().toISOString().slice(0, 10)
  const monthDateRange = (() => {
    if (!selectedMonth) return { first: '', last: '', label: 'All Months' }
    const [yr, mo] = selectedMonth.split('-').map(Number)
    if (!yr || !mo) return { first: '', last: '', label: 'All Months' }
    const first = `${yr}-${String(mo).padStart(2, '0')}-01`
    const lastDay = new Date(yr, mo, 0).getDate()
    const last = `${yr}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
    const label = new Date(yr, mo - 1, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' })
    return { first, last, label }
  })()

  // Filtered Ledgers
  const filteredLedgers = ledgers.filter((l) => {
    const q = search.toLowerCase()
    const matchesQuery =
      l.student_name?.toLowerCase().includes(q) ||
      l.student_id?.toLowerCase().includes(q) ||
      l.course?.toLowerCase().includes(q) ||
      l.batch?.toLowerCase().includes(q)
    const matchesCourse = courseFilter === 'all' || l.course.toLowerCase().includes(courseFilter.toLowerCase())
    const matchesBatch = batchFilter === 'all' || l.batch === batchFilter
    const matchesStatus = statusFilter === 'all' || l.status === statusFilter
    const matchesMethod = methodFilter === 'all' || l.method === methodFilter
    const matchesMonth =
      !selectedMonth ||
      (l.due_date || '').startsWith(selectedMonth) ||
      (Array.isArray(l.fee_schedule) && l.fee_schedule.some((inst) => (inst.due_date || '').startsWith(selectedMonth)))
    return matchesQuery && matchesCourse && matchesBatch && matchesStatus && matchesMethod && matchesMonth
  })

  // Filtered Transactions
  const filteredTransactions = transactions.filter((t) => {
    const q = search.toLowerCase()
    const matchesQuery =
      t.student_name?.toLowerCase().includes(q) ||
      t.txn_id?.toLowerCase().includes(q) ||
      t.receipt_no?.toLowerCase().includes(q) ||
      t.course?.toLowerCase().includes(q)
    const matchesMonth = !selectedMonth || (t.payment_date || '').startsWith(selectedMonth)
    return matchesQuery && matchesMonth
  })

  // Calculated totals & Month-based Dues breakdown
  const totalFees = ledgers.reduce((acc, curr) => acc + (Number(curr.total_fee) || 0), 0)
  const totalCollected = ledgers.reduce((acc, curr) => acc + (Number(curr.paid_amount) || 0), 0)
  const totalPending = ledgers.reduce((acc, curr) => acc + (Number(curr.balance_due) || 0), 0)
  const collectionPercentage = totalFees > 0 ? Math.round((totalCollected / totalFees) * 100) : 0

  const monthDuesStats = (() => {
    let dueTodayAmt = 0
    let dueTodayCount = 0
    let overdueAmt = 0
    let overdueCount = 0
    let upcomingAmt = 0
    let upcomingCount = 0
    let rangeOutstanding = 0

    ledgers.forEach((l) => {
      const bal = Number(l.balance_due) || 0
      if (bal <= 0) return

      const items =
        Array.isArray(l.fee_schedule) && l.fee_schedule.length > 0
          ? l.fee_schedule.map((inst) => {
              const amt = Number(inst.amount) || 0
              const paid = Number(inst.paid_amount) || (inst.status === 'Paid' ? amt : 0)
              const due = inst.due_amount !== undefined ? Number(inst.due_amount) : Math.max(0, amt - paid)
              return { dueDate: (inst.due_date || l.due_date || todayStr).slice(0, 10), due, isCleared: inst.status === 'Paid' || due <= 0 }
            })
          : [{ dueDate: (l.due_date || todayStr).slice(0, 10), due: bal, isCleared: false }]

      items.forEach((item) => {
        if (item.isCleared || item.due <= 0) return
        if (selectedMonth && !item.dueDate.startsWith(selectedMonth)) return

        rangeOutstanding += item.due
        if (item.dueDate === todayStr) {
          dueTodayAmt += item.due
          dueTodayCount++
        } else if (item.dueDate < todayStr) {
          overdueAmt += item.due
          overdueCount++
        } else {
          upcomingAmt += item.due
          upcomingCount++
        }
      })
    })

    return {
      dueTodayAmt,
      dueTodayCount,
      overdueAmt,
      overdueCount,
      upcomingAmt,
      upcomingCount,
      rangeOutstanding,
    }
  })()

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Advance Paid':
        return 'bg-sky-100 text-sky-800'
      case 'Paid':
      case 'Success':
        return 'bg-success-container text-on-success-container'
      case 'Partial Payment':
        return 'bg-light-primary-tint dark:bg-dark-primary-tint text-light-on-primary-tint dark:text-dark-on-primary-tint'
      case 'Overdue':
        return 'bg-overdue-container text-on-overdue-container'
      case 'Unpaid':
        return 'bg-pending-container text-on-pending-container'
      default:
        return 'bg-light-surface-container text-light-on-surface-variant'
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Page Header */}
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-light-primary text-[18px]">payments</span>
            <h1 className="font-title text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
              Fees &amp; Payment Collection
            </h1>
          </div>
          <p className="font-body text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Manage student fees, collect payments and monitor outstanding balances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('balance')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-amber-600 text-white hover:bg-amber-700 font-label text-xs font-semibold shadow-xs transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">account_balance_wallet</span>
              <span>Aging &amp; Balance Dues</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => alert('Exporting fee collection report...')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-bright text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-low transition-colors font-label text-xs font-semibold"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>Export Report</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenCollect()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container shadow-xs font-label text-xs font-semibold transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Collect Payment</span>
          </button>
        </div>
      </section>

      {/* Success Toast */}
      {successToast && (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded bg-success-container text-on-success-container border border-success/30 shadow-xs animate-fadeIn text-xs">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-success">check_circle</span>
            <span className="font-body font-medium">{successToast}</span>
          </div>
          <div className="flex items-center gap-2">
            {viewingReceipt && (
              <button
                type="button"
                onClick={() => setViewingReceipt(viewingReceipt)}
                className="px-2 py-0.5 text-xs font-semibold rounded bg-white text-success shadow-xs hover:bg-slate-50 transition-colors"
              >
                View Receipt
              </button>
            )}
            <button
              type="button"
              onClick={() => setSuccessToast('')}
              className="text-on-success-container/70 hover:text-on-success-container"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        </div>
      )}

      {/* Month-Based Filter Bar */}
      <section className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
            <span className="material-symbols-outlined text-[16px] text-light-primary">calendar_month</span>
            <span>Month Filter:</span>
          </span>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-2.5 py-1 text-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
          />
          {selectedMonth && (
            <span className="text-[11px] font-mono text-light-on-surface-variant">
              {monthDateRange.first} → {monthDateRange.last}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const now = new Date()
              setSelectedMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
            }}
            className="px-2.5 py-1 rounded text-xs font-semibold bg-light-primary/10 text-light-primary hover:bg-light-primary/20 transition-colors"
          >
            Current Month
          </button>
          {selectedMonth && (
            <button
              type="button"
              onClick={() => setSelectedMonth('')}
              className="px-2.5 py-1 rounded text-xs font-semibold border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low transition-colors"
            >
              All Months
            </button>
          )}
        </div>
      </section>

      {/* 5 Month-Based Dues & Recovery KPI Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5" aria-label="Payment Overview">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-label text-[11px] text-blue-700 dark:text-blue-300 font-bold uppercase tracking-wider">
              Today&apos;s Collection
            </span>
            <span className="w-6 h-6 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[15px]">today</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-headline text-[17px] font-bold text-blue-700 dark:text-blue-300 tabular-nums">
              ₹{monthDuesStats.dueTodayAmt.toLocaleString()}
            </span>
            <span className="font-label text-[10px] px-1.5 py-0.2 rounded font-bold bg-blue-100 text-blue-800">
              {monthDuesStats.dueTodayCount} Due Today
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-label text-[11px] text-rose-700 dark:text-rose-400 font-bold uppercase tracking-wider">
              Overdue Dues
            </span>
            <span className="w-6 h-6 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[15px]">warning</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-headline text-[17px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
              ₹{monthDuesStats.overdueAmt.toLocaleString()}
            </span>
            <span className="font-label text-[10px] px-1.5 py-0.2 rounded font-bold bg-rose-100 text-rose-800">
              {monthDuesStats.overdueCount} Overdue
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-label text-[11px] text-emerald-700 dark:text-emerald-300 font-bold uppercase tracking-wider">
              Upcoming Dues
            </span>
            <span className="w-6 h-6 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[15px]">schedule</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-headline text-[17px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              ₹{monthDuesStats.upcomingAmt.toLocaleString()}
            </span>
            <span className="font-label text-[10px] px-1.5 py-0.2 rounded font-bold bg-emerald-100 text-emerald-800">
              {monthDuesStats.upcomingCount} Scheduled
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium">
              {selectedMonth ? `Outstanding (${monthDateRange.label})` : 'Total Outstanding'}
            </span>
            <span className="w-6 h-6 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[15px]">pending_actions</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-headline text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              ₹{(selectedMonth ? monthDuesStats.rangeOutstanding : totalPending).toLocaleString()}
            </span>
            <span className="font-label text-[10px] text-light-outline">
              All-Time: ₹{totalPending.toLocaleString()}
            </span>
          </div>
        </article>

        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded p-2.5 shadow-xs flex flex-col justify-between gap-1.5 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium">
              Recovery Efficiency
            </span>
            <span className="w-6 h-6 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[15px]">trending_up</span>
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <span className="font-headline text-[17px] font-bold text-purple-600 dark:text-purple-400 tabular-nums">
              {collectionPercentage}%
            </span>
            <span className="font-label text-[10px] text-light-outline">
              Paid: ₹{totalCollected.toLocaleString()}
            </span>
          </div>
        </article>
      </section>

      {/* Visual Analytics Row: Bar Chart & Donut Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left 7 Cols: Monthly Collection Bar Graph */}
        <article className="lg:col-span-7 bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-sm p-4 sm:p-5 flex flex-col justify-between gap-3">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col">
              <h2 className="font-title text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                Monthly Fee Collection Trend
              </h2>
              <span className="font-body text-body-xs text-light-on-surface-variant">
                Jun – Nov 2026 (in ₹ Lakhs)
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-label text-label-xs text-light-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0037B0]"></span>Collected
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-label-xs text-light-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#B45309]"></span>Pending
              </span>
            </div>
          </header>

          <div className="w-full pt-2">
            <svg viewBox="0 0 560 170" className="w-full h-auto" role="img" aria-label="Monthly fee collection bar chart">
              <line x1="40" y1="20" x2="544" y2="20" stroke="#E2E8F0" strokeDasharray="3 3"></line>
              <line x1="40" y1="60" x2="544" y2="60" stroke="#E2E8F0" strokeDasharray="3 3"></line>
              <line x1="40" y1="100" x2="544" y2="100" stroke="#E2E8F0" strokeDasharray="3 3"></line>
              <line x1="40" y1="130" x2="544" y2="130" stroke="#CBD5E1"></line>

              <text x="32" y="24" textAnchor="end" fill="#64748B" fontSize="10" fontFamily="Inter, sans-serif">₹6L</text>
              <text x="32" y="64" textAnchor="end" fill="#64748B" fontSize="10" fontFamily="Inter, sans-serif">₹4L</text>
              <text x="32" y="104" textAnchor="end" fill="#64748B" fontSize="10" fontFamily="Inter, sans-serif">₹2L</text>
              <text x="32" y="134" textAnchor="end" fill="#64748B" fontSize="10" fontFamily="Inter, sans-serif">₹0</text>

              {/* Jun */}
              <rect x="64" y="85" width="20" height="45" rx="3" fill="#0037B0"></rect>
              <rect x="88" y="118" width="14" height="12" rx="2" fill="#B45309"></rect>
              <text x="85" y="150" textAnchor="middle" fill="#475569" fontSize="11" fontFamily="Inter, sans-serif">Jun</text>

              {/* Jul */}
              <rect x="146" y="75" width="20" height="55" rx="3" fill="#0037B0"></rect>
              <rect x="170" y="114" width="14" height="16" rx="2" fill="#B45309"></rect>
              <text x="167" y="150" textAnchor="middle" fill="#475569" fontSize="11" fontFamily="Inter, sans-serif">Jul</text>

              {/* Aug */}
              <rect x="228" y="72" width="20" height="58" rx="3" fill="#0037B0"></rect>
              <rect x="252" y="116" width="14" height="14" rx="2" fill="#B45309"></rect>
              <text x="249" y="150" textAnchor="middle" fill="#475569" fontSize="11" fontFamily="Inter, sans-serif">Aug</text>

              {/* Sep */}
              <rect x="310" y="64" width="20" height="66" rx="3" fill="#0037B0"></rect>
              <rect x="334" y="112" width="14" height="18" rx="2" fill="#B45309"></rect>
              <text x="331" y="150" textAnchor="middle" fill="#475569" fontSize="11" fontFamily="Inter, sans-serif">Sep</text>

              {/* Oct */}
              <rect x="392" y="70" width="20" height="60" rx="3" fill="#0037B0"></rect>
              <rect x="416" y="114" width="14" height="16" rx="2" fill="#B45309"></rect>
              <text x="413" y="150" textAnchor="middle" fill="#475569" fontSize="11" fontFamily="Inter, sans-serif">Oct</text>

              {/* Nov */}
              <rect x="474" y="45" width="20" height="85" rx="3" fill="#0037B0"></rect>
              <rect x="498" y="116" width="14" height="14" rx="2" fill="#B45309"></rect>
              <text x="495" y="150" textAnchor="middle" fill="#0F172A" fontWeight="600" fontSize="11" fontFamily="Inter, sans-serif">Nov</text>
            </svg>
          </div>
        </article>

        {/* Right 5 Cols: Fee Status Donut Chart */}
        <article className="lg:col-span-5 bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-sm p-4 sm:p-5 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <div className="flex flex-col">
              <h2 className="font-title text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                Fee Status Distribution
              </h2>
              <span className="font-body text-body-xs text-light-on-surface-variant">
                Total ₹25,00,000 Portfolio
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-xs font-semibold">
              74% Paid
            </span>
          </header>

          <div className="flex flex-col sm:flex-row items-center gap-4 my-auto">
            {/* SVG Donut */}
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                <circle cx="70" cy="70" r="56" fill="none" stroke="#E2E8F0" strokeWidth="18"></circle>
                <circle cx="70" cy="70" r="56" fill="none" stroke="#059669" strokeWidth="18" strokeDasharray="260.38 351.86" strokeDashoffset="0"></circle>
                <circle cx="70" cy="70" r="56" fill="none" stroke="#B45309" strokeWidth="18" strokeDasharray="63.33 351.86" strokeDashoffset="-260.38"></circle>
                <circle cx="70" cy="70" r="56" fill="none" stroke="#BE123C" strokeWidth="18" strokeDasharray="28.15 351.86" strokeDashoffset="-323.71"></circle>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-headline text-headline-sm font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  74%
                </span>
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Collected
                </span>
              </div>
            </div>

            {/* Legend List */}
            <div className="flex-1 w-full flex flex-col gap-2">
              <div className="flex items-center justify-between p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-body-sm">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-success shrink-0"></span>
                  <span className="font-medium text-light-on-surface dark:text-dark-on-surface">Collected (74%)</span>
                </div>
                <span className="font-mono font-semibold">₹18.5L</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-body-sm">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-pending shrink-0"></span>
                  <span className="font-medium text-light-on-surface dark:text-dark-on-surface">Pending (18%)</span>
                </div>
                <span className="font-mono font-semibold">₹4.5L</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-body-sm">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-overdue shrink-0"></span>
                  <span className="font-medium text-light-on-surface dark:text-dark-on-surface">Overdue (8%)</span>
                </div>
                <span className="font-mono font-semibold">₹2.0L</span>
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* Filters Toolbar */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-sm p-3.5 flex flex-col gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative flex items-center lg:col-span-2">
            <span className="material-symbols-outlined text-light-outline text-[18px] absolute left-3 pointer-events-none">
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name, ID, or course..."
              className="w-full pl-9 pr-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-sm placeholder:text-light-outline focus:outline-none focus:ring-1 focus:ring-light-primary"
            />
          </div>

          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-sm focus:outline-none focus:ring-1 focus:ring-light-primary"
          >
            <option value="all">All Courses</option>
            <option value="Graphic Design">Graphic Design</option>
            <option value="UI/UX">UI/UX Design</option>
            <option value="Full-Stack">Full-Stack Web</option>
            <option value="Data Science">Data Science</option>
            <option value="Digital Marketing">Digital Marketing</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-body-sm focus:outline-none focus:ring-1 focus:ring-light-primary"
          >
            <option value="all">All Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Partial Payment">Partial Payment</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Overdue">Overdue</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setSearch('')
              setCourseFilter('all')
              setBatchFilter('all')
              setStatusFilter('all')
              setMethodFilter('all')
            }}
            className="px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant hover:text-light-on-surface text-body-sm font-medium transition-colors flex items-center justify-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">filter_alt_off</span>
            <span>Clear Filters</span>
          </button>
        </div>
      </section>

      {/* Main Tables: Tab Switch between Student Fee Ledger & Payment History */}
      <div className="flex flex-col gap-3">
        {/* Table Tabs */}
        <div className="flex items-center justify-between border-b border-light-outline-variant dark:border-dark-outline-variant pb-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className={`px-3.5 py-1.5 rounded font-label text-label-md font-semibold transition-colors flex items-center gap-2 ${
                activeTab === 'ledger'
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">account_balance_wallet</span>
              <span>Student Fee Ledger ({filteredLedgers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3.5 py-1.5 rounded font-label text-label-md font-semibold transition-colors flex items-center gap-2 ${
                activeTab === 'history'
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">receipt_long</span>
              <span>Payment History ({filteredTransactions.length})</span>
            </button>
          </div>
        </div>

        {/* LEDGER TABLE */}
        {activeTab === 'ledger' && (
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 font-label text-label-sm text-light-on-surface-variant">
                    <th className="px-3.5 py-3 font-semibold uppercase">Student ID</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Student Name</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Course Name</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Batch</th>
                    <th className="px-3.5 py-3 font-semibold uppercase text-right">Total Fee</th>
                    <th className="px-3.5 py-3 font-semibold uppercase text-right">Paid</th>
                    <th className="px-3.5 py-3 font-semibold uppercase text-right">Balance</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Due Date</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Status</th>
                    <th className="px-3.5 py-3 font-semibold uppercase text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {filteredLedgers.map((l) => (
                    <tr
                      key={l.id}
                      className="hover:bg-light-surface-container-low/50 dark:hover:bg-dark-surface-container/50 transition-colors"
                    >
                      <td className="px-3.5 py-3 whitespace-nowrap font-mono text-mono-sm font-semibold text-light-primary dark:text-dark-primary">
                        {l.student_id}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {l.student_name}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap text-light-on-surface dark:text-dark-on-surface">
                        {l.course}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap font-mono text-mono-sm text-light-on-surface-variant">
                        {l.batch}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap tabular-nums font-mono">
                        ₹{l.total_fee.toLocaleString()}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap tabular-nums font-mono text-success font-semibold">
                        ₹{l.paid_amount.toLocaleString()}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap tabular-nums font-mono font-bold text-light-on-surface dark:text-dark-on-surface">
                        ₹{l.balance_due.toLocaleString()}
                        {(Number(l.advance_amount) > 0 || l.paid_amount > l.total_fee) && (
                          <span className="block text-[10px] font-semibold text-sky-700">
                            +₹{(Number(l.advance_amount) || (l.paid_amount - l.total_fee)).toLocaleString()} Advance
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap tabular-nums text-light-on-surface-variant">
                        {l.due_date}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-label-xs font-semibold ${getStatusBadge(
                            l.status
                          )}`}
                        >
                          {l.status}
                        </span>
                        {Array.isArray(l.fee_schedule) && l.fee_schedule.length > 0 && (() => {
                          const partialCount = l.fee_schedule.filter((inst) => {
                            const amt = Number(inst.amount) || 0
                            const paid = Number(inst.paid_amount) || 0
                            const due = inst.due_amount !== undefined ? Number(inst.due_amount) : Math.max(0, amt - paid)
                            return inst.status === 'Partial' || (paid > 0 && due > 0)
                          }).length
                          const paidCount = l.fee_schedule.filter((inst) => inst.status === 'Paid').length
                          return (
                            <span className="block mt-1 text-[10px] font-medium text-light-on-surface-variant">
                              {partialCount > 0 ? (
                                <span className="text-amber-700 font-semibold">
                                  {partialCount} Partial · {paidCount}/{l.fee_schedule.length} Paid
                                </span>
                              ) : (
                                `${paidCount}/${l.fee_schedule.length} Installments Paid`
                              )}
                            </span>
                          )
                        })()}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenCollect(l.student_id, true)}
                            className="px-2.5 py-1 rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low font-label text-label-xs font-semibold transition-colors"
                            title="Schedule or adjust total fee & due dates"
                          >
                            Schedule
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenCollect(l.student_id, false)}
                            className="px-3 py-1 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-xs font-semibold transition-colors"
                          >
                            Collect
                          </button>
                          {l.balance_due <= 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const related = transactions.find((t) => t.student_id === l.student_id)
                                if (related) {
                                  setViewingReceipt(related)
                                } else {
                                  setViewingReceipt({
                                    receipt_no: 'RCP-2026-0449',
                                    txn_id: 'TXN-2026-8841',
                                    student_id: l.student_id,
                                    student_name: l.student_name,
                                    course: l.course,
                                    batch: l.batch,
                                    payment_date: '2026-11-20',
                                    method: 'Bank Transfer',
                                    amount: l.total_fee,
                                    total_fee: l.total_fee,
                                    prev_paid: 0,
                                    balance: 0,
                                  })
                                }
                              }}
                              className="px-2.5 py-1 rounded border border-light-outline-variant font-label text-label-xs font-medium hover:bg-light-surface-container-low transition-colors"
                            >
                              Receipt
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredLedgers.length === 0 && (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-light-on-surface-variant">
                        No student fee records found matching criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* PAYMENT HISTORY TABLE */}
        {activeTab === 'history' && (
          <section className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 font-label text-label-sm text-light-on-surface-variant">
                    <th className="px-3.5 py-3 font-semibold uppercase">Transaction ID</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Receipt Number</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Student Name</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Course</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Payment Date</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Method</th>
                    <th className="px-3.5 py-3 font-semibold uppercase text-right">Amount</th>
                    <th className="px-3.5 py-3 font-semibold uppercase">Status</th>
                    <th className="px-3.5 py-3 font-semibold uppercase text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {filteredTransactions.map((t) => (
                    <tr
                      key={t.id}
                      className="hover:bg-light-surface-container-low/50 dark:hover:bg-dark-surface-container/50 transition-colors"
                    >
                      <td className="px-3.5 py-3 font-mono text-mono-sm text-light-on-surface-variant">
                        {t.txn_id}
                      </td>
                      <td className="px-3.5 py-3 font-mono text-mono-sm font-semibold text-light-primary dark:text-dark-primary">
                        {t.receipt_no}
                      </td>
                      <td className="px-3.5 py-3 font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {t.student_name}
                      </td>
                      <td className="px-3.5 py-3 text-light-on-surface-variant">
                        {t.course}
                      </td>
                      <td className="px-3.5 py-3 tabular-nums text-light-on-surface-variant">
                        {t.payment_date}
                      </td>
                      <td className="px-3.5 py-3">
                        <span className="px-2 py-0.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-body-xs font-medium">
                          {t.method}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono font-bold text-success tabular-nums">
                        ₹{t.amount.toLocaleString()}
                      </td>
                      <td className="px-3.5 py-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-label-xs font-semibold bg-success-container text-on-success-container">
                          Success
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setViewingReceipt(t)}
                          className="px-2.5 py-1 text-label-xs font-semibold text-light-primary dark:text-dark-primary hover:underline"
                        >
                          View Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {/* COLLECT STUDENT PAYMENT & FLEXIBLE SCHEDULER MODAL */}
      {showCollectModal && selectedStudent && (() => {
        const totalToReceive = Math.max(0, Number(editableTotalFee) || 0)
        const alreadyPaid = Number(selectedStudent.paid_amount) || 0
        const dueBefore = Math.max(0, totalToReceive - alreadyPaid)
        const collectingNow = Math.max(0, Number(payAmount) || 0)
        const newTotalPaid = alreadyPaid + collectingNow
        const remainingAfter = Math.max(0, totalToReceive - newTotalPaid)
        const excessAdvance = Math.max(0, newTotalPaid - totalToReceive)
        const scheduledTotal = feeSchedule.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
        const scheduleDiff = remainingAfter - scheduledTotal

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn overflow-y-auto">
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-bright rounded-lg border border-light-outline-variant dark:border-dark-outline-variant shadow-xl max-w-2xl w-full overflow-hidden my-auto max-h-[92vh] flex flex-col">
              <div className="px-6 py-4 bg-sidebar text-on-sidebar flex items-center justify-between border-b border-sidebar-surface shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-[20px] text-light-primary">payments</span>
                  <h3 className="font-title text-title-md font-semibold text-white">
                    Flexible Fee Collection &amp; Installment Scheduler
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCollectModal(false)}
                  className="text-white/80 hover:text-white"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              <form onSubmit={handleSubmitPayment} className="p-5 flex flex-col gap-4 overflow-y-auto">
                {/* Student Selection */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm font-medium">Select Student *</span>
                    <select
                      value={collectingStudentId}
                      onChange={(e) => handleStudentSelectChange(e.target.value)}
                      className="px-3 py-1.5 text-body-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container"
                    >
                      {ledgers.map((l) => (
                        <option key={l.student_id} value={l.student_id}>
                          {l.student_id} — {l.student_name} ({l.course}) • Due: ₹{l.balance_due.toLocaleString()}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
                    <span className="font-label text-label-xs text-light-on-surface-variant block">Course</span>
                    <span className="font-body text-body-sm font-semibold">{selectedStudent.course}</span>
                  </div>
                  <div className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
                    <span className="font-label text-label-xs text-light-on-surface-variant block">Assigned Batch</span>
                    <span className="font-mono text-mono-sm font-semibold">{selectedStudent.batch}</span>
                  </div>
                </div>

                {/* Live 4-Column Fee Breakdown (with Editable Total Amount to Receive) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant">
                  <div>
                    <span className="font-label text-label-xs text-light-on-surface-variant block mb-0.5">
                      Total to Receive (₹)
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={editableTotalFee}
                      onChange={(e) => handleTotalFeeChange(e.target.value)}
                      className="w-full px-2 py-1 text-xs font-mono font-bold rounded border border-light-outline-variant bg-white"
                      title="Edit total amount to receive from this student"
                    />
                  </div>
                  <div>
                    <span className="font-label text-label-xs text-light-on-surface-variant block">Already Paid</span>
                    <span className="font-mono text-mono-sm font-bold text-success">₹{alreadyPaid.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="font-label text-label-xs text-light-on-surface-variant block">Collecting Now</span>
                    <span className="font-mono text-mono-sm font-bold text-light-primary">₹{collectingNow.toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="font-label text-label-xs text-light-on-surface-variant block">
                      {excessAdvance > 0 ? 'Advance / Excess' : 'New Balance Due'}
                    </span>
                    <span className={`font-mono text-mono-sm font-bold ${excessAdvance > 0 ? 'text-sky-700' : remainingAfter > 0 ? 'text-overdue' : 'text-success'}`}>
                      ₹{(excessAdvance > 0 ? excessAdvance : remainingAfter).toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Existing Scheduled Installments Quick-Pay */}
                {Array.isArray(selectedStudent.fee_schedule) && selectedStudent.fee_schedule.length > 0 && (() => {
                  const totalRemainingInst = selectedStudent.fee_schedule.reduce((s, x) => {
                    const amt = Number(x.amount) || 0
                    const paid = Number(x.paid_amount) || (x.status === 'Paid' ? amt : 0)
                    const due = x.due_amount !== undefined ? Number(x.due_amount) : Math.max(0, amt - paid)
                    return s + due
                  }, 0)
                  return (
                    <div className="rounded-lg border border-light-outline-variant p-2.5 bg-sky-50/40">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <span className="text-[11px] font-bold text-sky-900">
                          Scheduled Installments (Click an installment to collect full or partial amount)
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePayAmountChange(totalRemainingInst || dueBefore)}
                          className="px-2 py-0.5 rounded bg-sky-600 text-white text-[10px] font-bold hover:bg-sky-700"
                        >
                          Collect All Due (₹{(totalRemainingInst || dueBefore).toLocaleString()})
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedStudent.fee_schedule.map((inst, idx) => {
                          const instAmt = Number(inst.amount) || 0
                          const instPaid = Number(inst.paid_amount) || (inst.status === 'Paid' ? instAmt : 0)
                          const instDue = inst.due_amount !== undefined ? Number(inst.due_amount) : Math.max(0, instAmt - instPaid)
                          const isPaid = inst.status === 'Paid' || instDue <= 0
                          const isPartial = !isPaid && instPaid > 0
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={isPaid}
                              onClick={() => handlePayAmountChange(instDue)}
                              className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                                isPaid
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default opacity-80'
                                  : isPartial
                                  ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                  : 'border-sky-200 bg-white text-sky-900 hover:bg-sky-100'
                              }`}
                            >
                              {inst.label || `Installment ${idx + 1}`}:{' '}
                              {isPaid ? (
                                <span>✓ Paid ₹{instAmt.toLocaleString()}</span>
                              ) : isPartial ? (
                                <span>
                                  Partial (Paid ₹{instPaid.toLocaleString()} / ₹{instAmt.toLocaleString()} · Due ₹{instDue.toLocaleString()})
                                </span>
                              ) : (
                                <span>
                                  ₹{instDue.toLocaleString()} ({inst.due_date})
                                </span>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })()}

                {/* Flexible Amount + Presets */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-label text-label-sm font-medium">Collect Now Amount (₹)</span>
                      <div className="flex items-center gap-1 text-[10px]">
                        <button
                          type="button"
                          onClick={() => handlePayAmountChange(dueBefore)}
                          className="px-1.5 py-0.5 rounded bg-light-primary/10 text-light-primary font-bold hover:bg-light-primary/20"
                        >
                          Full
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePayAmountChange(Math.round(dueBefore * 0.5))}
                          className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                        >
                          50%
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePayAmountChange(Math.round(dueBefore * 0.25))}
                          className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                        >
                          25%
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePayAmountChange(20000)}
                          className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                        >
                          ₹20k
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePayAmountChange(10000)}
                          className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                        >
                          ₹10k
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePayAmountChange(0)}
                          className="px-1.5 py-0.5 rounded bg-light-surface-container-high font-semibold"
                        >
                          Zero
                        </button>
                      </div>
                    </div>
                    <input
                      type="number"
                      min="0"
                      value={payAmount}
                      onChange={(e) => handlePayAmountChange(e.target.value)}
                      placeholder="Enter any amount..."
                      className="px-3 py-1.5 text-body-sm font-mono font-bold rounded border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm font-medium">Payment Method *</span>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="px-3 py-1.5 text-body-sm rounded border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                      <option value="Bank Transfer">Bank Transfer (NEFT / RTGS / IMPS)</option>
                      <option value="Card">Credit / Debit Card</option>
                      <option value="Cash">Cash at Counter</option>
                      <option value="Cheque">Cheque / DD</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm font-medium">Payment Date</span>
                    <input
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="px-3 py-1.5 text-body-sm rounded border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm font-medium">Transaction Ref / Cheque No.</span>
                    <input
                      type="text"
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      placeholder="Optional UTR / Ref ID"
                      className="px-3 py-1.5 text-body-sm rounded border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm font-medium">Payment Note / Remarks</span>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="e.g. Installment 2 fee collection verified"
                    className="px-3 py-1.5 text-body-sm rounded border border-light-outline-variant bg-light-surface-container-lowest"
                  />
                </label>

                {/* Flexible Remaining Balance Scheduler */}
                {remainingAfter > 0 && (
                  <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low/40 p-3 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowScheduler((s) => !s)}
                        className="flex items-center gap-1.5 text-xs font-bold text-light-on-surface"
                      >
                        <span className="material-symbols-outlined text-[18px] text-light-primary">
                          event_repeat
                        </span>
                        Schedule Remaining Due (₹{remainingAfter.toLocaleString()})
                        <span className="material-symbols-outlined text-[16px]">
                          {showScheduler ? 'expand_less' : 'expand_more'}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        {[1, 2, 3, 4].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => {
                              setShowScheduler(true)
                              setScheduleEdited(true)
                              setFeeSchedule(buildSplitSchedule(remainingAfter, cnt))
                            }}
                            className="px-2 py-0.5 rounded border border-light-outline-variant bg-white font-semibold hover:bg-light-surface-container-high"
                          >
                            {cnt === 1 ? 'Single Due' : `${cnt} Splits`}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setShowScheduler(true)
                            setScheduleEdited(true)
                            setFeeSchedule((prev) => [
                              ...prev,
                              {
                                label: `Installment ${prev.length + 1}`,
                                due_date: addDaysISO(30 * (prev.length + 1)),
                                amount: Math.max(0, scheduleDiff),
                                status: 'Pending',
                              },
                            ])
                          }}
                          className="px-2 py-0.5 rounded bg-light-primary/10 text-light-primary font-bold hover:bg-light-primary/20"
                        >
                          + Add Due Date
                        </button>
                      </div>
                    </div>

                    {showScheduler && (
                      <>
                        <div className="flex items-center justify-between text-[11px]">
                          <span>
                            Scheduled Total: <strong className="font-mono">₹{scheduledTotal.toLocaleString()}</strong>
                          </span>
                          {scheduleDiff === 0 ? (
                            <span className="text-emerald-700 font-bold flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]">check_circle</span>
                              100% Reconciled
                            </span>
                          ) : (
                            <span className="text-amber-700 font-bold">
                              Unallocated: ₹{scheduleDiff.toLocaleString()}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                          {feeSchedule.map((item, idx) => (
                            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                              <input
                                type="text"
                                value={item.label || ''}
                                onChange={(e) => {
                                  setScheduleEdited(true)
                                  setFeeSchedule((prev) =>
                                    prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                                  )
                                }}
                                placeholder="Label"
                                className="col-span-4 px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                              />
                              <input
                                type="date"
                                value={item.due_date || ''}
                                onChange={(e) => {
                                  setScheduleEdited(true)
                                  setFeeSchedule((prev) =>
                                    prev.map((row, i) => (i === idx ? { ...row, due_date: e.target.value } : row))
                                  )
                                }}
                                className="col-span-4 px-2 py-1 text-xs rounded border border-light-outline-variant bg-white"
                              />
                              <input
                                type="number"
                                min="0"
                                value={item.amount ?? 0}
                                onChange={(e) => {
                                  setScheduleEdited(true)
                                  setFeeSchedule((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, amount: Number(e.target.value) || 0 } : row
                                    )
                                  )
                                }}
                                className="col-span-3 px-2 py-1 text-xs font-mono font-bold rounded border border-light-outline-variant bg-white"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setScheduleEdited(true)
                                  setFeeSchedule((prev) => prev.filter((_, i) => i !== idx))
                                }}
                                className="col-span-1 text-rose-600 hover:text-rose-800 flex justify-center"
                                title="Remove installment"
                              >
                                <span className="material-symbols-outlined text-[16px]">delete</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-light-outline-variant mt-1">
                  <button
                    type="button"
                    onClick={() => setShowCollectModal(false)}
                    className="px-3.5 py-1.5 rounded border border-light-outline-variant text-body-sm hover:bg-light-surface-container-low transition-colors"
                  >
                    Cancel
                  </button>
                  {collectingNow === 0 && (
                    <button
                      type="button"
                      disabled={savingSchedule}
                      onClick={handleSaveScheduleOnly}
                      className="px-4 py-1.5 rounded bg-light-primary hover:bg-light-primary-container text-light-on-primary font-semibold text-body-sm shadow-sm transition-colors disabled:opacity-50"
                    >
                      {savingSchedule ? 'Saving...' : 'Save Total Fee & Schedule'}
                    </button>
                  )}
                  {collectingNow > 0 && (
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded bg-light-primary hover:bg-light-primary-container text-light-on-primary font-semibold text-body-sm shadow-sm transition-colors"
                    >
                      Collect ₹{collectingNow.toLocaleString()} &amp; Generate Receipt
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )
      })()}

      {/* DIGITAL PAYMENT RECEIPT MODAL (From UI reference/payment_receipt) */}
      {viewingReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-bright rounded-lg border border-light-outline-variant dark:border-dark-outline-variant shadow-xl max-w-2xl w-full overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded bg-light-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px] text-white">school</span>
                </div>
                <div>
                  <h3 className="font-title text-title-md font-bold tracking-tight">BIXCEL INSTITUTE</h3>
                  <span className="font-label text-label-xs opacity-80">Official Tuition Fee Receipt • IMS + LMS</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingReceipt(null)}
                className="text-white/80 hover:text-white"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Receipt Body */}
            <div className="p-6 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-light-outline-variant dark:border-dark-outline-variant pb-3">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container text-label-xs font-semibold inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-success"></span>
                    <span>Verified Payment</span>
                  </span>
                  <h4 className="font-mono text-mono-md font-bold text-light-primary dark:text-dark-primary mt-1">
                    Receipt No: {viewingReceipt.receipt_no}
                  </h4>
                </div>
                <div className="text-sm sm:text-right font-mono text-light-on-surface-variant">
                  <span>Transaction ID: {viewingReceipt.txn_id}</span>
                </div>
              </div>

              {/* Student Metadata */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant text-body-sm">
                <div>
                  <span className="font-label text-label-xs text-light-on-surface-variant block">Student Name</span>
                  <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">{viewingReceipt.student_name}</span>
                </div>
                <div>
                  <span className="font-label text-label-xs text-light-on-surface-variant block">Student ID</span>
                  <span className="font-mono font-semibold">{viewingReceipt.student_id}</span>
                </div>
                <div>
                  <span className="font-label text-label-xs text-light-on-surface-variant block">Course Name</span>
                  <span className="font-semibold">{viewingReceipt.course}</span>
                </div>
                <div>
                  <span className="font-label text-label-xs text-light-on-surface-variant block">Batch Code</span>
                  <span className="font-mono font-semibold">{viewingReceipt.batch}</span>
                </div>
              </div>

              {/* Financial Breakdown Table */}
              <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
                <table className="w-full text-left border-collapse text-body-sm">
                  <thead>
                    <tr className="bg-light-surface-container-low dark:bg-dark-surface-container/60 border-b border-light-outline-variant">
                      <th className="px-3.5 py-2 font-semibold">Fee Component / Description</th>
                      <th className="px-3.5 py-2 font-semibold text-right">Amount (INR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    <tr>
                      <td className="px-3.5 py-2">Total Course Fee ({viewingReceipt.course})</td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums">
                        ₹{(viewingReceipt.total_fee || viewingReceipt.amount).toLocaleString()}.00
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 text-light-on-surface-variant">Previously Paid Amount</td>
                      <td className="px-3.5 py-2 text-right font-mono tabular-nums text-light-on-surface-variant">
                        ₹{(viewingReceipt.prev_paid || 0).toLocaleString()}.00
                      </td>
                    </tr>
                    <tr className="bg-light-primary-tint/40 dark:bg-dark-primary-tint/30">
                      <td className="px-3.5 py-2.5 font-semibold text-light-primary dark:text-dark-primary">
                        Current Paid Amount ({viewingReceipt.method})
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-bold text-light-primary dark:text-dark-primary tabular-nums">
                        ₹{viewingReceipt.amount.toLocaleString()}.00
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2 font-medium">Remaining Balance Due</td>
                      <td className="px-3.5 py-2 text-right font-mono font-semibold tabular-nums text-success">
                        ₹{(viewingReceipt.balance || 0).toLocaleString()}.00
                      </td>
                    </tr>
                    {Number(viewingReceipt.advance || 0) > 0 && (
                      <tr className="bg-sky-50/70">
                        <td className="px-3.5 py-2 font-semibold text-sky-800">Advance / Excess Credit</td>
                        <td className="px-3.5 py-2 text-right font-mono font-bold tabular-nums text-sky-800">
                          +₹{Number(viewingReceipt.advance).toLocaleString()}.00
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Scheduled Installments / Fee Scheduler Breakdown in Receipt */}
              {(() => {
                const matchedLedger = ledgers.find((l) => l.student_id === viewingReceipt.student_id)
                const receiptSchedule = Array.isArray(viewingReceipt.fee_schedule) && viewingReceipt.fee_schedule.length > 0
                  ? viewingReceipt.fee_schedule
                  : (Array.isArray(matchedLedger?.fee_schedule) ? matchedLedger.fee_schedule : [])
                if (receiptSchedule.length === 0) return null
                return (
                  <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded overflow-hidden">
                    <div className="px-3.5 py-1.5 bg-light-surface-container-low dark:bg-dark-surface-container/60 border-b border-light-outline-variant text-xs font-bold text-light-on-surface">
                      Fee Payment Schedule (Installment Balance)
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-light-outline-variant/70 text-[10px] uppercase text-light-on-surface-variant bg-light-surface-container-low/30">
                          <th className="px-3 py-1.5">#</th>
                          <th className="px-3 py-1.5">Installment</th>
                          <th className="px-3 py-1.5">Due Date</th>
                          <th className="px-3 py-1.5 text-right">Amount</th>
                          <th className="px-3 py-1.5 text-right">Paid</th>
                          <th className="px-3 py-1.5 text-right">Due</th>
                          <th className="px-3 py-1.5 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant/60">
                        {receiptSchedule.map((inst, idx) => {
                          const iAmt = Number(inst.amount || 0)
                          const iPaid = Number(inst.paid_amount ?? (inst.status === 'Paid' ? iAmt : 0))
                          const iDue = Number(inst.due_amount ?? Math.max(0, iAmt - iPaid))
                          const iStatus = inst.status || (iDue <= 0 ? 'Paid' : iPaid > 0 ? 'Partial' : 'Pending')
                          return (
                            <tr key={idx}>
                              <td className="px-3 py-1.5 font-mono">{idx + 1}</td>
                              <td className="px-3 py-1.5 font-medium">{inst.label || `Installment ${idx + 1}`}</td>
                              <td className="px-3 py-1.5 font-mono">{inst.due_date || '--'}</td>
                              <td className="px-3 py-1.5 text-right font-mono">₹{iAmt.toLocaleString()}</td>
                              <td className="px-3 py-1.5 text-right font-mono text-emerald-700">₹{iPaid.toLocaleString()}</td>
                              <td className="px-3 py-1.5 text-right font-mono font-semibold">₹{iDue.toLocaleString()}</td>
                              <td className="px-3 py-1.5 text-center">
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                                    iStatus === 'Paid'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : iStatus === 'Partial'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {iStatus}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              })()}

              {/* Footer */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-body-xs text-light-on-surface-variant border-t border-light-outline-variant">
                <div>
                  <span>Method: <strong>{viewingReceipt.method}</strong></span> • <span>Date: {viewingReceipt.payment_date}</span>
                </div>
                <div className="font-semibold text-light-on-surface">
                  Authorized Signatory • Bixcel Finance
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="px-6 py-3.5 bg-light-surface-container-low dark:bg-dark-surface-container border-t border-light-outline-variant flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => alert(`Printing official fee receipt ${viewingReceipt.receipt_no}...`)}
                className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-semibold text-body-sm shadow-xs hover:bg-light-primary-container transition-colors inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">print</span>
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingReceipt(null)}
                className="px-3.5 py-1.5 rounded border border-light-outline-variant text-body-sm hover:bg-light-surface-container transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default FeesPayment
