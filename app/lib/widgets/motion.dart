import 'dart:async';
import 'dart:math';

import 'package:flutter/widgets.dart';

// Хөдөлгөөний жижиг хэсгүүд. Хугацаа, муруй нь reference/v2/design-ийн @keyframes-ээс.
// Reduce motion асаалттай бол хөдөлгөөнгүй, эцсийн байдал нь шууд харагдана.

/// [on] асах бүрд томорч гарна. Анх зурагдахдаа хөдлөхгүй: хуудас нээх, шинэчлэхэд дахин тоглохгүй.
class PopWhen extends StatefulWidget {
  final bool on;
  final double from;
  final Duration duration;
  final Widget child;
  const PopWhen({super.key, required this.on, required this.child, this.from = 0.6, this.duration = const Duration(milliseconds: 400)});

  @override
  State<PopWhen> createState() => _PopWhenState();
}

class _PopWhenState extends State<PopWhen> with SingleTickerProviderStateMixin {
  late final _run = AnimationController(vsync: this, duration: widget.duration, value: 1);
  late final _scale = Tween(begin: widget.from, end: 1.0).animate(CurvedAnimation(parent: _run, curve: const Cubic(0.2, 1.5, 0.4, 1)));

  @override
  void didUpdateWidget(PopWhen old) {
    super.didUpdateWidget(old);
    if (widget.on && !old.on && !MediaQuery.disableAnimationsOf(context)) unawaited(_run.forward(from: 0));
  }

  @override
  void dispose() {
    _run.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ScaleTransition(scale: _scale, child: widget.child);
}

/// Дугуйн дээгүүр [every] тутам нэг гялбаа гүйнэ (Алтан цом). Хооронд нь зурахгүй: батарей иднэггүй.
class Shine extends StatefulWidget {
  final Widget child;
  final Duration every;
  const Shine({super.key, required this.child, this.every = const Duration(seconds: 5)});

  @override
  State<Shine> createState() => _ShineState();
}

class _ShineState extends State<Shine> with SingleTickerProviderStateMixin {
  // Дизайнд 5 секундын эхний 18%
  late final _run = AnimationController(vsync: this, duration: const Duration(milliseconds: 900));
  late final _x = Tween(begin: -40.0, end: 90.0).animate(CurvedAnimation(parent: _run, curve: Curves.easeInOut));
  Timer? _timer;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final on = !MediaQuery.disableAnimationsOf(context) && TickerMode.valuesOf(context).enabled;
    if (on == (_timer != null)) return;
    _timer?.cancel();
    _timer = on ? Timer(const Duration(seconds: 1), _go) : null;
    if (!on) _run.stop();
  }

  void _go() {
    unawaited(_run.forward(from: 0));
    _timer = Timer(widget.every, _go);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _run.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepaintBoundary(
    child: ClipOval(
      child: Stack(
        fit: StackFit.passthrough,
        children: [
          widget.child,
          Positioned(
            left: 0,
            top: 0,
            bottom: 0,
            width: 18,
            child: AnimatedBuilder(
              animation: _run,
              builder: (_, band) => _run.isAnimating
                  ? Transform(
                      alignment: Alignment.center,
                      transform: Matrix4.skewX(-20 * pi / 180)..setTranslationRaw(_x.value, 0, 0),
                      child: band,
                    )
                  : const SizedBox.shrink(),
              child: const DecoratedBox(
                decoration: BoxDecoration(gradient: LinearGradient(colors: [Color(0x00FFFFFF), Color(0xCCFFFFFF), Color(0x00FFFFFF)])),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
