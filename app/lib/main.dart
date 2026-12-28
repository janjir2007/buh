import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'config.dart';
import 'poller.dart';
import 'screens/bukh/shell.dart';
import 'screens/shell.dart';
import 'state.dart';
import 'theme.dart';
import 'winner_watch.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final url = resolveApiUrl();
  if (url == null) {
    // Release build-ийг API_URL-гүй хийсэн: хаяг зохиохгүй, тодорхой хэлнэ
    runApp(const ConfigErrorApp());
    return;
  }
  final state = AppState(ApiClient(baseUrl: url));
  await state.start();
  runApp(BuhApp(state: state));
}

class BuhApp extends StatefulWidget {
  final AppState state;
  const BuhApp({super.key, required this.state});

  @override
  State<BuhApp> createState() => _BuhAppState();
}

class _BuhAppState extends State<BuhApp> {
  late final _winners = WinnerWatch(widget.state);

  /// Бөхийн эрх нээгдсэн, хаагдсаныг апп нээх, буцаж ирэх бүрд, бөх эсвэл хүсэлт нь хүлээгдэж буй бол 30 секунд тутам асууна
  late final Poller<void> _access = Poller(
    widget.state.fetchMe,
    every: (_) =>
        widget.state.isWrestler || widget.state.requestPending || _access.error != null ? const Duration(seconds: 30) : const Duration(hours: 1),
  );
  bool _pending = false;

  void _changed() {
    final state = widget.state;
    // Хүсэлт дөнгөж илгээсэн: урт хүлээлтийг эхнээс нь
    if (state.requestPending && !_pending) _access.visible = false;
    _pending = state.requestPending;
    _access.visible = state.loggedIn;
  }

  @override
  void initState() {
    super.initState();
    _winners.start();
    widget.state.addListener(_changed);
    _changed();
  }

  @override
  void dispose() {
    _winners.dispose();
    widget.state.removeListener(_changed);
    _access.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppScope(
    notifier: widget.state,
    child: MaterialApp(
      title: 'Монгол бөх',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      locale: const Locale('mn'),
      supportedLocales: const [Locale('mn'), Locale('en')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      scaffoldMessengerKey: widget.state.messengerKey,
      navigatorKey: widget.state.navigatorKey,
      navigatorObservers: [_winners.routes],
      home: Builder(builder: (context) => AppScope.of(context).bukh ? const BukhShell() : const Shell()),
    ),
  );
}

class ConfigErrorApp extends StatelessWidget {
  const ConfigErrorApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: buildTheme(),
    home: const Scaffold(
      body: Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text('Тохиргооны алдаа: энэ хувилбарыг --dart-define=API_URL=https://… гүйгээр build хийсэн байна.', textAlign: TextAlign.center),
        ),
      ),
    ),
  );
}
