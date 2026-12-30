import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../models.dart';
import '../../poller.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/input_field.dart';
import '../../widgets/nav_bar.dart';
import '../../widgets/ui.dart';
import 'join_screen.dart';
import 'wrestler_screen.dart';

const _settings = [
  ('followedMatch', 'Миний бөх барилдах үед'),
  ('followedResult', 'Миний бөхийн дүн гарахад'),
  ('newTournament', 'Шинэ тэмцээн зарлахад'),
];

/// Миний хуудас (Me)
class MeScreen extends StatefulWidget {
  const MeScreen({super.key});

  static Future<void> open(BuildContext context) => Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => const MeScreen()));

  @override
  State<MeScreen> createState() => _MeScreenState();
}

class _MeScreenState extends State<MeScreen> {
  late final _page = Poller<Me>(_load, every: (_) => const Duration(seconds: 15));
  Map<String, bool> _on = const {};

  /// Тохиргоо солих бүрд нэмэгдэнэ: түүнээс өмнө асуусан хариуг хаяна
  int _version = 0;
  bool _leaving = false;

  Future<Me> _load() async {
    final state = AppScope.read(context), version = _version;
    final mine = state.loadMine();
    final List<Object?> replies;
    try {
      replies = await Future.wait([state.fetchMe(), state.api.get('/me/notification-settings')]);
    } finally {
      await mine; // дуусахаас нааш дараагийн ачаалал эхлэхгүй
    }
    final [me, settings] = replies;
    if (version == _version) {
      _on = {for (final (key, _) in _settings) key: asJson(settings)[key] == true};
    }
    return Me(asJson(me));
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Гарсан, устгасан, эсвэл нэвтрэлтийн хугацаа дууссан: нээлттэй цонхтой нь хамт хаана
    if (AppScope.of(context).loggedIn || _leaving) return;
    _leaving = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
    });
  }

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  Future<void> _flip(String key) async {
    final state = AppScope.read(context), to = !(_on[key] ?? false);
    void show(bool on) {
      _version++;
      if (mounted) setState(() => _on = {..._on, key: on});
    }

    show(to);
    try {
      await state.api.put('/me/notification-settings', {key: to});
      _version++;
    } on ApiException catch (e) {
      show(!to);
      state.showMessage(e.offline ? 'Интернэт алга. Дахин оролдоно уу.' : e.message);
    }
  }

  void _goTab(int tab) {
    AppScope.read(context).goTab(tab);
    Navigator.of(context).popUntil((r) => r.isFirst);
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    _page.visible = (ModalRoute.isCurrentOf(context) ?? true) && state.loggedIn;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: lightIcons,
      child: Scaffold(
        body: ColoredBox(
          color: C.blue,
          child: SafeArea(
            bottom: false,
            child: ColoredBox(
              color: Colors.white,
              child: ListenableBuilder(
                listenable: _page,
                builder: (context, _) {
                  final me = _page.data;
                  if (me == null) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _head(state, null),
                        Expanded(
                          child: _page.error == null ? const LoadingView() : ErrorView(error: _page.error!, onRetry: _page.refresh),
                        ),
                        // Хуудас ачаалагдахгүй байсан ч гарч болно
                        if (_page.error != null) Padding(padding: const EdgeInsets.all(20), child: _logout(state)),
                      ],
                    );
                  }
                  return RefreshIndicator(
                    onRefresh: _page.refresh,
                    child: ListView(padding: EdgeInsets.zero, physics: const AlwaysScrollableScrollPhysics(), children: _content(state, me)),
                  );
                },
              ),
            ),
          ),
        ),
        bottomNavigationBar: NavBar(tab: null, onTap: _goTab),
      ),
    );
  }

  Widget _head(AppState state, Me? me) => Container(
    color: C.blue,
    padding: const EdgeInsets.fromLTRB(8, 8, 20, 22),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            IconTap(Ic.back, 'Буцах', () => Navigator.pop(context), color: Colors.white),
            Expanded(
              child: Text(
                'Миний хуудас',
                style: ts(17, weight: w600, color: Colors.white),
              ),
            ),
          ],
        ),
        if (me != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 6, 0, 0),
            child: Row(
              children: [
                ExcludeSemantics(
                  child: Container(
                    width: 72,
                    height: 72,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(color: C.gold, shape: BoxShape.circle),
                    child: Text(
                      me.name.isEmpty ? '?' : me.name.characters.first.toUpperCase(),
                      textScaler: TextScaler.noScaling,
                      style: ts(30, weight: w800, color: C.ink),
                    ),
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Semantics(
                        header: true,
                        child: OneLine(
                          me.name,
                          align: Alignment.centerLeft,
                          style: ts(26, weight: w800, height: 1.2, em: -0.02, color: Colors.white),
                        ),
                      ),
                      Text(state.follows.isEmpty ? 'Бөх дагаагүй байна' : '${state.follows.length} бөх дагаж байна', style: ts(17, color: C.onBlue)),
                    ],
                  ),
                ),
              ],
            ),
          ),
      ],
    ),
  );

  List<Widget> _content(AppState state, Me me) => [
    _head(state, me),
    Padding(
      padding: const EdgeInsets.fromLTRB(20, 11, 20, 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          StaleLine(_page.error),
          SectionHead('Миний бөхчүүд', link: 'Бөх нэмэх', onLink: () => _goTab(AppState.wrestlersTab)),
          if (state.follows.isEmpty) const NoteBox('Та бөх дагаагүй байна', text: 'Бөхийн хажуугийн "Дагах" товчийг дарна уу.', color: C.paleBlue),
          for (final f in state.follows) _FollowRow(f, key: ValueKey(f.wrestler.id)),
          const SizedBox(height: 20),
          Semantics(header: true, child: Text('Мэдэгдэл авах', style: h2Style)),
          const SizedBox(height: 4),
          for (final (key, label) in _settings) _Switch(label, on: _on[key] ?? false, onTap: () => unawaited(_flip(key))),
          const SizedBox(height: 20),
          Semantics(header: true, child: Text('Бөхийн хэсэг', style: h2Style)),
          const SizedBox(height: 4),
          _role(me),
          if (state.isWrestler)
            Padding(
              padding: const EdgeInsets.only(top: 14),
              child: BigButton('Бөхийн хэсэг рүү', color: C.blue, onTap: state.enterBukh),
            ),
          const SizedBox(height: 20),
          _logout(state),
          Center(child: TextLink('Бүртгэл устгах', () => unawaited(_delete(me)), color: C.mute)),
          const DemoNote(top: 4),
        ],
      ),
    ),
  ];

  Widget _role(Me me) {
    final w = me.wrestler;
    final (title, text, color, onTap) = switch (me.requestStatus) {
      _ when w != null => ('Бөхийн эрх баталгаажсан', w.name, C.blue, () => unawaited(WrestlerScreen.open(context, w))),
      'pending' => ('Би бөх', 'Хүсэлтийг холбоо шалгаж байна', C.blue, null),
      'rejected' => ('Би бөх', me.requestReason.isEmpty ? 'Хүсэлтээс татгалзсан' : 'Татгалзсан: ${me.requestReason}', C.error, _join),
      _ => ('Би бөх', 'Бөхийн эрх авах хүсэлт илгээх', C.mute, _join),
    };
    final row = Container(
      constraints: const BoxConstraints(minHeight: 72),
      padding: const EdgeInsets.symmetric(vertical: 8),
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: C.soft)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: ts(17, weight: w700, height: 1.3)),
                Text(text, style: ts(16, color: color)),
              ],
            ),
          ),
          if (onTap != null) const AppIcon(Ic.chevron, size: 22, color: C.mute),
        ],
      ),
    );
    return onTap == null ? row : Tap(onTap: onTap, child: row);
  }

  void _join() => unawaited(JoinScreen.open(context));

  Widget _logout(AppState state) => BigButton('Гарах', color: C.paleBlue, textColor: C.error, onTap: () => unawaited(state.logout()));

  Future<void> _delete(Me me) => openSheet<void>(context, padding: const EdgeInsets.fromLTRB(24, 26, 24, 20), builder: (_) => _DeleteSheet(me));
}

