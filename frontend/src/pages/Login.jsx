import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const navigate = useNavigate();
  const { login, loginWithGoogle } = useAuth();

  const [form, setForm] = useState({
    email: '',
    password: ''
  });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // วัดความกว้างกรอบปุ่ม Google อัตโนมัติให้พอดีกับทุกขนาดหน้าจอ
  const googleContainerRef = useRef(null);
  const [googleBtnWidth, setGoogleBtnWidth] = useState(280);

  useEffect(() => {
    const el = googleContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const containerWidth = Math.floor(el.getBoundingClientRect().width);
      if (containerWidth > 0) {
        // จำกัดความกว้างสูงสุดไม่เกิน 380px และไม่ต่ำกว่า 200px
        setGoogleBtnWidth(Math.max(200, Math.min(380, containerWidth)));
      }
    };

    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  const handleChange = (event) => {
    setForm({
      ...form,
      [event.target.name]: event.target.value
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(form.email, form.password);
      navigate('/profile', { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    setError('');
    setLoading(true);

    try {
      await loginWithGoogle(credentialResponse.credential);
      navigate('/profile', { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[85vh] items-center justify-center px-4 py-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#171725] p-6 shadow-2xl sm:p-8">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold sm:text-3xl">
            ยินดีต้อนรับกลับมา
          </h1>
          <p className="mt-2 text-sm text-gray-400 sm:text-base">
            เข้าสู่ระบบเพื่ออ่านและแต่งนิยายของคุณต่อ
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="mb-2 block text-sm text-gray-300">
              อีเมล
            </label>
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              required
              autoComplete="email"
              placeholder="กรอกอีเมลของคุณ"
              className="w-full rounded-lg border border-white/10 bg-[#0e0e18] px-4 py-3 text-white outline-none focus:border-purple-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-300">
              รหัสผ่าน
            </label>
            <input
              type="password"
              name="password"
              value={form.password}
              onChange={handleChange}
              required
              autoComplete="current-password"
              placeholder="กรอกรหัสผ่าน"
              className="w-full rounded-lg border border-white/10 bg-[#0e0e18] px-4 py-3 text-white outline-none focus:border-purple-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-purple-600 py-3 font-semibold text-white hover:bg-purple-500 disabled:opacity-50"
          >
            {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-xs uppercase text-gray-400">หรือ</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <div
          ref={googleContainerRef}
          className="flex w-full justify-center overflow-hidden"
        >
          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() => setError('การเข้าสู่ระบบด้วย Google ถูกยกเลิกหรือล้มเหลว')}
            theme="filled_black"
            shape="rectangular"
            size="large"
            width={String(googleBtnWidth)}
          />
        </div>

        <p className="mt-6 text-center text-sm text-gray-400">
          ยังไม่มีบัญชีใช่ไหม?{' '}
          <Link
            to="/register"
            className="font-medium text-purple-400 hover:text-purple-300"
          >
            สมัครสมาชิกใหม่
          </Link>
        </p>
      </div>
    </div>
  );
}