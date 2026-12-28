# Бүтээх дараалал (Claude Code)

Эхлэхээс өмнө `reference.zip`-ийг энэ repo-гийн үндсэн хавтаст задална (`reference/screens`, `reference/design` … гарах ёстой).
Алхам бүр: prompt-ыг Claude Code-д өгөх → branch push → шалгуулах → merge → дараагийн алхам.

| # | Алхам | Branch |
|---|---|---|
| 1 | Backend | `feature/backend` |
| 2 | Admin | `feature/admin` |
| 3 | Апп: үзэгчийн хэсэг | `feature/app` |
| 4 | Апп: бөхийн хэсэг | `feature/app-bukh` |
| 5 | Realtime + мэдэгдэл | `feature/realtime` |
| 6 | Жинхэнэ SMS, Google, Facebook, push | `feature/integrations` |

---

## Prompt 1: Backend

```
CLAUDE.md, docs/QUESTIONS.md, reference/demo-data.json-г уншаад feature/backend branch дээр backend/-г бүтээ. mra_youth-ийн backend бүтцийг дага (Express 5, Sequelize 6, pg, JWT, bcryptjs, express-rate-limit, multer, node --test). Эхлээд богино төлөвлөгөөгөө хэл, дараа нь үргэлжлүүл.

Загварууд:
- User (нэр, утас, нууц үг hash, tokenVersion), SocialAccount (google|facebook), SmsCode
- Admin (username, нууц үг hash, role owner|staff, tokenVersion)
- Title (level sum|aimag|uls, name, order), Wrestler (нэр, title, аймаг, сум, дэвжээ, төрсөн огноо, өндөр, жин, зураг, userId nullable unique), WrestlerTitle (он, цол, аль наадам), NaadamResult (бөх, он, давсан даваа)
- Tournament (нэр, өдөр, бүртгэл нээх/хаах өдөр, байршил, size, pointRule, төлөв), Match (tournament, round, position, red, blue, winner, төлөв, startedAt, finishedAt, redReadyAt, blueReadyAt, bye)
- Entry (тэмцээнд орох хүсэлт), RoleRequest (бөхийн эрх + үнэмлэхийн зураг), TitleRequest (+ гэрчилгээний зураг), ProfileChange (талбар, хуучин, шинэ)
- PointRule, PointEntry (wrestler, tournament nullable, огноо, оноо, source match|import), Follow, NotificationSetting (3 тохиргоо), Notification, AuditLog

Логик, services/-д, бүгдэд тест:
- pairing.js: оноолт, bye, гараар солих. Санамсаргүйг тестэд давтагдахуйц болго (seed).
- bracket.js: тэмцээн эхлүүлэх, барилдаан эхлүүлэх, дүн оруулах, даваа дуусахад дараагийн давааг үүсгэх, сүүлийн дүнг буцаах, тэмцээн дуусгах. Transaction + мөр түгжих: хоёр ажилтан зэрэг дарахад дүн нэг л удаа орно, нөгөөд нь 409. Winner заавал тухайн барилдааны хоёр бөхийн нэг.
- points.js: demo-data.json-ийн pointRules-ээс үр дүн totalByRoundsWon-той яг таарна. Тэмцээн дуусахад нэг л удаа бичигдэнэ.
- ranking.js: seed хийсний дараа чансаа expectedRanking-тай яг таарна (4, 4, 6 байр).
- requests.js: 4 төрлийн хүсэлт батлах/татгалзах. Бүртгэл хаагдсан, size дүүрсэн, давхар хүсэлт, аль хэдийн шийдсэн хүсэлтийг 409. Нэг Wrestler-ийг хоёр User авч чадахгүй.

API:
- /api/app/* нийтийн (нэвтрэлтгүй): home (амьд тэмцээн, эсвэл дараагийнх), tournaments, tournaments/:id (одоо, дараа нь, даваа бүр), wrestlers (хайлт, хуудаслалт), wrestlers/:id (амжилт, намтар), ranking (бүгд|улс|аймаг), point-rules.
- /api/app/auth: утсаар бүртгүүлэх (SMS mock код 1234), нэвтрэх, нууц үг сэргээх, google|facebook (mock). Нууц үг 8-72 тэмдэгт. Rate limit.
- /api/app/me: профайл, дагах, мэдэгдлийн тохиргоо, мэдэгдэл, акаунт устгах (App Store шаарддаг), бөхийн эрх хүсэх.
- /api/app/bukh/* зөвхөн холбогдсон бөх: home (state: normal | match_day | won | out ба тухайн төлөвт хэрэгтэй өгөгдөл), тэмцээнд орох/болих, ready/болих, амжилт, цол мэдүүлэх, мэдээлэл засах хүсэлт.
- /api/admin/*: нэвтрэх, тэмцээн CRUD + төлөв, бүртгэл, оноолт, дүн оруулах/буцаах, 4 төрлийн хүсэлт, бөх CRUD + зураг, хувийн зураг үзэх (эрх шалгана), ажилтан (owner), онооны дүрэм (owner), audit.
- Нийтийн хариунд утас, userId, үнэмлэхийн зураг хэзээ ч гарахгүй: үүнд тест бич. Upload: зөвхөн jpg/png/webp, агуулгаар нь шалгана, 5MB.

Seed: demo-data.json-ий 64 бөх, амьд тэмцээн (1-3-р даваа дууссан, 4-р давааны 2 дууссан, 1 явагдаж байгаа, 1 хүлээгдэж байгаа), importedPoints, дизайн дээрх "Өвлийн баярын барилдаан" (12 хоногийн дараа, бүртгэл нээлттэй, 128) ба "Хаврын цом". Огноог seed ажиллуулсан өдрөөс тооц. Амьд тэмцээнийг эхнээс нь bracket.js-ээр тоглуулж үүсгэ. Туршилтын үзэгч 88110001, бөх Ж.Хасбаатар 88110000; нууц үгийг .env-ийн DEMO_PASSWORD, ADMIN_PASSWORD-оос авна, хоосон бол seed ойлгомжтой алдаа өгнө. Production-д seed ажиллахгүй.

.env.example-д бүх утга нууцгүй (DB_PASS, JWT_SECRET, ADMIN_PASSWORD, DEMO_PASSWORD хоосон). README (Windows PowerShell ба Mac хоёуланд нь суулгах команд) бич.
Дуусаад: бүх тестийг ажиллуул, серверийг асааж home, дүн оруулах, хүсэлт батлахыг жинхэнэ хүсэлтээр шалга. Commit хийж feature/backend-г push хий. Юу ажилласан, юу шалгаагүйгээ тодорхой хэл.
```

