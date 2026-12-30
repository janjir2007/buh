import 'package:material_ui/material_ui.dart';

/// Бөхийн зургийн хүрээ. Чимэглэл нэмэх бол зөвхөн энд: бүх дэлгэцийн зураг үүгээр дамжина.
class PhotoRing extends StatelessWidget {
  final double size, width;

  /// null: хүрээгүй
  final Color? color;
  final Widget child;
  const PhotoRing({super.key, required this.size, required this.child, this.color, this.width = 3});

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    padding: EdgeInsets.all(color == null ? 0 : width),
    decoration: BoxDecoration(shape: BoxShape.circle, color: color),
    child: ClipOval(child: child),
  );
}
