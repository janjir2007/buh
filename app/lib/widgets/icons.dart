import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// Дизайны дүрсүүд (reference/design-ийн svg яг тэр чигээр)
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
  home('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'),
  play('<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5.5 3.5-5.5 3.5z"/>'),
  person('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-7 8-7s8 2 8 7"/>'),
  podium('<path d="M3 21v-7h6v7M9 21V5h6v16M15 21v-10h6v10z"/>'),
  phone('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
  camera('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  lock('<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  calendar('<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  bell('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'),
  clock('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  offline(
    '<path d="M3 3l18 18M8.5 16.2a5 5 0 0 1 7 0M5 12.6a10 10 0 0 1 4.2-2.4M19 12.6a10 10 0 0 0-5.6-2.7M2 8.9a15 15 0 0 1 4.4-2.8M22 8.9A15 15 0 0 0 10.6 5.1M12 20h.01"/>',
  );

  const Ic(this.body);
  final String body;
}

class AppIcon extends StatelessWidget {
  final Ic icon;
  final double size;
  final Color color;
  const AppIcon(this.icon, {super.key, this.size = 26, this.color = C.ink});

  @override
  Widget build(BuildContext context) => SvgPicture.string(
    '<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon.body}</svg>',
    width: size,
    height: size,
    excludeFromSemantics: true,
    colorFilter: ColorFilter.mode(color, BlendMode.srcIn),
  );
}
