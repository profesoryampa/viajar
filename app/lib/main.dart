import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'config.dart';
import 'pantallas/ingreso.dart';
import 'pantallas/viajes.dart';
import 'tema.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('es_AR');
  await Supabase.initialize(url: supabaseUrl, publishableKey: supabaseClave);
  runApp(const Viajar());
}

class Viajar extends StatelessWidget {
  const Viajar({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Viajar gasolero',
        debugShowCheckedModeBanner: false,
        theme: tema(Brightness.light),
        darkTheme: tema(Brightness.dark),
        locale: const Locale('es', 'AR'),
        supportedLocales: const [Locale('es', 'AR'), Locale('es')],
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        // Según haya sesión o no, se muestra la app o la pantalla de ingreso
        home: StreamBuilder<AuthState>(
          stream: Supabase.instance.client.auth.onAuthStateChange,
          builder: (context, _) =>
              Supabase.instance.client.auth.currentSession == null ? const PantallaIngreso() : const PantallaViajes(),
        ),
      );
}
