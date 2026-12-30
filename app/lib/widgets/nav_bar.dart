import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'icons.dart';
import 'ui.dart';

const fanTabs = [(Ic.home, 'Нүүр'), (Ic.play, 'Барилдаан'), (Ic.person, 'Бөхчүүд'), (Ic.podium, 'Чансаа')];

const bukhTabs = [(Ic.home, 'Нүүр'), (Ic.calendar, 'Тэмцээн'), (Ic.person, 'Би')];

/// Доод цэс: үзэгчийн эсвэл бөхийн хэсгийнх
class NavBar extends StatelessWidget {
  /// null: аль ч табын хуудас биш (Миний хуудас)
  final int? tab;
  final void Function(int) onTap;
  final List<(Ic, String)> tabs;
  const NavBar({super.key, required this.tab, required this.onTap, this.tabs = fanTabs});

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
            for (final (i, (icon, label)) in tabs.indexed)
              Expanded(
                child: Tap(
                  selected: i == tab,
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
          ],
        ),
      ),
    ),
  );
}
