import 'package:flutter/material.dart';

/// Los mismos colores que la versión web (app/globals.css).
class Paleta extends ThemeExtension<Paleta> {
  const Paleta({required this.mute, required this.line, required this.accSoft, required this.sun, required this.ok, required this.bad});
  final Color mute, line, accSoft, sun, ok, bad;

  static const claro = Paleta(
    mute: Color(0xFF6B7280), line: Color(0xFFE6DFD2), accSoft: Color(0xFFD9F0EC),
    sun: Color(0xFFD97706), ok: Color(0xFF15803D), bad: Color(0xFFB91C1C));
  static const oscuro = Paleta(
    mute: Color(0xFF9AA3AE), line: Color(0xFF2E3641), accSoft: Color(0xFF143A36),
    sun: Color(0xFFFBBF24), ok: Color(0xFF4ADE80), bad: Color(0xFFF87171));

  @override
  Paleta copyWith() => this;
  @override
  Paleta lerp(ThemeExtension<Paleta>? other, double t) => this;
}

extension PaletaDe on BuildContext {
  Paleta get paleta => Theme.of(this).extension<Paleta>()!;
}

ThemeData tema(Brightness b) {
  final osc = b == Brightness.dark;
  final p = osc ? Paleta.oscuro : Paleta.claro;
  final bg = osc ? const Color(0xFF14181D) : const Color(0xFFF7F2E9);
  final card = osc ? const Color(0xFF1D232B) : const Color(0xFFFFFDF9);
  final ink = osc ? const Color(0xFFE8EAED) : const Color(0xFF1F2A37);
  final acc = osc ? const Color(0xFF2DD4BF) : const Color(0xFF0F766E);
  final accInk = osc ? const Color(0xFF06201D) : Colors.white;
  final esquema = ColorScheme.fromSeed(seedColor: acc, brightness: b).copyWith(
    primary: acc, onPrimary: accInk, surface: bg, onSurface: ink, surfaceContainerLow: card,
    error: p.bad, outlineVariant: p.line, secondaryContainer: p.accSoft, onSecondaryContainer: ink);
  final borde = OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide(color: p.line));
  return ThemeData(
    colorScheme: esquema,
    scaffoldBackgroundColor: bg,
    extensions: [p],
    appBarTheme: AppBarTheme(backgroundColor: bg, foregroundColor: ink, elevation: 0, scrolledUnderElevation: 1, surfaceTintColor: Colors.transparent,
        titleTextStyle: TextStyle(color: ink, fontSize: 19, fontWeight: FontWeight.w700)),
    cardTheme: CardThemeData(color: card, elevation: 0, margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: p.line))),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(
        minimumSize: const Size(0, 46), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(11)),
        textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15))),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, 46), foregroundColor: ink, side: BorderSide(color: p.line),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(11)))),
    inputDecorationTheme: InputDecorationTheme(filled: true, fillColor: bg, border: borde, enabledBorder: borde,
        focusedBorder: borde.copyWith(borderSide: BorderSide(color: acc, width: 2)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12)),
    navigationBarTheme: NavigationBarThemeData(backgroundColor: card, indicatorColor: p.accSoft, surfaceTintColor: Colors.transparent),
    dividerTheme: DividerThemeData(color: p.line, space: 1),
    dialogTheme: DialogThemeData(backgroundColor: card, surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20))),
  );
}
