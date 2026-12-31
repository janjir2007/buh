import 'dart:async';
import 'dart:math';

import 'package:clock/clock.dart';
import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../labels.dart';
import '../../models.dart';
import '../../poller.dart';
import '../../server_switch.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/motion.dart';
import '../../widgets/ui.dart';
import '../fan/wrestler_screen.dart';
import 'entry.dart';
import 'live_screen.dart';
import 'parts.dart';
import 'record_screen.dart';

/// [ready], [entry]: асуух мөчийн [ServerSwitch.version]
typedef _Data = ({BukhHome home, DateTime at, int ready, int entry});

/// Бөхийн нүүр. Нэг хуудас, 4 төлөв: энгийн өдөр (WrHome), барилдахын өмнө (WrMatch), ялсан (WrMatchWon), өнөөдөр хасагдсан.
class BukhHomeScreen extends StatefulWidget {
  final bool active;
  const BukhHomeScreen({super.key, required this.active});

  @override
  State<BukhHomeScreen> createState() => _BukhHomeScreenState();
}

class _BukhHomeScreenState extends State<BukhHomeScreen> {
  late final AppState _state = AppScope.read(context);

  /// Одоо баярлаж буй ялалт
  String? _party;
  late final _page = Poller<_Data>(
    _load,
    every: (d) => pollEvery(waiting: d == null || d.home.playing || d.home.next?.entry == 'pending'),
    reloadOn: _state.decisions,
  );
  late final _ready = ServerSwitch(
    changed: _redraw,
    reload: _page.reload,
    rejected: (e) => _state.showMessage(e.status == 409 ? 'Таны барилдаан өөрчлөгдсөн байна.' : e.message),
  );
  late final _entry = EntryControl(_state, changed: _redraw, reload: _page.reload);

