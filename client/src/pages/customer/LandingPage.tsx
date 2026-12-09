import {
  ArrowRight,
  BadgeCheck,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Layers,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { DynamicIcon } from '../../components/Icons';
import { RoomCard } from '../../components/RoomCard';
import type { CategoryTagKey, DirectoryFilters, Landmark, PriceRangeKey, Room, RoomSummaryStats, SiteConfig } from '../../types';
import { formatDistance, formatPriceVnd } from '../../utils/format';

interface LandingPageProps {
  landmarks: Landmark[];
  recentAvailableRooms: Room[];
  summary: RoomSummaryStats;
  siteConfig?: SiteConfig;
  onSearch: (query: string) => void;
  onSelectLandmark: (landmarkId: number) => void;
  onSelectCategoryTag: (tag: CategoryTagKey) => void;
  onQuickMatch?: (patch: Partial<DirectoryFilters>) => void;
  onBrowseAllAvailable: () => void;
  onBrowseAll: () => void;
  onOpenDetail: (room: Room) => void;
  onQuickZalo: (room: Room) => void;
  onToggleSave: (room: Room) => void;
  compareIds?: number[];
  onToggleCompare?: (room: Room) => void;
}

const MUABAN_QUICK_CATEGORIES: { tag: CategoryTagKey; label: string; icon: typeof Flame }[] = [
  { tag: '', label: 'Tất cả phòng xác thực', icon: Sparkles },
  { tag: 'mezzanine', label: 'Phòng có gác lửng', icon: Layers },
  { tag: 'budget', label: 'Giá rẻ sinh viên', icon: Wallet },
  { tag: 'industrial', label: 'Gần cổng KCN đi làm ca', icon: Flame },
  { tag: 'today', label: 'Mới cập nhật 24h', icon: Calculator },
];

export function LandingPage({
  landmarks,
  recentAvailableRooms,
  summary,
  siteConfig,
  onSearch,
  onSelectLandmark,
  onSelectCategoryTag,
  onQuickMatch,
  onBrowseAllAvailable,
  onBrowseAll,
  onOpenDetail,
  onQuickZalo,
  onToggleSave,
  compareIds = [],
  onToggleCompare,
}: LandingPageProps) {
  const [heroQuery, setHeroQuery] = useState('');
  const [wizLandmarkId, setWizLandmarkId] = useState<string>('');
  const [wizPrice, setWizPrice] = useState<PriceRangeKey | ''>('');
  const [wizPriority, setWizPriority] = useState<'avail' | 'mezzanine' | 'free_hours'>('avail');
  const [homePage, setHomePage] = useState(1);
  const roomsSectionRef = useRef<HTMLElement | null>(null);
  const HOME_PAGE_SIZE = 6;
  const totalHomePages = Math.max(1, Math.ceil(recentAvailableRooms.length / HOME_PAGE_SIZE));
  const safeHomePage = Math.min(homePage, totalHomePages);
  const pagedAvailableRooms = recentAvailableRooms.slice(
    (safeHomePage - 1) * HOME_PAGE_SIZE,
    safeHomePage * HOME_PAGE_SIZE
  );
  const handleHomePageChange = (nextPage: number) => {
    setHomePage(nextPage);
    roomsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const spotlightTarget = (siteConfig?.spotlightRoomCode || '#P102').toUpperCase();
  const spotlightRoom =
    recentAvailableRooms.find((r) => r.roomCode.toUpperCase() === spotlightTarget) ??
    recentAvailableRooms[0];

  const handleHeroSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(heroQuery.trim());
  };

  return (
    <div className="pb-14">
      {/* Hero Banner with Real Architectural Interior Backdrop */}
      <section className="relative overflow-hidden text-white bg-[#042F2E]">
        <img
          src="./images/rooms/room-set-1-main.png"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center scale-105 opacity-45"
        />
        <div className="hero-scrim absolute inset-0 pointer-events-none" />
        <div className="hero-grid-overlay absolute inset-0 pointer-events-none" />

        <div className="relative max-w-[1200px] mx-auto px-4 lg:px-6 py-11 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left 7 Cols: Editorial Headline + Search */}
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/12 border border-white/25 text-xs font-semibold tracking-wide text-emerald-100 mb-4 backdrop-blur-md">
                <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse" />
                <span>
                  Xác thực trực tiếp {summary.availableRooms}/{summary.totalRooms} phòng còn trống • Đồng Nai &amp; Vùng lân cận
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold leading-[1.16] tracking-tight text-white drop-shadow-xs">
                Tìm phòng trọ xác thực quanh trường &amp; KCN – Kết nối Zalo 1 chạm
              </h1>

              <p className="mt-3.5 text-base sm:text-[17px] text-teal-100/95 font-normal max-w-xl leading-relaxed">
                {siteConfig?.heroNotice?.trim() ||
                  'Cập nhật trạng thái còn trống theo thời gian thực, dự toán trọn gói điện nước và phụ phí minh bạch trước khi đi xem.'}
              </p>

              {/* Central Search Bar */}
              <form
                onSubmit={handleHeroSubmit}
                className="mt-7 bg-white rounded-2xl p-2 shadow-2xl shadow-teal-950/40 border border-white/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <div className="relative flex-1 flex items-center">
                  <Search className="w-5 h-5 text-[#0F766E] absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={heroQuery}
                    onChange={(e) => setHeroQuery(e.target.value)}
                    placeholder="Tìm tên trường ĐH, KCN, phường/xã hoặc tên phòng..."
                    className="w-full h-12 pl-11 pr-4 text-sm sm:text-[15px] text-[#0F172A] placeholder:text-[#94A3B8] bg-transparent outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onBrowseAllAvailable}
                    className="h-12 px-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F0FDFA] hover:border-[#0F766E]/40 text-[#0F766E] text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span>Lọc nhanh</span>
                  </button>
                  <button
                    type="submit"
                    className="h-12 px-6 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-teal-900/20 transition-colors cursor-pointer"
                  >
                    <span>Tìm phòng</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>

              {/* Quick Suggestion Chips */}
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-teal-100/85 font-medium">Tìm nhanh:</span>
                {['ĐH Lạc Hồng', 'ĐH Đồng Nai', 'KCN Amata', 'KCN Long Thành', 'Làng ĐH – Dĩ An'].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => onSearch(chip)}
                    className="px-3 py-1 rounded-full bg-white/12 hover:bg-white/25 border border-white/20 text-white font-semibold transition-colors cursor-pointer backdrop-blur-xs"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Right 5 Cols: Glassmorphic Featured Room & Live Stats Showcase */}
            <div className="hidden lg:block lg:col-span-5">
              <div className="rounded-2xl bg-white/10 border border-white/20 backdrop-blur-md p-4 shadow-2xl space-y-3.5">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2.5 text-center">
                    <div className="text-xl font-extrabold text-[#4ADE80]">{summary.availableRooms}</div>
                    <div className="text-[11px] text-teal-100 font-medium">Còn trống</div>
                  </div>
                  <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2.5 text-center">
                    <div className="text-xl font-extrabold text-amber-300">100%</div>
                    <div className="text-[11px] text-teal-100 font-medium">Minh bạch phí</div>
                  </div>
                  <div className="rounded-xl bg-white/12 border border-white/15 px-3 py-2.5 text-center">
                    <div className="text-xl font-extrabold text-white">&lt; 1 phút</div>
                    <div className="text-[11px] text-teal-100 font-medium">Phản hồi Zalo</div>
                  </div>
                </div>

                {spotlightRoom && (
                  <button
                    type="button"
                    onClick={() => onOpenDetail(spotlightRoom)}
                    className="w-full text-left rounded-xl bg-white text-[#0F172A] p-3 shadow-lg hover:shadow-xl transition-all flex items-center gap-3.5 group cursor-pointer"
                  >
                    <img
                      src={spotlightRoom.primaryImageUrl}
                      alt={spotlightRoom.title}
                      className="w-24 h-20 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DCFCE7] text-[#15803D]">
                          <BadgeCheck className="w-3 h-3" />
                          Phòng nổi bật
                        </span>
                        <span className="text-xs font-extrabold text-[#0F766E]">
                          {formatPriceVnd(spotlightRoom.monthlyPrice)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-bold text-[#0F172A] line-clamp-2 group-hover:text-[#0F766E] transition-colors">
                        {spotlightRoom.title}
                      </p>
                      <p className="mt-1 text-[11px] text-[#64748B] flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#0F766E]" />
                        Cách {spotlightRoom.landmarkShortName} {formatDistance(spotlightRoom.distanceMeters)}
                      </p>
                    </div>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Muaban.net-Inspired Clean Category Strip */}
      <div className="bg-white border-b border-[#E2E8F0] shadow-2xs">
        <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-3 flex items-center gap-2.5 overflow-x-auto">
          {MUABAN_QUICK_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.label}
                type="button"
                onClick={() => onSelectCategoryTag(cat.tag)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F8FAFC] hover:bg-[#F0FDFA] border border-[#E2E8F0] hover:border-[#0F766E] text-xs font-semibold text-[#334155] hover:text-[#0F766E] transition-colors cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5 text-[#0F766E]" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-[1200px] mx-auto px-4 lg:px-6">
        {/* Interactive 10-Second Student/Worker Room Matcher */}
        {onQuickMatch && (
          <section className="mt-7 bg-white rounded-2xl border border-[#CCFBF1] shadow-sm p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Gợi ý trọ thông minh trong 10 giây</span>
                </div>
                <h2 className="mt-1 text-lg sm:text-xl font-extrabold text-[#0F172A]">
                  Chọn nơi học / làm việc &amp; ngân sách để lọc đúng phòng phù hợp nhất
                </h2>
              </div>
              <span className="text-xs font-semibold text-[#64748B] bg-[#F8FAFC] px-3 py-1.5 rounded-full border border-[#E2E8F0] self-start lg:self-auto">
                Dành riêng cho Sinh viên &amp; Công nhân đi làm ca
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#475569] mb-1.5">
                  1. Bạn học / làm ở đâu?
                </label>
                <select
                  value={wizLandmarkId}
                  onChange={(e) => setWizLandmarkId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-semibold text-[#0F172A] outline-none focus:border-[#0F766E]"
                >
                  <option value="">Tất cả trường &amp; KCN ({summary.availableRooms} phòng trống)</option>
                  {landmarks.map((lm) => (
                    <option key={lm.landmarkId} value={String(lm.landmarkId)}>
                      {lm.shortName} ({lm.availableCount} trống)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#475569] mb-1.5">
                  2. Giá thuê hàng tháng?
                </label>
                <select
                  value={wizPrice}
                  onChange={(e) => setWizPrice(e.target.value as PriceRangeKey | '')}
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-semibold text-[#0F172A] outline-none focus:border-[#0F766E]"
                >
                  <option value="">Mọi mức giá</option>
                  <option value="under_1_5">Tiết kiệm: Dưới 1.5 triệu</option>
                  <option value="1_5_to_2_2">Phổ biến: 1.5 – 2.2 triệu</option>
                  <option value="over_2_2">Rộng rãi / Ở ghép: Trên 2.2 triệu</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#475569] mb-1.5">
                  3. Ưu tiên số 1?
                </label>
                <select
                  value={wizPriority}
                  onChange={(e) => setWizPriority(e.target.value as typeof wizPriority)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-semibold text-[#0F172A] outline-none focus:border-[#0F766E]"
                >
                  <option value="avail">Ưu tiên phòng còn trống ngay</option>
                  <option value="mezzanine">Có gác lửng (ở ghép rộng rãi)</option>
                  <option value="free_hours">Giờ giấc tự do 24/7 (đi làm ca)</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() =>
                    onQuickMatch({
                      landmarkId: wizLandmarkId ? Number(wizLandmarkId) : null,
                      priceRanges: wizPrice ? [wizPrice] : [],
                      onlyAvailable: true,
                      categoryTag: wizPriority === 'mezzanine' ? 'mezzanine' : '',
                      amenityCodes: wizPriority === 'free_hours' ? ['FREE_HOURS'] : [],
                      sort: wizLandmarkId ? 'distance_asc' : 'price_asc',
                    })
                  }
                  className="w-full h-11 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <span>Tìm phòng hợp nhất</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Landmark Quick Selector */}
        <section className="mt-9">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                Khám phá theo vị trí
              </span>
              <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
                Tìm nhanh theo điểm mốc gần bạn
              </h2>
            </div>
            <button
              type="button"
              onClick={onBrowseAll}
              className="text-sm font-semibold text-[#0F766E] hover:text-[#0D5E57] inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
            >
              <span>Xem tất cả {summary.totalRooms} phòng</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {landmarks.map((lm) => (
              <button
                key={lm.landmarkId}
                type="button"
                onClick={() => onSelectLandmark(lm.landmarkId)}
                className="group bg-white rounded-xl border border-[#E2E8F0] hover:border-[#0F766E] hover:shadow-md hover:shadow-teal-900/5 p-4 text-left transition-all flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] group-hover:bg-[#0F766E] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                      <DynamicIcon name={lm.iconName} className="w-5 h-5" />
                    </div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#DCFCE7] text-[#15803D]">
                      {lm.availableCount} trống
                    </span>
                  </div>

                  <h3 className="mt-3 text-[14px] font-bold text-[#0F172A] group-hover:text-[#0F766E] leading-snug transition-colors">
                    {lm.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B] line-clamp-2">{lm.subtitle}</p>
                </div>

                <div className="mt-3.5 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span>{lm.totalCount} phòng khu vực</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#0F766E] group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Newly Updated Available Rooms (Paginated) */}
        <section ref={roomsSectionRef} className="mt-12 scroll-mt-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Trạng thái xác thực theo thời gian thực</span>
              </div>
              <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
                Phòng trọ mới cập nhật trạng thái Còn trống
              </h2>
            </div>

            <button
              type="button"
              onClick={onBrowseAllAvailable}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-sm font-semibold text-[#0F766E] transition-colors cursor-pointer self-start sm:self-auto"
            >
              <span>Xem toàn bộ {summary.availableRooms} phòng còn trống</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {pagedAvailableRooms.map((room) => (
              <RoomCard
                key={room.roomId}
                room={room}
                onOpenDetail={onOpenDetail}
                onQuickZalo={onQuickZalo}
                onToggleSave={onToggleSave}
                compareSelected={compareIds.includes(room.roomId)}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>

          {totalHomePages > 1 && (
            <div className="mt-7 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white rounded-xl border border-[#E2E8F0] px-4 py-3">
              <span className="text-xs sm:text-sm text-[#64748B]">
                Trang <strong className="text-[#0F172A]">{safeHomePage}/{totalHomePages}</strong> • Hiển thị{' '}
                <strong className="text-[#0F172A]">
                  {(safeHomePage - 1) * HOME_PAGE_SIZE + 1}–
                  {Math.min(safeHomePage * HOME_PAGE_SIZE, recentAvailableRooms.length)}
                </strong>{' '}
                trong tổng số <strong className="text-[#0F172A]">{recentAvailableRooms.length}</strong> phòng còn trống
              </span>

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  disabled={safeHomePage <= 1}
                  onClick={() => handleHomePageChange(Math.max(1, safeHomePage - 1))}
                  className="h-9 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer inline-flex items-center"
                  aria-label="Trang trước"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {Array.from({ length: totalHomePages }).map((_, idx) => {
                  const pageNum = idx + 1;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => handleHomePageChange(pageNum)}
                      className={`w-9 h-9 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                        pageNum === safeHomePage
                          ? 'bg-[#0F766E] text-white'
                          : 'border border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={safeHomePage >= totalHomePages}
                  onClick={() => handleHomePageChange(Math.min(totalHomePages, safeHomePage + 1))}
                  className="h-9 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer inline-flex items-center"
                  aria-label="Trang sau"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Clean Trust Strip */}
        <section className="mt-12 bg-white rounded-2xl border border-[#E2E8F0] p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              title: 'Dự toán trọn gói điện, nước, phụ phí',
              desc: 'Không còn cảnh giá đăng 1,8 triệu tới nơi cộng lên 2,4 triệu. Tính sẵn tổng tiền hàng tháng và tiền cọc ngay trên web.',
            },
            {
              title: 'Chủ trọ xác thực & gạt trạng thái 1 chạm',
              desc: 'Mỗi phòng gắn với tài khoản chủ trọ được kiểm duyệt, cập nhật hết phòng ngay lập tức khi vừa nhận cọc.',
            },
            {
              title: 'Kết nối Zalo tự kèm thông tin phòng',
              desc: 'Quét QR hoặc bấm 1 chạm tự động điền tên phòng, khu vực và nhu cầu thuê sang Zalo chủ trọ.',
            },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[#0F172A]">{item.title}</h3>
                <p className="mt-1 text-xs text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
