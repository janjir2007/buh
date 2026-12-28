import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../labels.dart';
import '../../models.dart';
import '../../poller.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/matches.dart';
import '../../widgets/ui.dart';
import '../login_screen.dart';

/// Нүүр. Тэмцээнтэй өдөр (Main), тэмцээнгүй өдөр (HomeQuiet): аль нь болохыг backend шийднэ.
class HomeScreen extends StatefulWidget {
  final bool active;
  const HomeScreen({super.key, required this.active});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  // Амьд тэмцээн 5 секунд тутам; тэмцээнгүй үед зөвхөн эхэлснийг нь мэдэхэд хангалттай
  late final _poller = Poller<HomeData>(
    AppScope.read(context).loadHome,
    every: (d) => d != null && (d.live == null || d.live!.status == 'finished') ? const Duration(seconds: 30) : const Duration(seconds: 5),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _poller.visible = widget.active;
  }

  @override
  void didUpdateWidget(HomeScreen old) {
    super.didUpdateWidget(old);
    _poller.visible = widget.active;
  }

  @override
  void dispose() {
    _poller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: _poller,
    builder: (context, _) {
      final data = _poller.data;
      if (data == null) {
        final error = _poller.error;
        return Column(
          children: [
            const Padding(padding: EdgeInsets.fromLTRB(20, 10, 20, 0), child: _Header()),
            Expanded(
              child: error == null ? const LoadingView() : ErrorView(error: error, onRetry: _poller.refresh),
            ),
          ],
        );
      }
      return RefreshIndicator(
        onRefresh: _poller.refresh,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 20),
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            const _Header(),
            StaleLine(_poller.error),
            if (data.live != null) ..._live(context, data, data.live!) else ..._quiet(context, data),
          ],
        ),
      );
    },
  );

  List<Widget> _live(BuildContext context, HomeData data, LiveTournament t) {
    final state = AppScope.of(context);
    final mine = state.follows.where((f) => f.state != null).toList();
    return [
      LiveCard(t, followed: state.follows.map((f) => f.wrestler.id).toSet()),
      const SizedBox(height: 14),
      const _RulesButton(color: C.paleGold),
      if (t.lastResults.isNotEmpty) ...[
        const SizedBox(height: 10), // холбоос 48 өндөр (дизайнд 44)
        SectionHead('Сүүлийн дүн', link: 'Бүх дүн', onLink: () => state.goTab(AppState.matchesTab)),
        for (final m in t.lastResults) Padding(padding: const EdgeInsets.only(top: 10), child: ResultCard(m)),
      ],
      if (mine.isNotEmpty) ...[const SizedBox(height: 18), const SectionHead('Миний дагадаг бөх'), for (final f in mine) _FollowedRow(f)],
      if (data.upcoming.isNotEmpty) ...[
        const SizedBox(height: 18),
        const SectionHead('Удахгүй'),
        for (final (i, u) in data.upcoming.indexed)
          Container(
            padding: const EdgeInsets.symmetric(vertical: 10),
            decoration: BoxDecoration(
              border: i < data.upcoming.length - 1 ? const Border(bottom: BorderSide(color: C.line)) : null,
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Text(u.name, style: ts(17, weight: w600)),
                ),
                const SizedBox(width: 12),
                Text(shortDate(u.date), style: ts(15, color: C.mute, height: 1.64)),
              ],
            ),
          ),
      ],
      const DemoNote(),
    ];
  }

  List<Widget> _quiet(BuildContext context, HomeData data) {
    final state = AppScope.read(context);
    final champion = data.lastChampion;
    return [
      _NextCard(data.upcoming.firstOrNull),
      if (champion != null) ...[
        const SizedBox(height: 10), // холбоос 48 өндөр (дизайнд 44)
        SectionHead('Сүүлийн түрүү бөх', link: 'Бүх дүн', onLink: () => state.goTab(AppState.matchesTab)),
        Tap(
          onTap: () => state.goTab(AppState.wrestlersTab),
          color: C.paleGold,
          radius: 18,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(
              children: [
                Avatar(champion.wrestler, size: 68, ring: C.gold),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(champion.wrestler.name, style: ts(19, weight: w700)),
                      Text(champion.tournament, style: ts(16)),
                    ],
                  ),
                ),
                const AppIcon(Ic.chevron, size: 22),
              ],
            ),
          ),
        ),
      ],
      if (data.top.isNotEmpty) ...[
        const SizedBox(height: 10), // холбоос 48 өндөр (дизайнд 44)
        SectionHead(
          // Шинэ жилийн оноо хараахан байхгүй бол аль жилийнх болохыг хэлнэ
          data.rankingYear == data.currentYear ? 'Шилдэг 3 бөх' : 'Шилдэг 3 бөх, ${data.rankingYear} он',
          link: 'Чансаа',
          onLink: () => state.goTab(AppState.rankingTab),
        ),
        const SizedBox(height: 6),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final (i, r) in data.top.indexed) ...[if (i > 0) const SizedBox(width: 8), Expanded(child: _TopWrestler(r))],
          ],
        ),
      ],
      const SizedBox(height: 20),
      const _RulesButton(color: C.paleBlue),
      const DemoNote(top: 14),
    ];
  }
}

