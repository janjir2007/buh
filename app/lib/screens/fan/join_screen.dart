import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../labels.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/input_field.dart';
import '../../widgets/photo_field.dart';
import '../../widgets/select_field.dart';
import '../../widgets/ui.dart';
import '../../winner_watch.dart';

const _titles = [('Залуу бөх', null), ('Сумын цолтой', 'sum'), ('Аймгийн цолтой', 'aimag'), ('Улсын цолтой', 'uls')];

/// "Би бөх" хүсэлт (WrJoin): холбоо батласны дараа бөхийн хэсэг нээгдэнэ
class JoinScreen extends StatefulWidget {
  const JoinScreen({super.key});

  static Future<void> open(BuildContext context) =>
      Navigator.of(context).push<void>(MaterialPageRoute(settings: noInterrupt, builder: (_) => const JoinScreen()));

  @override
  State<JoinScreen> createState() => _JoinScreenState();
}

class _JoinScreenState extends State<JoinScreen> {
  final _name = TextEditingController();
  int? _aimag;
  int _title = 0;
  Photo? _photo;
  bool _tried = false, _busy = false, _sent = false;
  String? _error;

  String? get _nameProblem => _name.text.trim().isEmpty ? 'Овог, нэрээ бичнэ үү.' : null;
  String? get _aimagProblem => _aimag == null ? 'Аймгаа сонгоно уу.' : null;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (_busy) return;
    final photo = _photo;
    setState(() {
      _tried = true;
      _error = photo == null ? 'Зураг хавсаргана уу.' : null;
    });
    if (_nameProblem != null || _aimagProblem != null || photo == null) return;
    setState(() => _busy = true);
    try {
      final level = _titles[_title].$2;
      await AppScope.read(context).api.upload(
        '/me/role-request',
        {'name': _name.text.trim(), 'aimag': aimags[_aimag!], 'titleLevel': ?level},
        filename: photo.name,
        image: photo.bytes,
      );
      if (mounted) setState(() => _sent = true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: lightIcons,
    child: Scaffold(
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ColoredBox(
            color: C.red,
            child: SafeArea(
              bottom: false,
              child: Container(
                constraints: const BoxConstraints(minHeight: 64),
                padding: const EdgeInsets.fromLTRB(8, 0, 20, 0),
                child: Row(
                  children: [
                    IconTap(Ic.back, 'Буцах', () => Navigator.pop(context), color: Colors.white),
                    Expanded(
                      child: Semantics(
                        header: true,
                        child: Text(
                          'Би бөх',
                          style: ts(26, weight: w800, height: 1.2, em: -0.02, color: Colors.white),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          Expanded(
            child: SafeArea(
              top: false,
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(20),
                child: _sent ? const SentView('Зөвшөөрсний дараа мэдэгдэл ирнэ. Тэр хүртэл үзэгчийн хэсгийг ашиглаарай.') : _form(),
              ),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _form() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('Холбоо таныг мөн эсэхийг шалгаад бөхийн хэсгийг нээнэ.', style: ts(17)),
      const SizedBox(height: 16),
      InputField(
        label: 'Овог, нэр',
        hint: 'Овог, нэрээ бичнэ үү',
        controller: _name,
        error: _tried ? _nameProblem : null,
        capitalize: TextCapitalization.words,
        formatters: [LengthLimitingTextInputFormatter(100)],
        height: 54,
        gap: 6,
        onChanged: () => setState(() {}),
        onDone: () => FocusScope.of(context).unfocus(),
      ),
      const SizedBox(height: 16),
      SelectField(
        label: 'Аймаг',
        options: aimags,
        index: _aimag,
        hint: 'Аймгаа сонгоно уу',
        error: _tried && _aimagProblem != null,
        onPick: (i) => setState(() => _aimag = i),
      ),
      FieldError(_tried ? _aimagProblem : null),
      const SizedBox(height: 16),
      SelectField(
        label: 'Одоогийн цол',
        options: [for (final (label, _) in _titles) label],
        index: _title,
        onPick: (i) => setState(() => _title = i),
      ),
      const SizedBox(height: 18),
      PhotoField(
        label: 'Бөхийн үнэмлэхийн зураг',
        photo: _photo,
        busy: _busy,
        onPicked: (photo, error) => setState(() {
          _photo = photo ?? _photo;
          _error = error;
        }),
      ),
      Container(
        constraints: const BoxConstraints(minHeight: 24),
        margin: const EdgeInsets.only(top: 8, bottom: 4),
        child: _error == null
            ? null
            : Semantics(
                liveRegion: true,
                child: Text(_error!, style: ts(15, color: C.error)),
              ),
      ),
      BigButton(_busy ? 'Илгээж байна…' : 'Хүсэлт илгээх', height: 56, busy: _busy, onTap: _send),
    ],
  );
}
