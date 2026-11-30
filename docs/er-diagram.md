# ER Diagram

สร้างจาก [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) — GitHub แสดงผล Mermaid เป็นแผนภาพให้อัตโนมัติ (ภาพเดียวกันแบบไฟล์รูป: [`er-diagram.png`](er-diagram.png))

```mermaid
erDiagram
    users ||--o{ appointments : "เป็นทันตแพทย์"
    users |o--o{ appointments : "สร้างนัด"
    users ||--o{ treatment_plans : "รับผิดชอบ"
    users ||--o{ visits : "บันทึกการรักษา"
    users |o--o{ payments : "รับเงิน"
    users |o--o{ charges : "เพิ่มค่าใช้จ่าย"
    users |o--o{ payments : "ยกเลิกใบเสร็จ"
    users |o--o{ charges : "ยกเลิกค่าใช้จ่าย"
    users |o--o{ audit_logs : "ทำรายการ"
    users |o--o| patients : "บัญชีพอร์ทัลคนไข้"
    patients ||--o{ portal_activations : "รหัสเปิดใช้งาน"
    users |o--o{ portal_activations : "ออกรหัส"

    patients ||--o{ appointments : "มีนัด"
    patients ||--o{ treatment_plans : "มีแผน"
    patients ||--o{ visits : "เข้ารับการรักษา"
    patients ||--o{ charges : "ค่าใช้จ่ายเพิ่ม"
    patients ||--o{ payments : "ชำระเงิน"

    treatment_plans ||--|{ installments : "แบ่งงวด (งวด 0 = ดาวน์)"
    treatment_plans |o--o{ visits : "ครั้งที่รักษา"
    treatment_plans |o--o{ charges : "ผูกกับแผน"

    appointments |o--o| visits : "นัดที่มารักษา"
    appointments |o--o| visits : "นัดครั้งถัดไป"
    appointments ||--o{ notifications : "แจ้งเตือน"

    visits ||--o{ attachments : "ไฟล์แนบ"

    payments ||--|{ payment_allocations : "ตัดชำระ"
    installments |o--o{ payment_allocations : "ถูกชำระ"
    charges |o--o{ payment_allocations : "ถูกชำระ"

    users {
        int id PK
        string username UK
        string password_hash
        string full_name
        enum role "ADMIN DENTIST STAFF PATIENT"
        bool is_active
        int patient_id FK,UK "เฉพาะบัญชีคนไข้"
    }
    patients {
        int id PK
        string hn UK "HN000001"
        string first_name
        string last_name
        string nickname
        date birth_date
        string phone
        string email
        string drug_allergies
        string medical_notes
    }
    appointments {
        int id PK
        int patient_id FK
        int dentist_id FK
        timestamptz start_at
        timestamptz end_at
        enum status "PENDING CONFIRMED ARRIVED NO_SHOW CANCELLED"
        string reason
        string cancel_reason
        int created_by_id FK
    }
    treatment_plans {
        int id PK
        int patient_id FK
        int dentist_id FK
        enum type "METAL CLEAR RETAINER"
        decimal total_price
        decimal down_payment
        int installment_count
        date start_date
        int estimated_months
        enum status "IN_TREATMENT RETAINER COMPLETED CANCELLED"
    }
    installments {
        int id PK
        int plan_id FK
        int seq "0 = ดาวน์, 1..N"
        date due_date
        decimal amount
        decimal paid_amount
    }
    visits {
        int id PK
        int patient_id FK
        int plan_id FK
        int dentist_id FK
        int appointment_id FK,UK
        int next_appointment_id FK,UK
        timestamptz visit_date
        string procedures
        string notes
    }
    attachments {
        int id PK
        int visit_id FK
        string file_name "ชื่อเดิม"
        string stored_name "ชื่อสุ่มบนดิสก์"
        string mime_type "ตรวจจากเนื้อไฟล์"
        int size
    }
    charges {
        int id PK
        int patient_id FK
        int plan_id FK
        string description
        decimal amount
        decimal paid_amount
        date charge_date
        timestamptz voided_at
        string void_reason
        int voided_by_id FK
    }
    payments {
        int id PK
        string receipt_no UK "RC6911-00001"
        int patient_id FK
        decimal amount
        enum method "CASH TRANSFER CARD"
        timestamptz paid_at
        int received_by_id FK
        timestamptz voided_at "ยกเลิกแล้ว = ไม่นับ"
        string void_reason
        int voided_by_id FK
    }
    payment_allocations {
        int id PK
        int payment_id FK
        int installment_id FK
        int charge_id FK
        decimal amount
    }
    notifications {
        int id PK
        int appointment_id FK
        string channel "LINE EMAIL SMS"
        string recipient
        timestamptz sent_at
    }
    counters {
        string key PK "HN, RCyymm"
        int value
    }
    portal_activations {
        int id PK
        int patient_id FK
        string code_hash "เก็บแค่ hash"
        timestamptz expires_at "7 วัน"
        int attempts "ผิดได้ 5 ครั้ง"
        timestamptz used_at
        timestamptz revoked_at
        int created_by_id FK
    }
    audit_logs {
        int id PK
        int user_id FK
        string username
        string action "payment.void ..."
        string label "ยกเลิกใบเสร็จ"
        int entity_id
        string detail
        int status
        string ip
        timestamptz created_at
    }
```

## กฎที่บังคับในฐานข้อมูล (นอกเหนือจาก FK)

| กฎ | วิธีบังคับ |
|---|---|
| ทันตแพทย์คนเดียวกันมีนัดเวลาทับกันไม่ได้ | `EXCLUDE USING gist (dentist_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&)` เฉพาะนัดที่ไม่ใช่ `CANCELLED` / `NO_SHOW` |
| เวลาจบต้องหลังเวลาเริ่ม | `CHECK (end_at > start_at)` |
| เงินไม่ติดลบ, ชำระไม่เกินยอด | `CHECK (amount > 0)`, `CHECK (paid_amount >= 0 AND paid_amount <= amount)` |
| เงินดาวน์ไม่เกินราคารวม | `CHECK (down_payment <= total_price)` |
| allocation ชี้ไปงวด **หรือ** ค่าใช้จ่าย อย่างใดอย่างหนึ่ง | `CHECK ((installment_id IS NULL) <> (charge_id IS NULL))` |
| HN / เลขใบเสร็จไม่ซ้ำ | `UNIQUE` + ตาราง `counters` เพิ่มเลขแบบ atomic |
| 1 นัด มีบันทึกการรักษาได้ครั้งเดียว | `UNIQUE (appointment_id)` บน `visits` |
| คนไข้ 1 คนมีบัญชีพอร์ทัลได้ 1 บัญชี | `UNIQUE (patient_id)` บน `users` |
| รหัสเปิดใช้งานใช้ได้ครั้งเดียว | ตั้ง `used_at` แบบมีเงื่อนไข `WHERE used_at IS NULL` จึงใช้ซ้ำพร้อมกันไม่ได้ ออกรหัสใหม่แล้วรหัสเดิมถูกตั้ง `revoked_at` |
| ใบเสร็จ / ค่าใช้จ่ายที่ยกเลิก ไม่ถูกลบ | เก็บ `voided_at`, `void_reason`, `voided_by_id` ไว้เป็นประวัติ และไม่นับในยอดเงิน |
| ประวัติการใช้งานแก้ไขไม่ได้ | `audit_logs` มีแต่ API อ่าน (เฉพาะผู้ดูแลระบบ) ไม่มี API แก้ไขหรือลบ |
