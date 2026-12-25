import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// En el viaje se abre la app sin internet horas después de haber ingresado: el permiso (dura una hora) ya venció
/// y no se puede renovar. No tiene que pedir la contraseña, porque sin internet no se podría ingresar.
void main() {
  test('sin internet y con la sesión vencida, la persona sigue adentro', () async {
    TestWidgetsFlutterBinding.ensureInitialized();
    HttpOverrides.global = null; // que falle la conexión de verdad, como sin internet
    String b64(Object x) => base64Url.encode(utf8.encode(jsonEncode(x))).replaceAll('=', '');
    final vencio = DateTime.now().subtract(const Duration(hours: 5)).millisecondsSinceEpoch ~/ 1000;
    SharedPreferences.setMockInitialValues({
      'sesion': jsonEncode({
        'access_token': '${b64({'alg': 'HS256', 'typ': 'JWT'})}.${b64({'sub': 'u1', 'exp': vencio})}.firma',
        'refresh_token': 'prueba', 'token_type': 'bearer', 'expires_in': 3600,
        'user': {'id': 'u1', 'aud': 'authenticated', 'app_metadata': <String, dynamic>{}, 'user_metadata': <String, dynamic>{}, 'created_at': '2026-12-25T00:00:00Z'},
      }),
    });
    await Supabase.initialize(
      url: 'http://127.0.0.1:9', // nadie contesta
      publishableKey: 'prueba',
      authOptions: FlutterAuthClientOptions(detectSessionInUri: false, localStorage: SharedPreferencesLocalStorage(persistSessionKey: 'sesion')),
    );
    final auth = Supabase.instance.client.auth;
    expect(auth.currentSession!.isExpired, true);
    await expectLater(Supabase.instance.client.rpc<dynamic>('listar_viajes'), throwsA(anything));
    expect(auth.currentUser?.id, 'u1');
    expect((await SharedPreferences.getInstance()).containsKey('sesion'), true);
  }, timeout: const Timeout(Duration(seconds: 60)));
}
