export interface PasswordStrengthReport {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  isStrong: boolean;
  passedCount: number;
  label: 'Empty' | 'Weak' | 'Fair' | 'Strong';
  errorMessage: string;
}

export const STRONG_PASSWORD_HINT =
  'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.';

export function evaluatePasswordStrength(password: string): PasswordStrengthReport {
  const minLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(password);

  const checks = [minLength, hasUppercase, hasLowercase, hasNumber, hasSpecial];
  const passedCount = checks.filter(Boolean).length;
  const isStrong = passedCount === 5;

  let label: PasswordStrengthReport['label'] = 'Empty';
  if (password.length > 0) {
    if (isStrong) {
      label = 'Strong';
    } else if (passedCount >= 3) {
      label = 'Fair';
    } else {
      label = 'Weak';
    }
  }

  let errorMessage = '';
  if (!isStrong) {
    const missing: string[] = [];
    if (!minLength) missing.push('at least 8 characters');
    if (!hasUppercase) missing.push('an uppercase letter (A-Z)');
    if (!hasLowercase) missing.push('a lowercase letter (a-z)');
    if (!hasNumber) missing.push('a number (0-9)');
    if (!hasSpecial) missing.push('a special character (!@#$...)');
    errorMessage = `Password must include ${missing.join(', ')}.`;
  }

  return {
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecial,
    isStrong,
    passedCount,
    label,
    errorMessage,
  };
}
