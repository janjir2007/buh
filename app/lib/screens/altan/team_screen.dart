import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../altan_models.dart';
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
import 'altan_screen.dart' show resultTop;
import 'meeting_screen.dart';

/// Багийн хуудас (дизайн: Team*). Мэдээлэлгүй хэсэг харагдахгүй.
class TeamScreen extends StatefulWidget {
  /// Жагсаалтаас мэдэгдэж байгаа нь: нэр, өнгө нь ачаалахыг хүлээлгүй гарна
  final Team team;
  const TeamScreen(this.team, {super.key});

  static Future<void> open(BuildContext context, Team team) =>
      Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => TeamScreen(team)));

  @override
  State<TeamScreen> createState() => _TeamScreenState();
}

class _TeamScreenState extends State<TeamScreen> {
  late final _page = Poller<TeamPage>(
    () async => TeamPage(asJson(await AppScope.read(context).api.get('/altan/teams/${widget.team.id}'))),
    every: (d) => d == null
        ? const Duration(seconds: 15)
        : d.live != null
        ? const Duration(seconds: 5)
        : const Duration(seconds: 30),
  );

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _page.visible = ModalRoute.isCurrentOf(context) ?? true;
    return ListenableBuilder(
      listenable: _page,
      builder: (context, _) {
        final data = _page.data;
        final team = data?.team ?? widget.team;
        return AnnotatedRegion<SystemUiOverlayStyle>(
          value: TeamColor(team.color).light ? darkIcons : lightIcons,
          child: Scaffold(
            bottomNavigationBar: const AppNav(),
            body: Stage(
              child: data == null
                  ? Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _Head(team),
                        Expanded(
                          child: _page.error == null ? const LoadingView() : ErrorView(error: _page.error!, onRetry: _page.refresh),
                        ),
                      ],
                    )
                  : RefreshIndicator(
                      onRefresh: _page.refresh,
                      child: ListView(
                        padding: EdgeInsets.zero,
                        physics: const AlwaysScrollableScrollPhysics(),
                        children: [
                          _Head(team, subtitle: data.subtitle),
                          if (data.standing != null) _Stats(data.standing!, TeamColor(team.color)),
                          Padding(
                            padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                if (_page.error != null) Padding(padding: const EdgeInsets.only(top: 16), child: StaleLine(_page.error)),
                                ..._sections(context, data),
                                const DemoNote(top: 14),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
            ),
          ),
        );
      },
    );
  }

  List<Widget> _sections(BuildContext context, TeamPage d) => [
    if (d.live case final m?)
      Padding(
        padding: const EdgeInsets.only(top: 26),
        child: LiveMeetingCard(m, onOpen: () => MeetingScreen.open(context, m.id)),
      )
    else if (d.next case final n?)
      AltanSection('Дараагийн барилдаан', top: 26, gap: 10, children: [_Next(n)]),
    if (d.about.isNotEmpty || d.companies.isNotEmpty)
      AltanSection(
        d.companies.isEmpty ? 'Багийн тухай' : 'Компанийн тухай',
        gap: d.about.isEmpty ? 0 : 8,
        children: [
          if (d.about.isNotEmpty) Text(d.about, style: ts(17)),
          const SizedBox(height: 4),
          for (final c in d.companies) _Company(c),
        ],
      ),
    if (d.coaches.isNotEmpty)
      AltanSection(
        'Дасгалжуулагч',
        gap: 4,
        children: [
          for (final c in d.coaches) Padding(padding: const EdgeInsets.only(top: 8), child: _CoachCard(c)),
        ],
      ),
    if (d.members.isNotEmpty)
      AltanSection(
        'Багийн бөхчүүд',
        gap: 4,
        children: [
          for (var i = 0; i < d.members.length; i += 2)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(child: _MemberCard(d.members[i])),
                    const SizedBox(width: 8),
                    Expanded(child: i + 1 < d.members.length ? _MemberCard(d.members[i + 1]) : const SizedBox.shrink()),
                  ],
                ),
              ),
            ),
        ],
      ),
    if (d.results.isNotEmpty) AltanSection('Энэ улирлын дүн', gap: 4, children: [for (final r in d.results) _Result(r)]),
  ];
}

