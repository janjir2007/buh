import 'dart:async';

import 'package:flutter/rendering.dart';
import 'package:material_ui/material_ui.dart';

import '../screens/login_screen.dart';
import '../state.dart';
import '../theme.dart';
import 'icons.dart';
import 'motion.dart';
import 'ui.dart';

/// Доод цэсний нэг таб. [flex] нь дизайны баганын харьцаа.
class NavTab {
  final Ic icon;
  final String label;
  final int flex;

  /// Дунд нь цухуйсан алтан дугуй
  final bool cup;
  const NavTab(this.icon, this.label, {this.flex = 1, this.cup = false});
}

/// Дараалал нь [AppState]-ийн табын дугаар
const fanTabs = [
  NavTab(Ic.ger, 'Нүүр', flex: 85),
  NavTab(Ic.bout, 'Барилдаан', flex: 120),
  NavTab(Ic.cup, 'Алтан цом', flex: 115, cup: true),
  NavTab(Ic.ticket, 'Тасалбар', flex: 110),
  NavTab(Ic.me, 'Би', flex: 95),
];

const bukhTabs = [NavTab(Ic.ger, 'Нүүр'), NavTab(Ic.agenda, 'Тэмцээн'), NavTab(Ic.me, 'Би')];

/// Хуудас бүрийн доод цэс: үзэгчийнх эсвэл бөхийнх. Дэд хуудсанд ирсэн таб нь идэвхтэй хэвээр.
class AppNav extends StatelessWidget {
  /// false: аль ч таб идэвхгүй (Цол мэдүүлэх)
  final bool active;

  /// Бөхийн дэд хуудас аль табынх вэ (Миний амжилт: "Би"). null бол ирсэн таб.
  final int? bukhTab;
  const AppNav({super.key, this.active = true, this.bukhTab});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context), bukh = state.bukh;
    return NavBar(
      tabs: bukh ? bukhTabs : fanTabs,
      tab: !active
          ? null
          : bukh
          ? bukhTab ?? state.bukhTab
          : state.tab,
      onTap: (i) => bukh ? _bukh(context, i) : unawaited(openFanTab(context, i)),
    );
  }

  void _bukh(BuildContext context, int tab) {
    Navigator.of(context).popUntil((r) => r.isFirst);
    AppScope.read(context).goBukhTab(tab);
  }
}

/// Үзэгчийн таб руу. "Би" нь зочноос эхлээд нэвтрэхийг асууна; болихоор нь байсан газартаа үлдэнэ.
Future<void> openFanTab(BuildContext context, int tab) async {
  final state = AppScope.read(context), navigator = Navigator.of(context);
  if (tab == AppState.meTab && !state.loggedIn && !await LoginScreen.open(context)) return;
  navigator.popUntil((r) => r.isFirst);
  // Бөх нэвтэрсэн бол бөхийн хэсэг нь нээгдсэн
  if (!state.bukh) state.goTab(tab);
}

/// Хөвөгч цагаан цэс. Улаан, хар хөх өнгө хэрэглэхгүй.
class NavBar extends StatelessWidget {
  final int? tab;
  final void Function(int) onTap;
  final List<NavTab> tabs;
  const NavBar({super.key, required this.tab, required this.onTap, required this.tabs});

  static const _cupTop = 22.0, _cupSize = 64.0;

  @override
  Widget build(BuildContext context) {
    final bar = SafeArea(
      top: false,
      child: Container(
        height: 74,
        margin: const EdgeInsets.fromLTRB(10, 0, 10, 12),
        padding: const EdgeInsets.symmetric(horizontal: 6),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(26),
          boxShadow: const [
            BoxShadow(color: C.soft, spreadRadius: 1),
            BoxShadow(color: Color(0x2410173A), offset: Offset(0, 8), blurRadius: 24),
          ],
        ),
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (i, t) in tabs.indexed)
                  Expanded(
                    flex: t.flex,
                    child: _Item(t, on: i == tab, onTap: () => onTap(i)),
                  ),
              ],
            ),
            if (tabs.any((t) => t.cup))
              const Positioned(
                left: 0,
                right: 0,
                top: -_cupTop,
                height: _cupSize,
                child: IgnorePointer(child: Center(child: _Cup())),
              ),
          ],
        ),
      ),
    );
    // Хуудас солигдоход цэс хөдлөхгүй, байрандаа үлдэнэ
    final fixed = Hero(tag: #navBar, transitionOnUserGestures: true, child: bar);
    return tabs.any((t) => t.cup) ? _CupReach(child: fixed) : fixed;
  }
}

class _Item extends StatelessWidget {
  final NavTab tab;
  final bool on;
  final VoidCallback onTap;
  const _Item(this.tab, {required this.on, required this.onTap});

  /// Нэрийн хоёр талын зай: зэргэлдээ хоёр нэр хэзээ ч шүргэлцэхгүй
  static const labelGap = 2.5;

  @override
  Widget build(BuildContext context) {
    final color = on ? C.ink : C.mute;
    return Tap(
      selected: on,
      onTap: onTap,
      radius: 20,
      press: 0.92,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 9),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            if (!tab.cup)
              PopWhen(
                on: on,
                child: Container(
                  width: 54,
                  height: 36,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: on ? C.paleGold : null, borderRadius: BorderRadius.circular(13)),
                  child: AppIcon(tab.icon, size: 30, color: color, fill: on ? C.gold : null),
                ),
              ),
            const SizedBox(height: 3),
            // 360 өргөнд, том үсэгтэй ч бүтэн багтана
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: labelGap),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  tab.label,
                  maxLines: 1,
                  textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.15),
                  style: ts(14, weight: on ? w700 : w500, color: color, height: 1.3),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Cup extends StatelessWidget {
  const _Cup();

  @override
  Widget build(BuildContext context) => Container(
    width: NavBar._cupSize,
    height: NavBar._cupSize,
    padding: const EdgeInsets.all(5),
    decoration: const BoxDecoration(
      color: Colors.white,
      shape: BoxShape.circle,
      boxShadow: [BoxShadow(color: Color(0x59C88C00), offset: Offset(0, 6), blurRadius: 14)],
    ),
    child: const Shine(
      child: ColoredBox(
        color: C.gold,
        child: Center(child: AppIcon(Ic.cup, size: 32)),
      ),
    ),
  );
}

/// Дугуйн цэснээс дээш цухуйсан хэсэгт дарахад доорх хуудас биш, Алтан цом дарагдана
class _CupReach extends SingleChildRenderObjectWidget {
  const _CupReach({required super.child});

  @override
  RenderObject createRenderObject(BuildContext context) => _RenderCupReach();
}

class _RenderCupReach extends RenderProxyBox {
  /// Цэсний дотор, дугуйн хэсэгт байх өндөр
  static const _inside = 24.0;

  @override
  bool hitTest(BoxHitTestResult result, {required Offset position}) {
    const r = NavBar._cupSize / 2;
    final above = position.dy < 0 && (position - Offset(size.width / 2, r - NavBar._cupTop)).distance <= r;
    return super.hitTest(result, position: above ? Offset(position.dx, _inside) : position);
  }
}
