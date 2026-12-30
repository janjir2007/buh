# Монгол бөх: апп

Flutter апп (Android, iOS; вэб нь зөвхөн шалгахад). Үзэгчийн хэсэг: нүүр, барилдаан, бөхчүүд, чансаа, нэвтрэх/бүртгүүлэх, миний хуудас, "Би бөх" хүсэлт. Баталгаажсан бөх бол апп шууд бөхийн хэсэгт нээгдэнэ (`lib/screens/bukh/`): нүүр 4 төлөвтэй (энгийн өдөр, тэмцээний өдөр, ялсан, хасагдсан). "Би" табаас үзэгчийн хэсэг рүү, "Миний хуудас"-аас буцаж орно. Алтан цом (`lib/screens/altan/`): багуудын байр, уулзалт, багийн хуудас, нэвтрэлтгүй. Дагасан бөх ялахад "Яллаа!" дэлгэц апп нээлттэй үед гарна (дүрэм нь `lib/winner_watch.dart`-ын эхэнд). Тэмцээн: бүртгүүлэх, болих (зөвшөөрсөн бол асууна, оноолтын дараа болихгүй). Би: мэдээлэл засах хүсэлт, Миний амжилт, цол мэдүүлэх (зурагтай).

## Эхлэхээс өмнө

1. [Flutter](https://docs.flutter.dev/get-started/install) суулгана. Энэ төсөлд 3.50 дээр шалгасан. PATH-д байхгүй бол `flutter`-ийн оронд бүтэн замыг нь бичнэ, жишээ нь Windows-д `C:\src\flutter\bin\flutter.bat`.
2. Backend-ийг асаана ([`../backend/README.md`](../backend/README.md)). Кодоо шинэчилсэн бол `npm run migrate` дахин ажиллуулна.
3. `app/` хавтаст `flutter pub get`.

Windows, Mac дээр команд адилхан. API хаягийг `--dart-define=API_URL=...`-ээр өгнө, төгсгөлд нь `/api` бичихгүй.

## Chrome

`backend/.env`-ийн `CORS_ORIGIN`-д аппын хаягийг таслалаар нэмээд backend-ийг дахин асаана:

```
CORS_ORIGIN=http://localhost:3460,http://localhost:3470
```

```
flutter run -d chrome --web-port 3470 --dart-define=API_URL=http://localhost:4400
```

Порт заавал ижил байна, эс бол "Интернэт алга" гарна. Утасны хэмжээгээр үзэх: Chrome-д F12, дараа нь Ctrl+Shift+M (Mac: Cmd+Option+I, Cmd+Shift+M).

## Android эмулятор

Android Studio (Android SDK) хэрэгтэй. Эмулятор дотроос `10.0.2.2` нь таны компьютер:

```
flutter run --dart-define=API_URL=http://10.0.2.2:4400
```

## Жинхэнэ утас, нэг Wi-Fi дээр

1. Компьютерийн IP хаягийг олно. Windows: `ipconfig` → `IPv4 Address`. Mac: `ipconfig getifaddr en0`. Жишээ нь `192.168.1.20`.
2. Утасны браузераар `http://192.168.1.20:4400/api/health` нээнэ. `{"ok":true}` гарах ёстой. Гарахгүй бол: утас, компьютер нэг Wi-Fi дээр эсэхийг шалгана; Windows Firewall Node.js-ийг асуухад **Private networks**-д зөвшөөрнө; зарим зочны Wi-Fi төхөөрөмж хооронд холбодоггүй.
3. Утсаа кабелиар холбоно. Android: Developer options → USB debugging. iPhone: зөвхөн Mac + Xcode-оор.
4. `flutter run --dart-define=API_URL=http://192.168.1.20:4400`

Шифрлээгүй `http://` хаяг Android-д зөвхөн debug build-д ажиллана. Release-д `https://`.

## Тохиргоо

| `--dart-define` | Юу |
|---|---|
| `API_URL` | Backend-ийн хаяг. Release-д заавал. Debug-д өгөхгүй бол Android `10.0.2.2:4400`, бусад `localhost:4400` |
| `DEMO` | "Жишиг мэдээлэл…" мөр. Debug-д `true`, release-д `false` |

Google, Facebook нэвтрэлт одоогоор mock тул товч нь зөвхөн debug build-д харагдана. Туршилтын утас: 88110001, нууц үг нь `backend/.env`-ийн `DEMO_PASSWORD`. Бүртгүүлэх, нууц үг сэргээх код (SMS) мөн mock: үргэлж `1234`.

## Шалгах

```
flutter analyze
flutter test
```

Дэлгэц бүрийн төлвүүдийн зураг (390x844, 360x640), дизайнтай зэрэгцүүлсэн `compare-*.png` → `screenshots/` (git-д орохгүй). `admin/`-д `npm install`, `npx playwright install chromium` хийсэн, `reference/v2/screens` байвал л зэрэгцүүлнэ. Хэсэг бүр өөрийн `buh_test_e2e_1N` сантай, `buh`-д хүрэхгүй:

```
flutter build web --debug --no-web-resources-cdn --dart-define=API_URL=http://localhost:4411
node tool/screenshots.cjs            # бүгд
node tool/screenshots.cjs matches    # нэг хэсэг: home matches wrestlers ranking me account winner bukh requests altan
                                    # requests: апп → жинхэнэ админ хуудас → апп (админыг өөрөө build хийнэ)
```

## Бүтэц

`lib/`: `api`, `models`, `state` (AppState), `poller` (давтан ачаалалт), `clock` (серверийн цаг), `server_switch` (сервер баталсны дараа л солигдох товч: "Би танхимд ирлээ", "Бүртгүүлэх"), `paged` (хуудаслалттай жагсаалт), `rounds` (Дүн табын даваанууд), `altan_models` (Алтан цомын хариу, "давлаа!"-гийн дүрэм), `theme`, `config`, `labels`, `screens/`, `widgets/`.

Onest фонт (SIL OFL, `assets/fonts/OFL.txt`), зургууд апп дотроо; ажиллах үедээ татахгүй.