class _Header extends StatelessWidget {
  const _Header();

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        children: [
          Expanded(
            child: Semantics(
              header: true,
              child: Text('Монгол бөх', style: ts(26, weight: w800, height: 1.15, em: -0.02)),
            ),
          ),
          _icon(Ic.search, 'Бөх хайх', () => state.goTab(AppState.wrestlersTab)),
          Transform.translate(
            offset: const Offset(12, 0),
            child: state.loggedIn
                ? _icon(Ic.account, 'Миний хуудас', () => _account(context))
                : _icon(Ic.account, 'Нэвтрэх', () => LoginScreen.open(context)),
          ),
        ],
      ),
    );
  }

  Widget _icon(Ic icon, String label, VoidCallback onTap) => Transform.translate(
    offset: icon == Ic.search ? const Offset(12, 0) : Offset.zero,
    child: Tap(
      onTap: onTap,
      radius: 24,
      label: label,
      child: SizedBox(width: 48, height: 48, child: Center(child: AppIcon(icon))),
    ),
  );

  // "Миний хуудас" дараагийн алхамд. Одоохондоо зөвхөн гарах.
  void _account(BuildContext context) {
    final state = AppScope.read(context);
    unawaited(
      showSheet(
        context,
        title: 'Миний хуудас',
        child: Text('Удахгүй', style: ts(17, color: C.mute)),
        button: 'Гарах',
        onButton: () => unawaited(state.logout()),
      ),
    );
  }
}

/// Дараагийн тэмцээн, "Надад сануулаарай"
class _NextCard extends StatefulWidget {
  final Tournament? next;
  const _NextCard(this.next);

  @override
  State<_NextCard> createState() => _NextCardState();
}

class _NextCardState extends State<_NextCard> {
  bool _busy = false;

  Future<void> _toggle(Tournament t, bool on) async {
    final state = AppScope.read(context);
    // Зочин: нэвтэрсний дараа хүссэн сануулга нь тавигдаж, энэ дэлгэц рүү буцна
    if (!state.loggedIn && !await LoginScreen.open(context)) return;
    if (!mounted) return;
    setState(() => _busy = true);
    try {
      await state.setReminder(t.id, on);
      state.showMessage(on ? '${t.name}: сануулна.' : 'Сануулга унтарлаа.');
    } on ApiException catch (e) {
      state.showMessage(e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.next;
    final on = t != null && AppScope.of(context).reminders.contains(t.id);
    return ClipRRect(
      borderRadius: BorderRadius.circular(22),
      child: ColoredBox(
        color: C.blue,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // CSS object-position: 50% 78%
            Image.asset('assets/images/steppe.jpg', height: 140, fit: BoxFit.cover, alignment: const Alignment(0, 0.56), excludeFromSemantics: true),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 16, 18, 18),
              child: t == null
                  ? Text(
                      'Дараагийн тэмцээн хараахан товлогдоогүй байна',
                      style: ts(19, weight: w700, color: Colors.white, height: 1.3),
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text('Дараагийн тэмцээн', style: ts(16, color: C.onBlue)),
                                  const SizedBox(height: 2),
                                  Text(
                                    t.name,
                                    style: ts(23, weight: w800, color: Colors.white, height: 1.2, em: -0.02),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(dateWithDay(t.date), style: ts(16, color: Colors.white)),
                                ],
                              ),
                            ),
                            const SizedBox(width: 16),
                            _DaysLeft(t.daysLeft),
                          ],
                        ),
                        const SizedBox(height: 16),
                        BigButton(
                          on ? 'Сануулахаар тохирлоо' : 'Надад сануулаарай',
                          toggled: on,
                          busy: _busy,
                          color: on ? C.darkBlue : Colors.white,
                          textColor: on ? Colors.white : C.blue,
                          onTap: () => _toggle(t, !on),
                        ),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DaysLeft extends StatelessWidget {
  final int days;
  const _DaysLeft(this.days);

  @override
  Widget build(BuildContext context) => Container(
    width: 92,
    padding: const EdgeInsets.fromLTRB(4, 10, 4, 12),
    decoration: BoxDecoration(color: C.gold, borderRadius: BorderRadius.circular(16)),
    child: days == 0
        ? FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              'Өнөөдөр',
              style: ts(18, weight: w800, color: C.ink),
            ),
          )
        : Column(
            children: [
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  '$days',
                  style: ts(42, weight: w800, color: C.ink, height: 1),
                ),
              ),
              Text(
                'өдрийн дараа',
                textAlign: TextAlign.center,
                style: ts(15, weight: w600, color: C.ink, height: 1.64),
              ),
            ],
          ),
  );
}

