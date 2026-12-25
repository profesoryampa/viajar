/* Comparar viajes sin depender del resto de la app (lo usa también lib/dispositivo.ts). */

// Texto comparable: la base de datos no conserva el orden de las propiedades, así que se ordenan
const ordenar = (x) =>
  Array.isArray(x)
    ? x.map(ordenar)
    : x && typeof x === 'object'
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, ordenar(x[k])]),
        )
      : x;
const jj = (x) => JSON.stringify(x === undefined ? null : ordenar(x));
// Lo que es de cada dispositivo no se comparte
const paraNube = (t) => {
  const x = JSON.parse(JSON.stringify(t));
  delete x.ultPago;
  return x;
};

export { jj, paraNube };
