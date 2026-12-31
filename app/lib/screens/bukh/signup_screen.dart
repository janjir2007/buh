import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../../labels.dart';
import '../../models.dart';
import '../../poller.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/ui.dart';
import 'entry.dart';
import 'page.dart';

typedef _Data = ({List<NextTournament> upcoming, List<NextTournament> mine, int asOf});

/// Тэмцээн (WrSignup): бүртгүүлэх, миний тэмцээн, удахгүй нээгдэх
class SignupScreen extends StatefulWidget {
  final bool active;
  const SignupScreen({super.key, required this.active});

  @override
  State<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends State<SignupScreen> {
  late final AppState _state = AppScope.read(context);
  late final _page = Poller<_Data>(
    _load,
    every: (d) => pollEvery(waiting: d != null && [...d.upcoming, ...d.mine].any((t) => t.entry == 'pending')),
    reloadOn: _state.decisions,
  );
  late final _entry = EntryControl(_state, changed: () => mounted ? setState(() {}) : null, reload: _page.reload);

  Future<_Data> _load() async {
    final asOf = _entry.sent.version;
    final [upcoming, mine] = await Future.wait([_state.bukhGet('tournaments'), _state.bukhGet('entries')]);
    return (
      upcoming: asList(upcoming, NextTournament.new),
      mine: asList(mine, (e) => NextTournament({...asJson(e['tournament']), 'entry': e})),
      asOf: asOf,
    );
  }

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    _page.visible = widget.active && (ModalRoute.isCurrentOf(context) ?? true);
    return BukhPage('Тэмцээн', _page, builder: _content);
  }

  List<Widget> _content(_Data d) {
    final open = d.upcoming.where((t) => t.registration == 'open' && t.entry != 'approved').toList();
    final shown = open.map((t) => t.id).toSet();
    final mine = d.mine.where((t) => !shown.contains(t.id)).toList();
    final later = d.upcoming.where((t) => t.registration == 'opens_later' && t.entry.isEmpty).toList();
    return [
      if (open.isEmpty && mine.isEmpty && later.isEmpty)
        const NoteBox('Одоогоор тэмцээн алга', text: 'Холбоо шинэ тэмцээн зарлахад энд гарна.', color: C.paleBlue),
      ..._part('Бүртгэл нээлттэй', [for (final t in open) _open(t, d.asOf)], first: true),
      ..._part('Миний тэмцээн', [for (final t in mine) _mine(t, d.asOf)], first: open.isEmpty),
      ..._part('Удахгүй нээгдэнэ', [
        for (final t in later) _row(t, last: t == later.last, [Text('Бүртгэл ${shortDate(t.registrationOpensAt)}-нд', style: ts(16, color: C.mute))]),
      ], first: open.isEmpty && mine.isEmpty),
    ];
  }

  List<Widget> _part(String title, List<Widget> children, {required bool first}) => children.isEmpty
      ? const []
      : [
          Padding(
            padding: EdgeInsets.only(top: first ? 0 : 26),
            child: Semantics(header: true, child: Text(title, style: h2Style)),
          ),
          ...children,
        ];

  Widget _open(NextTournament t, int asOf) => Container(
    margin: const EdgeInsets.only(top: 10),
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      border: Border.all(color: C.blue, width: 2),
      borderRadius: BorderRadius.circular(20),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            _Date(t.date),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(t.name, style: ts(19, weight: w700, height: 1.25)),
                  Text([dateParts(t.date).$3, t.location].where((x) => x.isNotEmpty).join(', '), style: ts(16, color: C.mute)),
                ],
              ),
            ),
          ],
        ),
        if (t.size > 0) ...[
          const SizedBox(height: 16),
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            spacing: 12,
            children: [
              Text('${t.registered} бөх бүртгүүлсэн', style: ts(16)),
              Text('${t.size} хүртэл', style: ts(16, color: C.mute)),
            ],
          ),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(5),
            child: ColoredBox(
              color: C.soft,
              child: Align(
                alignment: Alignment.centerLeft,
                widthFactor: 1,
                child: FractionallySizedBox(
                  widthFactor: min(1, t.registered / t.size),
                  child: const SizedBox(height: 10, child: ColoredBox(color: C.blue)),
                ),
              ),
            ),
          ),
        ],
        const SizedBox(height: 16),
        EntryStatus(t, _entry, asOf: asOf, gold: true),
      ],
    ),
  );

  Widget _mine(NextTournament t, int asOf) {
    final gone = !_entry.isIn(t, asOf), soon = t.status == 'registration' || t.status == 'closed';
    final (text, back, ink) = switch (t.entry) {
      _ when t.status == 'cancelled' => ('Тэмцээн цуцлагдсан', C.soft, C.ink),
      'rejected' => ('Татгалзсан', C.paleGold, C.error),
      'withdrawn' => ('Холбоо хассан', C.paleGold, C.error),
      _ when gone => ('Цуцалсан', C.soft, C.ink),
      'pending' => ('Хүлээгдэж байна', C.paleGold, C.ink),
      _ when t.status == 'live' => ('Болж байна', C.blue, Colors.white),
      _ when t.status == 'finished' => ('Дууссан', C.soft, C.ink),
      _ => ('Зөвшөөрсөн', C.blue, Colors.white),
    };
    final sending = _entry.sent.sending(t.id);
    final error = sending ? null : _entry.sent.error(t.id, on: !gone, asOf: asOf);
    return _row(t, line: true, [
      const SizedBox(height: 5),
      Pill(text, color: back, textColor: ink),
      if ((t.entry == 'rejected' || t.entry == 'withdrawn') && t.entryReason.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Text(t.entryReason, style: ts(16)),
        ),
      if (t.entry == 'approved' && !gone && soon && !t.canCancel)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Text(contactText, style: ts(15, color: C.mute)),
        ),
      if (!gone && t.canCancel) TextLink(sending ? 'Илгээж байна…' : 'Болих', sending ? null : () => unawaited(_cancel(t)), color: C.error),
      if (error != null)
        Semantics(
          liveRegion: true,
          child: Text(
            error,
            style: ts(16, weight: w600, color: C.error),
          ),
        ),
    ]);
  }

  Future<void> _cancel(NextTournament t) async {
    if (t.entry == 'approved' && !await _entry.ask(context, t)) return;
    await _entry.sent.send(t.id, on: false, request: () => _entry.request(t, false));
  }

  Widget _row(NextTournament t, List<Widget> under, {bool line = false, bool last = false}) => Container(
    padding: const EdgeInsets.symmetric(vertical: 12),
    decoration: line || !last
        ? const BoxDecoration(
            border: Border(bottom: BorderSide(color: C.soft)),
          )
        : null,
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _Date(t.date),
        const SizedBox(width: 14),
        Expanded(
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 66),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t.name, style: ts(17, weight: w700)),
                ...under,
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

/// Өдөр, сар: 9 / 1-р сар
class _Date extends StatelessWidget {
  final String date;
  const _Date(this.date);

  @override
  Widget build(BuildContext context) {
    final (day, month, _) = dateParts(date);
    return Semantics(
      label: shortDate(date),
      excludeSemantics: true,
      child: Container(
        width: 66,
        height: 66,
        padding: const EdgeInsets.fromLTRB(4, 8, 4, 6),
        decoration: BoxDecoration(color: C.paleBlue, borderRadius: BorderRadius.circular(16)),
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Column(
            children: [
              Text(day, style: ts(27, weight: w800, height: 1)),
              const SizedBox(height: 3),
              Text(month, style: ts(14, color: C.mute)),
            ],
          ),
        ),
      ),
    );
  }
}
