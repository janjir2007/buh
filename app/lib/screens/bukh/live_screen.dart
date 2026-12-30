import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../state.dart';
import '../../theme.dart';
import '../fan/matches_screen.dart';
import '../shell.dart';

/// Тэмцээний явц (Одоо, Дүн), бөхийн хэсгээс гаралгүйгээр
class LiveScreen extends StatefulWidget {
  const LiveScreen({super.key});

  static Future<void> open(BuildContext context) {
    AppScope.read(context).goMatches(results: false);
    return Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => const LiveScreen()));
  }

  @override
  State<LiveScreen> createState() => _LiveScreenState();
}

class _LiveScreenState extends State<LiveScreen> {
  late final _home = homePoller(AppScope.read(context));

  @override
  void dispose() {
    _home.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final front = ModalRoute.isCurrentOf(context) ?? true;
    _home.visible = front;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: lightIcons,
      child: Scaffold(
        body: MatchesScreen(_home, active: front, onBack: () => Navigator.pop(context)),
      ),
    );
  }
}
