import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../api.dart';
import '../../models.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/input_field.dart';
import '../../widgets/nav_bar.dart';
import '../../widgets/photo_field.dart';
import '../../widgets/select_field.dart';
import '../../widgets/ui.dart';
import 'page.dart';

typedef _Title = ({int id, String name, String state});

/// Цол мэдүүлэх (WrTitle): гэрчлэх зурагтай, холбоо шалгасны дараа бүртгэгдэнэ
class TitleScreen extends StatefulWidget {
  /// Серверийн жил: утасны огноонд найдахгүй
  final int currentYear;
  const TitleScreen(this.currentYear, {super.key});

  static Future<void> open(BuildContext context, int currentYear) =>
      Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => TitleScreen(currentYear)));

  @override
  State<TitleScreen> createState() => _TitleScreenState();
}

class _TitleScreenState extends State<TitleScreen> {
  late final AppState _state = AppScope.read(context);
  late final _years = [for (var y = widget.currentYear; y >= 1950; y--) y];
  final _naadam = TextEditingController();

  /// Мэдүүлж болох цолууд (авсан, хянагдаж буй нь орохгүй)
  List<_Title>? _titles;
  ApiException? _loadError;
  int? _title;
  int _year = 0;
  Photo? _photo;
  bool _tried = false, _busy = false, _sent = false;
  String? _error;

  String? get _titleProblem => _title == null ? 'Цолоо сонгоно уу.' : null;
  String? get _naadamProblem => _naadam.text.trim().isEmpty ? 'Аль наадам болохыг бичнэ үү.' : null;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void dispose() {
    _naadam.dispose();
    super.dispose();
  }

  Future<List<_Title>> _all() async =>
      asList(await _state.bukhGet('titles'), (t) => (id: (t['id'] as num?)?.toInt() ?? 0, name: '${t['name']}', state: '${t['state'] ?? ''}'));

  Future<void> _load() async {
    if (_loadError != null) setState(() => _loadError = null);
    try {
      final all = await _all();
      if (mounted) setState(() => _titles = all.where((t) => t.state.isEmpty).toList());
    } on ApiException catch (e) {
      if (mounted) setState(() => _loadError = e);
    }
  }

  Future<void> _send() async {
    if (_busy) return;
    final photo = _photo;
    setState(() {
      _tried = true;
      _error = photo == null ? 'Зураг хавсаргана уу.' : null;
    });
    if (_titleProblem != null || _naadamProblem != null || photo == null) return;
    FocusScope.of(context).unfocus();
    setState(() => _busy = true);
    final id = _titles![_title!].id;
    String? error;
    try {
      await _state.api.upload(
        '/bukh/title-requests',
        {'titleId': '$id', 'year': '${_years[_year]}', 'naadam': _naadam.text.trim()},
        filename: photo.name,
        image: photo.bytes,
      );
    } on ApiException catch (e) {
      final refused = e.status != null && e.status! < 500;
      if (refused || !await _saved(id)) error = e.message;
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = error;
      _sent = error == null;
    });
  }

  /// Хариу нь замдаа алдагдсан байж болно: сервер хадгалсан эсэхийг асууна
  Future<bool> _saved(int id) async {
    try {
      return (await _all()).any((t) => t.id == id && t.state == 'pending');
    } on ApiException {
      return false;
    }
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: lightIcons,
    child: Scaffold(
      bottomNavigationBar: const AppNav(active: false),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          RedHeader('Цол мэдүүлэх', onBack: () => Navigator.pop(context)),
          Expanded(
            child: SafeArea(
              top: false,
              child: _titles == null
                  ? (_loadError == null ? const LoadingView() : ErrorView(error: _loadError!, onRetry: _load))
                  : SingleChildScrollView(
                      padding: const EdgeInsets.all(20),
                      child: _sent
                          // Мэдэгдэл ажиллахаар дизайных: "Холбоо шалгаад танд мэдэгдэнэ." (Prompt 5)
                          ? const SentView('Холбоо шалгана. Хариуг "Миний амжилт" хуудаснаас харна уу.')
                          : _titles!.isEmpty
                          ? const NoteBox('Мэдүүлэх цол алга', text: 'Бүх цол танд бүртгэлтэй, эсвэл хянагдаж байна.', color: C.paleBlue)
                          : _form(_titles!),
                    ),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _form(List<_Title> titles) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('Шинээр авсан цолоо бичиж, гэрчлэх зураг хавсаргаарай.', style: ts(17)),
      const SizedBox(height: 16),
      SelectField(
        label: 'Цол',
        options: [for (final t in titles) t.name],
        index: _title,
        hint: 'Цолоо сонгоно уу',
        error: _tried && _titleProblem != null,
        onPick: (i) => setState(() => _title = i),
      ),
      FieldError(_tried ? _titleProblem : null),
      const SizedBox(height: 16),
      SelectField(label: 'Авсан он', options: [for (final y in _years) '$y'], index: _year, onPick: (i) => setState(() => _year = i)),
      const SizedBox(height: 16),
      InputField(
        label: 'Аль наадам',
        hint: 'Жишээ: Улсын баяр наадам',
        controller: _naadam,
        error: _tried ? _naadamProblem : null,
        capitalize: TextCapitalization.sentences,
        formatters: [LengthLimitingTextInputFormatter(200)],
        height: 54,
        gap: 6,
        onChanged: () => setState(() {}),
        onDone: () => FocusScope.of(context).unfocus(),
      ),
      const SizedBox(height: 18),
      PhotoField(
        label: 'Үнэмлэх эсвэл гэрчилгээ',
        photo: _photo,
        busy: _busy,
        onPicked: (photo, error) => setState(() {
          _photo = photo ?? _photo;
          _error = error;
        }),
      ),
      Container(
        constraints: const BoxConstraints(minHeight: 24),
        margin: const EdgeInsets.only(top: 8, bottom: 4),
        child: _error == null
            ? null
            : Semantics(
                liveRegion: true,
                child: Text(_error!, style: ts(15, color: C.error)),
              ),
      ),
      BigButton(_busy ? 'Илгээж байна…' : 'Холбоонд илгээх', height: 56, busy: _busy, onTap: _send),
    ],
  );
}
