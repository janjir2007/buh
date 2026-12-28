import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../state.dart';
import '../../theme.dart';
import '../../widgets/nav_bar.dart';
import 'home_screen.dart';
import 'profile_screen.dart';
import 'signup_screen.dart';

/// Баталгаажсан бөхийн хэсэг: Нүүр, Тэмцээн, Би
class BukhShell extends StatelessWidget {
  const BukhShell({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context), tab = state.bukhTab;
    return PopScope(
      canPop: tab == 0,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) state.goBukhTab(0);
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: tab == 0 ? darkIcons : lightIcons,
        child: Scaffold(
          body: IndexedStack(
            index: tab,
            children: [
              TickerMode(
                enabled: tab == 0,
                child: BukhHomeScreen(active: tab == 0),
              ),
              TickerMode(
                enabled: tab == 1,
                child: SignupScreen(active: tab == 1),
              ),
              TickerMode(
                enabled: tab == 2,
                child: ProfileScreen(active: tab == 2),
              ),
            ],
          ),
          bottomNavigationBar: NavBar(tab: tab, tabs: bukhTabs, onTap: state.goBukhTab),
        ),
      ),
    );
  }
}
