import { ArrowLeft, Bookmark, History, Home } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchCustomerInquiries, fetchSavedRooms } from '../../api';
import { RoomCard } from '../../components/RoomCard';
import type { CustomerInquiryItem, Room } from '../../types';
import { formatMoney, formatPriceVnd, formatRelativeTime } from '../../utils/format';

interface SavedRoomsPageProps {
  onNavigateHome: () => void;
  onNavigateDirectory: () => void;
  onOpenDetail: (room: Room) => void;
  onQuickZalo: (room: Room) => void;
  onToggleSave: (room: Room) => Promise<void>;
}

export function SavedRoomsPage({
  onNavigateHome,
  onNavigateDirectory,
  onOpenDetail,
  onQuickZalo,
  onToggleSave,
}: SavedRoomsPageProps) {
  const [savedRooms, setSavedRooms] = useState<Room[]>([]);
  const [inquiries, setInquiries] = useState<CustomerInquiryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, iRes] = await Promise.all([fetchSavedRooms(), fetchCustomerInquiries()]);
      setSavedRooms(sRes.items);
      setInquiries(iRes.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUnsave = async (room: Room) => {
    await onToggleSave(room);
    setSavedRooms((prev) => prev.filter((r) => r.roomId !== room.roomId));
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-6 pb-16 space-y-8">
      <div className="flex items-center justify-between">
        <nav className="flex items-center gap-2 text-xs sm:text-sm text-[#64748B]">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1 hover:text-[#0F766E] font-medium cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Trang chủ</span>
          </button>
          <span>&gt;</span>
          <span className="text-[#0F172A] font-bold">Không gian Khách thuê</span>
        </nav>

        <button
          type="button"
          onClick={onNavigateDirectory}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Tìm thêm phòng</span>
        </button>
      </div>

      {/* Saved Rooms */}
      <section>
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-9 h-9 rounded-lg bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center">
            <Bookmark className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Phòng trọ bạn đã lưu · {savedRooms.length}
            </h1>
            <p className="text-xs text-[#64748B]">
              Theo dõi trạng thái Còn trống / Đã nhận cọc theo thời gian thực để không mất công đi xem
            </p>
          </div>
        </div>

        {loading ? (
          <div className="h-56 rounded-2xl bg-slate-200 animate-pulse" />
        ) : savedRooms.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center">
            <p className="text-sm font-bold text-[#0F172A]">Bạn chưa lưu phòng trọ nào</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Bấm biểu tượng trái tim trên bất kỳ thẻ phòng nào để lưu so sánh nhanh.
            </p>
            <button
              type="button"
              onClick={onNavigateDirectory}
              className="mt-4 h-10 px-5 rounded-lg bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
            >
              Khám phá danh sách phòng
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {savedRooms.map((room) => (
              <RoomCard
                key={room.roomId}
                room={room}
                onOpenDetail={onOpenDetail}
                onQuickZalo={onQuickZalo}
                onToggleSave={handleUnsave}
              />
            ))}
          </div>
        )}
      </section>

      {/* Zalo Inquiry History */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <History className="w-5 h-5 text-[#0068FF]" />
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Lịch sử kết nối tư vấn Zalo · {inquiries.length}
            </h2>
            <p className="text-xs text-[#64748B]">
              Lưu lại các phòng bạn đã mở Zalo hỏi lịch xem &amp; mức tổng chi phí đã ước tính
            </p>
          </div>
        </div>

        {inquiries.length === 0 ? (
          <p className="text-xs text-[#64748B]">Chưa có lượt liên hệ Zalo nào được ghi nhận.</p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {inquiries.map((inq) => (
              <div key={inq.inquiryId} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-extrabold text-[#0F172A] mr-2">{inq.roomCode}</span>
                  <span className="font-medium text-[#334155]">{inq.title}</span>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    {inq.wardName} • Giá gốc {formatPriceVnd(inq.monthlyPrice)}
                    {inq.estimatedMonthlyTotal
                      ? ` • Dự toán trọn gói ~${formatMoney(inq.estimatedMonthlyTotal)}/tháng`
                      : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                      inq.status === 'AVAILABLE'
                        ? 'bg-[#DCFCE7] text-[#15803D]'
                        : 'bg-[#FEE2E2] text-[#B91C1C]'
                    }`}
                  >
                    {inq.status === 'AVAILABLE' ? 'Còn trống' : 'Đã nhận cọc'}
                  </span>
                  <span className="text-xs text-[#94A3B8]">{formatRelativeTime(inq.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
