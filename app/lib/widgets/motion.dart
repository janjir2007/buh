import 'dart:async';
import 'dart:math';

import 'package:flutter/gestures.dart' show kTouchSlop;
import 'package:flutter/widgets.dart';

// Хөдөлгөөний жижиг хэсгүүд. Хугацаа, муруй нь reference/v2/design-ийн @keyframes-ээс.
// Reduce motion асаалттай бол хөдөлгөөнгүй, эцсийн байдал нь шууд харагдана.

/// [on] асах бүрд томорч гарна. Анх зурагдахдаа хөдлөхгүй: хуудас нээх, шинэчлэхэд дахин тоглохгүй.
class PopWhen extends StatefulWidget {
  final bool on;

  /// Өөрчлөгдөх бүрд дахин томорно ([on]-оос үл хамааран): товч дарсан тоо
  final Object? again;
  final double from;
  final Duration duration;
  final Widget child;
  const PopWhen({super.key, required this.on, required this.child, this.again, this.from = 0.6, this.duration = const Duration(milliseconds: 400)});

  @override
  State<PopWhen> createState() => _PopWhenState();
}

class _PopWhenState extends State<PopWhen> with SingleTickerProviderStateMixin {
  late final _run = AnimationController(vsync: this, duration: widget.duration, value: 1);
  late final _scale = Tween(begin: widget.from, end: 1.0).animate(CurvedAnimation(parent: _run, curve: const Cubic(0.2, 1.5, 0.4, 1)));

  @override
  void didUpdateWidget(PopWhen old) {
    super.didUpdateWidget(old);
    if ((widget.on && !old.on || widget.again != old.again) && !MediaQuery.disableAnimationsOf(context)) unawaited(_run.forward(from: 0));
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

/// Орж ирэх хөдөлгөөний цаг: хуудас нээгдэхэд нэг удаа гүйнэ, доторх [Enter], [Pop], [Grow] түүнийг дагана.
/// Шинэ мэдээлэл ирэхэд дахин эхлэхгүй. Таб, даваа солигдоход л дахин тоглуулах бол [key]-г нь солино.
/// Гүйж дууссаны дараа гарч ирсэн мөр (доош гүйлгэсэн, шинээр нэмэгдсэн) хөдлөхгүй.
class Stage extends StatefulWidget {
  final Widget child;
  const Stage({super.key, required this.child});

  /// Хамгийн урт дараалал (Наадмын багана, цолны ахиц) багтана
  static const _length = 2400;

  static Animation<double> _part(BuildContext context, {required int delay, required int ms, required Curve curve}) {
    final run = context.dependOnInheritedWidgetOfExactType<_Run>()?.run;
    if (run == null) return kAlwaysCompleteAnimation;
    assert(delay + ms <= _length);
    return run.drive(CurveTween(curve: Interval(delay / _length, (delay + ms) / _length, curve: curve)));
  }

  @override
  State<Stage> createState() => _StageState();
}

class _StageState extends State<Stage> with SingleTickerProviderStateMixin, AutomaticKeepAliveClientMixin {
  late final _run = AnimationController(vsync: this, duration: const Duration(milliseconds: Stage._length));

  // Жагсаалтад дэлгэцээс гараад буцаж ирэхэд дахин эхлэхгүй
  @override
  bool get wantKeepAlive => true;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _run.value = 1;
    } else if (_run.isDismissed) {
      unawaited(_run.forward());
    }
  }

  @override
  void dispose() {
    _run.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return _Run(_run, child: widget.child);
  }
}

class _Run extends InheritedWidget {
  final AnimationController run;
  const _Run(this.run, {required super.child});

  @override
  bool updateShouldNotify(_Run old) => old.run != run;
}

/// [from]-оос байрандаа гулсаж ирнэ
class Enter extends StatelessWidget {
  final Offset from;
  final int delay, ms;
  final Curve curve;
  final Widget child;
  const Enter({super.key, required this.from, this.delay = 0, this.ms = 400, this.curve = Curves.easeOut, required this.child});

  /// Жагсаалтын [i]-р мөр: дээрээсээ дараалан. 8-аас хойших нь илүү хүлээхгүй.
  Enter.rise(int i, {super.key, required this.child}) : from = const Offset(0, 22), delay = 50 * min(i, 8), ms = 400, curve = Curves.easeOut;

