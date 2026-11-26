import EmptyState from "../components/ui/EmptyState";
import LoadingState from "../components/ui/LoadingState";

import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getMyGames } from "../api/myGames";
import { getSaveSlots } from "../api/saveSlots";

const formatDate = (value) => {
  if (!value) return "ไม่ทราบเวลา";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "ไม่ทราบเวลา";
  }

  return date.toLocaleString("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const getSlotNumber = (slot) => Number(slot.slotNumber ?? slot.slot_number);

const getSlotTime = (slot) => {
  const value = slot.savedAt ?? slot.saved_at;

  if (!value) return 0;

  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
};

const API_ORIGIN = new URL(
  import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  window.location.origin
).origin;

function resolveArtworkUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim(), API_ORIGIN);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    return url.href;
  } catch {
    return "";
  }
}

function MyGameArtwork({ game }) {
  const candidates = [game.coverUrl, game.thumbnailUrl]
    .map(resolveArtworkUrl)
    .filter((url, index, all) => url && all.indexOf(url) === index);
  const [attempt, setAttempt] = useState(0);
  const src = candidates[attempt];
  return src ? (
    <img
      key={src}
      src={src}
      alt={game.title}
      loading="lazy"
      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
      onError={() => setAttempt((current) => current + 1)}
    />
  ) : (
    <div
      className="flex h-full items-center justify-center text-4xl"
      role="img"
      aria-label="ไม่มีภาพปกนิยาย"
    >
      📖
    </div>
  );
}

