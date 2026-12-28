import 'package:material_ui/material_ui.dart';

import '../../labels.dart';
import '../../models.dart';
import '../../server_switch.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/ui.dart';
import 'parts.dart';

/// Тэмцээнд бүртгүүлэх, болих. Нүүр, Тэмцээн хоёр ижил дүрэмтэй.
class EntryControl {
  EntryControl(this._state, {required void Function() changed, required Future<void> Function() reload})
    : sent = ServerSwitch(changed: changed, reload: reload, rejected: (e) => _state.showMessage(e.message));

  final AppState _state;
  final ServerSwitch sent;

  /// Хүсэлт илгээсэн эсвэл зөвшөөрсөн
  bool isIn(NextTournament t, int asOf) => sent.isOn(t.id, server: t.entry == 'pending' || t.entry == 'approved', asOf: asOf);
  bool isApproved(NextTournament t, int asOf) => t.entry == 'approved' && isIn(t, asOf);

  Future<Object?> request(NextTournament t, bool on) {
    final path = '/bukh/tournaments/${t.id}/entry';
    // Харж байсан төлөвөө хэлнэ: энэ хооронд зөвшөөрсөн бол сервер асуулгүй хасахгүй
    return on ? _state.api.post(path) : _state.api.delete(path, {'status': t.entry == 'approved' ? 'approved' : 'pending'});
  }

  Future<bool> ask(BuildContext context, NextTournament t) => confirmSheet(
    context,
    title: 'Тэмцээнээс болих уу?',
    text: '${t.name}. Таны зөвшөөрөгдсөн бүртгэл хасагдана. Бүртгэл хаагдсан бол дахин бүртгүүлэх боломжгүй.',
    yes: 'Тийм, болино',
    no: 'Үгүй, барилдана',
  );
}

/// Нэг тэмцээний бүртгэлийн байдал, товч
class EntryStatus extends StatelessWidget {
  final NextTournament t;
  final EntryControl control;
  final int asOf;

  /// Тэмцээн табын картад: хүлээгдэж буй нь шар (WrSignup)
  final bool gold;
  const EntryStatus(this.t, this.control, {super.key, required this.asOf, this.gold = false});

  @override
  Widget build(BuildContext context) {
    final on = control.isIn(t, asOf), approved = control.isApproved(t, asOf);
    final refused = !on && (t.entry == 'rejected' || t.entry == 'withdrawn');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (refused) ...[
          NoteBox(
            t.entry == 'rejected' ? 'Хүсэлтээс татгалзсан' : 'Холбоо таныг тэмцээнээс хассан',
            text: t.entryReason.isEmpty ? null : t.entryReason,
          ),
          const SizedBox(height: 12),
        ],
        if (on || (t.registration == 'open' && !t.full))
          SwitchButton(
            control.sent,
            id: t.id,
            on: on,
            asOf: asOf,
            text: 'Бүртгүүлэх',
            title: approved
                ? 'Бүртгэл зөвшөөрөгдсөн'
                : gold
                ? 'Хүсэлт илгээлээ'
                : 'Бүртгүүлэх хүсэлт явлаа',
            sub: !approved
                ? (gold ? 'Холбоо зөвшөөрөхийг хүлээж байна' : 'Холбоо зөвшөөрөхийг хүлээнэ үү')
                : t.canCancel
                ? 'Тэмцээний өдөр танхимд ирээрэй'
                : contactText,
            gold: gold && !approved,
            canCancel: !approved || t.canCancel,
            confirm: approved ? () => control.ask(context, t) : null,
            send: (on) => control.request(t, on),
          )
        else
          Text(switch (t.registration) {
            'open' => 'Бөхийн тоо дүүрсэн',
            'opens_later' => 'Бүртгэл ${shortDate(t.registrationOpensAt)}-нд нээгдэнэ',
            _ => 'Бүртгэл хаагдсан',
          }, style: ts(17, weight: w600)),
      ],
    );
  }
}

/// Оноолтын дараа өөрөө болих боломжгүй
const contactText = 'Оноолт хийгдсэн. Болих бол холбоонд хандана уу.';
