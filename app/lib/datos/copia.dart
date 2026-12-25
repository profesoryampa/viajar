import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'viaje.dart';

/// Lo último que se trajo de la nube, guardado en el aparato para poder verlo sin internet.
/// Cada cuenta tiene la suya.
class Copia {
  Copia(String usuario) : _clave = 'viajes.v1:$usuario';
  final String _clave;

  Future<void> guardar(List<Viaje> viajes, DateTime al) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_clave, jsonEncode({
      'al': al.toIso8601String(),
      'viajes': [for (final v in viajes) {'viaje': v.datos, 'version': v.version, 'rol': v.rol}],
    }));
  }

  /// null si no hay copia o no se puede leer: en ese caso se espera a la nube, como la primera vez.
  Future<({List<Viaje> viajes, DateTime al})?> leer() async {
    try {
      final tx = (await SharedPreferences.getInstance()).getString(_clave);
      if (tx == null) return null;
      final j = jsonDecode(tx) as Map<String, dynamic>;
      return (
        viajes: [
          for (final v in (j['viajes'] as List).cast<Map<String, dynamic>>())
            Viaje(v['viaje'] as Map<String, dynamic>, version: v['version'] as int, rol: v['rol'] as String),
        ],
        al: DateTime.parse(j['al'] as String),
      );
    } catch (_) {
      return null;
    }
  }

  Future<void> borrar() async => (await SharedPreferences.getInstance()).remove(_clave);
}