export default function MyGames() {
  const navigate = useNavigate();

  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [continuingGameId, setContinuingGameId] = useState(null);
  const [continueError, setContinueError] = useState("");

  const loadGames = async () => {
    try {
      setLoading(true);
      setError("");

      const result = await getMyGames();

      if (!result.success) {
        throw new Error("ไม่สามารถโหลดรายการนิยายในชั้นหนังสือได้");
      }

      setGames(Array.isArray(result.games) ? result.games : []);
    } catch (err) {
      console.error("Load My Games Error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "เกิดข้อผิดพลาดในการโหลดชั้นหนังสือ"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGames();
  }, []);

  const recentlyPlayed = [...games]
    .sort((a, b) => {
      const aTime = new Date(a.lastPlayedAt || 0).getTime();
      const bTime = new Date(b.lastPlayedAt || 0).getTime();
      return bTime - aTime;
    })
    .slice(0, 5);

  const handleContinue = async (game) => {
    if (continuingGameId !== null) return;

    try {
      setContinuingGameId(game.gameId);
      setContinueError("");

      if (game.hasAutoSave) {
        navigate(`/games/${game.gameId}/play?continue=auto`);
        return;
      }

      const slots = await getSaveSlots(game.gameId);

      const validSlots = (Array.isArray(slots) ? slots : [])
        .filter((slot) => {
          const slotNumber = getSlotNumber(slot);
          return (
            Number.isInteger(slotNumber) &&
            slotNumber >= 1 &&
            slotNumber <= 3
          );
        })
        .sort((a, b) => getSlotTime(b) - getSlotTime(a));

      if (validSlots.length > 0) {
        const slotNumber = getSlotNumber(validSlots[0]);
        navigate(`/games/${game.gameId}/play?slot=${slotNumber}`);
        return;
      }

      navigate(`/games/${game.gameId}/play`);
    } catch (err) {
      console.error("Continue Playing Error:", err);

      setContinueError(
        err.response?.data?.message ||
          err.message ||
          "ไม่สามารถโหลดข้อมูลเพื่ออ่านต่อได้"
      );
    } finally {
      setContinuingGameId(null);
    }
  };

  const GameCard = ({ game }) => {
    const isContinuing = continuingGameId === game.gameId;

    return (
      <div
        tabIndex={0}
        className="group relative flex w-full max-w-[235px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#171722] transition duration-200 hover:-translate-y-1 hover:border-purple-500/50 focus-within:border-purple-500/50"
      >
        {/* ส่วนภาพปก + Overlay ปุ่มเล่นที่จะโผล่เมื่อเอาเมาส์ชี้ */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#252536]">
          <MyGameArtwork
            key={`${game.gameId}-${game.coverUrl || ""}-${game.thumbnailUrl || ""}`}
            game={game}
          />

          {/* ป้ายสถานะเซฟเล็กๆ มุมขวาบน (ซ่อนเมื่อเอาเมาส์ชี้) */}
          {(game.hasAutoSave || game.manualSlotCount > 0) && (
            <div className="absolute right-2 top-2 z-10 flex flex-wrap justify-end gap-1 transition-opacity duration-200 group-hover:opacity-0">
              {game.hasAutoSave && (
                <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium text-emerald-300 backdrop-blur-sm">
                  บันทึกอัตโนมัติ
                </span>
              )}
              {!game.hasAutoSave && game.manualSlotCount > 0 && (
                <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium text-blue-300 backdrop-blur-sm">
                  ที่คั่น {game.manualSlotCount}
                </span>
              )}
            </div>
          )}

          {/* ม่านปุ่มควบคุมที่โผล่ขึ้นมาเมื่อ Hover หรือแตะ */}
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-[#0d0d16]/85 p-3 opacity-0 backdrop-blur-[2px] transition-all duration-200 group-hover:opacity-100 group-focus-within:opacity-100">
            <button
              type="button"
              onClick={() => handleContinue(game)}
              disabled={continuingGameId !== null}
              className="w-full translate-y-2 rounded-lg bg-purple-600 px-3 py-2 text-xs font-semibold text-white shadow-lg transition-all duration-200 hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50 group-hover:translate-y-0 group-focus-within:translate-y-0"
            >
              {isContinuing ? "กำลังโหลด..." : "▶ อ่านต่อ"}
            </button>

            <div className="grid w-full translate-y-2 grid-cols-2 gap-1.5 transition-all duration-200 group-hover:translate-y-0 group-focus-within:translate-y-0">
              <Link
                to={`/games/${game.gameId}/play`}
                className="rounded-lg border border-white/20 bg-white/10 px-2 py-1.5 text-center text-[11px] font-medium text-gray-100 transition hover:bg-white/20"
              >
                เริ่มใหม่
              </Link>

              <Link
                to={`/games/${game.gameId}`}
                className="rounded-lg border border-white/20 bg-white/10 px-2 py-1.5 text-center text-[11px] font-medium text-gray-100 transition hover:bg-white/20"
              >
                รายละเอียด
              </Link>
            </div>

            <p className="mt-0.5 text-[10px] text-gray-400">
              ล่าสุด: {formatDate(game.lastPlayedAt)}
            </p>
          </div>
        </div>

        {/* ส่วนล่างปิดไว้โชว์แค่ชื่อเรื่องให้ดูคลีน */}
        <div className="px-3.5 py-2.5">
          <h3
            title={game.title}
            className="truncate text-sm font-semibold text-white transition-colors group-hover:text-purple-300"
          >
            {game.title}
          </h3>
        </div>
      </div>
    );
  };

  if (loading) {
    return <LoadingState message="กำลังโหลดชั้นหนังสือ..." fullPage />;
  }

  if (error) {
    return (
      <main className="mx-auto max-w-7xl px-6 py-16 text-center">
        <h1 className="text-2xl font-bold">ไม่สามารถโหลดชั้นหนังสือได้</h1>

        <p className="mt-3 text-red-400">{error}</p>

        <button
          type="button"
          onClick={loadGames}
          className="mt-6 rounded-lg bg-purple-600 px-5 py-2 hover:bg-purple-500"
        >
          ลองอีกครั้ง
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">ชั้นหนังสือของฉัน</h1>

        <p className="mt-2 text-sm text-gray-400 sm:text-base">
          รวมนิยายที่คุณเคยอ่านและบันทึกที่คั่นหนังสือไว้
        </p>
      </header>

      {continueError && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
        >
          {continueError}
        </div>
      )}

      {games.length === 0 ? (
        <EmptyState
          title="ยังไม่มีนิยายในชั้นหนังสือ"
          description="เริ่มอ่านนิยายและบันทึกความคืบหน้า แล้วเรื่องที่คุณอ่านจะปรากฏที่นี่"
          action={
            <Link
              to="/games"
              className="inline-flex w-full justify-center rounded-lg bg-purple-600 px-6 py-3 text-white transition hover:bg-purple-500 sm:w-auto"
            >
              สำรวจคลังนิยาย
            </Link>
          }
        />
      ) : (
        <>
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold">อ่านล่าสุด</h2>

              <span className="text-sm text-gray-400">
                {recentlyPlayed.length} เรื่องล่าสุด
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(210px,235px))]">
              {recentlyPlayed.map((game) => (
                <GameCard key={`recent-${game.gameId}`} game={game} />
              ))}
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold">
                นิยายทั้งหมดในชั้นหนังสือ
              </h2>

              <span className="text-sm text-gray-400">{games.length} เรื่อง</span>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(210px,235px))]">
              {games.map((game) => (
                <GameCard key={`all-${game.gameId}`} game={game} />
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}