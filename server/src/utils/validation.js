const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidEmail(email) {
  return EMAIL_REGEX.test(cleanString(email));
}

function isValidPhone(phone) {
  return PHONE_REGEX.test(cleanString(phone));
}

function parsePositiveInt(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
}

function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  return null;
}

module.exports = {
  cleanString,
  isValidEmail,
  isValidPhone,
  parsePositiveInt,
  validatePasswordStrength,
};
