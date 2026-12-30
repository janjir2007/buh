import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// Дизайны дүрсүүд (reference/design, reference/v2/design-ийн svg яг тэр чигээр).
/// thin: v2-ын нимгэн зураастай дүрс. `{f}` нь [AppIcon.fill]-ээр будагдах хэсэг.
enum Ic {
  search('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>'),
  account('<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="10" r="3.2"/><path d="M5.8 19c1-3 3.4-4 6.2-4s5.2 1 6.2 4"/>'),
  chevron('<path d="M9 5l7 7-7 7"/>'),
  down('<path d="M6 9l6 6 6-6"/>'),
  plus('<path d="M12 5v14M5 12h14"/>'),
  minus('<path d="M5 12h14"/>'),
  close('<path d="M6 6l12 12M18 6L6 18"/>'),
  back('<path d="M15 5l-7 7 7 7"/>'),
  check('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  person('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-7 8-7s8 2 8 7"/>'),
  phone('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
  camera('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  lock('<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  calendar('<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  bell('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'),
  clock('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  offline(
    '<path d="M3 3l18 18M8.5 16.2a5 5 0 0 1 7 0M5 12.6a10 10 0 0 1 4.2-2.4M19 12.6a10 10 0 0 0-5.6-2.7M2 8.9a15 15 0 0 1 4.4-2.8M22 8.9A15 15 0 0 0 10.6 5.1M12 20h.01"/>',
  ),

  // Доод цэс
  ger(
    '<path fill="{f}" d="M2.8 11.6C5.8 8.2 8.8 6.4 10.2 6h3.6c1.4.4 4.4 2.2 7.4 5.6z"/><path d="M10.2 6V4.3h3.6V6M4.6 11.6V19.5h14.8v-7.9M9.9 19.5v-4.8h4.2v4.8"/>',
    thin: true,
  ),
  bout(
    '<circle fill="{f}" cx="8.3" cy="5.8" r="2.1"/><circle fill="{f}" cx="15.7" cy="5.8" r="2.1"/><path d="M3.3 20l2.9-5.6 2.6-4.2 5.6 2.7M20.7 20l-2.9-5.6-2.6-4.2-5.6 2.7M6.2 14.4l3.9 1.9.3 3.7M17.8 14.4l-3.9 1.9-.3 3.7"/>',
    thin: true,
  ),
  cup(
    '<path d="M7 4h10v6a5 5 0 0 1-10 0z"/><path d="M7 6H3.5c0 3.5 1.5 5 3.7 5M17 6h3.5c0 3.5-1.5 5-3.7 5M12 15v3M8 21h8M9.5 21c0-2 1-3 2.5-3s2.5 1 2.5 3"/>',
    thin: true,
  ),
  ticket(
    '<path fill="{f}" d="M2.8 8.3A1.8 1.8 0 0 1 4.6 6.5h14.8a1.8 1.8 0 0 1 1.8 1.8v1.9a1.9 1.9 0 0 0 0 3.6v1.9a1.8 1.8 0 0 1-1.8 1.8H4.6a1.8 1.8 0 0 1-1.8-1.8v-1.9a1.9 1.9 0 0 0 0-3.6z"/><path d="M14.5 9.2v1.3M14.5 13.5v1.3"/>',
    thin: true,
  ),
  me('<circle fill="{f}" cx="12" cy="7.8" r="3.9"/><path fill="{f}" d="M4.2 20.2c.3-4.3 3.2-6.2 7.8-6.2s7.5 1.9 7.8 6.2z"/>', thin: true),
  agenda('<rect fill="{f}" x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10.2h17M8 3v3.6M16 3v3.6"/>', thin: true),

  // Нүүрний хоёр товч
  hat(
    '<circle cx="12" cy="3.6" r="1.3"/><path fill="{f}" d="M12 4.9c-.9 3.4-3.2 6-6.6 8.3 2 .8 4.2 1.2 6.6 1.2s4.6-.4 6.6-1.2c-3.4-2.3-5.7-4.9-6.6-8.3z"/><path d="M5.4 13.2L2.8 11.8c.1 4.4 3.7 7.4 9.2 7.4s9.1-3 9.2-7.4l-2.6 1.4"/>',
    thin: true,
  ),
  stand(
    '<path fill="{f}" d="M9 20.5V9h6v11.5z"/><path d="M9 14H3v6.5h18V12h-6"/><path fill="{f}" d="M12 2.5l.9 1.7 1.9.3-1.4 1.3.3 1.9-1.7-.9-1.7.9.3-1.9-1.4-1.3 1.9-.3z"/>',
    thin: true,
  );

  const Ic(this.body, {this.thin = false});
  final String body;
  final bool thin;
}

class AppIcon extends StatelessWidget {
  final Ic icon;
  final double size;
  final Color color;

  /// Дүрсний дотор тал (идэвхтэй таб: алтан). null бол хоосон.
  final Color? fill;
  const AppIcon(this.icon, {super.key, this.size = 26, this.color = C.ink, this.fill});

  static String _hex(Color c) => '#${(c.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}';

  @override
  Widget build(BuildContext context) => SvgPicture.string(
    '<svg viewBox="0 0 24 24" fill="none" stroke="${_hex(color)}" stroke-width="${icon.thin ? 1.7 : 2}" stroke-linecap="round" stroke-linejoin="round">'
    '${icon.body.replaceAll('{f}', fill == null ? 'none' : _hex(fill!))}</svg>',
    width: size,
    height: size,
    excludeFromSemantics: true,
  );
}
