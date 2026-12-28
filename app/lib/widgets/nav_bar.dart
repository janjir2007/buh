import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'icons.dart';
import 'ui.dart';

const _tabs = [(Ic.home, 'Нүүр'), (Ic.play, 'Барилдаан'), (Ic.person, 'Бөхчүүд'), (Ic.podium, 'Чансаа')];

/// Үзэгчийн хэсгийн доод цэс
class NavBar extends StatelessWidget {
  /// null: аль ч табын хуудас биш (Миний хуудас)
  final int? tab;
  final void Function(int) onTap;
  const NavBar({super.key, required this.tab, required this.onTap});

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: Colors.white,
      border: Border(top: BorderSide(color: C.line)),
    ),
    child: SafeArea(
      top: false,
      child: SizedBox(
        height: 75,
        child: Row(
          children: [
            for (final (i, (icon, label)) in _tabs.indexed)
              Expanded(
                child: Semantics(
                  selected: i == tab,
                  child: Tap(
                    onTap: () => onTap(i),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        AppIcon(icon, color: i == tab ? C.red : C.mute),
                        const SizedBox(height: 3),
                        // 360 өргөнд, том үсэгтэй ч бүтэн багтана
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 2),
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Text(
                              label,
                              maxLines: 1,
                              style: ts(14, weight: w600, color: i == tab ? C.red : C.mute),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    ),
  );
}
