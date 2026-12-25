import 'dart:async';

import 'package:flutter/foundation.dart';

import 'copia.dart';
import 'viaje.dart';

/// Los viajes que muestran las pantallas. Primero aparece la copia del aparato y después lo que dice la nube.
/// Las pantallas la escuchan: si alguien cambia un viaje, se actualiza también el que está abierto.
class MisViajes extends ChangeNotifier {
  MisViajes({required this.traer, required this.copia, this.reintento = const Duration(seconds: 20)});
  final Future<List<Viaje>> Function() traer;
  final Copia copia;
  final Duration reintento;

  List<Viaje>? viajes; // null: todavía no hay nada para mostrar
  DateTime? al; // cuándo se trajeron de la nube
  bool sinConexion = false; // el último intento falló: lo que se ve puede no ser lo último

  bool _ocupado = false, _otraVez = false, _cerrado = false;
  Timer? _reloj;

  Viaje? viaje(String id) => viajes?.where((v) => v.id == id).firstOrNull;

  Future<void> abrir() async {
    final c = await copia.leer();
    if (_cerrado) return;
    if (c != null && viajes == null) {
      viajes = c.viajes;
      al = c.al;
      notifyListeners();
    }
    await cargar();
  }

  /// Trae todo de la nube. Si ya se estaba trayendo, vuelve a hacerlo al terminar: pudo cambiar algo en el medio.
  Future<void> cargar() async {
    if (_cerrado) return;
    if (_ocupado) {
      _otraVez = true;
      return;
    }
    _ocupado = true;
    _reloj?.cancel();
    do {
      _otraVez = false;
      try {
        final v = await traer().timeout(const Duration(seconds: 25));
        if (_cerrado) return;
        viajes = v;
        al = DateTime.now();
        sinConexion = false;
        await copia.guardar(v, al!).catchError((_) {}); // sin copia la app anda igual
      } catch (_) {
        sinConexion = true;
      }
      if (_cerrado) return;
      notifyListeners();
    } while (_otraVez && !sinConexion);
    _ocupado = false;
    if (sinConexion) _reloj = Timer(reintento, cargar);
  }

  /// Al cerrar la sesión no queda nada en el aparato.
  Future<void> olvidar() async {
    _cerrado = true;
    _reloj?.cancel();
    await copia.borrar();
  }

  @override
  void dispose() {
    _cerrado = true;
    _reloj?.cancel();
    super.dispose();
  }
}
