import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../components/layout/AuthLayout';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const { resetPassword } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      return setError('Passwords do not match');
    }

    if (password.length < 6) {
      return setError('Password must be at least 6 characters');
    }

    setLoading(true);
    try {
      await resetPassword(password);
      setSuccess('Password updated! Redirecting to login...');
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      error={error}
      success={success}
      onSubmit={handleSubmit}
      footer={<Link to="/login" className="font-semibold text-gray-950 underline underline-offset-4 decoration-2 decoration-primary-500 hover:text-primary-700">Back to log in</Link>}
    >
      <Input label="New password" type="password" autoComplete="new-password" required hint="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
      <Input label="Confirm new password" type="password" autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
      <Button type="submit" size="lg" className="w-full !mt-7" disabled={loading}>
        {loading ? 'Updating' : 'Update password'}
      </Button>
    </AuthLayout>
  );
}
