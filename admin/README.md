# Монгол бөх: админ

Холбооны ажилтны вэб. Next.js (App Router), TypeScript. Порт 3460. Эхлээд `backend/`-г асаана (порт 4400).

## Суулгах

**Windows (PowerShell)**

```powershell
cd admin
npm install
Copy-Item .env.example .env.local
npm run dev
```

**Mac**

```bash
cd admin
npm install
cp .env.example .env.local
npm run dev
```

http://localhost:3460. Нэвтрэх нэр, нууц үг: `backend/.env`-ийн `ADMIN_USERNAME`, `ADMIN_PASSWORD`.

| `.env.local` | Юу |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend-ийн хаяг. Админы хаяг backend-ийн `CORS_ORIGIN`-д байх ёстой |
| `NEXT_PUBLIC_DEMO` | `true`: доор "Жишиг мэдээлэл…" гэж харуулна. Жинхэнэ өгөгдөлтэй бол хоосон |

## Команд

| Команд | Юу хийнэ |
|---|---|
| `npm run dev` | Хөгжүүлэлт |
| `npm run build`, `npm start` | Бэлэн хувилбар |
| `npm run typecheck`, `npm run lint` | Кодын шалгалт |
| `npm run test:e2e` | Playwright, 1280 ба 1024. Эхний удаа `npx playwright install chromium` |
| `npm run screenshots` | Бүх хуудасны зураг `screenshots/`-д (git-д орохгүй) |

E2E нь жинхэнэ backend-ийг өөрийн санд (`buh_test_e2e`, порт 4401, 3461) асаана, `buh`-д хүрэхгүй. PostgreSQL-ийн нэвтрэлтийг `backend/.env`-ээс уншина. `E2E_SLOT=1` бол тусдаа порт, сан хэрэглэх тул хоёр ажиллуулалт зэрэг явж болно. Гэхдээ build-ийг зэрэг бүү эхлүүл (10-15 секунд зөрүүл): `tsconfig.json`-г хоёулаа засдаг тул төрөл шалгалт унаж болно. Дараа нь `git checkout -- tsconfig.json`.

## Алтан цом

Цэсний "Алтан цом" 4 табтай: **Дүн оруулах** (бүрэлдэхүүн, 25 барилдаан, бөх солих, буцаах, дуусгах), **Уулзалтууд** (товлох, зөвхөн эцсийн оноо, цуцлах, багуудын байр), **Багууд** (мэдээлэл, лого, дасгалжуулагч, бөхчүүд, ахлагч), **Улирал** (зөвхөн эзэмшигч). Дууссан уулзалтыг зөвхөн эзэмшигч дахин нээнэ. Жишээ өгөгдөл: `backend/`-д `npm run altan-demo`.

Дүнгийн дэлгэц (`components/arena.tsx`), илгээгдээгүй дүн (`lib/unsent.ts`) нь тэмцээнтэй нэг код. Илгээгдээгүй дүнг тэмцээн, Алтан цом тус тусад нь хадгална.
