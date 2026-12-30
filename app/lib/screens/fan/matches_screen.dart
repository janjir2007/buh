import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../../labels.dart';
import '../../models.dart';
import '../../poller.dart';
import '../../rounds.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/matches.dart';
import '../../widgets/motion.dart';
import '../../widgets/ui.dart';

/// Барилдаан: Одоо (Live), Дүн (Pairings)
class MatchesScreen extends StatefulWidget {
  final Poller<HomeData> home;
  final bool active;

  /// null: Нүүр таб руу
  final VoidCallback? onBack;
  const MatchesScreen(this.home, {super.key, required this.active, this.onBack});

  @override
  State<MatchesScreen> createState() => _MatchesScreenState();
}

class _MatchesScreenState extends State<MatchesScreen> {
  late final _rounds = Rounds(AppScope.read(context).api);
  late final _life = AppLifecycleListener(onShow: _rounds.distrust);

  @override
  void initState() {
    super.initState();
    widget.home.addListener(_sync);
    _life;
  }

  void _sync() {
    final data = widget.home.data;
    if (data == null) return;
    _rounds.sync(data.live?.id ?? data.lastChampion?.tournamentId, data.live);
    _loadIfOpen();
  }

  void _loadIfOpen() {
    if (widget.active && AppScope.read(context).showResults) unawaited(_rounds.load());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    AppScope.of(context); // Одоо ↔ Дүн
    _loadIfOpen();
  }

  @override
  void didUpdateWidget(MatchesScreen old) {
    super.didUpdateWidget(old);
    if (widget.active && !old.active) {
      _rounds.distrust();
      _loadIfOpen();
    }
  }

  @override
  void dispose() {
    widget.home.removeListener(_sync);
    _life.dispose();
    _rounds.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([widget.home, _rounds]),
    builder: (context, _) {
      final state = AppScope.of(context);
      final data = widget.home.data;
      final name = data?.live?.name ?? (state.showResults ? _rounds.tournament?.name ?? data?.lastChampion?.tournament : null);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _Header(name ?? 'Барилдаан', results: state.showResults, onBack: widget.onBack),
          Expanded(
            child: data == null
                ? (widget.home.error == null ? const LoadingView() : ErrorView(error: widget.home.error!, onRetry: widget.home.refresh))
                : state.showResults
                ? _Results(widget.home, _rounds)
                : data.live == null
                ? _Quiet(data)
                : _Now(widget.home, data.live!),
          ),
        ],
      );
    },
  );
}

class _Header extends StatelessWidget {
  final String title;
  final bool results;
  final VoidCallback? onBack;
  const _Header(this.title, {required this.results, this.onBack});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    return Container(
      color: C.blue,
      padding: EdgeInsets.fromLTRB(8, 8 + MediaQuery.paddingOf(context).top, 16, 14),
      child: Column(
        children: [
          Row(
            children: [
              Tap(
                onTap: onBack ?? () => state.goTab(AppState.homeTab),
                radius: 24,
                label: 'Буцах',
                child: const SizedBox(
                  width: 48,
                  height: 48,
                  child: Center(child: AppIcon(Ic.back, color: Colors.white)),
                ),
              ),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: ts(22, weight: w800, color: Colors.white, height: 1.2, em: -0.01),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Padding(
            padding: const EdgeInsets.only(left: 8),
            child: Segmented(
              labels: const ['Одоо', 'Дүн'],
              index: results ? 1 : 0,
              onBlue: true,
              onTap: (i) => state.goMatches(results: i == 1),
            ),
          ),
        ],
      ),
    );
  }
}

/// Тэмцээнгүй өдрийн "Одоо"
class _Quiet extends StatelessWidget {
  final HomeData data;
  const _Quiet(this.data);

  @override
  Widget build(BuildContext context) {
    final next = data.upcoming.firstOrNull;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        NoteBox(
          'Одоо тэмцээн болохгүй байна',
          text: next == null ? 'Дараагийн тэмцээн хараахан товлогдоогүй байна.' : 'Дараагийнх: ${next.name}, ${dateWithDay(next.date)}.',
          color: C.paleBlue,
        ),
        if (data.lastChampion != null) ...[
          const SizedBox(height: 14),
          BigButton('Сүүлийн тэмцээний дүн', color: C.blue, onTap: () => AppScope.read(context).goMatches(results: true)),
        ],
      ],
    );
  }
}

class _Now extends StatelessWidget {
  final Poller<HomeData> home;
  final LiveTournament t;
  const _Now(this.home, this.t);

