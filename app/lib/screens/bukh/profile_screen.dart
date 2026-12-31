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
import '../../widgets/resend_code.dart';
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
      if (value(f) case final v? when v.isNotEmpty) f == 'phone' ? phoneText(v) : v,
  ];
  return values.isEmpty ? '' : '${values.join(', ')}${row.unit}';
}

class _ProfileScreenState extends State<ProfileScreen> {
  late final AppState _state = AppScope.read(context);
  late final _page = Poller<BukhProfile>(
    () async => BukhProfile(asJson(await _state.bukhGet('profile'))),
    every: (p) => pollEvery(waiting: p != null && p.pending.isNotEmpty),
    reloadOn: _state.decisions,
  );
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
      builder: (_) => _Edit(row, _page.data!, send: _send, sendCode: _state.sendPhoneCode),
    );
    if (sent == true) _state.showMessage('Хүсэлт илгээлээ. Холбоо шалгасны дараа өөрчлөгдөнө.');
  }

  /// null: хадгалагдсан, үгүй бол алдаа
  Future<String?> _send(Map<String, String> values, {String? code, String? password}) async {
    String? error;
    try {
      await _state.api.post('/bukh/profile-changes', {
        'changes': [
          for (final e in values.entries) {'field': e.key, 'value': e.value},
        ],
        'code': ?code,
        'password': ?password,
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
        if (row.fields.contains('phone') && p.phoneChanged && p.hasPassword) Text('Та одоо энэ дугаараар нэвтэрнэ.', style: ts(15, color: C.blue)),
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
/// Утас: шинэ дугаарт очсон кодоор баталсны дараа л илгээнэ (дугаарын эзэн нууц үг сэргээж чаддаг).
class _Edit extends StatefulWidget {
  final _Row row;
  final BukhProfile profile;
  final Future<String?> Function(Map<String, String> values, {String? code, String? password}) send;
  final Future<void> Function(String phone, String? password) sendCode;
  const _Edit(this.row, this.profile, {required this.send, required this.sendCode});

  @override
  State<_Edit> createState() => _EditState();
}

class _EditState extends State<_Edit> {
  late final _values = {for (final f in widget.row.fields) f: TextEditingController(text: _isPhone ? '' : widget.profile.values[f])};
  final _password = TextEditingController(), _code = TextEditingController();
  late final bool _isPhone = widget.row.fields.contains('phone'), _askPassword = _isPhone && widget.profile.hasPassword;
  bool _busy = false;

  /// Хэдэн код илгээсэн, кодоо бичих алхам
  int _sent = 0;
  bool _codeStep = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [..._values.values, _password, _code]) {
      c.dispose();
    }
    super.dispose();
  }

  String? _problem(Map<String, String> values, Map<String, String> changed) {
    if (_codeStep) return _code.text.isEmpty ? 'Кодоо бичнэ үү.' : null;
    if (_isPhone && values['phone']!.length != 8) return '8 оронтой дугаараа бичнэ үү.';
    if (values.values.any((v) => v.isEmpty)) return 'Шинэ утгаа бичнэ үү.';
    if (changed.isEmpty) return 'Шинэ утга одоогийнхтой ижил байна.';
    return _askPassword && _password.text.isEmpty ? 'Одоогийн нууц үгээ бичнэ үү.' : null;
  }

  Future<void> _go({bool resend = false}) async {
    if (_busy) return;
    final values = {for (final e in _values.entries) e.key: e.value.text.trim()};
    final changed = Map.of(values)..removeWhere((f, v) => v == (widget.profile.values[f] ?? ''));
    final error = resend ? null : _problem(values, changed);
    setState(() {
      _error = error;
      _busy = error == null;
    });
    if (error != null) return;
    final password = _askPassword ? _password.text : null, askCode = _isPhone && (!_codeStep || resend);
    String? problem;
    if (askCode) {
      try {
        await widget.sendCode(values['phone']!, password);
      } on ApiException catch (e) {
        problem = e.message;
      }
    } else {
      problem = await widget.send(changed, code: _isPhone ? _code.text : null, password: password);
    }
    if (!mounted) return;
    if (problem == null && !askCode) return Navigator.pop(context, true);
    setState(() {
      _busy = false;
      _error = problem;
      if (problem == null) {
        _codeStep = true;
        _sent++;
        _code.clear();
      }
    });
  }

  void _back() => setState(() {
    _codeStep = false;
    _error = null;
  });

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
              child: Text(_codeStep ? 'Код оруулах' : '${widget.row.label} засах', style: ts(24, weight: w800, height: 1.2, em: -0.02)),
            ),
          ),
          Transform.translate(offset: const Offset(12, 0), child: IconTap(Ic.close, 'Хаах', () => Navigator.pop(context))),
        ],
      ),
      const SizedBox(height: 6),
      if (_codeStep) ...[
        Text('${phoneText(_values['phone']!.text)} дугаарт код илгээлээ. Мессежээ шалгана уу.', style: ts(16, color: C.mute)),
        const SizedBox(height: 12),
        InputField(
          key: const ValueKey('code'),
          label: 'Код',
          hint: 'Мессежээр ирсэн код',
          controller: _code,
          keyboard: TextInputType.number,
          autofill: AutofillHints.oneTimeCode,
          formatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
          height: 54,
          gap: 6,
          onChanged: _typed,
          onDone: () => FocusScope.of(context).unfocus(),
        ),
        const SizedBox(height: 14),
      ] else
        ..._fields(),
      if (_error != null)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Semantics(
            liveRegion: true,
            child: Text(_error!, style: ts(16, color: C.error)),
          ),
        ),
      BigButton(
        _busy
            ? 'Илгээж байна…'
            : _isPhone && !_codeStep
            ? 'Код авах'
            : 'Илгээх',
        height: 56,
        busy: _busy,
        onTap: () => unawaited(_go()),
      ),
      if (_codeStep) ...[
        ResendCode(key: ValueKey(_sent), onTap: _busy ? null : () => unawaited(_go(resend: true))),
        Center(child: TextLink('Дугаараа засах', _busy ? null : _back)),
      ],
    ],
  );

  void _typed() => setState(() => _error = null);

  List<Widget> _fields() => [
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
    if (_askPassword) ...[
      PasswordField(label: 'Одоогийн нууц үг', controller: _password, onChanged: _typed, onDone: () => FocusScope.of(context).unfocus()),
      const SizedBox(height: 14),
    ],
    if (_isPhone) ...[
      _Note(
        widget.profile.hasPassword
            ? 'Шинэ дугаарт тань код илгээнэ. Холбоо зөвшөөрсний дараа та шинэ дугаараараа нэвтэрнэ.'
            : 'Шинэ дугаарт тань код илгээнэ.',
      ),
      const SizedBox(height: 14),
    ],
  ];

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
      _ => 'Шинэ дугаар',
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
      onChanged: _typed,
      onDone: () => FocusScope.of(context).unfocus(),
    );
  }
}
