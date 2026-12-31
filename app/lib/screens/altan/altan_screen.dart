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
import '../../widgets/ui.dart';
import 'meeting_screen.dart';
import 'team_screen.dart';

/// Алтан цом таб (дизайн: AltanTsom): явагдаж буй уулзалтууд, дүрэм, багуудын байр, дараагийнх, сүүлийн дүн
class AltanScreen extends StatefulWidget {
  final bool active;
  const AltanScreen({super.key, required this.active});

  @override
  State<AltanScreen> createState() => _AltanScreenState();
}

class _AltanScreenState extends State<AltanScreen> {
  // Таб анх нээгдэх хүртэл юу ч ачаалахгүй. Явагдаагүй үед зөвхөн эхэлснийг нь мэдэхэд хангалттай.
  late final _home = Poller<AltanHome>(
    () async => AltanHome(asJson(await AppScope.read(context).api.get('/altan'))),
    every: (d) => d != null && d.live.isEmpty ? const Duration(seconds: 30) : const Duration(seconds: 5),
  )..visible = widget.active;

  @override
  void didUpdateWidget(AltanScreen old) {
    super.didUpdateWidget(old);
    _home.visible = widget.active;
  }

  @override
  void initState() {
    super.initState();
    _home;
  }

  @override
  void dispose() {
    _home.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    bottom: false,
    child: ListenableBuilder(
      listenable: _home,
      builder: (context, _) {
        final data = _home.data;
        if (data == null) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Padding(padding: EdgeInsets.fromLTRB(20, 10, 20, 0), child: _Title()),
              Expanded(
                child: _home.error == null ? const LoadingView() : ErrorView(error: _home.error!, onRetry: _home.refresh),
              ),
            ],
          );
        }
        return RefreshIndicator(
          onRefresh: _home.refresh,
          child: Stage(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 32),
              physics: const AlwaysScrollableScrollPhysics(),
              children: [const _Title(), StaleLine(_home.error), ..._body(context, data)],
            ),
          ),
        );
      },
    ),
  );

  List<Widget> _body(BuildContext context, AltanHome d) {
    final season = d.season;
    if (season == null) {
      return const [NoteBox('Улирал хараахан эхлээгүй байна', text: 'Алтан цом эхлэхэд багууд, дүн энд гарна.', color: C.paleBlue)];
    }
    void open(Meeting m) => MeetingScreen.open(context, m.id);
    return [
      for (final (i, m) in d.live.indexed)
        Padding(
          key: ValueKey(m.id),
          padding: const EdgeInsets.only(bottom: 14),
          child: LiveMeetingCard(m, main: i == 0, onOpen: () => open(m)),
        ),
      if (season.finished)
        Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: NoteBox('Улирал дууссан', text: season.name, color: C.paleBlue),
        ),
      Tap(
        onTap: () => openAltanRules(context, season),
        color: C.paleGold,
        radius: 16,
        child: Container(
          constraints: const BoxConstraints(minHeight: 58),
          padding: const EdgeInsets.fromLTRB(16, 12, 14, 12),
          child: Row(
            children: [
              Expanded(
                child: Text('Алтан цом гэж юу вэ?', style: ts(17, weight: w700)),
              ),
              const SizedBox(width: 12),
              const AppIcon(Ic.chevron, size: 22),
            ],
          ),
        ),
      ),
      if (d.table.isNotEmpty) AltanSection('Багуудын байр', top: 26, gap: 6, children: _table(context, d.table, season)),
      if (d.next.isNotEmpty)
        AltanSection(
          'Дараагийн уулзалтууд',
          gap: 0,
          children: [
            for (final m in d.next)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: MeetingRow(m, top: joined([stageText(m.stage, m.round), startText(m.startsAt)]), onTap: () => open(m)),
              ),
          ],
        ),
      if (d.results.isNotEmpty)
        AltanSection(
          'Сүүлийн дүн',
          gap: 0,
          children: [
            for (final m in d.results)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: MeetingRow(m, score: true, top: resultTop(m.stage, m.round, m.date), onTap: () => open(m)),
              ),
          ],
        ),
      if (d.live.isEmpty && d.next.isEmpty && d.results.isEmpty && !season.finished)
        const Padding(
          padding: EdgeInsets.only(top: 26),
          child: NoteBox('Уулзалт хараахан товлогдоогүй байна', color: C.paleBlue),
        ),
      const DemoNote(top: 14),
    ];
  }

  List<Widget> _table(BuildContext context, List<StandingRow> rows, Season season) {
    final played = rows.any((r) => r.standing.played > 0);
    // Шигшээд гарах багуудыг сервер бүрэн тодорхойлсон үед л зурааслана (хилийн байрыг хуваасан бол үгүй)
    final last = rows.where((r) => r.standing.playoff).length == season.playoffTeams ? rows.lastIndexWhere((r) => r.standing.playoff) : -1;
    return [
      for (final (i, r) in rows.indexed) ...[
        _rise(
          i,
          Tap(
            onTap: () => TeamScreen.open(context, r.team),
            child: Container(
              // Доогуур зураас нь мөрийн 64 дээр нэмэгдэнэ
              constraints: BoxConstraints(minHeight: i == last ? 64 : 65),
              padding: const EdgeInsets.symmetric(vertical: 8),
              decoration: BoxDecoration(
                border: i == last ? null : const Border(bottom: BorderSide(color: C.line)),
              ),
              child: Row(
                children: [
                  SizedBox(
                    width: 18,
                    child: OneLine(
                      played ? '${r.standing.rank}' : '–',
                      style: ts(18, weight: w700),
                    ),
                  ),
                  const SizedBox(width: 12),
                  TeamTile(r.team),
                  const SizedBox(width: 12),
                  Expanded(
                    child: WordWrap(r.team.name, style: ts(17, weight: w700, height: 1.25)),
                  ),
                  const SizedBox(width: 12),
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 104),
                    child: OneLine('${r.standing.wins} хожил', align: Alignment.centerRight, style: ts(16)),
                  ),
                  const SizedBox(width: 6),
                  const AppIcon(Ic.chevron, size: 20, color: C.mute),
                ],
              ),
            ),
          ),
        ),
        if (i == last)
          _rise(
            i,
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: LayoutBuilder(
                builder: (context, box) => Row(
                  children: [
                    const Expanded(child: _Line()),
                    const SizedBox(width: 12),
                    ConstrainedBox(
                      constraints: BoxConstraints(maxWidth: box.maxWidth - 64),
                      child: Text(
                        'Дээрх ${season.playoffTeams} баг шигшээд гарна',
                        textAlign: TextAlign.center,
                        style: ts(15, weight: w600, color: C.blue),
                      ),
                    ),
                    const SizedBox(width: 12),
                    const Expanded(child: _Line()),
                  ],
                ),
              ),
            ),
          ),
      ],
    ];
  }

  // Дизайн: 18-аас, 80 мс-ээс эхлээд 50-аар; 8-р мөрөөс хойш хүлээлт нэмэгдэхгүй
  Widget _rise(int i, Widget child) => Enter(from: const Offset(0, 18), delay: 80 + 50 * (i < 8 ? i : 8), ms: 350, child: child);
}

