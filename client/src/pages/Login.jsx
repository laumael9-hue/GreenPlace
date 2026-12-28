import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../components/layout/AuthLayout';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await login(email, password);
      if (data?.user?.profile?.is_active === false) {
        navigate('/suspended', { replace: true });
      } else {
        navigate(state?.from || '/dashboard', { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Log in"
      note={state?.reason}
      error={error}
      onSubmit={handleSubmit}
      footer={<>New here? <Link to="/register" state={state} className="font-semibold text-gray-950 underline underline-offset-4 decoration-2 decoration-primary-500 hover:text-primary-700">Create an account</Link></>}
    >
      <Input label="Email address" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Input label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <Button type="submit" size="lg" className="w-full !mt-7" disabled={loading}>
        {loading ? 'Logging in' : 'Log in'}
      </Button>
      <p><Link to="/forgot-password" className="inline-block py-2 text-gray-600 underline underline-offset-4 hover:text-gray-950">Forgot your password?</Link></p>
    </AuthLayout>
  );
}
