import {
  Building2,
  ChevronDown,
  LogIn,
  LogOut,
  MapPin,
  Search,
  ShieldAlert,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { AuthUser, SiteConfig, Ward } from '../types';
import { NexusLogo } from './Icons';

interface NavbarProps {
  currentUser: AuthUser | null;
  wards: Ward[];
  siteConfig?: SiteConfig;
  selectedWardId: number | null;
  searchQuery: string;
  hideSearch?: boolean;
  onSelectWard: (wardId: number | null) => void;
  onSearchSubmit: (query: string) => void;
  onNavigateHome: () => void;
  onNavigateDirectory: () => void;
  onNavigateSaved: () => void;
  onNavigateLandlord: () => void;
  onNavigateAdmin: () => void;
  onNavigateLogin: () => void;
  onNavigateRegister: () => void;
  onLogout: () => void;
}

export function Navbar({
  currentUser,
  wards,
  siteConfig,
  selectedWardId,
  searchQuery,
  hideSearch = false,
  onSelectWard,
  onSearchSubmit,
  onNavigateHome,
  onNavigateDirectory,
  onNavigateSaved,
  onNavigateLandlord,
  onNavigateAdmin,
  onNavigateLogin,
  onNavigateRegister,
  onLogout,
}: NavbarProps) {
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [areaOpen, setAreaOpen] = useState(false);

  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  const activeWardName =
    wards.find((w) => w.wardId === selectedWardId)?.name ?? 'Đồng Nai & Lân cận';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearchSubmit(localSearch.trim());
  };

  const roleBadgeLabel =
    currentUser?.role === 'ADMIN'
      ? 'Quản trị viên'
      : currentUser?.role === 'LANDLORD'
      ? 'Chủ trọ'
      : 'Khách thuê';

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-[0_1px_4px_rgba(15,23,42,0.06)]">
      <div className="max-w-[1220px] mx-auto px-4 lg:px-6 h-[62px] md:h-[68px] flex items-center justify-between gap-3.5">
        <button
          type="button"
          onClick={onNavigateHome}
          className="flex items-center gap-2.5 text-left group shrink-0 cursor-pointer"
        >
          <NexusLogo size={36} />
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-[18px] sm:text-[19px] font-extrabold tracking-tight text-[#0F172A] group-hover:text-[#0F766E] transition-colors whitespace-nowrap">
                Phòng Trọ Nexus
              </span>
              <span className="hidden sm:inline-block text-xs font-bold px-2 py-0.5 rounded bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1] shrink-0">
                Xác thực
              </span>
            </div>
            <p className="hidden md:block text-xs text-[#475569] font-medium">
              Tra cứu phòng xác thực &amp; Kết nối Zalo
            </p>
          </div>
        </button>

        {/* Desktop Center: Area Picker + Search (hidden on Landing to avoid duplicate search bar, Airbnb/Zillow style) */}
        <div className="hidden md:flex items-center gap-2.5 flex-1 justify-center max-w-[540px]">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setAreaOpen((prev) => !prev)}
              className="flex items-center gap-2 h-10 px-3.5 rounded-full border border-slate-200 bg-[#F8FAFC] hover:bg-white hover:border-[#0D6E66]/50 text-sm font-medium text-[#1E293B] transition-colors cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-[#0D6E66] shrink-0" />
              <span className="max-w-[165px] truncate">{activeWardName}</span>
              <ChevronDown className="w-4 h-4 text-[#64748B]" />
            </button>

            {areaOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setAreaOpen(false)} />
                <div className="absolute left-0 mt-2 w-72 max-h-[400px] overflow-y-auto rounded-xl bg-white border border-[#CBD5E1] shadow-md py-1.5 z-40">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectWard(null);
                      setAreaOpen(false);
                      onNavigateDirectory();
                    }}
                    className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between hover:bg-[#F8FAFC] cursor-pointer ${
                      selectedWardId === null
                        ? 'text-[#0F766E] font-semibold bg-[#F0FDFA]'
                        : 'text-[#334155]'
                    }`}
                  >
                    <span>Tất cả khu vực (Đồng Nai &amp; Lân cận)</span>
                  </button>
                  <div className="my-1 border-t border-[#E2E8F0]" />
                  {wards.map((ward) => (
                    <button
                      key={ward.wardId}
                      type="button"
                      onClick={() => {
                        onSelectWard(ward.wardId);
                        setAreaOpen(false);
                        onNavigateDirectory();
                      }}
                      className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between hover:bg-[#F8FAFC] cursor-pointer ${
                        selectedWardId === ward.wardId
                          ? 'text-[#0F766E] font-semibold bg-[#F0FDFA]'
                          : 'text-[#334155]'
                      }`}
                    >
                      <div>
                        <div>{ward.name}</div>
                        <div className="text-xs text-[#475569]">{ward.district}</div>
                      </div>
                      <span className="text-xs font-semibold text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-full">
                        {ward.availableCount} trống
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {hideSearch ? (
            <button
              type="button"
              onClick={onNavigateDirectory}
              className="h-10 px-4 rounded-full text-sm font-semibold text-[#334155] hover:text-[#0D6E66] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              Danh sách phòng trống
            </button>
          ) : (
            <form onSubmit={handleSubmit} className="flex-1 min-w-[200px] max-w-[340px]">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  aria-label="Tìm phòng trọ"
                  placeholder="Tìm trường, KCN, #P102..."
                  className="w-full h-10 pl-9 pr-16 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#0D6E66] outline-none text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors"
                />
                {localSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalSearch('');
                      onSearchSubmit('');
                    }}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-13 p-1 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="submit"
                  className="nexus-btn absolute right-1.5 h-7 px-3 rounded-full bg-[#0D6E66] hover:bg-[#09564F] text-white text-xs font-bold cursor-pointer"
                >
                  Tìm
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Auth & Role Action Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {(() => {
            const customHotline = siteConfig?.defaultZaloPhone?.trim() ?? '';
            if (!customHotline || customHotline === '0901002026') return null;
            return (
              <a
                href={`https://zalo.me/${customHotline.replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
                title="Hotline / Zalo hỗ trợ trực tiếp"
                className="hidden 2xl:inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-bold text-[#15803D] hover:bg-[#DCFCE7] transition-colors whitespace-nowrap"
              >
                <span className="w-2 h-2 rounded-full bg-[#15803D]" />
                <span>Hotline / Zalo: {customHotline}</span>
              </a>
            );
          })()}
          {!currentUser ? (
            <>
              <button
                type="button"
                onClick={onNavigateLogin}
                className="nexus-btn inline-flex items-center gap-1.5 h-9 sm:h-10 px-3.5 rounded-xl border border-[#0D6E66]/40 text-[#0D6E66] hover:bg-[#ECFDF8] hover:border-[#0D6E66] text-xs sm:text-sm font-bold cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng nhập</span>
              </button>
              <button
                type="button"
                onClick={onNavigateRegister}
                className="nexus-btn hidden sm:inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-gradient-to-r from-[#0D6E66] to-[#0F766E] hover:from-[#09564F] hover:to-[#0D6E66] text-white text-sm font-bold shadow-sm cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Đăng ký</span>
              </button>
            </>
          ) : (
            <>
              {currentUser.role === 'CUSTOMER' && (
                <button
                  type="button"
                  onClick={onNavigateSaved}
                  className="nexus-btn inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-gradient-to-r from-[#0D6E66] to-[#0F766E] hover:from-[#09564F] hover:to-[#0D6E66] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
                >
                  <User className="w-4 h-4" />
                  <span>Tài khoản của tôi</span>
                </button>
              )}

              {currentUser.role === 'LANDLORD' && (
                <button
                  type="button"
                  onClick={onNavigateLandlord}
                  className="nexus-btn inline-flex items-center gap-1.5 h-9 sm:h-10 px-3.5 rounded-xl bg-gradient-to-r from-[#0D6E66] to-[#0F766E] hover:from-[#09564F] hover:to-[#0D6E66] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
                >
                  <Building2 className="w-4 h-4" />
                  <span>Quản lý phòng</span>
                </button>
              )}

              {currentUser.role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={onNavigateAdmin}
                  className="nexus-btn inline-flex items-center gap-1.5 h-9 sm:h-10 px-3.5 rounded-xl bg-[#071F1E] hover:bg-[#0D2E2C] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4 text-[#2DD4BF]" />
                  <span>Quản trị</span>
                </button>
              )}

              <div className="hidden md:flex items-center gap-2 pl-3 border-l border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    if (currentUser.role === 'ADMIN') onNavigateAdmin();
                    else if (currentUser.role === 'LANDLORD') onNavigateLandlord();
                    else onNavigateSaved();
                  }}
                  title="Mở trang cá nhân"
                  className="flex items-center gap-2 px-2 py-1 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer text-right"
                >
                  <div className="leading-tight">
                    <div className="text-xs font-bold text-[#0F172A] whitespace-nowrap">
                      {currentUser.fullName.split(/[–-]/)[0].trim()}
                    </div>
                    <div className="text-[11px] font-semibold text-[#0D6E66] whitespace-nowrap">{roleBadgeLabel}</div>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-[#0D6E66] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    {(currentUser.fullName.trim().split(/\s+/).pop()?.[0] ?? 'U').toUpperCase()}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                  className="h-9 w-9 rounded-lg hover:bg-red-50 text-[#475569] hover:text-[#B91C1C] inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>

              {/* Mobile Visible Logout Button */}
              <button
                type="button"
                onClick={onLogout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="md:hidden h-9 w-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#DC2626] inline-flex items-center justify-center cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile Clean Tier-2 Search & Ward Picker (< md, hidden on Landing where Hero has search) */}
      {!hideSearch && (
        <div className="md:hidden px-4 pb-2.5 flex items-center gap-2">
          <select
            value={selectedWardId ?? ''}
            onChange={(e) => {
              onSelectWard(e.target.value ? Number(e.target.value) : null);
              onNavigateDirectory();
            }}
            aria-label="Chọn khu vực"
            className="h-9 max-w-[135px] px-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#1E293B] outline-none shrink-0"
          >
            <option value="">Tất cả KV</option>
            {wards.map((w) => (
              <option key={w.wardId} value={w.wardId}>
                {w.name}
              </option>
            ))}
          </select>

          <form onSubmit={handleSubmit} className="flex-1 min-w-0">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                aria-label="Tìm phòng trọ"
                placeholder="Tìm trường, KCN, #P102..."
                className="w-full h-9 pl-8 pr-14 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:border-[#0D6E66] outline-none text-xs text-[#0F172A]"
              />
              <button
                type="submit"
                className="absolute right-1 h-7 px-2.5 rounded-md bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
              >
                Tìm
              </button>
            </div>
          </form>
        </div>
      )}
    </header>
  );
}
