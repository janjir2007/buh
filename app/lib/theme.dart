import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// Өнгө: CLAUDE.md "Дизайн систем", reference/design
class C {
  static const blue = Color(0xFF12309B);
  static const darkBlue = Color(0xFF0B2275);
  static const red = Color(0xFFD3202F);
  static const gold = Color(0xFFF5B81C);
  static const paleGold = Color(0xFFFFF1C9);
  static const paleBlue = Color(0xFFEEF1FB);
  static const card = Color(0xFFF3F5FC);
  static const soft = Color(0xFFE3E7F4);
  static const track = Color(0xFFD9DFF0);
  static const line = Color(0xFFD9DDEC);
  static const ink = Color(0xFF10173A);
  static const mute = Color(0xFF545C80);
  static const error = Color(0xFFC01A28);
  static const onBlue = Color(0xFFDCE3FF);
  static const white = Colors.white;
}

const fontFamily = 'Onest';

/// CSS-ийн font-size / weight / line-height / letter-spacing(em)-тэй ижил утгаар
TextStyle ts(double size, {FontWeight weight = FontWeight.w400, Color? color, double height = 1.45, double em = 0}) => TextStyle(
  fontFamily: fontFamily,
  fontSize: size,
  fontWeight: weight,
  color: color,
  height: height,
  letterSpacing: em * size,
  leadingDistribution: TextLeadingDistribution.even,
);

const w500 = FontWeight.w500, w600 = FontWeight.w600, w700 = FontWeight.w700, w800 = FontWeight.w800;

final h2Style = ts(21, weight: w700, height: 1.2, em: -0.01, color: C.ink);

ThemeData buildTheme() {
  final base = ThemeData(
    useMaterial3: true,
    colorScheme: ColorScheme.fromSeed(seedColor: C.blue, primary: C.blue, error: C.error, surface: Colors.white, onSurface: C.ink),
    fontFamily: fontFamily,
    scaffoldBackgroundColor: Colors.white,
  );
  final body = ts(17, color: C.ink);
  return base.copyWith(
    textTheme: base.textTheme.copyWith(bodyMedium: body, bodyLarge: body),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: C.ink,
      contentTextStyle: ts(16, weight: w600, color: Colors.white),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(14))),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: C.blue),
  );
}

/// Цагаан дэвсгэртэй дэлгэцийн статус мөр
const darkIcons = SystemUiOverlayStyle(
  statusBarColor: Colors.transparent,
  statusBarIconBrightness: Brightness.dark,
  statusBarBrightness: Brightness.light,
);
const lightIcons = SystemUiOverlayStyle(
  statusBarColor: Colors.transparent,
  statusBarIconBrightness: Brightness.light,
  statusBarBrightness: Brightness.dark,
);
