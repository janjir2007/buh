import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../poller.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/nav_bar.dart';
import 'altan/altan_screen.dart';
import 'fan/home_screen.dart';
import 'fan/matches_screen.dart';
import 'fan/me_screen.dart';
import 'fan/soon_screen.dart';

/// Нүүр, Барилдааны нийтлэг тойм. Амьд тэмцээн 5 секунд тутам; тэмцээнгүй үед зөвхөн эхэлснийг нь мэдэхэд хангалттай.
Poller<HomeData> homePoller(AppState state) => Poller<HomeData>(
  state.loadHome,
  every: (d) => d != null && (d.live == null || d.live!.status == 'finished') ? const Duration(seconds: 30) : const Duration(seconds: 5),
);

class Shell extends StatefulWidget {
  const Shell({super.key});

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  // Нүүр, Барилдаан хоёр нэг тоймыг хэрэглэнэ: таб солиход дэлгэц хоосрохгүй, давхар ачаалахгүй.
  late final _home = homePoller(AppScope.read(context));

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
        value: matches || state.tab == AppState.meTab ? lightIcons : darkIcons,
        child: Scaffold(
          body: IndexedStack(
            index: state.tab,
            children: [
              for (final (i, page) in [
                SafeArea(bottom: false, child: HomeScreen(_home)),
                MatchesScreen(_home, active: front && matches),
                AltanScreen(active: front && state.tab == AppState.cupTab),
                const SoonScreen('Тасалбар', Ic.ticket),
                // Хүн бүрд шинээр: өмнөх хүний мэдээлэл үлдэхгүй
                if (state.loggedIn) MeScreen(key: ValueKey(state.api.token), active: state.tab == AppState.meTab) else const SizedBox.shrink(),
              ].indexed)
                // Харагдахгүй таб дээр анимаци, барилдааны цаг зогсоно
                TickerMode(enabled: i == state.tab, child: page),
            ],
          ),
          bottomNavigationBar: const AppNav(),
        ),
      ),
    );
  }
}
