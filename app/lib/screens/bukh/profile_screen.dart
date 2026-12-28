import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../labels.dart';
import '../../models.dart';
import '../../poller.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/input_field.dart';
import '../../widgets/select_field.dart';
import '../../widgets/ui.dart';
import 'page.dart';
import 'record_screen.dart';

/// Миний мэдээлэл (WrProfile): өөрчлөлт бүрийг холбоо шалгаад нийтэлнэ
class ProfileScreen extends StatefulWidget {
  final bool active;
  const ProfileScreen({super.key, required this.active});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

/// Нэг мөр. Нутаг нь хоёр талбартай.
typedef _Row = ({String label, List<String> fields, String unit});
const _rows = <_Row>[
  (label: 'Жин', fields: ['weight'], unit: ' кг'),
  (label: 'Өндөр', fields: ['height'], unit: ' см'),
  (label: 'Нутаг', fields: ['aimag', 'sum'], unit: ''),
  (label: 'Дэвжээ', fields: ['club'], unit: ''),
  (label: 'Утас', fields: ['phone'], unit: ''),
];

String _shown(_Row row, String? Function(String field) value) {
  final values = [
    for (final f in row.fields)
      if (value(f) case final v? when v.isNotEmpty) f == 'phone' && v.length == 8 ? '${v.substring(0, 4)} ${v.substring(4)}' : v,
  ];
  return values.isEmpty ? '' : '${values.join(', ')}${row.unit}';
}

class _ProfileScreenState extends State<ProfileScreen> {
  late final AppState _state = AppScope.read(context);
  late final _page = Poller<BukhProfile>(() async => BukhProfile(asJson(await _state.bukhGet('profile'))), every: (_) => const Duration(seconds: 30));
  String? _cancelling;

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  Future<void> _edit(_Row row) async {
    final sent = await openSheet<bool>(
      context,
      padding: const EdgeInsets.fromLTRB(24, 14, 24, 20),
      builder: (_) => _Edit(row, _page.data!, send: _send),
    );
    if (sent == true) _state.showMessage('Хүсэлт илгээлээ. Холбоо шалгасны дараа өөрчлөгдөнө.');
  }

  /// null: хадгалагдсан, үгүй бол алдаа
  Future<String?> _send(Map<String, String> values) async {
    String? error;
    try {
      await _state.api.post('/bukh/profile-changes', {
        'changes': [
          for (final e in values.entries) {'field': e.key, 'value': e.value},
        ],
      });
    } on ApiException catch (e) {
      error = e.message;
      if (e.status != null && e.status! < 500) {
        if (e.status == 409) unawaited(_page.reload());
        return error;
      }
    }
    await _page.reload();
    // Хариу нь замдаа алдагдсан байж болно: серверээс асууж дүгнэнэ
    final saved = _page.error == null && values.entries.every((e) => _page.data?.pending[e.key]?.value == e.value);
    return saved ? null : error;
  }

  Future<void> _cancel(_Row row, List<ProfileChange> changes) async {
    if (_cancelling != null) return;
    setState(() => _cancelling = row.label);
    try {
      for (final c in changes) {
        await _state.api.delete('/bukh/profile-changes/${c.id}');
      }
    } on ApiException catch (e) {
      _state.showMessage(e.message);
    }
    await _page.reload();
    if (mounted) setState(() => _cancelling = null);
  }

  @override
  Widget build(BuildContext context) {
    _page.visible = widget.active && (ModalRoute.isCurrentOf(context) ?? true);
    return BukhPage(
      'Миний мэдээлэл',
      _page,
      builder: _content,
      always: BigButton('Үзэгчийн хэсэг рүү', color: C.blue, height: 56, onTap: _state.leaveBukh),
    );
  }

  List<Widget> _content(BukhProfile p) => [
    Row(
      children: [
        Avatar(p.card, size: 92, ring: C.gold, ringWidth: 4),
        const SizedBox(width: 16),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(p.card.name, style: ts(23, weight: w800, height: 1.2)),
              if (p.card.title.isNotEmpty) Text(p.card.title, style: ts(17)),
              const SizedBox(height: 4),
              Row(
                children: [
                  const AppIcon(Ic.check, size: 20, color: C.blue),
                  const SizedBox(width: 5),
                  Expanded(
                    child: Text(
                      'Баталгаажсан бөх',
                      style: ts(16, weight: w700, color: C.blue),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    ),
    const SizedBox(height: 18),
    Tap(
      onTap: () => unawaited(RecordScreen.open(context)),
      color: C.paleBlue,
      radius: 16,
      child: Container(
        constraints: const BoxConstraints(minHeight: 60),
        padding: const EdgeInsets.fromLTRB(16, 8, 12, 8),
        child: Row(
          children: [
            Expanded(
              child: Text('Миний амжилт, цол', style: ts(17, weight: w700)),
            ),
            const AppIcon(Ic.chevron, size: 22),
          ],
        ),
      ),
    ),
    const SizedBox(height: 6),
    for (final row in _rows) _line(p, row),
    const Padding(padding: EdgeInsets.symmetric(vertical: 14), child: _Note('Өөрчлөлт бүрийг холбоо шалгаад нийтэлнэ.')),
  ];

  Widget _line(BukhProfile p, _Row row) {
    final now = _shown(row, (f) => p.values[f]);
    final pending = [for (final f in row.fields) ?p.pending[f]], rejected = [for (final f in row.fields) ?p.rejected[f]];
    final value = now.isEmpty ? 'Оруулаагүй' : now;
    final text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(row.label, style: ts(15, color: C.mute)),
        Text(
          pending.isEmpty ? value : '$value, шинэ ${_shown(row, (f) => p.pending[f]?.value ?? p.values[f])}',
          style: ts(17, weight: w600, color: now.isEmpty && pending.isEmpty ? C.mute : C.ink),
        ),
        for (final c in rejected)
          Text(
            'Татгалзсан (${_shown((label: '', fields: [c.field], unit: row.unit), (_) => c.value)})${c.reason.isEmpty ? '' : ': ${c.reason}'}',
            style: ts(15, color: C.error),
          ),
      ],
    );
    return Container(
      constraints: const BoxConstraints(minHeight: 62),
      padding: const EdgeInsets.symmetric(vertical: 6),
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: C.line)),
      ),
      child: pending.isEmpty
          ? Row(
              children: [
                Expanded(child: text),
                const SizedBox(width: 12),
                TextLink('Засах', () => unawaited(_edit(row)), label: '${row.label} засах', padding: 4),
              ],
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 12,
                  runSpacing: 6,
                  children: [text, const Pill('Хянагдаж байна')],
                ),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextLink(
                    _cancelling == row.label ? 'Илгээж байна…' : 'Болих',
                    _cancelling == null ? () => unawaited(_cancel(row, pending)) : null,
                    label: _cancelling == row.label ? null : '${row.label} засах хүсэлтээ болих',
                    color: C.error,
                  ),
                ),
              ],
            ),
    );
  }
}

