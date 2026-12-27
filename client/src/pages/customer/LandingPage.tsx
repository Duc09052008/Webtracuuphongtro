import {
  ArrowRight,
  BadgeCheck,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Layers,
  MapPin,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { DynamicIcon } from '../../components/Icons';
import { RoomCard } from '../../components/RoomCard';
import type {
  CategoryTagKey,
  DirectoryFilters,
  Landmark,
  PriceRangeKey,
  Room,
  RoomSummaryStats,
  SiteConfig,
} from '../../types';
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
  onToggleSave?: (room: Room) => void;
  compareIds?: number[];
  onToggleCompare?: (room: Room) => void;
  recentlyViewedRooms?: Room[];
  onClearRecentlyViewed?: () => void;
}

const HERO_SLIDES = [
  {
    src: './images/hero/hero-studio-sunlit.jpg',
    tag: 'Studio gác lửng ngập nắng · Biên Hòa',
    caption: 'Không gian sạch thoáng, đồng hồ điện nước tách riêng từng phòng',
  },
  {
    src: './images/hero/hero-residence-exterior.jpg',
    tag: 'Khu trọ an ninh hiện đại · Đồng Nai',
    caption: 'Bãi xe có mái che, khóa vân tay 24/7 và chủ trọ xác thực',
  },
  {
    src: './images/hero/hero-balcony-loft.jpg',
    tag: 'Ban công thoáng · Full nội thất tiện nghi',
    caption: 'Công khai giá trọn gói và Phiếu chốt giá trước khi đặt cọc',
  },
];