## Prompt 2: Admin

```
CLAUDE.md-г уншаад feature/admin branch дээр admin/-г бүтээ. mra_youth-ийн admin бүтцийг (shell, modal, confirm, toast, lib/api.ts) дага. Дизайн: reference/screens/admin.png, reference/design/Ad*.html.

Хуудсууд:
- Нэвтрэх
- Дүн оруулах (AdResults): нэг барилдаан том, "Энэ ялсан" 2 товч, Буцаах, "Энэ даваа" жагсаалт. Нэрийн хажууд "Ирсэн" тэмдэг (readyAt). Даваа дуусахад дараагийн давааны оноолтыг харуулж, гараар сольж, батлаад эхлүүлнэ.
- Хүсэлтүүд (AdRequests): Тэмцээнд орох, Бөхийн эрх, Шинэ цол, дизайнд байхгүй 4 дэх таб "Мэдээлэл засах" (хуучин → шинэ). Татгалзахад шалтгаан. Үнэмлэх, гэрчилгээний зургийг томоор үзнэ.
- Тэмцээнүүд + Шинэ тэмцээн (AdNew): жагсаалт, засах, бүртгэл нээх/хаах, цуцлах.
- Тэмцээний хуудас, орсон бөхчүүд: "Бөх нэмэх" (нэр, аймгаар хайж нэг эсвэл олныг сонгоно, аппгүй бөх ч болно; `POST /api/admin/tournaments/:id/entries`). Болоогүй бол `errors`-оос хэн, яагаад гэдгийг бөх тус бүрээр харуулж, сонголтыг хэвээр үлдээнэ. "Хасах" шалтгаантай (`DELETE …/entries/:wrestlerId`), хассан бөх шалтгаантайгаа харагдаж, дахин нэмж болно. Оноолт хийгдсэн бол хоёулаа идэвхгүй.
- Бөхчүүд: хайх, нэмэх, засах, зураг, цол.
- Тохиргоо (owner): ажилтан, онооны дүрэм.
Live хуудас 5 секунд тутам шинэчлэгдэнэ (5-р алхамд realtime болно). Интернэт тасрахад дүн алдагдахгүй: алдааг тод харуулж, дахин илгээх товчтой.
Playwright e2e: нэвтрэх, дүн оруулах + буцаах, даваа дуусгах, хүсэлт батлах, тэмцээн үүсгэх, бөх нэмэх + хасах. 1280 ба tablet 1024 дээр шалга.
Дуусаад build, тест ажиллуулж, push хийгээд үр дүнг хэл.
```

## Prompt 3: Апп, үзэгчийн хэсэг

