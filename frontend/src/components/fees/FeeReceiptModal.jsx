import React from 'react'

const fmtINR = (val) => {
  const n = Number(val)
  return isNaN(n) ? '0' : n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

const getCleanPhone = (phone) => {
  if (!phone || typeof phone !== 'string') return ''
  return phone.replace(/[^0-9]/g, '')
}

/**
 * Generate & download a professional A4 PDF receipt using exact transaction snapshots.
 */
export async function downloadFeeReceiptPdf(receipt) {
  if (!receipt) return
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })

  const recNo = receipt.receipt_number || receipt.receipt_no || 'REC-0001'
  const recDate = String(receipt.payment_date || '').slice(0, 10) || '--'
  const totalFee = Number(receipt.total_fee_snapshot ?? receipt.total_fee ?? 0)
  const prevPaid = Number(receipt.previous_paid_snapshot ?? receipt.prev_paid ?? 0)
  const currPaid = Number(receipt.amount ?? 0)
  const totalPaid = Number(receipt.total_paid_snapshot ?? prevPaid + currPaid)
  const remBal = Number(receipt.remaining_balance_snapshot ?? receipt.balance ?? Math.max(0, totalFee - totalPaid))
  const instLabel = receipt.installment_label_snapshot || receipt.installment_number || 'Installment Payment'
  const isReversed = (receipt.payment_status || receipt.status) === 'Reversed'

  // Header band
  doc.setFillColor(43, 27, 84)
  doc.rect(0, 0, 210, 34, 'F')

  try {
    const img = new Image()
    img.src = '/bixcel-logo-negative.png'
    await new Promise((resolve) => {
      img.onload = resolve
      img.onerror = resolve
      setTimeout(resolve, 400)
    })
    if (img.complete && img.naturalWidth > 0) {
      doc.addImage(img, 'PNG', 14, 7, 36, 12)
    }
  } catch {
    // Logo optional if offline
  }

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('BIXCEL INSTITUTE OF TECHNOLOGIES PVT. LTD.', 56, 14)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text('Knowledge Park, Bengaluru  |  accounts@bixcel.edu  |  +91 98765 43210', 56, 20)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text(isReversed ? 'OFFICIAL FEE RECEIPT (REVERSED)' : 'OFFICIAL FEE PAYMENT RECEIPT', 56, 27)

  // Receipt Meta Box
  doc.setTextColor(30, 41, 59)
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(203, 213, 225)
  doc.roundedRect(14, 42, 182, 22, 2, 2, 'FD')

  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.text(`Receipt No: ${recNo}`, 19, 50)
  doc.text(`Receipt Date: ${recDate}`, 120, 50)
  doc.setFont('helvetica', 'normal')
  doc.text(`Transaction Ref: ${receipt.txn_id || receipt.transaction_reference || '--'}`, 19, 58)
  doc.text(`Payment Status: ${receipt.payment_status || receipt.status || 'Success'}`, 120, 58)

  // Student Details Box
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('Student & Course Details', 14, 74)
  doc.roundedRect(14, 77, 182, 28, 2, 2, 'S')

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(`Student Name: ${receipt.student_name || '--'}`, 19, 85)
  doc.text(`Student ID: ${receipt.student_id || '--'}`, 120, 85)
  doc.text(`Course: ${receipt.course || '--'}`, 19, 93)
  doc.text(`Batch: ${receipt.batch || '--'}`, 120, 93)
  doc.text(`Installment(s): ${instLabel}`, 19, 101)
  doc.text(`Payment Method: ${receipt.method || receipt.payment_method || 'UPI'}`, 120, 101)

  // Financial Breakdown Table
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('Payment Financial Summary', 14, 117)

  const rows = [
    ['Total Course Fee', `INR ${fmtINR(totalFee)}`],
    ['Previous Paid Amount', `INR ${fmtINR(prevPaid)}`],
    ['Current Payment Amount', `INR ${fmtINR(currPaid)}`],
    ['Total Amount Paid (After This Payment)', `INR ${fmtINR(totalPaid)}`],
    ['Remaining Balance', `INR ${fmtINR(remBal)}`],
  ]

  let y = 121
  rows.forEach(([label, val], idx) => {
    const isHighlight = idx === 2 || idx === 4
    doc.setFillColor(isHighlight ? 241 : 255, isHighlight ? 245 : 255, isHighlight ? 249 : 255)
    doc.rect(14, y, 182, 10, 'FD')
    doc.setFont('helvetica', isHighlight ? 'bold' : 'normal')
    doc.setFontSize(9.5)
    doc.text(label, 19, y + 6.5)
    doc.text(val, 191, y + 6.5, { align: 'right' })
    y += 10
  })

  // Notes
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text('Payment Notes:', 14, y + 10)
  doc.setFont('helvetica', 'normal')
  doc.text(String(receipt.notes || 'Tuition fee collection receipt.'), 14, y + 16, { maxWidth: 182 })

  // Footer / Signatures
  const sigY = 250
  doc.setDrawColor(148, 163, 184)
  doc.line(14, sigY, 74, sigY)
  doc.line(136, sigY, 196, sigY)
  doc.setFontSize(8.5)
  doc.text('Student / Guardian Signature', 14, sigY + 5)
  doc.setFont('helvetica', 'bold')
  doc.text('Authorized Signatory', 196, sigY + 5, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.text('Bixcel Finance & Accounts Office', 196, sigY + 10, { align: 'right' })

  doc.setFontSize(7.5)
  doc.setTextColor(100, 116, 139)
  doc.text('This is a computer-generated official receipt from Bixcel LMS.', 105, 282, { align: 'center' })

  doc.save(`${recNo}.pdf`)
}

