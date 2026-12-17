export interface PasswordStrength {
  label: 'Weak' | 'Fair' | 'Strong';
  hint: string;
  valid: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const hasMinLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const score = [hasMinLen, hasUpper && hasLower, hasNumber, hasSymbol].filter(Boolean).length;

  if (!hasMinLen) {
    return {
      label: 'Weak',
      hint: 'Use at least 8 characters with uppercase, lowercase, and a number.',
      valid: false,
    };
  }
  if (score >= 4 || (password.length >= 12 && score >= 3)) {
    return {
      label: 'Strong',
      hint: 'Strong password.',
      valid: true,
    };
  }
  if (score >= 2) {
    return {
      label: 'Fair',
      hint: 'Add a number or symbol for a stronger password.',
      valid: true,
    };
  }
  return {
    label: 'Weak',
    hint: 'Include uppercase, lowercase, and a number or symbol.',
    valid: true,
  };
}
