import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// Алтан хээ
class Ornament extends StatelessWidget {
  const Ornament({super.key});

  @override
  Widget build(BuildContext context) => const SizedBox(
    height: 22,
    child: ClipRect(
      child: ColoredBox(
        color: C.gold,
        child: CustomPaint(painter: _OrnamentPainter(), size: Size.infinite),
      ),
    ),
  );
}

class _OrnamentPainter extends CustomPainter {
  const _OrnamentPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path();
    // M0 18H21V4H5V13H15V9 M21 18H26, 26 тутам давтана
    for (var i = 0; i < max(1, size.width / 26).ceil(); i++) {
      final x = i * 26.0;
      path
        ..moveTo(x, 18)
        ..lineTo(x + 21, 18)
        ..lineTo(x + 21, 4)
        ..lineTo(x + 5, 4)
        ..lineTo(x + 5, 13)
        ..lineTo(x + 15, 13)
        ..lineTo(x + 15, 9)
        ..moveTo(x + 21, 18)
        ..lineTo(x + 26, 18);
    }
    canvas.drawPath(
      path,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = C.ink,
    );
  }

  @override
  bool shouldRepaint(_OrnamentPainter oldDelegate) => false;
}
