import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../components/layout/AuthLayout';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

const PASSWORD_MIN_LENGTH = 6;

const strengthMeta = (score) => {
  if (score <= 1) return { label: 'Weak', bar: 'bg-red-400' };
  if (score === 2) return { label: 'Fair', bar: 'bg-amber-400' };
  return { label: 'Strong', bar: 'bg-green-500' };
};

const passwordScore = (password) => {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(score, 3);
};

export default function Register() {
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      return setError('Passwords do not match');
    }

    if (formData.password.length < PASSWORD_MIN_LENGTH) {
      return setError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
    }

    if (formData.phone && !/^09\d{9}$/.test(formData.phone.replace(/\s-/g, ''))) {
      return setError('Enter a valid Philippine mobile number (09XXXXXXXXX)');
    }

    setLoading(true);
    try {
      await register({
        email: formData.email,
        password: formData.password,
        firstName: formData.firstName,
        lastName: formData.lastName,
        role: 'resident',
        phone: formData.phone ? formData.phone.replace(/\s-/g, '') : undefined,
      });
      navigate(state?.from || '/');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const score = passwordScore(formData.password);
  const strength = strengthMeta(score);
  const passwordsMatch = formData.confirmPassword && formData.password === formData.confirmPassword;

  return (
    <AuthLayout
      title="Create your account"
      error={error}
      onSubmit={handleSubmit}
      footer={<>Already have an account? <Link to="/login" state={state} className="font-semibold text-gray-950 underline underline-offset-4 decoration-2 decoration-primary-500 hover:text-primary-700">Log in</Link></>}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
        <Input label="First name" name="firstName" autoComplete="given-name" required value={formData.firstName} onChange={handleChange} />
        <Input label="Last name" name="lastName" autoComplete="family-name" required value={formData.lastName} onChange={handleChange} />
      </div>
      <Input label="Email address" name="email" type="email" autoComplete="email" required value={formData.email} onChange={handleChange} />
      <Input label="Mobile number (optional)" name="phone" type="tel" autoComplete="tel" value={formData.phone} onChange={handleChange} placeholder="09XXXXXXXXX" />
      <div>
        <Input label="Password" name="password" type="password" autoComplete="new-password" required hint={`At least ${PASSWORD_MIN_LENGTH} characters`} value={formData.password} onChange={handleChange} />
        {formData.password && (
          <div className="mt-2 flex items-center gap-3" aria-live="polite">
            <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div className={`h-full rounded-full origin-left transition-transform duration-500 ease-out-expo ${strength.bar}`} style={{ transform: `scaleX(${Math.max(score, 1) / 3})` }} />
            </div>
            <span className="text-sm font-medium">{strength.label}</span>
          </div>
        )}
      </div>
      <Input
        label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" required
        value={formData.confirmPassword} onChange={handleChange}
        hint={passwordsMatch ? 'Passwords match' : undefined}
      />
      <Button type="submit" size="lg" className="w-full !mt-7" disabled={loading}>
        {loading ? 'Creating account' : 'Create account'}
      </Button>
    </AuthLayout>
  );
}
