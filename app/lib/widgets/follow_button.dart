import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../screens/login_screen.dart';
import '../state.dart';
import '../theme.dart';
import 'motion.dart';
import 'ui.dart';

/// Дагах / Дагасан. Зочинд эхлээд нэвтрэхийг санал болгоно, нэвтэрсний дараа дагасан болно.
class FollowButton extends StatefulWidget {
  final WrestlerCard wrestler;

  /// Бөхийн хуудасны улаан толгой дээр
  final bool onRed;
  const FollowButton(this.wrestler, {super.key, this.onRed = false});

  @override
  State<FollowButton> createState() => _FollowButtonState();
}

class _FollowButtonState extends State<FollowButton> {
  bool _busy = false;
  int _taps = 0;

  Future<void> _toggle(bool on) async {
    if (_busy) return;
    final state = AppScope.read(context);
    if (!state.loggedIn && !await LoginScreen.open(context)) return;
    _busy = true;
    if (mounted) setState(() => _taps++);
    try {
      await state.setFollow(widget.wrestler, on);
    } on ApiException catch (e) {
      state.showMessage(e.offline ? 'Интернэт алга. Дахин оролдоно уу.' : e.message);
    } finally {
      _busy = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final on = AppScope.of(context).isFollowing(widget.wrestler.id);
    final red = widget.onRed;
    final (back, front) = switch ((red, on)) {
      (true, true) => (const Color(0xFFA81522), Colors.white),
      (true, false) => (Colors.white, const Color(0xFFB51825)),
      (false, true) => (C.blue, Colors.white),
      (false, false) => (Colors.white, C.blue),
    };
    final text = !on ? 'Дагах' : (red ? 'Дагаж байна' : 'Дагасан');
    return PopWhen(
      on: false,
      again: _taps,
      from: 0.8,
      duration: const Duration(milliseconds: 350),
      child: Tap(
        toggled: on,
        onTap: () => _toggle(!on),
        radius: 12,
        color: back,
        label: '${widget.wrestler.name} дагах',
        child: ExcludeSemantics(
          child: Container(
            constraints: BoxConstraints(minHeight: 48, minWidth: red ? 0 : 88),
            padding: EdgeInsets.symmetric(horizontal: red ? 18 : 12),
            decoration: red
                ? null
                : BoxDecoration(
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: C.blue, width: 1.5),
                  ),
            child: Center(
              widthFactor: 1,
              heightFactor: 1,
              child: Text(
                text,
                style: ts(red ? 16 : 15, weight: red ? w700 : w600, color: front),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
