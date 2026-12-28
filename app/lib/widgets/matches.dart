import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../state.dart';
import '../theme.dart';
import 'icons.dart';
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
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 18, 16, 16),
      decoration: BoxDecoration(color: C.blue, borderRadius: BorderRadius.circular(22)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 10,
                height: 10,
                decoration: const BoxDecoration(shape: BoxShape.circle, color: C.gold),
              ),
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
            _champion(winner)
          else if (t.live.isNotEmpty) ...[
            _pair(_pick(t.live), 'барилдаж\nбайна'),
            if (t.live.length > 1) _note('Өөр ${t.live.length - 1} барилдаан болж байна'),
          ] else if (t.next.isNotEmpty) ...[
            Text(
              'Дараагийн барилдаан',
              textAlign: TextAlign.center,
              style: ts(17, weight: w700, color: C.gold),
            ),
            const SizedBox(height: 10),
            _pair(_pick(t.next), 'эсрэг'),
          ] else
            _waiting(),
          const SizedBox(height: 14),
          BigButton('Тэмцээний явцыг харах', onTap: () => AppScope.read(context).goTab(AppState.matchesTab)),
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

  Widget _pair(MatchInfo m, String middle) => Row(
    children: [
      Expanded(child: _side(m.red)),
      Text(
        middle,
        textAlign: TextAlign.center,
        style: ts(15, weight: w600, color: Colors.white, height: 1.25),
      ),
      Expanded(child: m.blue == null ? const SizedBox.shrink() : _side(m.blue!)),
    ],
  );

  Widget _side(WrestlerCard w) => Column(
    children: [
      Avatar(w, size: 76, ring: Colors.white),
      const SizedBox(height: 8),
      OneLine(
        w.name,
        style: ts(18, weight: w700, color: Colors.white, height: 1.25),
      ),
      OneLine(w.aimag, style: ts(15, color: C.onBlue)),
    ],
  );

  Widget _waiting() => Container(
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 22),
    decoration: BoxDecoration(color: C.darkBlue, borderRadius: BorderRadius.circular(16)),
    child: Column(
      children: [
        if (t.shownRound != null) ...[
          Text(
            '${t.shownRound}-р даваа дууслаа.',
            textAlign: TextAlign.center,
            style: ts(21, weight: w700, color: Colors.white, height: 1.25),
          ),
          const SizedBox(height: 4),
        ],
        Text(
          t.shownRound != null ? 'Дараагийн оноолт удахгүй гарна' : 'Оноолт удахгүй гарна',
          textAlign: TextAlign.center,
          style: ts(16, color: C.onBlue),
        ),
      ],
    ),
  );

  Widget _champion(WrestlerCard w) => Column(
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
