import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../labels.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import 'blue_card.dart';
import 'icons.dart';
import 'motion.dart';
import 'ui.dart';

/// Нүүрний хөх карт. Нэг загвар, 4 төлөв: барилдаж байна, дараагийн барилдаан, оноолт хүлээж байна, түрүү бөх.
class LiveCard extends StatelessWidget {
  final LiveTournament t;

  /// Олон дэвжээнд зэрэг барилдаж байвал дагадаг бөхийнх нь эхэнд
  final Set<int> followed;
  const LiveCard(this.t, {super.key, this.followed = const {}});

  MatchInfo _pick(List<MatchInfo> list) => list.firstWhere((m) => m.has(followed), orElse: () => list.first);

  @override
  Widget build(BuildContext context) {
    final winner = t.finalWinner;
    return BlueCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              LiveDot(color: C.gold, on: winner == null),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  winner == null ? 'Одоо болж байна' : 'Тэмцээн дууслаа',
                  style: ts(16, weight: w600, color: Colors.white),
                ),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            t.name,
            style: ts(25, weight: w800, color: Colors.white, height: 1.2, em: -0.02),
          ),
          const SizedBox(height: 2),
          if (winner == null && t.remaining > 0) Text('${t.remaining} бөх үлдсэн', style: ts(15, color: C.onBlue)),
          const SizedBox(height: 14),
          if (winner != null)
            ChampionView(winner)
          else if (t.live.isNotEmpty) ...[
            PairView(_pick(t.live), live: true, middle: const PairWord('барилдаж\nбайна')),
            if (t.live.length > 1) _note('Өөр ${t.live.length - 1} барилдаан болж байна'),
          ] else if (t.next.isNotEmpty) ...[
            Text(
              'Дараагийн барилдаан',
              textAlign: TextAlign.center,
              style: ts(17, weight: w700, color: C.gold),
            ),
            const SizedBox(height: 10),
            PairView(_pick(t.next), middle: const PairWord('эсрэг')),
          ] else
            WaitingBox(t.shownRound),
          const SizedBox(height: 14),
          BigButton('Тэмцээний явцыг харах', onTap: () => AppScope.read(context).goMatches(results: false)),
        ],
      ),
    );
  }

  Widget _note(String text) => Padding(
    padding: const EdgeInsets.only(top: 10),
    child: Text(
      text,
      textAlign: TextAlign.center,
      style: ts(15, color: C.onBlue),
    ),
  );
}

/// Хоёр бөх зэрэгцэж, дунд нь [middle] (хөх дэвсгэр дээр). Хоёр талаас орж ирнэ, [live] бол зөөлөн найгана.
class PairView extends StatelessWidget {
  final MatchInfo m;
  final Widget middle;
  final double size;
  final bool live;
  const PairView(this.m, {super.key, required this.middle, this.size = 76, this.live = false});

  @override
  Widget build(BuildContext context) => Stage(
    // Өөр барилдаан болоход л дахин орж ирнэ
    key: ValueKey(m.id),
    child: Row(
      children: [
        Expanded(child: _side(m.red, 1)),
        middle,
        Expanded(child: m.blue == null ? const SizedBox.shrink() : _side(m.blue!, -1)),
      ],
    ),
  );

  Widget _side(WrestlerCard w, int side) => Enter(
    from: Offset(-60.0 * side, 0),
    ms: 500,
    curve: const Cubic(0.2, 1.2, 0.4, 1),
    child: Column(
      children: [
        Sway(
          on: live,
          side: side,
          child: Avatar(w, size: size, ring: Colors.white),
        ),
        const SizedBox(height: 8),
        OneLine(
          w.name,
          style: ts(18, weight: w700, color: Colors.white, height: 1.25),
        ),
        OneLine(w.aimag, style: ts(15, color: C.onBlue)),
      ],
    ),
  );
}

class PairWord extends StatelessWidget {
  final String text;
  const PairWord(this.text, {super.key});

  @override
  Widget build(BuildContext context) => Text(
    text,
    textAlign: TextAlign.center,
    style: ts(15, weight: w600, color: Colors.white, height: 1.25),
  );
}

/// Даваа дууссан, дараагийн оноолтыг ажилтан батлаагүй. round null: 1-р давааны оноолт ч гараагүй.
class WaitingBox extends StatelessWidget {
  final int? round;
  const WaitingBox(this.round, {super.key});

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 22),
    decoration: BoxDecoration(color: C.darkBlue, borderRadius: BorderRadius.circular(16)),
    child: Column(
      children: [
        if (round != null) ...[
          Text(
            '$round-р даваа дууслаа.',
            textAlign: TextAlign.center,
            style: ts(21, weight: w700, color: Colors.white, height: 1.25),
          ),
          const SizedBox(height: 4),
        ],
        Text(
          round != null ? 'Дараагийн оноолт удахгүй гарна' : 'Оноолт удахгүй гарна',
          textAlign: TextAlign.center,
          style: ts(16, color: C.onBlue),
        ),
      ],
    ),
  );
}

