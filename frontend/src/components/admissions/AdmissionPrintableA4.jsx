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

  const renderPageToPdf = async (pdf, element, isFirstPage) => {
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#FFFFFF',
      logging: false,
      windowWidth: 794,
      onclone: (clonedDoc) => {
        const el = clonedDoc.body.querySelector(`[data-pdf-page="${isFirstPage ? '1' : '2'}"]`)
        if (el) {
          el.style.width = '794px'
          el.style.maxWidth = '794px'
          el.style.minHeight = '1123px'
          el.style.boxShadow = 'none'
          el.style.margin = '0'
        }
      },
    })

    const pdfWidth = pdf.internal.pageSize.getWidth()
    const pdfHeight = pdf.internal.pageSize.getHeight()
    const ratio = Math.min(pdfWidth / canvas.width, pdfHeight / canvas.height)
    const imgW = canvas.width * ratio
    const imgH = canvas.height * ratio
    const offsetX = (pdfWidth - imgW) / 2

    if (!isFirstPage) {
      pdf.addPage('a4', 'portrait')
    }
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', offsetX, 0, imgW, imgH)
  }

  const handleDownloadPdf = async () => {
    if (!page1Ref.current || !page2Ref.current) return
    setDownloadingPdf(true)
    try {
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      await renderPageToPdf(pdf, page1Ref.current, true)
      await renderPageToPdf(pdf, page2Ref.current, false)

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
    <div className="flex flex-col gap-5 w-full pb-8 overflow-x-auto">
      {/* Top Action Bar (Hidden in Print) */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant p-3 rounded-lg shadow-xs max-w-[794px] w-full mx-auto">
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
              2-Page A4 Template • Exact Preview-to-PDF Output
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
      {/* A4 PAGE 1 — ENROLLMENT RECORD (Fixed 794x1123 A4 geometry)            */}
      {/* ===================================================================== */}
      <div
        ref={page1Ref}
        data-pdf-page="1"
        className="bg-white text-slate-900 border border-slate-200 border-t-4 border-t-[#0037B0] shadow-md mx-auto w-[794px] min-h-[1123px] px-8 py-6 print:border-0 print:border-t-4 print:border-t-[#0037B0] print:shadow-none print:w-full print:min-h-0 text-[10.5px] leading-normal flex flex-col justify-between shrink-0"
      >
        <div>
          {/* Institutional Header */}
          <table className="w-full border-collapse border-b-2 border-slate-900 mb-3.5">
            <tbody>
              <tr>
                <td className="pb-3 align-top">
                  <img
                    src="/bixcel-logo.png"
                    alt="Bixcel Institute"
                    style={{ height: '42px', width: 'auto', display: 'block', marginBottom: '6px' }}
                  />
                  <div className="text-[14px] font-extrabold uppercase tracking-wide text-slate-900 leading-tight">
                    Bixcel Institute of Technologies Pvt. Ltd.
                  </div>
                  <div className="text-[10px] font-bold text-[#0037B0] uppercase tracking-widest mt-0.5">
                    Official Student Admission &amp; Enrollment Record
                  </div>
                </td>
                <td className="pb-3 align-top text-right" style={{ width: '105px' }}>
                  <div
                    className="border border-slate-300 rounded overflow-hidden bg-slate-50 ml-auto"
                    style={{ width: '88px', height: '106px' }}
                  >
                    {data.photo ? (
                      <img src={data.photo} alt={data.full_name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[9.5px] text-slate-400 text-center px-2">
                        Passport Photo
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* Metadata Strip Table (renders identically in html2canvas & browser) */}
          <table className="w-full border-collapse border border-slate-300 mb-3.5 text-[10px] font-mono">
            <tbody>
              <tr className="bg-slate-50">
                <td className="border border-slate-300 px-2.5 py-1.5">
                  <span className="text-slate-500">Admission No:</span>{' '}
                  <strong className="text-slate-900">{data.admission_no || '—'}</strong>
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5">
                  <span className="text-slate-500">Date:</span>{' '}
                  <strong className="text-slate-900">{data.admission_date || '—'}</strong>
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5">
                  <span className="text-slate-500">Student ID:</span>{' '}
                  <strong className="text-[#0037B0]">{data.student_code || '—'}</strong>
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5">
                  <span className="text-slate-500">Status:</span>{' '}
                  <strong className="text-emerald-700">{data.status || 'Submitted'}</strong>
                </td>
              </tr>
            </tbody>
          </table>

          {/* 1. Personal Information */}
          <div className="mb-3">
            <div className="bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1.5 mb-1.5 font-bold uppercase text-[10px] tracking-wider text-slate-900">
              1. Personal Information
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[10px]">
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 w-[20%] font-semibold bg-slate-50 text-slate-700">Full Name</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[30%] font-bold text-slate-900">{data.full_name || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[20%] font-semibold bg-slate-50 text-slate-700">DOB / Gender</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[30%]">{data.dob || '—'} • {data.gender || '—'}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Guardian Name</td>
                  <td className="border border-slate-300 px-2 py-1.5">{data.guardian_name || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Contact / Alt.</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-mono">
                    {data.contact_number || '—'}
                    {data.alternate_number ? ` / ${data.alternate_number}` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Email ID</td>
                  <td className="border border-slate-300 px-2 py-1.5">{data.email || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Aadhaar / Blood</td>
                  <td className="border border-slate-300 px-2 py-1.5 font-mono">
                    {data.aadhaar_number || '—'} • {data.blood_group || '—'}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Address</td>
                  <td className="border border-slate-300 px-2 py-1.5" colSpan={3}>
                    {data.permanent_address || '—'}
                    {data.state ? `, ${data.state}` : ''}
                    {data.pincode ? ` - ${data.pincode}` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 font-semibold bg-slate-50 text-slate-700">Status</td>
                  <td className="border border-slate-300 px-2 py-1.5" colSpan={3}>
                    {Array.isArray(data.professional_status) && data.professional_status.length > 0
                      ? data.professional_status.join(', ')
                      : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* 2. Educational Qualifications */}
          <div className="mb-3">
            <div className="bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1.5 mb-1.5 font-bold uppercase text-[10px] tracking-wider text-slate-900">
              2. Educational Qualification
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[10px]">
              <thead>
                <tr className="bg-slate-50 text-slate-700">
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Qualification</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Institution Name</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center w-20">Year</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right w-20">Percentage</th>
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
                      <td className="border border-slate-300 px-2 py-1.5 font-medium">
                        {edu.qualification === 'Other' && edu.custom_qualification
                          ? `Other (${edu.custom_qualification})`
                          : edu.qualification}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">{edu.institution_name || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-mono">{edu.year_of_passing || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right font-mono">
                        {edu.percentage ? `${edu.percentage}%` : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* 3. Course Selection, Background & References */}
          <div className="mb-3">
            <div className="bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1.5 mb-1.5 font-bold uppercase text-[10px] tracking-wider text-slate-900">
              3. Course Selection, Background &amp; Reference Details
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[10px]">
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 w-[20%] font-semibold bg-slate-50 text-slate-700">Course Name</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[30%] font-bold">{data.course_name || '—'}</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[20%] font-semibold bg-slate-50 text-slate-700">Mode / Time</td>
                  <td className="border border-slate-300 px-2 py-1.5 w-[30%]">{data.learning_mode || '—'} • {data.preferred_batch_time || '—'}</td>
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
          </div>

          {/* 4 & 5. Schedule & Fee Summary */}
          <table className="w-full border-collapse mb-3">
            <tbody>
              <tr>
                <td className="w-1/2 pr-2 align-top">
                  <div className="bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1.5 mb-1.5 font-bold uppercase text-[10px] tracking-wider text-slate-900">
                    4. Course Schedule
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
                </td>
                <td className="w-1/2 pl-2 align-top">
                  <div className="bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1.5 mb-1.5 font-bold uppercase text-[10px] tracking-wider text-slate-900">
                    5. Fee &amp; Payment Summary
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
                      <tr className="bg-blue-50/60">
                        <td className="border border-slate-300 px-2 py-1.5 font-bold text-[#0037B0]">Balance Due / Date</td>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold text-[#0037B0]">
                          ₹{formatMoney(data.due_amount)} ({data.due_date || '—'})
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </td>
              </tr>
            </tbody>
          </table>

          {/* 5B. Scheduled Installment Plan */}
          {Array.isArray(data.fee_schedule) && data.fee_schedule.length > 0 && (
            <div className="mb-3">
              <div className="bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1.5 mb-1.5 font-bold uppercase text-[10px] tracking-wider text-slate-900">
                5B. Scheduled Installment Plan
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
            </div>
          )}

          {/* 6. Emergency Contact & Document Checklist */}
          <div>
            <div className="bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1.5 mb-1.5 font-bold uppercase text-[10px] tracking-wider text-slate-900">
              6. Emergency Contact &amp; Document Checklist
            </div>
            <table className="w-full border-collapse border border-slate-300 text-[10px]">
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2 py-1.5 bg-slate-50 font-semibold w-[22%]">Emergency Contact</td>
                  <td className="border border-slate-300 px-2 py-1.5" colSpan={3}>
                    {data.emergency_name || '—'} ({data.emergency_relationship || '—'}) •{' '}
                    <span className="font-mono font-semibold">{data.emergency_contact || '—'}</span>
                  </td>
                </tr>
                {(data.documents || []).map((doc, idx) => (
                  <tr key={idx}>
                    <td className="border border-slate-300 px-2 py-1 text-slate-700" colSpan={2}>
                      {doc.document_type}
                    </td>
                    <td
                      className={`border border-slate-300 px-2 py-1 font-semibold text-right ${
                        doc.file_name ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                      colSpan={2}
                    >
                      {doc.file_name ? `Uploaded (${doc.verification_status || 'Pending'})` : 'Pending'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
        data-pdf-page="2"
        className="bg-white text-slate-900 border border-slate-200 border-t-4 border-t-[#0037B0] shadow-md mx-auto w-[794px] min-h-[1123px] px-8 py-6 print:border-0 print:border-t-4 print:border-t-[#0037B0] print:shadow-none print:w-full print:min-h-0 print:break-before-page text-[10.5px] leading-relaxed flex flex-col justify-between shrink-0"
        style={{ pageBreakBefore: 'always' }}
      >
        <div>
          {/* Page 2 Header with Full Logo */}
          <table className="w-full border-collapse border-b-2 border-slate-900 mb-4">
            <tbody>
              <tr>
                <td className="pb-3 align-middle">
                  <img
                    src="/bixcel-logo.png"
                    alt="Bixcel Institute"
                    style={{ height: '38px', width: 'auto', display: 'block' }}
                  />
                </td>
                <td className="pb-3 align-middle text-right">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                    Terms, Conditions &amp; Student Declaration
                  </div>
                  <div className="text-[10px] font-mono text-slate-600 mt-0.5">
                    Admission No: <strong>{data.admission_no || '—'}</strong> • Student:{' '}
                    <strong>{data.full_name || '—'}</strong>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* 7. Terms & Conditions (23 Clauses) */}
          <div className="mb-4">
            <div className="bg-slate-100 border-l-4 border-l-[#0037B0] px-2.5 py-1.5 mb-3 font-bold uppercase text-[10.5px] tracking-wider text-slate-900">
              7. Terms &amp; Conditions (23 Clauses)
            </div>
            <div className="text-[10.5px] leading-relaxed text-slate-800 space-y-1.5 px-1">
              {TERMS_AND_CONDITIONS_23.map((term, i) => (
                <p key={i}>{term}</p>
              ))}
            </div>
          </div>
        </div>

        {/* Student Declaration & Signatures */}
        <div className="border-t border-slate-300 pt-3.5 mt-4">
          <div className="font-bold uppercase text-[10px] tracking-wider mb-2 text-[#0037B0]">
            Student Declaration &amp; Authorization
          </div>
          <div className="text-[10.5px] font-semibold text-slate-800 border border-slate-300 border-l-4 border-l-[#0037B0] bg-slate-50 p-3 rounded mb-5">
            &ldquo;I have read and understood all the above Terms &amp; Conditions. I agree to follow them during my course period at Bixcel Institute of Technologies Pvt. Ltd.&rdquo;
            {data.terms_accepted_at && (
              <div className="text-[9.5px] font-mono text-slate-600 mt-1">
                Accepted Timestamp: {data.terms_accepted_at}
              </div>
            )}
          </div>

          <table className="w-full border-collapse mb-4">
            <tbody>
              <tr>
                <td className="w-1/3 px-3 text-center align-bottom">
                  <div className="h-14 border-b border-slate-400 mb-1.5 flex items-center justify-center">
                    {data.student_signature && (
                      <img src={data.student_signature} alt="Student Signature" style={{ maxHeight: '48px', width: 'auto' }} />
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wide">
                    Student Signature
                  </span>
                </td>
                <td className="w-1/3 px-3 text-center align-bottom">
                  <div className="h-14 border-b border-slate-400 mb-1.5 flex items-end justify-center pb-1.5 font-mono text-[10.5px]">
                    {data.declaration_date || '—'}
                  </div>
                  <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wide">
                    Declaration Date
                  </span>
                </td>
                <td className="w-1/3 px-3 text-center align-bottom">
                  <div className="h-14 border-b border-slate-400 mb-1.5 flex items-center justify-center">
                    {data.counsellor_signature && (
                      <img src={data.counsellor_signature} alt="Counsellor Signature" style={{ maxHeight: '48px', width: 'auto' }} />
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wide">
                    Counsellor&apos;s Signature
                  </span>
                </td>
              </tr>
            </tbody>
          </table>

          <div className="border-t border-slate-300 pt-2 flex items-center justify-between text-[9px] text-slate-500">
            <span>Bixcel Institute of Technologies Pvt. Ltd. • Terms &amp; Declaration</span>
            <span className="font-mono font-bold text-slate-700">Page 2 of 2</span>
          </div>
        </div>
      </div>
    </div>
  )
}
