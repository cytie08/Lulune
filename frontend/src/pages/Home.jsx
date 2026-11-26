import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Sparkles,
  PenLine,
  Flame,
  ArrowRight,
  Clock,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getPublishedGames } from "../api/games";
import GameCard from "../components/GameCard";

export default function Home() {
  const { user } = useAuth();
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadGames = async () => {
      try {
        setLoading(true);
        const data = await getPublishedGames();
        if (active) {
          setGames(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error("Home load games error:", err);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadGames();
    return () => {
      active = false;
    };
  }, []);

  // จัดอันดับนิยายยอดนิยม Top 4 (เรียงตามยอดเข้าเล่น -> คะแนนดาว -> มาใหม่)
  const trendingGames = useMemo(() => {
    return [...games]
      .sort((a, b) => {
        const playDiff = Number(b.play_count || 0) - Number(a.play_count || 0);
        if (playDiff !== 0) return playDiff;
        const ratingDiff =
          Number(b.average_rating || 0) - Number(a.average_rating || 0);
        if (ratingDiff !== 0) return ratingDiff;
        return Number(b.game_id || 0) - Number(a.game_id || 0);
      })
      .slice(0, 4);
  }, [games]);

  // นิยายอัปเดตใหม่ล่าสุด 4 เรื่อง
  const newestGames = useMemo(() => {
    return [...games]
      .sort((a, b) => Number(b.game_id || 0) - Number(a.game_id || 0))
      .slice(0, 4);
  }, [games]);

  return (
    <div>
      {/* Hero Banner */}
      <section className="relative overflow-hidden px-5 py-24 text-center sm:py-28">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#37215d_0%,#09090f_65%)]" />

        <div className="relative mx-auto max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-4 py-2 text-sm text-purple-300">
            <Sparkles size={16} />
            โลกแห่งนิยายภาพไร้ขีดจำกัด
          </div>

          <h1 className="text-4xl font-extrabold leading-tight md:text-6xl">
            ทุกเรื่องราวเริ่มต้น
            <span className="block text-purple-400">จากทางเลือกของคุณ</span>
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-gray-400">
            อ่านนิยายภาพแบบอินเทอร์แอคทีฟ กำหนดเส้นทางเนื้อเรื่องด้วยตัวเอง
            หรือลงมือแต่งนิยายเรื่องแรกของคุณได้ทันที
          </p>

          <div className="mt-9 flex flex-wrap justify-center gap-4">
            <Link
              to="/games"
              className="flex items-center gap-2 rounded-xl bg-purple-600 px-6 py-3 font-semibold transition hover:bg-purple-500"
            >
              <BookOpen size={19} />
              สำรวจนิยายทั้งหมด
            </Link>

            <Link
              to={user ? "/creator" : "/register"}
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3 font-semibold transition hover:bg-white/10"
            >
              <PenLine size={19} />
              เริ่มแต่งนิยาย
            </Link>
          </div>
        </div>
      </section>

      {/* หมวดนิยายยอดนิยม (Trending) */}
      <section id="explore" className="mx-auto max-w-6xl px-5 py-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-400">
              <Flame size={17} className="fill-amber-400 text-amber-400" />
              TRENDING NOW
            </div>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              นิยายยอดนิยม
            </h2>
            <p className="mt-1 text-sm text-gray-400">
              เรื่องฮิตที่มีผู้เข้าเล่นและรีวิวสูงสุดในชุมชน
            </p>
          </div>

          <Link
            to="/games"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-purple-400 transition hover:text-purple-300"
          >
            ดูทั้งหมด
            <ArrowRight size={16} />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="aspect-[3/4] animate-pulse rounded-xl border border-white/10 bg-[#171725]"
              />
            ))}
          </div>
        ) : trendingGames.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#171725] px-6 py-16 text-center">
            <BookOpen size={38} className="mx-auto mb-4 text-purple-400" />
            <h3 className="text-lg font-semibold">
              ยังไม่มีนิยายที่เผยแพร่ในขณะนี้
            </h3>
            <p className="mt-2 text-sm text-gray-400">
              เป็นนักเขียนคนแรกที่เผยแพร่ผลงานสู่ชุมชนของเรา!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 justify-items-center gap-5 sm:grid-cols-3 md:grid-cols-4">
            {trendingGames.map((game) => (
              <GameCard key={game.game_id} game={game} />
            ))}
          </div>
        )}
      </section>

      {/* หมวดนิยายมาใหม่ล่าสุด */}
      {!loading && newestGames.length > 0 && (
        <section className="mx-auto max-w-6xl px-5 pb-16 pt-6">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="mb-1 inline-flex items-center gap-1.5 text-sm font-semibold text-purple-400">
                <Clock size={16} />
                NEW RELEASES
              </div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">
                นิยายอัปเดตใหม่
              </h2>
            </div>

            <Link
              to="/games"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-purple-400 transition hover:text-purple-300"
            >
              เข้าคลังนิยาย
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="grid grid-cols-2 justify-items-center gap-5 sm:grid-cols-3 md:grid-cols-4">
            {newestGames.map((game) => (
              <GameCard key={game.game_id} game={game} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}