const QUICK_CATEGORIES: { tag: CategoryTagKey; label: string; icon: typeof Flame }[] = [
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
  recentlyViewedRooms = [],
  onClearRecentlyViewed,
}: LandingPageProps) {
  const [heroQuery, setHeroQuery] = useState('');
  const [heroSlide, setHeroSlide] = useState(0);
  const [glidePaused, setGlidePaused] = useState(false);
  const [glideProgress, setGlideProgress] = useState(0);
  const glideRef = useRef<HTMLDivElement | null>(null);
  const glideHoveredRef = useRef(false);
  const [wizLandmarkId, setWizLandmarkId] = useState<string>('');
  const [wizPrice, setWizPrice] = useState<PriceRangeKey | ''>('');
  const [wizPriority, setWizPriority] = useState<'avail' | 'mezzanine' | 'free_hours'>('avail');
  const [homePage, setHomePage] = useState(1);
  const roomsSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5800);
    return () => window.clearInterval(timer);
  }, []);

  const syncGlideProgress = () => {
    const el = glideRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setGlideProgress(0);
      return;
    }
    setGlideProgress(Math.round((el.scrollLeft / maxScroll) * 100));
  };

  const scrollGlideBy = (direction: -1 | 1) => {
    const el = glideRef.current;
    if (!el) return;
    const step = Math.max(300, Math.round(el.clientWidth * 0.65));
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (direction === 1 && el.scrollLeft >= maxScroll - 12) {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    } else if (direction === -1 && el.scrollLeft <= 12) {
      el.scrollTo({ left: maxScroll, behavior: 'smooth' });
    } else {
      el.scrollBy({ left: direction * step, behavior: 'smooth' });
    }
  };

  const handleGlideSliderChange = (pct: number) => {
    setGlideProgress(pct);
    const el = glideRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    el.scrollTo({ left: (pct / 100) * maxScroll, behavior: 'auto' });
  };

  useEffect(() => {
    if (glidePaused) return;
    const timer = window.setInterval(() => {
      if (glideHoveredRef.current) return;
      const el = glideRef.current;
      if (!el) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 0) return;
      if (el.scrollLeft >= maxScroll - 12) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: 340, behavior: 'smooth' });
      }
    }, 3600);
    return () => window.clearInterval(timer);
  }, [glidePaused]);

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

  const showcaseItems = useMemo(() => {
    const featuredRooms = recentAvailableRooms.slice(0, 6);
    const items: {
      id: string;
      image: string;
      badge: string;
      title: string;
      subtitle: string;
      priceLabel: string;
      room?: Room;
    }[] = [
      {
        id: 'hero-1',
        image: HERO_SLIDES[0].src,
        badge: 'Studio Gác Lửng',
        title: 'Phòng gác lửng cửa sổ lớn đón nắng sáng',
        subtitle: 'Khu vực P. Bửu Long · Gần ĐH Lạc Hồng',
        priceLabel: 'Từ 1.65 triệu',
        room: featuredRooms[0],
      },
      {
        id: 'hero-2',
        image: HERO_SLIDES[1].src,
        badge: 'Khu Trọ An Ninh',
        title: 'Dãy trọ mới xây có bãi xe & vân tay 24/7',
        subtitle: 'Khu vực P. Long Bình · Gần KCN Amata',
        priceLabel: 'Từ 1.85 triệu',
        room: featuredRooms[1],
      },
      {
        id: 'hero-3',
        image: HERO_SLIDES[2].src,
        badge: 'Ban Công Thoáng',
        title: 'Studio có ban công, máy lạnh & bếp riêng',
        subtitle: 'Khu vực P. Tân Phong · Trung tâm Biên Hòa',
        priceLabel: 'Từ 2.1 triệu',
        room: featuredRooms[2],
      },
      ...featuredRooms.slice(0, 5).map((r) => ({
        id: `room-${r.roomId}`,
        image: r.primaryImageUrl,
        badge: `${r.roomCode} · Còn trống`,
        title: r.title,
        subtitle: `${r.wardName} · Cách ${r.landmarkShortName} ${formatDistance(r.distanceMeters)}`,
        priceLabel: formatPriceVnd(r.monthlyPrice),
        room: r,
      })),
    ];
    return items;
  }, [recentAvailableRooms]);

  const handleHeroSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(heroQuery.trim());
  };

  return (
    <div className="pb-16">
      {/* Editorial Hero Banner with Animated Architectural Slideshow */}
      <section className="relative overflow-hidden text-white bg-[#052321]">
        {/* Animated Crossfading Ken Burns Backdrop */}
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          {HERO_SLIDES.map((slide, idx) => {
            const active = idx === heroSlide;
            return (
              <div
                key={slide.src}
                className={`absolute inset-0 transition-opacity duration-1000 ease-out ${
                  active ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <img
                  key={active ? `active-${idx}` : `idle-${idx}`}
                  src={slide.src}
                  alt=""
                  className={`w-full h-full object-cover object-center opacity-55 ${
                    active ? 'nexus-ken-burns' : ''
                  }`}
                />
              </div>
            );
          })}
        </div>
        <div className="hero-scrim absolute inset-0 pointer-events-none" />

        <div className="relative max-w-[1220px] mx-auto px-4 lg:px-6 py-6 lg:py-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            {/* Left 7 Cols: Editorial Headline + Unified Airbnb/Zillow Search */}
            <div className="lg:col-span-7 nexus-fade-up">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/65 border border-white/20 text-xs font-semibold text-white/95 mb-3.5">
                <span className="w-2 h-2 rounded-full bg-[#4ADE80] nexus-live-dot shrink-0" />
                <span className="nexus-num">
                  Xác thực trực tiếp <strong>{summary.availableRooms}/{summary.totalRooms}</strong> phòng còn trống · Đồng Nai &amp; Vùng lân cận
                </span>
              </div>

              <h1 className="text-[26px] sm:text-[34px] lg:text-[40px] font-extrabold leading-[1.15] tracking-[-0.025em] text-white text-balance">
                Tìm phòng trọ xác thực quanh trường &amp; KCN — Kết nối Zalo 1 chạm
              </h1>

              <p className="mt-2.5 text-sm sm:text-[15px] text-slate-100/90 font-normal max-w-[56ch] leading-[1.55]">
                {siteConfig?.heroNotice?.trim() ||
                  'Cập nhật trạng thái còn trống theo thời gian thực, dự toán trọn gói điện nước và Phiếu chốt giá minh bạch trước khi đi xem.'}
              </p>

              {/* Central Unified Elevated Search Pill (Airbnb / Zillow style — zero clipped placeholder on Desktop & Mobile) */}
              <form
                onSubmit={handleHeroSubmit}
                className="mt-5 bg-white rounded-full p-1.5 shadow-[0_16px_40px_-14px_rgba(0,0,0,0.45)] border border-white flex items-center gap-1.5 sm:gap-2"
              >
                <div className="relative flex-1 min-w-0 flex items-center">
                  <Search className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#0D6E66] absolute left-3.5 sm:left-4 pointer-events-none shrink-0" />
                  <input
                    type="text"
                    value={heroQuery}
                    onChange={(e) => setHeroQuery(e.target.value)}
                    aria-label="Tìm trường, KCN, phường hoặc mã phòng"
                    placeholder="Nhập trường, KCN, phường hoặc #P102"
                    className="w-full h-10 sm:h-11 pl-10 sm:pl-11 pr-2 sm:pr-3 text-xs sm:text-[15px] text-[#0F172A] placeholder:text-slate-500 bg-transparent outline-none font-medium"
                  />
                </div>

                <button
                  type="submit"
                  className="nexus-btn h-10 sm:h-11 px-4 sm:px-6 rounded-full bg-gradient-to-r from-[#0D6E66] to-[#0F766E] hover:from-[#09564F] hover:to-[#0D6E66] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
                >
                  <span>Tìm</span>
                  <span className="hidden sm:inline">phòng</span>
                  <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </form>

              {/* Quick Suggestion Chips */}
              <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-200 font-semibold mr-1">Tìm nhanh:</span>
                {['ĐH Lạc Hồng', 'ĐH Đồng Nai', 'KCN Amata', 'KCN Long Thành', 'Làng ĐH – Dĩ An'].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => onSearch(chip)}
                    className="nexus-btn px-3 py-1 rounded-full bg-slate-900/55 hover:bg-slate-900/80 border border-white/20 text-white font-semibold cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Right 5 Cols: Compact Interactive Hero Stage + KPI + Spotlight (fits above the fold) */}
            <div className="lg:col-span-5 space-y-2.5 nexus-fade-up-delay">
              {/* Interactive Hero Photo Stage with Slide Controls */}
              <div className="relative rounded-2xl overflow-hidden border border-white/20 bg-slate-950 shadow-xl h-[205px] sm:h-[225px] lg:h-[228px] group">
                {HERO_SLIDES.map((slide, idx) => (
                  <img
                    key={slide.src}
                    src={slide.src}
                    alt={slide.tag}
                    className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out ${
                      idx === heroSlide ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
                    }`}
                  />
                ))}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-slate-950/75 border border-white/20 text-[11px] font-bold text-white">
                    {HERO_SLIDES[heroSlide].tag}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setHeroSlide((p) => (p - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
                      aria-label="Ảnh trước"
                      className="nexus-btn w-7 h-7 rounded-full bg-slate-950/70 hover:bg-slate-950 border border-white/20 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroSlide((p) => (p + 1) % HERO_SLIDES.length)}
                      aria-label="Ảnh tiếp theo"
                      className="nexus-btn w-7 h-7 rounded-full bg-slate-950/70 hover:bg-slate-950 border border-white/20 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="absolute bottom-2.5 left-3 right-3 space-y-2">
                  <p className="text-xs sm:text-[13px] font-semibold text-white/95 leading-snug line-clamp-1">
                    {HERO_SLIDES[heroSlide].caption}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {HERO_SLIDES.map((s, idx) => (
                      <button
                        key={s.src}
                        type="button"
                        onClick={() => setHeroSlide(idx)}
                        aria-label={`Chọn ảnh ${idx + 1}`}
                        className="h-1 rounded-full bg-white/30 overflow-hidden cursor-pointer"
                      >
                        {idx === heroSlide && (
                          <span
                            key={`prog-${heroSlide}`}
                            className="block h-full w-full bg-[#4ADE80] nexus-slide-progress rounded-full"
                          />
                        )}
                        {idx < heroSlide && <span className="block h-full w-full bg-white/80 rounded-full" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Compact Live KPI Strip */}
              <div className="rounded-xl bg-slate-900/70 border border-white/15 grid grid-cols-3 divide-x divide-white/15">
                <div className="px-2.5 py-2 text-center">
                  <div className="text-lg font-extrabold text-[#4ADE80] nexus-num leading-tight">{summary.availableRooms}</div>
                  <div className="text-[11px] text-slate-200 font-medium">Phòng còn trống</div>
                </div>
                <div className="px-2.5 py-2 text-center">
                  <div className="text-lg font-extrabold text-[#FCD34D] nexus-num leading-tight">100%</div>
                  <div className="text-[11px] text-slate-200 font-medium">Minh bạch phí</div>
                </div>
                <div className="px-2.5 py-2 text-center">
                  <div className="text-lg font-extrabold text-white nexus-num leading-tight">&lt; 1 phút</div>
                  <div className="text-[11px] text-slate-200 font-medium">Phản hồi Zalo</div>
                </div>
              </div>

              {/* Compact Spotlight Room Card */}
              {spotlightRoom && (
                <button
                  type="button"
                  onClick={() => onOpenDetail(spotlightRoom)}
                  className="nexus-card-lift w-full text-left rounded-xl bg-white text-[#0F172A] p-2.5 border border-white shadow-lg flex items-center gap-3 group cursor-pointer"
                >
                  <div className="w-16 h-14 rounded-lg overflow-hidden shrink-0 bg-slate-100">
                    <img
                      src={spotlightRoom.primaryImageUrl}
                      alt={spotlightRoom.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#B45309]">
                        <BadgeCheck className="w-3 h-3 text-[#D97706]" />
                        Phòng nổi bật
                      </span>
                      <span className="text-xs sm:text-[13px] font-extrabold text-[#0D6E66] nexus-num">
                        {formatPriceVnd(spotlightRoom.monthlyPrice)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-bold text-[#0F172A] line-clamp-1 group-hover:text-[#0D6E66] transition-colors">
                      {spotlightRoom.title}
                    </p>
                    <p className="text-[11px] text-[#475569] flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 text-[#0D6E66] shrink-0" />
                      Cách {spotlightRoom.landmarkShortName} {formatDistance(spotlightRoom.distanceMeters)}
                    </p>
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Clean Horizontal Quick Filter Bar (Airbnb / Tromoi style — visible above the fold!) */}
      <div className="bg-white border-b border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-w-[1220px] mx-auto px-4 lg:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar min-w-0">
            {QUICK_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => onSelectCategoryTag(cat.tag)}
                  className="nexus-btn shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 hover:border-[#0D6E66] text-xs font-semibold text-[#1E293B] hover:text-[#0D6E66] cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 text-[#0D6E66]" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onBrowseAllAvailable}
            className="nexus-btn hidden sm:inline-flex shrink-0 items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-300 bg-white hover:border-[#0D6E66] hover:text-[#0D6E66] text-xs font-bold text-[#0F172A] cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Bộ lọc nâng cao</span>
          </button>
        </div>
      </div>

      {/* Interactive Horizontal Photo Glide Gallery ("Không gian thực tế") */}
      <section className="py-8 bg-gradient-to-b from-white to-[#F6F8F9] border-b border-slate-200/70">
        <div className="max-w-[1220px] mx-auto px-4 lg:px-6 mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0D6E66]">
              Trải nghiệm thực tế
            </span>
            <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Lướt xem không gian phòng trọ mới &amp; nổi bật
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollGlideBy(-1)}
                aria-label="Lướt ảnh sang trái"
                className="nexus-btn w-9 h-9 rounded-full bg-white border border-slate-200 hover:border-[#0D6E66] text-[#334155] hover:text-[#0D6E66] flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollGlideBy(1)}
                aria-label="Lướt ảnh sang phải"
                className="nexus-btn w-9 h-9 rounded-full bg-white border border-slate-200 hover:border-[#0D6E66] text-[#334155] hover:text-[#0D6E66] flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setGlidePaused((p) => !p)}
              className="nexus-btn h-9 px-3.5 rounded-full bg-white border border-slate-200 hover:border-[#0D6E66] text-xs font-bold text-[#334155] hover:text-[#0D6E66] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {glidePaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{glidePaused ? 'Tự lướt' : 'Tạm dừng'}</span>
            </button>
            <button
              type="button"
              onClick={onBrowseAllAvailable}
              className="nexus-btn h-9 px-3.5 rounded-full bg-[#0D6E66] hover:bg-[#09564F] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="max-w-[1220px] mx-auto px-4 lg:px-6">
          <div
            ref={glideRef}
            onScroll={syncGlideProgress}
            onMouseEnter={() => {
              glideHoveredRef.current = true;
            }}
            onMouseLeave={() => {
              glideHoveredRef.current = false;
            }}
            className="flex gap-4 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-3 no-scrollbar"
          >
            {showcaseItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => (item.room ? onOpenDetail(item.room) : onBrowseAllAvailable())}
                className="snap-start group relative w-[285px] sm:w-[325px] aspect-[16/10] rounded-2xl overflow-hidden border border-slate-200/80 bg-slate-900 shadow-sm hover:shadow-xl transition-all duration-300 shrink-0 text-left cursor-pointer"
              >
                <img
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-white text-[11px] font-extrabold text-[#0D6E66] shadow-xs">
                    {item.badge}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-900/85 text-[11px] font-extrabold text-white nexus-num border border-white/15">
                    {item.priceLabel}
                  </span>
                </div>
                <div className="absolute bottom-3 left-3.5 right-3.5">
                  <div className="text-sm font-bold text-white line-clamp-1 group-hover:text-[#99F6E4] transition-colors">
                    {item.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-200/90 truncate">{item.subtitle}</div>
                </div>
              </button>
            ))}
          </div>

          {/* Interactive Horizontal Scrollbar / Glide Track */}
          <div className="mt-2 flex items-center gap-3">
            <span className="text-[11px] font-semibold text-slate-500 shrink-0">Kéo thanh để lướt</span>
            <input
              type="range"
              min={0}
              max={100}
              value={glideProgress}
              onChange={(e) => handleGlideSliderChange(Number(e.target.value))}
              aria-label="Thanh lướt xem không gian phòng trọ"
              className="flex-1 h-1.5 rounded-full appearance-none bg-slate-200 accent-[#0D6E66] cursor-pointer"
            />
            <span className="text-[11px] font-bold text-[#0D6E66] nexus-num w-9 text-right shrink-0">
              {glideProgress}%
            </span>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="max-w-[1220px] mx-auto px-4 lg:px-6">
        {/* Interactive 10-Second Student/Worker Room Matcher */}
        {onQuickMatch && (
          <section className="mt-10 nexus-surface rounded-2xl p-6 sm:p-7 relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#0D6E66] via-[#14B8A6] to-[#D97706]" />
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0D6E66]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Gợi ý trọ thông minh trong 10 giây</span>
                </div>
                <h2 className="mt-1.5 text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                  Chọn nơi học / làm việc &amp; ngân sách để lọc đúng phòng nhất
                </h2>
              </div>
              <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3.5 py-1.5 rounded-full border border-slate-200 self-start lg:self-auto">
                Tối ưu cho Sinh viên &amp; Công nhân làm ca
              </span>
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-2">
                  1. Bạn học / làm ở đâu?
                </label>
                <select
                  value={wizLandmarkId}
                  onChange={(e) => setWizLandmarkId(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white text-sm font-semibold text-[#0F172A] outline-none focus:border-[#0D6E66] transition-colors"
                >
                  <option value="">Tất cả trường &amp; KCN ({summary.availableRooms})</option>
                  {landmarks.map((lm) => (
                    <option key={lm.landmarkId} value={String(lm.landmarkId)}>
                      {lm.shortName} ({lm.availableCount} trống)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-2">
                  2. Giá thuê hàng tháng?
                </label>
                <select
                  value={wizPrice}
                  onChange={(e) => setWizPrice(e.target.value as PriceRangeKey | '')}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white text-sm font-semibold text-[#0F172A] outline-none focus:border-[#0D6E66] transition-colors"
                >
                  <option value="">Mọi mức giá</option>
                  <option value="under_1_5">Tiết kiệm: Dưới 1.5 triệu</option>
                  <option value="1_5_to_2_2">Phổ biến: 1.5 – 2.2 triệu</option>
                  <option value="over_2_2">Rộng rãi / Ở ghép: Trên 2.2 triệu</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-2">
                  3. Ưu tiên số 1?
                </label>
                <select
                  value={wizPriority}
                  onChange={(e) => setWizPriority(e.target.value as typeof wizPriority)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white text-sm font-semibold text-[#0F172A] outline-none focus:border-[#0D6E66] transition-colors"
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
                  className="nexus-btn w-full h-11 px-5 rounded-xl bg-gradient-to-r from-[#0D6E66] to-[#0F766E] hover:from-[#09564F] hover:to-[#0D6E66] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm hover:shadow-md cursor-pointer"
                >
                  <span>Tìm phòng hợp nhất</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Landmark Quick Selector */}
        <section className="mt-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0D6E66]">
                Khám phá theo vị trí
              </span>
              <h2 className="mt-1.5 text-2xl sm:text-[26px] font-extrabold text-[#0F172A]">
                Tìm nhanh theo điểm mốc gần bạn
              </h2>
            </div>
            <button
              type="button"
              onClick={onBrowseAll}
              className="nexus-btn text-sm font-bold text-[#0D6E66] hover:text-[#09564F] inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <span>Xem tất cả {summary.totalRooms} phòng</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {landmarks.map((lm) => (
              <button
                key={lm.landmarkId}
                type="button"
                onClick={() => onSelectLandmark(lm.landmarkId)}
                className="group nexus-surface nexus-card-lift rounded-2xl hover:border-[#0D6E66]/60 p-4.5 text-left flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-[#ECFDF8] border border-[#CCFBF1] text-[#0D6E66] group-hover:bg-[#0D6E66] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                      <DynamicIcon name={lm.iconName} className="w-5 h-5" />
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#DCFCE7] text-[#15803D] nexus-num">
                      {lm.availableCount} trống
                    </span>
                  </div>

                  <h3 className="mt-3.5 text-[14px] font-bold text-[#0F172A] group-hover:text-[#0D6E66] leading-snug transition-colors">
                    {lm.name}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#64748B] line-clamp-2 leading-relaxed">{lm.subtitle}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span className="nexus-num">{lm.totalCount} phòng khu vực</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#0D6E66] group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Newly Updated Available Rooms (Paginated) */}
        <section ref={roomsSectionRef} className="mt-14 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#15803D]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Trạng thái xác thực theo thời gian thực</span>
              </div>
              <h2 className="mt-1.5 text-2xl sm:text-[26px] font-extrabold text-[#0F172A]">
                Phòng trọ mới cập nhật trạng thái Còn trống
              </h2>
            </div>

            <button
              type="button"
              onClick={onBrowseAllAvailable}
              className="nexus-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#0D6E66] text-sm font-bold text-[#0D6E66] shadow-2xs cursor-pointer self-start sm:self-auto"
            >
              <span>Xem toàn bộ {summary.availableRooms} phòng trống</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-3 nexus-surface rounded-2xl px-5 py-3.5">
              <span className="text-xs sm:text-sm text-[#475569] nexus-num">
                Trang <strong className="text-[#0F172A]">{safeHomePage}/{totalHomePages}</strong> · Hiển thị{' '}
                <strong className="text-[#0F172A]">
                  {(safeHomePage - 1) * HOME_PAGE_SIZE + 1}–
                  {Math.min(safeHomePage * HOME_PAGE_SIZE, recentAvailableRooms.length)}
                </strong>{' '}
                / <strong className="text-[#0F172A]">{recentAvailableRooms.length}</strong> phòng còn trống
              </span>

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  disabled={safeHomePage <= 1}
                  onClick={() => handleHomePageChange(Math.max(1, safeHomePage - 1))}
                  className="nexus-btn h-9 px-2.5 rounded-xl border border-slate-200 text-sm font-medium text-[#334155] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer inline-flex items-center"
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
                      className={`nexus-btn w-9 h-9 rounded-xl text-sm font-bold cursor-pointer nexus-num ${
                        pageNum === safeHomePage
                          ? 'bg-[#0D6E66] text-white shadow-sm'
                          : 'border border-slate-200 text-[#334155] hover:bg-slate-50'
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
                  className="nexus-btn h-9 px-2.5 rounded-xl border border-slate-200 text-sm font-medium text-[#334155] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer inline-flex items-center"
                  aria-label="Trang sau"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Recently Viewed Rooms Strip */}
        {recentlyViewedRooms.length > 0 && (
          <section className="mt-12 nexus-surface rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-[#0D6E66] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                    Phòng bạn vừa xem gần đây
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Quay lại xem chi tiết hoặc so sánh ngay chỉ với 1 chạm
                  </p>
                </div>
              </div>
              {onClearRecentlyViewed && (
                <button
                  type="button"
                  onClick={onClearRecentlyViewed}
                  className="text-xs font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  Xóa lịch sử
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {recentlyViewedRooms.map((r) => (
                <button
                  key={r.roomId}
                  type="button"
                  onClick={() => onOpenDetail(r)}
                  className="nexus-card-lift flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 hover:border-[#0D6E66]/60 bg-white text-left cursor-pointer"
                >
                  <img
                    src={r.primaryImageUrl}
                    alt={r.title}
                    className="w-16 h-14 rounded-lg object-cover bg-slate-100 shrink-0"
                    loading="lazy"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-bold text-slate-600">{r.roomCode}</span>
                      <span className="text-xs font-extrabold text-[#0D6E66] nexus-num">
                        {formatPriceVnd(r.monthlyPrice)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-bold text-[#0F172A] line-clamp-1">{r.title}</p>
                    <p className="text-[11px] text-[#64748B] truncate">
                      {r.wardName} · {r.areaSqm}m²
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Clean Elevated Trust Strip */}
        <section className="mt-14 nexus-surface rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-7">
          {[
            {
              title: 'Dự toán trọn gói điện, nước & phụ phí',
              desc: 'Không còn cảnh giá đăng 1,8 triệu tới nơi cộng lên 2,4 triệu. Tính sẵn tổng chi phí hàng tháng và tiền cọc ngay trên web.',
            },
            {
              title: 'Chủ trọ xác thực & gạt trạng thái 1 chạm',
              desc: 'Mỗi phòng gắn với tài khoản chủ trọ đã kiểm duyệt, tự khóa liên hệ ngay khi nhận cọc để bạn không đi xem mất công.',
            },
            {
              title: 'Kết nối Zalo tự kèm thông tin & Phiếu chốt giá',
              desc: 'Quét QR hoặc bấm 1 chạm mở thẳng Zalo chủ trọ kèm sẵn tên phòng, mức giá dự toán và Phiếu cam kết giữ giá.',
            },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-[#ECFDF8] border border-[#CCFBF1] text-[#0D6E66] flex items-center justify-center shrink-0 mt-0.5">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-[15px] font-bold text-[#0F172A] leading-snug">{item.title}</h3>
                <p className="mt-1.5 text-xs sm:text-[13px] text-[#475569] leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
