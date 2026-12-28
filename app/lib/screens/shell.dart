import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../state.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/ui.dart';
import 'fan/home_screen.dart';

const _tabs = [(Ic.home, 'Нүүр'), (Ic.play, 'Барилдаан'), (Ic.person, 'Бөхчүүд'), (Ic.podium, 'Чансаа')];

class Shell extends StatelessWidget {
  const Shell({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return PopScope(
      // Android-ийн буцах товч: эхлээд Нүүр рүү
      canPop: state.tab == AppState.homeTab,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) state.goTab(AppState.homeTab);
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: darkIcons,
        child: Scaffold(
          body: SafeArea(
            bottom: false,
            child: IndexedStack(
              index: state.tab,
              children: [
                HomeScreen(active: state.tab == AppState.homeTab),
                for (final (_, label) in _tabs.skip(1)) SoonView(label),
              ],
            ),
          ),
          bottomNavigationBar: _NavBar(tab: state.tab, onTap: state.goTab),
        ),
      ),
    );
  }
}

class _NavBar extends StatelessWidget {
  final int tab;
  final void Function(int) onTap;
  const _NavBar({required this.tab, required this.onTap});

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

/// Дараагийн алхамд хийгдэх таб
class SoonView extends StatelessWidget {
  final String title;
  const SoonView(this.title, {super.key});

  @override
  Widget build(BuildContext context) => Center(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(title, style: ts(26, weight: w800, height: 1.15, em: -0.02)),
        const SizedBox(height: 6),
        Text('Удахгүй', style: ts(17, color: C.mute)),
      ],
    ),
  );
}
