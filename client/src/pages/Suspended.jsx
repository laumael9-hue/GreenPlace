import { useEffect, useState } from 'react';
import api from '../lib/api';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Ban, LogOut, AlertCircle } from 'lucide-react';
import { LogoMark } from '../components/ui/Logo';
import Button from '../components/ui/Button';

export default function Suspended() {
  const { isAuthenticated, loading, profile, suspensionReason, logout, fetchProfile } = useAuth();
  const navigate = useNavigate();
  const [reactivating, setReactivating] = useState(false);
  const [reactivateError, setReactivateError] = useState('');
  const pendingDeletion = !!profile?.pending_deletion_at && !profile?.deleted_at;

  const handleReactivate = async () => {
    setReactivating(true);
    setReactivateError('');
    try {
      await api.post('/users/self-reactivate');
      await fetchProfile();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setReactivateError(err.response?.data?.error || 'Failed to reactivate account');
      setReactivating(false);
    }
  };

  useEffect(() => {
    if (loading) return;
    if (!isAuthenticated) {
      navigate('/login', { replace: true });
    } else if (profile?.is_active) {
      navigate('/dashboard', { replace: true });
    }
  }, [loading, isAuthenticated, profile, navigate]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  if (loading || !isAuthenticated || profile?.is_active) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <Link to="/" className="hover:opacity-90 transition-opacity">
            <LogoMark className="w-12 h-12" />
          </Link>
        </div>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 text-center">
          <div className="mx-auto w-14 h-14 bg-red-50 rounded-full flex items-center justify-center">
            <Ban className="w-7 h-7 text-red-600" />
          </div>

          <h2 className="mt-4 text-2xl font-bold text-gray-900">
            {pendingDeletion ? 'Your account is scheduled for deletion' : 'Your account is suspended'}
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            {pendingDeletion
              ? 'You asked to delete your account. You can still change your mind during the 30-day grace period.'
              : 'You are signed in, but your account has been suspended and cannot use GreenPlace features right now.'}
          </p>

          {pendingDeletion && (
            <div className="mt-6">
              {reactivateError && (
                <p className="mb-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg p-3">{reactivateError}</p>
              )}
              <Button
                onClick={handleReactivate}
                disabled={reactivating}
                className="w-full"
              >
                {reactivating ? 'Reactivating...' : 'Reactivate my account'}
              </Button>
            </div>
          )}

          {!pendingDeletion && <div className="mt-6 text-left bg-red-50 border border-red-100 rounded-lg p-4">
            <div className="flex items-start gap-2 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">
                  {suspensionReason ? `Reason: ${suspensionReason}` : 'No reason provided'}
                </p>
                {profile?.suspended_at && (
                  <p className="mt-1 text-xs text-red-600">
                    Suspended on {new Date(profile.suspended_at).toLocaleDateString()}
                  </p>
                )}
              </div>
            </div>
          </div>}

          <p className="mt-6 text-sm text-gray-600">
            {pendingDeletion
              ? 'Not you, or the button above does not work? Contact our support team.'
              : 'If you believe this is a mistake, contact our support team for assistance.'}
          </p>

          <Button
            onClick={handleLogout}
            variant="outline" className="mt-6 w-full"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </Button>
        </div>
      </div>
    </div>
  );
}
