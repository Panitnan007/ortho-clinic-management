# Backend (NestJS API)

ดูวิธีติดตั้ง บัญชีทดสอบ และรายละเอียดทั้งหมดที่ [README หลัก](../README.md)

```bash
cp .env.example .env
npm install
npx prisma migrate deploy
npm run db:seed
npm run start:dev   # http://localhost:3000/api  ·  docs: /api/docs
npm test            # unit tests
```
