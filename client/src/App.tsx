import { Analytics } from '@vercel/analytics/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchBootstrap,
  fetchCurrentUser,
  fetchRoomDetail,
  fetchRooms,
  getStoredToken,
  saveRoom,
  sendVisitorHeartbeat,
  setStoredToken,
  trackVisitorPage,
  unsaveRoom,
} from './api';
import { Scale } from 'lucide-react';
import { AiChatWidget } from './components/AiChatWidget';
import { NexusLogo } from './components/Icons';
import { Navbar } from './components/Navbar';
import { RoomCompareModal } from './components/RoomCompareModal';
import { ZaloConnectModal } from './components/ZaloConnectModal';
import { AdminSystemPage } from './pages/admin/AdminSystemPage';
import { DirectoryPage } from './pages/customer/DirectoryPage';
import { LandingPage } from './pages/customer/LandingPage';
import { RoomDetailPage } from './pages/customer/RoomDetailPage';
import { SavedRoomsPage } from './pages/customer/SavedRoomsPage';
import { LandlordDashboardPage } from './pages/landlord/LandlordDashboardPage';
import { AuthPage } from './pages/shared/AuthPage';
import type {
  AuthUser,
  BootstrapData,
  CategoryTagKey,
  DirectoryFilters,
  Room,
  RoomDetailResponse,
  RoomSummaryStats,
} from './types';
import { normalizeCodeParam } from './utils/format';

type RouteView =
  | { name: 'landing' }
  | { name: 'directory' }
  | { name: 'detail'; code: string }
  | { name: 'saved' }
  | { name: 'landlord' }
  | { name: 'admin' }
  | { name: 'auth'; mode: 'login' | 'register'; initialRole?: 'CUSTOMER' | 'LANDLORD' };

const DEFAULT_FILTERS: DirectoryFilters = {
  q: '',
  onlyAvailable: false,
  wardIds: [],
  landmarkId: null,
  maxDistance: null,
  minArea: null,
  priceRanges: [],
  amenityCodes: [],
  categoryTag: '',
  sort: 'updated_desc',
};

const FILTERS_STORAGE_KEY = 'nexus_directory_filters_v1';
const RECENTLY_VIEWED_KEY = 'nexus_recently_viewed_v1';

function loadRecentlyViewed(): Room[] {
  try {
    const raw = localStorage.getItem(RECENTLY_VIEWED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.slice(0, 6);
    }
  } catch {
    // ignore
  }
  return [];
}

