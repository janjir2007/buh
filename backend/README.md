# Монгол бөх: backend

REST API. Node 20+, Express 5, Sequelize 6, PostgreSQL. Порт 4400, сан `buh`.

## Суулгах

Урьдчилж [Node.js 20+](https://nodejs.org) ба PostgreSQL суулгасан, PostgreSQL ажиллаж байх ёстой. Бүх команд `backend/` хавтаст.

**Windows (PowerShell)**

```powershell
cd backend
npm install
Copy-Item .env.example .env
notepad .env
npm run db:create
npm run migrate
npm run seed
npm run dev
```

**Mac**

```bash
brew install node postgresql@17 && brew services start postgresql@17   # суугаагүй бол
cd backend
npm install
cp .env.example .env
open -e .env
npm run db:create
npm run migrate
npm run seed
npm run dev
```

Homebrew-ийн PostgreSQL-д `DB_USER` нь Mac-ийн хэрэглэгчийн нэр, `DB_PASS` хоосон байдаг.

`.env`-д заавал бөглөх:

| Нэр | Юу |
|---|---|
| `DB_PASS` | PostgreSQL-ийн нууц үг |
| `JWT_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ADMIN_PASSWORD` | Seed-ийн `ADMIN_USERNAME` (admin) админы нууц үг, 8-72 тэмдэгт |
| `DEMO_PASSWORD` | Туршилтын үзэгч 88110001, бөх Ж.Хасбаатар 88110000, мөн `demo-accounts`-ийн 00000001, 00000002 акаунтын нууц үг, 8-72 тэмдэгт |

Шалгах: http://localhost:4400/api/health, http://localhost:4400/api/app/home

## Команд

| Команд | Юу хийнэ |
|---|---|
| `npm run dev` / `npm start` | Сервер (`dev` нь файл өөрчлөгдөхөд дахин асна) |
| `npm run db:create` | Сан байхгүй бол үүсгэнэ |
| `npm run migrate` | Хүснэгтийн бүтцийг шинэчилнэ, өгөгдөл устгахгүй |
| `npm run seed` | Demo өгөгдөл. Бөх бүртгэлтэй санд юу ч нэмэхгүй. Production-д ажиллахгүй |
| `npm run create-admin -- <нэр> <нууц үг> ["Нэр"]` | Эзэмшигч (owner) админ |
| `npm run demo-accounts` | TestFlight, танилцуулгын туршилтын үзэгч 00000001, бөх 00000002. Бөхтэй санд ажиллана |
| `npm run demo-accounts -- --remove` | Тэр хоёр акаунт, зохиомол бөхийг устгана |
| `npm run altan-demo` | Алтан цомын демо: багууд, дүн, явагдаж буй нэг уулзалт (зохиомол). Production-д ажиллахгүй |
| `npm run altan-demo -- --remove` | Зөвхөн өөрийнхөө үүсгэснийг устгана |
| `npm test` | Бүх тест. Файл бүр өөрийн `buh_test_*` санг өөрөө үүсгэнэ, `buh`-д хүрэхгүй |

- Demo огноонууд seed ажиллуулсан өдрөөс тоологдоно. Амьд тэмцээнийг шинээр эхлүүлэх бол `buh` санг устгаад `db:create`, `migrate`, `seed`-ийг дахин ажиллуулна.
- `demo-accounts`: нууц үг нь `.env`-ийн `DEMO_PASSWORD`. Бөх нь зохиомол "Д.Демобөх"-тэй холбогдоно, бусад өгөгдөл өөрчлөгдөхгүй. Дахин ажиллуулж болно: нууц үгийг `DEMO_PASSWORD` болгож, устсан акаунт, дутуу мэдээллийг нөхнө; юу ч өөрчлөгдөөгүй бол нэвтэрсэн утас гарахгүй. `import:devjee` бүх бөхийг дахин үүсгэдэг тул дараа нь дахин ажиллуулна.
- `--remove`: зохиомол бөх барилдсан эсвэл оноотой бол бөх нь үлдэж, зөвхөн акаунтууд устна.
- `altan-demo`: `reference/v2/altan-tsom-data.json`-оос. **Тэр файлд жинхэнэ хүн, компани бий, нийтлэх зөвшөөрөлгүй: файл, доторх нэрийг git-д хэзээ ч оруулахгүй.** Хоёр дахь удаад юу ч нэмэхгүй. Дутуу цол нэмнэ (апп-ын цолны жагсаалтад ч харагдана). `--remove` өөр газар ашиглагдсан, ажилтан зассан бөхийг үлдээнэ. Өөр улирал явагдаж байвал ажиллахгүй.
- Demo зураг `reference/images`-ээс хуулагдана. `reference/` байхгүй бол бөхчүүд зураггүй орно.

## API

| Хаяг | Хэн |
|---|---|
| `/api/app/home`, `tournaments`, `wrestlers`, `ranking`, `point-rules` | Бүгд, нэвтрэлтгүй |
| `/api/app/altan`, `altan/teams/:id`, `altan/meetings/:id` | Алтан цом. Бүгд, нэвтрэлтгүй |
| `/api/app/auth/*` | Бүртгүүлэх, нэвтрэх, нууц үг сэргээх, Google, Facebook |
| `/api/app/me/*` | Нэвтэрсэн хэрэглэгч |
| `/api/app/bukh/*` | Холбоо баталгаажуулсан бөх, зөвхөн өөрийнх нь мэдээлэл |
| `/api/admin/*` | Админ. `admins`, `audit`, онооны дүрэм засах нь зөвхөн `owner` |

Token: `Authorization: Bearer <token>`. Алдаа: `{ "message": "…" }` монголоор. Зураг: `multipart/form-data`, `image` талбар, jpg/png/webp, 5MB.

- **Чансаа, жилийн дүн**: энэ жилийн өгөгдөл хараахан байхгүй бол өгөгдөлтэй сүүлийн жилийг буцаана. Хариуны `year`-ийг харуулна ("2026 оны чансаа"). `ranking?year=2026` тодорхой жил.
- **Жилийн ялалт, ялагдал** = `SeasonRecord` (импорт) + апп дээр барилдсан `Match`. Чөлөөтэй давсан (bye) орохгүй.
- **`home`**: амьд тэмцээний зөвхөн тойм: одоо барилдаж буй, дараагийн 3, сүүлийн 3 дүн, `counts`. 1024 бөхтэй ч 15 KB-аас бага.
- `GET /me/follows`: бөх бүрд `now` (амьд тэмцээн дэх байдал: `live`, `next`, `advanced`, `out`, `champion` = финалд ялсан, тэмцээн дуусаагүй), `wins` (өнөөдрийн ялалтууд: `matchId`, `round`, `final`, `finishedAt`; чөлөөтэй давсан орохгүй). Апп "Яллаа!" дэлгэцийг `wins`-ээс гаргана.
- `GET /bukh/home`: `state` = `normal`, `match_day`, `won`, `out`. `out` ба түрүүлсэн `won` сүүлийн барилдааных нь өдрийн эцэс хүртэл (УБ), тэмцээн `live` хэвээр ч; үлдсэн бөхийнх шөнөжин хэвээр. `onlyToday: false` бол ялалтууд нь нэгээс олон өдрийнх ("Энэ тэмцээнд").
- `DELETE /bukh/tournaments/:id/entry` `{ status }`: оноолт хүртэл (`entry.canCancel`), зөвшөөрсөн ч. `status` нь апп дээр харагдаж байсан төлөв, өөрчлөгдсөн бол 409.
- `POST /bukh/phone-code` `{ phone, password }`: утас солих код ШИНЭ дугаар руу. Дараа нь `profile-changes`-д утастай хамт `code`, `password` заавал (нууц үггүй хэрэглэгчээс нууц үг асуухгүй). Код нь `phone` зориулалттай: бүртгүүлэх, сэргээх код таарахгүй.
- `POST /bukh/profile-changes`: `{ field, value }` эсвэл `{ changes: [{ field, value }] }` (бүгд эсвэл юу ч биш). `GET /bukh/profile`: `pending`, `rejected` (сүүлийн хүсэлт, 30 хоног).
- `GET /bukh/titles`: `state` = `owned`, `pending`, `null` (мэдүүлж болно).
- `POST`, `DELETE /bukh/ready` `{ matchId }`: "Би танхимд ирлээ", Болих. Одоогийн барилдаан нь биш, эхэлсэн, эсвэл оноолтыг буцааж авсан бол 409.
- `serverTime`: `home`, `tournaments/:id` хоёрт. Апп барилдааны цагийг утасны цагаас биш, үүнээс тоолно. `finalWinner`: финал дуусмагц ялагч. Өнөөдөр дууссан тэмцээн тэр өдөртөө `home.live`-д үлдэнэ.
- **`tournaments/:id?round=N`**: тойм + нэг даваа (`round.matches`). `round` өгөхгүй бол одоогийн батлагдсан даваа, батлаагүй даваа 404. Хариунууд gzip-ээр шахагдана.
- **`ranking?page=&limit=&level=&year=`**: хуудаслалттай (байр, бөх, нийт). Байрыг бүх жагсаалт дээр тооцно (4, 4, 6). Дараагийн хуудсыг эхний хариуны `year`-тэй асууна. Бөхийн онооны түүх: `wrestlers/:id/points?year=`.
- **Дүн буцаах**: `POST /api/admin/matches/:id/undo`, зөвхөн хамгийн сүүлийн дүн, дараагийн даваа эхлээгүй бол.

### Алтан цом

Багуудын лиг, тэмцээнээс (`Tournament`) тусдаа. Чансаа, жилийн дүнд орохгүй. Логик: `services/altan.js` (уулзалт, барилдаан), `altanTeams.js` (улирал, баг), хариу: `altanViews.js`.

- Дүрэм улирлын тохиргоонд: `lineupSize` (сондгой), `squadSize`, `playoffTeams`. Ялах оноо = нийт барилдааны тал + 1. Улирал эхэлсний дараа түгжигдэнэ.
- `GET /api/app/altan`: `season` (байхгүй бол `null`; дууссан улирал дараагийнх эхэлтэл харагдана), `live` (жагсаалт: зэрэг хэд хэдэн уулзалт байж болно), `table`, `next` (ойрын 5), `results` (сүүлд дууссан 3, шинэ нь эхэндээ: `stage`, `round`, `date`, багууд, оноо, `winnerTeamId`). `shortName` хоосон бол бүтэн нэр ирнэ.
- `table`: хожил, цөөн хожигдол, авсан барилдаан; тэнцвэл байраа хуваана. `playoff: true` нь шигшээд гарах байранд яг багтсан: хилийн байрыг хуваасан багууд `false`.
- `GET /api/app/altan/meetings/:id`: `winnerTeamId` ялах оноонд хүрмэгц гарна, барилдаан цааш үргэлжилнэ. Эхлээгүй уулзалтын бүрэлдэхүүн нууц.
- Админ `/api/admin/altan/*`: улирал ба дахин нээх (`meetings/:id/reopen`) зөвхөн `owner`. Дүнд `homeId`, `awayId`, `undoNo`; оноонд `seenNo` (харсан `resultNo`) илгээнэ, өөрчлөгдсөн бол 409.
- Даваа бүтэн дууссаны дараа дараагийнх эхэлнэ, нэг даваанд хэд хэдэн барилдаан зэрэг явж болно. Орлуулга эхлээгүй дараагийн даваанаас, хоёр бөх дахин таарахаар бол 409.

## Mock

SMS код үргэлж `1234`. Google/Facebook token: `mock:<id>:<нэр>`. `NODE_ENV=production` үед mock горимтой сервер асахгүй тул 6-р алхам хүртэл production-д гаргах боломжгүй.

## Зураг

`uploads/` нийтийн (бөхийн зураг). `private-uploads/` хувийн (үнэмлэх, гэрчилгээ): зөвхөн `GET /api/admin/requests/:type/:id/photo`-оор админд. Хоёулаа git-д орохгүй. Backup хийхдээ хоёуланг нь, мөн санг хамт хуулна.