class _FollowRow extends StatelessWidget {
  final Followed f;
  const _FollowRow(this.f, {super.key});

  @override
  Widget build(BuildContext context) {
    final (text, color) = switch (f.state) {
      'live' => ('Одоо барилдаж байна', C.error),
      'next' => ('${f.round}-р даваанд барилдана', C.blue),
      'advanced' => ('${f.round}-р даваанд гарсан', C.blue),
      'champion' => ('Түрүүлсэн', C.blue),
      'out' => ('Хасагдсан', C.mute),
      _ => (f.wrestler.title, C.mute),
    };
    return Tap(
      onTap: () => unawaited(WrestlerScreen.open(context, f.wrestler)),
      child: Container(
        constraints: const BoxConstraints(minHeight: 79),
        padding: const EdgeInsets.symmetric(vertical: 8),
        decoration: const BoxDecoration(
          border: Border(bottom: BorderSide(color: C.soft)),
        ),
        child: Row(
          children: [
            Avatar(f.wrestler, size: 58),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  OneLine(
                    f.wrestler.name,
                    align: Alignment.centerLeft,
                    style: ts(18, weight: w700, height: 1.3),
                  ),
                  Row(
                    children: [
                      if (f.state == 'live') ...[
                        const DecoratedBox(
                          decoration: BoxDecoration(color: C.red, shape: BoxShape.circle),
                          child: SizedBox(width: 9, height: 9),
                        ),
                        const SizedBox(width: 7),
                      ],
                      Flexible(
                        child: Text(
                          text,
                          style: ts(16, weight: w600, color: color),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const AppIcon(Ic.chevron, size: 22, color: C.mute),
          ],
        ),
      ),
    );
  }
}

class _Switch extends StatelessWidget {
  final String label;
  final bool on;
  final VoidCallback onTap;
  const _Switch(this.label, {required this.on, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final time = MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 150);
    return MergeSemantics(
      child: Tap(
        toggled: on,
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 59),
          padding: const EdgeInsets.symmetric(vertical: 6),
          decoration: const BoxDecoration(
            border: Border(bottom: BorderSide(color: C.soft)),
          ),
          child: Row(
            children: [
              Expanded(child: Text(label, style: ts(17))),
              const SizedBox(width: 12),
              AnimatedContainer(
                duration: time,
                width: 52,
                height: 32,
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(color: on ? C.blue : const Color(0xFF8A93B5), borderRadius: BorderRadius.circular(16)),
                child: AnimatedAlign(
                  duration: time,
                  alignment: on ? Alignment.centerRight : Alignment.centerLeft,
                  child: const DecoratedBox(
                    decoration: BoxDecoration(color: Colors.white, shape: BoxShape.circle),
                    child: SizedBox(width: 26, height: 26),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Устгахаас өмнө юу болохыг хэлж, нууц үгээр баталгаажуулна
class _DeleteSheet extends StatefulWidget {
  final Me me;
  const _DeleteSheet(this.me);

  @override
  State<_DeleteSheet> createState() => _DeleteSheetState();
}

class _DeleteSheetState extends State<_DeleteSheet> {
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _go() async {
    if (_busy) return;
    final needed = widget.me.hasPassword;
    if (needed && _password.text.isEmpty) return setState(() => _error = 'Нууц үгээ бичнэ үү.');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      // Амжилттай бол MeScreen нээлттэй цонхтой нь хамт хаагдана
      await AppScope.read(context).deleteAccount(needed ? _password.text : null);
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = e.message;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    mainAxisSize: MainAxisSize.min,
    children: [
      Semantics(
        header: true,
        child: Text('Бүртгэлээ устгах уу?', style: ts(26, weight: w800, height: 1.15, em: -0.02)),
      ),
      const SizedBox(height: 10),
      Text('Таны нэр, утасны дугаар, дагасан бөх, сануулга бүрмөсөн устана. Буцааж сэргээх боломжгүй.', style: ts(17)),
      if (widget.me.wrestler != null)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text('Бөхийн нийтийн мэдээлэл холбооны бүртгэлд үлдэнэ.', style: ts(17)),
        ),
      if (widget.me.hasPassword) ...[
        const SizedBox(height: 14),
        PasswordField(controller: _password, error: _error, onChanged: () => setState(() => _error = null), onDone: _go),
      ] else
        FieldError(_error),
      const SizedBox(height: 18),
      BigButton(_busy ? 'Түр хүлээнэ үү…' : 'Бүртгэл устгах', height: 56, busy: _busy, onTap: _go),
      const SizedBox(height: 10),
      BigButton('Болих', height: 56, color: C.paleBlue, textColor: C.ink, busy: _busy, onTap: () => Navigator.pop(context)),
    ],
  );
}
