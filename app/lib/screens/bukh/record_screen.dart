import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../labels.dart';
import '../../models.dart';
import '../../poller.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/nav_bar.dart';
import '../../widgets/ui.dart';
import '../fan/ranking_screen.dart';
import 'page.dart';
import 'title_screen.dart';

/// Миний амжилт (WrRecord): чансаа, энэ жил, авсан оноо, цол
class RecordScreen extends StatefulWidget {
  const RecordScreen({super.key});

  static Future<void> open(BuildContext context) => Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => const RecordScreen()));

  @override
  State<RecordScreen> createState() => _RecordScreenState();
}

class _RecordScreenState extends State<RecordScreen> {
  late final AppState _state = AppScope.read(context);
  late final _page = Poller<BukhRecord>(() async => BukhRecord(asJson(await _state.bukhGet('record'))), every: (_) => const Duration(seconds: 30));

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
        body: BukhPage('Миний амжилт', _page, onBack: () => Navigator.pop(context), builder: _content),
        bottomNavigationBar: NavBar(
          tab: 2,
          tabs: bukhTabs,
          onTap: (i) {
            Navigator.of(context).popUntil((r) => r.isFirst);
            _state.goBukhTab(i);
          },
        ),
      ),
    );
  }

  List<Widget> _content(BukhRecord r) {
    String year(int y, String now, String old) => y == r.currentYear || y == 0 ? now : '$y $old';
    return [
      IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: Tap(
                onTap: () => unawaited(_ranking()),
                color: C.blue,
                radius: 18,
                child: _Tile(
                  year(r.rankYear, 'Чансаа', 'оны чансаа'),
                  r.rank == null ? '–' : '${r.rank}-р',
                  r.rank == null ? 'Оноо алга' : '${r.total} оноо',
                  color: Colors.white,
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: DecoratedBox(
                decoration: BoxDecoration(color: C.paleGold, borderRadius: BorderRadius.circular(18)),
                child: _Tile(year(r.seasonYear, 'Энэ жил', 'он'), '${r.wins}', 'ялалт, ${r.losses} ялагдал', color: C.ink),
              ),
            ),
          ],
        ),
      ),
      if (r.points.isNotEmpty) ...[
        const SizedBox(height: 22),
        Semantics(header: true, child: Text(r.rankYear == r.currentYear ? 'Авсан оноо' : '${r.rankYear} онд авсан оноо', style: h2Style)),
        const SizedBox(height: 12),
        _Bars(r.points),
      ],
      const SizedBox(height: 22),
      Semantics(header: true, child: Text('Миний цол', style: h2Style)),
      const SizedBox(height: 10),
      for (final q in r.requests)
        _TitleLine(
          q.year,
          q.title,
          note: q.pending
              ? null
              : q.reason.isEmpty
              ? 'Татгалзсан'
              : 'Татгалзсан: ${q.reason}',
          pending: q.pending,
        ),
      for (final (i, t) in r.titles.indexed) _TitleLine(t.year, t.title, top: i == 0),
      if (r.titles.isEmpty && r.requests.isEmpty) Text('Одоогоор бүртгэлтэй цол алга.', style: ts(17, color: C.mute)),
      const SizedBox(height: 18),
      BigButton(
        'Шинэ цол мэдүүлэх',
        color: C.paleBlue,
        textColor: C.blue,
        height: 56,
        onTap: () => unawaited(TitleScreen.open(context, r.currentYear)),
      ),
    ];
  }

  Future<void> _ranking() => Navigator.of(context).push<void>(
    MaterialPageRoute(
      builder: (context) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: lightIcons,
        child: Scaffold(body: RankingScreen(active: true, onBack: () => Navigator.pop(context))),
      ),
    ),
  );
}

class _Tile extends StatelessWidget {
  final String title, value, sub;
  final Color color;
  const _Tile(this.title, this.value, this.sub, {required this.color});

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: ts(16, color: color)),
        OneLine(
          value,
          align: Alignment.centerLeft,
          style: ts(38, weight: w800, height: 1.1, color: color),
        ),
        Text(sub, style: ts(16, color: color)),
      ],
    ),
  );
}

/// Тэмцээн бүрийн оноо, хамгийн их нь улаан. Багтахгүй бол хажуу тийш гүйнэ, сүүлийнх нь эхэлж харагдана.
class _Bars extends StatelessWidget {
  final List<PointItem> points;
  const _Bars(this.points);

  @override
  Widget build(BuildContext context) {
    final most = points.map((p) => p.points).reduce(max), scale = MediaQuery.textScalerOf(context).scale(10) / 10;
    return LayoutBuilder(
      builder: (context, box) {
        final width = max(62 * scale, (box.maxWidth - (points.length - 1) * 10) / max(points.length, 4));
        return Align(
          alignment: Alignment.centerLeft,
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            reverse: true,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                for (final (i, p) in points.indexed)
                  Padding(
                    padding: EdgeInsets.only(left: i == 0 ? 0 : 10),
                    child: SizedBox(
                      width: width,
                      child: MergeSemantics(
                        child: Column(
                          children: [
                            OneLine('+${p.points}', style: ts(17, weight: w700)),
                            const SizedBox(height: 4),
                            Container(
                              height: most <= 0 ? 0 : max(4, 92 * p.points / most),
                              decoration: BoxDecoration(
                                color: p.points == most ? C.red : C.blue,
                                borderRadius: const BorderRadius.vertical(top: Radius.circular(8)),
                              ),
                            ),
                            const SizedBox(height: 5),
                            Text(monthDay(p.date), style: ts(14, color: C.mute)),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _TitleLine extends StatelessWidget {
  final int year;
  final String title;
  final String? note;
  final bool pending, top;
  const _TitleLine(this.year, this.title, {this.note, this.pending = false, this.top = false});

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: 48),
    padding: const EdgeInsets.symmetric(vertical: 8),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: C.line)),
    ),
    child: Row(
      children: [
        ConstrainedBox(
          constraints: const BoxConstraints(minWidth: 46),
          child: Text('$year', style: ts(17, color: C.mute)),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 10,
            runSpacing: 4,
            children: [
              Text(
                title,
                style: ts(17, weight: top ? w800 : w600, color: top ? C.error : C.ink),
              ),
              if (pending) const Pill('Хянагдаж байна'),
              if (note != null) Text(note!, style: ts(15, color: C.error)),
            ],
          ),
        ),
      ],
    ),
  );
}
