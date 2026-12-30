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
import '../../widgets/motion.dart';
import '../../widgets/ui.dart';
import '../login_screen.dart';
import 'ranking_screen.dart';
import 'wrestler_screen.dart';
import 'wrestlers_screen.dart';

/// Нүүр (reference/v2). Тэмцээнтэй өдөр (Main), тэмцээнгүй өдөр (HomeQuiet): аль нь болохыг backend шийднэ.
class HomeScreen extends StatelessWidget {
  final Poller<HomeData> home;
  const HomeScreen(this.home, {super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: home,
    builder: (context, _) {
      final data = home.data;
      if (data == null) {
        final error = home.error;
        return Column(
          children: [
            // Нүүр ачаалагдаагүй байсан ч Бөхчүүд, Чансаа руу орж болно
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 10, 20, 0),
              child: Column(children: [_Header(), HomeLinks()]),
            ),
            Expanded(
              child: error == null ? const LoadingView() : ErrorView(error: error, onRetry: home.refresh),
            ),
          ],
        );
      }
      return RefreshIndicator(
        onRefresh: home.refresh,
        child: Stage(
          key: ValueKey(data.live != null),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 10, 20, 32),
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              const _Header(),
              StaleLine(home.error),
              ...rising(data.live != null ? _live(context, data, data.live!) : _quiet(context, data)),
            ],
          ),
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
      const HomeLinks(),
      if (t.lastResults.isNotEmpty) ...[
        const SizedBox(height: 10), // холбоос 48 өндөр (дизайнд 44)
        SectionHead('Сүүлийн дүн', link: 'Бүх дүн', onLink: () => state.goMatches(results: true)),
        for (final m in t.lastResults) Padding(padding: const EdgeInsets.only(top: 10), child: ResultCard(m)),
      ],
      if (mine.isNotEmpty) ...[const SizedBox(height: 18), const SectionHead('Миний дагадаг бөх'), for (final f in mine) _FollowedRow(f)],
      const SizedBox(height: 18),
      const _RulesButton(),
      const DemoNote(),
    ];
  }

  List<Widget> _quiet(BuildContext context, HomeData data) {
    final state = AppScope.read(context);
    final champion = data.lastChampion;
    return [
      _NextCard(data.upcoming.firstOrNull),
      const SizedBox(height: 14),
      const HomeLinks(),
      if (champion != null) ...[
        const SizedBox(height: 10), // холбоос 48 өндөр (дизайнд 44)
        SectionHead('Сүүлийн түрүү бөх', link: 'Бүх дүн', onLink: () => state.goMatches(results: true)),
        Tap(
          onTap: () => WrestlerScreen.open(context, champion.wrestler),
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
      const SizedBox(height: 20),
      const _RulesButton(),
      const DemoNote(top: 14),
    ];
  }
}

class _Header extends StatelessWidget {
  const _Header();

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: 48),
    margin: const EdgeInsets.only(bottom: 8),
    alignment: Alignment.centerLeft,
    child: Semantics(
      header: true,
      child: Text('Монгол бөх', style: ts(26, weight: w800, height: 1.15, em: -0.02)),
    ),
  );
}

/// Бөхчүүд, Чансаа руу орох хоёр товч
class HomeLinks extends StatelessWidget {
  const HomeLinks({super.key});

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(child: _HomeLink(Ic.hat, 'Бөхчүүд', () => unawaited(WrestlersScreen.open(context)))),
      const SizedBox(width: 10),
      Expanded(child: _HomeLink(Ic.stand, 'Чансаа', () => unawaited(RankingScreen.open(context)))),
    ],
  );
}

class _HomeLink extends StatelessWidget {
  final Ic icon;
  final String label;
  final VoidCallback onTap;
  const _HomeLink(this.icon, this.label, this.onTap);

  @override
  Widget build(BuildContext context) => Tap(
    frame: BoxDecoration(
      borderRadius: BorderRadius.circular(20),
      boxShadow: const [
        BoxShadow(color: C.soft, spreadRadius: 1),
        BoxShadow(color: Color(0x1210173A), offset: Offset(0, 4), blurRadius: 14),
      ],
    ),
    onTap: onTap,
    radius: 20,
    color: Colors.white,
    child: Container(
      height: 76,
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: C.paleGold, borderRadius: BorderRadius.circular(15)),
            child: AppIcon(icon, size: 32, fill: C.gold),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: OneLine(
              label,
              align: Alignment.centerLeft,
              style: ts(18, weight: w700, height: 1.2),
            ),
          ),
        ],
      ),
    ),
  );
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
    // Бөх нэвтрэхэд энэ дэлгэц солигдсон байж болно, сануулга нь тавигдана
    if (mounted) setState(() => _busy = true);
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
            // CSS object-position: 50% 78% → 50% 45%, аажмаар нааш цааш
            Loop(
              duration: const Duration(seconds: 14),
              builder: (t, _) => Image.asset(
                'assets/images/steppe.jpg',
                height: 140,
                width: double.infinity,
                fit: BoxFit.cover,
                alignment: Alignment(0, 0.56 - 0.66 * t),
                excludeFromSemantics: true,
              ),
              child: const SizedBox.shrink(),
            ),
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
                            Pop(child: _DaysLeft(t.daysLeft)),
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

class _FollowedRow extends StatelessWidget {
  final Followed f;
  const _FollowedRow(this.f);

  @override
  Widget build(BuildContext context) {
    final (text, color) = switch (f) {
      Followed(state: 'live') => ('Одоо барилдаж байна', C.error),
      Followed(state: 'champion') => ('Түрүүлсэн', C.blue),
      Followed(state: 'out') => ('Хасагдсан', C.mute),
      Followed(:final wins) when wins > 0 => ('${sinceText(f.onlyToday)} $wins ялалт', C.mute),
      _ => ('${f.round}-р даваанд', C.mute),
    };
    return Tap(
      onTap: () => WrestlerScreen.open(context, f.wrestler),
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
  const _RulesButton();

  @override
  Widget build(BuildContext context) => Tap(
    onTap: () => unawaited(showSheet(context, title: 'Бөхийн 3 энгийн дүрэм', child: const _Rules(), button: 'Ойлголоо')),
    color: C.paleBlue,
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
