import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../labels.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/input_field.dart';
import '../../widgets/select_field.dart';
import '../../widgets/ui.dart';
import '../../winner_watch.dart';

typedef Photo = ({String name, Uint8List bytes});

/// Үнэмлэхийн бичиг уншигдах хэмжээнд багасгана: удаан сүлжээнд ч илгээгдэнэ
Future<Photo?> pickFromPhone(ImageSource source) async {
  final file = await ImagePicker().pickImage(source: source, maxWidth: 2000, maxHeight: 2000, imageQuality: 85, requestFullMetadata: false);
  return file == null ? null : (name: file.name, bytes: await file.readAsBytes());
}

@visibleForTesting
Future<Photo?> Function(ImageSource) pickPhoto = pickFromPhone;

const _maxBytes = 5 * 1024 * 1024;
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

  Future<void> _pick() async {
    FocusScope.of(context).unfocus();
    // Вэб дээр камер байхгүй: файл сонгоно
    final source = kIsWeb ? ImageSource.gallery : await _askSource();
    if (source == null || !mounted) return;
    String? error;
    Photo? photo;
    try {
      photo = await pickPhoto(source);
      if (photo != null && photo.bytes.length > _maxBytes) {
        photo = null;
        error = 'Зураг 5 MB-аас бага байх ёстой.';
      }
    } on PlatformException catch (e) {
      error = e.code.contains('denied')
          ? 'Камер, зургийн санд хандахыг утасныхаа тохиргооноос зөвшөөрнө үү.'
          : 'Зургийг нээж чадсангүй. Дахин оролдоно уу.';
    }
    if (!mounted || (photo == null && error == null)) return;
    setState(() {
      _photo = photo ?? _photo;
      _error = error;
    });
  }

  Future<ImageSource?> _askSource() => openSheet<ImageSource>(
    context,
    padding: const EdgeInsets.fromLTRB(24, 26, 24, 20),
    builder: (context) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        BigButton('Зураг авах', color: C.blue, height: 56, onTap: () => Navigator.pop(context, ImageSource.camera)),
        const SizedBox(height: 10),
        BigButton(
          'Зургийн сангаас сонгох',
          color: C.paleBlue,
          textColor: C.ink,
          height: 56,
          onTap: () => Navigator.pop(context, ImageSource.gallery),
        ),
      ],
    ),
  );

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
              child: SingleChildScrollView(padding: const EdgeInsets.all(20), child: _sent ? _done() : _form()),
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
      _photoBox(),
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

  Widget _photoBox() => CustomPaint(
    foregroundPainter: const _Dashes(),
    child: Tap(
      onTap: _busy ? null : () => unawaited(_pick()),
      radius: 16,
      child: Container(
        constraints: const BoxConstraints(minHeight: 84),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        child: Row(
          children: [
            if (_photo case final photo?)
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: Image.memory(photo.bytes, width: 56, height: 56, cacheWidth: 168, fit: BoxFit.cover, errorBuilder: (_, _, _) => _camera),
              )
            else
              _camera,
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Бөхийн үнэмлэхийн зураг',
                    style: ts(17, weight: w700, color: C.blue),
                  ),
                  Text(_photo == null ? 'Дарж зураг оруулна' : 'Зураг хавсаргасан', style: ts(15, color: C.mute)),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );

  static const _camera = AppIcon(Ic.camera, size: 30, color: C.blue);

  Widget _done() => Padding(
    padding: const EdgeInsets.fromLTRB(10, 60, 10, 60),
    child: Column(
      children: [
        Container(
          width: 92,
          height: 92,
          alignment: Alignment.center,
          decoration: const BoxDecoration(color: C.blue, shape: BoxShape.circle),
          child: const AppIcon(Ic.check, size: 48, color: Colors.white),
        ),
        const SizedBox(height: 20),
        Semantics(
          header: true,
          liveRegion: true,
          child: Text('Илгээлээ', style: ts(27, weight: w800, em: -0.02)),
        ),
        const SizedBox(height: 6),
        Text('Зөвшөөрсний дараа мэдэгдэл ирнэ. Тэр хүртэл үзэгчийн хэсгийг ашиглаарай.', textAlign: TextAlign.center, style: ts(17)),
        const SizedBox(height: 24),
        BigButton('Ойлголоо', color: C.blue, height: 56, onTap: () => Navigator.pop(context)),
      ],
    ),
  );
}

/// CSS: border 2px dashed, радиус 16
class _Dashes extends CustomPainter {
  const _Dashes();

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..color = C.blue;
    final path = Path()..addRRect(RRect.fromRectAndRadius((Offset.zero & size).deflate(1), const Radius.circular(15)));
    for (final line in path.computeMetrics()) {
      for (var at = 0.0; at < line.length; at += 8) {
        canvas.drawPath(line.extractPath(at, at + 5), paint);
      }
    }
  }

  @override
  bool shouldRepaint(_Dashes oldDelegate) => false;
}
