import EmptyState from "../components/ui/EmptyState";
import LoadingState from "../components/ui/LoadingState";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, BookOpen, Layers, AlertTriangle, Check } from "lucide-react";

import { getMyGames, getMyGame } from "../api/games";
import GameCard from "../components/GameCard";
import api from "../api/axios";

export default function CreatorDashboard() {
  const [games, setGames] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadGames = async () => {
      try {
        const [data, notifRes] = await Promise.all([
          getMyGames(),
          api.get("/admin/my-notifications").catch(() => ({ data: { notifications: [] } })),
        ]);

        const list = Array.isArray(data) ? data : [];

        if (active) {
          setNotifications(notifRes.data?.notifications || []);
        }

        const withDraftArtwork = await Promise.all(
          list.map(async (game) => {
            try {
              const draft = await getMyGame(game.game_id);
              return {
                ...game,
                cover_url: draft.cover_url ?? null,
                thumbnail_url: draft.thumbnail_url ?? null,
              };
            } catch (err) {
              console.warn(`Could not load draft artwork for game ${game.game_id}`, err);
              return { ...game, cover_url: null, thumbnail_url: null };
            }
          })
        );
        if (active) setGames(withDraftArtwork);
      } catch {
        if (active) {
          setError("ไม่สามารถโหลดรายการนิยายของคุณได้");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadGames();

    return () => {
      active = false;
    };
  }, []);

  const handleDismissNotification = async (notificationId) => {
    try {
      await api.patch(`/admin/my-notifications/${notificationId}/read`);
      setNotifications((prev) =>
        prev.filter((item) => item.notification_id !== notificationId)
      );
    } catch (err) {
      console.error("Dismiss notification error:", err);
    }
  };

  const draftCount = games.filter((game) => game.status === "draft").length;

  const publishedCount = games.filter((game) => game.status === "published").length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-5 sm:py-12">
      {/* กล่องแจ้งเตือนจากผู้ดูแลระบบเมื่อนิยายถูกซ่อนหรือลบ */}
      {notifications.length > 0 && (
        <div className="mb-8 space-y-3">
          {notifications.map((notif) => (
            <div
              key={notif.notification_id}
              className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4 sm:p-5 ${
                notif.action_type === "deleted"
                  ? "border-red-500/40 bg-red-500/10"
                  : "border-amber-500/40 bg-amber-500/10"
              }`}
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  size={20}
                  className={`mt-0.5 shrink-0 ${
                    notif.action_type === "deleted" ? "text-red-400" : "text-amber-400"
                  }`}
                />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white">
                    {notif.action_type === "deleted"
                      ? `ผู้ดูแลระบบได้ลบนิยาย "${notif.game_title}" ออกจากระบบ`
                      : `ผู้ดูแลระบบได้ซ่อนการเผยแพร่นิยาย "${notif.game_title}"`}
                  </div>
                  <p className="text-sm text-gray-200">
                    เหตุผล: <span className="font-medium">{notif.reason}</span>
                  </p>
                  <p className="text-xs text-gray-400">
                    {new Date(notif.created_at).toLocaleString("th-TH")}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleDismissNotification(notif.notification_id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/20"
              >
                <Check size={14} />
                รับทราบ
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mb-10 flex flex-wrap items-center justify-between gap-5">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">สตูดิโอนักเขียน</h1>
          <p className="mt-2 text-sm text-gray-400 sm:text-base">
            สร้างและจัดการผลงานนิยายภาพของคุณ
          </p>
        </div>

        <Link
          to="/creator/games/new"
          className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-3 font-semibold hover:bg-purple-500"
        >
          <Plus size={19} />
          แต่งนิยายเรื่องใหม่
        </Link>
      </div>

      <div className="mb-10 grid gap-4 sm:grid-cols-3">
        {[
          { label: "นิยายทั้งหมด", value: games.length, icon: BookOpen },
          { label: "ฉบับร่าง (ยังไม่เผยแพร่)", value: draftCount, icon: Layers },
          { label: "เผยแพร่แล้ว", value: publishedCount, icon: BookOpen },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-white/10 bg-[#171725] p-6"
          >
            <stat.icon className="mb-4 text-purple-400" size={24} />
            <p className="text-sm text-gray-400">{stat.label}</p>
            <p className="mt-2 text-3xl font-bold">{stat.value}</p>
          </div>
        ))}
      </div>

      <h2 className="mb-5 text-xl font-semibold sm:text-2xl">ผลงานของฉัน</h2>

      {loading ? (
        <LoadingState message="กำลังโหลดผลงานของคุณ..." />
      ) : error ? (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      ) : games.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="คุณยังไม่มีผลงานนิยาย"
          description="เริ่มต้นสร้างนิยายภาพเรื่องแรกของคุณได้เลย"
          action={
            <Link
              to="/creator/games/new"
              className="inline-flex w-full justify-center rounded-xl bg-purple-600 px-6 py-3 font-semibold text-white hover:bg-purple-500 sm:w-auto"
            >
              สร้างเรื่องใหม่
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(210px,235px))]">
          {games.map((game) => (
            <GameCard key={game.game_id} game={game} creatorMode />
          ))}
        </div>
      )}
    </main>
  );
}