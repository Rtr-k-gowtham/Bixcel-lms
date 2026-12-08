import React, { useRef, useState } from 'react'
import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'
import { TERMS_AND_CONDITIONS_23 } from './admissionConstants'

export function AdmissionPrintableA4({ data, onBack }) {
  const page1Ref = useRef(null)
  const page2Ref = useRef(null)
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  if (!data) return null

  const formatMoney = (val) => {
    const n = Number(val)
    return Number.isFinite(n)
      ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : '0.00'
  }

  const handlePrint = () => {
    window.print()
  }

  const handleDownloadPdf = async () => {
    if (!page1Ref.current || !page2Ref.current) return
    setDownloadingPdf(true)
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = pdf.internal.pageSize.getHeight()

      const captureOptions = {
        scale: 2,
        useCORS: true,
        backgroundColor: '#FFFFFF',
        logging: false,
      }

      const canvas1 = await html2canvas(page1Ref.current, captureOptions)
      const img1 = canvas1.toDataURL('image/png')
      const h1 = Math.min(pdfHeight, (canvas1.height * pdfWidth) / canvas1.width)
      pdf.addImage(img1, 'PNG', 0, 0, pdfWidth, h1)

      pdf.addPage('a4', 'portrait')
      const canvas2 = await html2canvas(page2Ref.current, captureOptions)
      const img2 = canvas2.toDataURL('image/png')
      const h2 = Math.min(pdfHeight, (canvas2.height * pdfWidth) / canvas2.width)
      pdf.addImage(img2, 'PNG', 0, 0, pdfWidth, h2)

      const safeNo = (data.admission_no || data.student_code || 'Admission').replace(/[^a-zA-Z0-9_-]/g, '_')
      pdf.save(`${safeNo}-Admission-Form.pdf`)
    } catch (err) {
      console.error('PDF export failed:', err)
      window.print()
    } finally {
      setDownloadingPdf(false)
    }
  }

  const filledEducations = (data.educations || []).filter(
    (e) => e.institution_name || e.year_of_passing || e.percentage
  )

  return (
    <div className="flex flex-col gap-5 w-full pb-8">
      {/* Top Action Bar (Hidden in Print) */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant p-3 rounded-lg shadow-xs">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">arrow_back</span>
              <span>Back to Admissions</span>
            </button>
          )}
          <div>
            <span className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface block">
              Admission Form Dossier • {data.admission_no}
            </span>
            <span className="text-[10px] text-light-on-surface-variant">
              2-Page A4 Template • Ready for PDF Download or Print
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0037B0] text-white text-xs font-semibold hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer shadow-xs"
          >
            <span className="material-symbols-outlined text-[15px]">
              {downloadingPdf ? 'hourglass_top' : 'picture_as_pdf'}
            </span>
            <span>{downloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">print</span>
            <span>Print A4 Form</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* A4 PAGE 1 — ENROLLMENT RECORD                                         */}
      {/* ===================================================================== */}
      <div
        ref={page1Ref}
        className="bg-white text-slate-900 border border-slate-200 border-t-4 border-t-[#0037B0] shadow-md mx-auto w-full max-w-[210mm] min-h-[297mm] px-7 py-6 print:border-0 print:border-t-4 print:border-t-[#0037B0] print:shadow-none print:max-w-none print:min-h-0 text-[10.5px] leading-snug flex flex-col justify-between"
      >
        <div>
          {/* Institutional Header */}
          <div className="flex items-start justify-between border-b border-slate-300 pb-3.5 mb-4 gap-4">
            <div className="flex flex-col gap-2">
              <img
                src="/bixcel-logo.png"
                alt="Bixcel Institute"
                className="h-11 w-auto max-w-[210px] object-contain object-left"
              />
              <div>
                <h1 className="text-[14px] font-extrabold uppercase tracking-wide text-slate-900">
                  Bixcel Institute of Technologies Pvt. Ltd.
                </h1>
                <p className="text-[10px] font-bold text-[#0037B0] uppercase tracking-widest mt-0.5">
                  Official Student Admission &amp; Enrollment Record
                </p>
              </div>
              <div className="flex flex-wrap gap-2 mt-0.5 text-[9.5px] font-mono">
                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800">
                  Admission No: <strong>{data.admission_no || '—'}</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800">
                  Date: <strong>{data.admission_date || '—'}</strong>
                </span>
                {data.student_code && (
                  <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[#0037B0]">
                    Student ID: <strong>{data.student_code}</strong>
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
                  Status: <strong>{data.status || 'Submitted'}</strong>
                </span>
              </div>
            </div>

            <div className="w-[88px] h-[108px] border border-slate-300 rounded-md flex items-center justify-center overflow-hidden shrink-0 bg-slate-50 shadow-2xs">
              {data.photo ? (
                <img src={data.photo} alt={data.full_name} className="w-full h-full object-cover" />
              ) : (
                <span className="text-[9.5px] text-slate-400 text-center px-2">Passport Size Photo</span>
              )}
            </div>
          </div>

          {/* 1. Personal Information */}
          <section className="mb-3.5">
            <div className="flex items-center gap-2 bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1 mb-1.5">
              <h2 className="font-bold uppercase text-[10px] tracking-wider text-slate-900">
                1. Personal Information
              </h2>
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[10px]">
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 w-[22%] font-semibold bg-slate-50 text-slate-700">Full Name</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[28%] font-bold text-slate-900">{data.full_name || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[22%] font-semibold bg-slate-50 text-slate-700">Date of Birth / Gender</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[28%]">{data.dob || '—'} • {data.gender || '—'}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Guardian Name</td>
                  <td className="border border-slate-300 px-2 py-1.5">{data.guardian_name || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Contact / Alt. No.</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-mono">
                    {data.contact_number || '—'}
                    {data.alternate_number ? ` / ${data.alternate_number}` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Email ID</td>
                  <td className="border border-slate-300 px-2 py-1.5">{data.email || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Aadhaar / Blood Group</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-mono">
                    {data.aadhaar_number || '—'} • {data.blood_group || '—'}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Permanent Address</td>
                  <td className="border border-slate-300 px-2 py-1.5" colSpan={3}>
                    {data.permanent_address || '—'}
                    {data.state ? `, ${data.state}` : ''}
                    {data.pincode ? ` - ${data.pincode}` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Professional Status</td>
                  <td className="border border-slate-300 px-2 py-1.5" colSpan={3}>
                    {Array.isArray(data.professional_status) && data.professional_status.length > 0
                      ? data.professional_status.join(', ')
                      : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* 2. Educational Qualifications */}
          <section className="mb-3.5">
            <div className="flex items-center gap-2 bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1 mb-1.5">
              <h2 className="font-bold uppercase text-[10px] tracking-wider text-slate-900">
                2. Educational Qualification
              </h2>
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[10px]">
              <thead>
                <tr className="bg-slate-50 text-slate-700">
                  <th className="border border-slate-300 px-2 py-1 text-left">Qualification</th>
                  <th className="border border-slate-300 px-2 py-1 text-left">Institution Name</th>
                  <th className="border border-slate-300 px-2 py-1 text-center w-20">Year</th>
                  <th className="border border-slate-300 px-2 py-1 text-right w-20">Percentage</th>
                </tr>
              </thead>
              <tbody>
                {filledEducations.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="border border-slate-300 px-2 py-1.5 text-center text-slate-400">
                      No educational details recorded
                    </td>
                  </tr>
                ) : (
                  filledEducations.map((edu, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-300 px-2 py-1 font-medium">
                        {edu.qualification === 'Other' && edu.custom_qualification
                          ? `Other (${edu.custom_qualification})`
                          : edu.qualification}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">{edu.institution_name || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{edu.year_of_passing || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                        {edu.percentage ? `${edu.percentage}%` : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>

          {/* 3. Course Selection, Background & References */}
          <section className="mb-3.5">
            <div className="flex items-center gap-2 bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1 mb-1.5">
              <h2 className="font-bold uppercase text-[10px] tracking-wider text-slate-900">
                3. Course Selection, Background &amp; Reference Details
              </h2>
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[10px]">
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 w-[22%] font-semibold bg-slate-50 text-slate-700">Course Name</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[28%] font-bold">{data.course_name || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[22%] font-semibold bg-slate-50 text-slate-700">Mode / Preferred Time</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[28%]">{data.learning_mode || '—'} • {data.preferred_batch_time || '—'}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Prior Knowledge</td>
                  <td className="border border-slate-300 px-2 py-1.5">{data.prior_knowledge || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Course Purpose</td>
                  <td className="border border-slate-300 px-2 py-1.5">{data.course_purpose || '—'}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Source / Referral</td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {data.hear_about_us || '—'}
                    {data.referred_by ? ` (Ref: ${data.referred_by})` : ''}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Handled By</td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    Walk-in: <strong>{data.walkin_done_by || '—'}</strong> • Adm: <strong>{data.admission_taken_by || '—'}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* 4 & 5. Schedule & Fee Summary */}
          <section className="mb-3.5 grid grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center gap-2 bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1 mb-1.5">
                <h2 className="font-bold uppercase text-[10px] tracking-wider text-slate-900">
                  4. Course Schedule
                </h2>
              </div>
              <table className="w-full border-collapse border border-slate-300 text-[10px]">
                <tbody>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 w-[44%]">Batch</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono font-bold">{data.batch_code || '—'}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50">Start – End Date</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono">
                      {data.course_start_date || '—'} to {data.course_end_date || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50">Duration</td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {data.course_duration || '—'} ({data.daily_duration || '—'})
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50">Batch Timing</td>
                    <td className="border border-slate-300 px-2 py-1.5">{data.batch_timing || '—'}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex items-center gap-2 bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1 mb-1.5">
                <h2 className="font-bold uppercase text-[10px] tracking-wider text-slate-900">
                  5. Fee &amp; Payment Summary
                </h2>
              </div>
              <table className="w-full border-collapse border border-slate-300 text-[10px]">
                <tbody>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 w-[48%]">Course Fee</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">₹{formatMoney(data.course_fee)}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50">Discount</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                      {data.discount_type === 'percent' ? `${data.discount_value || 0}%` : `₹${formatMoney(data.discount_value)}`}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50">Final Fee / Paid</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                      <strong>₹{formatMoney(data.final_course_fee)}</strong> / ₹{formatMoney(data.paid_amount)}
                    </td>
                  </tr>
                  <tr className="bg-blue-50/50">
                    <td className="border border-slate-300 px-2 py-1.5 font-bold text-[#0037B0]">Balance Due / Date</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold text-[#0037B0]">
                      ₹{formatMoney(data.due_amount)} ({data.due_date || '—'})
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 5B. Scheduled Installment Plan */}
          {Array.isArray(data.fee_schedule) && data.fee_schedule.length > 0 && (
            <section className="mb-3.5">
              <div className="flex items-center gap-2 bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1 mb-1.5">
                <h2 className="font-bold uppercase text-[10px] tracking-wider text-slate-900">
                  5B. Scheduled Installment Plan
                </h2>
              </div>
              <table className="w-full border-collapse border border-slate-300 text-[10px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-700">
                    <th className="border border-slate-300 px-2 py-1 text-center w-8">#</th>
                    <th className="border border-slate-300 px-2 py-1 text-left">Installment</th>
                    <th className="border border-slate-300 px-2 py-1 text-center w-28">Due Date</th>
                    <th className="border border-slate-300 px-2 py-1 text-right w-28">Amount (INR)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.fee_schedule.map((inst, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1 font-medium">{inst.label || `Installment ${idx + 1}`}</td>
                      <td className="border border-slate-300 px-2 py-1 text-center font-mono">{inst.due_date || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1 text-right font-mono font-semibold">
                        ₹{formatMoney(inst.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* 6. Emergency Contact & Document Checklist */}
          <section>
            <div className="flex items-center gap-2 bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1 mb-1.5">
              <h2 className="font-bold uppercase text-[10px] tracking-wider text-slate-900">
                6. Emergency Contact &amp; Document Checklist
              </h2>
            </div>
            <p className="text-[10px] mb-1.5 px-1">
              <strong>Emergency Contact:</strong> {data.emergency_name || '—'} ({data.emergency_relationship || '—'}) •{' '}
              <strong>Phone:</strong> <span className="font-mono">{data.emergency_contact || '—'}</span>
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-[9.5px]">
              {(data.documents || []).map((doc, idx) => (
                <div key={idx} className="border border-slate-300 rounded px-2.5 py-1 flex items-center justify-between bg-slate-50/50">
                  <span className="font-medium">{doc.document_type}</span>
                  <span className={`font-semibold ${doc.file_name ? 'text-emerald-700' : 'text-slate-500'}`}>
                    {doc.file_name ? `Uploaded (${doc.verification_status || 'Pending'})` : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Page 1 Footer */}
        <div className="border-t border-slate-300 pt-2 mt-4 flex items-center justify-between text-[9px] text-slate-500">
          <span>Bixcel Institute of Technologies Pvt. Ltd. • Official Enrollment Record</span>
          <span className="font-mono font-bold text-slate-700">Page 1 of 2</span>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* A4 PAGE 2 — TERMS & CONDITIONS & STUDENT DECLARATION                  */}
      {/* ===================================================================== */}
      <div
        ref={page2Ref}
        className="bg-white text-slate-900 border border-slate-200 border-t-4 border-t-[#0037B0] shadow-md mx-auto w-full max-w-[210mm] min-h-[297mm] px-7 py-6 print:border-0 print:border-t-4 print:border-t-[#0037B0] print:shadow-none print:max-w-none print:min-h-0 print:break-before-page text-[10.5px] leading-relaxed flex flex-col justify-between"
        style={{ pageBreakBefore: 'always' }}
      >
        <div>
          {/* Page 2 Header with Full Logo */}
          <div className="flex items-center justify-between border-b border-slate-300 pb-3 mb-4 gap-4">
            <img
              src="/bixcel-logo.png"
              alt="Bixcel Institute"
              className="h-10 w-auto max-w-[190px] object-contain object-left"
            />
            <div className="text-right">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                Terms, Conditions &amp; Student Declaration
              </div>
              <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                Admission No: <strong>{data.admission_no || '—'}</strong> • Student:{' '}
                <strong>{data.full_name || '—'}</strong>
              </div>
            </div>
          </div>

          {/* 7. Terms & Conditions (23 Clauses) */}
          <section className="mb-4">
            <div className="flex items-center gap-2 bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1.5 mb-3">
              <h2 className="font-bold uppercase text-[10.5px] tracking-wider text-slate-900">
                7. Terms &amp; Conditions (23 Clauses)
              </h2>
            </div>
            <div className="text-[10.5px] leading-relaxed text-slate-800 space-y-1.5 px-1">
              {TERMS_AND_CONDITIONS_23.map((term, i) => (
                <p key={i}>{term}</p>
              ))}
            </div>
          </section>
        </div>

        {/* Student Declaration & Signatures */}
        <section className="border-t border-slate-300 pt-3.5 mt-4">
          <h3 className="font-bold uppercase text-[10px] tracking-wider mb-2 text-[#0037B0]">
            Student Declaration &amp; Authorization
          </h3>
          <div className="text-[10.5px] font-semibold text-slate-800 border border-slate-300 border-l-4 border-l-[#0037B0] bg-slate-50 p-3 rounded mb-5">
            &ldquo;I have read and understood all the above Terms &amp; Conditions. I agree to follow them during my course period at Bixcel Institute of Technologies Pvt. Ltd.&rdquo;
            {data.terms_accepted_at && (
              <span className="block text-[9.5px] font-mono text-slate-600 mt-1">
                Accepted Timestamp: {data.terms_accepted_at}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-6 items-end pt-2 mb-4">
            <div className="text-center">
              <div className="h-14 flex items-center justify-center border-b border-slate-400 mb-1.5">
                {data.student_signature && (
                  <img src={data.student_signature} alt="Student Signature" className="max-h-12 object-contain" />
                )}
              </div>
              <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wide">
                Student Signature
              </span>
            </div>
            <div className="text-center">
              <div className="h-14 flex items-end justify-center border-b border-slate-400 mb-1.5 pb-1.5 font-mono text-[10.5px]">
                {data.declaration_date || '—'}
              </div>
              <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wide">
                Declaration Date
              </span>
            </div>
            <div className="text-center">
              <div className="h-14 flex items-center justify-center border-b border-slate-400 mb-1.5">
                {data.counsellor_signature && (
                  <img src={data.counsellor_signature} alt="Counsellor Signature" className="max-h-12 object-contain" />
                )}
              </div>
              <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wide">
                Counsellor&apos;s Signature
              </span>
            </div>
          </div>

          <div className="border-t border-slate-300 pt-2 flex items-center justify-between text-[9px] text-slate-500">
            <span>Bixcel Institute of Technologies Pvt. Ltd. • Terms &amp; Declaration</span>
            <span className="font-mono font-bold text-slate-700">Page 2 of 2</span>
          </div>
        </section>
      </div>
    </div>
  )
}
