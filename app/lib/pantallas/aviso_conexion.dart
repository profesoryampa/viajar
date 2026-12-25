import 'package:flutter/material.dart';

import '../datos/mis_viajes.dart';
import '../fechas.dart';
import '../tema.dart';

/// Franja que avisa que se está viendo la copia guardada en el aparato, y de cuándo es.
class AvisoConexion extends StatelessWidget {
  const AvisoConexion({super.key, required this.datos});
  final MisViajes datos;

  @override
  Widget build(BuildContext context) {
    if (!datos.sinConexion || datos.al == null) return const SizedBox.shrink();
    final p = context.paleta;
    return Container(
      width: double.infinity,
      color: p.sun.withValues(alpha: 0.14),
      padding: const EdgeInsets.fromLTRB(16, 4, 8, 4),
      child: Row(children: [
        Icon(Icons.cloud_off, size: 18, color: p.sun),
        const SizedBox(width: 10),
        Expanded(child: Text('Sin conexión: ves lo guardado el ${fMomento(datos.al!)}.', style: const TextStyle(fontSize: 13.5))),
        TextButton(onPressed: datos.cargar, child: const Text('Reintentar')),
      ]),
    );
  }
}