class _TopWrestler extends StatelessWidget {
  final RankRow row;
  const _TopWrestler(this.row);

  @override
  Widget build(BuildContext context) => Tap(
    onTap: () => AppScope.read(context).goTab(AppState.wrestlersTab),
    child: Column(
      children: [
        Stack(
          clipBehavior: Clip.none,
          children: [
            Avatar(row.wrestler, size: 72),
            Positioned(
              left: -4,
              top: -4,
              child: Container(
                width: 28,
                height: 28,
                alignment: Alignment.center,
                decoration: BoxDecoration(shape: BoxShape.circle, color: row.rank == 1 ? C.gold : C.blue),
                child: Text(
                  '${row.rank}',
                  textScaler: TextScaler.noScaling,
                  style: ts(15, weight: w700, color: row.rank == 1 ? C.ink : Colors.white, height: 1),
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        OneLine(row.wrestler.name, style: ts(15, weight: w700, height: 1.3)),
        Text(
          '${row.total} оноо',
          textAlign: TextAlign.center,
          style: ts(15, color: C.mute),
        ),
      ],
    ),
  );
}

class _FollowedRow extends StatelessWidget {
  final Followed f;
  const _FollowedRow(this.f);

  @override
  Widget build(BuildContext context) {
    final (text, color) = switch (f) {
      Followed(state: 'live') => ('Одоо барилдаж байна', C.error),
      Followed(state: 'out') => ('Хасагдсан', C.mute),
      Followed(:final wins) when wins > 0 => ('Өнөөдөр $wins ялалт', C.mute),
      _ => ('${f.round}-р даваанд', C.mute),
    };
    return Tap(
      onTap: () => AppScope.read(context).goTab(AppState.wrestlersTab),
      child: Padding(
        padding: const EdgeInsets.only(top: 4, bottom: 4),
        child: Row(
          children: [
            Avatar(f.wrestler, size: 62),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(f.wrestler.name, style: ts(17, weight: w700)),
                  Text(text, style: ts(15, color: color)),
                ],
              ),
            ),
            const AppIcon(Ic.chevron, size: 22),
          ],
        ),
      ),
    );
  }
}

class _RulesButton extends StatelessWidget {
  final Color color;
  const _RulesButton({required this.color});

  @override
  Widget build(BuildContext context) => Tap(
    onTap: () => unawaited(showSheet(context, title: 'Бөхийн 3 энгийн дүрэм', child: const _Rules(), button: 'Ойлголоо')),
    color: color,
    radius: 16,
    child: Container(
      constraints: const BoxConstraints(minHeight: 58),
      padding: const EdgeInsets.fromLTRB(16, 12, 14, 12),
      child: Row(
        children: [
          Expanded(
            child: Text('Бөхийн 3 энгийн дүрэм', style: ts(17, weight: w700)),
          ),
          const AppIcon(Ic.chevron, size: 22),
        ],
      ),
    ),
  );
}

class _Rules extends StatelessWidget {
  const _Rules();

  static const _items = [
    ('Унасан нь ялагдана', 'Өвдөг, тохой эсвэл бие нь газарт хүрвэл унасан гэж үзнэ.'),
    ('Ялагдсан бөх хасагдана', 'Даваа бүрийн дараа бөхчүүдийн тал нь үлдэнэ.'),
    ('Сүүлд үлдсэн нь түрүүлнэ', 'Нэг ч удаа унаагүй бөх барилдааны түрүүг авна.'),
  ];

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (final (i, (title, text)) in _items.indexed)
        Padding(
          padding: EdgeInsets.only(top: i == 0 ? 0 : 18),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 36,
                height: 36,
                alignment: Alignment.center,
                decoration: const BoxDecoration(shape: BoxShape.circle, color: C.blue),
                child: Text(
                  '${i + 1}',
                  textScaler: TextScaler.noScaling,
                  style: ts(17, weight: w700, color: Colors.white),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: ts(17, weight: w700)),
                    Text(text, style: ts(16, color: C.mute)),
                  ],
                ),
              ),
            ],
          ),
        ),
    ],
  );
}