  @override
  Widget build(BuildContext context) {
    // Олон дэвжээ: дагадаг бөхийнх нь эхэнд, том
    final mine = AppScope.of(context).follows.map((f) => f.wrestler.id).toSet();
    final live = [...t.live.where((m) => m.has(mine)), ...t.live.where((m) => !m.has(mine))];
    final winner = t.finalWinner;
    final bigNext = winner == null && live.isEmpty ? t.next.firstOrNull : null;
    final next = t.next.where((m) => m != bigNext).toList();
    final (label, body) = switch (0) {
      _ when winner != null => ('Тэмцээн дууслаа', ChampionView(winner)),
      _ when live.isNotEmpty => ('Одоо барилдаж байна', PairView(live.first, size: 104, live: true, middle: MatchClock(live.first.startedAt))),
      _ when bigNext != null => ('Дараагийн барилдаан', PairView(bigNext, size: 104, middle: const PairWord('эсрэг'))),
      _ => ('Одоо болж байна', Padding(padding: const EdgeInsets.symmetric(horizontal: 8), child: WaitingBox(t.shownRound))),
    };
    return RefreshIndicator(
      onRefresh: home.refresh,
      child: Stage(
        child: ListView(
          padding: EdgeInsets.zero,
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            // Мөр үргэлж байна: алга болж, гарахад доорх бөхчүүд дахин орж ирэхгүй
            if (home.error == null) const SizedBox.shrink() else Padding(padding: const EdgeInsets.only(top: 10), child: StaleLine(home.error)),
            Container(
              color: C.blue,
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 22),
              child: Column(
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      LiveDot(color: C.gold, on: winner == null),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          label,
                          style: ts(16, weight: w600, color: Colors.white),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  body,
                ],
              ),
            ),
            ...rising([
              if (live.length > 1)
                _section('Мөн барилдаж байна', [
                  for (final m in live.skip(1)) PairCard(m, color: C.paleBlue, middle: MatchClock(m.startedAt, onBlue: false)),
                ], top: 20),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(winner == null ? '${t.remaining} бөх үлдсэн' : 'Даваанууд', style: h2Style),
                    const SizedBox(height: 12),
                    _Strip(t),
                  ],
                ),
              ),
              if (next.isNotEmpty) _section('Дараа нь', [for (final m in next) PairCard(m)], top: 2),
              if (t.lastResults.isNotEmpty) _section('Дууссан', [for (final m in t.lastResults) ResultCard(m)], top: next.isEmpty ? 2 : 22),
            ]),
            const Padding(padding: EdgeInsets.fromLTRB(20, 0, 20, 32), child: DemoNote(top: 8)),
          ],
        ),
      ),
    );
  }

  Widget _section(String title, List<Widget> cards, {required double top}) => Padding(
    padding: EdgeInsets.fromLTRB(20, top, 20, 0),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(header: true, child: Text(title, style: h2Style)),
        for (final c in cards) Padding(padding: const EdgeInsets.only(top: 10), child: c),
      ],
    ),
  );
}

/// N нүд зэрэгцэнэ. Багтахгүй бол (1024 бөх = 10 даваа) хажуу тийш гүйнэ, [current] нь харагдаж эхэлнэ.
class _Cells extends StatelessWidget {
  final int count, current;
  final double gap;
  final Widget Function(int i) cell;
  const _Cells({required this.count, required this.current, required this.gap, required this.cell});

  static const _min = 48.0;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final fits = count * _min + (count - 1) * gap <= box.maxWidth + 0.01;
      final row = Row(
        mainAxisSize: fits ? MainAxisSize.max : MainAxisSize.min,
        children: [
          for (var i = 1; i <= count; i++) ...[
            if (i > 1) SizedBox(width: gap),
            if (fits) Expanded(child: cell(i)) else SizedBox(width: _min, child: cell(i)),
          ],
        ],
      );
      if (fits) return row;
      final wide = count * _min + (count - 1) * gap;
      return _Sideways(start: min(wide - box.maxWidth, max(0, (current - 1) * (_min + gap) - box.maxWidth / 2 + _min / 2)), child: row);
    },
  );
}

class _Sideways extends StatefulWidget {
  final double start;
  final Widget child;
  const _Sideways({required this.start, required this.child});

  @override
  State<_Sideways> createState() => _SidewaysState();
}

class _SidewaysState extends State<_Sideways> {
  late final _scroll = ScrollController(initialScrollOffset: widget.start);

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(controller: _scroll, scrollDirection: Axis.horizontal, child: widget.child);
}

/// Даваа бүрд хэдэн бөх барилддаг: 64 → 32 → … → 2
class _Strip extends StatelessWidget {
  final LiveTournament t;
  const _Strip(this.t);

