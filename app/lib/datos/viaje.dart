/// El viaje tal como lo guarda la app web: un JSON libre. Acá solo se le ponen nombres a los campos que
/// usan las pantallas; el resto se conserva intacto en [datos] para no perder nada al volver a guardar.
class Viaje {
  Viaje(this.datos, {required this.version, required this.rol});
  final Map<String, dynamic> datos;
  int version;
  final String rol; // 'dueno' o 'editor'

  String get id => datos['id'] as String;
  String get nombre => (datos['nombre'] as String?) ?? 'Viaje sin nombre';
  String? get desde => datos['desde'] as String?;
  String? get hasta => datos['hasta'] as String?;
  String get moneda => (datos['moneda'] as String?) ?? 'USD';
  List<String> get viajeros => ((datos['viajeros'] as List?) ?? const []).cast<String>();
  List<Map<String, dynamic>> get items => ((datos['items'] as List?) ?? const []).cast<Map<String, dynamic>>();
  List<Map<String, dynamic>> get gastos => ((datos['gastos'] as List?) ?? const []).cast<Map<String, dynamic>>();
  bool get esMio => rol == 'dueno';
}

/// Una reserva: la de todos o, si compraron por separado, la de cada persona.
typedef Reserva = ({String persona, String codigo, String detalle});

List<Reserva> reservasDe(Map<String, dynamic> it) {
  String tx(Map<String, dynamic> m, String k) => (m[k] as String?)?.trim() ?? '';
  Reserva una(Map<String, dynamic> m, String persona) => (
        persona: persona,
        codigo: tx(m, 'codigo'),
        detalle: [
          if (tx(m, 'apellido').isNotEmpty) 'Apellido: ${tx(m, 'apellido')}',
          if (tx(m, 'agCod').isNotEmpty) '${tx(m, 'agNom').isEmpty ? 'Agencia' : tx(m, 'agNom')}: ${tx(m, 'agCod')}',
        ].join(' · '),
      );
  final sep = ((it['sep'] as List?) ?? const []).cast<Map<String, dynamic>>();
  if (sep.isNotEmpty) return [for (final s in sep) una(s, tx(s, 'id'))];
  final r = una(it, '');
  return [if (r.codigo.isNotEmpty || r.detalle.isNotEmpty) r];
}

const tipos = {
  'avion': '✈️', 'bus': '🚌', 'tren': '🚆', 'auto': '🚗', 'combi': '🚐', 'barco': '⛴️', 'subte': '🚇', 'taxi': '🚕', 'pie': '🚶', 'otro': '🧭',
};

/// Título de un tramo, hospedaje o actividad, como en la web.
String tituloItem(Map<String, dynamic> it) {
  final clase = it['clase'];
  if (clase == 'tramo') {
    final ico = tipos[it['tipo']] ?? '🧭';
    return '$ico ${it['origen'] ?? '?'} → ${it['destino'] ?? '?'}';
  }
  final nombre = (it['nombre'] as String?)?.trim();
  if (clase == 'hospedaje') return '🛏️ ${nombre?.isNotEmpty == true ? nombre : 'Hospedaje'}${it['ciudad'] != null ? ' · ${it['ciudad']}' : ''}';
  return '🎟️ ${nombre?.isNotEmpty == true ? nombre : 'Actividad'}';
}