String resultTop(String stage, int? round, String date) => joined([stageText(stage, round), shortDate(date)]);

class _Line extends StatelessWidget {
  const _Line();
  @override
  Widget build(BuildContext context) => Container(
    height: 2,
    decoration: BoxDecoration(color: C.blue, borderRadius: BorderRadius.circular(1)),
  );
}

class _Title extends StatelessWidget {
  const _Title();
  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: 48),
    margin: const EdgeInsets.only(bottom: 8),
    alignment: Alignment.centerLeft,
    child: Semantics(
      header: true,
      child: Text('Алтан цом', style: ts(26, weight: w800, height: 1.15, em: -0.02)),
    ),
  );
}

/// "Алтан цом гэж юу вэ?": бүх тоо улирлын тохиргооноос
Future<void> openAltanRules(BuildContext context, Season s) => showSheet(
  context,
  title: 'Алтан цом гэж юу вэ?',
  button: 'Ойлголоо',
  gap: 6,
  child: Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('Багууд хоорондоо барилддаг тэмцээн.', style: ts(17)),
      for (final (i, (title, text)) in [
        ('Баг бүрээс ${s.lineupSize} бөх гарна', 'Нийлээд ${s.lineupSize * 2} бөх барилдана.'),
        ('Бөх бүр ${s.lineupSize} удаа барилдана', 'Нөгөө багийн бөх бүртэй нэг нэг удаа.'),
        ('Түрүүлж ${s.winningScore} давсан баг хожно', 'Нийт ${s.totalBouts} барилдаан болно.'),
      ].indexed)
        Padding(
          padding: const EdgeInsets.only(top: 18),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 36,
                height: 36,
                alignment: Alignment.center,
                decoration: const BoxDecoration(color: C.blue, shape: BoxShape.circle),
                child: Text(
                  '${i + 1}',
                  textScaler: TextScaler.noScaling,
                  style: ts(17, weight: w700, height: 1, color: Colors.white),
                ),
              ),
              const SizedBox(width: 14),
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
        ),
    ],
  ),
);
