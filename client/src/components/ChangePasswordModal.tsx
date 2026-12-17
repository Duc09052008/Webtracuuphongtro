import { KeyRound, Lock, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { changePassword } from '../api';

interface ChangePasswordModalProps {
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

export function ChangePasswordModal({ onClose, onSuccess }: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError('Mật khẩu mới phải từ 6 ký tự trở lên.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới chưa khớp.');
      return;
    }
    setSaving(true);
    try {
      const res = await changePassword(currentPassword, newPassword);
      setSuccess(res.message);
      onSuccess?.(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      window.setTimeout(onClose, 1100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl border border-[#E2E8F0] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#0F766E]" />
            <h3 className="text-base font-extrabold text-[#0F172A]">Đổi mật khẩu tài khoản</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[#F1F5F9] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4 text-[#64748B]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-[#DCFCE7] border border-[#86EFAC] text-xs font-semibold text-[#15803D]">
              {success}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Mật khẩu hiện tại</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nhập mật khẩu đang dùng"
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Mật khẩu mới (từ 6 ký tự)</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••"
              className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1">Nhập lại mật khẩu mới</label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••"
              className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-[#E2E8F0] text-sm font-bold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-10 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
            >
              {saving ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
