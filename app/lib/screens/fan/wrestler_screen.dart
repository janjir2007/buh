import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../labels.dart';
import '../../models.dart';
import '../../poller.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/follow_button.dart';
import '../../widgets/icons.dart';
import '../../widgets/motion.dart';
import '../../widgets/nav_bar.dart';
import '../../widgets/ui.dart';

/// Бөхийн хуудас: Амжилт (Wrestler), Намтар (WrestlerBio)
class WrestlerScreen extends StatefulWidget {
  /// Жагсаалтаас мэдэгдэж байгаа нь: нэр, зураг нь ачаалахыг хүлээлгүй гарна
  final WrestlerCard card;
  const WrestlerScreen(this.card, {super.key});

  static Future<void> open(BuildContext context, WrestlerCard card) =>
      Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => WrestlerScreen(card)));

  @override
  State<WrestlerScreen> createState() => _WrestlerScreenState();
}

class _WrestlerScreenState extends State<WrestlerScreen> {
  late final _page = Poller<WrestlerPage>(
    () async => WrestlerPage(asJson(await AppScope.read(context).api.get('/wrestlers/${widget.card.id}'))),
    // Өнөөдөр барилдаж байгаа бөхийнх л байнга өөрчлөгдөнө
    every: (d) => d == null || d.inLive ? const Duration(seconds: 15) : const Duration(minutes: 5),
  );
  int _tab = 0;

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _page.visible = ModalRoute.isCurrentOf(context) ?? true;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: lightIcons,
      child: Scaffold(
        // Ямар табаас нээсэн, тэр нь идэвхтэй хэвээр (бөхийн хэсэгт бөхийн цэс)
        bottomNavigationBar: const AppNav(),
        body: Stage(
          child: ListenableBuilder(
            listenable: _page,
            builder: (context, _) {
              final data = _page.data;
              final head = _Head(data?.card ?? widget.card);
              if (data == null) {
                return Column(
                  children: [
                    head,
                    Expanded(
                      child: _page.error == null ? const LoadingView() : ErrorView(error: _page.error!, onRetry: _page.refresh),
                    ),
                  ],
                );
              }
              return RefreshIndicator(
                onRefresh: _page.refresh,
                child: ListView(
                  padding: EdgeInsets.zero,
                  physics: const AlwaysScrollableScrollPhysics(),
                  children: [
                    head,
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                      child: Column(
                        children: [
                          StaleLine(_page.error),
                          Segmented(labels: const ['Амжилт', 'Намтар'], index: _tab, onTap: (i) => setState(() => _tab = i)),
                        ],
                      ),
                    ),
                    Stage(key: ValueKey(_tab), child: _tab == 0 ? _Record(data) : _Bio(data)),
                    const Padding(padding: EdgeInsets.fromLTRB(20, 0, 20, 32), child: DemoNote(top: 0)),
                  ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

class _Head extends StatelessWidget {
  final WrestlerCard w;
  const _Head(this.w);

  @override
  Widget build(BuildContext context) => Container(
    color: C.red,
    padding: EdgeInsets.fromLTRB(8, 8 + MediaQuery.paddingOf(context).top, 20, 20),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Tap(
          onTap: () => Navigator.maybePop(context),
          radius: 24,
          label: 'Буцах',
          child: ExcludeSemantics(
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const SizedBox(
                  width: 48,
                  height: 48,
                  child: Center(child: AppIcon(Ic.back, color: Colors.white)),
                ),
                Text(
                  'Бөхчүүд',
                  style: ts(17, weight: w600, color: Colors.white),
                ),
                const SizedBox(width: 12),
              ],
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 4, 0, 0),
          child: Row(
            children: [
              Pop(
                child: Avatar(w, size: 116, ring: Colors.white, ringWidth: 4),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Semantics(
                      header: true,
                      child: OneLine(
                        w.name,
                        align: Alignment.centerLeft,
                        style: ts(26, weight: w800, color: Colors.white, height: 1.15, em: -0.02),
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      [w.title, w.aimag].where((s) => s.isNotEmpty).join(', '),
                      style: ts(17, weight: w600, color: Colors.white),
                    ),
                    const SizedBox(height: 8),
                    FollowButton(w, onRed: true),
                  ],
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _Section extends StatelessWidget {
  final String title;
  final double top, gap;
  final List<Widget> children;
  const _Section(this.title, {required this.children, this.top = 22, this.gap = 8});

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(20, top, 20, 0),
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

class _Empty extends StatelessWidget {
  final String text;
  const _Empty(this.text);

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(20, 20, 20, 18),
    child: NoteBox(text, color: C.paleBlue),
  );
}

class _Record extends StatelessWidget {
  final WrestlerPage w;
  const _Record(this.w);

  @override
  Widget build(BuildContext context) {
    final now = AppScope.read(context).clock.now;
    final thisYear = now == null || ubDay(now).startsWith('${w.seasonYear}');
    if (w.bouts == 0 && w.naadam.isEmpty && w.beatenToday.isEmpty) return const _Empty('Амжилтын мэдээлэл хараахан алга');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: rising([
        if (w.bouts > 0)
          _Section(
            thisYear ? 'Энэ жил' : '${w.seasonYear} он',
            top: 20,
            children: [
              Row(
                children: [
                  _number(0, w.bouts, 'барилдсан', C.ink),
                  const SizedBox(width: 12),
                  _number(1, w.wins, 'ялсан', C.blue),
                  const SizedBox(width: 12),
                  _number(2, w.losses, 'ялагдсан', C.error),
                ],
              ),
            ],
          ),
        if (w.naadam.isNotEmpty) _Section('Улсын наадамд', children: [for (final (i, n) in w.naadam.indexed) _NaadamRow(n, row: i)]),
        if (w.beatenToday.isNotEmpty)
          _Section(
            '${sinceText(w.onlyToday)} хэнийг ялсан бэ?',
            top: 18,
            gap: 0,
            children: [
              for (var i = 0; i < w.beatenToday.length; i += 2)
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: IntrinsicHeight(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Expanded(child: _beaten(context, w.beatenToday[i])),
                        const SizedBox(width: 10),
                        Expanded(child: i + 1 < w.beatenToday.length ? _beaten(context, w.beatenToday[i + 1]) : const SizedBox()),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        const SizedBox(height: 20),
      ]),
    );
  }

  Widget _number(int i, int n, String label, Color color) => Expanded(
    child: Pop.nth(
      i,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          OneLine(
            '$n',
            align: Alignment.centerLeft,
            style: ts(30, weight: w800, color: color, height: 1.1),
          ),
          OneLine(
            label,
            align: Alignment.centerLeft,
            style: ts(15, color: C.mute),
          ),
        ],
      ),
    ),
  );

  Widget _beaten(BuildContext context, ({int round, WrestlerCard opponent}) b) => Tap(
    onTap: () => WrestlerScreen.open(context, b.opponent),
    color: C.card,
    radius: 18,
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 12),
      child: Column(
        children: [
          Avatar(b.opponent, size: 68),
          const SizedBox(height: 6),
          OneLine(b.opponent.name, style: ts(16, weight: w600)),
          Text('${b.round}-р даваа', style: ts(15, color: C.mute)),
        ],
      ),
    ),
  );
}

class _NaadamRow extends StatelessWidget {
  final Naadam n;
  final int row;
  const _NaadamRow(this.n, {required this.row});

  /// "Улсын гарьд" → "Гарьд болсон"
  static String _became(String title) {
    final short = title.replaceFirst('Улсын ', '');
    return short.isEmpty ? '' : '${short[0].toUpperCase()}${short.substring(1)} болсон';
  }

  @override
  Widget build(BuildContext context) {
    final total = max(9, n.rounds); // улсын наадам 9 даваа
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: C.soft)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ConstrainedBox(
            constraints: const BoxConstraints(minWidth: 46),
            child: Text('${n.year}', style: ts(18, weight: w700, height: 1.4)),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: Text('${n.rounds} давсан', style: ts(16))),
                    if (n.title != null)
                      Expanded(
                        flex: 2,
                        child: Text(
                          _became(n.title!),
                          textAlign: TextAlign.right,
                          style: ts(16, weight: w700, color: C.error),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 6),
                Semantics(
                  label: '$total давааны ${n.rounds}-г давсан',
                  child: Row(
                    children: [
                      for (var i = 0; i < total; i++) ...[
                        if (i > 0) const SizedBox(width: 3),
                        Expanded(
                          child: Grow(
                            delay: 90 * min<int>(row, 8) + 45 * min<int>(i, 12),
                            child: Container(
                              height: 14,
                              decoration: BoxDecoration(color: i < n.rounds ? C.blue : C.track, borderRadius: BorderRadius.circular(4)),
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Bio extends StatelessWidget {
  final WrestlerPage w;
  const _Bio(this.w);

  @override
  Widget build(BuildContext context) {
    final now = AppScope.read(context).clock.now;
    final tiles = [
      if (w.age != null) (w.age!, 'нас', '${w.birthYear} он'),
      if (w.height != null) (w.height!, 'см', 'Өндөр'),
      if (w.weight != null) (w.weight!, 'кг', 'Жин'),
    ];
    final rows = [
      ('Төрсөн нутаг', [w.card.aimag, w.sum].where((s) => s.isNotEmpty).join(', ')),
      ('Спорт хороо', w.committee),
      ('Дэвжээ', w.club),
      ('Сүүлд барилдсан', now != null && w.lastDate == ubDay(now) ? 'Өнөөдөр' : fullDate(w.lastDate)),
    ].where((r) => r.$2.isNotEmpty).toList();
    if (tiles.isEmpty && w.titles.isEmpty && rows.isEmpty) return const _Empty('Намтрын мэдээлэл хараахан алга');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: rising([
        if (tiles.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 18, 20, 0),
            child: Row(
              children: [
                for (final (i, (n, unit, label)) in tiles.indexed) ...[
                  if (i > 0) const SizedBox(width: 10),
                  Expanded(
                    child: Pop.nth(
                      i,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 12),
                        decoration: BoxDecoration(color: C.paleBlue, borderRadius: BorderRadius.circular(16)),
                        child: Column(
                          children: [
                            FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Text.rich(
                                TextSpan(
                                  children: [
                                    TextSpan(
                                      text: '$n',
                                      style: ts(25, weight: w800, height: 1.1),
                                    ),
                                    TextSpan(
                                      text: ' $unit',
                                      style: ts(15, weight: w600),
                                    ),
                                  ],
                                ),
                                style: ts(17),
                              ),
                            ),
                            OneLine(label, style: ts(15, color: C.mute)),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        if (w.titles.isNotEmpty)
          _Section(
            'Хүртсэн цолнууд',
            gap: 6,
            children: [for (final (i, t) in w.titles.indexed) _TitleRow(t.year, t.title, first: i == 0, last: i == w.titles.length - 1)],
          ),
        if (rows.isNotEmpty)
          _Section(
            'Бусад мэдээлэл',
            top: 18,
            children: [
              for (final (label, value) in rows)
                Container(
                  padding: const EdgeInsets.symmetric(vertical: 13),
                  decoration: const BoxDecoration(
                    border: Border(top: BorderSide(color: C.soft)),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(label, style: ts(17, color: C.mute)),
                      const SizedBox(width: 16),
                      Expanded(
                        child: Text(
                          value,
                          textAlign: TextAlign.right,
                          style: ts(17, weight: w600),
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        const SizedBox(height: 20),
      ]),
    );
  }
}

/// Цолны он дараалал: хамгийн сүүлийнх нь улаан
class _TitleRow extends StatelessWidget {
  final int year;
  final String title;
  final bool first, last;
  const _TitleRow(this.year, this.title, {required this.first, required this.last});

  @override
  Widget build(BuildContext context) => IntrinsicHeight(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ConstrainedBox(
          constraints: const BoxConstraints(minWidth: 46, minHeight: 50),
          child: Align(
            alignment: Alignment.centerLeft,
            widthFactor: 1,
            child: Text('$year', style: ts(17, color: C.mute)),
          ),
        ),
        const SizedBox(width: 14),
        SizedBox(
          width: 18,
          child: CustomPaint(
            painter: _Dot(first ? C.red : C.blue, up: !first, down: !last),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Align(
            alignment: Alignment.centerLeft,
            child: Text(
              title,
              style: first ? ts(20, weight: w800, color: C.error) : ts(17, weight: w600),
            ),
          ),
        ),
      ],
    ),
  );
}

class _Dot extends CustomPainter {
  final Color color;
  final bool up, down;
  const _Dot(this.color, {required this.up, required this.down});

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final line = Paint()..color = C.track;
    if (up) canvas.drawRect(Rect.fromLTRB(c.dx - 2, 0, c.dx + 2, c.dy), line);
    if (down) canvas.drawRect(Rect.fromLTRB(c.dx - 2, c.dy, c.dx + 2, size.height), line);
    canvas
      ..drawCircle(c, 9, Paint()..color = color)
      ..drawCircle(c, 5, Paint()..color = Colors.white);
  }

  @override
  bool shouldRepaint(_Dot old) => old.color != color || old.up != up || old.down != down;
}
