// Prisma returns BigInt for every *Minor money column (see prisma/schema.prisma
// header comment). Neither JSON.stringify (Express res.json) nor
// socket.io-parser's encoder know how to serialize BigInt natively, so both
// throw "Do not know how to serialize a BigInt" the first time a cost field
// reaches a response. JSON.stringify calls .toJSON() on any value that has
// one — including auto-boxed BigInt primitives — so defining it once here
// fixes serialization everywhere in the process (HTTP responses and
// WebSocket emits alike) without touching every DTO individually.
declare global {
  interface BigInt {
    toJSON(): number;
  }
}

// eslint-disable-next-line @typescript-eslint/no-extend-native
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function () {
  return Number(this);
};

export {};
