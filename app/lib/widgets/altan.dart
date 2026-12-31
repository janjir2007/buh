import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../altan_models.dart';
import '../labels.dart';
import '../state.dart';
import '../theme.dart';
import 'blue_card.dart';
import 'icons.dart';
import 'motion.dart';
import 'ui.dart';

// Алтан цомын 3 дэлгэцийн нийтлэг хэсгүүд

/// Багийн өнгө серверээс ирнэ: цайвар ч байж болох тул дээрх, доорх бичвэр нь үргэлж уншигдана.
class TeamColor {
  final Color color;
  TeamColor(String hex) : color = _parse(hex);

  static Color _parse(String hex) {
    final v = RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(hex) ? int.parse(hex.substring(1), radix: 16) : null;
    return v == null ? C.blue : Color(0xFF000000 | v);
  }

  static double contrast(Color a, Color b) {
    final x = a.computeLuminance(), y = b.computeLuminance();
    return (max(x, y) + 0.05) / (min(x, y) + 0.05);
  }

  /// Энэ өнгөн дээрх бичвэр
  late final Color on = contrast(color, Colors.white) >= 4.5 || contrast(color, Colors.white) >= contrast(color, C.ink) ? Colors.white : C.ink;

  /// Цагаан дэвсгэр дээрх бичвэр, багана: хэт цайвар бол хар хөх
  late final Color solid = contrast(color, Colors.white) >= 4.5 ? color : C.ink;

  bool get light => on == C.ink;
}

String stageText(String stage, int? round) => switch (stage) {
  'semifinal' => 'Хагас шигшээ',
  'third' => '3-р байрын төлөө',
  'final' => 'Финал',
  _ => round == null ? '' : '$round-р тойрог',
};

/// Улаанбаатарын цагаар: "14:00"
String ubClock(DateTime utc) => utc.toUtc().add(const Duration(hours: 8)).toIso8601String().substring(11, 16);

/// "1-р сарын 16, 14:00 цагт"
String startText(DateTime? at) => at == null ? '' : '${shortDate(ubDay(at))}, ${ubClock(at)} цагт';

String joined(List<String> parts) => parts.where((s) => s.isNotEmpty).join(', ');

/// "Б.Бямба" → "Бямба"
String givenName(String name) {
  final dot = name.indexOf('.');
  return dot < 0 || dot == name.length - 1 ? name : name.substring(dot + 1).trim();
}

/// Тооны орон бүр ижил өргөнтэй: оноо солигдоход хажуугийнх нь хөдлөхгүй
TextStyle tabular(TextStyle s) => s.copyWith(fontFeatures: const [FontFeature.tabularFigures()]);

/// Дизайны `tick`: шинэ тоо дээрээс томорч бууж ирнэ, алтлаг. [t] 0 → 1 (`Once`), амарч байхад 1.
Widget tick(String text, double t, TextStyle style, {String? semanticsLabel}) {
  final k = const Cubic(0.2, 1.5, 0.4, 1).transform(t);
  return Transform.translate(
    offset: Offset(0, -22 * (1 - k)),
    child: Transform.scale(
      scale: 1.5 - 0.5 * k,
      child: Text(
        text,
        semanticsLabel: semanticsLabel,
        style: style.copyWith(color: Color.lerp(C.gold, style.color, ((t - 0.6) / 0.4).clamp(0, 1))),
      ),
    ),
  );
}

/// Логотой бол лого, үгүй бол 2 үсэг. [plain]: цагаан дээр өнгөт үсэг (өнгөт дэвсгэр дээр).
class TeamTile extends StatelessWidget {
  final Team team;
  final double size, radius, letters;
  final bool plain;
  const TeamTile(this.team, {super.key, this.size = 44, this.radius = 12, this.letters = 16, this.plain = false});

  @override
  Widget build(BuildContext context) {
    final color = TeamColor(team.color);
    final url = AppScope.read(context).api.photoUrl(team.logo);
    final text = Container(
      color: plain ? Colors.white : color.color,
      alignment: Alignment.center,
      child: Text(
        team.letters,
        // Зураг шиг: системийн том үсэгт дөрвөлжнөөсөө гарахгүй
        textScaler: TextScaler.noScaling,
        style: ts(letters, weight: w800, height: 1, color: plain ? color.solid : color.on),
      ),
    );
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(radius)),
        foregroundDecoration: BoxDecoration(
          borderRadius: BorderRadius.circular(radius),
          // Цайвар дөрвөлжин цагаан дээр уусахгүй
          border: !plain && (color.light || url != null) ? Border.all(color: C.line) : null,
        ),
        child: url == null
            ? text
            : ColoredBox(
                color: Colors.white,
                child: Image.network(
                  url,
                  fit: BoxFit.contain,
                  gaplessPlayback: true,
                  excludeFromSemantics: true,
                  errorBuilder: (_, _, _) => text,
                  frameBuilder: (_, child, frame, sync) => frame == null && !sync ? text : child,
                ),
              ),
      ),
    );
  }
}

/// Урт нэр мөр алгасна, үг дундуураа хэзээ ч тасрахгүй: хамгийн урт үг нь багтахгүй бол жижигрүүлнэ
class WordWrap extends StatelessWidget {
  final String text;
  final TextStyle style;
  final TextAlign align;
  const WordWrap(this.text, {super.key, required this.style, this.align = TextAlign.start});

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final scaler = MediaQuery.textScalerOf(context);
      final painter = TextPainter(textDirection: TextDirection.ltr, textScaler: scaler);
      var longest = 1.0;
      for (final word in text.split(RegExp(r'\s+'))) {
        painter
          ..text = TextSpan(text: word, style: DefaultTextStyle.of(context).style.merge(style))
          ..layout();
        longest = max(longest, painter.width);
      }
      painter.dispose();
      final fit = box.maxWidth.isFinite ? min(1.0, (box.maxWidth - 1) / longest) : 1.0;
      return Text(text, textAlign: align, textWidthBasis: TextWidthBasis.longestLine, style: style.copyWith(fontSize: style.fontSize! * fit));
    },
  );
}

