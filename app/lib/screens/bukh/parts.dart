import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../server_switch.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/motion.dart';
import '../../widgets/ui.dart';

/// Товч ба түүний баталгаажсан төлөв. Сервер хариулах хүртэл "Илгээж байна…".
class SwitchButton extends StatelessWidget {
  final ServerSwitch control;
  final int id, asOf;
  final bool on;
  final String text, title, sub;
  final String? hint;
  final Future<Object?> Function(bool on) send;

  /// Болихоос өмнө асууна
  final Future<bool> Function()? confirm;
  final bool canCancel, gold;
  const SwitchButton(
    this.control, {
    super.key,
    required this.id,
    required this.on,
    required this.asOf,
    required this.text,
    required this.title,
    required this.sub,
    required this.send,
    this.hint,
    this.confirm,
    this.canCancel = true,
    this.gold = false,
  });

  Future<void> _go(bool on) async {
    if (!on && confirm != null && !await confirm!()) return;
    await control.send(id, on: on, request: () => send(on));
  }

  @override
  Widget build(BuildContext context) {
    final sending = control.sending(id);
    final error = sending ? null : control.error(id, on: on, asOf: asOf);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (on)
          DoneBox(title, sub, busy: sending, gold: gold, onCancel: canCancel ? () => unawaited(_go(false)) : null)
        else
          BigButton(sending ? 'Илгээж байна…' : text, height: 56, busy: sending, onTap: () => unawaited(_go(true))),
        if (error != null)
          Padding(padding: const EdgeInsets.only(top: 8), child: _ErrorText(error))
        else if (hint != null && !on)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(hint!, style: ts(16, color: C.mute)),
          ),
      ],
    );
  }
}

/// Гармагцаа дэлгэцэд бүтэн харагдана (намхан утсанд цэсний доор үлдэхгүй)
class _ErrorText extends StatefulWidget {
  final String text;
  const _ErrorText(this.text);

  @override
  State<_ErrorText> createState() => _ErrorTextState();
}

class _ErrorTextState extends State<_ErrorText> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final still = MediaQuery.disableAnimationsOf(context);
      unawaited(
        Scrollable.ensureVisible(
          context,
          duration: still ? Duration.zero : const Duration(milliseconds: 200),
          alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
        ),
      );
    });
  }

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Text(
        widget.text,
        style: ts(16, weight: w600, color: C.error),
      ),
    ),
  );
}

class DoneBox extends StatelessWidget {
  final String title, sub;
  final bool busy;

  /// Дизайн (WrSignup): хүлээгдэж буй нь шар, баталсан нь хөх
  final bool gold;
  final VoidCallback? onCancel;
  const DoneBox(this.title, this.sub, {super.key, this.busy = false, this.gold = false, this.onCancel});

  @override
  Widget build(BuildContext context) => Stage(
    child: Pop(
      from: 0.8,
      delay: 0,
      ms: 350,
      child: LayoutBuilder(
        // Нарийн утас, том үсэг: "Болих" бичвэрийн доор
        builder: (context, box) => _box(below: onCancel != null && box.maxWidth < 340 * MediaQuery.textScalerOf(context).scale(1)),
      ),
    ),
  );

  Color get _ink => gold ? C.ink : Colors.white;

  Widget _box({required bool below}) => Semantics(
    liveRegion: true,
    container: true,
    child: Container(
      constraints: const BoxConstraints(minHeight: 56),
      padding: below ? const EdgeInsets.fromLTRB(16, 8, 12, 0) : const EdgeInsets.fromLTRB(16, 6, 6, 6),
      decoration: BoxDecoration(color: gold ? C.paleGold : C.blue, borderRadius: BorderRadius.circular(14)),
      child: Row(
        children: [
          if (!gold) ...[const AppIcon(Ic.check, size: 28, color: Colors.white), const SizedBox(width: 12)],
          Expanded(
            child: below
                ? Stack(
                    children: [
                      Padding(padding: const EdgeInsets.only(bottom: 34), child: _text),
                      // Хүрэх талбай 48 хэвээр, дээд хэсэг нь бичвэртэй давхцана
                      Positioned(left: 0, bottom: 0, child: _cancel(Alignment.bottomLeft, const EdgeInsets.only(right: 24, bottom: 10))),
                    ],
                  )
                : _text,
          ),
          if (onCancel != null && !below) _cancel(Alignment.center, const EdgeInsets.symmetric(horizontal: 12)),
        ],
      ),
    ),
  );

  Widget get _text => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        title,
        style: ts(17, weight: w700, height: 1.3, color: _ink),
      ),
      Text(sub, style: ts(15, height: 1.3, color: _ink)),
    ],
  );

  Widget _cancel(Alignment at, EdgeInsets padding) => Tap(
    onTap: busy ? null : onCancel,
    radius: 12,
    child: Container(
      constraints: BoxConstraints(minHeight: 48, maxWidth: at == Alignment.center ? 110 : double.infinity),
      padding: padding,
      child: Align(
        alignment: at,
        widthFactor: 1,
        heightFactor: 1,
        child: Text(
          busy ? 'Илгээж байна…' : 'Болих',
          textAlign: TextAlign.center,
          style: ts(
            16,
            weight: w700,
            height: 1.25,
            color: gold ? C.error : Colors.white,
          ).copyWith(decoration: busy || gold ? null : TextDecoration.underline, decorationColor: Colors.white),
        ),
      ),
    ),
  );
}

class Section extends StatelessWidget {
  final String title;
  final double gap, top;
  final List<Widget> children;
  const Section(this.title, this.children, {super.key, this.gap = 8, this.top = 28});

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(20, top, 20, 0),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(header: true, child: Text(title, style: h2Style)),
        SizedBox(height: gap),
        ...children,
      ],
    ),
  );
}

class BukhEnd extends StatelessWidget {
  const BukhEnd({super.key});

  @override
  Widget build(BuildContext context) => const Padding(
    padding: EdgeInsets.fromLTRB(20, 4, 20, 20),
    child: Align(alignment: Alignment.centerLeft, child: DemoNote()),
  );
}