  // Хариу удах, апп ардаас ирэх үед мэдээлэл хуучирсныг цаг нь болоход хэлнэ
  late final Timer _tick;
  late final AppLifecycleListener _life;

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 5), (_) => _redraw());
    _life = AppLifecycleListener(onShow: _redraw);
  }

  @override
  void dispose() {
    _tick.cancel();
    _life.dispose();
    _page.dispose();
    super.dispose();
  }

  void _redraw() {
    if (mounted) setState(() {});
  }

  Future<_Data> _load() async {
    final ready = _ready.version, entry = _entry.sent.version;
    final home = BukhHome(asJson(await _state.bukhGet('home')));
    return (home: home, at: clock.now(), ready: ready, entry: entry);
  }

  /// Нэг ялалтад нэг удаа, "Та яллаа!" дэлгэц дээр байхад
  void _celebrate(BukhHome h) {
    if (h.state != 'won') {
      _party = null;
      return;
    }
    final win = '${h.wrestler.id}|${h.tournament}|${h.champion ? 'champion' : h.nextRound}';
    if (_state.celebrated != win) _party = _state.celebrated = win;
  }

  @override
  Widget build(BuildContext context) {
    _page.visible = widget.active && (ModalRoute.isCurrentOf(context) ?? true);
    return ListenableBuilder(
      listenable: _page,
      builder: (context, _) {
        final d = _page.data;
        if (d == null) {
          return SafeArea(
            bottom: false,
            child: _page.error == null ? const LoadingView() : ErrorView(error: _page.error!, onRetry: _page.refresh),
          );
        }
        _celebrate(d.home);
        final age = clock.now().difference(d.at);
        final stale = _page.error != null || age > Duration(seconds: d.home.playing ? 12 : 45);
        return ColoredBox(
          color: C.gold,
          child: SafeArea(
            bottom: false,
            child: ColoredBox(
              color: Colors.white,
              child: Column(
                children: [
                  if (stale) _StaleBanner(_page.error, age, _page.refresh),
                  Expanded(
                    child: Stack(
                      children: [
                        RefreshIndicator(
                          onRefresh: _page.refresh,
                          child: Stage(
                            key: ValueKey(d.home.state),
                            child: ListView(
                              padding: EdgeInsets.zero,
                              physics: const AlwaysScrollableScrollPhysics(),
                              children: _parts(switch (d.home.state) {
                                'match_day' => _matchDay(d, stale),
                                'won' => _won(d.home),
                                'out' => _out(d.home),
                                _ => _normal(d),
                              }),
                            ),
                          ),
                        ),
                        if (_party != null) Positioned.fill(child: Confetti(key: ValueKey(_party))),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  /// Толгойн зураг өөрөө хөдөлнө, доорх хэсгүүд дараалан орж ирнэ
  static List<Widget> _parts(List<Widget> parts) => [parts.first, ...rising(parts.skip(1).toList())];

  // ---------- Энгийн өдөр ----------

  List<Widget> _normal(_Data d) {
    final h = d.home, w = h.wrestler;
    String year(int y, String now, String old) => y == h.currentYear ? now : '$y $old';
    return [
      _Gold(
        height: 292,
        builder: (s) => [
          if (h.rank != null)
            Positioned(
              left: 20,
              top: 18,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    year(h.rankYear, 'Чансаанд', 'оны чансаанд'),
                    style: ts(17, weight: w600, color: C.darkBlue),
                  ),
                  SizedBox(
                    width: 190 * s,
                    child: Transform.translate(
                      offset: const Offset(-6, 0),
                      child: Pop(
                        child: OneLine(
                          '${h.rank}',
                          align: Alignment.centerLeft,
                          style: ts(176, weight: w800, height: 0.92, em: -0.04, color: C.darkBlue),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          _Figure(w, h.cutout, left: 66 * s, width: 452 * s, height: 280 * s, round: Offset(172 * s, 24 * s), size: 200 * s),
        ],
      ),
      _Band(w.name, size: 34, height: 1.12, sub: [w.title, w.aimag].where((t) => t.isNotEmpty).join(', ')),
      if (h.next != null) _nextTournament(h.next!, d.entry),
      if (h.seasonYear > 0)
        Section(year(h.seasonYear, 'Энэ жил', 'он'), [
          Wrap(
            spacing: 28,
            children: [
              for (final (n, text, color) in [(h.wins, 'ялсан', C.blue), (h.losses, 'ялагдсан', C.mute)])
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '$n',
                      style: ts(46, weight: w800, height: 1.05, color: color),
                    ),
                    Text(text, style: ts(17)),
                  ],
                ),
            ],
          ),
        ]),
      if (h.nextTitle case final t?)
        Section('Дараагийн цол: ${t.name}', gap: 4, [
          if (t.requirement.isNotEmpty) Text('${t.requirement}.', style: ts(17)),
          if (t.rounds > 0) ...[
            const SizedBox(height: 12),
            Semantics(
              label: '${t.rounds} даваанаас ${min(t.best, t.rounds)} давсан',
              child: Row(
                children: [
                  for (var i = 0; i < t.rounds; i++) ...[
                    if (i > 0) const SizedBox(width: 6),
                    Expanded(
                      child: Grow(
                        delay: 400 + 160 * min(i, 8),
                        child: Container(
                          height: 12,
                          decoration: BoxDecoration(color: i < t.best ? C.blue : C.track, borderRadius: BorderRadius.circular(6)),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 8),
            Text(
              t.best > 0 ? 'Таны хамгийн сайн амжилт: ${t.best} даваа' : 'Улсын наадмын амжилт хараахан бүртгэгдээгүй',
              style: ts(16, color: C.mute),
            ),
          ],
        ]),
      if (h.recent.isNotEmpty)
        Section('Сүүлийн барилдаанууд', gap: 0, [
          for (final b in h.recent)
            Tap(
              onTap: () => unawaited(WrestlerScreen.open(context, b.opponent)),
              child: Container(
                constraints: const BoxConstraints(minHeight: 68),
                decoration: const BoxDecoration(
                  border: Border(bottom: BorderSide(color: C.soft)),
                ),
                child: Row(
                  children: [
                    Avatar(b.opponent, size: 48),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(b.opponent.name, style: ts(17, weight: w600, height: 1.3)),
                          Text('${b.round}-р даваа', style: ts(15, color: C.mute)),
                        ],
                      ),
                    ),
                    Text(
                      b.won ? 'Ялсан' : 'Ялагдсан',
                      style: ts(17, weight: w700, color: b.won ? C.blue : C.error),
                    ),
                  ],
                ),
              ),
            ),
        ]),
      Padding(
        padding: const EdgeInsets.fromLTRB(20, 6, 20, 0),
        child: Align(alignment: Alignment.centerLeft, child: TextLink('Бүх амжилтаа харах', () => unawaited(RecordScreen.open(context)))),
      ),
      const BukhEnd(),
    ];
  }

  Widget _nextTournament(NextTournament t, int asOf) {
    return Section('Дараагийн тэмцээн', gap: 10, top: 20, [
      Row(
        children: [
          Column(
            children: [
              Pop(
                child: Text(
                  t.daysLeft == 0 ? '0' : '${t.daysLeft}',
                  style: ts(50, weight: w800, height: 0.95, em: -0.03, color: C.blue),
                ),
              ),
              Text(
                'хоног',
                style: ts(15, weight: w600, color: C.blue),
              ),
            ],
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t.name, style: ts(18, weight: w700, height: 1.3)),
                Text([dateWithDay(t.date), t.location].where((x) => x.isNotEmpty).join('\n'), style: ts(16, color: C.mute)),
              ],
            ),
          ),
        ],
      ),
      const SizedBox(height: 16),
      EntryStatus(t, _entry, asOf: asOf),
    ]);
  }

  // ---------- Барилдахын өмнө ----------

  List<Widget> _matchDay(_Data d, bool stale) {
    final h = d.home, id = h.matchId, opponent = h.opponent;
    // Хуучин мэдээллээр ээлжийг нь хэлэхгүй
    final title = stale
        ? 'Таны барилдаан'
        : h.fighting
        ? 'Та барилдаж байна'
        : h.ahead > 0
        ? 'Таны өмнө ${h.ahead} барилдаан'
        : 'Дараагийнх нь та';
    Widget name(WrestlerCard? w, String under) => Expanded(
      child: Column(
        children: [
          OneLine(
            w?.name ?? '',
            style: ts(19, weight: w800, height: 1.25, color: Colors.white),
          ),
          Text(
            under,
            textAlign: TextAlign.center,
            style: ts(16, color: Colors.white),
          ),
        ],
      ),
    );
    return [
      _Gold(
        key: ValueKey(id), // шинэ өрсөлдөгчтэй болоход хоёр талаас дахин орж ирнэ
        height: 318,
        builder: (s) => [
          Positioned(
            left: 20,
            right: 20,
            top: 18,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                OneLine(
                  '${h.tournament}, ${h.round}-р даваа',
                  align: Alignment.centerLeft,
                  style: ts(17, weight: w600, color: C.darkBlue),
                ),
                Semantics(
                  header: true,
                  child: OneLine(
                    title,
                    align: Alignment.centerLeft,
                    style: ts(36, weight: w800, height: 1.1, em: -0.03, color: C.darkBlue),
                  ),
                ),
              ],
            ),
          ),
          _Figure(
            opponent,
            h.opponentCutout,
            from: const Offset(120, 0),
            left: 134 * s,
            width: 318 * s,
            height: 197 * s,
            round: Offset(214 * s, 20 * s),
            size: 150 * s,
          ),
          _Figure(
            h.wrestler,
            h.cutout,
            from: const Offset(-120, 0),
            left: -62 * s,
            width: 318 * s,
            height: 197 * s,
            round: Offset(26 * s, 20 * s),
            size: 150 * s,
          ),
        ],
      ),
      Container(
        color: C.darkBlue,
        padding: const EdgeInsets.fromLTRB(12, 14, 12, 16),
        child: Row(
          children: [
            name(h.wrestler, 'Та'),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6),
              child: Text('эсрэг', style: ts(15, color: Colors.white)),
            ),
            name(opponent, opponent?.title ?? ''),
          ],
        ),
      ),
      if (!h.fighting && id != null)
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 0),
          child: SwitchButton(
            _ready,
            id: id,
            on: _ready.isOn(id, server: h.ready, asOf: d.ready),
            asOf: d.ready,
            text: 'Би танхимд ирлээ',
            hint: 'Дарвал зохион байгуулагчид таныг бэлэн гэж мэднэ.',
            title: 'Таныг бэлэн гэж мэдлээ',
            sub: 'Нэрээ дуудахыг хүлээнэ үү',
            send: (on) => on ? _state.api.post('/bukh/ready', {'matchId': id}) : _state.api.delete('/bukh/ready', {'matchId': id}),
          ),
        ),
      if (!stale && h.now.isNotEmpty)
        Section('Одоо барилдаж байна', gap: 10, top: 24, [
          for (final (i, m) in h.now.indexed)
            Padding(
              padding: EdgeInsets.only(top: i > 0 ? 10 : 0),
              child: Row(
                children: [
                  Avatar(m.red, size: 48),
                  const SizedBox(width: 12),
                  Avatar(m.blue, size: 48),
                  const SizedBox(width: 12),
                  Expanded(child: Text('${m.red.name}\n${m.blue?.name ?? ''}', style: ts(17, height: 1.35))),
                ],
              ),
            ),
          if (h.ahead == 0 && !h.fighting)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(h.now.length == 1 ? 'Энэ барилдаан дуусмагц таны ээлж.' : 'Аль нэг нь дуусмагц таны ээлж.', style: ts(16, color: C.mute)),
            ),
        ]),
      if (opponent != null)
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 0),
          child: Tap(
            onTap: () => unawaited(WrestlerScreen.open(context, opponent)),
            child: Container(
              constraints: const BoxConstraints(minHeight: 60),
              decoration: const BoxDecoration(
                border: Border.symmetric(horizontal: BorderSide(color: C.soft)),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      'Өрсөлдөгчөө судлах',
                      style: ts(17, weight: w700, color: C.blue),
                    ),
                  ),
                  const AppIcon(Ic.chevron, size: 22, color: C.blue),
                ],
              ),
            ),
          ),
        ),
      if (h.beatenToday.isNotEmpty) Section('${sinceText(h.onlyToday)} ${h.beatenToday.length} бөхийг ялсан', gap: 12, top: 24, [_Beaten(h)]),
      const BukhEnd(),
    ];
  }

  // ---------- Ялсан, өнөөдөр хасагдсан ----------

  Widget _hero(BukhHome h, String title) => _Gold(
    height: 366,
    builder: (s) => [
      _Figure(h.wrestler, h.cutout, left: -25 * s, width: 440 * s, height: 273 * s, round: Offset(80 * s, 24 * s), size: 230 * s),
      Positioned(
        left: 20,
        right: 20,
        top: 18,
        child: Semantics(
          header: true,
          child: Pop.big(
            child: OneLine(
              title,
              style: ts(62, weight: w800, height: 1, em: -0.04, color: C.darkBlue),
            ),
          ),
        ),
      ),
    ],
  );

  Widget get _progress => Padding(
    padding: const EdgeInsets.only(top: 20),
    child: BigButton('Тэмцээний явцыг харах', height: 56, color: C.paleBlue, textColor: C.blue, onTap: () => unawaited(LiveScreen.open(context))),
  );

  List<Widget> _won(BukhHome h) {
    final next = h.nextRound;
    Widget step(Ic icon, String title, String text) => Container(
      padding: const EdgeInsets.symmetric(vertical: 14),
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: C.soft)),
      ),
      child: Row(
        children: [
          AppIcon(icon, size: 30, color: C.blue),
          const SizedBox(width: 16),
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
    );
    return [
      _hero(h, h.champion ? 'Та түрүүллээ!' : 'Та яллаа!'),
      if (h.champion)
        _Band(h.tournament, sub: 'Тэмцээний түрүү бөх боллоо')
      else
        _Band('$next-р даваанд гарлаа', sub: h.beaten == null ? 'Энэ даваанд чөлөөтэй давлаа' : '${accusative(h.beaten!.name)} давлаа'),
      if (h.champion)
        Section('${sinceText(h.onlyToday)} ялсан бөхчүүд', gap: 12, top: 22, [_Beaten(h), _progress])
      else
        Section('Одоо юу болох вэ?', gap: 0, top: 22, [
          // Мэдэгдэл ажилласны дараа (Prompt 5): "Тодрох үед танд мэдэгдэл очно"
          step(Ic.bell, 'Өрсөлдөгч удахгүй тодорно', 'Тодрохоор энд харагдана'),
          step(Ic.clock, 'Танхимаас бүү холдоорой', 'Та $next-р даваанд барилдана'),
          _progress,
        ]),
      const BukhEnd(),
    ];
  }

  // Дизайнгүй, текстийг холбоо батална (docs/QUESTIONS.md 11): "ялагдсан" гэдэг үг, өрсөлдөгчийн нэр байхгүй
  List<Widget> _out(BukhHome h) {
    final n = h.beatenToday.length;
    return [
      _hero(h, n > 0 ? '${sinceText(h.onlyToday)} $n давлаа' : 'Барилдсанд баярлалаа'),
      _Band(h.tournament),
      if (n > 0)
        Section('${sinceText(h.onlyToday)} ялсан бөхчүүд', gap: 12, top: 22, [_Beaten(h), _progress])
      else
        Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: _progress),
      const BukhEnd(),
    ];
  }
}

