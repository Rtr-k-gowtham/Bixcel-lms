import React, { useState } from 'react'
import { apiService } from '../../services/api'
import {
  validatePhoneNumber,
  validateEmailAddress,
  validateDateOfBirth,
} from './admissionValidation'

export function QuickAddStudentModal({ onClose, onCreated }) {
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    guardian_name: '',
    gender: 'Male',
    dob: '',
    address: '',
  })
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState('')

  const validate = () => {
    const errs = {}
    if (!form.full_name.trim() || form.full_name.trim().length < 2) {
      errs.full_name = 'Full Name is required (at least 2 characters).'
    }
    const phoneErr = validatePhoneNumber(form.phone, { required: true, label: 'Mobile Number' })
    if (phoneErr) errs.phone = phoneErr

    const emailErr = validateEmailAddress(form.email, { required: false, label: 'Email ID' })
    if (emailErr) errs.email = emailErr

    if (form.dob) {
      const dobErr = validateDateOfBirth(form.dob)
      if (dobErr) errs.dob = dobErr
    }

    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setApiError('')
    if (!validate()) return

    setSubmitting(true)
    try {
      // Check duplicate phone/email first
      const dup = await apiService.checkAdmissionDuplicate({
        phone: form.phone.trim(),
        email: form.email.trim(),
      })
      if (dup?.duplicate && Array.isArray(dup.matches) && dup.matches.length > 0) {
        const m = dup.matches[0]
        setApiError(`Student already exists: ${m.full_name} (${m.phone}${m.student_id ? ` • ${m.student_id}` : ''}). Select them from the dropdown instead.`)
        setSubmitting(false)
        return
      }

      const res = await apiService.createStudent({
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        guardian_name: form.guardian_name.trim() || 'Self / Guardian',
        gender: form.gender,
        dob: form.dob || '2004-01-01',
        address: form.address.trim(),
        track: '',
        batch: '',
      })

      if (res?.data) {
        onCreated(res.data)
      }
    } catch (err) {
      setApiError(err?.response?.data?.message || err.message || 'Failed to quick-add student.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-sidebar/60 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="bg-light-surface-container-lowest dark:bg-dark-surface-bright border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-modal w-full max-w-lg p-5 flex flex-col gap-3 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-light-outline-variant pb-2">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-light-primary text-[18px]">person_add</span>
            <h3 className="font-title text-sm font-bold">Quick Add Student</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-light-surface-container-low cursor-pointer">
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>

        {apiError && (
          <div className="p-2.5 rounded bg-red-50 border border-red-300 text-red-800 text-xs font-semibold">
            {apiError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.full_name}
                onChange={(e) => {
                  setForm({ ...form, full_name: e.target.value })
                  if (errors.full_name) setErrors({ ...errors, full_name: '' })
                }}
                placeholder="Student full name"
                className="w-full px-3 py-1.5 rounded border border-light-outline-variant bg-white"
              />
              {errors.full_name && <span className="text-[11px] text-red-600">{errors.full_name}</span>}
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Mobile Number <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => {
                  setForm({ ...form, phone: e.target.value })
                  if (errors.phone) setErrors({ ...errors, phone: '' })
                }}
                placeholder="10-digit mobile"
                className="w-full px-3 py-1.5 rounded border border-light-outline-variant bg-white"
              />
              {errors.phone && <span className="text-[11px] text-red-600">{errors.phone}</span>}
            </div>

            <div>
              <label className="block font-semibold mb-1">Email ID</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => {
                  setForm({ ...form, email: e.target.value })
                  if (errors.email) setErrors({ ...errors, email: '' })
                }}
                placeholder="student@email.com"
                className="w-full px-3 py-1.5 rounded border border-light-outline-variant bg-white"
              />
              {errors.email && <span className="text-[11px] text-red-600">{errors.email}</span>}
            </div>

            <div>
              <label className="block font-semibold mb-1">Guardian Name</label>
              <input
                type="text"
                value={form.guardian_name}
                onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
                placeholder="Father / Mother / Guardian"
                className="w-full px-3 py-1.5 rounded border border-light-outline-variant bg-white"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full px-3 py-1.5 rounded border border-light-outline-variant bg-white"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Date of Birth</label>
              <input
                type="date"
                value={form.dob}
                onChange={(e) => {
                  setForm({ ...form, dob: e.target.value })
                  if (errors.dob) setErrors({ ...errors, dob: '' })
                }}
                className="w-full px-3 py-1.5 rounded border border-light-outline-variant bg-white"
              />
              {errors.dob && <span className="text-[11px] text-red-600">{errors.dob}</span>}
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Address</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Permanent address..."
              className="w-full px-3 py-1.5 rounded border border-light-outline-variant bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded border border-light-outline-variant font-semibold hover:bg-light-surface-container-low cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-light-primary text-light-on-primary font-semibold hover:bg-light-primary-container disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">check</span>
              <span>{submitting ? 'Saving...' : 'Create & Select Student'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
