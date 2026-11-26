import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import GameForm from '../components/GameForm';
import { createGame } from '../api/games';
import { createChapter } from '../api/chapters';
import { useToast } from "../components/ui/ToastProvider";

export default function CreateGame() {
  const navigate = useNavigate();
  const { notify } = useToast();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async (data) => {
    setLoading(true);
    setError('');

    try {
      const game = await createGame(data);

      try {
        const chapter = await createChapter(game.game_id, {
          title: 'ตอนที่ 1',
        });

        const chapterId = chapter?.chapter_id ?? chapter?.chapterId;
        if (chapterId) {
          notify("เปิดเรื่องใหม่และเตรียมหน้าเขียนบทเรียบร้อยแล้ว", "success");
          navigate(`/creator/games/${game.game_id}/chapters/${chapterId}/editor`, {
            replace: true,
          });
          return;
        }
      } catch {
        // หากสร้างตอนอัตโนมัติไม่สำเร็จ ให้สำรองพาไปหน้าจัดการข้อมูลเรื่อง
      }

      notify("สร้างเรื่องใหม่เรียบร้อยแล้ว", "success");
      navigate(`/creator/games/${game.game_id}/edit`, {
        replace: true,
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'ไม่สามารถสร้างเรื่องใหม่ได้'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-8 sm:px-5 sm:py-12">
      <Link
        to="/creator"
        className="mb-7 inline-flex min-h-10 items-center gap-2 text-sm text-gray-400 sm:mb-8 hover:text-white"
      >
        <ArrowLeft size={18} />
        กลับไปสตูดิโอนักเขียน
      </Link>

      <h1 className="break-words text-2xl font-bold sm:text-3xl">เปิดเรื่องนิยายใหม่</h1>
      <p className="mb-7 mt-3 break-words text-sm text-gray-400 sm:mb-8 sm:text-base">
        ตั้งชื่อเรื่องและคำโปรย จากนั้นระบบจะพาเข้าสู่หน้าออกแบบฉากและเขียนบททันที
      </p>

      {error && (
        <p role="alert" className="mb-5 break-words rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <GameForm
        onSubmit={handleCreate}
        loading={loading}
        submitLabel="สร้างเรื่องและเริ่มแต่งทันที"
      />
    </main>
  );
}