class _Head extends StatelessWidget {
  final Team team;
  final String subtitle;

  const _Head(this.team, {this.subtitle = ''});

  @override
  Widget build(BuildContext context) {
    final color = TeamColor(team.color);
    final top = MediaQuery.paddingOf(context).top;
    return ClipRect(
      child: ColoredBox(
        color: color.color,
        child: Stack(
          children: [
            Positioned(
              right: -14,
              top: top - 34,
              child: ExcludeSemantics(
                child: Enter(
                  from: const Offset(70, 0),
                  ms: 800,
                  child: Text(
                    team.letters,
                    softWrap: false,
                    textScaler: TextScaler.noScaling,
                    style: ts(220, weight: w800, height: 1, em: -0.06, color: color.on.withValues(alpha: 0.07)),
                  ),
                ),
              ),
            ),
            Padding(
              // 20 нь доорх дээш зөөлтөөс үлдэнэ
              padding: EdgeInsets.fromLTRB(20, 6 + top, 20, 2),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Transform.translate(
                      offset: const Offset(-12, 0),
                      child: IconTap(Ic.back, 'Буцах', () => Navigator.maybePop(context), color: color.on),
                    ),
                  ),
                  Transform.translate(
                    offset: const Offset(0, -20),
                    child: Column(
                      children: [
                        // Анхны ачааллын дараа ч нэг л удаа
                        Pop(
                          from: 0.5,
                          delay: 0,
                          ms: 400,
                          child: TeamTile(team, size: 92, radius: 26, letters: 36, plain: true),
                        ),
                        const SizedBox(height: 14),
                        Semantics(
                          header: true,
                          child: WordWrap(
                            team.name,
                            align: TextAlign.center,
                            style: ts(28, weight: w800, height: 1.15, em: -0.02, color: color.on),
                          ),
                        ),
                        if (subtitle.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text(
                              subtitle,
                              textAlign: TextAlign.center,
                              style: ts(16, height: 1.35, color: color.on),
                            ),
                          ),
                      ],
                    ),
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

/// Байр, хожсон, хожигдсон: толгойн доод ирмэг дээр давхцсан карт
class _Stats extends StatelessWidget {
  final Standing s;
  final TeamColor color;
  const _Stats(this.s, this.color);

  @override
  Widget build(BuildContext context) => Stack(
    // Картын сүүдэр доошоо гарна
    clipBehavior: Clip.none,
    children: [
      // 1px давхцуулна: толгойтойгоо хооронд нь зураас гарахгүй
      Positioned(left: 0, right: 0, top: -1, height: 41, child: ColoredBox(color: color.color)),
      Container(
        margin: const EdgeInsets.symmetric(horizontal: 20),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          boxShadow: const [BoxShadow(color: Color(0x1F10173A), offset: Offset(0, 6), blurRadius: 20)],
        ),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final (i, (value, label)) in [
                (s.nobodyPlayed ? 0 : s.rank, 'байр'),
                (s.wins, 'хожсон'),
                (s.losses, 'хожигдсон'),
              ].indexed)
                Expanded(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    decoration: BoxDecoration(border: i == 0 ? null : const Border(left: BorderSide(color: C.soft))),
                    child: MergeSemantics(
                      child: Column(
                        children: [
                          Pop(
                            from: 0.5,
                            delay: 150 + 90 * i,
                            ms: 400,
                            child: OneLine(
                              value == 0 ? '–' : '$value',
                              style: tabular(ts(28, weight: w800, height: 1.1, color: color.solid)),
                            ),
                          ),
                          OneLine(label, style: ts(15, color: C.mute)),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    ],
  );
}

class _Next extends StatelessWidget {
  final NextMeeting n;
  const _Next(this.n);

  @override
  Widget build(BuildContext context) => Enter(
    from: const Offset(46, 0),
    ms: 500,
    curve: const Cubic(0.2, 1.2, 0.4, 1),
    child: Tap(
      onTap: () => MeetingScreen.open(context, n.id),
      color: C.paleGold,
      radius: 18,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            TeamTile(n.opponent, size: 56, radius: 16, letters: 20),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  WordWrap(n.opponent.name, style: ts(18, weight: w700, height: 1.3)),
                  const SizedBox(height: 2),
                  Text(startText(n.startsAt), style: ts(16)),
                ],
              ),
            ),
            const SizedBox(width: 8),
            const AppIcon(Ic.chevron, size: 22),
          ],
        ),
      ),
    ),
  );
}

class _Company extends StatelessWidget {
  final Company c;
  const _Company(this.c);

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 12),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: C.soft)),
    ),
    child: Row(
      children: [
        Expanded(
          child: Text(c.since == null ? c.name : '${c.name} байгуулагдсан', style: ts(17, color: C.mute)),
        ),
        if (c.since != null) ...[
          const SizedBox(width: 12),
          Text('${c.since} он', style: ts(17, weight: w700)),
        ],
      ],
    ),
  );
}

