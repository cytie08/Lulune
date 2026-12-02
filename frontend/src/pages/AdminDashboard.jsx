import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ShieldAlert,
  BookOpen,
  Users,
  Tags,
  Trash2,
  EyeOff,
  Eye,
  ExternalLink,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  Search,
  Plus,
  RefreshCw,
  LayoutGrid,
  List,
  Image as ImageIcon,
  Flag,
  X,
} from "lucide-react";
import api from "../api/axios";

const resolveCoverUrl = (game) => {
  const raw =
    game.cover_image ||
    game.cover_url ||
    game.thumbnail ||
    game.banner_image ||
    game.image_url ||
    "";
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("data:")) {
    return raw;
  }
  const baseUrl = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(
    /\/api\/?$/,
    ""
  );
  return `${baseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`;
};

const QUICK_REASONS = [
  "ภาพปกหรือเนื้อหามีความรุนแรง / ไม่เหมาะสม",
  "เนื้อหาละเมิดลิขสิทธิ์หรือคัดลอกผลงานผู้อื่น",
  "เลือกหมวดหมู่ไม่ตรงกับเนื้อหาเรื่อง",
  "สแปมหรือข้อความโฆษณาชวนเชื่อ",
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState("reports");
  const [gameViewMode, setGameViewMode] = useState("card");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [stats, setStats] = useState({
    totalUsers: 0,
    totalGames: 0,
    publishedGames: 0,
    totalCategories: 0,
    pendingReports: 0,
  });
  const [reports, setReports] = useState([]);
  const [expandedReportGroups, setExpandedReportGroups] = useState({});
  const [games, setGames] = useState([]);
  const [categories, setCategories] = useState([]);
  const [users, setUsers] = useState([]);

  // ตัวกรองแท็บรายการแจ้งรายงาน (แบ่งตามประเภทปัญหา + หมวดหมู่ของนิยาย)
  const [selectedReportReason, setSelectedReportReason] = useState("all");
  const [selectedReportCategory, setSelectedReportCategory] = useState("all");

  // ตัวกรองแท็บตรวจนิยาย
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [onlyReported, setOnlyReported] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");

  // ตัวกรองแท็บจัดการสมาชิก
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");

  // Modal กรอกเหตุผลตอนสั่งซ่อนหรือลบนิยาย
  const [actionModal, setActionModal] = useState(null);
  const [actionReason, setActionReason] = useState("");

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const fetchDashboard = async () => {
    try {
      setError("");
      setLoading(true);
      const res = await api.get("/admin/dashboard");
      setStats(res.data.stats || {});
      setReports(res.data.reports || []);
      setGames(res.data.games || []);
      setCategories(res.data.categories || []);
      setUsers(res.data.users || []);
    } catch (err) {
      setError(err.response?.data?.message || "ไม่สามารถโหลดข้อมูลแอดมินได้");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  // เฉพาะรายการที่รอตรวจสอบ (pending)
  const pendingReportsList = useMemo(
    () => reports.filter((r) => r.status === "pending"),
    [reports]
  );

  const categoryFilteredReports = useMemo(
    () =>
      pendingReportsList.filter((r) =>
        selectedReportCategory === "all"
          ? true
          : selectedReportCategory === "uncategorized"
          ? !r.game_category_id
          : String(r.game_category_id) === String(selectedReportCategory)
      ),
    [pendingReportsList, selectedReportCategory]
  );

  // นับจำนวนแยกตามประเภทการรายงาน
  const reportReasonCounts = useMemo(() => {
    const map = {};
    categoryFilteredReports.forEach((r) => {
      const key = r.reason || "อื่นๆ";
      map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [categoryFilteredReports]);

  // กรองรายการแจ้งรายงานทีละใบ (ตามประเภทปัญหา + หมวดหมู่ของนิยาย)
  const filteredReports = useMemo(() => {
    return categoryFilteredReports.filter(
      (r) => selectedReportReason === "all" || (r.reason || "อื่นๆ") === selectedReportReason
    );
  }, [categoryFilteredReports, selectedReportReason]);

  const groupedReports = useMemo(() => {
    const groups = new Map();
    filteredReports.forEach((report) => {
      const key =
        report.game_id != null ? `game-${report.game_id}` : `report-${report.report_id}`;
      if (!groups.has(key)) {
        const totalPendingCount = pendingReportsList.filter((pending) =>
          report.game_id != null
            ? Number(pending.game_id) === Number(report.game_id)
            : pending.report_id === report.report_id
        ).length;
        groups.set(key, {
          key,
          gameId: report.game_id,
          title: report.game_title,
          creator: report.creator_username,
          gameStatus: report.game_status,
          categoryName: report.game_category_name,
          reports: [],
          totalPendingCount,
        });
      }
      groups.get(key).reports.push(report);
    });
    return Array.from(groups.values());
  }, [filteredReports, pendingReportsList]);

  const reportedGamesCount = useMemo(
    () => games.filter((g) => Number(g.pending_report_count || 0) > 0).length,
    [games]
  );

  // กรองนิยายตามหมวดหมู่ + เฉพาะเรื่องที่ถูกรายงาน + คำค้นหา
  const filteredGames = useMemo(() => {
    return games.filter((game) => {
      const matchCategory =
        selectedCategory === "all"
          ? true
          : selectedCategory === "uncategorized"
          ? !game.category_id
          : String(game.category_id) === String(selectedCategory);

      const matchReported = !onlyReported || Number(game.pending_report_count || 0) > 0;

      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        game.title?.toLowerCase().includes(q) ||
        game.creator_username?.toLowerCase().includes(q);

      return matchCategory && matchReported && matchSearch;
    });
  }, [games, selectedCategory, onlyReported, searchQuery]);

  // กรองรายชื่อสมาชิก
  const filteredUsers = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase().replace(/^@/, "");
    return users.filter((u) => {
      const matchRole =
        userRoleFilter === "all" || String(u.role || "user").toLowerCase() === userRoleFilter;

      if (!matchRole) return false;
      if (!q) return true;

      const displayName = String(
        u.display_name || u.displayName || u.pen_name || u.full_name || u.name || ""
      ).toLowerCase();

      return (
        displayName.includes(q) ||
        u.username?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        String(u.user_id || "").includes(q)
      );
    });
  }, [users, userSearchQuery, userRoleFilter]);

  const categoryCounts = useMemo(() => {
    const counts = { all: games.length, uncategorized: 0 };
    categories.forEach((c) => {
      counts[c.category_id] = 0;
    });
    games.forEach((g) => {
      if (!g.category_id) {
        counts.uncategorized += 1;
      } else if (counts[g.category_id] !== undefined) {
        counts[g.category_id] += 1;
      }
    });
    return counts;
  }, [games, categories]);

  const handleToggleGameStatus = async (game) => {
    if (game.status === "published") {
      setActionReason("");
      setActionModal({
        type: "hide",
        gameId: game.game_id,
        title: game.title,
      });
      return;
    }

    try {
      setBusyId(`game-status-${game.game_id}`);
      await api.patch(`/admin/games/${game.game_id}/status`, { status: "published" });
      notify(`เปิดเผยแพร่ "${game.title}" แล้ว`);
      await fetchDashboard();
    } catch (err) {
      alert(err.response?.data?.message || "เปลี่ยนสถานะไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  const openDeleteModal = (gameId, title) => {
    setActionReason("");
    setActionModal({
      type: "delete",
      gameId,
      title,
    });
  };

  const handleConfirmModerationAction = async (e) => {
    e.preventDefault();
    if (!actionModal) return;

    const finalReason = actionReason.trim();
    if (!finalReason) {
      alert("กรุณาระบุเหตุผลเพื่อแจ้งเตือนให้ผู้แต่งทราบ");
      return;
    }

    try {
      setBusyId("modal-submit");
      if (actionModal.type === "hide") {
        await api.patch(`/admin/games/${actionModal.gameId}/status`, {
          status: "draft",
          reason: finalReason,
        });
        notify(`ซ่อนเรื่อง "${actionModal.title}" และปิดเคสรายงานที่เกี่ยวข้องแล้ว`);
      } else {
        await api.delete(`/admin/games/${actionModal.gameId}`, {
          data: { reason: finalReason },
        });
        notify(`ลบนิยาย "${actionModal.title}" และปิดเคสรายงานที่เกี่ยวข้องแล้ว`);
      }
      setActionModal(null);
      setActionReason("");
      await fetchDashboard();
    } catch (err) {
      alert(err.response?.data?.message || "ดำเนินการไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  // ปิดเคส / ยกฟ้องเฉพาะรายงานใบนี้
  const handleResolveReport = async (rep, status) => {
    try {
      setBusyId(`rep-${rep.report_id}`);
      await api.patch(`/admin/reports/${rep.report_id}`, {
        status,
      });

      setReports((prev) => prev.filter((r) => r.report_id !== rep.report_id));

      notify(
        status === "resolved"
          ? `ปิดรายงานเรื่อง "${rep.game_title || "นิยาย"}" แล้ว`
          : `ยกฟ้องรายงานเรื่อง "${rep.game_title || "นิยาย"}" แล้ว`
      );
    } catch (err) {
      alert(err.response?.data?.message || "อัปเดตสถานะรายงานไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      setBusyId("add-cat");
      await api.post("/admin/categories", { name: newCategoryName.trim() });
      setNewCategoryName("");
      notify("เพิ่มหมวดหมู่เรียบร้อยแล้ว");
      await fetchDashboard();
    } catch (err) {
      alert(err.response?.data?.message || "เพิ่มหมวดหมู่ไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`ต้องการลบหมวดหมู่ "${cat.name}" ใช่หรือไม่?`)) return;
    try {
      setBusyId(`cat-${cat.category_id}`);
      await api.delete(`/admin/categories/${cat.category_id}`);
      notify(`ลบหมวดหมู่ "${cat.name}" แล้ว`);
      await fetchDashboard();
    } catch (err) {
      alert(err.response?.data?.message || "ลบหมวดหมู่ไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (userItem) => {
    const nextRole = userItem.role === "admin" ? "user" : "admin";
    const displayName =
      userItem.display_name ||
      userItem.displayName ||
      userItem.pen_name ||
      userItem.full_name ||
      userItem.name;
    const label = displayName
      ? `${displayName} (@${userItem.username})`
      : `@${userItem.username}`;

    if (!window.confirm(`เปลี่ยนสิทธิ์ของ "${label}" เป็น ${nextRole}?`)) return;
    try {
      setBusyId(`user-${userItem.user_id}`);
      await api.patch(`/admin/users/${userItem.user_id}/role`, { role: nextRole });
      notify(`อัปเดตสิทธิ์ของ ${label} เป็น ${nextRole} แล้ว`);
      await fetchDashboard();
    } catch (err) {
      alert(err.response?.data?.message || "เปลี่ยนสิทธิ์ไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center text-gray-400">
        กำลังโหลดศูนย์ควบคุมผู้ดูแลระบบ...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
            <ShieldAlert size={14} />
            ADMIN MODERATION WORKSPACE
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
            ศูนย์จัดการเนื้อหาและตรวจสอบรายงาน
          </h1>
        </div>

        <button
          type="button"
          onClick={fetchDashboard}
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#171725] px-4 py-2.5 text-sm text-gray-200 transition hover:bg-white/10"
        >
          <RefreshCw size={16} />
          รีเฟรชข้อมูล
        </button>
      </div>

      {toast && (
        <div className="mb-5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {toast}
        </div>
      )}

      {error && (
        <div className="mb-5 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-red-500/30 bg-[#151522] p-5">
          <div className="text-sm text-red-300">รายงานรอตรวจสอบ</div>
          <div className="mt-2 text-3xl font-bold text-white">{pendingReportsList.length}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#151522] p-5">
          <div className="text-sm text-gray-400">นิยายทั้งหมดในระบบ</div>
          <div className="mt-2 text-3xl font-bold text-white">{stats.totalGames}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#151522] p-5">
          <div className="text-sm text-gray-400">หมวดหมู่ทั้งหมด</div>
          <div className="mt-2 text-3xl font-bold text-white">{stats.totalCategories}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#151522] p-5">
          <div className="text-sm text-gray-400">สมาชิกทั้งหมด</div>
          <div className="mt-2 text-3xl font-bold text-white">{stats.totalUsers}</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-white/10 pb-4">
        <button
          type="button"
          onClick={() => setActiveTab("reports")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
            activeTab === "reports"
              ? "border border-red-500/40 bg-red-500/20 text-red-300"
              : "bg-[#151522] text-gray-400 hover:text-white"
          }`}
        >
          <ShieldAlert size={17} />
          รายการแจ้งรายงาน
          {pendingReportsList.length > 0 && (
            <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">
              {pendingReportsList.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("games")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
            activeTab === "games"
              ? "border border-purple-500/40 bg-purple-600/25 text-purple-300"
              : "bg-[#151522] text-gray-400 hover:text-white"
          }`}
        >
          <BookOpen size={17} />
          ตรวจนิยายแยกตามหมวดหมู่ ({games.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("categories")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
            activeTab === "categories"
              ? "border border-purple-500/40 bg-purple-600/25 text-purple-300"
              : "bg-[#151522] text-gray-400 hover:text-white"
          }`}
        >
          <Tags size={17} />
          จัดการหมวดหมู่ ({categories.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
            activeTab === "users"
              ? "border border-purple-500/40 bg-purple-600/25 text-purple-300"
              : "bg-[#151522] text-gray-400 hover:text-white"
          }`}
        >
          <Users size={17} />
          จัดการสมาชิก ({users.length})
        </button>
      </div>

      {/* TAB 1: รายการแจ้งรายงาน (รวมเป็นกลุ่มตามเรื่อง) */}
      {activeTab === "reports" && (
        <div className="space-y-4">
          {pendingReportsList.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#151522] p-4">
              {/* ตัวกรองประเภทการรายงาน */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-gray-400">ประเภทปัญหา:</span>
                <button
                  type="button"
                  onClick={() => setSelectedReportReason("all")}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    selectedReportReason === "all"
                      ? "bg-amber-500 font-semibold text-black"
                      : "border border-white/10 bg-[#0d0d16] text-gray-300 hover:bg-white/10"
                  }`}
                >
                  ทั้งหมด ({categoryFilteredReports.length})
                </button>

                {Object.entries(reportReasonCounts).map(([reasonLabel, count]) => (
                  <button
                    key={reasonLabel}
                    type="button"
                    onClick={() => setSelectedReportReason(reasonLabel)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                      selectedReportReason === reasonLabel
                        ? "bg-amber-500 font-semibold text-black"
                        : "border border-white/10 bg-[#0d0d16] text-gray-300 hover:bg-white/10"
                    }`}
                  >
                    {reasonLabel} ({count})
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* ตัวกรองหมวดหมู่ของนิยาย */}
                <select
                  value={selectedReportCategory}
                  onChange={(e) => setSelectedReportCategory(e.target.value)}
                  aria-label="กรองตามหมวดหมู่นิยาย"
                  className="rounded-xl border border-white/10 bg-[#0d0d16] px-3 py-2 text-xs text-gray-200 outline-none focus:border-purple-500"
                >
                  <option value="all">หมวดหมู่นิยาย: ทั้งหมด</option>
                  {categories.map((cat) => (
                    <option key={cat.category_id} value={String(cat.category_id)}>
                      หมวดหมู่: {cat.name}
                    </option>
                  ))}
                  <option value="uncategorized">ยังไม่ระบุหมวดหมู่</option>
                </select>

              </div>
            </div>
          )}

          {groupedReports.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#151522] p-12 text-center text-gray-400">
              ไม่มีรายการแจ้งรายงานที่รอตรวจสอบในขณะนี้
            </div>
          ) : (
            groupedReports.map((group) => {
              const expanded = Boolean(expandedReportGroups[group.key]);
              const latestReport = group.reports[0];
              const reporterCount = new Set(
                group.reports.map((report) => report.reporter_username).filter(Boolean)
              ).size;
              const reasonCounts = group.reports.reduce((counts, report) => {
                const reason = report.reason || "อื่นๆ";
                counts[reason] = (counts[reason] || 0) + 1;
                return counts;
              }, {});

              return (
                <div
                  key={group.key}
                  className="rounded-2xl border border-red-500/35 bg-[#191420] p-5"
                >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-red-500/20 px-2.5 py-0.5 text-xs font-semibold text-red-300">
                        รอตรวจสอบ {group.totalPendingCount} รายงาน
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-purple-500/20 px-2.5 py-0.5 text-xs font-medium text-purple-300">
                        <Tags size={12} />
                        {group.categoryName || "ยังไม่ระบุหมวดหมู่"}
                      </span>
                      {group.reports.length !== group.totalPendingCount && (
                        <span className="text-xs text-gray-400">
                          ตรงกับตัวกรอง {group.reports.length} รายการ
                        </span>
                      )}
                    </div>

                    <h3 className="text-lg font-bold text-white">
                      {group.title || "(นิยายถูกลบไปแล้ว)"}
                      <span className="ml-2 text-sm font-normal text-gray-400">
                        ผู้แต่ง: @{group.creator || "-"}
                      </span>
                    </h3>

                    <div className="flex flex-wrap items-center gap-2">
                      {Object.entries(reasonCounts).map(([reason, count]) => (
                        <span
                          key={reason}
                          className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200"
                        >
                          {reason} {count > 1 ? `(${count})` : ""}
                        </span>
                      ))}
                      <span className="text-xs text-gray-400">
                        {reporterCount || 1} ผู้แจ้ง · ล่าสุด{" "}
                        {new Date(latestReport.created_at).toLocaleString("th-TH")}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {group.title && group.gameId != null && (
                      <>
                        <Link
                          to={`/games/${group.gameId}`}
                          target="_blank"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-gray-200 hover:bg-white/10"
                        >
                          <ExternalLink size={14} />
                          เปิดดูเรื่องนี้
                        </Link>

                        {group.gameStatus === "published" && (
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleGameStatus({
                                game_id: group.gameId,
                                title: group.title,
                                status: "published",
                              })
                            }
                            disabled={busyId === `game-status-${group.gameId}`}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/30 disabled:opacity-50"
                          >
                            <EyeOff size={14} />
                            ซ่อนเรื่องนี้
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openDeleteModal(group.gameId, group.title)}
                          disabled={busyId === "modal-submit"}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600/25 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-600/40 disabled:opacity-50"
                        >
                          <Trash2 size={14} />
                          ลบนิยายทิ้ง
                        </button>
                      </>
                    )}

                  </div>
                </div>

                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() =>
                    setExpandedReportGroups((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                  }
                  className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-gray-200 transition hover:bg-white/10"
                >
                  {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  {expanded ? "ซ่อนรายละเอียด" : `ดูรายงาน ${group.reports.length} รายการ`}
                </button>

                {expanded && (
                  <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
                    {group.reports.map((report) => (
                      <div
                        key={report.report_id}
                        className="rounded-xl border border-white/10 bg-black/20 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200">
                                {report.reason || "อื่นๆ"}
                              </span>
                              <span className="text-xs text-gray-400">
                                @{report.reporter_username || "ไม่ระบุ"} ·{" "}
                                {new Date(report.created_at).toLocaleString("th-TH")}
                              </span>
                            </div>
                            <p className="text-sm text-gray-300">
                              {report.details?.trim() || "ไม่มีรายละเอียดเพิ่มเติม"}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === `rep-${report.report_id}`}
                              onClick={() => handleResolveReport(report, "resolved")}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/25 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-600/40 disabled:opacity-50"
                            >
                              <CheckCircle2 size={14} />
                              ปิดรายงานนี้
                            </button>
                            <button
                              type="button"
                              disabled={busyId === `rep-${report.report_id}`}
                              onClick={() => handleResolveReport(report, "dismissed")}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-gray-300 hover:bg-white/10 disabled:opacity-50"
                            >
                              <XCircle size={14} />
                              ยกฟ้องรายงานนี้
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: ตรวจนิยายแยกตามหมวดหมู่ */}
      {activeTab === "games" && (
        <div className="space-y-5">
          {/* แถบเลือกหมวดหมู่ */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                selectedCategory === "all"
                  ? "bg-purple-600 text-white"
                  : "border border-white/10 bg-[#151522] text-gray-300 hover:bg-white/10"
              }`}
            >
              ทุกหมวดหมู่ ({categoryCounts.all || 0})
            </button>

            {categories.map((cat) => (
              <button
                key={cat.category_id}
                type="button"
                onClick={() => setSelectedCategory(String(cat.category_id))}
                className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                  String(selectedCategory) === String(cat.category_id)
                    ? "bg-purple-600 text-white"
                    : "border border-white/10 bg-[#151522] text-gray-300 hover:bg-white/10"
                }`}
              >
                {cat.name} ({categoryCounts[cat.category_id] || 0})
              </button>
            ))}

            <button
              type="button"
              onClick={() => setSelectedCategory("uncategorized")}
              className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                selectedCategory === "uncategorized"
                  ? "bg-purple-600 text-white"
                  : "border border-white/10 bg-[#151522] text-gray-300 hover:bg-white/10"
              }`}
            >
              ยังไม่ระบุหมวดหมู่ ({categoryCounts.uncategorized || 0})
            </button>
          </div>

          {/* ช่องค้นหา + ตัวกรองเฉพาะเรื่องที่ถูกรายงาน + ปุ่มสลับมุมมอง */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative w-full max-w-md">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาชื่อเรื่อง หรือ ชื่อผู้แต่ง..."
                  className="w-full rounded-xl border border-white/10 bg-[#151522] py-2.5 pl-10 pr-4 text-sm text-white outline-none focus:border-purple-500"
                />
              </div>

              {/* ตัวกรอง: เฉพาะเรื่องที่มีคนรายงาน */}
              <button
                type="button"
                onClick={() => setOnlyReported((prev) => !prev)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition ${
                  onlyReported
                    ? "border-red-500/50 bg-red-500/20 text-red-200"
                    : "border-white/10 bg-[#151522] text-gray-300 hover:bg-white/10"
                }`}
              >
                <Flag size={14} className={onlyReported ? "text-red-400" : "text-gray-400"} />
                เฉพาะเรื่องที่ถูกรายงาน ({reportedGamesCount})
              </button>
            </div>

            {/* ปุ่มสลับมุมมอง 2 รูปแบบ */}
            <div className="inline-flex rounded-xl border border-white/10 bg-[#151522] p-1">
              <button
                type="button"
                onClick={() => setGameViewMode("card")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  gameViewMode === "card"
                    ? "bg-purple-600 text-white shadow"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <LayoutGrid size={15} />
                แบบการ์ด
              </button>
              <button
                type="button"
                onClick={() => setGameViewMode("table")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  gameViewMode === "table"
                    ? "bg-purple-600 text-white shadow"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <List size={15} />
                แบบตาราง
              </button>
            </div>
          </div>

          {filteredGames.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#151522] p-12 text-center text-gray-400">
              ไม่พบนิยายตามเงื่อนไขที่เลือก
            </div>
          ) : gameViewMode === "card" ? (
            /* รูปแบบที่ 1: แบบการ์ดเห็นภาพปก */
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredGames.map((game) => {
                const coverUrl = resolveCoverUrl(game);
                const reportCount = Number(game.pending_report_count || 0);

                return (
                  <div
                    key={game.game_id}
                    className={`flex flex-col overflow-hidden rounded-2xl border bg-[#151522] transition ${
                      reportCount > 0
                        ? "border-red-500/50 shadow-lg shadow-red-950/20"
                        : "border-white/10 hover:border-purple-500/40"
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0c0c14]">
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt={game.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-gray-600">
                          <ImageIcon size={28} />
                          <span className="text-xs">ไม่มีภาพหน้าปก</span>
                        </div>
                      )}

                      {reportCount > 0 && (
                        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow">
                          <Flag size={11} />
                          ถูกรายงาน {reportCount} ครั้ง
                        </span>
                      )}

                      <span
                        className={`absolute right-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md ${
                          game.status === "published"
                            ? "bg-emerald-500/85 text-white"
                            : "bg-gray-800/85 text-gray-200"
                        }`}
                      >
                        {game.status === "published" ? "เผยแพร่แล้ว" : "ซ่อน / ฉบับร่าง"}
                      </span>

                      <span className="absolute bottom-2.5 left-2.5 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-medium text-purple-300 backdrop-blur-md">
                        {game.category_name || "ยังไม่ระบุหมวดหมู่"}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <h3 className="line-clamp-1 text-base font-bold text-white">
                          {game.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-gray-400">
                          โดย @{game.creator_username || "-"}
                        </p>
                        <p className="mt-2 line-clamp-2 text-xs text-gray-400">
                          {game.description || "ไม่มีคำอธิบายเรื่อง"}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3">
                        <Link
                          to={`/games/${game.game_id}`}
                          target="_blank"
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 py-2 text-xs font-medium text-gray-200 hover:bg-white/10"
                        >
                          <ExternalLink size={14} />
                          เปิดดู
                        </Link>

                        <button
                          type="button"
                          disabled={busyId === `game-status-${game.game_id}`}
                          onClick={() => handleToggleGameStatus(game)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
                        >
                          {game.status === "published" ? (
                            <>
                              <EyeOff size={14} />
                              ซ่อน
                            </>
                          ) : (
                            <>
                              <Eye size={14} />
                              แสดง
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={busyId === `game-del-${game.game_id}`}
                          onClick={() => openDeleteModal(game.game_id, game.title)}
                          title="ลบนิยายถาวร"
                          className="inline-flex items-center justify-center rounded-xl border border-red-500/30 bg-red-500/15 p-2 text-red-300 hover:bg-red-500/30"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* รูปแบบที่ 2: แบบตาราง */
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#151522]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-white/5 text-xs uppercase text-gray-400">
                  <tr>
                    <th className="px-4 py-3.5">ชื่อเรื่อง</th>
                    <th className="px-4 py-3.5">หมวดหมู่</th>
                    <th className="px-4 py-3.5">ผู้แต่ง</th>
                    <th className="px-4 py-3.5">รายงาน</th>
                    <th className="px-4 py-3.5">สถานะ</th>
                    <th className="px-4 py-3.5 text-right">การจัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredGames.map((game) => {
                    const reportCount = Number(game.pending_report_count || 0);
                    return (
                      <tr key={game.game_id} className="hover:bg-white/5">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-white">{game.title}</div>
                          <div className="line-clamp-1 max-w-xs text-xs text-gray-400">
                            {game.description || "ไม่มีคำอธิบาย"}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="rounded-lg bg-purple-500/15 px-2.5 py-1 text-xs text-purple-300">
                            {game.category_name || "ยังไม่ระบุ"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-gray-300">
                          @{game.creator_username || "-"}
                        </td>
                        <td className="px-4 py-3.5">
                          {reportCount > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2.5 py-0.5 text-xs font-semibold text-red-300">
                              <Flag size={11} />
                              {reportCount} ครั้ง
                            </span>
                          ) : (
                            <span className="text-xs text-gray-500">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              game.status === "published"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-gray-500/20 text-gray-300"
                            }`}
                          >
                            {game.status === "published" ? "เผยแพร่แล้ว" : "ซ่อน / ฉบับร่าง"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              to={`/games/${game.game_id}`}
                              target="_blank"
                              title="เปิดดูหน้านิยาย"
                              className="rounded-lg border border-white/10 p-2 text-gray-300 hover:bg-white/10"
                            >
                              <ExternalLink size={15} />
                            </Link>

                            <button
                              type="button"
                              disabled={busyId === `game-status-${game.game_id}`}
                              onClick={() => handleToggleGameStatus(game)}
                              title={game.status === "published" ? "ซ่อนนิยายเรื่องนี้" : "เปิดเผยแพร่"}
                              className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-amber-300 hover:bg-amber-500/20"
                            >
                              {game.status === "published" ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>

                            <button
                              type="button"
                              disabled={busyId === `game-del-${game.game_id}`}
                              onClick={() => openDeleteModal(game.game_id, game.title)}
                              title="ลบนิยายถาวร"
                              className="rounded-lg border border-red-500/30 bg-red-500/15 p-2 text-red-300 hover:bg-red-500/30"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: จัดการหมวดหมู่ */}
      {activeTab === "categories" && (
        <div className="rounded-2xl border border-white/10 bg-[#151522] p-6">
          <form onSubmit={handleAddCategory} className="mb-6 flex max-w-md gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="ชื่อหมวดหมู่ใหม่ เช่น แฟนตาซี, สยองขวัญ..."
              className="flex-1 rounded-xl border border-white/10 bg-[#0d0d16] px-4 py-2.5 text-sm text-white outline-none focus:border-purple-500"
            />
            <button
              type="submit"
              disabled={busyId === "add-cat"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-purple-500"
            >
              <Plus size={16} />
              เพิ่ม
            </button>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {categories.map((cat) => (
              <div
                key={cat.category_id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0d0d16] px-4 py-3"
              >
                <div>
                  <div className="font-medium text-white">{cat.name}</div>
                  <div className="text-xs text-gray-400">
                    {categoryCounts[cat.category_id] || 0} เรื่อง
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === `cat-${cat.category_id}`}
                  onClick={() => handleDeleteCategory(cat)}
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-red-500/15 hover:text-red-300"
                  title="ลบหมวดหมู่"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: จัดการสมาชิก */}
      {activeTab === "users" && (
        <div className="space-y-4">
          {/* ช่องค้นหาชื่อสมาชิก + ตัวกรองสิทธิ์ */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative w-full max-w-md">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  placeholder="ค้นหาชื่อที่แสดง, @username, อีเมล หรือ ID..."
                  className="w-full rounded-xl border border-white/10 bg-[#151522] py-2.5 pl-10 pr-9 text-sm text-white outline-none focus:border-purple-500"
                />
                {userSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setUserSearchQuery("")}
                    title="ล้างคำค้นหา"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:bg-white/10 hover:text-white"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {[
                  { id: "all", label: "ทั้งหมด" },
                  { id: "admin", label: "Admin" },
                  { id: "user", label: "User" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setUserRoleFilter(tab.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                      userRoleFilter === tab.id
                        ? "bg-purple-600 text-white"
                        : "border border-white/10 bg-[#151522] text-gray-300 hover:bg-white/10"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-xs text-gray-400">
              แสดง <span className="font-semibold text-white">{filteredUsers.length}</span> จากทั้งหมด{" "}
              {users.length} บัญชี
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#151522] p-12 text-center text-gray-400">
              ไม่พบสมาชิกที่ตรงกับเงื่อนไขการค้นหา
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#151522]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-white/5 text-xs uppercase text-gray-400">
                  <tr>
                    <th className="px-4 py-3.5">ชื่อที่แสดง</th>
                    <th className="px-4 py-3.5">ชื่อผู้ใช้ (Username)</th>
                    <th className="px-4 py-3.5">อีเมล</th>
                    <th className="px-4 py-3.5">สิทธิ์ปัจจุบัน</th>
                    <th className="px-4 py-3.5 text-right">เปลี่ยนสิทธิ์</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredUsers.map((u) => {
                    const displayName =
                      u.display_name ||
                      u.displayName ||
                      u.pen_name ||
                      u.full_name ||
                      u.name ||
                      "";

                    return (
                      <tr key={u.user_id} className="hover:bg-white/5">
                        <td className="px-4 py-3.5 font-semibold text-white">
                          {displayName || (
                            <span className="font-normal italic text-gray-500">
                              ไม่ได้ตั้งชื่อที่แสดง
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-purple-300">@{u.username}</td>
                        <td className="px-4 py-3.5 text-gray-300">{u.email}</td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              u.role === "admin"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-white/10 text-gray-300"
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={busyId === `user-${u.user_id}`}
                            onClick={() => handleRoleChange(u)}
                            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-gray-200 hover:bg-white/10"
                          >
                            สลับเป็น {u.role === "admin" ? "user" : "admin"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal กรอกเหตุผลเพื่อแจ้งเตือนผู้แต่งเมื่อสั่งซ่อนหรือลบนิยาย */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmModerationAction}
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#171725] p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                {actionModal.type === "hide"
                  ? `ซ่อนนิยาย "${actionModal.title}"`
                  : `ลบนิยาย "${actionModal.title}" ถาวร`}
              </h3>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mb-3 text-xs text-gray-400">
              ข้อความนี้จะถูกส่งไปแจ้งเตือนนักเขียนในหน้าสตูดิโอทันที เพื่อชี้แจงเหตุผลการดำเนินการ
            </p>

            <div className="mb-3 flex flex-wrap gap-1.5">
              {QUICK_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setActionReason(preset)}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-gray-300 hover:bg-purple-600/20 hover:text-purple-200"
                >
                  + {preset}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              required
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="ระบุเหตุผลที่ซ่อนหรือลบนิยายเรื่องนี้..."
              className="w-full rounded-xl border border-white/15 bg-[#0e0e18] p-3 text-sm text-white outline-none focus:border-purple-500"
            />

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-sm text-gray-300 hover:bg-white/5"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={busyId === "modal-submit"}
                className={`rounded-xl px-4 py-2 text-sm font-semibold text-white ${
                  actionModal.type === "hide"
                    ? "bg-amber-600 hover:bg-amber-500"
                    : "bg-red-600 hover:bg-red-500"
                }`}
              >
                {busyId === "modal-submit"
                  ? "กำลังบันทึก..."
                  : actionModal.type === "hide"
                  ? "ยืนยันซ่อนและส่งแจ้งเตือน"
                  : "ยืนยันลบและส่งแจ้งเตือน"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
