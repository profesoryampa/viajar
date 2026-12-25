import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:viajar/datos/copia.dart';
import 'package:viajar/datos/mis_viajes.dart';
import 'package:viajar/datos/viaje.dart';
import 'package:viajar/pantallas/viaje.dart';
import 'package:viajar/tema.dart';

const sinInternet = 'sin internet';

Viaje viaje(String nombre, {String id = 'v1', List<Map<String, dynamic>> items = const []}) =>
    Viaje({'id': id, 'nombre': nombre, 'desde': '2027-01-11', 'hasta': '2027-01-27', 'items': items, 'gastos': []}, version: 1, rol: 'dueno');

Map<String, dynamic> vuelo({List<Map<String, dynamic>>? sep, String? codigo, String estado = 'pagado'}) =>
    {'id': 'i1', 'clase': 'tramo', 'tipo': 'avion', 'origen': 'Lima', 'destino': 'Salta', 'fecha': '2027-01-27', 'estado': estado, 'sep': ?sep, 'codigo': ?codigo};

void main() {
  // Lo que «contesta la nube» en cada prueba; un texto es una falla
  late Object nube;
  MisViajes crear({String usuario = 'u1'}) =>
      MisViajes(traer: () async => nube is List<Viaje> ? nube as List<Viaje> : throw nube, copia: Copia(usuario), reintento: const Duration(seconds: 1));

  setUpAll(() => initializeDateFormatting('es_AR'));
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('copia en el aparato', () {
    test('sin internet se ven los viajes de la última vez', () async {
      nube = [viaje('Verano', items: [vuelo(codigo: 'AAA111')])];
      final ayer = crear();
      await ayer.abrir();
      expect(ayer.sinConexion, false);
      ayer.dispose();

      nube = sinInternet;
      final hoy = crear();
      await hoy.abrir();
      expect(hoy.viajes!.single.nombre, 'Verano');
      expect(hoy.viajes!.single.items.single['codigo'], 'AAA111');
      expect(hoy.sinConexion, true);
      expect(hoy.al!.difference(ayer.al!), Duration.zero);
      hoy.dispose();
    });

    test('la primera vez, sin internet y sin copia, no inventa una lista vacía', () async {
      nube = sinInternet;
      final d = crear();
      await d.abrir();
      expect(d.viajes, null);
      expect(d.sinConexion, true);
      d.dispose();
    });

    test('cada cuenta ve solo lo suyo y al cerrar la sesión no queda nada', () async {
      nube = [viaje('Verano')];
      final una = crear();
      await una.abrir();
      expect(await Copia('u2').leer(), null);
      await una.olvidar();
      expect(await Copia('u1').leer(), null);
      una.dispose();
    });

    test('lo que llega después de cerrar la sesión no se guarda', () async {
      final espera = Completer<List<Viaje>>();
      final d = MisViajes(traer: () => espera.future, copia: Copia('u1'));
      final abriendo = d.abrir();
      await Future<void>.delayed(Duration.zero);
      await d.olvidar();
      espera.complete([viaje('Verano')]);
      await abriendo;
      expect(await Copia('u1').leer(), null);
      d.dispose();
    });

    test('una copia dañada no rompe la app', () async {
      SharedPreferences.setMockInitialValues({'viajes.v1:u1': '{"al":'});
      expect(await Copia('u1').leer(), null);
    });
  });

  test('cuando vuelve internet se pone al día sin tocar nada', () async {
    nube = sinInternet;
    final d = crear();
    await d.abrir();
    nube = [viaje('Verano')];
    await Future<void>.delayed(const Duration(milliseconds: 1200));
    expect(d.viajes!.single.nombre, 'Verano');
    expect(d.sinConexion, false);
    d.dispose();
  });

  test('un aviso que llega mientras se estaba trayendo no se pierde', () async {
    var veces = 0;
    final primera = Completer<List<Viaje>>();
    final d = MisViajes(traer: () async => ++veces == 1 ? primera.future : [viaje('Nuevo')], copia: Copia('u1'));
    final a = d.abrir();
    await Future<void>.delayed(const Duration(milliseconds: 10));
    await d.cargar();
    primera.complete([viaje('Viejo')]);
    await a;
    expect(veces, 2);
    expect(d.viajes!.single.nombre, 'Nuevo');
    d.dispose();
  });

  group('viaje abierto', () {
    Future<MisViajes> abrir(WidgetTester t, Viaje v) async {
      nube = [v];
      final d = crear();
      await d.abrir();
      await t.pumpWidget(MaterialApp(
        theme: tema(Brightness.light),
        home: Builder(
          builder: (c) => Scaffold(
            body: TextButton(onPressed: () => Navigator.push(c, MaterialPageRoute<void>(builder: (_) => PantallaViaje(datos: d, id: 'v1'))), child: const Text('abrir')),
          ),
        ),
      ));
      await t.tap(find.text('abrir'));
      await t.pumpAndSettle();
      return d;
    }

    testWidgets('muestra los cambios de otra persona sin salir', (t) async {
      final d = await abrir(t, viaje('Verano', items: [vuelo(codigo: 'AAA111')]));
      expect(find.text('Reserva: AAA111'), findsOneWidget);
      nube = [viaje('Verano 2027', items: [vuelo(codigo: 'BBB222')])];
      await d.cargar();
      await t.pump();
      expect(find.text('Verano 2027'), findsOneWidget);
      expect(find.text('Reserva: BBB222'), findsOneWidget);
      d.dispose();
    });

    testWidgets('si lo borran, avisa y vuelve a la lista', (t) async {
      final d = await abrir(t, viaje('Verano'));
      nube = <Viaje>[];
      await d.cargar();
      await t.pumpAndSettle();
      expect(find.text('abrir'), findsOneWidget);
      expect(find.textContaining('ya no está'), findsOneWidget);
      d.dispose();
    });

    testWidgets('sin internet sigue abierto y dice de cuándo es', (t) async {
      final d = await abrir(t, viaje('Verano'));
      nube = sinInternet;
      await d.cargar();
      await t.pump();
      expect(find.text('Verano'), findsOneWidget);
      expect(find.textContaining('Sin conexión: ves lo guardado el'), findsOneWidget);
      d.dispose();
    });

    testWidgets('si compraron por separado, dice de quién es cada reserva y cuál falta', (t) async {
      final d = await abrir(t, viaje('Verano', items: [
        vuelo(codigo: 'AAA111', sep: [
          {'id': 'Ana', 'codigo': 'AAA111', 'apellido': 'Pérez', 'agNom': 'Almundo', 'agCod': '123-456'},
          {'id': 'Beto'},
        ]),
      ]));
      expect(find.text('Reserva de Ana: AAA111'), findsOneWidget);
      expect(find.text('Apellido: Pérez · Almundo: 123-456'), findsOneWidget);
      expect(find.text('Falta la reserva de Beto'), findsOneWidget);
      expect(find.text('Reserva: AAA111'), findsNothing);
      d.dispose();
    });
  });
}
