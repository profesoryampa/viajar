import 'package:supabase_flutter/supabase_flutter.dart';
import 'viaje.dart';

final supabase = Supabase.instance.client;

/// Lo que la app le pide a la base. Son las mismas funciones que usa la versión web (supabase/migrations).
class Nube {
  /// Todos los viajes de la persona, completos.
  static Future<List<Viaje>> viajes() async {
    final lista = (await supabase.rpc('listar_viajes') as List).cast<Map<String, dynamic>>();
    final vivos = lista.where((v) => v['borrado'] != true).toList();
    final leidos = await Future.wait(vivos.map((v) => supabase.rpc('leer_viaje', params: {'p_id': v['id']})));
    final res = <Viaje>[];
    for (var i = 0; i < vivos.length; i++) {
      final r = leidos[i] as Map<String, dynamic>?;
      if (r == null) continue;
      res.add(Viaje((r['viaje'] as Map).cast<String, dynamic>(), version: r['version'] as int, rol: vivos[i]['rol'] as String));
    }
    res.sort((a, b) => (a.desde ?? '9999').compareTo(b.desde ?? '9999'));
    return res;
  }

  /// Guarda el viaje entero. Devuelve false si otra persona guardó antes: hay que volver a leerlo.
  static Future<bool> guardar(Viaje v, {bool nuevo = false}) async {
    final r = await supabase.rpc('guardar_viaje', params: {'p_id': v.id, 'p_version': nuevo ? 0 : v.version, 'p_viaje': v.datos}) as Map;
    v.version = r['version'] as int;
    return r['guardado'] == true;
  }

  /// Si es propio va a la papelera; si es de otra persona, se deja de ver.
  static Future<void> quitar(String id) => supabase.rpc('quitar_viaje', params: {'p_id': id});

  /// Avisa cuando alguien guarda un viaje compartido, y también cada vez que el canal se conecta: lo que
  /// cambió mientras no había internet o la app estaba en segundo plano no se avisa después.
  /// Devuelve cómo dejar de escuchar.
  static void Function() escuchar(void Function() avisar) {
    final canal = supabase
        .channel('viajes')
        .onPostgresChanges(event: PostgresChangeEvent.update, schema: 'public', table: 'viajes', callback: (_) => avisar())
        .subscribe((estado, _) {
      if (estado == RealtimeSubscribeStatus.subscribed) avisar();
    });
    return () => supabase.removeChannel(canal);
  }
}
