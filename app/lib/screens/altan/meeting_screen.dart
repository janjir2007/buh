import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../altan_models.dart';
import '../../labels.dart';
import '../../models.dart';
import '../../poller.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/altan.dart';
import '../../widgets/icons.dart';
import '../../widgets/motion.dart';
import '../../widgets/nav_bar.dart';
import '../../widgets/ui.dart';
import '../fan/wrestler_screen.dart';
import 'team_screen.dart';

/// Нэг уулзалт (дизайн: AltanMatch): оноо, одоогийн барилдаан, "давлаа!", хэн хэдийг давсан
class MeetingScreen extends StatefulWidget {
  final int id;
  const MeetingScreen(this.id, {super.key});

  static Future<void> open(BuildContext context, int id) => Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => MeetingScreen(id)));

  @override
  State<MeetingScreen> createState() => _MeetingScreenState();
}

class _MeetingScreenState extends State<MeetingScreen> {
  late final _page = Poller<MeetingPage>(
    () async => MeetingPage(asJson(await AppScope.read(context).api.get('/altan/meetings/${widget.id}'))),
    every: (d) => switch (d?.status) {
      'live' => const Duration(seconds: 5),
      null => const Duration(seconds: 15),
      'scheduled' => const Duration(seconds: 30),
      _ => const Duration(minutes: 5),
    },
  );

  static const _cheerTime = Duration(seconds: 5);
  final _new = NewResult();
  Bout? _won;
  int _cheers = 0;
  Timer? _over;
  int _side = 0;

  @override
  void initState() {
    super.initState();
    _page.addListener(_sync);
  }

  void _sync() {
    final data = _page.data;
    if (data == null || _page.error != null) return;
    final won = _new.read(data);
    if (won != null && data.isLive) {
      _over?.cancel();
      _over = Timer(_cheerTime, () => setState(() => _won = null));
      setState(() {
        _won = won;
        _cheers++;
      });
    } else if (_won != null && (!data.isLive || data.lastResult?.id != _won!.id || data.lastResult?.finishedAt != _won!.finishedAt)) {
      // Дүнг буцаасан
      _over?.cancel();
      setState(() => _won = null);
    }
  }

