import {
  Bath,
  Bike,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  DoorOpen,
  Filter,
  Flame,
  Home,
  Layers,
  LayoutGrid,
  List,
  PawPrint,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Wifi,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { RoomCard } from '../../components/RoomCard';
import type {
  Amenity,
  CategoryTagKey,
  DirectoryFilters,
  Landmark,
  PriceRangeKey,
  Room,
  Ward,
} from '../../types';

interface DirectoryPageProps {
  rooms: Room[];
  totalCount: number;
  loading: boolean;
  wards: Ward[];
  landmarks: Landmark[];
  amenities: Amenity[];
  filters: DirectoryFilters;
  onChangeFilters: (next: DirectoryFilters) => void;
  onResetFilters: () => void;
  onNavigateHome: () => void;
  onOpenDetail: (room: Room) => void;
  onQuickZalo: (room: Room) => void;
  onToggleSave?: (room: Room) => void;
  compareIds?: number[];
  onToggleCompare?: (room: Room) => void;
}

const PRICE_OPTIONS: { key: PriceRangeKey; label: string }[] = [
  { key: 'under_1_5', label: 'Dưới 1.5 tr' },
  { key: '1_5_to_2_2', label: '1.5 - 2.2 tr' },
  { key: 'over_2_2', label: 'Trên 2.2 tr' },
];

const CATEGORY_TABS: { key: CategoryTagKey; label: string }[] = [
  { key: '', label: 'Tất cả' },
  { key: 'mezzanine', label: 'Có gác lửng' },
  { key: 'budget', label: 'Giá rẻ sinh viên' },
  { key: 'industrial', label: 'Gần KCN đi làm ca' },
  { key: 'today', label: 'Mới cập nhật 24h' },
];

const AREA_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Tất cả' },
  { value: 18, label: '≥ 18m²' },
  { value: 22, label: '≥ 22m²' },
  { value: 25, label: '≥ 25m²' },
];

const PAGE_SIZE = 6;

function getAmenityIcon(code: string) {
  const upper = code.toUpperCase();
  if (upper.includes('TIME') || upper.includes('24')) return Clock;
  if (upper.includes('WC') || upper.includes('BATH')) return Bath;
  if (upper.includes('LOFT') || upper.includes('GAC') || upper.includes('MEZZ')) return Layers;
  if (upper.includes('AC') || upper.includes('AIR') || upper.includes('LANH')) return Snowflake;
  if (upper.includes('PARK') || upper.includes('XE') || upper.includes('BIKE')) return Bike;
  if (upper.includes('WIFI')) return Wifi;
  if (upper.includes('BALC') || upper.includes('WINDOW')) return Sun;
  if (upper.includes('COOK')) return Flame;
  if (upper.includes('PET')) return PawPrint;
  if (upper.includes('WASH')) return Sparkles;
  if (upper.includes('SEC') || upper.includes('CAM') || upper.includes('FINGER') || upper.includes('VAN')) {
    return ShieldCheck;
  }
  if (upper.includes('ENTRY') || upper.includes('LOI')) return DoorOpen;
  return Check;
}

