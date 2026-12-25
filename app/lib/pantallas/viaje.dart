import 'package:flutter/material.dart';

import '../datos/mis_viajes.dart';
import '../datos/viaje.dart';
import '../dialogos.dart';
import '../fechas.dart';
import '../tema.dart';
import 'aviso_conexion.dart';

/// Un viaje abierto. Por ahora muestra el itinerario y los gastos; las demás secciones se van sumando.
/// Se actualiza solo cuando otra persona guarda un cambio.
class PantallaViaje extends StatefulWidget {
  const PantallaViaje({super.key, required this.datos, required this.id});
  final MisViajes datos;
  final String id;
  @override
  State<PantallaViaje> createState() => _Estado();
}

class _Estado extends State<PantallaViaje> {
  int _tab = 0;
  late Viaje _viaje = widget.datos.viaje(widget.id)!;

  @override
  void initState() {
    super.initState();
    widget.datos.addListener(_cambio);
  }

  @override
  void dispose() {
    widget.datos.removeListener(_cambio);
    super.dispose();
  }

  void _cambio() {
    final v = widget.datos.viaje(widget.id);
    if (v != null) {
      setState(() => _viaje = v);
    } else if (ModalRoute.of(context)?.isCurrent == true) {
      globo(context, '«${_viaje.nombre}» ya no está: lo borraron o dejaron de compartirlo.');
      Navigator.pop(context);
    }
  }

  @override
  Widget build(BuildContext context) {
    final v = _viaje, p = context.paleta;
    return Scaffold(
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(v.nombre),
          Text(
              v.desde != null
                  ? '${fDia(v.desde)} → ${fDia(v.hasta ?? v.desde, anio: true)} · ${nDias(v.desde!, v.hasta ?? v.desde!) + 1} días'
                  : 'Sin fechas',
              style: TextStyle(color: p.mute, fontSize: 12.5, fontWeight: FontWeight.w400)),
        ]),
      ),
      body: Column(children: [
        AvisoConexion(datos: widget.datos),
        Expanded(child: _tab == 0 ? _itinerario(v) : _gastos(v)),
      ]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.route_outlined), selectedIcon: Icon(Icons.route), label: 'Itinerario'),
          NavigationDestination(icon: Icon(Icons.payments_outlined), selectedIcon: Icon(Icons.payments), label: 'Gastos'),
        ],
      ),
    );
  }

  Widget _vacio(String emoji, String texto) => Center(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Text(emoji, style: const TextStyle(fontSize: 42)),
        const SizedBox(height: 8),
        Text(texto, style: TextStyle(color: context.paleta.mute)),
      ]));

  Widget _itinerario(Viaje v) {
    final p = context.paleta;
    final items = [...v.items]..sort((a, b) => ('${a['fecha'] ?? '9999'}${a['hora'] ?? ''}').compareTo('${b['fecha'] ?? '9999'}${b['hora'] ?? ''}'));
    if (items.isEmpty) return _vacio('🗺️', 'Todavía no hay tramos ni hospedajes cargados.');
    const etiqueta = {'idea': 'Idea', 'reservado': 'Reservado', 'pagado': 'Pagado'};
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: items.length,
      separatorBuilder: (_, _) => const SizedBox(height: 10),
      itemBuilder: (_, i) {
        final it = items[i], est = it['estado'] as String?;
        final color = est == 'pagado' ? p.ok : est == 'reservado' ? p.sun : p.mute;
        return Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(tituloItem(it), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                  if (it['fecha'] != null) ...[
                    const SizedBox(height: 3),
                    Text('${fLargo(it['fecha'] as String)}${(it['hora'] as String?)?.isNotEmpty == true ? ' · ${it['hora']}' : ''}', style: TextStyle(color: p.mute, fontSize: 13)),
                  ],
                  for (final r in reservasDe(it)) ..._reserva(r, idea: est == 'idea'),
                ]),
              ),
              if (est != null)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                  decoration: BoxDecoration(color: color.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(20)),
                  child: Text(etiqueta[est] ?? est, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w600)),
                ),
            ]),
          ),
        );
      },
    );
  }

  List<Widget> _reserva(Reserva r, {required bool idea}) {
    final p = context.paleta, de = r.persona.isEmpty ? '' : ' de ${r.persona}';
    return [
      const SizedBox(height: 4),
      if (r.codigo.isNotEmpty)
        Text('Reserva$de: ${r.codigo}', style: const TextStyle(fontSize: 13, letterSpacing: 0.6))
      else if (r.persona.isNotEmpty && !idea)
        Text('Falta la reserva$de', style: TextStyle(fontSize: 13, color: p.sun)),
      if (r.detalle.isNotEmpty) Text(r.detalle, style: TextStyle(fontSize: 12.5, color: p.mute)),
    ];
  }

  Widget _gastos(Viaje v) {
    final p = context.paleta;
    final gastos = [...v.gastos]..sort((a, b) => '${b['fecha'] ?? ''}'.compareTo('${a['fecha'] ?? ''}'));
    if (gastos.isEmpty) return _vacio('🧾', 'Todavía no hay gastos anotados.');
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: gastos.length,
      separatorBuilder: (_, _) => const SizedBox(height: 8),
      itemBuilder: (_, i) {
        final g = gastos[i];
        return Card(
          child: ListTile(
            title: Text((g['desc'] as String?)?.isNotEmpty == true ? g['desc'] as String : (g['cat'] as String? ?? 'Gasto')),
            subtitle: Text([if (g['fecha'] != null) fDia(g['fecha'] as String), if (g['cat'] != null) g['cat'], if ((g['pagoPor'] as String?)?.isNotEmpty == true) 'pagó ${g['pagoPor']}'].join(' · '),
                style: TextStyle(color: p.mute, fontSize: 13)),
            trailing: Text(plata(g['monto'] as num?, (g['moneda'] as String?) ?? v.moneda), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
          ),
        );
      },
    );
  }
}
