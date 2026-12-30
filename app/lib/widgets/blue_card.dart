import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// Нүүрний хөх картын дэвсгэр. Чимэглэл нэмэх бол зөвхөн энд, агуулга нь matches.dart → LiveCard.
class BlueCard extends StatelessWidget {
  final Widget child;
  const BlueCard({super.key, required this.child});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(16, 18, 16, 16),
    decoration: BoxDecoration(color: C.blue, borderRadius: BorderRadius.circular(22)),
    child: child,
  );
}
