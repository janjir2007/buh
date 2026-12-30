import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'ui.dart';

/// "Код дахин илгээх": минутын дараа л дарж болно (мессеж бүр мөнгөтэй). Код илгээх бүрд шинэ [key]-тэй болгоно.
class ResendCode extends StatefulWidget {
  final VoidCallback? onTap;
  const ResendCode({required super.key, required this.onTap});

  @override
  State<ResendCode> createState() => _ResendCodeState();
}

class _ResendCodeState extends State<ResendCode> {
  int _wait = 60;
  late final Timer _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      setState(() => _wait--);
      if (_wait <= 0) t.cancel();
    });
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Center(
    child: _wait > 0
        ? Container(
            constraints: const BoxConstraints(minHeight: 48),
            alignment: Alignment.center,
            child: Text(
              'Дахин илгээх: $_wait секунд',
              textAlign: TextAlign.center,
              style: ts(15, color: C.mute),
            ),
          )
        : TextLink('Код дахин илгээх', widget.onTap),
  );
}
