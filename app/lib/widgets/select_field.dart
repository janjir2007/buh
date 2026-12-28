import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'icons.dart';
import 'ui.dart';

/// Жагсаалтаас сонгох талбар: дарахад сонголтууд доороос гарна
class SelectField extends StatelessWidget {
  final String label;
  final List<String> options;

  /// null: хараахан сонгоогүй, [hint] харагдана
  final int? index;
  final String hint;
  final void Function(int) onPick;
  final double textSize, height;

  /// Цагаан дэвсгэр дээр хүрээтэй, эсвэл цайвар хөх дэвсгэртэй
  final bool outlined;
  final bool error;
  const SelectField({
    super.key,
    required this.label,
    required this.options,
    required this.index,
    required this.onPick,
    this.hint = 'Сонгоно уу',
    this.textSize = 18,
    this.height = 54,
    this.outlined = false,
    this.error = false,
  });

  Future<void> _open(BuildContext context) async {
    FocusScope.of(context).unfocus();
    final picked = await openSheet<int>(
      context,
      padding: const EdgeInsets.fromLTRB(24, 14, 24, 20),
      builder: (context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(label, style: ts(24, weight: w800, height: 1.2, em: -0.02)),
                ),
              ),
              Transform.translate(offset: const Offset(12, 0), child: IconTap(Ic.close, 'Хаах', () => Navigator.pop(context))),
            ],
          ),
          for (final (i, option) in options.indexed)
            Semantics(
              selected: i == index,
              child: Tap(
                onTap: () => Navigator.pop(context, i),
                child: Container(
                  constraints: const BoxConstraints(minHeight: 54),
                  decoration: const BoxDecoration(
                    border: Border(bottom: BorderSide(color: C.line)),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          option,
                          style: ts(17, weight: i == index ? w700 : w500, color: i == index ? C.blue : C.ink),
                        ),
                      ),
                      if (i == index) const AppIcon(Ic.check, size: 22, color: C.blue),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
    if (picked != null) onPick(picked);
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(label, style: ts(16, weight: w600)),
      const SizedBox(height: 6),
      DecoratedBox(
        position: DecorationPosition.foreground,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          border: error
              ? Border.all(color: C.error, width: 2)
              : outlined
              ? Border.all(color: const Color(0xFFA9B0CB), width: 1.5)
              : null,
        ),
        child: Tap(
          onTap: () => _open(context),
          radius: 14,
          color: outlined ? Colors.white : C.paleBlue,
          child: Container(
            constraints: BoxConstraints(minHeight: height),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
            child: Row(
              children: [
                Expanded(
                  child: Text(index == null ? hint : options[index!], style: ts(textSize, color: index == null ? C.mute : C.ink, height: 1.3)),
                ),
                const SizedBox(width: 8),
                const AppIcon(Ic.down, size: 20, color: C.mute),
              ],
            ),
          ),
        ),
      ),
    ],
  );
}
