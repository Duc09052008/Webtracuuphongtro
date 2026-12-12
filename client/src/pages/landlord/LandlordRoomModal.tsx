import { Building2, Calculator, Check, ChevronRight, ImagePlus, MapPin, Sparkles, Star, Trash2, Upload, X } from 'lucide-react';
import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Amenity, Landmark, Room, RoomImageInput, UpsertRoomPayload, Ward } from '../../types';
import { formatMoney, validateRoomPayload } from '../../utils/format';

interface OwnerOption {
  userId: number;
  fullName: string;
  zaloPhone?: string | null;
  phone?: string;
  role: string;
}

interface LandlordRoomModalProps {
  editingRoom: Room | null;
  wards: Ward[];
  landmarks: Landmark[];
  amenities: Amenity[];
  defaultZaloPhone?: string | null;
  defaultContactName?: string;
  suggestedRoomCode?: string;
  ownerOptions?: OwnerOption[];
  onClose: () => void;
  onSave: (payload: UpsertRoomPayload, editingRoomId?: number) => Promise<void>;
}

type FormStep = 'basic' | 'pricing' | 'media' | 'contact';

const PRESET_ROOM_IMAGES: { url: string; caption: string }[] = [
  { url: './images/rooms/room-set-1-main.png', caption: 'Phòng ban công gác gỗ thoáng sáng' },
  { url: './images/rooms/room-set-2-main.png', caption: 'Phòng sinh viên giường gỗ & bàn học' },
  { url: './images/rooms/room-set-3-main.jpg', caption: 'Studio ban công rèm trắng có máy lạnh' },
  { url: './images/rooms/room-set-4-main.jpg', caption: 'Phòng gác lửng cầu thang sắt hiện đại' },
  { url: './images/rooms/room-set-5-main.jpg', caption: 'Phòng tầng trệt cửa sổ thoáng cho sinh viên' },
  { url: './images/rooms/room-set-6-main.jpg', caption: 'Phòng studio có bếp gọn & ban công' },
  { url: './images/rooms/room-set-1-loft.png', caption: 'Khu vực gác lửng sạch sẽ' },
  { url: './images/rooms/room-set-2-kitchen.jpg', caption: 'Kệ bếp nấu ăn riêng biệt' },
  { url: './images/rooms/room-common-wc.png', caption: 'Nhà vệ sinh khép kín sạch sẽ' },
  { url: './images/rooms/room-common-parking.png', caption: 'Khu vực để xe có mái che & camera' },
];

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được file ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File ảnh không hợp lệ'));
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function LandlordRoomModal({
  editingRoom,
  wards,
  landmarks,
  amenities,
  defaultZaloPhone,
  defaultContactName,
  suggestedRoomCode,
  ownerOptions,
  onClose,
  onSave,
}: LandlordRoomModalProps) {
  const [step, setStep] = useState<FormStep>('basic');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formState, setFormState] = useState<UpsertRoomPayload>(() =>
    editingRoom
      ? {
          roomCode: editingRoom.roomCode,
          title: editingRoom.title,
          address: editingRoom.address,
          wardId: editingRoom.wardId,
          primaryLandmarkId: editingRoom.primaryLandmarkId,
          distanceMeters: editingRoom.distanceMeters,
          secondaryDistanceText: editingRoom.secondaryDistanceText ?? '',
          monthlyPrice: editingRoom.monthlyPrice,
          electricityPrice: editingRoom.electricityPrice,
          waterPrice: editingRoom.waterPrice,
          waterBillingType: editingRoom.waterBillingType,
          wifiFee: editingRoom.wifiFee,
          garbageFee: editingRoom.garbageFee,
          parkingFee: editingRoom.parkingFee,
          showDetailedFees: editingRoom.showDetailedFees ?? true,
          depositAmount: editingRoom.depositAmount,
          noticeDays: editingRoom.noticeDays,
          areaSqm: editingRoom.areaSqm,
          status: editingRoom.status,
          description: editingRoom.description,
          zaloPhone: editingRoom.zaloPhone,
          contactName: editingRoom.contactName,
          amenityIds: editingRoom.amenities.map((a) => a.amenityId),
          ownerUserId: editingRoom.ownerUserId,
          images: editingRoom.images.map((im) => ({
            imageUrl: im.imageUrl,
            caption: im.caption ?? '',
            isPrimary: im.isPrimary,
          })),
        }
      : {
          roomCode: suggestedRoomCode || '#P138',
          title: '',
          address: '',
          wardId: wards[2]?.wardId ?? wards[0]?.wardId ?? 1,
          primaryLandmarkId: landmarks[2]?.landmarkId ?? landmarks[0]?.landmarkId ?? 1,
          distanceMeters: 800,
          secondaryDistanceText: '',
          monthlyPrice: 1800000,
          electricityPrice: 3500,
          waterPrice: 15000,
          waterBillingType: 'PER_CUBIC',
          wifiFee: 50000,
          garbageFee: 30000,
          parkingFee: 0,
          showDetailedFees: true,
          depositAmount: 1800000,
          noticeDays: 30,
          areaSqm: 20,
          status: 'AVAILABLE',
          description: '',
          zaloPhone: defaultZaloPhone && defaultZaloPhone !== '0901002026' ? defaultZaloPhone : '',
          contactName: defaultContactName || 'Điều phối Nexus (Pilot)',
          amenityIds: amenities.slice(0, 5).map((a) => a.amenityId),
          ownerUserId: ownerOptions?.[0]?.userId,
          images: [],
        }
  );
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newImageCaption, setNewImageCaption] = useState('');

  const handleUploadFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 6);
    if (files.length === 0) return;
    try {
      const encoded = await Promise.all(files.map(compressImageFileToDataUrl));
      setFormState((prev) => {
        const current = prev.images ?? [];
        const appended: RoomImageInput[] = encoded.map((url, idx) => ({
          imageUrl: url,
          caption: files[idx].name.replace(/\.[^/.]+$/, ''),
          isPrimary: current.length === 0 && idx === 0,
        }));
        return { ...prev, images: [...current, ...appended].slice(0, 12) };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi tải ảnh lên');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) return;
    setFormState((prev) => {
      const current = prev.images ?? [];
      return {
        ...prev,
        images: [
          ...current,
          {
            imageUrl: trimmed,
            caption: newImageCaption.trim() || `Ảnh phòng ${prev.roomCode} #${current.length + 1}`,
            isPrimary: current.length === 0,
          },
        ].slice(0, 12),
      };
    });
    setNewImageUrl('');
    setNewImageCaption('');
  };

  const handleSetPrimaryImage = (idx: number) => {
    setFormState((prev) => ({
      ...prev,
      images: (prev.images ?? []).map((im, i) => ({ ...im, isPrimary: i === idx })),
    }));
  };

  const handleRemoveImage = (idx: number) => {
    setFormState((prev) => {
      const filtered = (prev.images ?? []).filter((_, i) => i !== idx);
      if (filtered.length > 0 && !filtered.some((im) => im.isPrimary)) {
        filtered[0] = { ...filtered[0], isPrimary: true };
      }
      return { ...prev, images: filtered };
    });
  };

  const toggleAmenity = (amenityId: number) => {
    setFormState((prev) => ({
      ...prev,
      amenityIds: prev.amenityIds.includes(amenityId)
        ? prev.amenityIds.filter((id) => id !== amenityId)
        : [...prev.amenityIds, amenityId],
    }));
  };

  const selectedWard = wards.find((w) => w.wardId === formState.wardId);
  const selectedLandmark = landmarks.find((l) => l.landmarkId === formState.primaryLandmarkId);
  const selectedLandmarkWard = wards.find((w) => w.wardId === selectedLandmark?.wardId);

  const groupedLandmarks = useMemo(() => {
    const sameArea = landmarks.filter((lm) => {
      const lmWard = wards.find((w) => w.wardId === lm.wardId);
      return lm.wardId === formState.wardId || (selectedWard && lmWard?.district === selectedWard.district);
    });
    const sameIds = new Set(sameArea.map((l) => l.landmarkId));
    const others = landmarks.filter((lm) => !sameIds.has(lm.landmarkId));
    return { sameArea, others };
  }, [landmarks, wards, formState.wardId, selectedWard]);

  const districtMismatchWarning =
    selectedWard &&
    selectedLandmarkWard &&
    selectedWard.district !== selectedLandmarkWard.district &&
    formState.distanceMeters < 3000
      ? `"${selectedWard.name}" khác khu vực với "${selectedLandmark?.shortName}". Hãy kiểm tra lại khoảng cách.`
      : null;

  const depositExceedsWarning =
    formState.depositAmount > formState.monthlyPrice * 2
      ? `Tiền cọc vượt quá 2 tháng thuê (${formatMoney(formState.monthlyPrice * 2)}).`
      : formState.depositAmount > 0 && formState.depositAmount < 300000
      ? 'Tiền cọc tối thiểu 300.000đ hoặc 0đ.'
      : null;

  const handleWardChange = (nextWardId: number) => {
    const wardObj = wards.find((w) => w.wardId === nextWardId);
    const matchingLm =
      landmarks.find((l) => l.wardId === nextWardId) ||
      landmarks.find((l) => {
        const lw = wards.find((w) => w.wardId === l.wardId);
        return wardObj && lw?.district === wardObj.district;
      });
    setFormState((prev) => ({
      ...prev,
      wardId: nextWardId,
      primaryLandmarkId: matchingLm ? matchingLm.landmarkId : prev.primaryLandmarkId,
    }));
  };

  const handleLandmarkChange = (nextLandmarkId: number) => {
    const lm = landmarks.find((l) => l.landmarkId === nextLandmarkId);
    setFormState((prev) => ({
      ...prev,
      primaryLandmarkId: nextLandmarkId,
      wardId: lm ? lm.wardId : prev.wardId,
    }));
  };

  const handleWaterBillingTypeChange = (nextType: 'PER_CUBIC' | 'PER_PERSON') => {
    setFormState((prev) => {
      let nextPrice = prev.waterPrice;
      if (nextType === 'PER_PERSON' && prev.waterPrice > 0 && prev.waterPrice < 30000) {
        nextPrice = 80000;
      } else if (nextType === 'PER_CUBIC' && prev.waterPrice > 45000) {
        nextPrice = 15000;
      }
      return { ...prev, waterBillingType: nextType, waterPrice: nextPrice };
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const validationErr = validateRoomPayload(formState);
    if (validationErr) {
      setError(validationErr);
      if (validationErr.includes('Tiêu đề') || validationErr.includes('Mã phòng') || validationErr.includes('Khoảng cách') || validationErr.includes('Diện tích')) {
        setStep('basic');
      } else if (validationErr.includes('Zalo')) {
        setStep('contact');
      } else {
        setStep('pricing');
      }
      return;
    }
    setSaving(true);
    try {
      await onSave(formState, editingRoom?.roomId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi lưu thông tin phòng');
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: FormStep; label: string; icon: typeof MapPin }[] = [
    { id: 'basic', label: '1. Cơ bản', icon: MapPin },
    { id: 'pricing', label: '2. Giá & Cọc', icon: Calculator },
    { id: 'media', label: `3. Ảnh (${formState.images?.length ?? 0})`, icon: ImagePlus },
    { id: 'contact', label: '4. Tiện ích', icon: Sparkles },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-[#CBD5E1] shadow-lg w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Modal Header + Flat Step Tabs */}
        <div className="px-6 sm:px-7 pt-6 pb-3 bg-white shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                {editingRoom && editingRoom.roomId > 0
                  ? `Cập nhật phòng ${editingRoom.roomCode}`
                  : editingRoom
                  ? `Nhân bản phòng mới (${editingRoom.roomCode})`
                  : 'Thêm phòng trọ mới'}
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                Nhập thông tin chuẩn xác để đồng bộ bảng dự toán &amp; kết nối Zalo
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-slate-100 text-[#475569] cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = step === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStep(t.id)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="mx-6 sm:mx-7 h-px bg-[#E2E8F0] shrink-0" />

        {/* Clean Scrollable Body */}
        <div className="px-6 sm:px-7 py-6 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-semibold text-[#B91C1C]">
              {error}
            </div>
          )}

          {step === 'basic' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    Mã phòng <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.roomCode}
                    onChange={(e) => setFormState({ ...formState, roomCode: e.target.value })}
                    placeholder="#P138"
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm font-bold"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    Tiêu đề tin phòng <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.title}
                    onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                    placeholder="VD: Phòng trọ gác lửng thoáng mát gần KCN Amata"
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">Khu vực / Phường</label>
                  <select
                    value={formState.wardId}
                    onChange={(e) => handleWardChange(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm bg-white"
                  >
                    {wards.map((w) => (
                      <option key={w.wardId} value={w.wardId}>
                        {w.name} ({w.district})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">Điểm mốc gần nhất</label>
                  <select
                    value={formState.primaryLandmarkId}
                    onChange={(e) => handleLandmarkChange(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm bg-white"
                  >
                    {groupedLandmarks.sameArea.length > 0 && (
                      <optgroup label="Điểm mốc thuộc khu vực đã chọn">
                        {groupedLandmarks.sameArea.map((lm) => (
                          <option key={lm.landmarkId} value={lm.landmarkId}>
                            {lm.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {groupedLandmarks.others.length > 0 && (
                      <optgroup label="Điểm mốc khu vực khác">
                        {groupedLandmarks.others.map((lm) => (
                          <option key={lm.landmarkId} value={lm.landmarkId}>
                            {lm.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {districtMismatchWarning && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                  ⚠ {districtMismatchWarning}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">Khoảng cách (m)</label>
                  <input
                    type="number"
                    min={50}
                    max={15000}
                    step={50}
                    required
                    value={formState.distanceMeters}
                    onChange={(e) =>
                      setFormState({ ...formState, distanceMeters: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">Diện tích (m²)</label>
                  <input
                    type="number"
                    min={10}
                    max={80}
                    step={0.5}
                    required
                    value={formState.areaSqm}
                    onChange={(e) => setFormState({ ...formState, areaSqm: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">Trạng thái phòng</label>
                  <div className="grid grid-cols-2 gap-1.5 h-10">
                    <button
                      type="button"
                      onClick={() => setFormState({ ...formState, status: 'AVAILABLE' })}
                      className={`rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        formState.status === 'AVAILABLE'
                          ? 'bg-[#15803D] border-[#15803D] text-white'
                          : 'bg-white border-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      Còn trống
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormState({ ...formState, status: 'BOOKED' })}
                      className={`rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        formState.status === 'BOOKED'
                          ? 'bg-[#DC2626] border-[#DC2626] text-white'
                          : 'bg-white border-[#E2E8F0] text-[#475569]'
                      }`}
                    >
                      Đã cọc
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1.5">Địa chỉ chi tiết</label>
                <input
                  type="text"
                  value={formState.address}
                  onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                  placeholder="VD: Hẻm 118 Đồng Khởi nối dài, P. Long Bình, TP. Biên Hòa"
                  className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                />
              </div>

              {ownerOptions && ownerOptions.length > 0 && (
                <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E] shrink-0">
                    <Building2 className="w-4 h-4" />
                    <span>Chủ sở hữu phòng:</span>
                  </div>
                  <select
                    value={formState.ownerUserId ?? ''}
                    onChange={(e) => {
                      const chosenId = Number(e.target.value);
                      const chosen = ownerOptions.find((o) => o.userId === chosenId);
                      setFormState((prev) => ({
                        ...prev,
                        ownerUserId: chosenId,
                        ...(editingRoom
                          ? {}
                          : {
                              contactName: chosen?.fullName || prev.contactName,
                              zaloPhone: chosen?.zaloPhone || chosen?.phone || prev.zaloPhone,
                            }),
                      }));
                    }}
                    className="flex-1 h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white outline-none text-xs font-semibold text-[#0F172A]"
                  >
                    {ownerOptions.map((opt) => (
                      <option key={opt.userId} value={opt.userId}>
                        {opt.fullName} ({opt.role === 'ADMIN' ? 'Admin' : 'Chủ trọ'})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {step === 'pricing' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    Giá thuê (VNĐ/tháng)
                  </label>
                  <input
                    type="number"
                    min={800000}
                    max={15000000}
                    step={50000}
                    required
                    value={formState.monthlyPrice}
                    onChange={(e) =>
                      setFormState({ ...formState, monthlyPrice: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] focus:border-[#0F766E] outline-none text-sm font-bold text-[#0F766E]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    Tiền cọc giữ phòng (VNĐ)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={formState.monthlyPrice * 2}
                    step={100000}
                    value={formState.depositAmount}
                    onChange={(e) =>
                      setFormState({ ...formState, depositAmount: Number(e.target.value) })
                    }
                    className={`w-full h-10 px-3 rounded-xl border outline-none text-sm font-bold ${
                      depositExceedsWarning
                        ? 'border-[#DC2626] text-[#DC2626]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E]'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    Báo trước hoàn cọc (ngày)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={formState.noticeDays}
                    onChange={(e) =>
                      setFormState({ ...formState, noticeDays: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 py-3 border-y border-[#E2E8F0]">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[#475569] font-semibold mr-1">Gợi ý tiền cọc:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((p) => ({
                        ...p,
                        depositAmount: p.monthlyPrice,
                        noticeDays: Math.max(15, p.noticeDays || 30),
                      }))
                    }
                    className="py-2 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#0F766E] font-semibold text-[#334155] cursor-pointer"
                  >
                    = 1 tháng ({formatMoney(formState.monthlyPrice)})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((p) => ({
                        ...p,
                        depositAmount: Math.round(p.monthlyPrice / 2),
                        noticeDays: 15,
                      }))
                    }
                    className="py-2 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#0F766E] font-semibold text-[#334155] cursor-pointer"
                  >
                    = 50%
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormState((p) => ({ ...p, depositAmount: 0, noticeDays: 0 }))}
                    className="py-2 px-4 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#0F766E] font-semibold text-[#334155] cursor-pointer"
                  >
                    Không cọc (0đ)
                  </button>
                </div>
                {depositExceedsWarning && (
                  <span className="text-xs font-bold text-[#B91C1C]">{depositExceedsWarning}</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    Giá điện (đ/kWh)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={6000}
                    step={100}
                    value={formState.electricityPrice}
                    onChange={(e) =>
                      setFormState({ ...formState, electricityPrice: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">Cách tính nước</label>
                  <select
                    value={formState.waterBillingType}
                    onChange={(e) =>
                      handleWaterBillingTypeChange(e.target.value as 'PER_CUBIC' | 'PER_PERSON')
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white outline-none text-sm font-semibold"
                  >
                    <option value="PER_CUBIC">Theo đồng hồ m³</option>
                    <option value="PER_PERSON">Khoán theo người</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    Giá nước ({formState.waterBillingType === 'PER_PERSON' ? 'đ/người' : 'đ/m³'})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={formState.waterBillingType === 'PER_PERSON' ? 250000 : 45000}
                    step={1000}
                    value={formState.waterPrice}
                    onChange={(e) =>
                      setFormState({ ...formState, waterPrice: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] outline-none text-sm"
                  />
                </div>
              </div>

              {/* Service fee visibility toggle for landlords (flat, non-nested) */}
              <div className="pt-4 border-t border-[#E2E8F0] space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-[#0F172A]">
                      Cách hiển thị phụ phí (Wi-Fi, Rác, Gửi xe)
                    </div>
                    <p className="text-xs text-[#475569] mt-0.5">
                      Chủ trọ có thể chọn ẩn phí lẻ nếu thu linh hoạt theo số người / số xe thực tế.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setFormState({ ...formState, showDetailedFees: true })}
                      className={`h-9 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                        formState.showDetailedFees !== false
                          ? 'bg-[#0F766E] border-[#0F766E] text-white'
                          : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      Công khai sẵn
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormState({ ...formState, showDetailedFees: false })}
                      className={`h-9 px-3 rounded-lg text-xs font-bold border cursor-pointer ${
                        formState.showDetailedFees === false
                          ? 'bg-[#0F766E] border-[#0F766E] text-white'
                          : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      Thỏa thuận khi xem
                    </button>
                  </div>
                </div>

                {formState.showDetailedFees !== false && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-[#334155] mb-1.5">Phí Wi-Fi (đ/tháng)</label>
                      <input
                        type="number"
                        min={0}
                        max={300000}
                        step={10000}
                        value={formState.wifiFee}
                        onChange={(e) => setFormState({ ...formState, wifiFee: Number(e.target.value) })}
                        className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white outline-none text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#334155] mb-1.5">Phí rác (đ/tháng)</label>
                      <input
                        type="number"
                        min={0}
                        max={150000}
                        step={5000}
                        value={formState.garbageFee}
                        onChange={(e) =>
                          setFormState({ ...formState, garbageFee: Number(e.target.value) })
                        }
                        className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white outline-none text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#334155] mb-1.5">Gửi xe (đ/tháng)</label>
                      <input
                        type="number"
                        min={0}
                        max={300000}
                        step={10000}
                        value={formState.parkingFee}
                        onChange={(e) =>
                          setFormState({ ...formState, parkingFee: Number(e.target.value) })
                        }
                        className="w-full h-10 px-3 rounded-xl border border-[#CBD5E1] bg-white outline-none text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 'media' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
                <div>
                  <p className="text-xs font-extrabold text-[#0F172A]">
                    Tải ảnh phòng thật từ điện thoại / máy tính
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5 max-w-[54ch]">
                    Chọn nhiều ảnh cùng lúc (tự tối ưu kích thước). Nếu để trống khi tạo mới, hệ thống tự gán bộ ảnh mẫu.
                  </p>
                </div>
                <label className="py-2.5 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Chọn ảnh từ máy</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleUploadFiles}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="Hoặc dán URL ảnh (VD: https://... hoặc ./images/rooms/...)"
                  className="sm:col-span-6 h-9 px-3 rounded-lg border border-[#E2E8F0] text-xs outline-none focus:border-[#0F766E]"
                />
                <input
                  type="text"
                  value={newImageCaption}
                  onChange={(e) => setNewImageCaption(e.target.value)}
                  placeholder="Chú thích ảnh (tùy chọn)"
                  className="sm:col-span-4 h-9 px-3 rounded-lg border border-[#E2E8F0] text-xs outline-none focus:border-[#0F766E]"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="sm:col-span-2 h-9 px-3 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-bold cursor-pointer"
                >
                  Thêm ảnh
                </button>
              </div>

              {/* Current Gallery List */}
              <div>
                <div className="text-xs font-bold text-[#334155] mb-2">
                  Danh sách ảnh hiển thị cho Khách ({formState.images?.length ?? 0}/12)
                </div>
                {(formState.images?.length ?? 0) === 0 ? (
                  <p className="text-xs text-[#475569] max-w-[58ch]">
                    Chưa có ảnh riêng nào: bạn có thể tải ảnh từ máy, dán URL hoặc bấm nhanh vào kho ảnh mẫu bên dưới.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[210px] overflow-y-auto pr-1">
                    {(formState.images ?? []).map((img, idx) => (
                      <div
                        key={idx}
                        className={`p-2 rounded-xl border flex items-center gap-2.5 ${
                          img.isPrimary ? 'border-[#0F766E] bg-[#F0FDFA]/50' : 'border-[#E2E8F0] bg-white'
                        }`}
                      >
                        <img
                          src={img.imageUrl.startsWith('/images/') ? `.${img.imageUrl}` : img.imageUrl}
                          alt=""
                          className="w-16 h-12 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <input
                            type="text"
                            value={img.caption ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormState((prev) => ({
                                ...prev,
                                images: (prev.images ?? []).map((im, i) =>
                                  i === idx ? { ...im, caption: val } : im
                                ),
                              }));
                            }}
                            placeholder="Chú thích ảnh..."
                            className="w-full h-8 px-2.5 rounded border border-[#CBD5E1] text-xs"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryImage(idx)}
                              className={`h-7 px-2.5 rounded text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                                img.isPrimary
                                  ? 'bg-[#0F766E] text-white'
                                  : 'bg-[#F1F5F9] text-[#334155] hover:text-[#0F766E]'
                              }`}
                            >
                              <Star className="w-3 h-3" />
                              {img.isPrimary ? 'Ảnh bìa' : 'Đặt bìa'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              className="h-7 px-2.5 rounded border border-[#FECACA] text-[#B91C1C] text-xs font-bold inline-flex items-center gap-1 cursor-pointer ml-auto"
                            >
                              <Trash2 className="w-3 h-3" />
                              Xóa
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Pick Presets */}
              <div>
                <div className="text-xs font-bold text-[#475569] mb-2">
                  Chọn nhanh từ thư viện ảnh mẫu (bấm để thêm):
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {PRESET_ROOM_IMAGES.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() =>
                        setFormState((prev) => {
                          const curr = prev.images ?? [];
                          return {
                            ...prev,
                            images: [
                              ...curr,
                              {
                                imageUrl: preset.url,
                                caption: preset.caption,
                                isPrimary: curr.length === 0,
                              },
                            ].slice(0, 12),
                          };
                        })
                      }
                      title={`Thêm: ${preset.caption}`}
                      className="rounded-lg overflow-hidden border border-[#E2E8F0] hover:border-[#0F766E] cursor-pointer group relative"
                    >
                      <img src={preset.url} alt="" className="w-full h-11 object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 'contact' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-2">
                  Tiện ích đi kèm ({formState.amenityIds.length} đã chọn)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {amenities.map((am) => {
                    const checked = formState.amenityIds.includes(am.amenityId);
                    return (
                      <button
                        key={am.amenityId}
                        type="button"
                        onClick={() => toggleAmenity(am.amenityId)}
                        className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E]'
                            : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                            checked ? 'bg-[#0F766E] text-white' : 'border border-[#CBD5E1]'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="truncate">{am.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    Tên người tư vấn / Chủ trọ
                  </label>
                  <input
                    type="text"
                    value={formState.contactName}
                    onChange={(e) => setFormState({ ...formState, contactName: e.target.value })}
                    placeholder="VD: Lan Anh - Điều phối Amata"
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1.5">
                    Số Zalo nhận tin &amp; mã QR <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={formState.zaloPhone}
                    onChange={(e) => setFormState({ ...formState, zaloPhone: e.target.value })}
                    placeholder="VD: 09xxxxxxxx"
                    className="w-full h-10 px-3 rounded-xl border border-[#E2E8F0] focus:border-[#0068FF] outline-none text-sm font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1.5">
                  Mô tả không gian &amp; lưu ý thêm
                </label>
                <textarea
                  rows={3}
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  placeholder="Mô tả ánh sáng, gác lửng, lối đi riêng, an ninh..."
                  className="w-full p-3 rounded-xl border border-[#E2E8F0] focus:border-[#0F766E] outline-none text-sm resize-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="mx-6 sm:mx-7 h-px bg-[#E2E8F0] shrink-0" />
        <div className="px-6 sm:px-7 py-4 bg-white flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-sm font-semibold text-[#475569] cursor-pointer"
          >
            Hủy
          </button>

          <div className="flex items-center gap-2">
            {step !== 'contact' && (
              <button
                type="button"
                onClick={() =>
                  setStep(
                    step === 'basic'
                      ? 'pricing'
                      : step === 'pricing'
                      ? 'media'
                      : 'contact'
                  )
                }
                className="h-10 px-4 rounded-xl border border-[#0F766E]/40 bg-[#F0FDFA] hover:bg-[#CCFBF1]/60 text-[#0F766E] text-sm font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Bước tiếp</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] disabled:opacity-60 text-white text-sm font-bold shadow-sm cursor-pointer"
            >
              {saving ? 'Đang lưu...' : 'Lưu thông tin phòng'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
