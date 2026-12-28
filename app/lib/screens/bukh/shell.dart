import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../state.dart';
import '../../theme.dart';
import '../../widgets/nav_bar.dart';
import '../../widgets/ui.dart';
import 'home_screen.dart';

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
              // Тэмцээн, Би хоёрын бүтэн дэлгэц дараагийн алхамд
              const _Page('Тэмцээн', [NoteBox('Удахгүй', text: 'Тэмцээний бүртгэл энд гарна. Одоогоор Нүүрнээс бүртгүүлнэ үү.', color: C.paleBlue)]),
              _Page('Миний мэдээлэл', [
                const NoteBox('Удахгүй', text: 'Таны мэдээлэл, амжилт, цол энд гарна.', color: C.paleBlue),
                const SizedBox(height: 14),
                BigButton('Үзэгчийн хэсэг рүү', color: C.blue, height: 56, onTap: state.leaveBukh),
              ]),
            ],
          ),
          bottomNavigationBar: NavBar(tab: tab, tabs: bukhTabs, onTap: state.goBukhTab),
        ),
      ),
    );
  }
}

class _Page extends StatelessWidget {
  final String title;
  final List<Widget> children;
  const _Page(this.title, this.children);

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Container(
        color: C.red,
        padding: EdgeInsets.fromLTRB(20, 14 + MediaQuery.paddingOf(context).top, 20, 14),
        child: Semantics(
          header: true,
          child: Text(
            title,
            style: ts(26, weight: w800, height: 1.4, em: -0.02, color: Colors.white),
          ),
        ),
      ),
      Expanded(
        child: ListView(padding: const EdgeInsets.all(20), children: children),
      ),
    ],
  );
}
