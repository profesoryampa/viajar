import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../datos/nube.dart';
import '../tema.dart';

class PantallaIngreso extends StatefulWidget {
  const PantallaIngreso({super.key});
  @override
  State<PantallaIngreso> createState() => _Estado();
}

class _Estado extends State<PantallaIngreso> {
  final _correo = TextEditingController(), _clave = TextEditingController();
  bool _ocupado = false, _ver = false;
  String? _error;

  @override
  void dispose() {
    _correo.dispose();
    _clave.dispose();
    super.dispose();
  }

  Future<void> _ingresar() async {
    if (_correo.text.trim().isEmpty || _clave.text.isEmpty) return setState(() => _error = 'Completá el correo y la contraseña.');
    setState(() {
      _ocupado = true;
      _error = null;
    });
    try {
      await supabase.auth.signInWithPassword(email: _correo.text.trim(), password: _clave.text);
    } on AuthException catch (e) {
      _error = e.code == 'invalid_credentials' ? 'El correo o la contraseña no coinciden.' : 'No pude ingresar. Revisá la conexión.';
    } catch (_) {
      _error = 'No pude ingresar. Revisá la conexión.';
    }
    if (mounted) setState(() => _ocupado = false);
  }

  @override
  Widget build(BuildContext context) {
    final p = context.paleta;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: AutofillGroup(
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  const Text('🧉', textAlign: TextAlign.center, style: TextStyle(fontSize: 54)),
                  const SizedBox(height: 6),
                  const Text('Viajar gasolero', textAlign: TextAlign.center, style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 4),
                  Text('Armá cada viaje tramo por tramo y compará precios.', textAlign: TextAlign.center, style: TextStyle(color: p.mute)),
                  const SizedBox(height: 26),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(18),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        Text('Correo', style: TextStyle(color: p.mute, fontSize: 13)),
                        const SizedBox(height: 4),
                        TextField(controller: _correo, keyboardType: TextInputType.emailAddress, autocorrect: false,
                            autofillHints: const [AutofillHints.username], textInputAction: TextInputAction.next),
                        const SizedBox(height: 12),
                        Text('Contraseña', style: TextStyle(color: p.mute, fontSize: 13)),
                        const SizedBox(height: 4),
                        TextField(controller: _clave, obscureText: !_ver, autofillHints: const [AutofillHints.password],
                            onSubmitted: (_) => _ingresar(),
                            decoration: InputDecoration(suffixIcon: IconButton(
                                tooltip: _ver ? 'Ocultar' : 'Mostrar',
                                icon: Icon(_ver ? Icons.visibility_off_outlined : Icons.visibility_outlined),
                                onPressed: () => setState(() => _ver = !_ver)))),
                        if (_error != null) ...[
                          const SizedBox(height: 12),
                          Text(_error!, style: TextStyle(color: p.bad)),
                        ],
                        const SizedBox(height: 18),
                        FilledButton(onPressed: _ocupado ? null : _ingresar, child: Text(_ocupado ? 'Ingresando…' : 'Ingresar')),
                      ]),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text('Las cuentas las crea quien administra la app.', textAlign: TextAlign.center, style: TextStyle(color: p.mute, fontSize: 13)),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
