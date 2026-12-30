import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../models.dart';
import '../../paged.dart';
import '../../state.dart';
import '../../theme.dart';
import '../../widgets/follow_button.dart';
import '../../widgets/icons.dart';
import '../../widgets/motion.dart';
import '../../widgets/nav_bar.dart';
import '../../widgets/ui.dart';
import '../login_screen.dart';
import 'wrestler_screen.dart';

/// Бөхчүүд (Search): нэр, аймгаар хайх; Бүгд / Дагасан. Нүүрнээс нээгдэх дэд хуудас.
class WrestlersScreen extends StatefulWidget {
  const WrestlersScreen({super.key});

  static Future<void> open(BuildContext context) => Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => const WrestlersScreen()));

  @override
  State<WrestlersScreen> createState() => _WrestlersScreenState();
}

class _WrestlersScreenState extends State<WrestlersScreen> {
  final _text = TextEditingController();
  Timer? _debounce;
  bool _onlyMine = false;

  String get _q => _text.text.trim();

  late final _list = Paged<WrestlerCard>(id: (w) => w.id, (page) async {
    final q = _q;
    final r = asJson(await AppScope.read(context).api.get('/wrestlers?page=$page&limit=50${q.isEmpty ? '' : '&q=${Uri.encodeQueryComponent(q)}'}'));
    return (asList(r['items'], WrestlerCard.new), page < ((r['pages'] as num?) ?? 0));
  });

  @override
  void initState() {
    super.initState();
    unawaited(_list.reload());
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _text.dispose();
    _list.dispose();
    super.dispose();
  }

