import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../models.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/icons.dart';
import '../../widgets/select_field.dart';
import '../../widgets/ui.dart';

/// Онооны дүрэм (Rules): хэдэн даваа давбал хэдэн оноо
Future<void> openRules(BuildContext context) =>
    openSheet<void>(context, padding: const EdgeInsets.fromLTRB(20, 16, 20, 22), builder: (_) => const _Rules());

class _Rules extends StatefulWidget {
  const _Rules();

  @override
  State<_Rules> createState() => _RulesState();
}

class _RulesState extends State<_Rules> {
  List<PointRule>? _rules;
  ApiException? _error;
  int _kind = 0, _rounds = 5;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<void> _load() async {
    try {
      _rules = asList(await AppScope.read(context).api.get('/point-rules'), PointRule.new);
      _error = null;
    } on ApiException catch (e) {
      _error = e;
    }
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final rules = _rules;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          children: [
            Expanded(
              child: Semantics(
                header: true,
                child: Text('Онооны дүрэм', style: ts(24, weight: w800, em: -0.02)),
              ),
            ),
            Transform.translate(
              offset: const Offset(12, 0),
              child: Tap(
                onTap: () => Navigator.pop(context),
                radius: 24,
                label: 'Хаах',
                child: const SizedBox(width: 48, height: 48, child: Center(child: AppIcon(Ic.close))),
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        if (rules != null && rules.isNotEmpty)
          ..._body(context, rules)
        else if (rules != null)
          const NoteBox('Онооны дүрэм хараахан алга', color: C.paleBlue)
        else
          SizedBox(
            height: 420,
            child: _error == null ? const LoadingView() : ErrorView(error: _error!, onRetry: _load),
          ),
      ],
    );
  }

  List<Widget> _body(BuildContext context, List<PointRule> rules) {
    final rule = rules[_kind], max = rule.maxRounds, n = min(_rounds, max), sum = rule.total(n);
    final top = rule.total(max);
    final time = MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 200);
    return [
      Text(
        'Бөх хэдэн даваа давсан бэ?',
        textAlign: TextAlign.center,
        style: ts(19, weight: w600),
      ),
      const SizedBox(height: 12),
      Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          _step(Ic.minus, 'Нэгээр багасгах', C.soft, C.blue, n > 1 ? n - 1 : null),
          const SizedBox(width: 22),
          SizedBox(
            width: 84,
            child: Semantics(
              label: '$n даваа',
              excludeSemantics: true,
              child: OneLine('$n', style: ts(60, weight: w800, height: 1)),
            ),
          ),
          const SizedBox(width: 22),
          _step(Ic.plus, 'Нэгээр нэмэх', C.blue, Colors.white, n < max ? n + 1 : null),
        ],
      ),
      const SizedBox(height: 18),
      Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: C.gold, borderRadius: BorderRadius.circular(18)),
        child: Semantics(
          liveRegion: true,
          label: '$sum оноо',
          excludeSemantics: true,
          child: Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: '$sum',
                  style: ts(44, weight: w800, height: 1.05, em: -0.02),
                ),
                TextSpan(
                  text: ' оноо',
                  style: ts(21, weight: w700, height: 1.05),
                ),
              ],
            ),
            textAlign: TextAlign.center,
          ),
        ),
      ),
      const SizedBox(height: 20),
      SizedBox(
        height: 110,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            for (var i = 1; i <= max; i++) ...[
              if (i > 1) const SizedBox(width: 5),
              Expanded(
                child: AnimatedContainer(
                  duration: time,
                  height: top == 0 ? 4 : (rule.total(i) / top * 108).clamp(4, 108),
                  decoration: BoxDecoration(
                    color: i == n
                        ? C.red
                        : i < n
                        ? C.blue
                        : const Color(0xFFD5DBEE),
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(5)),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
      Container(
        padding: const EdgeInsets.only(top: 8),
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: C.line, width: 2)),
        ),
        child: Text('Олон даваа давах тусам их оноо авна', textAlign: TextAlign.center, style: ts(16)),
      ),
      const SizedBox(height: 18),
      SelectField(
        label: 'Барилдааны төрөл',
        // "… цолтой бөхийн барилдаан" → "… цолтой бөх"
        options: [for (final r in rules) r.name.replaceFirst(RegExp(r'ийн барилдаан$'), '')],
        index: _kind,
        outlined: true,
        textSize: 16,
        height: 52,
        onPick: (i) => setState(() {
          _rounds = n;
          _kind = i;
        }),
      ),
    ];
  }

  Widget _step(Ic icon, String label, Color color, Color iconColor, int? to) => Opacity(
    opacity: to == null ? 0.4 : 1,
    child: Tap(
      onTap: to == null ? null : () => setState(() => _rounds = to),
      radius: 30,
      color: color,
      label: label,
      child: SizedBox(
        width: 60,
        height: 60,
        child: Center(child: AppIcon(icon, size: 28, color: iconColor)),
      ),
    ),
  );
}
