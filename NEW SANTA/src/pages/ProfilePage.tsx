import { useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, Cloud, Laptop, Loader2, Save, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';

export function ProfilePage() {
  const { user, authMode, updateProfileName } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.name || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfileName(name);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-3xl font-semibold text-[#781D2D]">Your Profile</h1>
      <p className="mt-1.5 text-sm text-[#5F5456]">
        Manage how your name appears to fellow Secret Santa participants.
      </p>

      <div className="festive-card mt-6 rounded-3xl p-7">
        <div className="flex items-center gap-4 border-b border-[#EAE2D6] pb-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#B91C2C] to-[#781D2D] text-[#EFE2C1]">
            <User className="h-6 w-6" />
          </div>
          <div>
            <p className="font-display text-xl font-semibold text-[#1F1A1B]">{user?.name}</p>
            <p className="text-sm text-[#5F5456]">{user?.email}</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
              Display Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#E8E1D7] bg-[#F8F6F3]/60 px-4 py-2.5 text-sm focus:border-[#B91C2C] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#1F1A1B]">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full cursor-not-allowed rounded-xl border border-[#E8E1D7] bg-[#F8F6F3] px-4 py-2.5 text-sm text-[#5F5456]"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-[#B91C2C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#9F1624] disabled:opacity-75"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Changes
            </button>
          </div>
        </form>

        <div className="mt-7 rounded-2xl border border-[#EAE2D6] bg-[#F8F6F3] p-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[#1F1A1B]">
            {authMode === 'cognito' ? (
              <>
                <Cloud className="h-4 w-4 text-[#245B45]" />
                Authentication Provider: Amazon Cognito
              </>
            ) : (
              <>
                <Laptop className="h-4 w-4 text-[#245B45]" />
                Authentication Provider: Local Development Mode (not AWS Cognito)
              </>
            )}
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-[#5F5456]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#245B45]" />
            Passwords are never stored in DynamoDB.
          </p>
        </div>
      </div>
    </div>
  );
}
