import 'dart:math';

import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../config.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/ui.dart';

/// Нэвтрэх. Бүртгүүлэх, нууц үг сэргээх нь дараагийн алхамд нэмэгдэнэ.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  /// Нэвтэрсэн бол true. Алгассан, буцсан бол false.
  static Future<bool> open(BuildContext context) async =>
      await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => const LoginScreen())) ?? false;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phone = TextEditingController(), _password = TextEditingController();
  bool _tried = false, _show = false, _busy = false;
  String? _error;

  String? get _phoneError => _tried && _phone.text.length != 8 ? '8 оронтой дугаараа бичнэ үү.' : null;
  String? get _passwordError => _tried && _password.text.length < 8 ? 'Хамгийн багадаа 8 тэмдэгт бичнэ үү.' : null;

  @override
  void dispose() {
    _phone.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() login) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await login();
      if (mounted) Navigator.pop(context, true);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _submit() {
    if (_busy) return;
    setState(() => _tried = true);
    if (_phoneError != null || _passwordError != null) return;
    _run(() => AppScope.read(context).login(_phone.text, _password.text));
  }

  @override
  Widget build(BuildContext context) {
    final soon = AppScope.read(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: lightIcons,
      child: Scaffold(
        backgroundColor: Colors.white,
        body: LayoutBuilder(
          builder: (context, box) => SingleChildScrollView(
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: box.maxHeight),
              child: IntrinsicHeight(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(child: _Scene(onClose: () => Navigator.pop(context, false))),
                    const _Ornament(),
                    SafeArea(top: false, child: _form(soon)),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _form(AppState state) => Padding(
    padding: const EdgeInsets.fromLTRB(24, 16, 24, 8),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          header: true,
          child: Text('Нэвтрэх', style: ts(27, weight: w800, height: 1.2, em: -0.02)),
        ),
        _Field(
          label: 'Утасны дугаар',
          hint: '8 оронтой дугаар',
          icon: Ic.phone,
          controller: _phone,
          error: _phoneError,
          keyboard: TextInputType.phone,
          autofill: AutofillHints.telephoneNumberNational,
          formatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(8)],
          onChanged: () => setState(() {}),
        ),
        _Field(
          label: 'Нууц үг',
          hint: 'Нууц үгээ бичнэ үү',
          icon: Ic.lock,
          controller: _password,
          error: _passwordError,
          obscure: !_show,
          autofill: AutofillHints.password,
          onChanged: () => setState(() {}),
          onDone: _submit,
          trailing: _TextButton(_show ? 'Нуух' : 'Харах', () => setState(() => _show = !_show), padding: 10),
        ),
        Align(alignment: Alignment.centerRight, child: _TextButton('Нууц үг мартсан?', () => state.showMessage('Удахгүй нэмэгдэнэ.'))),
        if (_error != null)
          Semantics(
            liveRegion: true,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Text(
                _error!,
                style: ts(16, weight: w600, color: C.error),
              ),
            ),
          ),
        BigButton(_busy ? 'Түр хүлээнэ үү…' : 'Нэвтрэх', height: 56, busy: _busy, onTap: _submit),
        if (showSocialLogin) ...[
          const SizedBox(height: 10),
          Row(
            children: [
              const Expanded(child: Divider(color: C.line, height: 1, thickness: 1)),
              const SizedBox(width: 12),
              Text('эсвэл', style: ts(15, color: C.mute)),
              const SizedBox(width: 12),
              const Expanded(child: Divider(color: C.line, height: 1, thickness: 1)),
            ],
          ),
          const SizedBox(height: 4),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              _social(state, 'google', 'Google-ээр нэвтрэх', 36),
              const SizedBox(width: 28),
              _social(state, 'facebook', 'Facebook-ээр нэвтрэх', 38),
            ],
          ),
        ],
        const SizedBox(height: 6),
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 8,
          children: [
            Text('Бүртгэлгүй юу?', style: ts(16, color: C.mute)),
            _TextButton('Бүртгүүлэх', () => state.showMessage('Удахгүй нэмэгдэнэ.')),
          ],
        ),
      ],
    ),
  );

  Widget _social(AppState state, String provider, String label, double size) => Tap(
    // Backend-ийн mock горим: "mock:<id>:<нэр>"
    onTap: _busy ? null : () => _run(() => state.socialLogin(provider, 'mock:app-debug:Туршилт')),
    radius: 14,
    label: label,
    child: SizedBox(
      width: 60,
      height: 56,
      child: Center(
        child: SvgPicture.asset('assets/images/$provider.svg', width: size, height: size, excludeFromSemantics: true),
      ),
    ),
  );
}