class _CoachCard extends StatelessWidget {
  final Coach c;
  const _CoachCard(this.c);

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: 84),
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
    decoration: BoxDecoration(color: C.paleBlue, borderRadius: BorderRadius.circular(18)),
    child: Row(
      children: [
        Avatar(c.card, size: 56),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(c.card.name, style: ts(18, weight: w700, height: 1.3)),
              for (final line in [c.title, if (c.honored) 'Гавьяат дасгалжуулагч'])
                if (line.isNotEmpty) Text(line, style: ts(15, height: 1.35, color: C.mute)),
            ],
          ),
        ),
      ],
    ),
  );
}

class _MemberCard extends StatelessWidget {
  final Member m;
  const _MemberCard(this.m);

  @override
  Widget build(BuildContext context) => Tap(
    onTap: () => WrestlerScreen.open(context, m.card),
    color: m.captain ? C.paleGold : const Color(0xFFF5F7FD),
    radius: 18,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(8, 18, 8, 16),
      child: Column(
        children: [
          Avatar(m.card, size: 76),
          const SizedBox(height: 10),
          OneLine(m.card.name, style: ts(16, weight: w700, height: 1.25)),
          if (m.card.title.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 3),
              child: Text(
                m.card.title,
                textAlign: TextAlign.center,
                style: ts(15, height: 1.3, color: C.mute),
              ),
            ),
          if (m.captain)
            Container(
              margin: const EdgeInsets.only(top: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 3),
              decoration: BoxDecoration(color: C.gold, borderRadius: BorderRadius.circular(10)),
              child: OneLine('Ахлагч', style: ts(14, weight: w700)),
            ),
        ],
      ),
    ),
  );
}

class _Result extends StatelessWidget {
  final TeamResult r;
  const _Result(this.r);

  @override
  Widget build(BuildContext context) => Tap(
    onTap: () => MeetingScreen.open(context, r.id),
    child: Container(
      constraints: const BoxConstraints(minHeight: 69),
      padding: const EdgeInsets.symmetric(vertical: 8),
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: C.soft)),
      ),
      child: Row(
        children: [
          TeamTile(r.opponent),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                WordWrap(r.opponent.name, style: ts(17, weight: w700, height: 1.3)),
                Text(
                  r.won ? 'Хожсон' : 'Хожигдсон',
                  style: ts(15, weight: w600, color: r.won ? const Color(0xFF1B6547) : C.error),
                ),
                Text(resultTop(r.stage, r.round, r.date), style: ts(15, height: 1.3, color: C.mute)),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Text('${r.score}:${r.opponentScore}', style: tabular(ts(20, weight: w700))),
        ],
      ),
    ),
  );
}
