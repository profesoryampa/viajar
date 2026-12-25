import 'dart:math';

import 'package:flutter/material.dart';

import '../datos/copia.dart';
import '../datos/mis_viajes.dart';
import '../datos/nube.dart';
import '../datos/viaje.dart';
import '../dialogos.dart';
import '../fechas.dart';
import '../tema.dart';
import 'aviso_conexion.dart';
import 'viaje.dart';

String _uuid() {
  final r = Random.secure(), b = List<int>.generate(16, (_) => r.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
  return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
}

class PantallaViajes extends StatefulWidget {
  const PantallaViajes({super.key});
  @override
  State<PantallaViajes> createState() => _Estado();
}

class _Estado extends State<PantallaViajes> {
  final _datos = MisViajes(traer: Nube.viajes, copia: Copia(supabase.auth.currentUser!.id));
  late final void Function() _dejarDeEscuchar;

  @override
  void initState() {
    super.initState();
    _datos.abrir();
    _dejarDeEscuchar = Nube.escuchar(_datos.cargar); // alguien guardó un viaje compartido
  }

  @override
  void dispose() {
    _dejarDeEscuchar();
    _datos.dispose();
    super.dispose();
  }

  Future<void> _nuevo() async {
    final nombre = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Nuevo viaje'),
        content: TextField(controller: nombre, autofocus: true, textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(hintText: 'Ej.: Perú y Bolivia 2027'), onSubmitted: (_) => Navigator.pop(c, true)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancelar')),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Crear')),
        ],
      ),
    );
    if (ok != true || nombre.text.trim().isEmpty || !mounted) return;
    final v = Viaje({'id': _uuid(), 'nombre': nombre.text.trim(), 'viajeros': [], 'items': [], 'gastos': [], 'moneda': 'USD'}, version: 0, rol: 'dueno');
    try {
      await Nube.guardar(v, nuevo: true);
      await _datos.cargar();
    } catch (_) {
      if (mounted) globo(context, 'No pude crear el viaje. Revisá la conexión.');
    }
  }

  Future<void> _borrar(Viaje v) async {
    final si = await confirmar(context,
        titulo: v.esMio ? '¿Borrar el viaje «${v.nombre}»?' : '¿Dejar de ver «${v.nombre}»?',
        texto: v.esMio
            ? 'Se borra con todos sus datos. También lo dejan de ver las personas invitadas.'
            : 'Lo creó otra persona: se quita de tu app, pero las demás personas lo siguen viendo.',
        aceptar: v.esMio ? 'Borrar viaje' : 'Quitar de mi app',
        peligro: true);
    if (!si) return;
    try {
      await Nube.quitar(v.id);
      await _datos.cargar();
    } catch (_) {
      if (mounted) globo(context, 'No pude borrarlo. Revisá la conexión.');
    }
  }

  Future<void> _salir() async {
    if (await confirmar(context, titulo: '¿Cerrar la sesión?', texto: 'Vas a tener que ingresar de nuevo con tu correo y contraseña.', aceptar: 'Cerrar sesión')) {
      await _datos.olvidar();
      try {
        await supabase.auth.signOut();
      } catch (_) {} // sin internet igual se cierra en este aparato
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: _datos, builder: (context, _) => _pantalla(context));

  Widget _pantalla(BuildContext context) {
    final p = context.paleta, vs = _datos.viajes;
    return Scaffold(
      appBar: AppBar(title: const Text('🧉 Viajar gasolero'), actions: [
        IconButton(tooltip: 'Cerrar sesión', icon: const Icon(Icons.logout), onPressed: _salir),
      ]),
      floatingActionButton: FloatingActionButton.extended(onPressed: _nuevo, icon: const Icon(Icons.add), label: const Text('Nuevo viaje')),
      body: Column(children: [
        AvisoConexion(datos: _datos),
        Expanded(child: _lista(p, vs)),
      ]),
    );
  }

  Widget _lista(Paleta p, List<Viaje>? vs) => RefreshIndicator(
        onRefresh: _datos.cargar,
        child: vs == null
            ? ListView(children: [
                const SizedBox(height: 140),
                if (!_datos.sinConexion) const Center(child: CircularProgressIndicator()) else ...[
                  Center(child: Text('No pude traer los viajes. Revisá la conexión.', style: TextStyle(color: p.bad))),
                  const SizedBox(height: 12),
                  Center(child: OutlinedButton(onPressed: _datos.cargar, child: const Text('Reintentar'))),
                ],
              ])
            : LayoutBuilder(builder: (context, c) {
                // En la tablet las tarjetas van en dos o tres columnas
                final cols = max(1, (c.maxWidth / 380).floor());
                final ancho = (c.maxWidth - 32 - (cols - 1) * 12) / cols;
                return ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 96), children: [
                  const Text('Mis viajes', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
                  Text('Armá cada viaje tramo por tramo y compará precios.', style: TextStyle(color: p.mute)),
                  const SizedBox(height: 14),
                  if (vs.isEmpty)
                    Card(child: Padding(padding: const EdgeInsets.all(36), child: Column(children: [
                      const Text('🎒', style: TextStyle(fontSize: 42)),
                      const SizedBox(height: 8),
                      Text('Todavía no hay viajes.', style: TextStyle(color: p.mute)),
                      const SizedBox(height: 14),
                      FilledButton(onPressed: _nuevo, child: const Text('Crear mi primer viaje')),
                    ])))
                  else
                    Wrap(spacing: 12, runSpacing: 12, children: [for (final v in vs) SizedBox(width: ancho, child: _tarjeta(v))]),
                ]);
              }),
      );

  Widget _tarjeta(Viaje v) {
    final p = context.paleta, f = hoy();
    final String estado;
    if (v.desde == null) {
      estado = 'Falta poner las fechas';
    } else if (f.compareTo(v.desde!) < 0) {
      final n = nDias(f, v.desde!);
      estado = n == 1 ? 'Falta 1 día' : 'Faltan $n días';
    } else if (f.compareTo(v.hasta ?? v.desde!) <= 0) {
      estado = '📍 En viaje';
    } else {
      estado = 'Viaje terminado';
    }
    final n = max(1, v.viajeros.length);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => _abrir(v),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 8, 10),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(v.nombre, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
            const SizedBox(height: 2),
            Text('${v.desde != null ? '${fDia(v.desde)} → ${fDia(v.hasta ?? v.desde, anio: true)}' : 'Sin fechas'} · $n viajero${n > 1 ? 's' : ''}',
                style: TextStyle(color: p.mute, fontSize: 13)),
            const SizedBox(height: 10),
            Text(estado, style: const TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Row(children: [
              FilledButton(onPressed: () => _abrir(v), child: const Text('Abrir')),
              const Spacer(),
              TextButton(onPressed: () => _borrar(v), style: TextButton.styleFrom(foregroundColor: p.mute), child: Text(v.esMio ? 'Borrar' : 'Quitar')),
            ]),
          ]),
        ),
      ),
    );
  }

  void _abrir(Viaje v) => Navigator.push(context, MaterialPageRoute(builder: (_) => PantallaViaje(datos: _datos, id: v.id)));
}