  @override
  Widget build(BuildContext context) {
    final part = Stage._part(context, delay: delay, ms: ms, curve: curve);
    return AnimatedBuilder(
      animation: part,
      builder: (_, child) => Transform.translate(offset: from * (1 - part.value), child: child),
      child: child,
    );
  }
}

/// Чансааны тавцан: бүтэн өндрөөрөө доороос өргөгдөнө
class Rising extends StatelessWidget {
  final int delay;
  final Widget child;
  const Rising({super.key, required this.delay, required this.child});

  @override
  Widget build(BuildContext context) => SlideTransition(
    position: Tween(
      begin: const Offset(0, 1.05),
      end: Offset.zero,
    ).animate(Stage._part(context, delay: delay, ms: 550, curve: const Cubic(0.2, 0.9, 0.3, 1))),
    child: child,
  );
}

/// Хуудасны хэсгүүд дээрээсээ дараалан орж ирнэ
List<Widget> rising(List<Widget> children) {
  var i = 1;
  return [
    for (final w in children)
      if (w is SizedBox) w else Enter.rise(i++, key: w.key is LocalKey ? w.key : null, child: w),
  ];
}

/// Томорч гарна
class Pop extends StatelessWidget {
  final double from;
  final int delay, ms;

  /// Эхлэхдээ бага зэрэг хазайсан ("Яллаа!")
  final bool tilt;
  final Widget child;
  const Pop({super.key, this.from = 0.4, this.delay = 100, this.ms = 450, required this.child}) : tilt = false;
  const Pop.big({super.key, this.delay = 150, required this.child}) : from = 0.3, ms = 600, tilt = true;

  /// Зэрэгцсэн тоонууд нэг нэгээрээ
  Pop.nth(int i, {super.key, required this.child}) : from = 0.4, delay = 70 * min(i, 8), ms = 400, tilt = false;

  @override
  Widget build(BuildContext context) {
    final part = Stage._part(context, delay: delay, ms: ms, curve: const Cubic(0.2, 1.4, 0.4, 1));
    final pop = ScaleTransition(scale: Tween(begin: from, end: 1.0).animate(part), child: child);
    return tilt ? RotationTransition(turns: Tween(begin: -6 / 360, end: 0.0).animate(part), child: pop) : pop;
  }
}

/// Багана дүүрнэ: зүүнээс баруун тийш, эсвэл [up] доороос дээш
class Grow extends StatelessWidget {
  final int delay;
  final bool up;
  final Widget child;
  const Grow({super.key, required this.delay, this.up = false, required this.child});

  @override
  Widget build(BuildContext context) {
    final part = Stage._part(context, delay: delay, ms: up ? 500 : 300, curve: Curves.easeOut);
    return AnimatedBuilder(
      animation: part,
      builder: (_, child) => Transform.scale(
        scaleX: up ? 1 : part.value,
        scaleY: up ? part.value : 1,
        alignment: up ? Alignment.bottomCenter : Alignment.centerLeft,
        child: child,
      ),
      child: child,
    );
  }
}

/// Алдааны бичвэр гарахдаа нэг сэгсэрнэ
class Shake extends StatelessWidget {
  final String text;
  final Widget child;
  const Shake(this.text, {super.key, required this.child});

  static final _x = TweenSequence([
    TweenSequenceItem(tween: Tween(begin: 0.0, end: -7.0), weight: 25),
    TweenSequenceItem(tween: Tween(begin: -7.0, end: 6.0), weight: 25),
    TweenSequenceItem(tween: Tween(begin: 6.0, end: -3.0), weight: 25),
    TweenSequenceItem(tween: Tween(begin: -3.0, end: 0.0), weight: 25),
  ]);

  @override
  Widget build(BuildContext context) => Stage(
    key: ValueKey(text),
    child: Builder(
      builder: (context) {
        final x = Stage._part(context, delay: 0, ms: 350, curve: Curves.easeOut).drive(_x);
        return AnimatedBuilder(
          animation: x,
          builder: (_, child) => Transform.translate(offset: Offset(x.value, 0), child: child),
          child: child,
        );
      },
    ),
  );
}

/// Төгсгөлгүй хөдөлгөөн. Өөрөө тусдаа зурагдана, далд таб дээр зогсоно (TickerMode).
class Loop extends StatefulWidget {
  final bool on;
  final Duration duration, delay;

