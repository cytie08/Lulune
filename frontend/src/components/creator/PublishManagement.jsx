import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../ui/ToastProvider';
import useConfirm from '../ui/useConfirm';
import {
  Upload,
  History,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2
} from 'lucide-react';

import {
  publishGame,
  getGameVersions
} from '../../api/publishing';

export default function PublishManagement({
  gameId,
  game,
  onPublished
}) {
  const { notify } = useToast();
  const { confirm, dialog } = useConfirm();
  const [versions, setVersions] = useState([]);
  const [versionName, setVersionName] = useState('');
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const isPublished =
    game?.status === 'published' &&
    game?.published_version_id != null;

  const currentVersion = versions.find(
    (version) =>
      Number(version.version_id) ===
      Number(game?.published_version_id)
  );

  const loadVersions = useCallback(async () => {
    if (!gameId) return;

    try {
      setLoading(true);
      setError('');

      const data = await getGameVersions(gameId);
      setVersions(Array.isArray(data) ? data : []);

    } catch (err) {
      setError(
        err.response?.data?.message ||
        'ไม่สามารถโหลดประวัติเวอร์ชันได้'
      );

    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const handlePublish = async () => {
    if (publishing) return;

    const confirmed = await confirm({
      title: isPublished ? 'เผยแพร่เวอร์ชันใหม่?' : 'เผยแพร่นิยายเรื่องนี้?',
      description: isPublished
        ? 'ต้องการเผยแพร่เนื้อหาเวอร์ชันใหม่ให้นักอ่านเข้าเล่นใช่หรือไม่?'
        : 'ต้องการเปิดเผยแพร่นิยายเรื่องนี้เป็นครั้งแรกใช่หรือไม่?',
      confirmLabel: 'เผยแพร่เลย',
      cancelLabel: 'ยกเลิก'
    });

    if (!confirmed) return;

    try {
      setPublishing(true);
      setError('');
      setMessage('');

      const result = await publishGame(
        gameId,
        versionName.trim()
      );

      setMessage(
        `เผยแพร่เรียบร้อยแล้ว (เวอร์ชัน ${result.version.versionNumber})`
      );

      notify('เผยแพร่นิยายเรียบร้อยแล้ว', 'success');
      setVersionName('');

      await loadVersions();

      if (onPublished) {
        await onPublished();
      }

    } catch (err) {
      const response = err.response?.data;

      if (Array.isArray(response?.errors)) {
        const details = response.errors
          .map((chapter) => {
            const problems = chapter.errors?.join(', ') || '';
            return `${chapter.chapterTitle}: ${problems}`;
          })
          .join('\n');

        setError(details || 'ตรวจสอบความถูกต้องของเนื้อเรื่องไม่ผ่าน');
      } else {
        setError(
          response?.message || 'ไม่สามารถเผยแพร่นิยายได้'
        );
      }

    } finally {
      setPublishing(false);
    }
  };

  const formatDate = (value) => {
    if (!value) return '-';

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? '-'
      : date.toLocaleString('th-TH', {
          dateStyle: 'medium',
          timeStyle: 'short'
        });
  };

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#171725] p-5 text-white">

      {/* ส่วนหัว */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Upload size={19} className="text-purple-400" />
            การเผยแพร่นิยาย
          </h2>

          <p className="mt-1 text-sm text-gray-400">
            เปิดให้นักอ่านเข้าเล่นนิยายของคุณ และจัดการประวัติการอัปเดตเวอร์ชัน
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            isPublished
              ? 'bg-green-500/15 text-green-400'
              : 'bg-yellow-500/15 text-yellow-400'
          }`}
        >
          {isPublished ? 'เผยแพร่แล้ว' : 'ฉบับร่าง'}
        </span>
      </div>

      {/* เวอร์ชันปัจจุบัน */}
      <div className="rounded-xl border border-white/10 bg-[#10101b] p-4">
        <p className="text-xs tracking-wide text-gray-500">
          เวอร์ชันที่เผยแพร่อยู่ในปัจจุบัน
        </p>

        {isPublished ? (
          <div className="mt-3">
            <p className="text-lg font-semibold text-white">
              {currentVersion
                ? `เวอร์ชัน ${currentVersion.version_number}`
                : 'เผยแพร่แล้ว'}
            </p>

            <p className="mt-1 text-sm text-gray-400">
              {currentVersion?.version_name || 'เวอร์ชันปัจจุบัน'}
            </p>

            {currentVersion && (
              <p className="mt-2 text-xs text-gray-500">
                เผยแพร่เมื่อ: {formatDate(currentVersion.published_at)}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-gray-400">
            นิยายเรื่องนี้ยังไม่เคยถูกเผยแพร่
          </p>
        )}
      </div>

      {/* ฟอร์มกดเผยแพร่ */}
      <div className="space-y-3">
        <label
          htmlFor="publish-version-name"
          className="block text-sm font-medium text-gray-300"
        >
          ชื่อเวอร์ชัน
        </label>

        <input
          id="publish-version-name"
          type="text"
          maxLength={100}
          value={versionName}
          onChange={(e) => setVersionName(e.target.value)}
          placeholder="เช่น เปิดตัวครั้งแรก, อัปเดตตอนที่ 2"
          className="w-full rounded-lg border border-white/10 bg-[#10101b] px-4 py-3 text-sm text-white outline-none focus:border-purple-500"
        />

        <p className="text-xs text-gray-500">
          เว้นว่างไว้เพื่อให้ระบบตั้งชื่อเวอร์ชันให้อัตโนมัติ
        </p>

        <button
          type="button"
          onClick={handlePublish}
          disabled={publishing || loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {publishing ? (
            <>
              <Loader2 size={17} className="animate-spin" />
              กำลังเผยแพร่...
            </>
          ) : (
            <>
              <Upload size={17} />
              {isPublished
                ? 'เผยแพร่เวอร์ชันใหม่'
                : 'เผยแพร่นิยาย'}
            </>
          )}
        </button>
      </div>

      {/* แจ้งเตือนสำเร็จ */}
      {message && (
        <div className="flex items-start gap-2 rounded-lg border border-green-500/20 bg-green-500/10 p-3 text-sm text-green-300">
          <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* แจ้งเตือนข้อผิดพลาด */}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <p className="whitespace-pre-wrap">{error}</p>
        </div>
      )}

      {/* ประวัติเวอร์ชัน */}
      <div className="border-t border-white/10 pt-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-semibold">
            <History size={18} className="text-purple-400" />
            ประวัติการอัปเดตเวอร์ชัน
          </h3>

          <button
            type="button"
            onClick={loadVersions}
            disabled={loading || publishing}
            title="รีเฟรชรายการเวอร์ชัน"
            aria-label="รีเฟรชรายการเวอร์ชัน"
            className="text-gray-400 hover:text-white disabled:opacity-40"
          >
            <RefreshCw
              size={17}
              className={loading ? 'animate-spin' : ''}
            />
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-gray-400">
            กำลังโหลดข้อมูลเวอร์ชัน...
          </p>
        ) : versions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/10 p-5 text-center text-sm text-gray-500">
            ยังไม่มีประวัติการเผยแพร่เวอร์ชัน
          </p>
        ) : (
          <div className="space-y-3">
            {versions.map((version) => {
              const isCurrent =
                Number(version.version_id) ===
                Number(game?.published_version_id);

              return (
                <div
                  key={version.version_id}
                  className="rounded-xl border border-white/10 bg-[#10101b] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-white">
                        v{version.version_number}
                        {' — '}
                        {version.version_name ||
                          `เวอร์ชัน ${version.version_number}`}
                      </p>

                      <p className="mt-2 text-xs text-gray-500">
                        {formatDate(version.published_at)}
                      </p>
                    </div>

                    {isCurrent && (
                      <span className="rounded-full bg-green-500/15 px-2.5 py-1 text-xs text-green-400">
                        ใช้งานอยู่
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {dialog}
    </section>
  );
}