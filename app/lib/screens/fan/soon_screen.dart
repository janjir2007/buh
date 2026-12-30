import 'package:material_ui/material_ui.dart';

import '../../theme.dart';
import '../../widgets/icons.dart';

/// Алтан цом, Тасалбар: дараагийн алхмуудад бүтээх хүртэлх түр хуудас. Зохиомол мэдээлэл харуулахгүй.
class SoonScreen extends StatelessWidget {
  final String title;
  final Ic icon;
  const SoonScreen(this.title, this.icon, {super.key});

  @override
  Widget build(BuildContext context) => SafeArea(
    bottom: false,
    child: ListView(
      padding: const EdgeInsets.fromLTRB(20, 10, 20, 32),
      children: [
        Container(
          constraints: const BoxConstraints(minHeight: 48),
          alignment: Alignment.centerLeft,
          child: Semantics(
            header: true,
            child: Text(title, style: ts(26, weight: w800, height: 1.15, em: -0.02)),
          ),
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 36),
          decoration: BoxDecoration(color: C.paleGold, borderRadius: BorderRadius.circular(22)),
          child: Column(
            children: [
              AppIcon(icon, size: 56, fill: C.gold),
              const SizedBox(height: 14),
              Text(
                'Удахгүй нээгдэнэ',
                textAlign: TextAlign.center,
                style: ts(21, weight: w700, height: 1.2, em: -0.01),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}
