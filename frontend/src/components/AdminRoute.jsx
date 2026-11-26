import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function AdminRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-gray-400">
        กำลังตรวจสอบสิทธิ์การเข้าถึง...
      </div>
    );
  }

  // ถ้ายังไม่ล็อกอิน หรือ role ไม่ใช่ admin ให้ดีดกลับหน้าหลักทันที
  if (!user || user.role !== "admin") {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}