/// Түрүү бөх (хөх дэвсгэр дээр)
class ChampionView extends StatelessWidget {
  final WrestlerCard w;
  const ChampionView(this.w, {super.key});

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Avatar(w, size: 104, ring: C.gold),
      const SizedBox(height: 8),
      OneLine(
        w.name,
        style: ts(23, weight: w800, color: Colors.white, height: 1.2, em: -0.02),
      ),
      const SizedBox(height: 2),
      Text(
        'Түрүү бөх',
        style: ts(17, weight: w700, color: C.gold),
      ),
    ],
  );
}

/// Ажиллаж буй барилдааны цаг. Серверийн цагаас тоолно, секунд тутам.
class MatchClock extends StatefulWidget {
  final DateTime? startedAt;
  final bool onBlue;
  const MatchClock(this.startedAt, {super.key, this.onBlue = true});

  @override
  State<MatchClock> createState() => _MatchClockState();
}

class _MatchClockState extends State<MatchClock> {
  Timer? _timer;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Харагдахгүй таб дээр цохилохгүй
    _timer?.cancel();
    if (TickerMode.valuesOf(context).enabled) _timer = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.startedAt == null) return const PairWord('барилдаж\nбайна');
    final d = AppScope.read(context).clock.since(widget.startedAt);
    final big = widget.onBlue;
    return ConstrainedBox(
      constraints: const BoxConstraints(minWidth: 62, maxWidth: 104),
      child: Column(
        children: [
          OneLine(
            clockText(d),
            style: ts(
              big ? 28 : 20,
              weight: w800,
              color: big ? Colors.white : C.ink,
              height: 1.1,
            ).copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
          ),
          OneLine(d.inHours > 0 ? 'цаг' : 'минут', style: ts(14, color: big ? C.onBlue : C.mute)),
        ],
      ),
    );
  }
}

/// Дууссан барилдаан: ялсан нь үргэлж зүүн талд
class ResultCard extends StatelessWidget {
  final MatchInfo m;
  const ResultCard(this.m, {super.key});

  @override
  Widget build(BuildContext context) => Semantics(
    label: '${m.winner.name} ялсан, ${m.loser?.name ?? ''} ялагдсан',
    excludeSemantics: true,
    child: Container(
      padding: const EdgeInsets.fromLTRB(8, 14, 8, 12),
      decoration: BoxDecoration(color: C.card, borderRadius: BorderRadius.circular(18)),
      child: Row(
        children: [
          Expanded(child: _side(m.winner, true)),
          ConstrainedBox(
            constraints: const BoxConstraints(minWidth: 62),
            child: Text(
              '‹ ялсан',
              textAlign: TextAlign.center,
              style: ts(15, weight: w700, color: C.blue),
            ),
          ),
          Expanded(child: _side(m.loser, false)),
        ],
      ),
    ),
  );

  Widget _side(WrestlerCard? w, bool won) => Column(
    children: [
      Stack(
        clipBehavior: Clip.none,
        children: [
          Avatar(w, size: 68, ring: won ? C.blue : null, faded: !won),
          if (won)
            Positioned(
              right: -4,
              bottom: -2,
              child: Pop(
                delay: 450,
                ms: 400,
                child: Container(
                  width: 26,
                  height: 26,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: C.blue,
                    border: Border.all(color: Colors.white, width: 2),
                  ),
                  child: const AppIcon(Ic.check, size: 15, color: Colors.white),
                ),
              ),
            ),
        ],
      ),
      const SizedBox(height: 7),
      OneLine(
        w?.name ?? '',
        style: ts(16, weight: won ? w700 : FontWeight.w400, color: won ? C.ink : C.mute, height: 1.25),
      ),
    ],
  );
}

/// Барилдаагүй хос: дараагийнх (алтлаг), эсвэл зэрэг болж буй (цэнхэр, цагтай)
class PairCard extends StatelessWidget {
  final MatchInfo m;
  final Widget? middle;
  final Color color;
  const PairCard(this.m, {super.key, this.middle, this.color = C.paleGold});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(8, 14, 8, 12),
    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(18)),
    child: Row(
      children: [
        Expanded(child: _side(m.red)),
        middle ??
            ConstrainedBox(
              constraints: const BoxConstraints(minWidth: 62),
              child: Text(
                'эсрэг',
                textAlign: TextAlign.center,
                style: ts(15, color: C.mute),
              ),
            ),
        Expanded(child: _side(m.blue)),
      ],
    ),
  );

  Widget _side(WrestlerCard? w) => Column(
    children: [
      Avatar(w, size: 68),
      const SizedBox(height: 7),
      OneLine(w?.name ?? '', style: ts(16, weight: w700, height: 1.25)),
    ],
  );
}

/// 1-р давааг өрсөлдөгчгүй, чөлөөтэй давсан бөх
class ByeCard extends StatelessWidget {
  final WrestlerCard w;
  const ByeCard(this.w, {super.key});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
    decoration: BoxDecoration(color: C.card, borderRadius: BorderRadius.circular(18)),
    child: Row(
      children: [
        Avatar(w, size: 52, ring: C.blue),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(w.name, style: ts(16, weight: w700, height: 1.25)),
              Text('Чөлөөтэй давсан', style: ts(15, color: C.mute)),
            ],
          ),
        ),
      ],
    ),
  );
}
