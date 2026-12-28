import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'icons.dart';
import 'ui.dart';

typedef Photo = ({String name, Uint8List bytes});

/// Үнэмлэхийн бичиг уншигдах хэмжээнд багасгана: удаан сүлжээнд ч илгээгдэнэ
Future<Photo?> pickFromPhone(ImageSource source) async {
  final file = await ImagePicker().pickImage(source: source, maxWidth: 2000, maxHeight: 2000, imageQuality: 85, requestFullMetadata: false);
  return file == null ? null : (name: file.name, bytes: await file.readAsBytes());
}

@visibleForTesting
Future<Photo?> Function(ImageSource) pickPhoto = pickFromPhone;

const _maxBytes = 5 * 1024 * 1024;

/// Үнэмлэх, гэрчилгээний зураг: камер эсвэл сангаас, 5 MB хүртэл
class PhotoField extends StatelessWidget {
  final String label;
  final Photo? photo;
  final bool busy;

  /// Шинэ зураг, эсвэл яагаад болоогүй нь (өмнөх зураг хэвээр үлдэнэ)
  final void Function(Photo? photo, String? error) onPicked;
  const PhotoField({super.key, required this.label, required this.photo, required this.onPicked, this.busy = false});

  Future<void> _pick(BuildContext context) async {
    FocusScope.of(context).unfocus();
    // Вэб дээр камер байхгүй: файл сонгоно
    final source = kIsWeb ? ImageSource.gallery : await _askSource(context);
    if (source == null || !context.mounted) return;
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
    if (!context.mounted || (photo == null && error == null)) return;
    onPicked(photo, error);
  }

  Future<ImageSource?> _askSource(BuildContext context) => openSheet<ImageSource>(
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

  @override
  Widget build(BuildContext context) => CustomPaint(
    foregroundPainter: const _Dashes(),
    child: Tap(
      onTap: busy ? null : () => unawaited(_pick(context)),
      radius: 16,
      child: Container(
        constraints: const BoxConstraints(minHeight: 84),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        child: Row(
          children: [
            if (photo case final photo?)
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
                    label,
                    style: ts(17, weight: w700, color: C.blue),
                  ),
                  Text(photo == null ? 'Дарж зураг оруулна' : 'Зураг хавсаргасан', style: ts(15, color: C.mute)),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );

  static const _camera = AppIcon(Ic.camera, size: 30, color: C.blue);
}

/// "Илгээлээ"
class SentView extends StatelessWidget {
  final String text;
  const SentView(this.text, {super.key});

  @override
  Widget build(BuildContext context) => Padding(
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
        Text(text, textAlign: TextAlign.center, style: ts(17)),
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