/// Дэлгэц дээрх мэдээлэл хуучин байж болохыг хэлэх, гүйлгэхэд ч алга болохгүй мөр
class _StaleBanner extends StatelessWidget {
  final ApiException? error;
  final Duration age;
  final Future<void> Function() onRetry;
  const _StaleBanner(this.error, this.age, this.onRetry);

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    container: true,
    child: Container(
      color: C.paleGold,
      padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
      child: Row(
        children: [
          const AppIcon(Ic.offline, size: 26, color: C.error),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  error == null
                      ? 'Шинэчилж байна…'
                      : error!.offline
                      ? 'Интернэт алга'
                      : 'Шинэчилж чадсангүй',
                  style: ts(16, weight: w700, height: 1.3, color: C.error),
                ),
                Text('${agoText(age)} мэдээлэл. Өөрчлөгдсөн байж магадгүй.', style: ts(15, height: 1.35)),
              ],
            ),
          ),
          if (error != null)
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 110),
              child: Tap(
                onTap: () => unawaited(onRetry()),
                radius: 12,
                child: Container(
                  constraints: const BoxConstraints(minHeight: 48),
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  alignment: Alignment.center,
                  child: Text(
                    'Дахин оролдох',
                    textAlign: TextAlign.center,
                    style: ts(16, weight: w700, height: 1.25, color: C.blue),
                  ),
                ),
              ),
            ),
        ],
      ),
    ),
  );
}

