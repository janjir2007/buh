import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../labels.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/motion.dart';
import '../../widgets/ornament.dart';
import '../../widgets/ui.dart';
import '../../winner_watch.dart';

/// Дагасан бөх яллаа (дизайн: Winner). Хэзээ гарахыг [WinnerWatch] шийднэ.
class WinnerScreen extends StatelessWidget {
  final WinView view;
  final VoidCallback onNext;
  const WinnerScreen(this.view, {super.key, required this.onNext});

  static Route<void> route(WinView view, {required bool still, required VoidCallback onNext}) => PageRouteBuilder(
    transitionDuration: still ? Duration.zero : const Duration(milliseconds: 200),
    reverseTransitionDuration: still ? Duration.zero : const Duration(milliseconds: 200),
    pageBuilder: (_, _, _) => WinnerScreen(view, onNext: onNext),
    transitionsBuilder: (_, animation, _, child) => FadeTransition(opacity: animation, child: child),
  );

  // нэг дэх, дөрөв дэх, ес дэх; бусад нь дахь
  static String _nth(int n) => '$n ${const {1, 4, 9}.contains(n % 10) ? 'дэх' : 'дахь'}';

  @override
  Widget build(BuildContext context) {
    final WinView(:wrestler, :win) = view;
    Text line(String text, double size, {FontWeight weight = FontWeight.w400, double height = 1.45}) => Text(
      text,
      textAlign: TextAlign.center,
      style: ts(size, weight: weight, height: height, color: Colors.white),
    );
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: lightIcons,
      child: Scaffold(
        backgroundColor: C.red,
        body: Stage(
          child: Stack(
            children: [
              const Positioned.fill(child: Confetti()),
              SafeArea(
                child: Column(
                  children: [
                    const Ornament(),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
                      child: Align(
                        alignment: Alignment.centerRight,
                        child: IconTap(Ic.close, 'Хаах', () => Navigator.of(context).pop(), color: Colors.white),
                      ),
                    ),
                    Expanded(
                      child: LayoutBuilder(
                        builder: (context, box) {
                          // Зураг дизайнд 270. Намхан утсанд бичвэр, доод товчны өмнөх зай багтахаар багасна.
                          final text = 250 * MediaQuery.textScalerOf(context).scale(1);
                          return SingleChildScrollView(
                            padding: const EdgeInsets.fromLTRB(24, 0, 24, 6),
                            child: ConstrainedBox(
                              constraints: BoxConstraints(minHeight: box.maxHeight - 6),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Pop(
                                    from: 0.7,
                                    delay: 0,
                                    ms: 300,
                                    child: Avatar(wrestler, size: (box.maxHeight - 6 - text).clamp(120, 270), ring: C.gold, ringWidth: 8),
                                  ),
                                  const SizedBox(height: 22),
                                  line(wrestler.name, 24, weight: w700, height: 1.2),
                                  const SizedBox(height: 2),
                                  FittedBox(
                                    fit: BoxFit.scaleDown,
                                    child: Semantics(
                                      header: true,
                                      child: Pop.big(
                                        child: Text(
                                          win.last ? 'Түрүүллээ!' : 'Яллаа!',
                                          style: ts(64, weight: w800, height: 1.05, em: -0.03, color: Colors.white),
                                        ),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  line(win.last ? 'Тэмцээний түрүү бөх боллоо' : '${win.round + 1}-р даваанд гарлаа', 17),
                                  const SizedBox(height: 22),
                                  Container(
                                    padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 18),
                                    decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14)),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        const AppIcon(Ic.check, size: 18),
                                        const SizedBox(width: 10),
                                        Flexible(
                                          child: Text(
                                            '${sinceText(win.onlyToday)} ${_nth(win.count)} ялалт',
                                            style: ts(17, weight: w600, color: C.ink),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                      child: Column(
                        children: [
                          BigButton(win.last ? 'Тэмцээний дүн' : 'Дараагийн барилдаан', onTap: onNext, color: C.gold, textColor: C.ink, height: 56),
                          const DemoNote(color: Colors.white, align: TextAlign.center),
                        ],
                      ),
                    ),
                    const Ornament(),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
