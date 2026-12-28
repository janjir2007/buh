import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../config.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/input_field.dart';
import '../widgets/ui.dart';

enum _Mode { signIn, register, forgot }

/// Нэвтрэх, бүртгүүлэх, нууц үг сэргээх (Login). Сүүлийн хоёр нь мессежийн кодоор баталгаажна.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  /// Нэвтэрсэн бол true. Алгассан, буцсан бол false.
  static Future<bool> open(BuildContext context) async =>
      await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => const LoginScreen())) ?? false;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _name = TextEditingController(), _phone = TextEditingController(), _password = TextEditingController(), _code = TextEditingController();
  final _scroll = ScrollController();
  _Mode _mode = _Mode.signIn;

  /// Код илгээсэн, кодоо бичих алхам
  bool _codeStep = false;
  bool _tried = false, _busy = false;
  String? _error;

  /// Код дахин илгээх хүртэлх секунд (мессеж бүр мөнгөтэй)
  int _wait = 0;
  Timer? _timer;

  bool get _register => _mode == _Mode.register;
  bool get _forgot => _mode == _Mode.forgot;

  // Алхам бүрд харагдаж буй талбаруудыг л шалгана
  String? get _nameProblem => _register && !_codeStep && _name.text.trim().isEmpty ? 'Нэрээ бичнэ үү.' : null;
  String? get _phoneProblem => !_codeStep && _phone.text.length != 8 ? '8 оронтой дугаараа бичнэ үү.' : null;
  String? get _passwordProblem => _forgot == _codeStep && _password.text.length < 8 ? 'Хамгийн багадаа 8 тэмдэгт бичнэ үү.' : null;
  String? get _codeProblem => _codeStep && _code.text.isEmpty ? 'Кодоо бичнэ үү.' : null;

  @override
  void dispose() {
    _timer?.cancel();
    for (final c in [_name, _phone, _password, _code]) {
      c.dispose();
    }
    _scroll.dispose();
    super.dispose();
  }

  void _show(_Mode mode) {
    if (_busy) return;
    // Нэвтрэх гэж буруу бичсэн нууц үг шинэ нууц үг болж үлдэхгүй
    if (mode == _Mode.forgot) _password.clear();
    setState(() {
      _mode = mode;
      _tried = false;
      _error = null;
    });
  }

  void _leaveCode() {
    if (_busy) return;
    _code.clear();
    setState(() {
      _codeStep = false;
      _tried = false;
      _error = null;
    });
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _enter(Future<void> Function() login) => _run(() async {
    await login();
    if (mounted) Navigator.pop(context, true);
  });

  Future<void> _sendCode() => _run(() async {
    await AppScope.read(context).sendCode(_phone.text, register: _register);
    if (!mounted) return;
    setState(() {
      _codeStep = true;
      _tried = false;
      _wait = 60;
    });
    if (_scroll.hasClients) _scroll.jumpTo(0);
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      setState(() => _wait--);
      if (_wait <= 0) t.cancel();
    });
  });

  void _submit() {
    if (_busy) return;
    setState(() => _tried = true);
    if ([_nameProblem, _phoneProblem, _passwordProblem, _codeProblem].any((e) => e != null)) return;
    final state = AppScope.read(context);
    final phone = _phone.text, password = _password.text, code = _code.text;
    unawaited(switch ((_mode, _codeStep)) {
      (_Mode.signIn, _) => _enter(() => state.login(phone, password)),
      (_, false) => _sendCode(),
      (_Mode.register, true) => _enter(() => state.register(name: _name.text.trim(), phone: phone, password: password, code: code)),
      (_Mode.forgot, true) => _enter(() => state.resetPassword(phone: phone, password: password, code: code)),
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.read(context);
    return PopScope(
      // Код бичих алхмаас буцвал өмнөх маягт руу
      canPop: !_codeStep,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) _leaveCode();
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: lightIcons,
        child: Scaffold(
          backgroundColor: Colors.white,
          body: LayoutBuilder(
            builder: (context, box) => SingleChildScrollView(
              controller: _scroll,
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: box.maxHeight),
                child: IntrinsicHeight(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Expanded(
                        child: _Scene(
                          onBack: _codeStep ? _leaveCode : () => Navigator.pop(context, false),
                          onSkip: () => Navigator.pop(context, false),
                        ),
                      ),
                      const _Ornament(),
                      SafeArea(top: false, child: _form(state)),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  String? _shown(String? problem) => _tried ? problem : null;
  void _changed() => setState(() {});

  Widget _form(AppState state) {
    final signIn = _mode == _Mode.signIn;
    final (title, button) = switch ((_mode, _codeStep)) {
      (_Mode.signIn, _) => ('Нэвтрэх', 'Нэвтрэх'),
      (_Mode.register, false) => ('Бүртгүүлэх', 'Бүртгүүлэх'),
      (_Mode.forgot, false) => ('Нууц үг сэргээх', 'Код авах'),
      (_Mode.register, true) => ('Код оруулах', 'Баталгаажуулах'),
      (_Mode.forgot, true) => ('Код оруулах', 'Нууц үг солих'),
    };
    return Padding(
      padding: const EdgeInsets.fromLTRB(24, 16, 24, 8),
      child: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(
              header: true,
              child: Text(title, style: ts(27, weight: w800, height: 1.2, em: -0.02)),
            ),
            if (_codeStep) ..._codeFields() else ..._fields(),
            if (signIn)
              Align(alignment: Alignment.centerRight, child: TextLink('Нууц үг мартсан?', () => _show(_Mode.forgot)))
            else
              Container(
                constraints: const BoxConstraints(minHeight: 34),
                padding: const EdgeInsets.only(top: 6, bottom: 8),
                child: _forgot && !_codeStep ? Text('Мессежээр код илгээнэ.', style: ts(15, color: C.blue)) : null,
              ),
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
            BigButton(_busy ? 'Түр хүлээнэ үү…' : button, height: 56, busy: _busy, onTap: _submit),
            if (signIn && showSocialLogin) ..._socials(state),
            const SizedBox(height: 6),
            if (_codeStep)
              Center(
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
                    : TextLink('Код дахин илгээх', _busy ? null : () => unawaited(_sendCode())),
              )
            else
              Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                children: [
                  if (!_forgot) Text(signIn ? 'Бүртгэлгүй юу?' : 'Бүртгэлтэй юу?', style: ts(16, color: C.mute)),
                  TextLink(signIn ? 'Бүртгүүлэх' : 'Нэвтрэх', () => _show(signIn ? _Mode.register : _Mode.signIn)),
                ],
              ),
          ],
        ),
      ),
    );
  }

  List<Widget> _fields() => [
    if (_register) ...[
      const SizedBox(height: 12),
      InputField(
        label: 'Нэр',
        hint: 'Таны нэр',
        icon: Ic.person,
        controller: _name,
        error: _shown(_nameProblem),
        autofill: AutofillHints.name,
        capitalize: TextCapitalization.words,
        formatters: [LengthLimitingTextInputFormatter(100)],
        onChanged: _changed,
      ),
    ],
    const SizedBox(height: 12),
    InputField(
      label: 'Утасны дугаар',
      hint: '8 оронтой дугаар',
      icon: Ic.phone,
      controller: _phone,
      error: _shown(_phoneProblem),
      keyboard: TextInputType.phone,
      autofill: AutofillHints.telephoneNumberNational,
      formatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(8)],
      onChanged: _changed,
      onDone: _forgot ? _submit : null,
    ),
    if (!_forgot) ...[
      const SizedBox(height: 12),
      PasswordField(controller: _password, error: _shown(_passwordProblem), fresh: _register, onChanged: _changed, onDone: _submit),
    ],
  ];

  List<Widget> _codeFields() => [
    const SizedBox(height: 6),
    Text('${_phone.text} дугаарт код илгээлээ. Мессежээ шалгана уу.', style: ts(16, color: C.mute)),
    const SizedBox(height: 12),
    InputField(
      label: 'Код',
      hint: 'Мессежээр ирсэн код',
      icon: Ic.lock,
      controller: _code,
      error: _shown(_codeProblem),
      keyboard: TextInputType.number,
      autofill: AutofillHints.oneTimeCode,
      formatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(10)],
      onChanged: _changed,
      onDone: _forgot ? null : _submit,
    ),
    if (_forgot) ...[
      const SizedBox(height: 12),
      PasswordField(label: 'Шинэ нууц үг', controller: _password, error: _shown(_passwordProblem), fresh: true, onChanged: _changed, onDone: _submit),
    ],
  ];

  List<Widget> _socials(AppState state) => [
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
  ];

  Widget _social(AppState state, String provider, String label, double size) => Tap(
    // Backend-ийн mock горим: "mock:<id>:<нэр>"
    onTap: _busy ? null : () => _enter(() => state.socialLogin(provider, 'mock:app-debug:Туршилт')),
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
  final VoidCallback onBack, onSkip;
  const _Scene({required this.onBack, required this.onSkip});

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
                  IconTap(Ic.back, 'Буцах', onBack, color: Colors.white),
                  TextLink('Алгасах', onSkip, color: Colors.white),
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
