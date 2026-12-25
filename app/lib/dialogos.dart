import 'package:flutter/material.dart';
import 'tema.dart';

/// Pregunta antes de hacer algo, con el mismo aspecto que en la web. [peligro] es para lo que borra.
Future<bool> confirmar(BuildContext context,
    {required String titulo, String? texto, String aceptar = 'Aceptar', String cancelar = 'Cancelar', bool peligro = false}) async {
  final p = context.paleta, tema = Theme.of(context);
  final color = peligro ? p.bad : tema.colorScheme.primary;
  final r = await showDialog<bool>(
    context: context,
    builder: (c) => Dialog(
      insetPadding: const EdgeInsets.all(16),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 400),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 24, 22, 18),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            CircleAvatar(radius: 26, backgroundColor: color.withValues(alpha: 0.14),
                child: Icon(peligro ? Icons.delete_outline : Icons.help_outline, color: color)),
            const SizedBox(height: 14),
            Text(titulo, textAlign: TextAlign.center, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
            if (texto != null) ...[
              const SizedBox(height: 8),
              Text(texto, textAlign: TextAlign.center, style: TextStyle(color: p.mute, fontSize: 14.5, height: 1.5)),
            ],
            const SizedBox(height: 22),
            Row(children: [
              Expanded(child: OutlinedButton(autofocus: peligro, onPressed: () => Navigator.pop(c, false), child: Text(cancelar))),
              const SizedBox(width: 10),
              Expanded(child: FilledButton(
                  style: peligro ? FilledButton.styleFrom(backgroundColor: p.bad, foregroundColor: tema.colorScheme.surfaceContainerLow) : null,
                  onPressed: () => Navigator.pop(c, true), child: Text(aceptar))),
            ]),
          ]),
        ),
      ),
    ),
  );
  return r ?? false;
}

void globo(BuildContext context, String texto) =>
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(texto), behavior: SnackBarBehavior.floating));
