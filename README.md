# OrthoCare — ระบบบริหารงานคลินิกจัดฟัน

ระบบสำหรับคลินิกทันตกรรมจัดฟัน ครอบคลุมงานหน้าเคาน์เตอร์ ห้องทำฟัน และการเงิน
คนไข้ · นัดหมาย (กันนัดชน) · แผนการรักษาและงวดผ่อน · บันทึกการรักษา · รับชำระเงินและใบเสร็จ · แดชบอร์ด

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query
- **Backend:** NestJS 12, Prisma 6, PostgreSQL 17
- ภาษาไทยทั้งระบบ ทั้งหน้าจอและข้อความ error · ปี พ.ศ. · รองรับมือถือ · โหมดมืด

---

## เริ่มใช้งานเร็วที่สุด (Docker)

ต้องมี [Docker Desktop](https://www.docker.com/products/docker-desktop/)

```bash
docker compose up --build
```

| | URL |
|---|---|
| หน้าเว็บ | http://localhost:8080 |
| API docs (Swagger) | http://localhost:3000/api/docs |

ตอนเริ่มทำงาน ระบบจะสร้างตารางและใส่ข้อมูลตัวอย่างให้อัตโนมัติ เริ่มใหม่กี่ครั้งข้อมูลก็ไม่ซ้ำ
หยุดด้วย `docker compose down` และลบข้อมูลด้วย `docker compose down -v`

> **หมายเหตุ:** container ของ API ใช้ port 3000 ถ้ามี backend รันแบบปกติอยู่ ให้ปิดก่อน

## บัญชีทดสอบ

รหัสผ่านทุกบัญชี: **`password123`**

| Username | บทบาท | ทำอะไรได้ |
|---|---|---|
| `admin` | ผู้ดูแลระบบ | ทุกเมนู รวมถึงจัดการผู้ใช้ |
| `dentist1` | ทันตแพทย์ (ทพ. สมชาย รักฟัน) | นัดหมาย แผนการรักษา บันทึกการรักษา เห็นเฉพาะนัดของตัวเองบนแดชบอร์ด |
| `dentist2` | ทันตแพทย์ (ทพญ. สุดา ยิ้มสวย) | เหมือน dentist1 |
| `staff` | เจ้าหน้าที่ (มาลี ใจดี) | คนไข้ นัดหมาย รับชำระเงินและใบเสร็จ |

สิทธิ์ถูกตรวจที่ API ทุก endpoint (`@Roles`) ไม่ใช่แค่ซ่อนเมนูบนหน้าเว็บ

---

## รันบนเครื่องโดยไม่ใช้ Docker

ต้องมี Node.js 22 ขึ้นไป และ PostgreSQL 17

```bash
# 1. Backend — http://localhost:3000/api
cd backend
cp .env.example .env            # แก้ DATABASE_URL ให้ตรงกับเครื่อง; JWT_SECRET ยาว ≥ 32 ตัวอักษร
npm install
npx prisma migrate deploy       # สร้างตาราง และ constraint กันนัดชน
npm run db:seed                 # ข้อมูลตัวอย่าง
npm run start:dev

# 2. Frontend — http://localhost:5173 (ส่ง /api ไปที่ :3000 ผ่าน proxy)
cd frontend
npm install
npm run dev
```

| คำสั่ง (ในโฟลเดอร์ `backend`) | ทำอะไร |
|---|---|
| `npm test` | unit test 111 ตัว |
| `npm run db:seed` | ใส่ข้อมูลตัวอย่าง ข้ามส่วนที่มีอยู่แล้ว |
| `npm run db:reset` | ⚠️ ลบข้อมูลทั้งหมด แล้วสร้างใหม่พร้อม seed |

ถ้าจะเปิดหน้าเว็บแบบไฟล์ static เช่นผ่าน VS Code Live Server ให้รัน `cd frontend && npm run build:static` แล้วเปิด `frontend/dist/index.html` หน้าเว็บจะใช้ hash routes และเรียก API ที่ `http://localhost:3000/api`

---

## ฟีเจอร์ตามโจทย์

### 1. ระบบผู้ใช้และสิทธิ์
- Login ด้วย JWT อายุ 8 ชั่วโมง มี 3 บทบาท คือ Admin, Dentist, Staff
- หน้าจัดการผู้ใช้: เพิ่มผู้ใช้, แก้บทบาท, ตั้งรหัสผ่านใหม่, ปิดหรือเปิดบัญชี
- บัญชีที่ถูกปิด login ไม่ได้ และ token ที่ออกไปแล้วก็ใช้ไม่ได้ทันที
- กันพลาด: Admin ปิดบัญชีของตัวเองไม่ได้ และระบบต้องมี Admin ที่ใช้งานอยู่อย่างน้อย 1 คนเสมอ

### 2. คนไข้
- เพิ่มและแก้ไขข้อมูลคนไข้ ระบบออก HN ให้อัตโนมัติ (`HN000001`)
- ค้นหาจากชื่อ ชื่อเล่น เบอร์โทร หรือ HN
- ประวัติแพ้ยาแสดงเป็นแถบแดงเด่นทุกครั้งที่เปิดประวัติ
- **หน้าเดียวรวมทุกอย่างของคนไข้**
  - แท็บนัดหมาย: ปฏิทินรายเดือน และมุมมองรายการ
  - แท็บการรักษา: แผนการรักษาและบันทึกการรักษาทุกครั้ง
  - แท็บการเงิน: ยอดค้าง งวด และใบเสร็จ

### 3. นัดหมาย
- สร้าง เลื่อน ยกเลิก (ต้องระบุเหตุผล) และเปลี่ยนสถานะ: รอยืนยัน → ยืนยันแล้ว → มาตามนัด / ไม่มาตามนัด
- **กันนัดชน 2 ชั้น**
  - หน้าฟอร์มเช็คเวลาว่างทันทีขณะเลือกเวลา
  - ฐานข้อมูลบังคับด้วย `EXCLUDE` constraint ถ้ามีคนจองพร้อมกันเป๊ะ จะสำเร็จแค่รายการเดียว อีกรายการได้ `409`
- เตือนเมื่อคนไข้มีนัดอื่นทับเวลาเดียวกัน
- มุมมองรายวัน (แบ่งช่วงเช้า บ่าย เย็น มีเส้นบอกเวลาปัจจุบัน) มุมมองทั้งสัปดาห์ และปฏิทินทั้งเดือนที่ใช้สีบอกว่าวันไหนนัดแน่น
- ตอนจองมีตัวช่วยหา "เวลาว่างของหมอ" ทั้งสัปดาห์ กดเลือกเวลาได้เลย

### 4. แผนการรักษาและบันทึกการรักษา
- ประเภทการรักษา: จัดฟันโลหะ, จัดฟันใส, รีเทนเนอร์
- สถานะแผน: กำลังรักษา → ใส่รีเทนเนอร์ → เสร็จสิ้น หรือยกเลิก
- คนไข้หนึ่งคนมีแผนที่กำลังใช้อยู่ได้ทีละ 1 แผน
- **ตารางผ่อนคำนวณให้ทันที** ขณะกรอก ใส่เงินดาวน์เป็น % หรือเป็นบาทก็ได้
- บันทึกการรักษา: หัตถการ (มีปุ่มสำเร็จรูป), หมายเหตุทันตแพทย์, ค่าใช้จ่ายเพิ่มเติม และ **นัดครั้งถัดไป** ในฟอร์มเดียว
- ถ้านัดครั้งถัดไปชนกับนัดอื่น ระบบไม่บันทึกอะไรเลยทั้งหมด (transaction)
- แก้ไขบันทึกการรักษาได้เฉพาะทันตแพทย์ที่บันทึกครั้งนั้น หรือ Admin

### 5. การเงิน
- รับชำระด้วยเงินสด โอน หรือบัตร **ระบบตัดยอดเก่าสุดก่อน (FIFO)**
- ก่อนกดยืนยัน หน้าฟอร์มแสดงให้เห็นว่ายอดนี้จะตัดงวดไหนบ้าง และงวดไหนจ่ายครบหรือจ่ายบางส่วน
- สถานะงวด: ชำระแล้ว, ชำระบางส่วน, เกินกำหนด, ครบกำหนดวันนี้, ยังไม่ถึงกำหนด
- แผนที่ถูกยกเลิก งวดที่เหลือจะ "ยกเว้น" ไม่ถูกเรียกเก็บ
- **ใบเสร็จขนาด A5** พิมพ์หรือบันทึกเป็น PDF ได้ มียอดเงินเป็นตัวอักษรไทย ("…บาทถ้วน") เลขใบเสร็จรันใหม่ทุกเดือน (`RC6911-00001`)
- หน้ารับชำระเงินแสดง: ครบกำหนดวันนี้ (มีปุ่มรับชำระทันที), ค้างเกินกำหนด (รวมเป็นรายคน) และรายการรับเงินวันนี้

### 6. แดชบอร์ด
- ตัวเลขหลัก: นัดวันนี้, คนไข้ที่กำลังรักษา, รายได้เดือนนี้เทียบกับเดือนก่อน, ยอดค้างและยอดเกินกำหนด
- รายการนัดวันนี้, กราฟรายได้ 6 เดือน และคนไข้ที่ไม่มาตามนัดล่าสุดพร้อมปุ่มโทร
- ทันตแพทย์เห็นเฉพาะนัดของตัวเอง และ API ไม่ส่งตัวเลขการเงินให้ทันตแพทย์

### 7. แจ้งเตือนนัด (จำลอง)
- ส่ง SMS (และอีเมลถ้าคนไข้มี) เตือนนัดของวันถัดไป **อัตโนมัติทุกวันหลัง 18:00** หรือกดส่งเองจากหน้า "แจ้งเตือนนัด"
- จำลองการส่ง: ข้อความถูกบันทึกในตาราง `notifications` และเขียนลง log ของเซิร์ฟเวอร์แทนการส่งจริง
- นัดเดียวกันไม่ถูกเตือนซ้ำในช่องทางเดิม (unique key) กดซ้ำหรือรันพร้อมรอบอัตโนมัติก็ไม่ส่งซ้ำ
- หน้าต่างรายละเอียดนัดบอกว่าเตือนแล้วหรือยัง

### งานเพิ่มเติม (โบนัส)
- ✅ Responsive ใช้บนมือถือได้ทุกหน้า โดยไม่ต้องเลื่อนซ้ายขวา
- ✅ โหมดมืด
- ✅ แต่ละหน้ามีสีประจำโทนอ่อน (ไอคอนเมนู หัวหน้า หัวข้อการ์ด) ช่วยให้รู้ทันทีว่าอยู่ส่วนไหนของระบบ
- ✅ Docker (`docker compose up --build`)
- ✅ Unit test 111 ตัว
- ✅ ข้อความ error ภาษาไทยทั้ง API
- ✅ จำลองการแจ้งเตือนนัด (SMS / อีเมล) อัตโนมัติทุกเย็น

---

## ภาพหน้าจอ

ทั้งหมดอยู่ใน [`docs/screenshots`](docs/screenshots) — ข้อมูลจาก seed

| | |
|---|---|
| ![แดชบอร์ด](docs/screenshots/02-dashboard.png) แดชบอร์ด | ![ตารางนัดรายวัน](docs/screenshots/03-appointments-day.png) ตารางนัดรายวัน |
| ![ทั้งสัปดาห์](docs/screenshots/04-appointments-week.png) ทั้งสัปดาห์ | ![ทั้งเดือน](docs/screenshots/05-appointments-month.png) ทั้งเดือน (สีตามความแน่นของคิว) |
| ![นัดหมายใหม่](docs/screenshots/06-appointment-form.png) นัดหมายใหม่ + เวลาว่างของหมอ | ![คนไข้](docs/screenshots/07-patients.png) รายชื่อคนไข้ |
| ![ประวัติคนไข้](docs/screenshots/08-patient-calendar.png) ประวัติคนไข้ — ปฏิทินนัด | ![การเงินคนไข้](docs/screenshots/09-patient-billing.png) ประวัติคนไข้ — การเงิน |
| ![แผนการรักษา](docs/screenshots/10-plans.png) แผนการรักษา | ![รายละเอียดแผน](docs/screenshots/11-plan-detail.png) ตารางผ่อน + บันทึกการรักษา |
| ![สร้างแผน](docs/screenshots/12-plan-form.png) สร้างแผน — คำนวณงวดทันที | ![บันทึกการรักษา](docs/screenshots/13-visit-form.png) บันทึกการรักษา |
| ![รับชำระเงิน](docs/screenshots/14-billing.png) รับชำระเงิน | ![ฟอร์มรับชำระ](docs/screenshots/15-payment.png) ดูก่อนว่ายอดจะตัดงวดไหน |
| ![ใบเสร็จ](docs/screenshots/16-receipt.png) ใบเสร็จ A5 | ![ผู้ใช้](docs/screenshots/17-users.png) จัดการผู้ใช้ |
| ![แจ้งเตือนนัด](docs/screenshots/24-notifications.png) แจ้งเตือนนัด (จำลอง SMS / อีเมล) | |
| ![โหมดมืด](docs/screenshots/18-dark-dashboard.png) โหมดมืด | ![Swagger](docs/screenshots/23-swagger.png) API docs |

**มือถือ**

| | | |
|---|---|---|
| ![](docs/screenshots/20-phone-dashboard.png) | ![](docs/screenshots/21-phone-agenda.png) | ![](docs/screenshots/22-phone-patient.png) |

---

## เอกสาร

- **API docs (Swagger):** http://localhost:3000/api/docs กด *Authorize* แล้วใส่ token ที่ได้จาก `POST /api/auth/login`
- **ER diagram และกฎที่บังคับในฐานข้อมูล:** [`docs/er-diagram.md`](docs/er-diagram.md)

![ER diagram](docs/er-diagram.png)

### Endpoint หลัก (ทุกเส้นขึ้นต้นด้วย `/api`)

| กลุ่ม | Endpoint |
|---|---|
| Auth | `POST /auth/login` · `GET /auth/me` · `POST /auth/logout` |
| Users | `GET /users` · `POST /users` · `PATCH /users/:id` · `GET /users/dentists` |
| Patients | `GET /patients?q=` · `GET /patients/:id` · `POST /patients` · `PATCH /patients/:id` |
| Appointments | `GET /appointments?from&to&dentistId&patientId` · `GET /appointments/conflicts` · `POST /appointments` · `PATCH /appointments/:id/reschedule` · `/status` · `/cancel` |
| Treatment plans | `POST /treatment-plans/preview` · `GET /treatment-plans` · `GET /treatment-plans/:id` · `POST /treatment-plans` · `PATCH /treatment-plans/:id` · `/status` |
| Visits | `GET /visits?patientId&planId` · `GET /visits/:id` · `POST /visits` · `PATCH /visits/:id` |
| Billing | `GET /billing/patients/:id` · `GET /billing/due-today` · `GET /billing/overdue` · `POST /charges` · `POST /payments` · `GET /payments` · `GET /payments/:id/receipt` |
| Dashboard | `GET /dashboard` |
| Notifications | `GET /notifications` · `GET /notifications/reminders/preview?date` · `POST /notifications/reminders/run?date` |

---

## การออกแบบที่สำคัญ

**กันนัดชนที่ฐานข้อมูล ไม่ใช่แค่เช็คในโค้ด**
การเช็คในโค้ดอย่างเดียวมีช่องโหว่ เมื่อมีสองคนจองเวลาเดียวกันพร้อมกัน ทั้งคู่จะ "เห็นว่าว่าง" ระบบจึงใช้ PostgreSQL `EXCLUDE USING gist` กับช่วงเวลา `[start, end)` ของหมอคนเดียวกัน (นัดที่ยกเลิกหรือคนไข้ไม่มาไม่นับว่าไม่ว่าง) ผมทดสอบยิงจองพร้อมกัน 5 คำขอ ได้ผล 1 สำเร็จ และ 4 ได้ `409` ส่วนการเช็คในโค้ดมีไว้ให้หน้าเว็บแสดงข้อความที่อ่านเข้าใจได้ก่อนกดบันทึก

**เงินเป็นสตางค์ (จำนวนเต็ม)**
ฐานข้อมูลเก็บเงินเป็น `DECIMAL(12,2)` ส่วนการคำนวณในโค้ดแปลงเป็นสตางค์ (จำนวนเต็ม) เพื่อไม่ให้มีเศษทศนิยมเพี้ยน ค่างวดปัดลงเป็นบาทเต็ม แล้วงวดสุดท้ายรับส่วนต่าง ยอดรวมทุกงวดจึงเท่ากับราคาเป๊ะ เช่น 50,000 ÷ 7 = 7,142 × 6 + 7,148 วันครบกำหนดคิดจากวันเริ่มเสมอ และวันที่ที่เดือนนั้นไม่มีจะถูกปัดเป็นวันสุดท้ายของเดือน (31 ม.ค. → 28 ก.พ. → 31 มี.ค.)

**ตัดยอดเก่าสุดก่อน และกันรับเงินซ้ำ**
การชำระทุกครั้งทำใน transaction เดียว และล็อกแถวของคนไข้ (`SELECT … FOR UPDATE`) ถ้าสองเครื่องรับเงินคนไข้คนเดียวกันพร้อมกัน จะทำทีละรายการ ระบบไม่ยอมให้รับเงินเกินยอดค้าง และเก็บการตัดชำระแต่ละรายการไว้ใน `payment_allocations` เพื่อตรวจสอบย้อนหลังได้

**เขตเวลา**
"วันนี้" "เกินกำหนด" และ "รายได้เดือนนี้" คิดตามเวลาไทย (`Asia/Bangkok`) เสมอ ไม่ขึ้นกับ timezone ของเซิร์ฟเวอร์ วันที่ที่ไม่มีเวลา เช่นวันครบกำหนด เก็บเป็น `YYYY-MM-DD` จึงไม่เลื่อนวันเมื่อข้ามเขตเวลา

**บันทึกการรักษา + นัดครั้งถัดไป = งานเดียว**
บันทึกการรักษา, การเปลี่ยนนัดเดิมเป็น "มาตามนัด", ค่าใช้จ่ายเพิ่มเติม และนัดครั้งถัดไป อยู่ใน transaction เดียวกัน สำเร็จทั้งหมดหรือไม่บันทึกอะไรเลย

---

## โครงสร้างโปรเจกต์

```
backend/
  prisma/            schema, migration (constraint กันนัดชน และ CHECK เรื่องเงิน), seed
  src/
    auth/            login, JWT, RolesGuard
    patients/  appointments/  treatment-plans/  visits/  billing/  dashboard/  users/
    billing/installments.ts   คำนวณตารางงวด (pure function + test)
    billing/ledger.ts         ตัดยอด FIFO และสถานะงวด (pure function + test)
    appointments/appointments.rules.ts   กติกาช่วงเวลาและสถานะนัด (pure function + test)
    common/          แปลง error เป็นภาษาไทย, Prisma error → 409/404
frontend/
  src/pages/         appointments  patients  treatments  visits  billing  dashboard  users
  src/components/    UI ที่ทำเอง: Modal, Select, DatePicker (พ.ศ.), Toast, PatientPicker
docs/                ER diagram
docker-compose.yml
```

## การทดสอบ

```bash
cd backend && npm test
```

| ไฟล์ | จำนวน | ครอบคลุม |
|---|---|---|
| `appointments.rules.spec.ts` | 37 | ช่วงเวลาทับซ้อน, เวลาทำการ, การเปลี่ยนสถานะนัด |
| `installments.spec.ts` | 30 | ตารางงวด, การปัดเศษ, ข้ามเดือน, เงินสตางค์ |
| `ledger.spec.ts` | 20 | ตัดยอด FIFO, สถานะงวด, ยอดค้าง/เกินกำหนด |
| `plans.rules.spec.ts` | 9 | การเปลี่ยนสถานะแผน |
| `validation.spec.ts`, `thai-http.filter.spec.ts` | 7 | ข้อความ error ภาษาไทย |

นอกจาก unit test แล้ว API ทุกกลุ่มยังผ่านการทดสอบกับฐานข้อมูลจริง เช่น จองพร้อมกัน, รับเงินพร้อมกัน, บันทึกการรักษาที่นัดถัดไปชนแล้วต้องไม่บันทึกอะไรเลย และสิทธิ์ของแต่ละบทบาท
