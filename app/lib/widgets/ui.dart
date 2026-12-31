import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../config.dart';
import '../models.dart';
import '../paged.dart';
import '../state.dart';
import '../theme.dart';
import 'icons.dart';
import 'motion.dart';
import 'photo_ring.dart';

/// Бөхийг эхлээд зургаар нь таниулна. Зураггүй, ачаалагдаагүй бол саарал дүрс.
class Avatar extends StatelessWidget {
  final WrestlerCard? wrestler;
  final double size, ringWidth;
  final Color? ring;
  final bool faded;
  const Avatar(this.wrestler, {super.key, required this.size, this.ring, this.ringWidth = 3, this.faded = false});

  @override
  Widget build(BuildContext context) {
    final url = AppScope.read(context).api.photoUrl(wrestler?.photo);
    const empty = ColoredBox(
      color: Color(0xFFD9DDEC),
      child: CustomPaint(size: Size.infinite, painter: _Figure()),
    );
    Widget image = url == null
        ? empty
        : Image.network(
            url,
            fit: BoxFit.cover,
            width: size,
            height: size,
            gaplessPlayback: true,
            excludeFromSemantics: true,
            errorBuilder: (_, _, _) => empty,
            frameBuilder: (_, child, frame, sync) => frame == null && !sync ? empty : child,
          );
    if (faded) {
      // CSS: grayscale(1) opacity(.55)
      image = Opacity(
        opacity: 0.55,
        child: ColorFiltered(
          colorFilter: const ColorFilter.matrix([
            0.2126, 0.7152, 0.0722, 0, 0, //
            0.2126, 0.7152, 0.0722, 0, 0, //
            0.2126, 0.7152, 0.0722, 0, 0, //
            0, 0, 0, 1, 0,
          ]),
          child: image,
        ),
      );
    }
    return PhotoRing(size: size, color: ring, width: ringWidth, child: image);
  }
}

class _Figure extends CustomPainter {
  const _Figure();
  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 100, size.height / 100);
    final p = Paint()..color = const Color(0xFF8A91AE);
    canvas.drawCircle(const Offset(50, 40), 18, p);
    canvas.drawPath(
      Path()
        ..moveTo(12, 100)
        ..cubicTo(14, 74, 30, 64, 50, 64)
        ..cubicTo(70, 64, 86, 74, 88, 100)
        ..close(),
      p,
    );
  }

  @override
  bool shouldRepaint(_Figure oldDelegate) => false;
}

/// Дарах талбай: дугуй булантай, хүрэхэд бүдэг долгионтой
class Tap extends StatelessWidget {
  final VoidCallback? onTap;
  final Widget child;
  final Color color;
  final double radius;
  final String? label;

  /// Дэлгэц уншигчид. Гаднаас Semantics-ээр бүү ороо: төлөв нь товчноосоо салж уншигдана.
  final bool? toggled, selected, expanded;

  /// Гадуурх хүрээ, сүүдэр: дарахад товчтойгоо хамт жижгэрнэ
  final BoxDecoration? frame;

  /// Дарж байх үеийн хэмжээ
  final double press;
  const Tap({
    super.key,
    required this.onTap,
    required this.child,
    this.color = Colors.transparent,
    this.radius = 0,
    this.label,
    this.toggled,
    this.selected,
    this.expanded,
    this.frame,
    this.press = 0.97,
  });

  @override
  Widget build(BuildContext context) => Press(
    on: onTap != null,
    scale: press,
    child: frame == null ? _button : DecoratedBox(decoration: frame!, child: _button),
  );

  Widget get _button => Semantics(
    container: true, // хажуугийн бичигтэй нийлж уншигдахгүй
    button: true,
    enabled: onTap != null,
    toggled: toggled,
    selected: selected,
    expanded: expanded,
    label: label,
    child: Material(
      color: color,
      borderRadius: BorderRadius.circular(radius),
      clipBehavior: radius > 0 ? Clip.antiAlias : Clip.none,
      child: InkWell(onTap: onTap, child: child),
    ),
  );
}

/// Зөвхөн дүрстэй товч (Буцах, Хаах). Хажуугийн бичигтэй нийлж уншигдахгүй.
class IconTap extends StatelessWidget {
  final Ic icon;
  final String label;
  final VoidCallback onTap;
  final Color color;
  const IconTap(this.icon, this.label, this.onTap, {super.key, this.color = C.ink});

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    child: Tap(
      onTap: onTap,
      radius: 24,
      label: label,
      child: SizedBox(
        width: 48,
        height: 48,
        child: Center(child: AppIcon(icon, color: color)),
      ),
    ),
  );
}

