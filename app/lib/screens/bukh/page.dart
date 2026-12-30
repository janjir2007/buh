import 'package:material_ui/material_ui.dart';

import '../../poller.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/motion.dart';
import '../../widgets/ui.dart';

/// Бөхийн хэсгийн улаан толгой
class RedHeader extends StatelessWidget {
  final String title;
  final VoidCallback? onBack;
  const RedHeader(this.title, {super.key, this.onBack});

  @override
  Widget build(BuildContext context) => Container(
    color: C.red,
    constraints: BoxConstraints(minHeight: 64 + MediaQuery.paddingOf(context).top),
    padding: EdgeInsets.fromLTRB(onBack == null ? 20 : 8, MediaQuery.paddingOf(context).top, 20, 0),
    child: Row(
      children: [
        if (onBack != null) IconTap(Ic.back, 'Буцах', onBack!, color: Colors.white),
        Expanded(
          child: Semantics(
            header: true,
            child: Text(
              title,
              style: ts(26, weight: w800, height: 1.2, em: -0.02, color: Colors.white),
            ),
          ),
        ),
      ],
    ),
  );
}

/// Улаан толгойтой, өөрөө шинэчлэгддэг хуудас: ачаалж байна, интернэтгүй, хуучин мэдээлэлтэй төлвүүдтэй
class BukhPage<T> extends StatelessWidget {
  final String title;
  final Poller<T> page;
  final List<Widget> Function(T) builder;
  final VoidCallback? onBack;

  /// Ачаалж чадаагүй үед ч хэрэгтэй товч
  final Widget? always;
  const BukhPage(this.title, this.page, {super.key, required this.builder, this.onBack, this.always});

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      RedHeader(title, onBack: onBack),
      Expanded(
        child: ListenableBuilder(
          listenable: page,
          builder: (context, _) {
            final data = page.data;
            if (data != null) {
              return RefreshIndicator(
                onRefresh: page.refresh,
                child: Stage(
                  child: ListView(
                    padding: const EdgeInsets.all(20),
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: [
                      StaleLine(page.error),
                      ...rising(builder(data)),
                      ?always,
                      const Align(alignment: Alignment.centerLeft, child: DemoNote(top: 14)),
                    ],
                  ),
                ),
              );
            }
            return Column(
              children: [
                Expanded(
                  child: page.error == null ? const LoadingView() : ErrorView(error: page.error!, onRetry: page.refresh),
                ),
                if (always != null) Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 20), child: always),
              ],
            );
          },
        ),
      ),
    ],
  );
}