class _Note extends StatelessWidget {
  final String text;
  const _Note(this.text);

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
    decoration: BoxDecoration(color: C.paleBlue, borderRadius: BorderRadius.circular(14)),
    child: Text(text, style: ts(16)),
  );
}

/// Засах цонх. Сервер хүлээж автал хаагдахгүй, алдаа гарвал бичсэн нь үлдэнэ.
class _Edit extends StatefulWidget {
  final _Row row;
  final BukhProfile profile;
  final Future<String?> Function(Map<String, String>) send;
  const _Edit(this.row, this.profile, {required this.send});

  @override
  State<_Edit> createState() => _EditState();
}

class _EditState extends State<_Edit> {
  late final _values = {for (final f in widget.row.fields) f: TextEditingController(text: widget.profile.values[f])};
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in _values.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _go() async {
    if (_busy) return;
    final values = {for (final e in _values.entries) e.key: e.value.text.trim()};
    final changed = Map.of(values)..removeWhere((f, v) => v == (widget.profile.values[f] ?? ''));
    final error = values.values.any((v) => v.isEmpty)
        ? 'Шинэ утгаа бичнэ үү.'
        : changed.isEmpty
        ? 'Шинэ утга одоогийнхтой ижил байна.'
        : (changed['phone']?.length ?? 8) != 8
        ? '8 оронтой дугаараа бичнэ үү.'
        : null;
    setState(() {
      _error = error;
      _busy = error == null;
    });
    if (error != null) return;
    final problem = await widget.send(changed);
    if (!mounted) return;
    if (problem == null) return Navigator.pop(context, true);
    setState(() {
      _busy = false;
      _error = problem;
    });
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    mainAxisSize: MainAxisSize.min,
    children: [
      Row(
        children: [
          Expanded(
            child: Semantics(
              header: true,
              child: Text('${widget.row.label} засах', style: ts(24, weight: w800, height: 1.2, em: -0.02)),
            ),
          ),
          Transform.translate(offset: const Offset(12, 0), child: IconTap(Ic.close, 'Хаах', () => Navigator.pop(context))),
        ],
      ),
      const SizedBox(height: 6),
      for (final f in widget.row.fields) ...[
        if (f == 'aimag')
          SelectField(
            label: 'Аймаг',
            options: aimags,
            index: aimags.contains(_values[f]!.text) ? aimags.indexOf(_values[f]!.text) : null,
            hint: 'Аймгаа сонгоно уу',
            onPick: (i) => setState(() => _values[f]!.text = aimags[i]),
          )
        else
          _input(f, _values[f]!),
        const SizedBox(height: 14),
      ],
      if (widget.row.fields.contains('phone')) ...[const _Note('Холбоо зөвшөөрсний дараа та шинэ дугаараараа нэвтэрнэ.'), const SizedBox(height: 14)],
      if (_error != null)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Semantics(
            liveRegion: true,
            child: Text(_error!, style: ts(16, color: C.error)),
          ),
        ),
      BigButton(_busy ? 'Илгээж байна…' : 'Илгээх', height: 56, busy: _busy, onTap: _go),
    ],
  );

  Widget _input(String f, TextEditingController c) {
    final digits = switch (f) {
      'weight' || 'height' => 3,
      'phone' => 8,
      _ => 0,
    };
    final label = switch (f) {
      'weight' => 'Жин, кг',
      'height' => 'Өндөр, см',
      'sum' => 'Сум',
      'club' => 'Дэвжээ',
      _ => 'Утас',
    };
    return InputField(
      label: label,
      hint: digits == 0 ? 'Нэрийг нь бичнэ үү' : 'Тоогоор бичнэ үү',
      controller: c,
      keyboard: digits > 0 ? TextInputType.number : null,
      capitalize: digits > 0 ? TextCapitalization.none : TextCapitalization.words,
      formatters: [if (digits > 0) FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(digits > 0 ? digits : 100)],
      height: 54,
      gap: 6,
      onChanged: () => setState(() => _error = null),
      onDone: () => FocusScope.of(context).unfocus(),
    );
  }
}