/// Зурагтай алтан толгой. Дизайны хэмжээ 390 өргөнд, [builder]-ийн s нь түүнээс томорсон, багассан харьцаа.
class _Gold extends StatelessWidget {
  final double height;
  final List<Widget> Function(double s) builder;
  const _Gold({super.key, required this.height, required this.builder});

  @override
  Widget build(BuildContext context) => Stage(
    child: LayoutBuilder(
      builder: (context, box) {
        final s = min(box.maxWidth / 390, 1.2);
        // Том үсэгтэй үед гарчиг зурагтай давхцахгүй
        final extra = 60 * max(0, MediaQuery.textScalerOf(context).scale(1) - 1);
        return Container(
          height: height * s + extra,
          clipBehavior: Clip.hardEdge,
          decoration: const BoxDecoration(color: C.gold),
          child: Stack(children: builder(s)),
        );
      },
    ),
  );
}

/// Дэвсгэргүй зураг. Байхгүй бол энгийн зургийг цагаан хүрээтэй дугуйлж харуулна.
class _Figure extends StatelessWidget {
  final WrestlerCard? wrestler;
  final String? cutout;
  final double left, width, height, size;

  /// Дугуй зургийн байр: зүүн, доод талаас
  final Offset round;

  /// Хаанаас орж ирэх: доороос, тэмцээний өдөр хажуугаас
  final Offset from;
  const _Figure(
    this.wrestler,
    this.cutout, {
    required this.left,
    required this.width,
    required this.height,
    required this.round,
    required this.size,
    this.from = const Offset(0, 70),
  });

