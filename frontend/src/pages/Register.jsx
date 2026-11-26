import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [form, setForm] = useState({
    username: '',
    display_name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (event) => {
    setForm({
      ...form,
      [event.target.name]: event.target.value
    });
  };

  const translateRegisterError = (err) => {
    if (!err.response) {
      return 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ (กรุณาตรวจสอบว่าเปิดรัน Backend ที่พอร์ต 5000 และตั้งค่า VITE_API_URL ถูกต้อง)';
    }

    const serverMsg = err.response.data?.message || '';
    const map = {
      'Invalid registration data': 'ข้อมูลการสมัครไม่ครบถ้วนหรือไม่ถูกต้อง',
      'Invalid username, email or password':
        'รูปแบบข้อมูลไม่ถูกต้อง (ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษ ตัวเลข หรือ _ ยาว 3–50 ตัวอักษร และรหัสผ่านต้องมีอย่างน้อย 8 ตัว)',
      'Email already registered': 'อีเมลนี้ถูกใช้งานแล้ว กรุณาใช้อีเมลอื่นหรือเข้าสู่ระบบ',
      'Username or email already exists': 'ชื่อผู้ใช้ (Username) หรืออีเมลนี้มีคนใช้แล้ว',
      'Internal server error': 'เกิดข้อผิดพลาดที่ฐานข้อมูล/เซิร์ฟเวอร์ (ตรวจสอบ Terminal ของ Backend)'
    };

    return map[serverMsg] || serverMsg || `สมัครสมาชิกไม่สำเร็จ (รหัสข้อผิดพลาด: ${err.response.status})`;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const cleanUsername = form.username.trim();
    if (!/^[a-zA-Z0-9_]{3,50}$/.test(cleanUsername)) {
      setError('ชื่อผู้ใช้ (Username) ต้องเป็นภาษาอังกฤษ ตัวเลข หรือ _ เท่านั้น และยาว 3–50 ตัวอักษร (ห้ามเว้นวรรค)');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
      return;
    }

    if (form.password.length < 8) {
      setError('รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร');
      return;
    }

    setLoading(true);

    try {
      await register({
        username: cleanUsername,
        display_name: form.display_name,
        email: form.email,
        password: form.password
      });

      navigate('/login', {
        replace: true,
        state: { registered: true }
      });
    } catch (err) {
      setError(translateRegisterError(err));
    } finally {
      setLoading(false);
    }
  };

  const fields = [
    {
      name: 'username',
      label: 'ชื่อผู้ใช้ (Username)',
      type: 'text',
      placeholder: 'ภาษาอังกฤษ ตัวเลข หรือ _ (3-50 ตัวอักษร)'
    },
    {
      name: 'display_name',
      label: 'นามปากกา / ชื่อที่แสดง',
      type: 'text',
      placeholder: 'ชื่อที่จะแสดงให้นักอ่านเห็น'
    },
    {
      name: 'email',
      label: 'อีเมล',
      type: 'email',
      placeholder: 'you@example.com'
    },
    {
      name: 'password',
      label: 'รหัสผ่าน',
      type: 'password',
      placeholder: 'อย่างน้อย 8 ตัวอักษร'
    },
    {
      name: 'confirmPassword',
      label: 'ยืนยันรหัสผ่าน',
      type: 'password',
      placeholder: 'กรอกรหัสผ่านอีกครั้ง'
    }
  ];

  return (
    <div className="flex min-h-[85vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#171725] p-8 shadow-2xl">
        <div className="mb-7 text-center">
          <h1 className="text-3xl font-bold">
            สมัครสมาชิกใหม่
          </h1>
          <p className="mt-2 text-gray-400">
            เริ่มต้นเส้นทางนักเขียนและนักอ่านนิยายภาพของคุณ
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm leading-relaxed text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {fields.map((field) => (
            <div key={field.name}>
              <label className="mb-2 block text-sm text-gray-300">
                {field.label}
              </label>

              <input
                type={field.type}
                name={field.name}
                value={form[field.name]}
                onChange={handleChange}
                required={field.name !== 'display_name'}
                minLength={
                  field.name === 'password' ? 8 : undefined
                }
                placeholder={field.placeholder}
                className="w-full rounded-lg border border-white/10 bg-[#0e0e18] px-4 py-3 text-white outline-none focus:border-purple-500"
              />
            </div>
          ))}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-purple-600 py-3 font-semibold text-white hover:bg-purple-500 disabled:opacity-50"
          >
            {loading ? 'กำลังสร้างบัญชี...' : 'สมัครสมาชิก'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-400">
          มีบัญชีอยู่แล้ว?{' '}
          <Link to="/login" className="text-purple-400">
            เข้าสู่ระบบ
          </Link>
        </p>
      </div>
    </div>
  );
}