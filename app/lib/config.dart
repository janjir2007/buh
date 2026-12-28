import 'package:flutter/foundation.dart';

/// `--dart-define=API_URL=https://...`
const _definedApiUrl = String.fromEnvironment('API_URL');

/// "Жишиг мэдээлэл…" мөр. Жинхэнэ өгөгдөлтэй болоход `--dart-define=DEMO=false`.
const showDemoNote = bool.fromEnvironment('DEMO', defaultValue: !kReleaseMode);

/// Google, Facebook одоогоор mock тул зөвхөн debug-д харагдана (Prompt 6 хүртэл).
const showSocialLogin = kDebugMode;

/// API хаяг. Release build-д API_URL заавал; байхгүй бол null (main.dart тодорхой алдаа харуулна).
/// Debug-д локал backend: Android эмулятор 10.0.2.2 (компьютерийн localhost), бусад нь localhost.
String? resolveApiUrl({String defined = _definedApiUrl, bool release = kReleaseMode, bool web = kIsWeb, TargetPlatform? platform}) {
  final url = defined.trim().replaceAll(RegExp(r'/+$'), '');
  if (url.isNotEmpty) return url;
  if (release) return null;
  if (!web && (platform ?? defaultTargetPlatform) == TargetPlatform.android) return 'http://10.0.2.2:4400';
  return 'http://localhost:4400';
}
