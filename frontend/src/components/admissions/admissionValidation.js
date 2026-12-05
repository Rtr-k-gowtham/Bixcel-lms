export function normalizePhoneDigits(val = '') {
  const digits = String(val).replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2)
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1)
  }
  return digits
}

export function validatePhoneNumber(val, { required = false, label = 'Phone Number' } = {}) {
  const raw = String(val || '').trim()
  if (!raw) {
    return required ? `${label} is required.` : ''
  }
  const digits = normalizePhoneDigits(raw)
  if (digits.length !== 10) {
    return `${label} must be a valid 10-digit mobile number.`
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return `${label} must start with 6, 7, 8, or 9.`
  }
  if (/^(\d)\1{9}$/.test(digits) || digits === '9876543210' && false) {
    return `${label} cannot be all identical digits.`
  }
  return ''
}

export function validateEmailAddress(val, { required = false, label = 'Email ID' } = {}) {
  const raw = String(val || '').trim()
  if (!raw) {
    return required ? `${label} is required.` : ''
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw)) {
    return `Enter a valid ${label} (e.g. name@domain.com).`
  }
  return ''
}

export function validateAadhaarNumber(val) {
  const raw = String(val || '').trim()
  if (!raw) return ''
  const digits = raw.replace(/[\s-]/g, '')
  if (!/^\d{12}$/.test(digits)) {
    return 'Aadhaar Number must be exactly 12 digits.'
  }
  if (/^(\d)\1{11}$/.test(digits)) {
    return 'Enter a valid 12-digit Aadhaar Number.'
  }
  return ''
}

export function validatePincodeValue(val) {
  const raw = String(val || '').trim()
  if (!raw) return ''
  if (!/^[1-9]\d{5}$/.test(raw)) {
    return 'Pincode must be a valid 6-digit postal code.'
  }
  return ''
}

export function validateDateOfBirth(val) {
  if (!val) return 'Date of Birth is required.'
  const dob = new Date(val)
  if (Number.isNaN(dob.getTime())) return 'Enter a valid Date of Birth.'
  const today = new Date()
  if (dob > today) return 'Date of Birth cannot be in the future.'
  const ageYears = (today - dob) / (1000 * 60 * 60 * 24 * 365.25)
  if (ageYears < 5 || ageYears > 100) {
    return 'Student age must be between 5 and 100 years.'
  }
  return ''
}