/// Хоёр баг, дунд нь оноо (эсвэл цаг). Хөх дэвсгэр дээр.
class ScoreBoard extends StatelessWidget {
  final Meeting m;

  /// Онооны оронд: эхлэх цаг, "–"
  final String? instead;
  final void Function(Team)? onTeam;
  const ScoreBoard(this.m, {super.key, this.instead, this.onTeam});

  static const _spring = Cubic(0.2, 1.2, 0.4, 1);

  Widget _team(Team t, double from, double width) {
    final body = Column(
      children: [
        TeamTile(t, size: 64, radius: 18, letters: 25, plain: true),
        const SizedBox(height: 10),
        WordWrap(
          t.shortName,
          align: TextAlign.center,
          style: ts(16, weight: w700, height: 1.25, color: Colors.white),
        ),
      ],
    );
    return SizedBox(
      width: width,
      child: Enter(
        from: Offset(from, 0),
        ms: 500,
        curve: _spring,
        child: onTeam == null ? body : Tap(onTap: () => onTeam!(t), radius: 18, child: body),
      ),
    );
  }

  Widget _digits(int n) => Once(
    count: n,
    duration: const Duration(milliseconds: 600),
    builder: (t) => tick('$n', t, tabular(ts(50, weight: w800, height: 1, em: -0.03, color: Colors.white))),
  );

  // Дизайн: баг бүр 104, үлдсэн нь оноонд. Нарийн дэлгэцэд онооны зайг үлдээж багасна.
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) => _row(min(104, box.maxWidth * 104 / 318)));

  Widget _row(double side) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      _team(m.home, -46, side),
      Expanded(
        child: Semantics(
          // Хажуугийн бичвэртэй нийлэхгүй, тусдаа уншигдана
          container: true,
          label: instead ?? '${m.home.name} ${m.homeScore}, ${m.away.name} ${m.awayScore}',
          excludeSemantics: true,
          child: Pop(
            from: 0.5,
            delay: 250,
            ms: 400,
            child: SizedBox(
              height: 64,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: instead != null
                      ? Text(
                          instead!,
                          style: ts(34, weight: w800, height: 1, em: -0.02, color: Colors.white),
                        )
                      : Row(
                          children: [
                            _digits(m.homeScore),
                            Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 8),
                              child: Text(
                                ':',
                                style: ts(34, weight: w700, height: 1, color: const Color(0xFFB9C5F5)),
                              ),
                            ),
                            _digits(m.awayScore),
                          ],
                        ),
                ),
              ),
            ),
          ),
        ),
      ),
      _team(m.away, 46, side),
    ],
  );
}

/// Одоо явагдаж буй уулзалт (нүүр, багийн хуудас). [main]: дэлгэцийн ганц улаан товч.
class LiveMeetingCard extends StatelessWidget {
  final Meeting m;
  final bool main;
  final VoidCallback onOpen;
  const LiveMeetingCard(this.m, {super.key, required this.onOpen, this.main = true});

  @override
  Widget build(BuildContext context) => BlueCard(
    child: Column(
      children: [
        Row(
          children: [
            const LiveDot(color: C.gold),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                joined(['Одоо болж байна', if (m.stage != 'league') stageText(m.stage, m.round)]),
                style: ts(16, weight: w600, color: Colors.white),
              ),
            ),
          ],
        ),
        const SizedBox(height: 18),
        ScoreBoard(m),
        const SizedBox(height: 20),
        BigButton('Барилдааныг үзэх', onTap: onOpen, color: main ? C.red : Colors.white, textColor: main ? Colors.white : C.blue),
      ],
    ),
  );
}

/// Жагсаалтын уулзалт: хоёр баг доош нэг нэг мөрөөр. Урт нэр ч багтана.
class MeetingRow extends StatelessWidget {
  final Meeting m;
  final String top;
  final bool score;
  final VoidCallback onTap;
  const MeetingRow(this.m, {super.key, required this.top, required this.onTap, this.score = false});

  Widget _team(Team t, int points) {
    final won = score && m.winnerTeamId == t.id;
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Row(
        children: [
          TeamTile(t, size: 36, radius: 10, letters: 14),
          const SizedBox(width: 12),
          Expanded(
            child: WordWrap(
              t.name,
              style: ts(17, weight: won || !score ? w700 : w500, height: 1.25, color: won || !score ? C.ink : C.mute),
            ),
          ),
          if (score) ...[
            const SizedBox(width: 10),
            Text(
              '$points',
              style: tabular(ts(20, weight: won ? w800 : w500, height: 1.2, color: won ? C.ink : C.mute)),
            ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Tap(
    onTap: onTap,
    color: C.card,
    radius: 18,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: Text(top, style: ts(15, height: 1.3, color: C.mute)),
              ),
              const AppIcon(Ic.chevron, size: 20, color: C.mute),
            ],
          ),
          _team(m.home, m.homeScore),
          _team(m.away, m.awayScore),
        ],
      ),
    ),
  );
}

/// Гарчигтай хэсэг
class AltanSection extends StatelessWidget {
  final String title;
  final double top, gap;
  final List<Widget> children;
  const AltanSection(this.title, {super.key, this.top = 28, this.gap = 12, required this.children});

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(top: top),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(header: true, child: Text(title, style: h2Style)),
        SizedBox(height: gap),
        ...children,
      ],
    ),
  );
}
