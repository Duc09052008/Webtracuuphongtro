import { ChevronLeft, ChevronRight, Home, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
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
  onToggleSave: (room: Room) => void;
  compareIds?: number[];
  onToggleCompare?: (room: Room) => void;
}

const PRICE_OPTIONS: { key: PriceRangeKey; label: string }[] = [
  { key: 'under_1_5', label: 'Dưới 1.5 triệu' },
  { key: '1_5_to_2_2', label: '1.5 - 2.2 triệu' },
  { key: 'over_2_2', label: 'Trên 2.2 triệu' },
];

const DISTANCE_OPTIONS: { meters: number; label: string }[] = [
  { meters: 1000, label: 'Cách trường/KCN < 1km' },
  { meters: 2000, label: 'Cách trường/KCN < 2km' },
];

const CATEGORY_TABS: { key: CategoryTagKey; label: string }[] = [
  { key: '', label: 'Tất cả' },
  { key: 'mezzanine', label: 'Có gác lửng' },
  { key: 'budget', label: 'Giá rẻ sinh viên' },
  { key: 'industrial', label: 'Gần KCN đi làm ca' },
  { key: 'today', label: 'Mới cập nhật 24h' },
];

const PAGE_SIZE = 6;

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
  const [showAllWards, setShowAllWards] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const featuredWards = useMemo(
    () => (showAllWards ? wards : wards.filter((w) => w.isFilterFeatured)),
    [wards, showAllWards]
  );

  const filterableAmenities = useMemo(
    () => amenities.filter((a) => a.isFilterable),
    [amenities]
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
        onRemove: () => updateFilters({ landmarkId: null }),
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
      label: filters.maxDistance === 1000 ? '< 1km' : '< 2km',
      onRemove: () => updateFilters({ maxDistance: null }),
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

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-6 pb-14">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-sm text-[#64748B] mb-5">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1 hover:text-[#0F766E] font-medium cursor-pointer"
        >
          <Home className="w-3.5 h-3.5" />
          <span>Trang chủ</span>
        </button>
        <span>&gt;</span>
        <span className="text-[#0F172A] font-semibold">Danh sách phòng trọ Đồng Nai &amp; Vùng lân cận</span>
      </nav>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Sidebar (25%) */}
        <div className="w-full lg:hidden">
          <button
            type="button"
            onClick={() => setShowMobileFilters((p) => !p)}
            className="w-full h-11 px-4 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-between text-sm font-bold text-[#0F172A] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#0F766E]" />
              <span>Bộ lọc khu vực &amp; giá {activeChips.length > 0 ? `(${activeChips.length} đang chọn)` : ''}</span>
            </span>
            <span className="text-xs text-[#0F766E]">{showMobileFilters ? 'Thu gọn' : 'Mở bộ lọc'}</span>
          </button>
        </div>
        <aside className={`${showMobileFilters ? 'block' : 'hidden'} lg:block w-full lg:w-[280px] shrink-0 bg-white rounded-xl border border-[#E2E8F0] p-5 lg:sticky lg:top-[88px]`}>
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#0F766E]" />
              <h2 className="text-[15px] font-bold text-[#0F172A]">Bộ lọc khu vực</h2>
            </div>
            {activeChips.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  onResetFilters();
                }}
                className="text-xs font-semibold text-[#0F766E] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Đặt lại
              </button>
            )}
          </div>

          <div className="mt-4 p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-bold text-[#14532D]">Chỉ hiện phòng còn trống</div>
              <div className="text-[11px] text-[#15803D]">Ẩn phòng đã nhận cọc</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={filters.onlyAvailable}
              onClick={() => updateFilters({ onlyAvailable: !filters.onlyAvailable })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                filters.onlyAvailable ? 'bg-[#16A34A]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                  filters.onlyAvailable ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-2.5">
              Điểm mốc ĐH / KCN
            </h3>
            <select
              value={filters.landmarkId ?? ''}
              onChange={(e) =>
                updateFilters({ landmarkId: e.target.value ? Number(e.target.value) : null })
              }
              className="w-full h-9 px-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#0F172A] outline-none focus:border-[#0F766E]"
            >
              <option value="">Tất cả trường ĐH &amp; KCN</option>
              {landmarks.map((lm) => (
                <option key={lm.landmarkId} value={lm.landmarkId}>
                  {lm.name} ({lm.availableCount} trống)
                </option>
              ))}
            </select>
          </div>

          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-2.5">
              Khu vực / Phường
            </h3>
            <div className="space-y-2">
              {featuredWards.map((ward) => (
                <label
                  key={ward.wardId}
                  className="flex items-center justify-between gap-2 text-sm text-[#334155] cursor-pointer hover:text-[#0F172A]"
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={filters.wardIds.includes(ward.wardId)}
                      onChange={() => toggleWard(ward.wardId)}
                      className="w-4 h-4 rounded border-[#CBD5E1] accent-[#0F766E]"
                    />
                    <span className="font-medium">{ward.name}</span>
                  </span>
                  <span className="text-xs text-[#94A3B8]">{ward.roomCount}</span>
                </label>
              ))}
            </div>
            {wards.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllWards((p) => !p)}
                className="mt-2 text-xs font-semibold text-[#0F766E] hover:underline cursor-pointer"
              >
                {showAllWards ? 'Thu gọn khu vực' : `Xem tất cả ${wards.length} khu vực / phường`}
              </button>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-2.5">
              Khoảng cách
            </h3>
            <div className="space-y-2">
              {DISTANCE_OPTIONS.map((opt) => (
                <label
                  key={opt.meters}
                  className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer hover:text-[#0F172A]"
                >
                  <input
                    type="checkbox"
                    checked={filters.maxDistance === opt.meters}
                    onChange={() =>
                      updateFilters({
                        maxDistance: filters.maxDistance === opt.meters ? null : opt.meters,
                      })
                    }
                    className="w-4 h-4 rounded border-[#CBD5E1] accent-[#0F766E]"
                  />
                  <span className="font-medium">{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-2.5">
              Khoảng giá tham khảo
            </h3>
            <div className="space-y-2">
              {PRICE_OPTIONS.map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer hover:text-[#0F172A]"
                >
                  <input
                    type="checkbox"
                    checked={filters.priceRanges.includes(opt.key)}
                    onChange={() => togglePrice(opt.key)}
                    className="w-4 h-4 rounded border-[#CBD5E1] accent-[#0F766E]"
                  />
                  <span className="font-medium">{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#F1F5F9]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-2.5">
              Tiện ích cơ bản
            </h3>
            <div className="space-y-2">
              {filterableAmenities.map((am) => (
                <label
                  key={am.amenityId}
                  className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer hover:text-[#0F172A]"
                >
                  <input
                    type="checkbox"
                    checked={filters.amenityCodes.includes(am.code)}
                    onChange={() => toggleAmenity(am.code)}
                    className="w-4 h-4 rounded border-[#CBD5E1] accent-[#0F766E]"
                  />
                  <span className="font-medium">{am.label}</span>
                </label>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Content Area (75%) */}
        <div className="flex-1 min-w-0 w-full">
          {/* Quick Category Pills (Muaban.net style) */}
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

          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 sm:p-5 mb-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-lg sm:text-xl font-extrabold text-[#0F172A] tracking-tight">
                    Danh sách phòng trọ Đồng Nai &amp; Vùng lân cận
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1]">
                    {totalCount} phòng
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {filters.onlyAvailable
                    ? 'Đang lọc hiển thị các phòng còn trống thực tế'
                    : 'Hiển thị đầy đủ trạng thái phòng xác thực từ chủ trọ'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => updateFilters({ onlyAvailable: !filters.onlyAvailable })}
                  className={`h-9 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    filters.onlyAvailable
                      ? 'bg-[#16A34A] border-[#16A34A] text-white'
                      : 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#16A34A] hover:text-[#16A34A]'
                  }`}
                >
                  {filters.onlyAvailable ? '✓ Đang lọc còn trống' : 'Chỉ xem còn trống'}
                </button>
                <span className="text-xs font-medium text-[#64748B]">Sắp xếp:</span>
                <select
                  value={filters.sort}
                  onChange={(e) =>
                    updateFilters({ sort: e.target.value as DirectoryFilters['sort'] })
                  }
                  className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-sm font-semibold text-[#0F172A] outline-none focus:border-[#0F766E] cursor-pointer"
                >
                  <option value="updated_desc">Mới cập nhật</option>
                  <option value="price_asc">Giá thấp đến cao</option>
                  <option value="price_desc">Giá cao đến thấp</option>
                  <option value="distance_asc">Gần trường/KCN nhất</option>
                </select>
              </div>
            </div>

            {activeChips.length > 0 && (
              <div className="mt-3.5 pt-3.5 border-t border-[#F1F5F9] flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#64748B] font-medium">Đang lọc:</span>
                {activeChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F0FDFA] border border-[#99F6E4] text-xs font-semibold text-[#0F766E] hover:bg-[#CCFBF1] transition-colors cursor-pointer"
                  >
                    <span>{chip.label}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setPage(1);
                    onResetFilters();
                  }}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#DC2626] ml-1 cursor-pointer"
                >
                  Xóa bộ lọc
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-xl border border-[#E2E8F0] h-[360px] animate-pulse p-4"
                >
                  <div className="aspect-[16/10] bg-slate-200 rounded-lg" />
                  <div className="mt-4 h-4 bg-slate-200 rounded w-3/4" />
                  <div className="mt-2 h-4 bg-slate-200 rounded w-1/2" />
                  <div className="mt-6 h-10 bg-slate-200 rounded-lg" />
                </div>
              ))}
            </div>
          ) : pagedRooms.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-12 text-center">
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
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {pagedRooms.map((room) => (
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
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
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
                          onClick={() => setPage(pageNum)}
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
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
