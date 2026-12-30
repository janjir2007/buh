import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../labels.dart';
import '../../models.dart';
import '../../paged.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/motion.dart';
import '../../widgets/nav_bar.dart';
import '../../widgets/ui.dart';
import 'rules_sheet.dart';
import 'wrestler_screen.dart';

const _tabs = [('Бүгд', null), ('Улсын', 'uls'), ('Аймгийн', 'aimag')];

/// Нэг табын жагсаалт. Дараагийн хуудсыг эхний хуудасны жилээр асууна.
class _Ranking {
  final ApiClient api;
  final String? level;
  int? year, currentYear;
  DateTime? loadedAt;
  _Ranking(this.api, this.level);

  late final list = Paged<RankRow>(id: (r) => r.wrestler.id, (page) async {
    final r = asJson(
      await api.get('/ranking?page=$page&limit=50${level == null ? '' : '&level=$level'}${page > 1 && year != null ? '&year=$year' : ''}'),
    );
    if (page == 1) {
      year = (r['year'] as num?)?.toInt();
      currentYear = (r['currentYear'] as num?)?.toInt();
      loadedAt = DateTime.now();
    }
    return (asList(r['items'], RankRow.new), page < ((r['pages'] as num?) ?? 0));
  });

  /// Анх, алдааны дараа, эсвэл түвшин рүү хэсэг хугацааны дараа буцаж ирэхэд
  void open() {
    if (list.busy) return;
    final at = loadedAt;
    if (list.items == null) {
      unawaited(list.reload());
    } else if (at == null || DateTime.now().difference(at) > const Duration(minutes: 1)) {
      unawaited(list.reload(keep: true));
    }
  }
}

/// Чансаа (Ranking): эхний гурав тавцан дээр, бусад нь жагсаалтаар. Нүүрнээс, бөхийн амжилтаас нээгдэх дэд хуудас.
class RankingScreen extends StatefulWidget {
  /// Бөхийн хэсгээс нээсэн бол цэсэнд идэвхтэй харагдах таб
  final int? bukhTab;
  const RankingScreen({super.key, this.bukhTab});

  static Future<void> open(BuildContext context, {int? bukhTab}) =>
      Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => RankingScreen(bukhTab: bukhTab)));

  @override
  State<RankingScreen> createState() => _RankingScreenState();
}

class _RankingScreenState extends State<RankingScreen> {
  late final _lists = [for (final (_, level) in _tabs) _Ranking(AppScope.read(context).api, level)];
  int _tab = 0;

  /// Нээлттэй мөрийн бөх
  int? _open;

  _Ranking get _now => _lists[_tab];

  @override
  void initState() {
    super.initState();
    _now.open();
  }

  @override
  void dispose() {
    for (final r in _lists) {
      r.list.dispose();
    }
    super.dispose();
  }

  void _pick(int tab) {
    setState(() {
      _tab = tab;
      _open = null;
    });
    _now.open();
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: lightIcons,
    child: Scaffold(
      body: _body(),
      bottomNavigationBar: AppNav(bukhTab: widget.bukhTab),
    ),
  );