function loadSavedFilters(): DirectoryFilters {
  try {
    const raw = sessionStorage.getItem(FILTERS_STORAGE_KEY);
    if (raw) return { ...DEFAULT_FILTERS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_FILTERS;
}

function parseRouteFromLocation(): RouteView {
  const hashPath = window.location.hash.replace(/^#/, '');
  const raw = hashPath || window.location.pathname;
  const clean = raw.replace(/\/+$/, '') || '/';
  if (clean === '/phong-tro') return { name: 'directory' };
  if (clean === '/da-luu') return { name: 'saved' };
  if (clean === '/chu-tro') return { name: 'landlord' };
  if (clean === '/admin') return { name: 'admin' };
  if (clean === '/dang-nhap') return { name: 'auth', mode: 'login' };
  if (clean === '/dang-ky') return { name: 'auth', mode: 'register' };
  if (clean.startsWith('/phong/')) {
    const code = decodeURIComponent(clean.slice('/phong/'.length));
    if (code) return { name: 'detail', code };
  }
  return { name: 'landing' };
}

function resolveRouteMeta(route: RouteView): { pageName: string; pagePath: string; roomCode: string | null } {
  const pageName = route.name;
  const roomCode = route.name === 'detail' ? route.code : null;
  const pagePath =
    route.name === 'detail'
      ? `/phong/${route.code}`
      : route.name === 'directory'
      ? '/phong-tro'
      : route.name === 'saved'
      ? '/da-luu'
      : route.name === 'landlord'
      ? '/chu-tro'
      : route.name === 'admin'
      ? '/admin'
      : route.name === 'auth'
      ? route.mode === 'register'
        ? '/dang-ky'
        : '/dang-nhap'
      : '/';
  return { pageName, pagePath, roomCode };
}

function isVercelRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname.toLowerCase();
  return (
    h !== 'localhost' &&
    h !== '127.0.0.1' &&
    !h.endsWith('.github.io') &&
    !h.endsWith('.trycloudflare.com') &&
    window.location.protocol !== 'file:'
  );
}

export function App() {
  const [route, setRoute] = useState<RouteView>(() => parseRouteFromLocation());
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [recentlyViewedRooms, setRecentlyViewedRooms] = useState<Room[]>(loadRecentlyViewed);

  const pushRecentlyViewed = useCallback((room: Room) => {
    if (!room?.roomId || !room?.title) return;
    setRecentlyViewedRooms((prev) => {
      const next = [room, ...prev.filter((r) => r.roomId !== room.roomId)].slice(0, 6);
      try {
        localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const clearRecentlyViewed = useCallback(() => {
    setRecentlyViewedRooms([]);
    try {
      localStorage.removeItem(RECENTLY_VIEWED_KEY);
    } catch {
      // ignore
    }
  }, []);

  const [filters, setFiltersState] = useState<DirectoryFilters>(loadSavedFilters);
  const setFilters = useCallback((next: DirectoryFilters | ((prev: DirectoryFilters) => DirectoryFilters)) => {
    setFiltersState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      try {
        sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(resolved));
      } catch {
        // ignore
      }
      return resolved;
    });
  }, []);
  const [directoryRooms, setDirectoryRooms] = useState<Room[]>([]);
  const [directoryTotal, setDirectoryTotal] = useState(0);
  const [directoryLoading, setDirectoryLoading] = useState(false);

  const [detailData, setDetailData] = useState<RoomDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [summary, setSummary] = useState<RoomSummaryStats>({
    totalRooms: 0,
    availableRooms: 0,
    bookedRooms: 0,
  });

  const [quickZaloRoom, setQuickZaloRoom] = useState<{ room: Room; est?: number; initialTab?: 'qr' | 'schedule' } | null>(null);
  const [compareRooms, setCompareRooms] = useState<Room[]>([]);
  const returnAfterAuthRef = useRef<{ route: RouteView; path: string } | null>(null);
  const lastTrackedRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });
  const lastActivityRef = useRef<number>(Date.now());
  const wasActiveRef = useRef<boolean>(true);

  // Track real-time anonymous public traffic & device telemetry (skip admin panel)
  useEffect(() => {
    if (route.name === 'admin') return;
    lastActivityRef.current = Date.now();
    wasActiveRef.current = true;
    const { pageName, pagePath, roomCode } = resolveRouteMeta(route);
    const key = `${pageName}:${roomCode ?? ''}`;
    const now = Date.now();
    if (lastTrackedRef.current.key === key && now - lastTrackedRef.current.ts < 1500) {
      return;
    }
    lastTrackedRef.current = { key, ts: now };
    void trackVisitorPage(pageName, pagePath, roomCode);
  }, [route]);

  // Keep live anonymous heartbeat for public pages (every 20s + visibility/close)
  useEffect(() => {
    if (route.name === 'admin') return;
    const computeActive = () => {
      if (typeof document === 'undefined') return true;
      return document.visibilityState !== 'hidden' && Date.now() - lastActivityRef.current < 45_000;
    };

    const pulse = (isClosing = false) => {
      const { pageName, pagePath, roomCode } = resolveRouteMeta(route);
      const active = isClosing ? false : computeActive();
      wasActiveRef.current = active;
      void sendVisitorHeartbeat(pageName, pagePath, roomCode, active, isClosing);
    };

    let lastMoveCheck = 0;
    const markActivity = (throttled = false) => {
      const now = Date.now();
      if (throttled && now - lastMoveCheck < 5000) return;
      lastMoveCheck = now;
      lastActivityRef.current = now;
      if (!wasActiveRef.current && document.visibilityState !== 'hidden') {
        pulse(false);
      }
    };

    const onPointerMove = () => markActivity(true);
    const onDirectActivity = () => markActivity(false);
    const onVisibility = () => pulse(false);
    const onPageHide = () => pulse(true);

    const interval = window.setInterval(() => pulse(false), 20_000);
    window.addEventListener('pointerdown', onDirectActivity, { passive: true });
    window.addEventListener('keydown', onDirectActivity, { passive: true });
    window.addEventListener('scroll', onPointerMove, { passive: true });
    window.addEventListener('mousemove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pointerdown', onDirectActivity);
      window.removeEventListener('keydown', onDirectActivity);
      window.removeEventListener('scroll', onPointerMove);
      window.removeEventListener('mousemove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [route]);
  const [compareOpen, setCompareOpen] = useState(false);

  const handleToggleCompare = useCallback((room: Room) => {
    setCompareRooms((prev) => {
      if (prev.some((r) => r.roomId === room.roomId)) {
        return prev.filter((r) => r.roomId !== room.roomId);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), room];
      }
      return [...prev, room];
    });
  }, []);

  const navigate = useCallback((nextRoute: RouteView, urlPath: string) => {
    const targetHash = `#${urlPath}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = urlPath;
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onRouteSync = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('hashchange', onRouteSync);
    window.addEventListener('popstate', onRouteSync);
    return () => {
      window.removeEventListener('hashchange', onRouteSync);
      window.removeEventListener('popstate', onRouteSync);
    };
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await fetchBootstrap();
      setBootstrap(data);
      setSummary(data.summary);
      setBootstrapError(null);
    } catch (err) {
      setBootstrapError(err instanceof Error ? err.message : 'Không thể kết nối máy chủ SQL');
    }
  }, []);

  // Restore user session on startup if token exists
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthReady(true);
      loadBootstrap();
      return;
    }

    fetchCurrentUser()
      .then((res) => setCurrentUser(res.user))
      .catch(() => {
        setStoredToken(null);
        setCurrentUser(null);
      })
      .finally(() => {
        setAuthReady(true);
        loadBootstrap();
      });
  }, [loadBootstrap]);

  const loadDirectoryRooms = useCallback(async (activeFilters: DirectoryFilters) => {
    setDirectoryLoading(true);
    try {
      const res = await fetchRooms(activeFilters);
      setDirectoryRooms(res.items);
      setDirectoryTotal(res.totalCount);
      setSummary(res.summary);
    } catch {
      // ignore transient error
    } finally {
      setDirectoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (route.name === 'directory') {
      loadDirectoryRooms(filters);
    }
  }, [route.name, filters, loadDirectoryRooms]);

  useEffect(() => {
    if (route.name !== 'detail') return;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    fetchRoomDetail(route.code)
      .then((res) => {
        if (!cancelled) {
          setDetailData(res);
          if (res.room) pushRecentlyViewed(res.room);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDetailData(null);
          setDetailError(err instanceof Error ? err.message : 'Không tìm thấy phòng');
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [route]);

  const handleGlobalSearch = (query: string) => {
    const trimmed = query.trim();
    if (/^#?P\d{2,4}$/i.test(trimmed)) {
      const cleanCode = normalizeCodeParam(trimmed);
      navigate({ name: 'detail', code: cleanCode }, `/phong/${cleanCode}`);
      return;
    }
    setFilters({ ...DEFAULT_FILTERS, q: trimmed });
    navigate({ name: 'directory' }, '/phong-tro');
  };

  const handleSelectLandmark = (landmarkId: number) => {
    setFilters({ ...DEFAULT_FILTERS, landmarkId });
    navigate({ name: 'directory' }, '/phong-tro');
  };

  const handleSelectCategoryTag = (categoryTag: CategoryTagKey) => {
    setFilters({ ...DEFAULT_FILTERS, categoryTag });
    navigate({ name: 'directory' }, '/phong-tro');
  };

  const handleSelectWardFromNav = (wardId: number | null) => {
    setFilters((prev) => ({
      ...prev,
      q: '',
      landmarkId: null,
      maxDistance: null,
      wardIds: wardId === null ? [] : [wardId],
    }));
  };

  const handleOpenDetail = (room: Room) => {
    if (room.title) pushRecentlyViewed(room);
    const cleanCode = normalizeCodeParam(room.roomCode);
    navigate({ name: 'detail', code: cleanCode }, `/phong/${cleanCode}`);
  };

  const canSaveRooms = !currentUser || currentUser.role === 'CUSTOMER';

  const handleNavigateLoginWithReturn = useCallback(() => {
    const currentMeta = resolveRouteMeta(route);
    if (route.name !== 'auth') {
      returnAfterAuthRef.current = { route, path: currentMeta.pagePath };
    }
    navigate({ name: 'auth', mode: 'login' }, '/dang-nhap');
  }, [navigate, route]);

  const handleToggleSave = async (room: Room) => {
    if (!currentUser) {
      handleNavigateLoginWithReturn();
      return;
    }
    if (currentUser.role !== 'CUSTOMER') return;
    const nextSaved = !room.isSaved;
    try {
      if (nextSaved) await saveRoom(room.roomId);
      else await unsaveRoom(room.roomId);
    } catch {
      return;
    }

    // Optimistically update local views while preserving areaAvgPrice & recentLogs
    setBootstrap((prev) =>
      prev
        ? {
            ...prev,
            recentAvailableRooms: prev.recentAvailableRooms.map((r) =>
              r.roomId === room.roomId ? { ...r, isSaved: nextSaved } : r
            ),
          }
        : prev
    );
    setDirectoryRooms((prev) =>
      prev.map((r) => (r.roomId === room.roomId ? { ...r, isSaved: nextSaved } : r))
    );
    setDetailData((prev) =>
      prev
        ? {
            ...prev,
            room:
              prev.room.roomId === room.roomId
                ? { ...prev.room, isSaved: nextSaved }
                : prev.room,
            similarAvailableRooms: prev.similarAvailableRooms.map((r) =>
              r.roomId === room.roomId ? { ...r, isSaved: nextSaved } : r
            ),
          }
        : prev
    );
  };

  const handleAuthSuccess = async (user: AuthUser) => {
    setCurrentUser(user);
    await loadBootstrap();
    if (user.role === 'ADMIN') {
      returnAfterAuthRef.current = null;
      navigate({ name: 'admin' }, '/admin');
    } else if (user.role === 'LANDLORD') {
      returnAfterAuthRef.current = null;
      navigate({ name: 'landlord' }, '/chu-tro');
    } else if (returnAfterAuthRef.current) {
      const target = returnAfterAuthRef.current;
      returnAfterAuthRef.current = null;
      navigate(target.route, target.path);
    } else {
      navigate({ name: 'landing' }, '/');
    }
  };

  const handleLogout = async () => {
    setStoredToken(null);
    setCurrentUser(null);
    await loadBootstrap();
    navigate({ name: 'landing' }, '/');
  };

  if (bootstrapError && !bootstrap) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F8FAFC]">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#FECACA] p-6 text-center shadow-sm">
          <h1 className="text-lg font-extrabold text-[#0F172A]">Chưa kết nối được API máy chủ</h1>
          <p className="mt-2 text-sm text-[#64748B]">{bootstrapError}</p>
          <button
            type="button"
            onClick={loadBootstrap}
            className="mt-4 h-10 px-5 rounded-lg bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
          >
            Thử kết nối lại
          </button>
        </div>
      </div>
    );
  }

  if (!authReady || !bootstrap) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="flex flex-col items-center gap-3">
          <NexusLogo size={44} />
          <p className="text-sm font-semibold text-[#64748B]">
            Đang tải dữ liệu phòng trọ Nexus Đồng Nai &amp; Vùng lân cận...
          </p>
        </div>
      </div>
    );
  }

  // Protected Role Routes
  if (route.name === 'landlord') {
    if (!currentUser) {
      return (
        <AuthPage
          initialMode="login"
          onAuthSuccess={handleAuthSuccess}
          onNavigateHome={() => navigate({ name: 'landing' }, '/')}
        />
      );
    }
    if (currentUser.role === 'ADMIN') {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E8F0] p-7 text-center shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#F0FDFA] text-[#0F766E] font-extrabold text-sm flex items-center justify-center mx-auto border border-[#CCFBF1]">
              ADMIN
            </div>
            <h1 className="text-lg font-extrabold text-[#0F172A]">
              Bạn đang đăng nhập quyền Quản trị viên
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
              Tài khoản <strong>ADMIN</strong> điều phối kiểm duyệt phòng toàn sàn, xác thực chủ trọ và khóa/mở tài khoản tại{' '}
              <strong>Bảng Quản trị Admin</strong>, tách biệt với trang tự quản lý phòng cá nhân của Chủ trọ.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => navigate({ name: 'admin' }, '/admin')}
                className="flex-1 h-10 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                Mở Bảng Quản trị Admin
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'landing' }, '/')}
                className="h-10 px-4 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-bold text-[#334155] cursor-pointer"
              >
                Trang chủ
              </button>
            </div>
          </div>
        </div>
      );
    }
    if (currentUser.role !== 'LANDLORD') {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#FECACA] p-7 text-center shadow-sm space-y-4">
            <h1 className="text-lg font-extrabold text-[#0F172A]">
              Khu vực dành riêng cho Chủ trọ
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
              Tài khoản Khách thuê chỉ sử dụng tính năng tìm phòng, lưu tin yêu thích và đặt lịch xem. Để đăng phòng, vui lòng đăng ký tài khoản Chủ trọ.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => navigate({ name: 'directory' }, '/phong-tro')}
                className="flex-1 h-10 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                Tìm phòng trống ngay
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'landing' }, '/')}
                className="h-10 px-4 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-bold text-[#334155] cursor-pointer"
              >
                Trang chủ
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <>
        <LandlordDashboardPage
          key={currentUser.userId}
          currentUser={currentUser}
          wards={bootstrap.wards}
          landmarks={bootstrap.landmarks}
          amenities={bootstrap.amenities}
          onDataChanged={loadBootstrap}
          onUserUpdated={setCurrentUser}
          onNavigateHome={() => navigate({ name: 'landing' }, '/')}
          onNavigateDirectory={() => navigate({ name: 'directory' }, '/phong-tro')}
          onViewRoom={handleOpenDetail}
          onLogout={handleLogout}
        />
        <AiChatWidget
          currentUser={currentUser}
          rooms={bootstrap.recentAvailableRooms}
          currentPage="landlord"
          onOpenDetail={handleOpenDetail}
        />
      </>
    );
  }

  if (route.name === 'admin') {
    if (!currentUser) {
      return (
        <AuthPage
          initialMode="login"
          onAuthSuccess={handleAuthSuccess}
          onNavigateHome={() => navigate({ name: 'landing' }, '/')}
        />
      );
    }
    if (currentUser.role !== 'ADMIN') {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#FECACA] p-7 text-center shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] font-extrabold text-sm flex items-center justify-center mx-auto border border-[#FECACA]">
              403
            </div>
            <h1 className="text-lg font-extrabold text-[#0F172A]">
              Không có quyền truy cập Quản trị viên
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
              Khu vực này chỉ dành riêng cho tài khoản <strong>Quản trị viên (ADMIN)</strong>.{' '}
              {currentUser.role === 'LANDLORD'
                ? 'Tài khoản Chủ trọ chỉ được phép quản lý phòng, khách ở & hóa đơn thuộc quyền sở hữu của mình.'
                : 'Tài khoản Khách thuê không có quyền kiểm duyệt hoặc quản lý hệ thống.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              {currentUser.role === 'LANDLORD' ? (
                <button
                  type="button"
                  onClick={() => navigate({ name: 'landlord' }, '/chu-tro')}
                  className="flex-1 h-10 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  Về Cổng Chủ trọ của bạn
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate({ name: 'directory' }, '/phong-tro')}
                  className="flex-1 h-10 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D5E57] text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  Tìm phòng trống
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate({ name: 'landing' }, '/')}
                className="h-10 px-4 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-bold text-[#334155] cursor-pointer"
              >
                Trang chủ
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <>
        <AdminSystemPage
          key={currentUser.userId}
          currentUser={currentUser}
          wards={bootstrap.wards}
          landmarks={bootstrap.landmarks}
          amenities={bootstrap.amenities}
          onDataChanged={loadBootstrap}
          onNavigateHome={() => navigate({ name: 'landing' }, '/')}
          onViewRoom={handleOpenDetail}
          onLogout={handleLogout}
        />
        <AiChatWidget
          currentUser={currentUser}
          rooms={bootstrap.recentAvailableRooms}
          currentPage="admin"
          onOpenDetail={handleOpenDetail}
        />
      </>
    );
  }

  if (route.name === 'auth') {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
        <Navbar
          currentUser={currentUser}
          wards={bootstrap.wards}
          siteConfig={bootstrap.siteConfig}
          selectedWardId={null}
          searchQuery={filters.q}
          hideSearch
          onSelectWard={handleSelectWardFromNav}
          onSearchSubmit={handleGlobalSearch}
          onNavigateHome={() => navigate({ name: 'landing' }, '/')}
          onNavigateDirectory={() => navigate({ name: 'directory' }, '/phong-tro')}
          onNavigateSaved={() => navigate({ name: 'saved' }, '/da-luu')}
          onNavigateLandlord={() => navigate({ name: 'landlord' }, '/chu-tro')}
          onNavigateAdmin={() => navigate({ name: 'admin' }, '/admin')}
          onNavigateLogin={() => navigate({ name: 'auth', mode: 'login' }, '/dang-nhap')}
          onNavigateRegister={() => navigate({ name: 'auth', mode: 'register' }, '/dang-ky')}
          onLogout={handleLogout}
        />
        <AuthPage
          key={`${route.mode}-${route.initialRole ?? 'CUSTOMER'}`}
          initialMode={route.mode}
          initialRole={route.initialRole}
          onAuthSuccess={handleAuthSuccess}
          onNavigateHome={() => navigate({ name: 'landing' }, '/')}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Navbar
        currentUser={currentUser}
        wards={bootstrap.wards}
        siteConfig={bootstrap.siteConfig}
        selectedWardId={filters.wardIds.length === 1 ? filters.wardIds[0] : null}
        searchQuery={filters.q}
        hideSearch={route.name === 'landing'}
        onSelectWard={handleSelectWardFromNav}
        onSearchSubmit={handleGlobalSearch}
        onNavigateHome={() => navigate({ name: 'landing' }, '/')}
        onNavigateDirectory={() => navigate({ name: 'directory' }, '/phong-tro')}
        onNavigateSaved={() => navigate({ name: 'saved' }, '/da-luu')}
        onNavigateLandlord={() => navigate({ name: 'landlord' }, '/chu-tro')}
        onNavigateAdmin={() => navigate({ name: 'admin' }, '/admin')}
        onNavigateLogin={() => navigate({ name: 'auth', mode: 'login' }, '/dang-nhap')}
        onNavigateRegister={() => navigate({ name: 'auth', mode: 'register' }, '/dang-ky')}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        {route.name === 'landing' && (
          <LandingPage
            landmarks={bootstrap.landmarks}
            recentAvailableRooms={bootstrap.recentAvailableRooms}
            summary={summary}
            siteConfig={bootstrap.siteConfig}
            onSearch={handleGlobalSearch}
            onSelectLandmark={handleSelectLandmark}
            onSelectCategoryTag={handleSelectCategoryTag}
            onQuickMatch={(patch) => {
              setFilters({ ...DEFAULT_FILTERS, ...patch });
              navigate({ name: 'directory' }, '/phong-tro');
            }}
            onBrowseAllAvailable={() => {
              setFilters({ ...DEFAULT_FILTERS, onlyAvailable: true });
              navigate({ name: 'directory' }, '/phong-tro');
            }}
            onBrowseAll={() => {
              setFilters(DEFAULT_FILTERS);
              navigate({ name: 'directory' }, '/phong-tro');
            }}
            onOpenDetail={handleOpenDetail}
            onQuickZalo={(room) => setQuickZaloRoom({ room })}
            onToggleSave={canSaveRooms ? handleToggleSave : undefined}
            compareIds={compareRooms.map((r) => r.roomId)}
            onToggleCompare={handleToggleCompare}
            recentlyViewedRooms={recentlyViewedRooms}
            onClearRecentlyViewed={clearRecentlyViewed}
          />
        )}

        {route.name === 'directory' && (
          <DirectoryPage
            rooms={directoryRooms}
            totalCount={directoryTotal}
            loading={directoryLoading}
            wards={bootstrap.wards}
            landmarks={bootstrap.landmarks}
            amenities={bootstrap.amenities}
            filters={filters}
            onChangeFilters={setFilters}
            onResetFilters={() => setFilters(DEFAULT_FILTERS)}
            onNavigateHome={() => navigate({ name: 'landing' }, '/')}
            onOpenDetail={handleOpenDetail}
            onQuickZalo={(room) => setQuickZaloRoom({ room })}
            onToggleSave={canSaveRooms ? handleToggleSave : undefined}
            compareIds={compareRooms.map((r) => r.roomId)}
            onToggleCompare={handleToggleCompare}
          />
        )}

        {route.name === 'saved' &&
          (currentUser ? (
            <SavedRoomsPage
              currentUser={currentUser}
              onUserUpdated={setCurrentUser}
              onNavigateHome={() => navigate({ name: 'landing' }, '/')}
              onNavigateDirectory={() => navigate({ name: 'directory' }, '/phong-tro')}
              onOpenDetail={handleOpenDetail}
              onQuickZalo={(room) => setQuickZaloRoom({ room })}
              onToggleSave={handleToggleSave}
            />
          ) : (
            <AuthPage
              initialMode="login"
              onAuthSuccess={handleAuthSuccess}
              onNavigateHome={() => navigate({ name: 'landing' }, '/')}
            />
          ))}

        {route.name === 'detail' && (
          <>
            {detailLoading ? (
              <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-10">
                <div className="h-[420px] rounded-2xl bg-slate-200" />
                <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-8 h-72 rounded-2xl bg-slate-200" />
                  <div className="lg:col-span-4 h-72 rounded-2xl bg-slate-200" />
                </div>
              </div>
            ) : detailError || !detailData ? (
              <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-12 space-y-8">
                <div className="max-w-lg mx-auto bg-white rounded-2xl border border-[#FECACA] p-8 text-center shadow-xs">
                  <h1 className="text-xl font-extrabold text-[#0F172A]">
                    Phòng này vừa thay đổi hoặc đã được gỡ bỏ
                  </h1>
                  <p className="mt-2 text-sm text-[#64748B]">
                    {detailError ?? 'Thông tin phòng trọ có thể đã được chủ trọ cập nhật hoặc tạm ẩn.'} Vui lòng chọn phòng còn trống mới cập nhật bên dưới.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'directory' }, '/phong-tro')}
                    className="mt-5 h-10 px-5 rounded-lg bg-[#0F766E] text-white text-sm font-bold cursor-pointer"
                  >
                    Xem toàn bộ danh sách phòng
                  </button>
                </div>

                {bootstrap.recentAvailableRooms.length > 0 && (
                  <section>
                    <h2 className="text-lg font-extrabold text-[#0F172A] mb-4">
                      Phòng còn trống mới cập nhật gần đây
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      {bootstrap.recentAvailableRooms.slice(0, 3).map((sim) => (
                        <div key={sim.roomId} className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between text-xs font-bold mb-2">
                              <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D]">Còn trống</span>
                              <span className="text-[#0F766E]">{sim.wardName}</span>
                            </div>
                            <h3 className="text-sm font-bold text-[#0F172A] line-clamp-2">{sim.title}</h3>
                            <p className="mt-1 text-xs text-[#64748B]">{sim.landmarkShortName}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(sim)}
                            className="mt-3 h-9 w-full rounded-lg bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
                          >
                            Xem chi tiết
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            ) : (
              <RoomDetailPage
                key={detailData.room.roomId}
                currentUser={currentUser}
                room={detailData.room}
                similarAvailableRooms={detailData.similarAvailableRooms}
                areaAvgPrice={detailData.areaAvgPrice}
                areaRoomCount={detailData.areaRoomCount}
                recentLogs={detailData.recentLogs}
                onNavigateHome={() => navigate({ name: 'landing' }, '/')}
                onNavigateDirectory={() => navigate({ name: 'directory' }, '/phong-tro')}
                onBrowseAvailableNearArea={() => {
                  setFilters({
                    ...DEFAULT_FILTERS,
                    onlyAvailable: true,
                    landmarkId: detailData.room.primaryLandmarkId,
                  });
                  navigate({ name: 'directory' }, '/phong-tro');
                }}
                onOpenDetail={handleOpenDetail}
                onQuickZalo={(room, est, initialTab) => setQuickZaloRoom({ room, est, initialTab })}
                onToggleSave={canSaveRooms ? handleToggleSave : undefined}
                onNavigateLogin={handleNavigateLoginWithReturn}
              />
            )}
          </>
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="bg-white border-t border-[#E2E8F0] py-6 mt-auto">
        <div className="max-w-[1200px] mx-auto px-4 lg:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <NexusLogo size={28} />
            <div className="text-xs text-[#475569]">
              <span className="font-bold text-[#0F172A]">Phòng Trọ Nexus</span> · Web tra cứu phòng trọ xác thực &amp; kết nối Zalo (Đồng Nai &amp; Vùng lân cận)
            </div>
          </div>

          <div className="flex items-center gap-5 text-xs font-semibold text-[#475569]">
            <button
              type="button"
              onClick={() => navigate({ name: 'directory' }, '/phong-tro')}
              className="hover:text-[#0F766E] cursor-pointer"
            >
              Danh sách phòng
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'auth', mode: 'login' }, '/dang-nhap')}
              className="hover:text-[#0F766E] cursor-pointer"
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'auth', mode: 'register', initialRole: 'LANDLORD' }, '/dang-ky')}
              className="hover:text-[#0F766E] cursor-pointer"
            >
              Đăng ký chủ trọ
            </button>
          </div>
        </div>
      </footer>

      {compareRooms.length > 0 && (
        <div className="fixed bottom-3 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-auto z-40 bg-[#0F172A] text-white px-3.5 sm:px-4 py-2.5 rounded-2xl shadow-lg border border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Scale className="w-4 h-4 text-[#14B8A6] shrink-0" />
            <div className="text-xs font-semibold truncate">
              Đang chọn <strong>{compareRooms.length}/3</strong> phòng để so sánh
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="h-8 px-3 rounded-xl bg-[#0F766E] hover:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              So sánh
            </button>
            <button
              type="button"
              onClick={() => setCompareRooms([])}
              className="text-xs text-slate-200 hover:text-white cursor-pointer"
            >
              Xóa
            </button>
          </div>
        </div>
      )}

      {compareOpen && (
        <RoomCompareModal
          rooms={compareRooms}
          onClose={() => setCompareOpen(false)}
          onRemoveRoom={(id) =>
            setCompareRooms((prev) => {
              const next = prev.filter((r) => r.roomId !== id);
              if (next.length === 0) setCompareOpen(false);
              return next;
            })
          }
          onOpenDetail={handleOpenDetail}
          onQuickZalo={(room) => setQuickZaloRoom({ room })}
        />
      )}

      <ZaloConnectModal
        key={quickZaloRoom ? `${quickZaloRoom.room.roomId}-${quickZaloRoom.initialTab ?? 'qr'}` : 'closed'}
        room={quickZaloRoom?.room ?? null}
        estimatedMonthlyTotal={quickZaloRoom?.est}
        initialTab={quickZaloRoom?.initialTab}
        currentUser={currentUser}
        onClose={() => setQuickZaloRoom(null)}
        onOpenDetail={handleOpenDetail}
      />

      <AiChatWidget
        currentUser={currentUser}
        rooms={directoryRooms.length > 0 ? directoryRooms : bootstrap.recentAvailableRooms}
        currentPage={route.name}
        hasBottomOverlay={compareRooms.length > 0}
        onOpenDetail={handleOpenDetail}
        onQuickZalo={(room) => setQuickZaloRoom({ room })}
      />
      {isVercelRuntime() && (() => {
        const { pagePath, roomCode } = resolveRouteMeta(route);
        return (
          <Analytics
            route={roomCode ? '/phong/[code]' : pagePath}
            path={pagePath}
          />
        );
      })()}
    </div>
  );
}
export default App;
