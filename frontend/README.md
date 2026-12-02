# Lulune Frontend

เว็บสำหรับค้นหาและเล่น Visual Novel จัดการผลงาน เขียนฉากแบบกราฟ และดูแลเนื้อหา ใช้ React, Vite, React Router, Tailwind CSS และ React Flow ส่วนข้อมูลและการยืนยันตัวตนเรียกผ่าน Backend API

## เปิดใช้งานในเครื่อง

ใช้ Node.js 22.12 ขึ้นไปพร้อม npm และเปิด Backend ตาม [คู่มือหลัก](../README.md) ก่อน คำสั่งต่อไปนี้เริ่มจากโฟลเดอร์หลักของ Lulune

```sh
cd frontend
npm install
```

สร้าง `.env` ในโฟลเดอร์ `frontend`

```dotenv
VITE_API_URL=http://localhost:5000/api
VITE_GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID
```

`VITE_API_URL` เป็น URL ของ Backend ที่ลงท้ายด้วย `/api` สำหรับการเข้าสู่ระบบด้วย Google ให้ใช้ Client ID เดียวกับ `GOOGLE_CLIENT_ID` ฝั่ง Backend และเพิ่ม URL ของ Frontend ใน Authorized JavaScript origins ใน Google Cloud Console ค่า `VITE_` อ่านได้จากชุดไฟล์เว็บ ให้เก็บรหัสผ่านและคีย์ลับไว้ฝั่ง Backend [คู่มือตัวแปรสภาพแวดล้อม Vite](https://vite.dev/guide/env-and-mode)

```sh
npm run dev
```

เปิด URL ที่ Vite แสดง ซึ่งปกติคือ `http://localhost:5173` หากใช้พอร์ตอื่น ให้ปรับ `FRONTEND_URL` ของ Backend ให้ตรงกัน

## คำสั่ง

| คำสั่ง | การทำงาน |
| --- | --- |
| `npm run dev` | เปิด Vite Dev Server |
| `npm run lint` | ตรวจโค้ดด้วย Oxlint |
| `npm run build` | สร้างเว็บสำหรับเผยแพร่ใน `dist/` |
| `npm run preview` | เปิดดูเว็บจาก `dist/` หลัง build |

หากตรวจผ่าน Preview ในเครื่อง ให้เพิ่ม origin ที่ Preview แสดงในรายการ `FRONTEND_URL` ของ Backend ซึ่งรองรับหลาย origin คั่นด้วยจุลภาค

## เส้นทางหน้าเว็บ

| เส้นทาง | การใช้งาน |
| --- | --- |
| `/games`, `/games/:gameId`, `/games/:gameId/play` | ค้นหา ดูรายละเอียด และเล่นเกมที่เผยแพร่ |
| `/my-games`, `/profile` | ชั้นหนังสือและข้อมูลโปรไฟล์สำหรับสมาชิก |
| `/creator` | พื้นที่สร้างเกม จัดการตอน สื่อ และตัวละคร |
| `/creator/games/:gameId/chapters/:chapterId/editor` | ตัวแก้ไขเนื้อเรื่องแบบกราฟ |
| `/admin` | หน้าผู้ดูแลสำหรับบัญชีบทบาท `admin` |

หน้ารายละเอียดเกมให้สมาชิกเลือกเหตุผลรายงานจาก 5 ตัวเลือกใน [GameDetails.jsx](src/pages/GameDetails.jsx) หน้าผู้ดูแลสร้างตัวกรองเหตุผลจากรายงานที่รอตรวจสอบในหมวดเกมที่เลือก

## เผยแพร่

ตั้งค่า `VITE_API_URL` และ `VITE_GOOGLE_CLIENT_ID` ก่อน build และใช้ `dist/` เป็นโฟลเดอร์เผยแพร่ ตั้ง Static Hosting ให้ส่ง `index.html` สำหรับหน้าเว็บย่อยเพื่อให้ React Router จัดเส้นทาง ดู [ขั้นตอน Deploy บน Render](../README.md#7-deploy-frontend-บน-render-static-site)