  Widget _body() => ColoredBox(
    color: C.blue,
    child: SafeArea(
      bottom: false,
      child: ColoredBox(
        color: Colors.white,
        child: ListenableBuilder(
          listenable: _now.list,
          builder: (context, _) {
            final now = _now, items = now.list.items;
            if (items == null || items.isEmpty) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _head(const []),
                  Expanded(
                    child: items != null
                        ? const SingleChildScrollView(
                            padding: EdgeInsets.all(20),
                            child: NoteBox('Чансаанд бөх хараахан алга', text: 'Тэмцээн дууссаны дараа оноо энд гарна.', color: C.paleBlue),
                          )
                        : now.list.error == null
                        ? const LoadingView()
                        : ErrorView(error: now.list.error!, onRetry: now.list.reload),
                  ),
                ],
              );
            }
            final top = items.take(3).toList();
            return Stage(
              key: ValueKey(_tab),
              child: PagedList(
                list: now.list,
                padding: const EdgeInsets.only(bottom: 32),
                side: 20,
                skip: top.length,
                head: [_head(top), const SizedBox(height: 6)],
                row: (r) => _Row(
                  r,
                  key: ValueKey((r.wrestler.id, now.year)),
                  year: now.year,
                  open: _open == r.wrestler.id,
                  onTap: () => setState(() => _open = _open == r.wrestler.id ? null : r.wrestler.id),
                ),
              ),
            );
          },
        ),
      ),
    ),
  );

  Widget _head(List<RankRow> top) {
    final year = _now.year;
    final title = ts(28, weight: w800, height: 1.15, em: -0.02, color: Colors.white);
    return Container(
      color: C.blue,
      padding: EdgeInsets.fromLTRB(0, 14, 0, top.isEmpty ? 18 : 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            // Сумны хүрэх талбай захдаа ойр: сум нь бусад хуудасныхтай нэг шугамд
            padding: const EdgeInsets.fromLTRB(6, 0, 20, 0),
            child: Row(
              children: [
                IconTap(Ic.back, 'Буцах', () => Navigator.pop(context), color: Colors.white),
                Expanded(
                  child: Semantics(
                    header: true,
                    // Энэ жил оноо хараахан байхгүй бол аль жилийнх болохыг хэлнэ
                    child: year != null && year != _now.currentYear
                        ? Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              OneLine('$year оны', align: Alignment.centerLeft, style: title),
                              OneLine('чансаа', align: Alignment.centerLeft, style: title),
                            ],
                          )
                        : OneLine('Чансаа', align: Alignment.centerLeft, style: title),
                  ),
                ),
                const SizedBox(width: 10),
                Tap(
                  frame: BoxDecoration(
                    border: Border.all(color: Colors.white, width: 1.5),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  onTap: () => unawaited(openRules(context)),
                  radius: 12,
                  child: Container(
                    constraints: const BoxConstraints(minHeight: 48),
                    padding: const EdgeInsets.symmetric(horizontal: 15),
                    child: Center(
                      widthFactor: 1,
                      child: Text(
                        'Онооны дүрэм',
                        style: ts(16, weight: w600, color: Colors.white),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              children: [
                for (final (i, (label, _)) in _tabs.indexed) ...[
                  if (i > 0) const SizedBox(width: 6),
                  Expanded(
                    child: Tap(
                      selected: i == _tab,
                      onTap: () => _pick(i),
                      radius: 12,
                      color: i == _tab ? Colors.white : C.darkBlue,
                      child: Container(
                        constraints: const BoxConstraints(minHeight: 48),
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                        child: Center(
                          child: OneLine(
                            label,
                            style: ts(16, weight: w600, color: i == _tab ? C.blue : Colors.white),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (top.isNotEmpty)
            // Тавцан доороос өргөгдөнө: 3, 2, 1-р байр
            ClipRect(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    for (final (n, i) in [1, 0, 2].where((i) => i < top.length).indexed) ...[
                      if (n > 0) const SizedBox(width: 8),
                      Expanded(child: _Podium(top[i], place: i)),
                    ],
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Тавцангийн нэг бөх. Өндөр нь дарааллаар, тоо нь жинхэнэ байр (тэнцвэл 1, 1, 3).
class _Podium extends StatelessWidget {
  final RankRow row;
  final int place;
  const _Podium(this.row, {required this.place});

  @override
  Widget build(BuildContext context) {
    final first = place == 0;
    // Том үсэгтэй үед ч шатны өндөр нь ялгаатай үлдэнэ
    final height = MediaQuery.textScalerOf(context).scale([98.0, 72.0, 58.0][place]);
    final photo = Avatar(row.wrestler, size: first ? 100 : 76, ring: first ? C.gold : Colors.white, ringWidth: 4);
    return Rising(
      delay: const [280, 120, 0][place],
      child: Tap(
        onTap: () => WrestlerScreen.open(context, row.wrestler),
        label: '${row.rank}-р байр, ${row.wrestler.name}, ${row.total} оноо',
        child: ExcludeSemantics(
          child: Column(
            children: [
              if (first) Pop.big(delay: 700, child: photo) else photo,
              const SizedBox(height: 6),
              OneLine(
                row.wrestler.name,
                style: ts(16, weight: w700, height: 1.25, color: Colors.white),
              ),
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                height: height,
                padding: const EdgeInsets.fromLTRB(4, 8, 4, 0),
                decoration: BoxDecoration(
                  color: first ? C.gold : C.soft,
                  borderRadius: const BorderRadius.vertical(top: Radius.circular(12)),
                ),
                child: OverflowBox(
                  alignment: Alignment.topCenter,
                  maxHeight: double.infinity,
                  child: Column(
                    children: [
                      Text('${row.rank}', style: ts(26, weight: w800, height: 1)),
                      OneLine('${row.total} оноо', style: ts(15, weight: w600)),
                    ],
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

/// Жагсаалтын мөр: дарахад тэмцээн бүрийн оноо нээгдэнэ, түүхийг зөвхөн тэр үед ачаална
class _Row extends StatefulWidget {
  final RankRow row;
  final int? year;
  final bool open;
  final VoidCallback onTap;
  const _Row(this.row, {super.key, required this.year, required this.open, required this.onTap});

  @override
  State<_Row> createState() => _RowState();
}

class _RowState extends State<_Row> with AutomaticKeepAliveClientMixin {
  List<PointItem>? _items;
  int? _total;
  ApiException? _error;
  bool _busy = false;

  @override
  bool get wantKeepAlive => widget.open;

  @override
  void didUpdateWidget(_Row old) {
    super.didUpdateWidget(old);
    updateKeepAlive();
    // Нийт оноо өөрчлөгдсөн бол түүх нь хуучирсан
    if (widget.open && (!old.open || widget.row.total != old.row.total)) unawaited(_load());
    if (widget.open && !old.open) _reveal();
  }

  Future<void> _load() async {
    final total = widget.row.total;
    if (_busy || (_items != null && _total == total)) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final year = widget.year;
      final r = asJson(await AppScope.read(context).api.get('/wrestlers/${widget.row.wrestler.id}/points${year == null ? '' : '?year=$year'}'));
      _items = asList(r['items'], pointItem);
      _total = total;
    } on ApiException catch (e) {
      _error = e;
    }
    _busy = false;
    if (!mounted) return;
    setState(() {});
    _reveal();
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final w = widget.row.wrestler, open = widget.open;
    final time = MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 200);
    return Container(
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: C.line)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Tap(
            expanded: open,
            onTap: widget.onTap,
            child: Container(
              constraints: const BoxConstraints(minHeight: 76),
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                children: [
                  SizedBox(
                    width: MediaQuery.textScalerOf(context).scale(28),
                    child: OneLine('${widget.row.rank}', style: ts(19, weight: w700)),
                  ),
                  const SizedBox(width: 12),
                  Avatar(w, size: 52),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        OneLine(
                          w.name,
                          align: Alignment.centerLeft,
                          style: ts(17, weight: w700, height: 1.3),
                        ),
                        OneLine(
                          w.title,
                          align: Alignment.centerLeft,
                          style: ts(15, color: C.mute),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Text(
                    '${widget.row.total}',
                    style: ts(19, weight: w700).copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
                  ),
                  const SizedBox(width: 12),
                  AnimatedRotation(
                    turns: open ? 0.5 : 0,
                    duration: time,
                    child: const AppIcon(Ic.down, size: 20, color: C.mute),
                  ),
                ],
              ),
            ),
          ),
          if (open) ...[
            _history(context),
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: TextLink('Бөхийн хуудас', () => WrestlerScreen.open(context, widget.row.wrestler)),
            ),
          ],
        ],
      ),
    );
  }

  // Дэлгэцийн доод талын мөрийг нээхэд оноо нь далд үлдэхгүй
  void _reveal() => WidgetsBinding.instance.addPostFrameCallback((_) {
    if (!mounted || !widget.open) return;
    unawaited(
      Scrollable.ensureVisible(
        context,
        duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 200),
        alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
      ),
    );
  });

  Widget _history(BuildContext context) {
    if (_error != null) return Column(children: [StaleLine(_error), RetryButton(_load)]);
    final items = _items;
    if (items == null) {
      return Text(
        'Ачаалж байна…',
        textAlign: TextAlign.center,
        style: ts(16, color: C.mute),
      );
    }
    return LayoutBuilder(
      builder: (context, box) {
        // Том үсэгтэй үед "+1550" мөр дундуур таслагдахгүй: цөөн баганатай болно
        final columns = MediaQuery.textScalerOf(context).scale(1) > 1.2 ? 3 : 4;
        final width = (box.maxWidth - 6 * (columns - 1)) / columns;
        return Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final h in items)
              Semantics(
                label: [if (h.tournament.isNotEmpty) h.tournament, shortDate(h.date), '${h.points} оноо'].join(', '),
                excludeSemantics: true,
                child: Container(
                  width: width.floorToDouble(),
                  padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 2),
                  decoration: BoxDecoration(color: C.paleBlue, borderRadius: BorderRadius.circular(10)),
                  child: Column(
                    children: [
                      OneLine(
                        '+${h.points}',
                        style: ts(17, weight: w700, color: C.blue),
                      ),
                      Text(monthDay(h.date), style: ts(14, color: C.mute)),
                    ],
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}