  /// Урагш, буцаж
  final bool alternate;
  final Widget Function(double t, Widget child) builder;
  final Widget child;
  const Loop({
    super.key,
    this.on = true,
    required this.duration,
    this.delay = Duration.zero,
    this.alternate = true,
    required this.builder,
    required this.child,
  });

  @override
  State<Loop> createState() => _LoopState();
}

class _LoopState extends State<Loop> with SingleTickerProviderStateMixin {
  late final _run = AnimationController(vsync: this, duration: widget.duration);
  bool _going = false;
  Timer? _wait;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _sync();
  }

  @override
  void didUpdateWidget(Loop old) {
    super.didUpdateWidget(old);
    _sync();
  }

  void _sync() {
    final on = widget.on && !MediaQuery.disableAnimationsOf(context);
    if (on == _going) return;
    _going = on;
    _wait?.cancel();
    if (!on) {
      _run.value = 0;
    } else if (widget.delay == Duration.zero) {
      _start();
    } else {
      _wait = Timer(widget.delay, _start);
    }
  }

  void _start() => unawaited(_run.repeat(reverse: widget.alternate));

  @override
  void dispose() {
    _wait?.cancel();
    _run.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepaintBoundary(
    child: AnimatedBuilder(
      animation: _run,
      builder: (_, child) => widget.builder((widget.alternate ? Curves.easeInOut : Curves.easeOut).transform(_run.value), child!),
      child: widget.child,
    ),
  );
}

/// "Одоо болж байна" цэг: эргэн тойронд нь цагираг тэлж арилна
class LiveDot extends StatelessWidget {
  final Color color;
  final double size;
  final bool on;
  const LiveDot({super.key, required this.color, this.size = 10, this.on = true});

  @override
  Widget build(BuildContext context) => SizedBox(
    width: size,
    height: size,
    child: Loop(
      on: on,
      alternate: false,
      duration: const Duration(milliseconds: 1800),
      builder: (t, dot) => Stack(
        clipBehavior: Clip.none,
        fit: StackFit.expand,
        children: [
          if (t > 0)
            Transform.scale(
              scale: 1 + 1.6 * t,
              child: DecoratedBox(
                decoration: BoxDecoration(shape: BoxShape.circle, color: color.withValues(alpha: 1 - t)),
              ),
            ),
          dot,
        ],
      ),
      child: DecoratedBox(
        decoration: BoxDecoration(shape: BoxShape.circle, color: color),
      ),
    ),
  );
}

/// Барилдаж буй бөх зөөлөн найгана, [side]: зүүн талынх 1, баруун талынх -1 (дотогшоо)
class Sway extends StatelessWidget {
  final bool on;
  final int side;
  final Widget child;
  const Sway({super.key, required this.on, required this.side, required this.child});

  @override
  Widget build(BuildContext context) => Loop(
    on: on,
    duration: const Duration(milliseconds: 800),
    delay: const Duration(milliseconds: 500),
    builder: (t, child) => Transform.translate(
      offset: Offset(9 * side * t, 0),
      child: Transform.rotate(angle: 3 * pi / 180 * side * t, child: child),
    ),
    child: child,
  );
}

/// Одоогийн даваа лугшина
class Beat extends StatelessWidget {
  final bool on;
  final Widget child;
  const Beat({super.key, required this.on, required this.child});

  @override
  Widget build(BuildContext context) => Loop(
    on: on,
    duration: const Duration(milliseconds: 700),
    builder: (t, child) => Transform.scale(scale: 1 + 0.09 * t, child: child),
    child: child,
  );
}

/// Дарж байх хооронд жижгэрнэ. Дарахыг өөрөө барьж авахгүй: товч саатахгүй.
class Press extends StatefulWidget {
  final bool on;
  final double scale;
  final Widget child;
  const Press({super.key, this.on = true, this.scale = 0.97, required this.child});

  @override
  State<Press> createState() => _PressState();
}

class _PressState extends State<Press> {
  Offset? _at;

  void _set(Offset? at) {
    if ((at == null) != (_at == null)) setState(() => _at = at);
  }