/// Том товч. Улаан нь дэлгэцийн ганц гол үйлдэл.
class BigButton extends StatelessWidget {
  final String text;
  final VoidCallback? onTap;
  final Color color, textColor;
  final double height;
  final bool busy;
  final bool? toggled;
  const BigButton(
    this.text, {
    super.key,
    required this.onTap,
    this.color = C.red,
    this.textColor = Colors.white,
    this.height = 52,
    this.busy = false,
    this.toggled,
  });

  @override
  Widget build(BuildContext context) {
    return Tap(
      toggled: toggled,
      onTap: busy ? null : onTap,
      color: color,
      radius: 14,
      child: ConstrainedBox(
        constraints: BoxConstraints(minHeight: height, minWidth: double.infinity),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Center(
            heightFactor: 1,
            child: Text(
              text,
              textAlign: TextAlign.center,
              style: ts(18, weight: w700, color: textColor, height: 1.3),
            ),
          ),
        ),
      ),
    );
  }
}

/// Бөхийн нэр, аймаг: нэг мөрөнд. Багтахгүй бол мөр дундуур таслахгүй, жижигрүүлнэ.
class OneLine extends StatelessWidget {
  final String text;
  final TextStyle style;
  final Alignment align;
  const OneLine(this.text, {super.key, required this.style, this.align = Alignment.center});

  @override
  Widget build(BuildContext context) => FittedBox(
    fit: BoxFit.scaleDown,
    alignment: align,
    child: Text(text, maxLines: 1, softWrap: false, style: style),
  );
}

/// Хоёр хэсгийн сэлгүүр: Одоо/Дүн (хөх толгой дээр), Амжилт/Намтар
class Segmented extends StatelessWidget {
  final List<String> labels;
  final int index;
  final void Function(int) onTap;
  final bool onBlue;
  const Segmented({super.key, required this.labels, required this.index, required this.onTap, this.onBlue = false});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(3),
    decoration: BoxDecoration(color: onBlue ? C.darkBlue : C.soft, borderRadius: BorderRadius.circular(15)),
    child: Row(
      children: [
        for (final (i, label) in labels.indexed) ...[
          if (i > 0) const SizedBox(width: 4),
          Expanded(
            child: Tap(
              selected: i == index,
              onTap: () => onTap(i),
              radius: 11,
              color: i == index ? Colors.white : Colors.transparent,
              child: Container(
                constraints: const BoxConstraints(minHeight: 48),
                padding: const EdgeInsets.symmetric(horizontal: 6),
                child: Center(
                  child: OneLine(
                    label,
                    style: ts(
                      16,
                      weight: w700,
                      color: i == index
                          ? C.blue
                          : onBlue
                          ? Colors.white
                          : C.ink,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ],
    ),
  );
}

class SectionHead extends StatelessWidget {
  final String title;
  final String? link;
  final VoidCallback? onLink;
  const SectionHead(this.title, {super.key, this.link, this.onLink});

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: const BoxConstraints(minHeight: 44),
    child: Row(
      children: [
        Expanded(
          child: Semantics(header: true, child: Text(title, style: h2Style)),
        ),
        if (link != null)
          Tap(
            onTap: onLink,
            child: Container(
              constraints: const BoxConstraints(minHeight: 48),
              alignment: Alignment.centerRight,
              padding: const EdgeInsets.only(left: 12),
              child: Text(
                link!,
                style: ts(16, weight: w600, color: C.blue),
              ),
            ),
          ),
      ],
    ),
  );
}

/// Дэлгэц хоосон үед: ачаалж байна
class LoadingView extends StatelessWidget {
  const LoadingView({super.key});

  @override
  Widget build(BuildContext context) => Center(
    child: Semantics(
      liveRegion: true,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const SizedBox(width: 34, height: 34, child: CircularProgressIndicator(strokeWidth: 4, backgroundColor: C.line)),
          const SizedBox(height: 14),
          Text('Ачаалж байна…', style: ts(17, color: C.mute)),
        ],
      ),
    ),
  );
}

/// Дэлгэц хоосон бөгөөд ачаалж чадаагүй үед
class ErrorView extends StatelessWidget {
  final ApiException error;
  final Future<void> Function() onRetry;
  const ErrorView({super.key, required this.error, required this.onRetry});

  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 28, 20, 20),
        decoration: BoxDecoration(color: C.paleBlue, borderRadius: BorderRadius.circular(22)),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const AppIcon(Ic.offline, size: 44, color: C.blue),
            const SizedBox(height: 12),
            Text(
              error.offline ? 'Интернэт алга' : 'Ачаалж чадсангүй',
              textAlign: TextAlign.center,
              style: ts(23, weight: w800, height: 1.2, em: -0.02),
            ),
            const SizedBox(height: 6),
            Text(
              error.offline ? 'Холболтоо шалгаад дахин оролдоно уу.' : error.message,
              textAlign: TextAlign.center,
              style: ts(16, color: C.mute),
            ),
            const SizedBox(height: 18),
            RetryButton(onRetry),
          ],
        ),
      ),
    ),
  );
}