  void _typed() {
    setState(() {});
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), _list.reload);
  }

  void _clear() {
    _text.clear();
    setState(() => _onlyMine = false);
    _debounce?.cancel();
    unawaited(_list.reload());
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: darkIcons,
    child: Scaffold(
      body: SafeArea(bottom: false, child: _body(context)),
      bottomNavigationBar: const AppNav(),
    ),
  );

  Widget _body(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Container(
        // Зүүн талын 12: буцах сумны хүрэх талбай ирмэг рүү гарна
        padding: const EdgeInsets.fromLTRB(8, 10, 20, 10),
        decoration: const BoxDecoration(
          border: Border(bottom: BorderSide(color: C.line)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                IconTap(Ic.back, 'Буцах', () => Navigator.pop(context)),
                Expanded(
                  child: Semantics(
                    header: true,
                    child: Text('Бөхчүүд', style: ts(28, weight: w800, height: 1.15, em: -0.02)),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Padding(padding: const EdgeInsets.only(left: 12), child: _search()),
            const SizedBox(height: 10),
            Padding(
              padding: const EdgeInsets.only(left: 12),
              child: Row(children: [_chip('Бүгд', false), const SizedBox(width: 8), _chip('Дагасан', true)]),
            ),
          ],
        ),
      ),
      Expanded(child: _onlyMine ? _mine(context) : _all()),
    ],
  );

  Widget _search() => Container(
    constraints: const BoxConstraints(minHeight: 52),
    padding: const EdgeInsets.only(left: 16),
    decoration: BoxDecoration(color: C.paleBlue, borderRadius: BorderRadius.circular(14)),
    child: Row(
      children: [
        const AppIcon(Ic.search, size: 24, color: C.blue),
        const SizedBox(width: 10),
        Expanded(
          child: Semantics(
            label: 'Бөхийн нэр, аймгаар хайх',
            child: TextField(
              controller: _text,
              onChanged: (_) => _typed(),
              textInputAction: TextInputAction.search,
              autocorrect: false,
              maxLength: 60,
              style: ts(18, color: C.ink, height: 1.3),
              decoration: InputDecoration(
                hintText: 'Бөхийн нэр',
                hintStyle: ts(18, color: C.mute, height: 1.3),
                border: InputBorder.none,
                isDense: true,
                counterText: '',
                contentPadding: const EdgeInsets.symmetric(vertical: 12),
              ),
            ),
          ),
        ),
        if (_text.text.isEmpty)
          const SizedBox(width: 16)
        else
          Tap(
            onTap: () {
              _text.clear();
              _typed();
            },
            radius: 24,
            label: 'Хайлтыг арилгах',
            child: const SizedBox(
              width: 48,
              height: 48,
              child: Center(child: AppIcon(Ic.close, size: 20, color: C.mute)),
            ),
          ),
      ],
    ),
  );

  Widget _chip(String label, bool mine) {
    final on = _onlyMine == mine;
    return Tap(
      selected: on,
      onTap: () {
        setState(() => _onlyMine = mine);
        if (mine) unawaited(AppScope.read(context).loadMine());
      },
      radius: 12,
      color: on ? C.ink : C.paleBlue,
      child: Container(
        constraints: const BoxConstraints(minHeight: 48),
        padding: const EdgeInsets.symmetric(horizontal: 14),
        child: Center(
          widthFactor: 1,
          child: Text(
            label,
            style: ts(16, weight: w600, color: on ? Colors.white : C.ink),
          ),
        ),
      ),
    );
  }

  Widget _all() => ListenableBuilder(
    listenable: _list,
    builder: (context, _) {
      final items = _list.items;
      if (items == null) {
        return _list.error == null ? const LoadingView() : ErrorView(error: _list.error!, onRetry: _list.reload);
      }
      if (items.isEmpty) return _none('Бөх олдсонгүй', 'Өөр нэр бичих эсвэл бүх бөхийг харна уу.', 'Бүх бөхийг харах', _clear);
      return Stage(
        child: PagedList(list: _list, padding: const EdgeInsets.fromLTRB(20, 8, 20, 32), row: _Row.new),
      );
    },
  );

  Widget _mine(BuildContext context) {
    final state = AppScope.of(context);
    if (!state.loggedIn) {
      return _none('Дагасан бөхөө эндээс харна', 'Нэвтэрсний дараа бөх дагаж болно.', 'Нэвтрэх', () => unawaited(LoginScreen.open(context)));
    }
    if (!state.mineLoaded) {
      return state.mineError == null ? const LoadingView() : ErrorView(error: state.mineError!, onRetry: state.loadMine);
    }
    final q = _q.toLowerCase();
    final mine = [
      for (final f in state.follows)
        if ('${f.wrestler.name} ${f.wrestler.aimag}'.toLowerCase().contains(q)) f.wrestler,
    ];
    if (mine.isEmpty) {
      return state.follows.isEmpty
          ? _none('Та бөх дагаагүй байна', 'Бөхийн хажуугийн "Дагах" товчийг дарна уу.', 'Бүх бөхийг харах', _clear)
          : _none('Бөх олдсонгүй', 'Өөр нэр бичих эсвэл бүх бөхийг харна уу.', 'Бүх бөхийг харах', _clear);
    }
    return RefreshIndicator(
      onRefresh: state.loadMine,
      child: Stage(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            StaleLine(state.mineError),
            for (final (i, w) in mine.indexed) Enter.rise(i, key: ValueKey(w.id), child: _Row(w)),
            const DemoNote(top: 12),
          ],
        ),
      ),
    );
  }

  Widget _none(String title, String text, String button, VoidCallback onTap) => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 32),
      child: Column(
        children: [
          Text(
            title,
            textAlign: TextAlign.center,
            style: ts(19, weight: w700),
          ),
          const SizedBox(height: 6),
          Text(
            text,
            textAlign: TextAlign.center,
            style: ts(17, color: C.mute),
          ),
          const SizedBox(height: 18),
          BigButton(button, color: C.blue, onTap: onTap),
        ],
      ),
    ),
  );
}

class _Row extends StatelessWidget {
  final WrestlerCard w;
  const _Row(this.w, {super.key});

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: 83),
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: C.line)),
    ),
    child: Row(
      children: [
        Expanded(
          child: Tap(
            onTap: () => WrestlerScreen.open(context, w),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 9),
              child: Row(
                children: [
                  Avatar(w, size: 62),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        OneLine(
                          w.name,
                          align: Alignment.centerLeft,
                          style: ts(18, weight: w700, height: 1.3),
                        ),
                        OneLine(
                          w.title,
                          align: Alignment.centerLeft,
                          style: ts(
                            15,
                            weight: w600,
                            color: switch (w.level) {
                              'uls' => C.error,
                              '' => C.mute,
                              _ => C.blue,
                            },
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(width: 10),
        FollowButton(w),
      ],
    ),
  );
}