class _Scene extends StatelessWidget {
  final VoidCallback onClose;
  const _Scene({required this.onClose});

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: BoxConstraints(minHeight: 170 + MediaQuery.paddingOf(context).top),
    child: DecoratedBox(
      decoration: BoxDecoration(
        color: C.blue,
        image: DecorationImage(
          image: const AssetImage('assets/images/steppe.jpg'),
          fit: BoxFit.cover,
          // Намхан дэлгэцэд гарчиг гэрийг халхлахгүй: зургийн дээд хэсгийг илүү харуулна
          alignment: MediaQuery.sizeOf(context).height < 720 ? const Alignment(0, 0.1) : Alignment.bottomCenter,
        ),
      ),
      child: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 8, 18, 0),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Tap(
                    onTap: onClose,
                    radius: 24,
                    label: 'Буцах',
                    child: const SizedBox(
                      width: 48,
                      height: 48,
                      child: Center(child: AppIcon(Ic.back, color: Colors.white)),
                    ),
                  ),
                  _TextButton('Алгасах', onClose, color: Colors.white),
                ],
              ),
            ),
            Transform.translate(
              offset: const Offset(0, -4),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  'Монгол бөх',
                  style: ts(44, weight: w800, color: Colors.white, height: 1.1, em: -0.03),
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _TextButton extends StatelessWidget {
  final String text;
  final VoidCallback onTap;
  final Color color;
  final double padding;
  const _TextButton(this.text, this.onTap, {this.color = C.blue, this.padding = 0});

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
          style: ts(16, weight: w600, color: color),
        ),
      ),
    ),
  );
}

class _Field extends StatelessWidget {
  final String label, hint, autofill;
  final Ic icon;
  final TextEditingController controller;
  final String? error;
  final bool obscure;
  final TextInputType? keyboard;
  final List<TextInputFormatter>? formatters;
  final VoidCallback onChanged;
  final VoidCallback? onDone;
  final Widget? trailing;
  const _Field({
    required this.label,
    required this.hint,
    required this.icon,
    required this.controller,
    required this.autofill,
    required this.onChanged,
    this.error,
    this.obscure = false,
    this.keyboard,
    this.formatters,
    this.onDone,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ExcludeSemantics(
          child: Text(label, style: ts(16, weight: w600, height: 1.4)),
        ),
        Container(
          constraints: const BoxConstraints(minHeight: 58),
          margin: const EdgeInsets.only(top: 5),
          padding: const EdgeInsets.fromLTRB(14, 0, 6, 0),
          decoration: BoxDecoration(
            color: C.paleBlue,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(width: 2, color: error == null ? C.paleBlue : C.error),
          ),
          child: Row(
            children: [
              AppIcon(icon, size: 22, color: C.blue),
              const SizedBox(width: 10),
              Expanded(
                child: Semantics(
                  label: label,
                  child: TextField(
                    controller: controller,
                    obscureText: obscure,
                    keyboardType: keyboard,
                    inputFormatters: formatters,
                    autofillHints: [autofill],
                    autocorrect: false,
                    enableSuggestions: false,
                    onChanged: (_) => onChanged(),
                    onSubmitted: onDone == null ? null : (_) => onDone!(),
                    textInputAction: onDone == null ? TextInputAction.next : TextInputAction.done,
                    style: ts(18, color: C.ink, height: 1.3),
                    decoration: InputDecoration(
                      hintText: hint,
                      hintStyle: ts(18, color: C.mute, height: 1.3),
                      border: InputBorder.none,
                      isDense: true,
                      contentPadding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                  ),
                ),
              ),
              ?trailing,
            ],
          ),
        ),
        if (error != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Semantics(
              liveRegion: true,
              child: Text(error!, style: ts(15, color: C.error)),
            ),
          ),
      ],
    ),
  );
}

/// Алтан хээ
class _Ornament extends StatelessWidget {
  const _Ornament();

  @override
  Widget build(BuildContext context) => const SizedBox(
    height: 22,
    child: ClipRect(
      child: ColoredBox(
        color: C.gold,
        child: CustomPaint(painter: _OrnamentPainter(), size: Size.infinite),
      ),
    ),
  );
}

class _OrnamentPainter extends CustomPainter {
  const _OrnamentPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path();
    // M0 18H21V4H5V13H15V9 M21 18H26, 26 тутам давтана
    for (var i = 0; i < max(1, size.width / 26).ceil(); i++) {
      final x = i * 26.0;
      path
        ..moveTo(x, 18)
        ..lineTo(x + 21, 18)
        ..lineTo(x + 21, 4)
        ..lineTo(x + 5, 4)
        ..lineTo(x + 5, 13)
        ..lineTo(x + 15, 13)
        ..lineTo(x + 15, 9)
        ..moveTo(x + 21, 18)
        ..lineTo(x + 26, 18);
    }
    canvas.drawPath(
      path,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = C.ink,
    );
  }

  @override
  bool shouldRepaint(_OrnamentPainter oldDelegate) => false;
}