class RetryButton extends StatefulWidget {
  final Future<void> Function() onRetry;
  const RetryButton(this.onRetry, {super.key});

  @override
  State<RetryButton> createState() => _RetryButtonState();
}

class _RetryButtonState extends State<RetryButton> {
  bool _busy = false;

  Future<void> _go() async {
    setState(() => _busy = true);
    await widget.onRetry();
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) => BigButton(_busy ? 'Ачаалж байна…' : 'Дахин оролдох', onTap: _go, busy: _busy);
}

/// Хуучин мэдээлэл дэлгэцэнд байхад шинэчилж чадаагүйг хэлэх жижиг мөр
class StaleLine extends StatelessWidget {
  final ApiException? error;
  const StaleLine(this.error, {super.key});

  @override
  Widget build(BuildContext context) {
    final line = error == null
        ? const SizedBox(width: double.infinity)
        : Semantics(
            liveRegion: true,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const AppIcon(Ic.offline, size: 18, color: C.error),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      error!.offline ? 'Интернэт алга' : 'Шинэчилж чадсангүй',
                      style: ts(15, weight: w600, color: C.error, height: 1.3),
                    ),
                  ),
                ],
              ),
            ),
          );
    // Хугацаагүй AnimatedSize нь зурж байх дундаа алдаа өгдөг: Reduce motion үед огт хэрэглэхгүй
    if (MediaQuery.disableAnimationsOf(context)) return line;
    return AnimatedSize(duration: const Duration(milliseconds: 200), alignment: Alignment.topCenter, child: line);
  }
}

/// Төлвийн жижиг шошго: "Зөвшөөрсөн", "Хянагдаж байна"
class Pill extends StatelessWidget {
  final String text;
  final Color color, textColor;
  const Pill(this.text, {super.key, this.color = C.paleGold, this.textColor = C.ink});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(9)),
    child: Text(
      text,
      style: ts(15, weight: w700, height: 1.3, color: textColor),
    ),
  );
}

/// Хоосон үед, эсвэл хараахан болоогүйг хэлэх хайрцаг
class NoteBox extends StatelessWidget {
  final String title;
  final String? text;
  final Color color;
  const NoteBox(this.title, {super.key, this.text, this.color = C.paleGold});

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(16)),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(title, style: ts(17, weight: w700)),
        if (text != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(text!, style: ts(16)),
          ),
      ],
    ),
  );
}

/// Хуудаслалттай жагсаалт: сүүлчийн мөрөнд ойртоход дараагийн хуудас. Доошоо чирвэл шинэчилнэ.
class PagedList<T> extends StatelessWidget {
  final Paged<T> list;
  final EdgeInsets padding;
  final Widget Function(T) row;
  final List<Widget> head;

  /// [head]-ээс бусад мөрийн хажуугийн зай
  final double side;

  /// Толгойд аль хэдийн харуулсан эхний мөрийн тоо
  final int skip;
  const PagedList({super.key, required this.list, required this.padding, required this.row, this.head = const [], this.side = 0, this.skip = 0});

  @override
  Widget build(BuildContext context) {
    final items = list.items!;
    // Алдаа дараагийн хуудсанд гарсан бол доор, шинэчлэхэд гарсан бол дээр
    final failedNext = list.error != null && list.failedPage > 1;
    return RefreshIndicator(
      onRefresh: () => list.reload(keep: true),
      child: ListView.builder(
        padding: padding,
        physics: const AlwaysScrollableScrollPhysics(),
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        itemCount: head.length + 1 + items.length + 1,
        itemBuilder: (_, i) => i < head.length
            ? head[i]
            : Padding(
                padding: EdgeInsets.symmetric(horizontal: side),
                child: _item(i - head.length - 1, items, failedNext),
              ),
      ),
    );
  }