  @override
  void dispose() {
    _over?.cancel();
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _page.visible = ModalRoute.isCurrentOf(context) ?? true;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: lightIcons,
      child: Scaffold(
        bottomNavigationBar: const AppNav(),
        body: Stage(
          child: ListenableBuilder(
            listenable: _page,
            builder: (context, _) {
              final data = _page.data;
              if (data == null) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const _Head(),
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
                    _Head(m: data),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 22, 20, 32),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          StaleLine(_page.error),
                          if (data.isLive) _Now(data, won: _won, cheers: _cheers),
                          ..._rest(data),
                          const DemoNote(top: 14),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }

  List<Widget> _rest(MeetingPage m) {
    switch (m.status) {
      case 'cancelled':
        return const [NoteBox('Уулзалт цуцлагдсан', color: C.paleBlue)];
      case 'scheduled':
        return const [NoteBox('Уулзалт хараахан эхлээгүй байна', text: 'Барилдах бөхчүүд эхлэхэд нь энд гарна.', color: C.paleBlue)];
    }
    if (m.resultOnly || m.homeWrestlers.isEmpty && m.awayWrestlers.isEmpty) {
      return m.isLive ? const [] : const [NoteBox('Зөвхөн эцсийн оноо бүртгэгдсэн', text: 'Бөх бүрийн дүн алга.', color: C.paleBlue)];
    }
    final team = _side == 0 ? m.home : m.away;
    final rows = _side == 0 ? m.homeWrestlers : m.awayWrestlers;
    return [
      AltanSection(
        'Хэн хэдийг давсан бэ?',
        top: m.isLive ? 28 : 0,
        gap: 10,
        children: [
          _TeamSwitch(m, _side, (i) => setState(() => _side = i)),
          const SizedBox(height: 6),
          Stage(
            key: ValueKey(_side),
            child: Column(
              children: [
                for (final (i, w) in rows.indexed)
                  _WrestlerRow(w, key: ValueKey(w.card.id), row: i, last: i == rows.length - 1, of: m.lineupSize, color: TeamColor(team.color).solid),
              ],
            ),
          ),
        ],
      ),
    ];
  }
}

class _Head extends StatelessWidget {
  final MeetingPage? m;
  const _Head({this.m});

  @override
  Widget build(BuildContext context) {
    final m = this.m;
    return Container(
      color: C.blue,
      padding: EdgeInsets.fromLTRB(20, 6 + MediaQuery.paddingOf(context).top, 20, m == null ? 6 : 20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Transform.translate(
            offset: const Offset(-12, 0),
            child: Row(
              children: [
                IconTap(Ic.back, 'Буцах', () => Navigator.maybePop(context), color: Colors.white),
                Expanded(
                  child: Semantics(
                    header: true,
                    child: Text(
                      'Алтан цом',
                      style: ts(22, weight: w800, em: -0.02, color: Colors.white),
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (m != null) ...[
            const SizedBox(height: 10),
            ScoreBoard(m, instead: _instead(m), onTeam: (t) => TeamScreen.open(context, t)),
            const SizedBox(height: 18),
            const Divider(height: 1, thickness: 1, color: Color(0x38FFFFFF)),
            const SizedBox(height: 14),
            Semantics(
              liveRegion: m.isLive,
              child: Text(
                _line(m),
                textAlign: TextAlign.center,
                style: ts(16, weight: w600, color: Colors.white),
              ),
            ),
            if (_place(m).isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Text(
                  _place(m),
                  textAlign: TextAlign.center,
                  style: ts(15, color: C.onBlue),
                ),
              ),
          ],
        ],
      ),
    );
  }

  static String? _instead(MeetingPage m) => switch (m.status) {
    'scheduled' when m.startsAt != null => ubClock(m.startsAt!),
    'scheduled' || 'cancelled' => '–',
    _ => null,
  };

  static String _line(MeetingPage m) => switch (m.status) {
    'cancelled' => 'Цуцлагдсан',
    'live' || 'done' when m.winner != null =>
      m.isLive && !m.allDone ? altanWonEarly(m.winner!.shortName) : '${m.winner!.shortName} хожлоо',
    _ => 'Түрүүлж ${m.winningScore} давсан баг хожно',
  };

  static String _place(MeetingPage m) =>
      joined([stageText(m.stage, m.round), if (m.startsAt != null) shortDate(ubDay(m.startsAt!)), if (m.status == 'scheduled') m.location]);
}

/// Гол барилдаан: шинэ дүн гарвал "давлаа!", үгүй бол одоо барилдаж буй, завсарт сүүлийнх нь.
/// Гол карт нь үргэлж нэг байрандаа: тиймээс шинэ дүн ирэхэд хөдөлгөөн нь яг нэг удаа гүйнэ.
class _Now extends StatelessWidget {
  final MeetingPage m;
  final Bout? won;
  final int cheers;
  const _Now(this.m, {required this.won, required this.cheers});

  @override
  Widget build(BuildContext context) {
    final main = won ?? m.live.firstOrNull ?? m.lastResult;
    final others = m.live.where((b) => b.id != main?.id).toList();
    final title = switch (0) {
      _ when won?.winner != null => '${givenName(won!.winner!.name)} давлаа!',
      _ when m.live.isNotEmpty => 'Одоо барилдаж байна',
      _ when m.allDone => 'Бүх барилдаан дууслаа',
      _ when main != null => 'Сүүлийн барилдаан',
      _ => 'Удахгүй эхэлнэ',
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          liveRegion: true,
          child: Text(title, style: h2Style),
        ),
        const SizedBox(height: 10),
        Once(
          count: cheers,
          duration: const Duration(milliseconds: 600),
          builder: (t) => main == null
              ? const NoteBox('Эхний барилдаан удахгүй эхэлнэ', color: C.paleBlue)
              : _BoutCard(main, m, cheer: won == null ? 1 : Once.cheer(t)),
        ),
        if (others.isNotEmpty) ...[
          if (won != null)
            Padding(
              padding: const EdgeInsets.only(top: 20),
              child: Text('Одоо барилдаж байна', style: h2Style),
            ),
          for (final b in others)
            Padding(
              key: ValueKey(b.id),
              padding: const EdgeInsets.only(top: 10),
              child: _BoutCard(b, m, size: 64),
            ),
        ],
      ],
    );
  }
}

class _BoutCard extends StatelessWidget {
  final Bout b;
  final MeetingPage m;
  final double size, cheer;
  const _BoutCard(this.b, this.m, {this.size = 84, this.cheer = 1});

  Widget _side(BuildContext context, WrestlerCard w, Team team, int side) {
    final fighting = b.winnerId == null, won = b.winnerId == w.id;
    return Expanded(
      child: Opacity(
        opacity: fighting || won ? 1 : 0.4,
        child: Transform.scale(
          scale: won ? cheer : 1,
          child: Sway(
            on: fighting,
            side: side,
            child: Tap(
              onTap: () => WrestlerScreen.open(context, w),
              radius: 16,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 4),
                child: Column(
                  children: [
                    Avatar(w, size: size, ring: TeamColor(team.color).color, ringWidth: 4),
                    const SizedBox(height: 8),
                    OneLine(w.name, style: ts(18, weight: w700, height: 1.25)),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(8, 12, 8, 10),
    decoration: BoxDecoration(color: C.paleGold, borderRadius: BorderRadius.circular(18)),
    child: Row(
      children: [
        _side(context, b.home, m.home, 1),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Text('эсрэг', textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.4), style: ts(15, weight: w600)),
        ),
        _side(context, b.away, m.away, -1),
      ],
    ),
  );
}

/// Хоёр багийн сэлгүүр, оноотой нь. Сонгосон нь багийнхаа өнгөөр.
class _TeamSwitch extends StatelessWidget {
  final MeetingPage m;
  final int side;
  final void Function(int) onTap;
  const _TeamSwitch(this.m, this.side, this.onTap);

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(4),
    decoration: BoxDecoration(color: C.paleBlue, borderRadius: BorderRadius.circular(16)),
    child: Row(
      children: [
        for (final (i, team, score) in [(0, m.home, m.homeScore), (1, m.away, m.awayScore)]) ...[
          if (i > 0) const SizedBox(width: 4),
          Expanded(
            child: Tap(
              selected: i == side,
              onTap: () => onTap(i),
              radius: 12,
              color: i == side ? TeamColor(team.color).color : Colors.transparent,
              child: Container(
                constraints: const BoxConstraints(minHeight: 52),
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Flexible(child: WordWrap(team.shortName, align: TextAlign.center, style: _style(team, i))),
                    const SizedBox(width: 8),
                    Text('$score', style: tabular(_style(team, i))),
                  ],
                ),
              ),
            ),
          ),
        ],
      ],
    ),
  );

  TextStyle _style(Team team, int i) => ts(17, weight: w700, height: 1.25, color: i == side ? TeamColor(team.color).on : C.ink);
}

class _WrestlerRow extends StatelessWidget {
  final BoutWrestler w;
  final int row, of;
  final bool last;
  final Color color;
  const _WrestlerRow(this.w, {super.key, required this.row, required this.last, required this.of, required this.color});

  @override
  Widget build(BuildContext context) => Once(
    count: w.wins,
    duration: const Duration(milliseconds: 1600),
    // Дизайны `flash`: шинэ даваа авсан бөхийн мөр алтлаг болоод арилна
    builder: (t) => Tap(
      color: C.paleGold.withValues(alpha: t < 0.4 ? 1 : 1 - Curves.easeOut.transform((t - 0.4) / 0.6)),
      onTap: () => WrestlerScreen.open(context, w.card),
      child: Container(
        constraints: BoxConstraints(minHeight: last ? 76 : 77),
        padding: const EdgeInsets.symmetric(vertical: 8),
        decoration: BoxDecoration(
          border: last ? null : const Border(bottom: BorderSide(color: C.soft)),
        ),
        child: Row(
          children: [
            Avatar(w.card, size: 52, faded: !w.active),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  OneLine(
                    w.card.name,
                    align: Alignment.centerLeft,
                    style: ts(18, weight: w.active ? w700 : w500, height: 1.3, color: w.active ? C.ink : C.mute),
                  ),
                  if (!w.active) Text('Солигдсон', style: ts(15, height: 1.3, color: C.mute)),
                  const SizedBox(height: 7),
                  ExcludeSemantics(
                    child: Row(
                      children: [
                        for (var i = 0; i < of; i++)
                          Flexible(
                            child: Container(
                              width: 22,
                              height: 8,
                              margin: const EdgeInsets.only(right: 5),
                              clipBehavior: Clip.antiAlias,
                              decoration: BoxDecoration(color: const Color(0xFFDDE2F1), borderRadius: BorderRadius.circular(4)),
                              child: i < w.wins
                                  ? Grow(
                                      delay: 60 * (row < 8 ? row : 8) + 90 * (i < 8 ? i : 8),
                                      child: ColoredBox(color: w.active ? color : C.mute),
                                    )
                                  : null,
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            tick(
              '${w.wins}',
              // Мөрийн 1600 мс-ийн эхний 600-д нь
              t < 0.375 ? t / 0.375 : 1,
              tabular(ts(30, weight: w800, height: 1, color: w.active ? color : C.mute)),
              semanticsLabel: '${w.wins} давсан',
            ),
          ],
        ),
      ),
    ),
  );
}
