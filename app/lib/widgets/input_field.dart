import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'icons.dart';
import 'motion.dart';
import 'ui.dart';

/// Бичих талбар: нэр нь дээр, алдаа нь доор
class InputField extends StatelessWidget {
  final String label, hint;
  final TextEditingController controller;
  final VoidCallback onChanged;
  final Ic? icon;
  final String? autofill, error;
  final bool obscure;
  final TextInputType? keyboard;
  final List<TextInputFormatter>? formatters;
  final VoidCallback? onDone;
  final Widget? trailing;
  final double height, gap;
  final TextCapitalization capitalize;
  const InputField({
    super.key,
    required this.label,
    required this.hint,
    required this.controller,
    required this.onChanged,
    this.icon,
    this.autofill,
    this.error,
    this.obscure = false,
    this.keyboard,
    this.formatters,
    this.onDone,
    this.trailing,
    this.height = 58,
    this.gap = 5,
    this.capitalize = TextCapitalization.none,
  });

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      ExcludeSemantics(
        child: Text(label, style: ts(16, weight: w600, height: 1.4)),
      ),
      Container(
        constraints: BoxConstraints(minHeight: height),
        margin: EdgeInsets.only(top: gap),
        padding: EdgeInsets.fromLTRB(icon == null ? 12 : 14, 0, 6, 0),
        decoration: BoxDecoration(
          color: C.paleBlue,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(width: 2, color: error == null ? C.paleBlue : C.error),
        ),
        child: Row(
          children: [
            if (icon != null) ...[AppIcon(icon!, size: 22, color: C.blue), const SizedBox(width: 10)],
            Expanded(
              child: Semantics(
                label: label,
                child: TextField(
                  controller: controller,
                  obscureText: obscure,
                  keyboardType: keyboard,
                  inputFormatters: formatters,
                  autofillHints: autofill == null ? null : [autofill!],
                  textCapitalization: capitalize,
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
                    contentPadding: const EdgeInsets.symmetric(vertical: 13),
                  ),
                ),
              ),
            ),
            ?trailing,
          ],
        ),
      ),
      FieldError(error),
    ],
  );
}

/// Талбарын доорх алдаа
class FieldError extends StatelessWidget {
  final String? text;
  const FieldError(this.text, {super.key});

  @override
  Widget build(BuildContext context) => text == null
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Semantics(
            liveRegion: true,
            child: Shake(
              text!,
              child: Text(text!, style: ts(15, color: C.error)),
            ),
          ),
        );
}

/// Нууц үг: Харах / Нуух товчтой
class PasswordField extends StatefulWidget {
  final String label, hint;
  final TextEditingController controller;
  final VoidCallback onChanged;
  final VoidCallback? onDone;
  final String? error;

  /// Шинэ нууц үг зохиож байгаа (утас санал болгож, хадгална)
  final bool fresh;
  const PasswordField({
    super.key,
    this.label = 'Нууц үг',
    this.hint = 'Нууц үгээ бичнэ үү',
    required this.controller,
    required this.onChanged,
    this.onDone,
    this.error,
    this.fresh = false,
  });

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _show = false;

  @override
  Widget build(BuildContext context) => InputField(
    label: widget.label,
    hint: widget.hint,
    icon: Ic.lock,
    controller: widget.controller,
    error: widget.error,
    obscure: !_show,
    autofill: widget.fresh ? AutofillHints.newPassword : AutofillHints.password,
    onChanged: widget.onChanged,
    onDone: widget.onDone,
    trailing: TextLink(_show ? 'Нуух' : 'Харах', () => setState(() => _show = !_show), padding: 10),
  );
}
