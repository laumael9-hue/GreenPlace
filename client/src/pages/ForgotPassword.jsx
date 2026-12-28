import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../components/layout/AuthLayout';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const { forgotPassword } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      await forgotPassword(email);
      setSuccess('Password reset email sent. Check your inbox.');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      note="Enter your email and we'll send you a reset link."
      error={error}
      success={success}
      onSubmit={handleSubmit}
      footer={<Link to="/login" className="font-semibold text-gray-950 underline underline-offset-4 decoration-2 decoration-primary-500 hover:text-primary-700">Back to log in</Link>}
    >
      <Input label="Email address" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Button type="submit" size="lg" className="w-full !mt-7" disabled={loading}>
        {loading ? 'Sending' : 'Send reset link'}
      </Button>
    </AuthLayout>
  );
}
