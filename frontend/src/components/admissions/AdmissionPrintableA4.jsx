import React from 'react'
import { TERMS_AND_CONDITIONS_23 } from './admissionConstants'

export function AdmissionPrintableA4({ data, onBack }) {
  if (!data) return null

  const formatMoney = (val) => {
    const n = Number(val)
    return Number.isFinite(n) ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'
  }

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Top Action Bar (Hidden in Print) */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant p-3 rounded-md shadow-xs">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-light-outline-variant text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">arrow_back</span>
              <span>Back to Admissions</span>
            </button>
          )}
          <span className="text-xs font-bold text-light-on-surface dark:text-dark-on-surface">
            Printable A4 Admission Form • {data.admission_no}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-xs font-semibold hover:bg-light-surface-container-low cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">download</span>
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-primary text-light-on-primary text-xs font-semibold hover:bg-light-primary-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">print</span>
            <span>Print A4 Form</span>
          </button>
        </div>
      </div>

      {/* A4 Sheet */}
      <div className="bg-white text-slate-900 border border-slate-300 shadow-sm mx-auto w-full max-w-[210mm] p-6 sm:p-8 print:border-0 print:shadow-none print:p-0 print:max-w-none text-[11px] leading-relaxed">
        {/* Header */}
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3 mb-4 gap-4">
          <div className="flex items-center gap-3">
            <img src="/bixcel-mark.png" alt="Bixcel" className="h-12 w-12 object-contain" />
            <div>
              <h1 className="text-base font-extrabold uppercase tracking-wide text-slate-900">
                Bixcel Institute of Technologies Pvt. Ltd.
              </h1>
              <p className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                Student Admission &amp; Enrollment Form
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1 text-[10px] font-mono text-slate-700">
                <span>Admission No: <strong>{data.admission_no}</strong></span>
                <span>Admission Date: <strong>{data.admission_date || '—'}</strong></span>
                {data.student_code && <span>Student ID: <strong>{data.student_code}</strong></span>}
                <span>Status: <strong>{data.status || 'Submitted'}</strong></span>
              </div>
            </div>
          </div>

          <div className="w-24 h-28 border border-slate-400 rounded flex items-center justify-center overflow-hidden shrink-0 bg-slate-50">
            {data.photo ? (
              <img src={data.photo} alt={data.full_name} className="w-full h-full object-cover" />
            ) : (
              <span className="text-[10px] text-slate-400 text-center px-1">Passport Photo</span>
            )}
          </div>
        </div>

        {/* 1. Personal Information */}
        <section className="mb-3">
          <h2 className="bg-slate-100 border border-slate-300 px-2.5 py-1 font-bold uppercase text-[10px] tracking-wider mb-1.5">
            1. Personal Information
          </h2>
          <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
            <tbody>
              <tr>
                <td className="border border-slate-300 p-1.5 w-1/4 font-semibold bg-slate-50">Full Name</td>
                <td className="border border-slate-300 p-1.5 w-1/4">{data.full_name || '—'}</td>
                <td className="border border-slate-300 p-1.5 w-1/4 font-semibold bg-slate-50">Date of Birth / Gender</td>
                <td className="border border-slate-300 p-1.5 w-1/4">{data.dob || '—'} • {data.gender || '—'}</td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Father / Spouse / Guardian</td>
                <td className="border border-slate-300 p-1.5">{data.guardian_name || '—'}</td>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Blood Group</td>
                <td className="border border-slate-300 p-1.5">{data.blood_group || '—'}</td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Contact Number</td>
                <td className="border border-slate-300 p-1.5">{data.contact_number || '—'}</td>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Alternate Number</td>
                <td className="border border-slate-300 p-1.5">{data.alternate_number || '—'}</td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Email ID</td>
                <td className="border border-slate-300 p-1.5">{data.email || '—'}</td>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Aadhaar Number</td>
                <td className="border border-slate-300 p-1.5">{data.aadhaar_number || '—'}</td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Permanent Address</td>
                <td className="border border-slate-300 p-1.5" colSpan={3}>
                  {data.permanent_address || '—'}{data.state ? `, ${data.state}` : ''}{data.pincode ? ` - ${data.pincode}` : ''}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* 2. Professional & Educational Details */}
        <section className="mb-3">
          <h2 className="bg-slate-100 border border-slate-300 px-2.5 py-1 font-bold uppercase text-[10px] tracking-wider mb-1.5">
            2. Professional Status &amp; Educational Qualification
          </h2>
          <p className="mb-1.5 text-[10.5px]">
            <strong>Professional Status:</strong>{' '}
            {Array.isArray(data.professional_status) && data.professional_status.length > 0
              ? data.professional_status.join(', ')
              : '—'}
          </p>
          <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
            <thead>
              <tr className="bg-slate-50">
                <th className="border border-slate-300 p-1.5 text-left">Qualification</th>
                <th className="border border-slate-300 p-1.5 text-left">Institution Name</th>
                <th className="border border-slate-300 p-1.5 text-center">Year of Passing</th>
                <th className="border border-slate-300 p-1.5 text-right">Percentage (%)</th>
              </tr>
            </thead>
            <tbody>
              {(data.educations || []).filter((e) => e.institution_name || e.year_of_passing || e.percentage).length === 0 ? (
                <tr>
                  <td colSpan={4} className="border border-slate-300 p-1.5 text-center text-slate-500">
                    No educational details entered
                  </td>
                </tr>
              ) : (
                (data.educations || [])
                  .filter((e) => e.institution_name || e.year_of_passing || e.percentage)
                  .map((edu, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-300 p-1.5">
                        {edu.qualification === 'Other' && edu.custom_qualification
                          ? `Other (${edu.custom_qualification})`
                          : edu.qualification}
                      </td>
                      <td className="border border-slate-300 p-1.5">{edu.institution_name || '—'}</td>
                      <td className="border border-slate-300 p-1.5 text-center">{edu.year_of_passing || '—'}</td>
                      <td className="border border-slate-300 p-1.5 text-right">{edu.percentage ? `${edu.percentage}%` : '—'}</td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </section>

        {/* 3 & 4. Course, Background & References */}
        <section className="mb-3">
          <h2 className="bg-slate-100 border border-slate-300 px-2.5 py-1 font-bold uppercase text-[10px] tracking-wider mb-1.5">
            3. Course Selection, Background &amp; Reference Details
          </h2>
          <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
            <tbody>
              <tr>
                <td className="border border-slate-300 p-1.5 w-1/4 font-semibold bg-slate-50">Course Name</td>
                <td className="border border-slate-300 p-1.5 w-1/4">{data.course_name || '—'}</td>
                <td className="border border-slate-300 p-1.5 w-1/4 font-semibold bg-slate-50">Mode / Preferred Time</td>
                <td className="border border-slate-300 p-1.5 w-1/4">{data.learning_mode || '—'} • {data.preferred_batch_time || '—'}</td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Prior Knowledge</td>
                <td className="border border-slate-300 p-1.5">{data.prior_knowledge || '—'}</td>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Course Purpose</td>
                <td className="border border-slate-300 p-1.5">{data.course_purpose || '—'}</td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Hear About Us</td>
                <td className="border border-slate-300 p-1.5">
                  {data.hear_about_us || '—'}
                  {data.other_reference_desc ? ` (${data.other_reference_desc})` : ''}
                </td>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Referred By</td>
                <td className="border border-slate-300 p-1.5">{data.referred_by || '—'}</td>
              </tr>
              <tr>
                <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Walk-in / Admission / Demo By</td>
                <td className="border border-slate-300 p-1.5" colSpan={3}>
                  Walk-in: <strong>{data.walkin_done_by || '—'}</strong> | Admission: <strong>{data.admission_taken_by || '—'}</strong> | Demo: <strong>{data.demo_class_done_by || '—'}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* 5 & 6. Schedule & Fee Details */}
        <section className="mb-3 grid grid-cols-2 gap-3">
          <div>
            <h2 className="bg-slate-100 border border-slate-300 px-2.5 py-1 font-bold uppercase text-[10px] tracking-wider mb-1.5">
              4. Course Schedule
            </h2>
            <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
              <tbody>
                <tr>
                  <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Batch</td>
                  <td className="border border-slate-300 p-1.5 font-mono">{data.batch_code || '—'}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Start – End Date</td>
                  <td className="border border-slate-300 p-1.5">{data.course_start_date || '—'} to {data.course_end_date || '—'}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Course / Daily Duration</td>
                  <td className="border border-slate-300 p-1.5">{data.course_duration || '—'} ({data.daily_duration || '—'})</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Batch Timing</td>
                  <td className="border border-slate-300 p-1.5">{data.batch_timing || '—'}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="bg-slate-100 border border-slate-300 px-2.5 py-1 font-bold uppercase text-[10px] tracking-wider mb-1.5">
              5. Fee &amp; Payment Summary
            </h2>
            <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
              <tbody>
                <tr>
                  <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Course Fee</td>
                  <td className="border border-slate-300 p-1.5 text-right font-mono">₹{formatMoney(data.course_fee)}</td>
                </tr>
                <tr>
                  <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Discount</td>
                  <td className="border border-slate-300 p-1.5 text-right font-mono">
                    {data.discount_type === 'percent' ? `${data.discount_value || 0}%` : `₹${formatMoney(data.discount_value)}`}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Final Fee / Paid</td>
                  <td className="border border-slate-300 p-1.5 text-right font-mono">
                    <strong>₹{formatMoney(data.final_course_fee)}</strong> / ₹{formatMoney(data.paid_amount)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 p-1.5 font-semibold bg-slate-50">Due Amount / Due Date</td>
                  <td className="border border-slate-300 p-1.5 text-right font-mono">
                    <strong>₹{formatMoney(data.due_amount)}</strong> ({data.due_date || '—'})
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Fee Installment Schedule if configured */}
        {Array.isArray(data.fee_schedule) && data.fee_schedule.length > 0 && (
          <section className="mb-3">
            <h2 className="bg-slate-100 border border-slate-300 px-2.5 py-1 font-bold uppercase text-[10px] tracking-wider mb-1.5">
              5B. Scheduled Installment Plan
            </h2>
            <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
              <thead>
                <tr className="bg-slate-50">
                  <th className="border border-slate-300 p-1.5 text-center w-8">#</th>
                  <th className="border border-slate-300 p-1.5 text-left">Installment</th>
                  <th className="border border-slate-300 p-1.5 text-center">Due Date</th>
                  <th className="border border-slate-300 p-1.5 text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                {data.fee_schedule.map((inst, idx) => (
                  <tr key={idx}>
                    <td className="border border-slate-300 p-1.5 text-center font-mono">{idx + 1}</td>
                    <td className="border border-slate-300 p-1.5">{inst.label || `Installment ${idx + 1}`}</td>
                    <td className="border border-slate-300 p-1.5 text-center font-mono">{inst.due_date || '—'}</td>
                    <td className="border border-slate-300 p-1.5 text-right font-mono font-semibold">
                      ₹{formatMoney(inst.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* 7. Emergency Contact & Documents */}
        <section className="mb-3">
          <h2 className="bg-slate-100 border border-slate-300 px-2.5 py-1 font-bold uppercase text-[10px] tracking-wider mb-1.5">
            6. Emergency Contact &amp; Document Checklist
          </h2>
          <p className="text-[10.5px] mb-1.5">
            <strong>Emergency Contact:</strong> {data.emergency_name || '—'} ({data.emergency_relationship || '—'}) • <strong>Phone:</strong> {data.emergency_contact || '—'}
          </p>
          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            {(data.documents || []).map((doc, idx) => (
              <div key={idx} className="border border-slate-300 px-2 py-1 flex items-center justify-between">
                <span>{doc.document_type}</span>
                <span className="font-semibold">
                  {doc.file_name ? `Uploaded (${doc.verification_status || 'Pending'})` : 'Not Uploaded'}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Terms & Declaration */}
        <section className="border-t border-slate-300 pt-2.5 mt-3">
          <h2 className="font-bold uppercase text-[10px] tracking-wider mb-1">
            7. Terms &amp; Conditions &amp; Student Declaration
          </h2>
          <div className="text-[8.5px] text-slate-600 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 mb-2.5">
            {TERMS_AND_CONDITIONS_23.map((term, i) => (
              <p key={i}>{term}</p>
            ))}
          </div>
          <p className="text-[10.5px] font-semibold text-slate-800 border border-slate-300 bg-slate-50 p-2 mb-3">
            &ldquo;I have read and understood all the above Terms &amp; Conditions. I agree to follow them during my course period at Bixcel Institute of Technologies Pvt. Ltd.&rdquo;
            {data.terms_accepted_at && (
              <span className="block text-[9.5px] font-mono text-slate-600 mt-0.5">
                Accepted Timestamp: {data.terms_accepted_at}
              </span>
            )}
          </p>

          <div className="grid grid-cols-3 gap-4 items-end pt-2">
            <div className="text-center">
              <div className="h-12 flex items-center justify-center border-b border-slate-400 mb-1">
                {data.student_signature && (
                  <img src={data.student_signature} alt="Student Signature" className="max-h-11 object-contain" />
                )}
              </div>
              <span className="text-[10px] font-semibold">Student Signature</span>
            </div>
            <div className="text-center">
              <div className="h-12 flex items-end justify-center border-b border-slate-400 mb-1 pb-1 font-mono text-[10px]">
                {data.declaration_date || '—'}
              </div>
              <span className="text-[10px] font-semibold">Declaration Date</span>
            </div>
            <div className="text-center">
              <div className="h-12 flex items-center justify-center border-b border-slate-400 mb-1">
                {data.counsellor_signature && (
                  <img src={data.counsellor_signature} alt="Counsellor Signature" className="max-h-11 object-contain" />
                )}
              </div>
              <span className="text-[10px] font-semibold">Counsellor&apos;s Signature</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
