import 'package:intl/intl.dart';

DateTime _d(String s) => DateTime.parse('${s}T12:00:00');
String hoy() => DateFormat('yyyy-MM-dd').format(DateTime.now());
String fDia(String? s, {bool anio = false}) => s == null ? '' : DateFormat(anio ? 'd MMM y' : 'd MMM', 'es_AR').format(_d(s));
String fLargo(String? s) => s == null ? '' : DateFormat("EEEE d 'de' MMMM", 'es_AR').format(_d(s));
String fMomento(DateTime d) => DateFormat("d MMM 'a las' HH:mm", 'es_AR').format(d);
int nDias(String a, String b) => _d(b).difference(_d(a)).inDays;

String plata(num? x, String moneda) {
  if (x == null) return '—';
  try {
    return NumberFormat.currency(locale: 'es_AR', name: moneda, symbol: '$moneda ', decimalDigits: x.abs() >= 100 ? 0 : 2).format(x);
  } catch (_) {
    return '${x.toStringAsFixed(2)} $moneda';
  }
}