  Widget _item(int i, List<T> items, bool failedNext) {
    if (i < 0) return StaleLine(failedNext ? null : list.error);
    if (i < items.length) {
      if (i >= items.length - 10 && list.error == null) unawaited(list.next());
      return i < skip ? const SizedBox.shrink() : Enter.rise(i - skip, child: row(items[i]));
    }
    if (failedNext) {
      return Padding(
        padding: const EdgeInsets.only(top: 14),
        child: Column(children: [StaleLine(list.error), RetryButton(list.next)]),
      );
    }
    return list.more ? const Padding(padding: EdgeInsets.all(20), child: LoadingView()) : const DemoNote(top: 12);
  }
}

class DemoNote extends StatelessWidget {
  final double top;
  final Color color;
  final TextAlign align;
  const DemoNote({super.key, this.top = 10, this.color = C.mute, this.align = TextAlign.start});

  @override
  Widget build(BuildContext context) => showDemoNote
      ? Padding(
          padding: EdgeInsets.only(top: top),
          child: Text(
            'Жишиг мэдээлэл, зургийг AI-аар үүсгэв',
            textAlign: align,
            style: ts(14, color: color),
          ),
        )
      : const SizedBox.shrink();
}

/// Доороос гарах цонх: агуулга нь багтахгүй бол дотроо гүйлгэнэ
Future<T?> openSheet<T>(BuildContext context, {required EdgeInsets padding, required WidgetBuilder builder}) => showModalBottomSheet<T>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  backgroundColor: Colors.white,
  barrierColor: C.ink.withValues(alpha: 0.6),
  shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
  sheetAnimationStyle: MediaQuery.disableAnimationsOf(context)
      ? AnimationStyle.noAnimation
      : const AnimationStyle(duration: Duration(milliseconds: 320), reverseDuration: Duration(milliseconds: 200)),
  builder: (context) => SafeArea(
    // Гар гарч ирэхэд талбар далд үлдэхгүй
    child: Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SingleChildScrollView(padding: padding, child: builder(context)),
    ),
  ),
);

/// Буцаахад хэцүү үйлдлийн өмнө асууна. Гадна нь дарвал "үгүй".
Future<bool> confirmSheet(BuildContext context, {required String title, required String text, required String yes, required String no}) async =>
    await openSheet<bool>(
      context,
      padding: const EdgeInsets.fromLTRB(24, 26, 24, 20),
      builder: (context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Semantics(
            header: true,
            child: Text(title, style: ts(24, weight: w800, height: 1.2, em: -0.02)),
          ),
          const SizedBox(height: 10),
          Text(text, style: ts(17)),
          const SizedBox(height: 22),
          BigButton(yes, height: 56, onTap: () => Navigator.pop(context, true)),
          const SizedBox(height: 10),
          BigButton(no, height: 56, color: C.paleBlue, textColor: C.ink, onTap: () => Navigator.pop(context, false)),
        ],
      ),
    ) ??
    false;

/// Гарчиг, ганц товчтой цонх (дизайны "Бөхийн 3 энгийн дүрэм")
Future<void> showSheet(BuildContext context, {required String title, required Widget child, required String button, VoidCallback? onButton, double gap = 18}) =>
    openSheet<void>(
      context,
      padding: const EdgeInsets.fromLTRB(24, 26, 24, 28),
      builder: (context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Semantics(
            header: true,
            child: Text(title, style: ts(26, weight: w800, height: 1.15, em: -0.02)),
          ),
          SizedBox(height: gap),
          child,
          const SizedBox(height: 24),
          BigButton(
            button,
            color: C.blue,
            height: 56,
            onTap: () {
              Navigator.pop(context);
              onButton?.call();
            },
          ),
        ],
      ),
    );

/// Текст товч: "Нууц үг мартсан?", "Бөх нэмэх"
class TextLink extends StatelessWidget {
  final String text;
  final VoidCallback? onTap;
  final Color color;
  final double padding;

  /// Дэлгэц уншигчид: "Засах" биш "Жин засах"
  final String? label;
  const TextLink(this.text, this.onTap, {super.key, this.color = C.blue, this.padding = 0, this.label});

  @override
  Widget build(BuildContext context) => Tap(
    onTap: onTap,
    child: Container(
      constraints: const BoxConstraints(minHeight: 48),
      padding: EdgeInsets.symmetric(horizontal: padding),
      child: Center(
        widthFactor: 1,
        child: Text(
          text,
          semanticsLabel: label,
          style: ts(16, weight: w600, color: color),
        ),
      ),
    ),
  );
}