  @override
  Widget build(BuildContext context) {
    final url = AppScope.read(context).api.photoUrl(cutout);
    final circle = Avatar(wrestler, size: size, ring: Colors.white, ringWidth: 6);
    Widget enter(Widget child) => Enter(
      from: from,
      ms: from.dx == 0 ? 700 : 600,
      curve: from.dx == 0 ? const Cubic(0.2, 0.9, 0.3, 1) : const Cubic(0.2, 1.1, 0.4, 1),
      child: child,
    );
    if (url == null) return Positioned(left: round.dx, bottom: round.dy, child: enter(circle));
    return Positioned(
      left: left,
      bottom: 0,
      width: width,
      height: height,
      child: enter(
        Image.network(
          url,
          fit: BoxFit.fill,
          gaplessPlayback: true,
          excludeFromSemantics: true,
          errorBuilder: (_, _, _) => Stack(
            clipBehavior: Clip.none,
            children: [Positioned(left: round.dx - left, bottom: round.dy, child: circle)],
          ),
        ),
      ),
    );
  }
}

/// Толгойн доорх хар хөх зурвас
class _Band extends StatelessWidget {
  final String title;
  final String? sub;
  final double size, height;
  const _Band(this.title, {this.sub, this.size = 24, this.height = 1.2});

  @override
  Widget build(BuildContext context) => Container(
    color: C.darkBlue,
    padding: const EdgeInsets.fromLTRB(20, 14, 20, 16),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: ts(size, weight: w800, height: height, em: size > 30 ? -0.02 : 0, color: Colors.white),
        ),
        if (sub != null && sub!.isNotEmpty) Text(sub!, style: ts(size > 30 ? 18 : 17, color: Colors.white)),
      ],
    ),
  );
}

/// Энэ тэмцээнд ялсан бөхчүүд, 1-р даваанаас нь эхлээд
class _Beaten extends StatelessWidget {
  final BukhHome h;
  const _Beaten(this.h);

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) => Wrap(
      spacing: 8,
      runSpacing: 12,
      children: [
        for (final b in h.beatenToday)
          SizedBox(
            width: ((box.maxWidth - 16) / 3).floorToDouble(),
            child: Column(
              children: [
                Avatar(b.opponent, size: 56),
                const SizedBox(height: 5),
                Text(b.opponent.name, textAlign: TextAlign.center, style: ts(14, height: 1.3)),
              ],
            ),
          ),
      ],
    ),
  );
}