  @override
  Widget build(BuildContext context) {
    final still = MediaQuery.disableAnimationsOf(context);
    return Listener(
      onPointerDown: widget.on ? (e) => _set(e.position) : null,
      // Гүйлгэж эхэлбэл дарсан биш
      onPointerMove: (e) {
        if (_at != null && (e.position - _at!).distance > kTouchSlop) _set(null);
      },
      onPointerUp: (_) => _set(null),
      onPointerCancel: (_) => _set(null),
      child: AnimatedScale(
        scale: _at != null && widget.on && !still ? widget.scale : 1,
        duration: still ? Duration.zero : const Duration(milliseconds: 150),
        curve: Curves.easeOut,
        child: widget.child,
      ),
    );
  }
}

/// Алтан цаас нэг удаа унаад дуусна. Хүрэлтэд саад болохгүй.
class Confetti extends StatefulWidget {
  const Confetti({super.key});

  @override
  State<Confetti> createState() => _ConfettiState();
}

class _ConfettiState extends State<Confetti> with SingleTickerProviderStateMixin {
  late final _run = AnimationController(vsync: this, duration: const Duration(milliseconds: 6100));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _run.value = 1;
    } else if (_run.isDismissed) {
      unawaited(_run.forward());
    }
  }

  @override
  void dispose() {
    _run.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: RepaintBoundary(
      child: AnimatedBuilder(
        animation: _run,
        builder: (_, _) => _run.isCompleted ? const SizedBox.shrink() : CustomPaint(size: Size.infinite, painter: _Paper(_run.value * 6.1)),
      ),
    ),
  );
}

class _Paper extends CustomPainter {
  /// Эхэлснээс хойш, секунд
  final double time;
  const _Paper(this.time);

  static const _colors = [Color(0xFFFFE08A), Color(0xFFFFE08A), Color(0xFFF5B81C), Color(0xFFFFFFFF), Color(0xFF12309B)];
  static final _pieces = () {
    final random = Random(7);
    return [
      for (var i = 0; i < 28; i++)
        (
          x: (i + random.nextDouble()) / 28,
          delay: random.nextDouble() * 1.55,
          fall: 2.7 + random.nextDouble() * 1.8,
          size: const [Size(8, 12), Size(10, 16), Size(12, 20)][i % 3],
          color: _colors[i % _colors.length],
        ),
    ];
  }();

  @override
  void paint(Canvas canvas, Size size) {
    for (final p in _pieces) {
      final t = (time - p.delay) / p.fall;
      if (t <= 0 || t >= 1) continue;
      canvas
        ..save()
        ..translate(p.x * size.width, -24 + (size.height + 56) * t)
        ..rotate(680 * pi / 180 * t)
        ..drawRRect(
          RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: p.size.width, height: p.size.height), const Radius.circular(3)),
          Paint()..color = p.color,
        )
        ..restore();
    }
  }

  @override
  bool shouldRepaint(_Paper old) => old.time != time;
}

/// [count] өсөх бүрд нэг удаа гүйнэ: шинэ оноо, "давлаа!". Анх зурагдах, шинэчлэх, гүйлгээд буцах, багасахад гүйхгүй.
/// [builder]-ийн t нь 0 → 1, муруйгүй; амарч байхад 1.
class Once extends StatefulWidget {
  final int count;
  final Duration duration;
  final Widget Function(double t) builder;
  const Once({super.key, required this.count, required this.duration, required this.builder});

  /// Томроод буцна (дизайны `win`)
  static double cheer(double t) => t >= 1
      ? 1
      : t < 0.4
      ? 1 + 0.18 * const Cubic(0.2, 1.5, 0.4, 1).transform(t / 0.4)
      : 1.18 - 0.18 * const Cubic(0.2, 1.5, 0.4, 1).transform((t - 0.4) / 0.6);

  @override
  State<Once> createState() => _OnceState();
}

class _OnceState extends State<Once> with SingleTickerProviderStateMixin {
  late final _run = AnimationController(vsync: this, duration: widget.duration, value: 1);

  @override
  void didUpdateWidget(Once old) {
    super.didUpdateWidget(old);
    if (widget.count > old.count && !MediaQuery.disableAnimationsOf(context)) unawaited(_run.forward(from: 0));
  }

  @override
  void dispose() {
    _run.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(animation: _run, builder: (_, _) => widget.builder(_run.value));
}