export function FeeReceiptModal({ receipt, onClose }) {
  if (!receipt) return null

  const recNo = receipt.receipt_number || receipt.receipt_no || 'REC-0001'
  const recDate = String(receipt.payment_date || '').slice(0, 10) || '--'
  const totalFee = Number(receipt.total_fee_snapshot ?? receipt.total_fee ?? 0)
  const prevPaid = Number(receipt.previous_paid_snapshot ?? receipt.prev_paid ?? 0)
  const currPaid = Number(receipt.amount ?? 0)
  const totalPaid = Number(receipt.total_paid_snapshot ?? prevPaid + currPaid)
  const remBal = Number(receipt.remaining_balance_snapshot ?? receipt.balance ?? Math.max(0, totalFee - totalPaid))
  const instLabel = receipt.installment_label_snapshot || receipt.installment_number || 'Installment Payment'
  const isReversed = (receipt.payment_status || receipt.status) === 'Reversed'

  const waMsg = encodeURIComponent(
    `Bixcel Institute of Technologies - Official Fee Receipt\nReceipt No: ${recNo}\nDate: ${recDate}\nStudent: ${receipt.student_name || '--'} (${receipt.student_id || '--'})\nInstallment: ${instLabel}\nPaid Now: ₹${fmtINR(currPaid)}\nTotal Paid: ₹${fmtINR(totalPaid)}\nRemaining Balance: ₹${fmtINR(remBal)}\nMethod: ${receipt.method || 'UPI'}`
  )
  const cleanPhone = getCleanPhone(receipt.phone || '')
  const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${waMsg}` : `https://wa.me/?text=${waMsg}`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden text-slate-900 my-auto">
        {/* Header */}
        <div className="bg-[#2B1B54] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/bixcel-logo-negative.png" alt="Bixcel" className="h-8 w-auto object-contain" />
            <div>
              <h2 className="text-sm font-extrabold tracking-wide">BIXCEL INSTITUTE OF TECHNOLOGIES PVT. LTD.</h2>
              <p className="text-[11px] text-white/75">Knowledge Park, Bengaluru • accounts@bixcel.edu • +91 98765 43210</p>
            </div>
          </div>
          <div className="text-right font-mono text-xs">
            <div className="font-bold text-amber-300">{recNo}</div>
            <div className="text-white/80">{recDate}</div>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {isReversed && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold text-center">
              THIS TRANSACTION HAS BEEN REVERSED / REFUNDED
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs">
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">Student Name</span>
              <span className="font-bold text-slate-900">{receipt.student_name || '--'}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">Student ID</span>
              <span className="font-mono font-semibold text-slate-900">{receipt.student_id || '--'}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">Course</span>
              <span className="font-semibold text-slate-900">{receipt.course || '--'}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">Installment(s)</span>
              <span className="font-semibold text-[#2B1B54]">{instLabel}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">Payment Method</span>
              <span className="font-semibold text-slate-900">{receipt.method || receipt.payment_method || 'UPI'}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-semibold text-slate-500 block">Transaction Ref</span>
              <span className="font-mono text-slate-900">{receipt.txn_id || receipt.transaction_reference || '--'}</span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 overflow-hidden text-xs">
            <div className="flex justify-between px-4 py-2 border-b border-slate-100">
              <span className="text-slate-600">Total Course Fee</span>
              <span className="font-mono font-semibold">₹{fmtINR(totalFee)}</span>
            </div>
            <div className="flex justify-between px-4 py-2 border-b border-slate-100">
              <span className="text-slate-600">Previous Paid Amount</span>
              <span className="font-mono font-semibold">₹{fmtINR(prevPaid)}</span>
            </div>
            <div className="flex justify-between px-4 py-2.5 border-b border-slate-200 bg-emerald-50 font-bold text-emerald-900">
              <span>Current Payment Amount</span>
              <span className="font-mono text-sm">₹{fmtINR(currPaid)}</span>
            </div>
            <div className="flex justify-between px-4 py-2 border-b border-slate-100">
              <span className="text-slate-600">Total Amount Paid</span>
              <span className="font-mono font-semibold">₹{fmtINR(totalPaid)}</span>
            </div>
            <div className="flex justify-between px-4 py-2.5 bg-slate-50 font-bold">
              <span>Remaining Balance</span>
              <span className="font-mono text-rose-700">₹{fmtINR(remBal)}</span>
            </div>
          </div>

          {receipt.notes && (
            <div className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded border border-slate-200">
              <strong className="text-slate-800">Notes:</strong> {receipt.notes}
            </div>
          )}

          <div className="flex justify-between items-end pt-4 border-t border-slate-200 text-[11px] text-slate-500">
            <span>Authorized Signatory — Bixcel Finance Office</span>
            <span>Status: {receipt.payment_status || receipt.status || 'Success'}</span>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap justify-end gap-2 pt-2 print:hidden">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
            >
              Close
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-1.5 rounded bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">chat</span>
              <span>WhatsApp Share</span>
            </a>
            <button
              type="button"
              onClick={() => downloadFeeReceiptPdf(receipt)}
              className="px-3.5 py-1.5 rounded border border-[#2B1B54] text-[#2B1B54] text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">download</span>
              <span>Download A4 PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 rounded bg-[#2B1B54] text-white text-xs font-semibold hover:bg-[#3d2777] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">print</span>
              <span>Print Receipt</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default FeeReceiptModal
