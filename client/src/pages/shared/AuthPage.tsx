import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { loginUser, registerUser, requestPasswordReset, setStoredToken } from '../../api';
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
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotNote, setForgotNote] = useState('');
  const [forgotDone, setForgotDone] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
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

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setForgotDone(null);
    setLoading(true);
    try {
      const res = await requestPasswordReset(forgotIdentifier, forgotNote);
      setForgotDone(res.message);
      setForgotNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi yêu cầu cấp lại mật khẩu.');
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

  const visualSrc =
    mode === 'login'
      ? './images/hero/hero-studio-sunlit.jpg'
      : './images/hero/hero-residence-exterior.jpg';

  const inputBase =
    'w-full h-11 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:border-[#0D6E66] focus:ring-3 focus:ring-[#0D6E66]/12 outline-none text-sm text-[#0F172A] placeholder:text-slate-400 transition-all';

  return (
    <div className="min-h-[calc(100vh-68px)] bg-[#F6F8F9] py-6 sm:py-10 px-4 flex items-center justify-center">
      <div className="w-full max-w-[980px] nexus-fade-up">
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onNavigateHome}
            className="nexus-btn inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#334155] hover:text-[#0D6E66] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Tiếp tục xem phòng không cần đăng nhập</span>
          </button>
        </div>

        <div className="nexus-surface rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.18)]">
          {/* Left Editorial Visual Panel (Desktop >= lg) */}
          <div className="hidden lg:flex lg:col-span-5 relative flex-col justify-between p-8 text-white bg-slate-950 overflow-hidden">
            <img
              key={visualSrc}
              src={visualSrc}
              alt="Không gian phòng trọ Nexus"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-75 transition-opacity duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-slate-950/40" />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <NexusLogo size={36} />
                <div>
                  <div className="text-sm font-extrabold tracking-tight text-white">Phòng Trọ Nexus</div>
                  <div className="text-[11px] text-slate-200/90 font-medium">Đồng Nai &amp; Vùng lân cận</div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold text-white">
                Xác thực 2026
              </span>
            </div>

            <div className="relative z-10 space-y-5">
              <div>
                <h2 className="text-2xl font-extrabold leading-snug tracking-tight text-white">
                  {mode === 'login'
                    ? 'Không gian sống xác thực, minh bạch từng đồng điện nước.'
                    : 'Bắt đầu tìm trọ chuẩn giá hoặc quản lý dãy trọ 1 chạm.'}
                </h2>
                <p className="mt-2 text-xs text-slate-200/90 leading-relaxed">
                  {mode === 'login'
                    ? 'Đăng nhập để đồng bộ tin đã lưu, lịch hẹn xem phòng, hợp đồng thuê và hóa đơn VietQR hàng tháng.'
                    : 'Tài khoản Khách thuê miễn phí trọn đời · Chủ trọ có bảng điều phối phòng & thu tiền tự động.'}
                </p>
              </div>

              <ul className="space-y-2.5 text-xs font-medium text-slate-100">
                {[
                  'Trạng thái phòng Còn trống / Đã cọc cập nhật realtime',
                  'Dự toán trọn gói điện nước & Phiếu cam kết giữ giá',
                  'Kết nối Zalo trực tiếp chính chủ — không qua môi giới',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="lg:col-span-7 bg-white p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
            <div>
              {/* Mobile Brand Header (< lg) */}
              <div className="flex lg:hidden items-center gap-3 mb-5">
                <NexusLogo size={36} />
                <div>
                  <div className="text-base font-extrabold text-[#0F172A]">Phòng Trọ Nexus</div>
                  <div className="text-xs text-slate-500">Tra cứu phòng xác thực &amp; Kết nối Zalo</div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
                <div>
                  <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#0F172A]">
                    {mode === 'login' ? 'Chào mừng trở lại' : 'Tạo tài khoản mới'}
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-slate-500">
                    {mode === 'login'
                      ? 'Đăng nhập bằng Email hoặc SĐT đã đăng ký'
                      : 'Chỉ mất 30 giây để lưu tin hoặc đăng phòng trọ'}
                  </p>
                </div>
              </div>

              {/* Clean Segmented Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200/70 mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`nexus-btn h-10 rounded-xl text-sm font-bold cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-[#0D6E66] shadow-sm'
                      : 'text-slate-600 hover:text-[#0F172A]'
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
                  className={`nexus-btn h-10 rounded-xl text-sm font-bold cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white text-[#0D6E66] shadow-sm'
                      : 'text-slate-600 hover:text-[#0F172A]'
                  }`}
                >
                  Đăng ký
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-5 px-3.5 py-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-[#B91C1C]"
                >
                  {error}
                </div>
              )}

              {mode === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label htmlFor="auth-identifier" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Email hoặc Số điện thoại
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-identifier"
                        name="username"
                        type="text"
                        autoComplete="username"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="VD: email@nexus.vn hoặc 09xxxxxxxx"
                        className={`${inputBase} pl-10 pr-4`}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-password" className="text-xs font-bold text-[#334155]">
                        Mật khẩu
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotOpen((prev) => !prev);
                          setForgotIdentifier((prev) => prev || identifier);
                          setForgotDone(null);
                          setError(null);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#0D6E66] hover:underline cursor-pointer"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>{forgotOpen ? 'Đóng hỗ trợ' : 'Quên mật khẩu?'}</span>
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Nhập mật khẩu của bạn"
                        className={`${inputBase} pl-10 pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="nexus-btn w-full h-11 rounded-xl bg-gradient-to-r from-[#0D6E66] to-[#0F766E] hover:from-[#09564F] hover:to-[#0D6E66] disabled:opacity-60 text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{loading ? 'Đang xác thực...' : 'Đăng nhập'}</span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1.5">
                      Bạn là ai?
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setRegRole('CUSTOMER')}
                        className={`nexus-btn relative p-3.5 rounded-2xl border text-left cursor-pointer ${
                          regRole === 'CUSTOMER'
                            ? 'border-[#0D6E66] bg-[#F0FDFA] ring-2 ring-[#0D6E66]/15'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                            <User className="w-4 h-4 text-[#0D6E66]" />
                            <span>Khách tìm trọ</span>
                          </div>
                          {regRole === 'CUSTOMER' && <CheckCircle2 className="w-4 h-4 text-[#0D6E66] shrink-0" />}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">Lưu tin, lịch hẹn &amp; hóa đơn</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRegRole('LANDLORD')}
                        className={`nexus-btn relative p-3.5 rounded-2xl border text-left cursor-pointer ${
                          regRole === 'LANDLORD'
                            ? 'border-[#0D6E66] bg-[#F0FDFA] ring-2 ring-[#0D6E66]/15'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                            <Building2 className="w-4 h-4 text-[#0D6E66]" />
                            <span>Chủ nhà trọ</span>
                          </div>
                          {regRole === 'LANDLORD' && <CheckCircle2 className="w-4 h-4 text-[#0D6E66] shrink-0" />}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">Đăng phòng &amp; thu tiền VietQR</p>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="reg-fullname" className="block text-xs font-bold text-[#334155] mb-1.5">
                        Họ và tên
                      </label>
                      <input
                        id="reg-fullname"
                        name="name"
                        type="text"
                        autoComplete="name"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nguyễn Minh Khang"
                        className={`${inputBase} px-3.5`}
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-phone" className="block text-xs font-bold text-[#334155] mb-1.5">
                        Số điện thoại Zalo
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reg-phone"
                          name="tel"
                          type="tel"
                          autoComplete="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="090xxxxxxx"
                          className={`${inputBase} pl-10 pr-3.5`}
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@domain.com"
                        className={`${inputBase} pl-10 pr-3.5`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className={regRole === 'LANDLORD' ? '' : 'sm:col-span-2'}>
                      <label htmlFor="reg-password" className="block text-xs font-bold text-[#334155] mb-1.5">
                        Mật khẩu (từ 6 ký tự)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="reg-password"
                          name="new-password"
                          type={showRegPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Tối thiểu 6 ký tự"
                          className={`${inputBase} pl-10 pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword((p) => !p)}
                          aria-label={showRegPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {regRole === 'LANDLORD' && (
                      <div>
                        <label htmlFor="reg-pin" className="block text-xs font-bold text-[#334155] mb-1.5">
                          Mã PIN 4 số mở nhanh
                        </label>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="reg-pin"
                            type="text"
                            maxLength={4}
                            pattern="\d{4}"
                            value={quickPin}
                            onChange={(e) => setQuickPin(e.target.value.replace(/\D/g, ''))}
                            className={`${inputBase} pl-10 pr-3.5 font-bold nexus-num`}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {regRole === 'LANDLORD' && (
                    <p className="text-xs text-slate-600 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
                      Tài khoản Chủ trọ mới sẽ được Quản trị viên xác thực trước khi tin đăng hiển thị công khai.
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="nexus-btn w-full h-11 rounded-xl bg-gradient-to-r from-[#0D6E66] to-[#0F766E] hover:from-[#09564F] hover:to-[#0D6E66] disabled:opacity-60 text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{loading ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}</span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>
              )}

              {mode === 'login' && forgotOpen && (
                <form
                  onSubmit={handleForgotSubmit}
                  className="mt-5 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                >
                  <div className="text-xs font-extrabold text-[#0F172A]">
                    Gửi yêu cầu cấp lại mật khẩu tới Admin
                  </div>
                  {forgotDone && (
                    <div className="p-2.5 rounded-xl bg-[#DCFCE7] border border-[#86EFAC] text-xs font-semibold text-[#15803D]">
                      {forgotDone}
                    </div>
                  )}
                  <input
                    type="text"
                    required
                    value={forgotIdentifier}
                    onChange={(e) => setForgotIdentifier(e.target.value)}
                    placeholder="Email hoặc SĐT tài khoản cần mở lại"
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-[#0D6E66]"
                  />
                  <input
                    type="text"
                    value={forgotNote}
                    onChange={(e) => setForgotNote(e.target.value)}
                    placeholder="Ghi chú xác minh (VD: SĐT Zalo nhận mật khẩu mới)"
                    className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-[#0D6E66]"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="nexus-btn w-full h-9 rounded-xl bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                  >
                    {loading ? 'Đang gửi...' : 'Gửi yêu cầu tới Admin'}
                  </button>
                </form>
              )}
            </div>

            <div className="mt-7 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-[#0D6E66] shrink-0" />
              <span>Mật khẩu được mã hóa an toàn và phân quyền riêng theo từng vai trò.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
