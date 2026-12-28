/**
 * `Object.keys`, typed. Only for objects built with exactly the keys of their
 * type: TypeScript allows extra keys, which would come back mistyped.
 */
export function typedKeys<T extends object>(object: T): (keyof T & string)[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
  return Object.keys(object) as (keyof T & string)[];
}
