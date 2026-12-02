# Lulune — Visual Novel Platform 🎮

แพลตฟอร์มเว็บสำหรับ **สร้าง เผยแพร่ และเล่นเกม Visual Novel** ผู้สร้างสามารถจัดการเนื้อเรื่องแบบแยก Chapter, สร้าง Dialogue/Choice แบบแตกแขนง, จัดการตัวละครและภาพประกอบ และเผยแพร่เกมเป็นเวอร์ชัน ส่วนผู้เล่นสามารถค้นหาเกม เล่นเนื้อเรื่อง และบันทึกความคืบหน้าได้

[Repository](https://github.com/cytie08/Lulune) · [คู่มือฐานข้อมูล](database/README.md) · [คู่มือ Frontend](frontend/README.md)

## Tech Stack

| ส่วน | เทคโนโลยี |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router |
| Backend | Node.js, Express, JWT, Multer, Google Auth Library |
| Database | TiDB Cloud (MySQL-compatible), `mysql2` พร้อม TLS |
| Image Storage | Cloudinary |
| Deployment | Render (Static Site สำหรับ Frontend และ Web Service สำหรับ Backend) |

## ความสามารถหลัก

- **Authentication & Profile:** สมัครสมาชิก, เข้าสู่ระบบด้วยอีเมลหรือ Google OAuth, แก้ไขนามปากกา, เปลี่ยนรหัสผ่าน และอัปโหลดรูปโปรไฟล์/ภาพปกพื้นหลังพร้อมระบบปรับตำแหน่งและย่อ-ซูมผ่าน Cloudinary
- **Creator Studio:** สร้าง/แก้ไขเกม, จัดการ Chapter, Story Editor แบบ Node/Edge และ Preview
- **Characters & Assets:** จัดการตัวละคร, Expression และภาพ Background/Cover/Thumbnail/เสียงประกอบผ่าน Cloudinary
- **Publishing:** สร้าง Published Version ที่บันทึก Story Snapshot แยกจากข้อมูล Draft
- **Player:** เล่น Visual Novel พร้อมทางเลือกในเนื้อเรื่อง, Save Slot, Auto Save และ My Games (ชั้นหนังสือ)
- **Explore & Community:** สำรวจเกมที่ Publish แล้ว รีวิว และแจ้งรายงานเนื้อหาที่ไม่เหมาะสม
- **Admin Moderation Workspace:** ศูนย์จัดการเนื้อหา ตรวจสอบรายการแจ้งรายงาน ซ่อน/ลบนิยายพร้อมแจ้งเตือนนักเขียน จัดการหมวดหมู่ และค้นหา/กำหนดสิทธิ์สมาชิก

**กฎของภาพปก:** Creator Dashboard/Edit Game ใช้รูป Draft ล่าสุด แต่ Explore, Game Details และ My Games ของผู้เล่นต้องใช้รูปจาก **Published Snapshot** จนกว่าจะ Publish เวอร์ชันใหม่

## สิ่งที่ต้องเตรียม

- Git และ Node.js 22.12 ขึ้นไปพร้อม npm สำหรับ Vite
- บัญชี [TiDB Cloud](https://tidbcloud.com/) และฐานข้อมูลของตนเอง
- บัญชี [Cloudinary](https://cloudinary.com/) สำหรับอัปโหลดรูปภาพและไฟล์สื่อ
- บัญชี [Google Cloud Console](https://console.cloud.google.com/) (หากเปิดใช้งานปุ่มเข้าสู่ระบบด้วย Google)
- สำหรับ Deploy: บัญชี [GitHub](https://github.com/) และ [Render](https://render.com/)

## 1. Clone Repository

```bash
git clone https://github.com/cytie08/Lulune.git
cd Lulune
```

```text
Lulune/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   └── app.js
│   ├── certs/                 # TLS CA certificate (ถ้าใช้แบบไฟล์)
│   ├── server.js
│   └── package.json
├── frontend/
│   ├── src/
│   ├── index.html
│   └── package.json
├── database/
│   ├── schema.sql              # โครงสร้างสำหรับฐานข้อมูลใหม่
│   ├── seed.sql                # หมวดหมู่ตั้งต้น
│   └── README.md
└── README.md
```

## 2. เตรียม Database บน TiDB Cloud

1. สร้างและเลือกฐานข้อมูลว่างบน TiDB Cloud เช่น `visualnoval` โดยใช้ชื่อเดียวกับ `DB_NAME`
2. รัน [schema.sql](database/schema.sql) ตามลำดับในไฟล์เพื่อสร้าง 16 ตาราง ซึ่งรวมความคิดเห็นและคะแนนรีวิว (`game_comments`) รายงาน (`game_reports`) และการแจ้งเตือน (`moderation_notifications`)
3. รัน [seed.sql](database/seed.sql) เพื่อเพิ่มข้อมูลตั้งต้น 10 หมวดหมู่ในตาราง `game_categories` ก่อนเปิด Backend
4. ใช้ Host, Port และ Username จากหน้า **Connect** ของ TiDB Cloud ตั้งรหัสผ่านใน Backend และใช้ CA ที่ตรงกับคลัสเตอร์

`schema.sql` ใช้สำหรับติดตั้งในฐานข้อมูลว่าง หากมีฐานข้อมูลเดิมให้ตรวจโครงสร้างจริงก่อนจัดทำ migration ดูรายชื่อตาราง คำสั่งตรวจสอบ และข้อจำกัดกับ Backend ใน [คู่มือฐานข้อมูล](database/README.md)

## 3. ตั้งค่า Backend (Local)

เปิด Terminal:

```bash
cd backend
npm install
```

สร้างไฟล์ `backend/.env` โดยใส่ค่าจริงของตนเอง

```dotenv
NODE_ENV=development
PORT=5000
FRONTEND_URL=http://localhost:5173

JWT_SECRET=REPLACE_WITH_A_LONG_RANDOM_SECRET_AT_LEAST_32_CHARACTERS

DB_HOST=YOUR_TIDB_HOST
DB_PORT=4000
DB_USER=YOUR_TIDB_USERNAME
DB_PASSWORD=YOUR_TIDB_PASSWORD
DB_NAME=visualnoval
DB_CA_PATH=./certs/isrgrootx1.pem

CLOUDINARY_CLOUD_NAME=YOUR_ACTUAL_CLOUD_NAME
CLOUDINARY_API_KEY=YOUR_API_KEY
CLOUDINARY_API_SECRET=YOUR_API_SECRET

GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID
```

- `DB_CA_PATH` เป็นตัวอย่าง Path ที่สัมพันธ์กับ `backend/` ต้องตรงกับ Certificate ที่มีจริงและวิธี Resolve Path ใน `src/config/db.js`
- `CLOUDINARY_CLOUD_NAME` ต้องเป็น **Cloud Name จริงจาก Cloudinary Console** ไม่ใช่ Display Name
- `JWT_SECRET` ต้องมีความยาวอย่างน้อย 32 ตัวอักษร และต้องไม่เผยแพร่

เริ่ม Backend

```bash
npm run dev
```

หรือใช้คำสั่งเริ่มเซิร์ฟเวอร์

```bash
npm start
```

ตรวจการเชื่อมต่อ

```text
http://localhost:5000/
http://localhost:5000/api/health/db
http://localhost:5000/api/games
```

`GET /api/health/db` ควรส่ง JSON ที่มี `success: true` เมื่อ Backend เชื่อมต่อ TiDB ได้ ส่วน `GET /api/games` ใช้ตรวจว่ารายการเกมอ่านจาก schema ได้

## 4. ตั้งค่า Frontend (Local)

เปิด Terminal อีกหน้าต่างจากโฟลเดอร์หลัก

```bash
cd frontend
npm install
```

สร้าง `frontend/.env`

```dotenv
VITE_API_URL=http://localhost:5000/api
VITE_GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID
```

เริ่ม Frontend

```bash
npm run dev
```

เปิด URL ที่ Vite แสดง (ปกติ `http://localhost:5173`)

ให้ `VITE_API_URL` ลงท้ายด้วย `/api` หนึ่งครั้ง หาก Vite แสดงพอร์ตอื่น ให้ปรับ `FRONTEND_URL` ฝั่ง Backend ให้ตรงกับ URL หน้าเว็บ ดูคำสั่ง build, lint และตัวอย่างเส้นทางใน [คู่มือ Frontend](frontend/README.md)

## 5. วิธีใช้งานระบบ

### สำหรับผู้สร้างเกม (Creator)

1. สมัครสมาชิก/เข้าสู่ระบบ
2. เปิด **Creator Dashboard** แล้วสร้างเกมใหม่
3. แก้ไขชื่อ คำอธิบาย Cover และ Thumbnail
4. สร้าง Chapter และเปิด **Story Editor**
5. เพิ่ม Story Nodes, Dialogue, Choice และเชื่อมเส้นทางเนื้อเรื่อง
6. อัปโหลดรูปและเสียงผ่าน **Asset Manager** และเพิ่มตัวละคร/Expression ผ่าน **Character Manager**
7. Preview และตรวจสอบเนื้อเรื่องก่อนเผยแพร่
8. กด **Publish / Publish New Version** เพื่ออัปเดตเกมที่ผู้เล่นมองเห็น

### สำหรับผู้เล่น (Player)

1. เปิดหน้า Explore เพื่อค้นหาเกมที่เผยแพร่แล้ว
2. เปิด Game Details และเริ่มเล่น
3. เลือกคำตอบเพื่อดำเนินเนื้อเรื่อง
4. ใช้ระบบ Save/Continue ตามฟีเจอร์ที่เกมรองรับ
5. เปิด **My Games (ชั้นหนังสือ)** เพื่อดูเกมที่เคยเล่น และแก้ไขรูปโปรไฟล์/ภาพปกได้ที่หน้า **โปรไฟล์ของฉัน**

## 6. Deploy Backend บน Render (Web Service)

1. Push โค้ดขึ้น GitHub Repository (`https://github.com/cytie08/Lulune`)
2. เข้า [Render Dashboard](https://dashboard.render.com/) → **New → Web Service**
3. เชื่อม GitHub Repository แล้วตั้งค่า:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Root Directory | `backend` |
| Build Command | `npm install` |
| Start Command | `node server.js` (หรือ `npm start`) |
| Region | เลือก Region ที่ใกล้เคียง เช่น Singapore |

4. เพิ่ม Environment Variables จาก `backend/.env` โดยใช้ค่า Production จริง (ห้ามนำไฟล์ `.env` ขึ้น GitHub)
5. ตั้ง `NODE_ENV=production` และใช้ `JWT_SECRET` ที่ปลอดภัย (ยาว 32 ตัวอักษรขึ้นไป)
6. Deploy และตรวจสอบ Logs ว่า Backend เชื่อมต่อ TiDB ได้
7. เปิด health check ที่ `https://YOUR-API.onrender.com/api/health/db`

**หมายเหตุ:** ห้ามใช้ Local Upload Directory เป็นที่เก็บรูปถาวรบน Render ระบบได้เชื่อมต่อ Cloudinary สำหรับจัดเก็บรูปโปรไฟล์ ภาพปก และ Asset ทั้งหมดเรียบร้อยแล้ว

## 7. Deploy Frontend บน Render (Static Site)

1. เข้า [Render Dashboard](https://dashboard.render.com/) → **New → Static Site**
2. เลือก Repository เดียวกัน แล้วตั้งค่า:

| Setting | Value |
| --- | --- |
| Root Directory | `frontend` |
| Build Command | `npm install && npm run build` |
| Publish Directory | `dist` |

3. เพิ่ม Environment Variables **สำหรับ Production**:

```dotenv
VITE_API_URL=https://YOUR-API.onrender.com/api
VITE_GOOGLE_CLIENT_ID=YOUR_GOOGLE_OAUTH_CLIENT_ID
```

4. ไปที่ **Redirects / Rewrites** ของ Static Site บน Render แล้วเพิ่มกฎสำหรับ URL หน้าย่อยของ React Router [คู่มือ Rewrite บน Render](https://render.com/docs/redirects-rewrites)

| Source | Destination | Action |
| --- | --- | --- |
| `/*` | `/index.html` | `Rewrite` |

5. Deploy และคัดลอก URL จริงของ Frontend เช่น `https://YOUR-FRONTEND.onrender.com`
6. กลับไปที่ Web Service (Backend) บน Render → **Environment** → ตั้งค่า:

```dotenv
FRONTEND_URL=https://YOUR-FRONTEND.onrender.com
```

7. หากใช้งาน Google Login ให้เพิ่ม `https://YOUR-FRONTEND.onrender.com` ลงใน **Authorized JavaScript origins** ในหน้า Google Cloud Console ด้วย

> ตัวแปร `VITE_` ถูกฝังลงใน Frontend Bundle ตอน Build **ห้ามใส่รหัสผ่าน, JWT Secret หรือ Cloudinary API Secret** ลงในตัวแปรเหล่านี้

## 8. ตรวจสอบหลัง Deploy

- [ ] `GET /api/health/db` เชื่อมต่อ TiDB และหน้า Home/Explore เปิดได้
- [ ] Refresh URL ลึก เช่น `/creator`, `/profile` หรือ `/admin` แล้วไม่พบหน้า `Not Found`
- [ ] Register, Login, Google Login และ Logout ทำงานได้
- [ ] หน้าโปรไฟล์สามารถอัปโหลด/ครอปรูปโปรไฟล์ ภาพปกพื้นหลัง และเปลี่ยนรหัสผ่านได้
- [ ] Creator สร้างเกมและ Chapter ได้
- [ ] Story Editor โหลด Characters และ Assets ได้
- [ ] อัปโหลดรูปแล้วได้ Cloudinary URL
- [ ] Save รูป Draft ไม่เปลี่ยนรูปใน Explore/My Games จนกว่าจะ Publish ใหม่
- [ ] เล่นเกม, Save Slot และ Continue ได้
- [ ] สมาชิกรีวิวและรายงานเกมได้ ผู้ดูแลเปิดรายการรายงานได้ และเจ้าของเกมเห็นแจ้งเตือนเมื่อผู้ดูแลซ่อนเกม

## 9. ปัญหาที่พบบ่อย

| ปัญหา | ตรวจสอบ |
| --- | --- |
| Frontend `Failed to fetch` | `VITE_API_URL`, Render URL, Render Logs และ CORS |
| เรียก API แล้ว 404 | มี `/api` ซ้ำหรือไม่ หรือตั้งค่า Rewrite `/* -> /index.html` บน Static Site แล้วหรือยัง |
| CORS blocked | Render `FRONTEND_URL` ตรงกับ Origin ของ Frontend หรือไม่ (ไม่มี `/` ปิดท้าย) |
| TiDB connection failed | Host/Port/User/Password/DB, CA Path, TLS และ Network |
| `Invalid cloud_name` | ใช้ Cloudinary Cloud Name จริง ไม่ใช่ชื่อที่ตั้งเอง |
| Google Login กดไม่ได้บนเว็บจริง | ตรวจสอบว่าใส่โดเมน Render Frontend ใน Authorized JavaScript origins ของ Google Cloud Console แล้ว |
| My Games แสดงรูป Draft | ตรวจสอบว่าดึงรูปจาก `game_versions.story_snapshot` ไม่ใช่ `games.thumbnail_url` |

## 10. ความปลอดภัยและข้อควรระวัง

- ห้าม Commit `.env`, Token, Password, API Secret หรือไฟล์ Private Key
- ใช้ Database และ Cloudinary Account ของตัวเอง ไม่ใช้ Credentials ของผู้พัฒนา
- ตรวจสอบ CORS ให้อนุญาตเฉพาะ Frontend Origins ที่ตั้งใจใช้
- เก็บ Database Backup ก่อนลบข้อมูลหรือเปลี่ยน Schema
- `game_categories` เป็นข้อมูลตั้งต้นของระบบ ไม่ควรลบเมื่อเคลียร์ข้อมูลเกมทดสอบ
- ก่อนเปิดให้ผู้ใช้จริง ควรทดสอบสิทธิ์การเข้าถึงและการเผยแพร่เกมอีกครั้ง

## License

ตรวจสอบไฟล์ `LICENSE` ใน Repository ก่อนนำโค้ดไปเผยแพร่ ดัดแปลง หรือใช้เชิงพาณิชย์ หากไม่มีไฟล์ License ให้ติดต่อเจ้าของ Repository เพื่อขออนุญาตก่อน

---

**Lulune — Visual Novel Platform** — Built with React, Express, TiDB Cloud and Cloudinary.