export function DirectoryPage({
  rooms,
  totalCount,
  loading,
  wards,
  landmarks,
  amenities,
  filters,
  onChangeFilters,
  onResetFilters,
  onNavigateHome,
  onOpenDetail,
  onQuickZalo,
  onToggleSave,
  compareIds = [],
  onToggleCompare,
}: DirectoryPageProps) {
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showAllWards, setShowAllWards] = useState(false);
  const [showAllLandmarks, setShowAllLandmarks] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [filters]);

  const goToPage = (nextPage: number) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const featuredWards = useMemo(
    () => (showAllWards ? wards : wards.filter((w) => w.isFilterFeatured).slice(0, 5)),
    [wards, showAllWards]
  );

  const visibleLandmarks = useMemo(
    () => (showAllLandmarks ? landmarks : landmarks.slice(0, 4)),
    [landmarks, showAllLandmarks]
  );

  const filterableAmenities = useMemo(
    () => amenities.filter((a) => a.isFilterable),
    [amenities]
  );

  const totalWardRooms = useMemo(
    () => wards.reduce((sum, w) => sum + (w.roomCount || 0), 0),
    [wards]
  );

  const totalPages = Math.max(1, Math.ceil(rooms.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRooms = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return rooms.slice(start, start + PAGE_SIZE);
  }, [rooms, currentPage]);

  const updateFilters = (patch: Partial<DirectoryFilters>) => {
    setPage(1);
    onChangeFilters({ ...filters, ...patch });
  };

  const toggleWard = (wardId: number) => {
    const exists = filters.wardIds.includes(wardId);
    const wardIds = exists
      ? filters.wardIds.filter((id) => id !== wardId)
      : [...filters.wardIds, wardId];
    updateFilters({ wardIds });
  };

  const togglePrice = (key: PriceRangeKey) => {
    const exists = filters.priceRanges.includes(key);
    const priceRanges = exists
      ? filters.priceRanges.filter((k) => k !== key)
      : [...filters.priceRanges, key];
    updateFilters({ priceRanges });
  };

  const toggleAmenity = (code: string) => {
    const exists = filters.amenityCodes.includes(code);
    const amenityCodes = exists
      ? filters.amenityCodes.filter((c) => c !== code)
      : [...filters.amenityCodes, code];
    updateFilters({ amenityCodes });
  };

  const activeChips: { id: string; label: string; onRemove: () => void }[] = [];
  if (filters.onlyAvailable) {
    activeChips.push({
      id: 'available',
      label: 'Chỉ phòng còn trống',
      onRemove: () => updateFilters({ onlyAvailable: false }),
    });
  }
  if (filters.categoryTag) {
    const tab = CATEGORY_TABS.find((t) => t.key === filters.categoryTag);
    if (tab) {
      activeChips.push({
        id: 'cat',
        label: tab.label,
        onRemove: () => updateFilters({ categoryTag: '' }),
      });
    }
  }
  if (filters.q) {
    activeChips.push({
      id: 'q',
      label: `Từ khóa: "${filters.q}"`,
      onRemove: () => updateFilters({ q: '' }),
    });
  }
  if (filters.landmarkId) {
    const lm = landmarks.find((l) => l.landmarkId === filters.landmarkId);
    if (lm) {
      activeChips.push({
        id: `lm-${lm.landmarkId}`,
        label: `Gần ${lm.shortName}`,
        onRemove: () => updateFilters({ landmarkId: null, maxDistance: null }),
      });
    }
  }
  filters.wardIds.forEach((id) => {
    const w = wards.find((item) => item.wardId === id);
    if (w) {
      activeChips.push({
        id: `ward-${id}`,
        label: w.name,
        onRemove: () => toggleWard(id),
      });
    }
  });
  if (filters.maxDistance) {
    activeChips.push({
      id: 'dist',
      label: filters.maxDistance <= 1000 ? '< 1km' : '< 2km',
      onRemove: () => updateFilters({ maxDistance: null }),
    });
  }
  if (filters.minArea) {
    activeChips.push({
      id: 'minArea',
      label: `Diện tích ≥ ${filters.minArea}m²`,
      onRemove: () => updateFilters({ minArea: null }),
    });
  }
  filters.priceRanges.forEach((key) => {
    const p = PRICE_OPTIONS.find((item) => item.key === key);
    if (p) {
      activeChips.push({
        id: `price-${key}`,
        label: p.label,
        onRemove: () => togglePrice(key),
      });
    }
  });
  filters.amenityCodes.forEach((code) => {
    const am = amenities.find((item) => item.code === code);
    if (am) {
      activeChips.push({
        id: `am-${code}`,
        label: am.label,
        onRemove: () => toggleAmenity(code),
      });
    }
  });

  const selectedAreaHeading = useMemo(() => {
    if (filters.wardIds.length === 1) {
      const w = wards.find((item) => item.wardId === filters.wardIds[0]);
      if (w) return w.name;
    }
    if (filters.landmarkId) {
      const lm = landmarks.find((item) => item.landmarkId === filters.landmarkId);
      if (lm) return `Gần ${lm.shortName}`;
    }
    return 'Biên Hòa – Đồng Nai';
  }, [filters.wardIds, filters.landmarkId, wards, landmarks]);

  const applyAndScrollToResults = () => {
    setShowMobileFilters(false);
    document.getElementById('directory-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="max-w-[1240px] mx-auto px-4 lg:px-6 py-5 pb-14">
      {/* Top Breadcrumb + Realtime Verified Status Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-sm text-[#64748B]">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1 hover:text-[#0F766E] font-medium cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Nexus Trọ</span>
          </button>
          <span className="text-[#CBD5E1]">/</span>
          <span>Đồng Nai</span>
          <span className="text-[#CBD5E1]">/</span>
          <span className="text-[#0F766E] font-semibold">{selectedAreaHeading}</span>
        </nav>

        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] text-xs sm:text-xs font-semibold text-[#15803D]">
          <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
          <span>Cập nhật phòng chính chủ mỗi 15 phút</span>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Mobile Filter Trigger */}
        <div className="w-full lg:hidden">
          <button
            type="button"
            onClick={() => setShowMobileFilters((p) => !p)}
            className="w-full h-11 px-4 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-between text-sm font-bold text-[#0F172A] cursor-pointer shadow-2xs"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#0F766E]" />
              <span>Bộ lọc tìm kiếm {activeChips.length > 0 ? `(${activeChips.length} đang chọn)` : ''}</span>
            </span>
            <span className="text-xs text-[#0F766E]">{showMobileFilters ? 'Thu gọn' : 'Mở bộ lọc'}</span>
          </button>
        </div>

        {/* Left Sidebar */}
        <aside
          className={`${
            showMobileFilters ? 'block' : 'hidden'
          } lg:block w-full lg:w-[285px] shrink-0 bg-white rounded-2xl border border-[#E2E8F0] p-5 lg:sticky lg:top-[84px] shadow-2xs`}
        >
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#0F766E]" />
              <h2 className="text-[15px] font-extrabold text-[#0F172A]">Bộ lọc tìm kiếm</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setPage(1);
                onResetFilters();
              }}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0F766E] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Thiết lập lại
            </button>
          </div>

          {/* Quick Keyword Filter inside Sidebar */}
          <div className="mt-4">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={filters.q}
                onChange={(e) => updateFilters({ q: e.target.value })}
                placeholder="Tìm tên đường, KCN, trường..."
                className="w-full h-9 pl-8 pr-7 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:border-[#0F766E] outline-none text-xs text-[#0F172A]"
              />
              {filters.q && (
                <button
                  type="button"
                  onClick={() => updateFilters({ q: '' })}
                  className="absolute right-2 text-[#475569] hover:text-[#334155] cursor-pointer"
                  aria-label="Xóa từ khóa"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Only Available Switch (flat divider block, no nested card) */}
          <div className="mt-4 py-3.5 border-y border-[#E2E8F0] flex items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-bold text-[#14532D]">Chỉ hiện phòng còn trống</div>
              <div className="text-xs text-[#15803D]">Ẩn các phòng đã nhận cọc</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={filters.onlyAvailable}
              aria-label="Chỉ hiện phòng còn trống"
              onClick={() => updateFilters({ onlyAvailable: !filters.onlyAvailable })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                filters.onlyAvailable ? 'bg-[#15803D]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                  filters.onlyAvailable ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Khu vực & Phường xã */}
          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold text-[#0F172A]">
                Khu vực &amp; Phường xã
              </h3>
              <span className="text-xs font-medium text-[#475569]">Đồng Nai</span>
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-between text-sm text-[#334155] cursor-pointer hover:text-[#0F172A]">
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={filters.wardIds.length === 0}
                    onChange={() => updateFilters({ wardIds: [] })}
                    className="w-4 h-4 rounded border-[#CBD5E1] accent-[#0F766E]"
                  />
                  <span className="font-semibold">Tất cả khu vực</span>
                </span>
                <span className="text-xs font-semibold text-[#475569]">{totalWardRooms}</span>
              </label>

              {featuredWards.map((ward) => (
                <label
                  key={ward.wardId}
                  className="flex items-center justify-between text-sm text-[#334155] cursor-pointer hover:text-[#0F172A]"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={filters.wardIds.includes(ward.wardId)}
                      onChange={() => toggleWard(ward.wardId)}
                      className="w-4 h-4 rounded border-[#CBD5E1] accent-[#0F766E] shrink-0"
                    />
                    <span className="font-medium truncate">{ward.name}</span>
                  </span>
                  <span className="text-xs text-[#475569] shrink-0">{ward.roomCount}</span>
                </label>
              ))}
            </div>

            {wards.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllWards((p) => !p)}
                className="mt-2.5 text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
              >
                {showAllWards ? 'Thu gọn khu vực' : `Xem tất cả ${wards.length} phường / xã`}
              </button>
            )}
          </div>

          {/* Điểm trọng yếu quanh đây (Radio List) */}
          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <h3 className="text-xs font-bold text-[#0F172A] mb-2.5">
              Điểm trọng yếu quanh đây
            </h3>

            <div className="space-y-2">
              <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer hover:text-[#0F172A]">
                <input
                  type="radio"
                  name="landmark-radius"
                  checked={filters.landmarkId === null && filters.maxDistance === null}
                  onChange={() => updateFilters({ landmarkId: null, maxDistance: null })}
                  className="w-4 h-4 border-[#CBD5E1] accent-[#0F766E]"
                />
                <span className="font-medium">Tất cả khoảng cách</span>
              </label>

              {visibleLandmarks.map((lm) => {
                const defaultRadius = lm.category === 'INDUSTRIAL_ZONE' ? 2000 : 1000;
                const isSelected = filters.landmarkId === lm.landmarkId;
                return (
                  <label
                    key={lm.landmarkId}
                    className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer hover:text-[#0F172A]"
                  >
                    <input
                      type="radio"
                      name="landmark-radius"
                      checked={isSelected}
                      onChange={() =>
                        updateFilters({
                          landmarkId: lm.landmarkId,
                          maxDistance: defaultRadius,
                        })
                      }
                      className="w-4 h-4 border-[#CBD5E1] accent-[#0F766E] shrink-0"
                    />
                    <span className={`truncate ${isSelected ? 'font-bold text-[#0F766E]' : 'font-medium'}`}>
                      Gần {lm.shortName} (&lt; {defaultRadius === 1000 ? '1km' : '2km'})
                    </span>
                  </label>
                );
              })}
            </div>

            {landmarks.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllLandmarks((p) => !p)}
                className="mt-2 text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
              >
                {showAllLandmarks ? 'Thu gọn điểm mốc' : `Xem thêm ${landmarks.length - 4} điểm trường / KCN`}
              </button>
            )}

            {/* Fine-grained distance pills */}
            <div className="mt-3 flex items-center gap-1.5">
              {[1000, 2000].map((meters) => (
                <button
                  key={meters}
                  type="button"
                  onClick={() =>
                    updateFilters({
                      maxDistance: filters.maxDistance === meters ? null : meters,
                    })
                  }
                  className={`flex-1 h-7 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    filters.maxDistance === meters
                      ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] hover:border-[#CBD5E1]'
                  }`}
                >
                  Bán kính &lt; {meters / 1000}km
                </button>
              ))}
            </div>
          </div>

          {/* Mức giá thuê (2x2 Button Grid) */}
          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold text-[#0F172A]">
                Mức giá thuê
              </h3>
              <span className="text-xs font-medium text-[#475569]">VNĐ/tháng</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {PRICE_OPTIONS.map((opt) => {
                const active = filters.priceRanges.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => togglePrice(opt.key)}
                    className={`h-9 px-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0F766E] border-[#0F766E] text-white shadow-2xs'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:border-[#0F766E]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => updateFilters({ priceRanges: [] })}
                className={`h-9 px-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  filters.priceRanges.length === 0
                    ? 'bg-[#0F766E] border-[#0F766E] text-white shadow-2xs'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:border-[#0F766E]/50'
                }`}
              >
                Tất cả mức giá
              </button>
            </div>
          </div>

          {/* Diện tích tối thiểu */}
          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold text-[#0F172A]">Diện tích tối thiểu</h3>
              <span className="text-xs font-medium text-[#475569]">m²</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {AREA_OPTIONS.map((opt) => {
                const active = (filters.minArea ?? null) === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => updateFilters({ minArea: opt.value })}
                    className={`h-8 px-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0F766E] border-[#0F766E] text-white shadow-2xs'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:border-[#0F766E]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tiện ích & Lối sống */}
          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <h3 className="text-xs font-bold text-[#0F172A] mb-2.5">
              Tiện ích &amp; Lối sống
            </h3>
            <div className="space-y-2">
              {filterableAmenities.map((am) => {
                const Icon = getAmenityIcon(am.code);
                return (
                  <label
                    key={am.amenityId}
                    className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer hover:text-[#0F172A]"
                  >
                    <input
                      type="checkbox"
                      checked={filters.amenityCodes.includes(am.code)}
                      onChange={() => toggleAmenity(am.code)}
                      className="w-4 h-4 rounded border-[#CBD5E1] accent-[#0F766E] shrink-0"
                    />
                    <Icon className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span className="font-medium truncate">{am.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Bottom Apply CTA */}
          <button
            type="button"
            onClick={applyAndScrollToResults}
            className="mt-5 w-full h-10 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>
              {activeChips.length > 0 ? `Áp dụng ${activeChips.length} bộ lọc` : 'Xem kết quả lọc'}
            </span>
          </button>
        </aside>

        {/* Main Content Area */}
        <div id="directory-results" className="flex-1 min-w-0 w-full">
          {/* Quick Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-2">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.label}
                type="button"
                onClick={() => updateFilters({ categoryTag: tab.key })}
                className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  filters.categoryTag === tab.key
                    ? 'bg-[#0F766E] border-[#0F766E] text-white'
                    : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#0F766E]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Results Header Card */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 mb-5 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-lg sm:text-[21px] font-extrabold text-[#0F172A] tracking-tight">
                  Danh sách phòng trọ khu vực {selectedAreaHeading}
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm text-[#64748B]">
                  Hiển thị <strong className="text-[#0F172A]">{totalCount}</strong> phòng phù hợp theo yêu cầu của bạn
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={filters.sort}
                  onChange={(e) =>
                    updateFilters({ sort: e.target.value as DirectoryFilters['sort'] })
                  }
                  aria-label="Sắp xếp phòng"
                  className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs sm:text-sm font-semibold text-[#0F172A] outline-none focus:border-[#0F766E] cursor-pointer"
                >
                  <option value="updated_desc">Mới nhất</option>
                  <option value="price_asc">Giá thấp đến cao</option>
                  <option value="price_desc">Giá cao đến thấp</option>
                  <option value="distance_asc">Gần trường/KCN nhất</option>
                </select>

                {/* Grid / List View Switcher (flat non-nested buttons) */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Hiển thị dạng lưới"
                    title="Dạng lưới"
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-[#0F766E] border-[#0F766E] text-white'
                        : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:border-[#0F766E]'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="Hiển thị dạng danh sách"
                    title="Dạng danh sách"
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-[#0F766E] border-[#0F766E] text-white'
                        : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:border-[#0F766E]'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Filter Chips */}
            <div className="mt-3.5 pt-3.5 border-t border-[#F1F5F9] flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#64748B] font-medium">Đang lọc:</span>
              {activeChips.length === 0 ? (
                <span className="text-xs font-medium text-[#475569]">Tất cả phòng hệ thống</span>
              ) : (
                activeChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F0FDFA] border border-[#99F6E4] text-xs font-semibold text-[#0F766E] hover:bg-[#CCFBF1] transition-colors cursor-pointer"
                  >
                    <span>{chip.label}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setQuickAddOpen((p) => !p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-xs font-bold text-[#004EC4] transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Thêm tiêu chí</span>
                </button>

                {quickAddOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setQuickAddOpen(false)} />
                    <div className="absolute left-0 mt-2 w-72 sm:w-80 rounded-2xl bg-white border border-[#E2E8F0] shadow-md p-3.5 z-30 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-[#0F172A]">Chọn nhanh tiêu chí lọc</span>
                        <button
                          type="button"
                          onClick={() => setQuickAddOpen(false)}
                          className="p-1 text-[#475569] hover:text-[#334155] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateFilters({ onlyAvailable: !filters.onlyAvailable })}
                          className={`px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                            filters.onlyAvailable
                              ? 'bg-[#15803D] border-[#15803D] text-white'
                              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                          }`}
                        >
                          Chỉ phòng còn trống
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateFilters({
                              maxDistance: filters.maxDistance === 1000 ? null : 1000,
                            })
                          }
                          className={`px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                            filters.maxDistance === 1000
                              ? 'bg-[#0F766E] border-[#0F766E] text-white'
                              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                          }`}
                        >
                          Bán kính &lt; 1km
                        </button>
                        {PRICE_OPTIONS.map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => togglePrice(opt.key)}
                            className={`px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                              filters.priceRanges.includes(opt.key)
                                ? 'bg-[#0F766E] border-[#0F766E] text-white'
                                : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                        {filterableAmenities.map((am) => (
                          <button
                            key={am.amenityId}
                            type="button"
                            onClick={() => toggleAmenity(am.code)}
                            className={`px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                              filters.amenityCodes.includes(am.code)
                                ? 'bg-[#0F766E] border-[#0F766E] text-white'
                                : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                            }`}
                          >
                            {am.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {activeChips.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPage(1);
                    onResetFilters();
                  }}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#DC2626] ml-auto cursor-pointer"
                >
                  Xóa tất cả
                </button>
              )}
            </div>
          </div>

          {/* Room Grid or List */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-2xl border border-[#E2E8F0] h-[360px] p-4"
                >
                  <div className="aspect-[16/10] bg-slate-200 rounded-lg" />
                  <div className="mt-4 h-4 bg-slate-200 rounded w-3/4" />
                  <div className="mt-2 h-4 bg-slate-200 rounded w-1/2" />
                  <div className="mt-6 h-10 bg-slate-200 rounded-lg" />
                </div>
              ))}
            </div>
          ) : pagedRooms.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center">
              <p className="text-base font-bold text-[#0F172A]">
                Chưa tìm thấy phòng phù hợp với bộ lọc hiện tại
              </p>
              <p className="mt-1.5 text-sm text-[#64748B]">
                Thử bỏ bớt điều kiện khoảng cách hoặc tắt chế độ chỉ hiện phòng trống để xem thêm.
              </p>
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  onResetFilters();
                }}
                className="mt-4 h-10 px-5 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-sm font-semibold cursor-pointer"
              >
                Xem toàn bộ phòng trọ
              </button>
            </div>
          ) : (
            <>
              <h2 className="sr-only">Danh sách phòng phù hợp</h2>
              <div
                className={
                  viewMode === 'list'
                    ? 'space-y-4'
                    : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5'
                }
              >
                {pagedRooms.map((room) => (
                  <RoomCard
                    key={room.roomId}
                    room={room}
                    layout={viewMode}
                    onOpenDetail={onOpenDetail}
                    onQuickZalo={onQuickZalo}
                    onToggleSave={onToggleSave}
                    compareSelected={compareIds.includes(room.roomId)}
                    onToggleCompare={onToggleCompare}
                  />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white rounded-xl border border-[#E2E8F0] px-4 py-3">
                  <span className="text-xs sm:text-sm text-[#64748B]">
                    Hiển thị{' '}
                    <strong className="text-[#0F172A]">
                      {(currentPage - 1) * PAGE_SIZE + 1}–
                      {Math.min(currentPage * PAGE_SIZE, rooms.length)}
                    </strong>{' '}
                    trong tổng số <strong className="text-[#0F172A]">{rooms.length}</strong> phòng
                  </span>

                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => goToPage(Math.max(1, currentPage - 1))}
                      className="h-9 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer inline-flex items-center"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    {Array.from({ length: totalPages }).map((_, idx) => {
                      const pageNum = idx + 1;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => goToPage(pageNum)}
                          className={`w-9 h-9 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                            pageNum === currentPage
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
                      disabled={currentPage >= totalPages}
                      onClick={() => goToPage(Math.min(totalPages, currentPage + 1))}
                      className="h-9 px-2.5 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer inline-flex items-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
