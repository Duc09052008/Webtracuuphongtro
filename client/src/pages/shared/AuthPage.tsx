import { ArrowLeft, Building2, KeyRound, Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { loginUser, registerUser, setStoredToken } from '../../api';
import { NexusLogo } from '../../components/Icons';
import type { AuthUser } from '../../types';

interface AuthPageProps {
  initialMode: 'login' | 'register';
  initialRole?: 'CUSTOMER' | 'LANDLORD';
  onAuthSuccess: (user: AuthUser) => void;
  onNavigateHome: () => void;
}

export function AuthPage({
  initialMode,
  initialRole = 'CUSTOMER',
  onAuthSuccess,
  onNavigateHome,
}: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<'CUSTOMER' | 'LANDLORD'>(initialRole);
  const [quickPin, setQuickPin] = useState('2026');

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode]);

  useEffect(() => {
    if (initialRole) {
      setRegRole(initialRole);
    }
  }, [initialRole]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginUser(identifier, password);
      setStoredToken(res.token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await registerUser({
        fullName,
        email,
        phone,
        password: regPassword,
        role: regRole,
        zaloPhone: phone,
        quickPin: regRole === 'LANDLORD' ? quickPin : undefined,
      });
      setStoredToken(res.token);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng ký thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F8FAFC] py-10 px-4">
      <div className="max-w-[480px] mx-auto">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Tiếp tục xem phòng không cần đăng nhập</span>
        </button>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-6">
            <NexusLogo size={40} />
            <div>
              <h1 className="text-xl font-extrabold text-[#0F172A]">
                {mode === 'login' ? 'Đăng nhập Nexus' : 'Đăng ký tài khoản Nexus'}
              </h1>
              <p className="text-xs text-[#475569]">
                Cổng tài khoản dành cho Khách tìm trọ, Chủ nhà trọ và Quản trị viên
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F1F5F9] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`h-10 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#0F766E] shadow-xs' : 'text-[#334155] hover:text-[#0F172A]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`h-10 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-white text-[#0F766E] shadow-xs' : 'text-[#334155] hover:text-[#0F172A]'
              }`}
            >
              Đăng ký
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1.5">
                  Email hoặc Số điện thoại
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Nhập email hoặc số điện thoại"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1.5">Mật khẩu</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] disabled:opacity-60 text-white font-bold text-sm shadow-sm transition-colors cursor-pointer"
              >
                {loading ? 'Đang xác thực...' : 'Đăng nhập'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1.5">
                  Loại tài khoản
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRegRole('CUSTOMER')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      regRole === 'CUSTOMER'
                        ? 'border-[#0F766E] bg-[#F0FDFA]'
                        : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                      <User className="w-4 h-4 text-[#0F766E]" />
                      <span>Khách tìm trọ</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      Lưu tin &amp; theo dõi lịch hẹn
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRegRole('LANDLORD')}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      regRole === 'LANDLORD'
                        ? 'border-[#0F766E] bg-[#F0FDFA]'
                        : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                      <Building2 className="w-4 h-4 text-[#0F766E]" />
                      <span>Chủ nhà trọ</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      Đăng phòng &amp; cập nhật 1 chạm
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Họ và tên</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Minh Khang"
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Số điện thoại Zalo
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="090xxxxxxx"
                      className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@domain.com"
                  className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Mật khẩu từ 6 ký tự
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>

                {regRole === 'LANDLORD' && (
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1">
                      Mã PIN 4 số mở nhanh
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        maxLength={4}
                        pattern="\d{4}"
                        value={quickPin}
                        onChange={(e) => setQuickPin(e.target.value.replace(/\D/g, ''))}
                        className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm font-bold"
                      />
                    </div>
                  </div>
                )}
              </div>

              {regRole === 'LANDLORD' && (
                <p className="text-xs text-[#475569] bg-[#F8FAFC] p-2.5 rounded-lg border border-[#E2E8F0]">
                  Tài khoản Chủ trọ mới sẽ được Quản trị viên xác thực trước khi tin đăng hiển thị công khai.
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] disabled:opacity-60 text-white font-bold text-sm shadow-sm transition-colors cursor-pointer"
              >
                {loading ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}
              </button>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-[#F1F5F9] flex items-center gap-2 text-xs text-[#475569]">
            <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
            <span>Mật khẩu được mã hóa an toàn và phân quyền riêng theo từng vai trò.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