  @override
  Widget build(BuildContext context) {
    final now = t.finalWinner != null ? t.totalRounds + 1 : max(1, t.currentRound);
    return _Cells(
      count: t.totalRounds,
      current: now,
      gap: 5,
      cell: (r) => Semantics(
        label: '$r-р даваа: ${_enter(t, r)} бөх${r == now ? ', одоо' : ''}',
        excludeSemantics: true,
        child: Pop.nth(
          r - 1,
          child: Column(
            children: [
              Beat(
                on: r == now,
                child: Container(
                  height: 42,
                  alignment: Alignment.center,
                  padding: const EdgeInsets.symmetric(horizontal: 2),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(10),
                    color: r == now
                        ? C.red
                        : r < now
                        ? C.blue
                        : C.soft,
                  ),
                  child: OneLine(
                    '${_enter(t, r)}',
                    style: ts(18, weight: w800, color: r > now ? C.ink : Colors.white, height: 1.2),
                  ),
                ),
              ),
              const SizedBox(height: 4),
              OneLine(
                '$r-р',
                style: ts(14, weight: r == now ? w700 : FontWeight.w400, color: r == now ? C.red : C.mute),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// r-р даваанд хэдэн бөх орох. 1-р даваанд чөлөөтэй давсан нь ч орно.
int _enter(LiveTournament t, int r) => r == 1 ? t.wrestlers : 1 << max(0, t.totalRounds - r + 1);

class _Results extends StatelessWidget {
  final Poller<HomeData> home;
  final Rounds rounds;
  const _Results(this.home, this.rounds);

  Future<void> _refresh() async {
    await home.refresh();
    await rounds.load(force: true);
  }

  @override
  Widget build(BuildContext context) {
    final t = rounds.tournament;
    final r = rounds.selected;
    if (t == null) {
      if (rounds.error != null) return ErrorView(error: rounds.error!, onRetry: rounds.load);
      final none = home.data!.live == null && home.data!.lastChampion == null;
      return none
          ? ListView(
              padding: const EdgeInsets.all(20),
              children: const [NoteBox('Дүн хараахан алга', text: 'Анхны тэмцээн эхлэхэд энд гарна.', color: C.paleBlue)],
            )
          : const LoadingView();
    }
    if (r == null || t.totalRounds == 0) {
      return ListView(
        padding: const EdgeInsets.all(20),
        children: const [NoteBox('Дүн хараахан алга', text: 'Оноолт удахгүй гарна.', color: C.paleBlue)],
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.fromLTRB(20, 13, 20, 13),
          decoration: const BoxDecoration(
            border: Border(bottom: BorderSide(color: C.line)),
          ),
          child: _Cells(count: t.totalRounds, current: r, gap: 6, cell: (i) => _tab(t, i, i == r)),
        ),
        Expanded(child: _body(context, t, r)),
      ],
    );
  }

  Widget _tab(LiveTournament t, int i, bool on) {
    final out = i <= (t.shownRound ?? 0);
    return Tap(
      selected: on,
      onTap: () => rounds.pick(i),
      label: '$i-р даваа',
      radius: 12,
      color: on
          ? C.blue
          : out
          ? C.soft
          : const Color(0xFFF3F4F9),
      child: ExcludeSemantics(
        child: SizedBox(
          height: 48,
          child: Center(
            child: OneLine(
              '$i',
              style: ts(
                18,
                weight: w700,
                color: on
                    ? Colors.white
                    : out
                    ? C.ink
                    : C.mute,
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _body(BuildContext context, LiveTournament t, int r) {
    final data = rounds.data;
    if (rounds.isOut && data == null) {
      return rounds.error == null ? const LoadingView() : ErrorView(error: rounds.error!, onRetry: rounds.load);
    }
    final done = data == null ? const <MatchInfo>[] : data.matches.where((m) => m.done).toList();
    final running = data != null && !data.complete && t.status == 'live';
    final sum = data == null
        ? '${_enter(t, r)} бөх барилдана'
        : !data.complete
        ? '${data.total - data.done} барилдаан үлдсэн'
        : r == t.totalRounds
        ? 'Финал'
        : '${data.total} бөх үлдсэн';
    final waiting = t.shownRound != null && r == t.shownRound! + 1 && t.shownDone == t.shownTotal;
    final head = [
      StaleLine(home.error ?? rounds.error),
      Semantics(
        liveRegion: true,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.baseline,
          textBaseline: TextBaseline.alphabetic,
          children: [
            Expanded(child: Text('$r-р даваа', style: h2Style)),
            const SizedBox(width: 12),
            Text(sum, style: ts(15, color: C.mute)),
          ],
        ),
      ),
    ];
    final tail = [
      if (data == null)
        _gap(14, NoteBox('Энэ даваа эхлээгүй байна', text: waiting ? 'Дараагийн оноолт удахгүй гарна.' : '${r - 1}-р давааны дараа энд гарна.'))
      else if (done.isEmpty)
        _gap(14, const NoteBox('Энэ даваанд дүн хараахан гараагүй байна')),
      if (running) _gap(14, BigButton('Үргэлжилж буй барилдаан', color: C.blue, onTap: () => AppScope.read(context).goMatches(results: false))),
      const DemoNote(top: 14),
    ];
    return RefreshIndicator(
      onRefresh: _refresh,
      child: Stage(
        // Даваа солигдоход мөрүүд дахин орж ирнэ, шинэ дүн ирэхэд үгүй
        key: ValueKey((t.id, r)),
        child: ListView.builder(
          key: PageStorageKey('round-${t.id}-$r'),
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 32),
          physics: const AlwaysScrollableScrollPhysics(),
          itemCount: head.length + done.length + tail.length,
          itemBuilder: (_, i) {
            if (i < head.length) return head[i];
            i -= head.length;
            if (i >= done.length) return tail[i - done.length];
            final m = done[i];
            return Enter.rise(i, child: _gap(10, m.blue == null ? ByeCard(m.red) : ResultCard(m)));
          },
        ),
      ),
    );
  }

  Widget _gap(double top, Widget child) => Padding(
    padding: EdgeInsets.only(top: top),
    child: child,
  );
}
