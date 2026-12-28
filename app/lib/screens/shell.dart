import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../poller.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/nav_bar.dart';
import 'fan/home_screen.dart';
import 'fan/matches_screen.dart';
import 'fan/wrestlers_screen.dart';

class Shell extends StatefulWidget {
  const Shell({super.key});

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  // Нүүр, Барилдаан хоёр нэг тоймыг хэрэглэнэ: таб солиход дэлгэц хоосрохгүй, давхар ачаалахгүй.
  // Амьд тэмцээн 5 секунд тутам; тэмцээнгүй үед зөвхөн эхэлснийг нь мэдэхэд хангалттай.
  late final _home = Poller<HomeData>(
    AppScope.read(context).loadHome,
    every: (d) => d != null && (d.live == null || d.live!.status == 'finished') ? const Duration(seconds: 30) : const Duration(seconds: 5),
  );

  @override
  void dispose() {
    _home.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final front = ModalRoute.isCurrentOf(context) ?? true;
    final matches = state.tab == AppState.matchesTab;
    _home.visible = front && (matches || state.tab == AppState.homeTab);
    return PopScope(
      // Android-ийн буцах товч: эхлээд Нүүр рүү
      canPop: state.tab == AppState.homeTab,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) state.goTab(AppState.homeTab);
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: matches ? lightIcons : darkIcons,
        child: Scaffold(
          body: IndexedStack(
            index: state.tab,
            children: [
              for (final (i, page) in [
                SafeArea(bottom: false, child: HomeScreen(_home)),
                MatchesScreen(_home, active: front && matches),
                SafeArea(bottom: false, child: WrestlersScreen(active: state.tab == AppState.wrestlersTab)),
                const SoonView('Чансаа'),
              ].indexed)
                // Харагдахгүй таб дээр анимаци, барилдааны цаг зогсоно
                TickerMode(enabled: i == state.tab, child: page),
            ],
          ),
          bottomNavigationBar: NavBar(tab: state.tab, onTap: state.goTab),
        ),
      ),
    );
  }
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