```
CLAUDE.md-г уншаад feature/app branch дээр app/-д Flutter апп бүтээ. mra_youth-ийн app бүтцийг дага. Дизайн, текстийг reference/screens/fan-*.png, reference/design/-аас яг дага. Дэлгэцийг screens/fan/, хуваалцах хэсгийг widgets/-д.

Дэлгэцүүд: Нүүр (тэмцээнтэй: Main, тэмцээнгүй: HomeQuiet, backend home шийднэ), Тэмцээн Одоо/Дүн (Live, Pairings; цагийг startedAt-аас тоолно), Winner (дагасан бөх ялахад), Бөхчүүд (Search), бөхийн хуудас (Wrestler, WrestlerBio), Чансаа + онооны дүрэм (Ranking, Rules), Нэвтрэх/бүртгүүлэх/нууц үг сэргээх (Login), Миний хуудас (Me) + акаунт устгах, "Би бөх" хүсэлт (WrJoin).
- Нэвтрэхгүйгээр бүгдийг үзнэ ("Алгасах"). Дагах дарахад л нэвтрэхийг санал болгоно.
- Ачаалж байгаа, хоосон, интернэтгүй төлөв бүр монгол тексттэй, "Дахин оролдох" товчтой. Амьд тэмцээн 5 секунд тутам шинэчлэгдэнэ, дэлгэц ар талд орвол зогсоно.
- 360 өргөнтэй утас, 1.3x том үсэг дээр текст тасрахгүй. Android ба iOS.
- Package ID түр: mn.buh.app (store-д гарахаас өмнө батална).
Widget тест: home 2 төлөв, нэвтрэх, чансаа, даваа солих. flutter analyze, flutter test ажиллуул; Flutter суугаагүй бол тестэлсэн гэж хэлэхгүй, тэгж хэл. Push хий.
```

## Prompt 4: Апп, бөхийн хэсэг

```
CLAUDE.md-г уншаад feature/app-bukh branch дээр app/lib/screens/bukh/-д бөхийн хэсгийг нэм. Дизайн: reference/screens/bukh-*.png, reference/design/Wr*.html.

- 3 таб: Нүүр, Тэмцээн, Би. Баталгаажсан бөх нэвтрэхэд шууд энд орно. "Үзэгчийн хэсэг рүү" ба Me-ээс буцаж орох товчоор солино. Бөх биш хүнд энэ хэсэг харагдахгүй.
- Нүүр нэг хуудас, /bukh/home-ийн state-ээр: normal (WrHome), match_day (WrMatch), won (WrMatchWon), out (хасагдсан: хүндэтгэлтэй, өнөөдөр хэдэн даваа давсныг харуулна; дизайн байхгүй тул эхлээд надад санал болго).
- WrHome-ийн том зураг: дэвсгэргүй зураг байвал түүнийг, байхгүй бол энгийн зургийг алтан дэвсгэр дээр цэвэрхэн харуулна.
- "Би танхимд ирлээ" ба Болих, тэмцээнд бүртгүүлэх, амжилт, цол мэдүүлэх, мэдээлэл засах (хүлээгдэж байгаа утгыг харуулна).
- Admin-ий "Ирсэн" тэмдэгтэй хамт төгсгөлөөс төгсгөл хүртэл шалга.
Widget тест: нүүрний 4 төлөв, бөхийн эрхгүй хүн орж чадахгүй. Push хий.
```

## Prompt 5: Realtime + мэдэгдэл

```
backend-д Socket.IO нэм: tournament:<id> (нийтийн), wrestler:<id> (зөвхөн тухайн бөх), admin (JWT). Дүн, буцаалт, даваа, ready өөрчлөгдөх бүрд event. Transaction commit болсны дараа л илгээнэ.
admin, app: 5 секундын polling-ийг соль, холболт тасарвал polling руу буцна.
Мэдэгдэл (Notification + push адаптер, PUSH_MODE=mock): дагасан бөх барилдах, дүн гарах, шинэ тэмцээн (хэрэглэгчийн 3 тохиргоог хүндэтгэнэ); бөхөд: дараагийнх нь та, өрсөлдөгч тодорсон, хүсэлт шийдэгдсэн.
```

## Prompt 6: Жинхэнэ үйлчилгээ (данс, түлхүүр ирсний дараа)

```
SMS провайдер, Google, Facebook нэвтрэлт, FCM push-ийн жинхэнэ адаптер нэм. iOS дээр Google/Facebook нэвтрэлт байгаа тул Sign in with Apple шаардлагатай эсэхийг App Store-ийн одоогийн дүрмээс шалгаж хэл. Token-ийг backend талд шалгана. Mock горим хөгжүүлэлтэд хэвээр үлдэнэ. Production checklist (backup, HTTPS, CORS, rate limit, лог дотор нууц, хувийн мэдээлэл байхгүй) гүйцэтгэ.
```
